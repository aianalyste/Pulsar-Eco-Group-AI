// ================================================================
//  FONCTION SERVEUR « creer-compte » — inscription immédiate
//  Le client saisit email + mot de passe → le compte est créé ET
//  confirmé tout de suite → il est connecté. Aucun email à ouvrir,
//  aucun compte à créer à la main par l'administrateur.
//  Sécurité : mot de passe 8 caractères min., 10 créations max par
//  heure et par adresse IP, aucun compte actif n'est jamais modifié.
//  Utilise la clé service_role fournie automatiquement par Supabase
//  (rien à configurer). Nécessite la migration 3.
//  Déploiement : supabase functions deploy creer-compte --no-verify-jwt
// ================================================================
import { reponseJson, reponseOptions } from '../_shared/cors.ts';
import { clientAdmin } from '../_shared/supabase.ts';
import { creerOuReparerCompte } from '../_shared/comptes.ts';

Deno.serve(async (req) => {
  try { return await traiter(req); } catch (e) {
    console.error(e);
    return reponseJson(req, { code: 'erreur', erreur: 'Erreur inattendue du serveur. Réessayez dans un instant.' }, 500);
  }
});

async function traiter(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return reponseOptions(req);
  if (req.method !== 'POST') return reponseJson(req, { erreur: 'Méthode non autorisée' }, 405);
  let corps: any;
  try { corps = await req.json(); } catch { return reponseJson(req, { code: 'erreur', erreur: 'Requête invalide' }, 400); }

  const admin = clientAdmin();
  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || 'inconnue').split(',')[0].trim();

  const r = await creerOuReparerCompte({
    creerUtilisateur: async (email, mdp) => {
      const { error } = await admin.auth.admin.createUser({ email, password: mdp, email_confirm: true });
      return error ? { erreur: { code: (error as any).code, message: error.message, status: (error as any).status } } : {};
    },
    chercherCompte: async (email) => {
      const { data } = await admin.rpc('pulsar_compte_par_email', { p_email: email });
      const l = Array.isArray(data) ? data[0] : data;
      return l ? { id: l.id, confirme: !!l.confirme } : null;
    },
    confirmerAvecMotDePasse: async (id, mdp) => {
      const { error } = await admin.auth.admin.updateUserById(id, { password: mdp, email_confirm: true });
      return error ? { erreur: { message: error.message } } : {};
    },
    nombreInscriptionsRecentes: async (ipCible) => {
      const depuis = new Date(Date.now() - 3600_000).toISOString();
      const { count } = await admin.from('pulsar_inscriptions').select('id', { count: 'exact', head: true }).eq('ip', ipCible).gte('date_creation', depuis);
      return count || 0;
    },
    journaliser: async (ipCible) => { await admin.from('pulsar_inscriptions').insert({ ip: ipCible }); },
  }, corps.email, corps.motDePasse, ip);

  return reponseJson(req, { code: r.code, message: r.message, ...(r.statut >= 400 ? { erreur: r.message } : {}) }, r.statut);
}
