// ================================================================
//  FONCTION SERVEUR « fedapay-webhook » — FedaPay prévient le serveur
//  Ouvre l'accès même si le client ferme la page juste après avoir payé.
//  Double contrôle : signature FedaPay, puis transaction relue dans l'API.
//  ⚠️ Secrets : FEDAPAY_SECRET_KEY et FEDAPAY_WEBHOOK_SECRET
//  Adresse à déclarer dans FedaPay > Webhooks (événement transaction.approved) :
//     https://VOTRE_REF_PROJET.supabase.co/functions/v1/fedapay-webhook
//  Déploiement : supabase functions deploy fedapay-webhook --no-verify-jwt
// ================================================================
import { clientAdmin } from '../_shared/supabase.ts';
import { estPayee, lireTransaction, signatureValide } from '../_shared/paiements.ts';

const repondre = (statut: number, message: string) => new Response(JSON.stringify({ message }), { status: statut, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return repondre(405, 'Méthode non autorisée');
  const cle = (Deno.env.get('FEDAPAY_SECRET_KEY') || '').trim();
  const secret = (Deno.env.get('FEDAPAY_WEBHOOK_SECRET') || '').trim();
  if (!cle || !secret) return repondre(503, 'Webhook non configuré');
  const brut = await req.text();
  if (!(await signatureValide(brut, req.headers.get('x-fedapay-signature'), secret))) return repondre(401, 'Signature invalide');
  try {
    const evt = JSON.parse(brut);
    const id = evt?.entity?.id ?? evt?.object_id;
    if (!String(evt?.name || '').startsWith('transaction.') || id === undefined) return repondre(200, 'Événement ignoré');
    const admin = clientAdmin();
    const { data: p, error } = await admin.from('paiements').select('fedapay_id,montant,date_validation').eq('fedapay_id', String(id)).maybeSingle();
    if (error) throw new Error(error.message);
    if (!p || p.date_validation) return repondre(200, 'Rien à faire');
    if (!estPayee(await lireTransaction(cle, p.fedapay_id), p)) return repondre(200, 'Pas encore payé');
    const r = await admin.rpc('pulsar_valider_paiement', { p_fedapay_id: p.fedapay_id });
    if (r.error) throw new Error(r.error.message);
    return repondre(200, 'Accès ouvert');
  } catch (e) {
    console.error(e);
    return repondre(500, 'Erreur');          // FedaPay renverra l'événement plus tard
  }
});
