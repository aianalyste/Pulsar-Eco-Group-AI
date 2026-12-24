// ================================================================
//  FONCTION SERVEUR « paiement » — abonnement payé par FedaPay
//  { action: 'creer', plan, retour } → { url } : page de paiement FedaPay
//  { action: 'verifier' }           → { acces, enAttente, confirmes } : interroge FedaPay
//     pour les paiements récents du compte et ouvre l'accès si c'est payé.
//  GET → { mode } : 'test' (clé sandbox), 'reel', 'inconnu' ou 'absent' ; jamais la clé.
//  Le prix et la durée viennent de la table pulsar_plans, jamais du navigateur.
//  ⚠️ Secret à créer dans Supabase > Edge Functions > Secrets : FEDAPAY_SECRET_KEY
//  Essais : FEDAPAY_SANDBOX_KEY, prioritaire tant qu'il existe. Le supprimer pour encaisser en réel.
//  Nécessite les migrations 4 à 7.
//  Déploiement : supabase functions deploy paiement --no-verify-jwt
//  Pack étudiant (migration 5) : établissement, numéro et déclaration demandés au 1er achat.
// ================================================================
import { reponseJson, reponseOptions } from '../_shared/cors.ts';
import { clientAdmin, utilisateurConnecte } from '../_shared/supabase.ts';
import { adresseRetour, choisirCle, creerTransaction, modeCle, ErreurFedapay, estPayee, lireTransaction, LIMITE_PAIEMENTS_PAR_HEURE } from '../_shared/paiements.ts';

Deno.serve(async (req) => {
  try { return await traiter(req); } catch (e) {
    console.error(e);
    if (e instanceof ErreurFedapay) return reponseJson(req, { code: 'fedapay', erreur: 'Le service de paiement FedaPay ne répond pas correctement. Réessayez dans un instant.' }, 502);
    return reponseJson(req, { code: 'erreur', erreur: 'Erreur inattendue du serveur. Réessayez dans un instant.' }, 500);
  }
});

async function traiter(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return reponseOptions(req);
  if (req.method === 'GET') return reponseJson(req, { mode: modeCle(choisirCle((n) => Deno.env.get(n))) });
  if (req.method !== 'POST') return reponseJson(req, { erreur: 'Méthode non autorisée' }, 405);
  const u = await utilisateurConnecte(req);
  if (!u) return reponseJson(req, { code: 'session', erreur: 'Votre session a expiré : reconnectez-vous.' }, 401);
  let corps: any;
  try { corps = await req.json(); } catch { return reponseJson(req, { code: 'erreur', erreur: 'Requête invalide' }, 400); }

  const cle = choisirCle((n) => Deno.env.get(n));
  if (!['test', 'reel'].includes(modeCle(cle))) return reponseJson(req, { code: 'non_configure', erreur: 'Paiement non configuré : la clé secrète FedaPay (sk_…) est absente ou incorrecte dans Supabase.' }, 503);

  if (corps.action === 'creer') return await creer(req, u, cle, corps);
  if (corps.action === 'verifier') return await verifier(req, u, cle);
  return reponseJson(req, { code: 'erreur', erreur: 'Action inconnue' }, 400);
}

function sansErreur<T>(r: { data: T; error: any }): T {
  if (r.error) throw new Error('Base : ' + r.error.message);
  return r.data;
}

async function creer(req: Request, u: any, cle: string, corps: any): Promise<Response> {
  const admin = clientAdmin();
  const retour = adresseRetour(corps.retour, req.headers.get('Origin'));
  if (!retour) return reponseJson(req, { code: 'erreur', erreur: 'Adresse de retour invalide' }, 400);
  const plan: any = sansErreur(await admin.from('pulsar_plans').select('id,pack,libelle,prix,duree').eq('id', String(corps.plan || '')).eq('actif', true).maybeSingle());
  if (!plan) return reponseJson(req, { code: 'plan_inconnu', erreur: 'Cette formule n\'existe pas.' }, 400);

  const depuis = new Date(Date.now() - 3600_000).toISOString();
  const recents: any = sansErreur(await admin.from('paiements').select('id').eq('uid', u.user.id).gte('date_creation', depuis).limit(LIMITE_PAIEMENTS_PAR_HEURE));
  if (recents.length >= LIMITE_PAIEMENTS_PAR_HEURE) return reponseJson(req, { code: 'trop_de_demandes', erreur: 'Trop d\'essais de paiement. Réessayez dans une heure.' }, 429);

  if (plan.pack === 'etudiant') {
    const acces: any = sansErreur(await u.sb.rpc('pulsar_mon_acces'));
    if (acces.actif && acces.pack === 'professionnel') return reponseJson(req, { code: 'deja_professionnel', erreur: 'Vous avez déjà un accès Professionnel en cours. Vous pourrez prendre le pack Étudiant quand il sera terminé.' }, 409);
    const refus = await controlerEtudiant(admin, u.user.id, corps.etudiant);
    if (refus) return reponseJson(req, { code: refus.code, erreur: refus.erreur }, refus.statut);
  }

  const paiement: any = sansErreur(await admin.from('paiements').insert({ uid: u.user.id, plan_id: plan.id, montant: plan.prix, duree: plan.duree, mode: modeCle(cle) }).select('id').single());
  const t = await creerTransaction(cle, { montant: plan.prix, description: 'PULSAR-ECO-GROUP-AI — ' + (plan.pack === 'etudiant' ? 'Étudiant' : 'Professionnel') + ' — ' + plan.libelle, retour, email: u.user.email, paiementId: paiement.id });
  // Le numéro FedaPay est enregistré AVANT d'envoyer le client payer
  sansErreur(await admin.from('paiements').update({ fedapay_id: t.id }).eq('id', paiement.id));
  return reponseJson(req, { url: t.url });
}

// Contrôle automatique : déclaration enregistrée une fois, un numéro par compte, blocage possible par l'administrateur
async function controlerEtudiant(admin: any, uid: string, e: any): Promise<{ statut: number; code: string; erreur: string } | null> {
  const connu: any = sansErreur(await admin.from('etudiants').select('bloque').eq('uid', uid).maybeSingle());
  if (connu?.bloque) return { statut: 403, code: 'etudiant_bloque', erreur: 'Le pack Étudiant n\'est pas disponible pour ce compte. Choisissez le pack Professionnel ou écrivez-nous sur WhatsApp au +228 92 19 67 27.' };
  if (connu) return null;
  const etablissement = String(e?.etablissement || '').trim().replace(/\s+/g, ' '), numero = String(e?.numero || '').trim();
  if (!e) return { statut: 400, code: 'etudiant_requis', erreur: 'Indiquez votre établissement et votre numéro d\'étudiant.' };
  if (etablissement.length < 2 || etablissement.length > 120 || numero.length > 40 || numero.replace(/[^\p{L}\p{N}]/gu, '').length < 3 || !/\d/.test(numero))
    return { statut: 400, code: 'etudiant_invalide', erreur: 'Vérifiez le nom de l\'établissement et le numéro écrit sur votre carte d\'étudiant.' };
  if (e.declaration !== true) return { statut: 400, code: 'etudiant_invalide', erreur: 'Cochez la déclaration pour continuer.' };
  const { error } = await admin.from('etudiants').insert({ uid, etablissement, numero });
  if (error?.code === '23505') return { statut: 409, code: 'etudiant_utilise', erreur: 'Ce numéro d\'étudiant est déjà utilisé par un autre compte.' };
  if (error) throw new Error('Base : ' + error.message);
  return null;
}

async function verifier(req: Request, u: any, cle: string): Promise<Response> {
  const admin = clientAdmin();
  const depuis = new Date(Date.now() - 7 * 86400_000).toISOString();
  const liste: any = sansErreur(await admin.from('paiements').select('id,fedapay_id,montant').eq('uid', u.user.id)
    .is('date_validation', null).not('fedapay_id', 'is', null).gte('date_creation', depuis)
    .order('date_creation', { ascending: false }).limit(10));
  let enAttente = false, echec: unknown = null, valides = 0;
  for (const p of liste) {
    try {
      const t = await lireTransaction(cle, p.fedapay_id);
      if (estPayee(t, p)) { sansErreur(await admin.rpc('pulsar_valider_paiement', { p_fedapay_id: p.fedapay_id })); valides++; }
      else {
        if (t.statut === 'pending') enAttente = true;
        sansErreur(await admin.from('paiements').update({ statut: t.statut || 'inconnu' }).eq('id', p.id).is('date_validation', null));
      }
    } catch (e) { echec = e; console.error(e); }      // un paiement illisible n'empêche pas de vérifier les autres
  }
  if (echec && !valides) throw echec;
  return reponseJson(req, { acces: sansErreur(await u.sb.rpc('pulsar_mon_acces')), enAttente, confirmes: valides });
}
