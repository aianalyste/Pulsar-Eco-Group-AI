// ================================================================
//  FedaPay côté serveur (logique testable, sans dépendance).
//  La clé secrète est lue dans les secrets Supabase, jamais dans le site.
//  Règle : l'accès n'est ouvert que si l'API FedaPay répond, à NOTRE
//  serveur, que la transaction est payée pour le bon montant.
// ================================================================

export const LIMITE_PAIEMENTS_PAR_HEURE = 10;
// « refunded » est volontairement absent : remboursé = pas d'accès
const STATUTS_PAYES = ['approved', 'transferred'];

export type Transaction = { id: string; statut: string; montant: number };

export class ErreurFedapay extends Error {}

export function urlApi(cle: string): string {
  return /^[ps]k_sandbox_/.test(cle) ? 'https://sandbox-api.fedapay.com/v1' : 'https://api.fedapay.com/v1';
}

// Phase de test : tant que le secret FEDAPAY_SANDBOX_KEY existe, c'est lui qui sert (argent fictif).
// Pour encaisser en réel : supprimer FEDAPAY_SANDBOX_KEY, puis vérifier que GET /paiement répond « reel ».
export function choisirCle(lire: (nom: string) => string | undefined): string {
  return (lire('FEDAPAY_SANDBOX_KEY') || '').trim() || (lire('FEDAPAY_SECRET_KEY') || '').trim();
}

// Dit quel type de clé est en place, sans jamais la montrer
export function modeCle(cle: string | undefined | null): 'test' | 'reel' | 'inconnu' | 'absent' {
  const c = String(cle || '').trim();
  if (!c) return 'absent';
  if (c.startsWith('sk_sandbox_')) return 'test';
  return c.startsWith('sk_live_') ? 'reel' : 'inconnu';
}

// Selon la version, FedaPay répond l'objet seul ou rangé dans { "v1/transaction": {...} }
function deballer(j: any): any {
  if (j && j.id === undefined && j.token === undefined) {
    const k = Object.keys(j).find((x) => x.startsWith('v1/'));
    if (k) return j[k];
  }
  return j;
}

async function appeler(cle: string, methode: string, chemin: string, corps?: unknown): Promise<any> {
  let r: Response;
  try {
    r = await fetch(urlApi(cle) + chemin, {
      method: methode,
      headers: { Authorization: 'Bearer ' + cle, 'Content-Type': 'application/json' },
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new ErreurFedapay('FedaPay injoignable : ' + (e as Error).message);
  }
  if (!r.ok) throw new ErreurFedapay(`FedaPay ${methode} ${chemin} : HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return deballer(await r.json());
}

function transaction(t: any): Transaction {
  if (!t || t.id === undefined) throw new ErreurFedapay('Réponse FedaPay inattendue');
  return { id: String(t.id), statut: String(t.status || ''), montant: Number(t.amount) };
}

export async function creerTransaction(cle: string, p: { montant: number; description: string; retour: string; email?: string; paiementId: string }) {
  const t = transaction(await appeler(cle, 'POST', '/transactions', {
    description: p.description, amount: p.montant, currency: { iso: 'XOF' }, callback_url: p.retour,
    custom_metadata: { paiement: p.paiementId },
    ...(p.email ? { customer: { email: p.email } } : {}),
  }));
  const jeton = await appeler(cle, 'POST', `/transactions/${encodeURIComponent(t.id)}/token`, {});
  if (!/^https:\/\//.test(String(jeton?.url || ''))) throw new ErreurFedapay('Lien de paiement absent de la réponse FedaPay');
  return { id: t.id, url: String(jeton.url) };
}

export async function lireTransaction(cle: string, id: string): Promise<Transaction> {
  return transaction(await appeler(cle, 'GET', '/transactions/' + encodeURIComponent(id)));
}

export function estPayee(t: Transaction, attendu: { fedapay_id: string; montant: number }): boolean {
  return t.id === attendu.fedapay_id && t.montant === attendu.montant && STATUTS_PAYES.includes(t.statut);
}

// Page du site où FedaPay ramène le client : même origine que la page qui appelle
export function adresseRetour(retour: unknown, origine: string | null): string | null {
  try {
    const u = new URL(String(retour || ''));
    if (!origine || u.origin !== origine || !/^https?:$/.test(u.protocol)) return null;
    return u.origin + u.pathname;
  } catch { return null; }
}

// En-tête X-FEDAPAY-SIGNATURE : « t=horodatage,s=signature » (HMAC-SHA256 de « t.corps »)
export async function signatureValide(corps: string, entete: string | null, secret: string, maintenant = Date.now()): Promise<boolean> {
  const parts = String(entete || '').split(',').map((x) => x.trim().split('='));
  const t = Number(parts.find((x) => x[0] === 't')?.[1]);
  const signatures = parts.filter((x) => x[0] === 's').map((x) => x[1] || '');
  if (!t || !signatures.length || Math.abs(maintenant / 1000 - t) > 300) return false;
  const enc = new TextEncoder();
  const cle = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const s of signatures) {
    if (!/^[0-9a-f]{64}$/i.test(s)) continue;
    const octets = new Uint8Array(s.match(/../g)!.map((x) => parseInt(x, 16)));
    if (await crypto.subtle.verify('HMAC', cle, octets, enc.encode(`${t}.${corps}`))) return true;   // comparaison à temps constant
  }
  return false;
}
