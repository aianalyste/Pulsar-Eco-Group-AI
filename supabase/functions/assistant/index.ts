// ================================================================
//  FONCTION SERVEUR « assistant » — Assistant IA (Google Gemini) + RAG
//  1. Vérifie l'utilisateur (jeton de session Supabase).
//  2. Lit le projet en base AVEC LES DROITS DE L'UTILISATEUR (RLS) :
//     impossible de lire le projet d'un autre compte.
//  3. Cherche les passages documentaires (plein texte + vecteurs Gemini).
//  4. Interroge Gemini avec les consignes « pas d'invention, sources ».
//
//  ⚠️ Secret à créer dans Supabase (jamais dans le code) :
//     supabase secrets set GEMINI_API_KEY=VOTRE_CLE_GEMINI
//  Facultatif : GEMINI_MODEL (ex. gemini-3.5-flash), ALLOWED_ORIGIN.
//
//  Diagnostic : POST {"diagnostic": true} (bouton « Tester la connexion »
//  du panneau de l'assistant) → indique si la clé est trouvée et si
//  Gemini répond, sans jamais afficher la clé.
// ================================================================
import { reponseJson, reponseOptions } from '../_shared/cors.ts';
import { utilisateurConnecte } from '../_shared/supabase.ts';
import { refusSansAbonnement } from '../_shared/acces.ts';
import { resumerProjet, formaterPassages, CONSIGNES_SYSTEME, CONSIGNE_ANGLAIS } from '../_shared/rag.ts';
import { trouverCleGemini, listeModeles, genererTexte, vecteurTexte, ErreurGemini, NOMS_SECRET_GEMINI } from '../_shared/gemini.ts';

const lireEnv = (n: string) => Deno.env.get(n);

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
  try { corps = await req.json(); } catch { return reponseJson(req, { erreur: 'Requête invalide' }, 400); }

  const { cle, nom } = trouverCleGemini(lireEnv);

  // ---------- Diagnostic (aucune donnée de projet, aucune clé renvoyée)
  if (corps.diagnostic) {
    const u = await utilisateurConnecte(req);
    const secretsVus = Object.keys(Deno.env.toObject()).filter((k) => /GEMINI|GOOGLE/i.test(k));
    const rapport: any = {
      fonction: 'assistant déployée',
      session: u ? 'valide' : 'absente ou expirée',
      cle_gemini: cle ? `trouvée (secret ${nom})` : `ABSENTE — créez le secret GEMINI_API_KEY (noms acceptés : ${NOMS_SECRET_GEMINI.join(', ')})`,
      secrets_google_presents: secretsVus,
    };
    if (cle) {
      try {
        const r = await genererTexte({ cle, modeles: listeModeles(lireEnv), messages: [{ role: 'user', texte: 'Réponds seulement : OK' }], maxTokens: 512 });
        rapport.gemini = 'répond correctement';
        rapport.modele = r.modele;
      } catch (e) {
        rapport.gemini = (e as Error).message;
      }
      try {
        await vecteurTexte({ cle, texte: 'test', type: 'RETRIEVAL_QUERY' });
        rapport.recherche_semantique = 'active (gemini-embedding-001)';
      } catch (e) {
        rapport.recherche_semantique = 'indisponible : ' + (e as Error).message + ' (la recherche par mots-clés reste active)';
      }
    }
    return reponseJson(req, { diagnostic: rapport });
  }

  // ---------- Question
  const u = await utilisateurConnecte(req);
  if (!u) return reponseJson(req, { erreur: 'Votre session a expiré : déconnectez-vous puis reconnectez-vous.' }, 401);
  const sb = u.sb;
  const refus = await refusSansAbonnement(req, u.sb);
  if (refus) return refus;

  const question = String(corps.question || '').trim().slice(0, 2000);
  if (!question) return reponseJson(req, { erreur: 'Écrivez votre question.' }, 400);
  const historique = Array.isArray(corps.historique) ? corps.historique.slice(-6) : [];

  if (!cle) return reponseJson(req, { erreur: 'Assistant non configuré : la clé Gemini est introuvable côté serveur. Dans Supabase > Edge Functions > Secrets, créez le secret GEMINI_API_KEY avec votre clé, puis réessayez.' }, 503);

  // Projet : lu en base avec les droits de l'utilisateur (RLS)
  let projet = null;
  if (corps.projetId) {
    const { data, error } = await sb.from('projets').select('reference,nom_projet,type_module,etape,statut,etat').eq('id', corps.projetId).single();
    if (error || !data) return reponseJson(req, { erreur: 'Projet introuvable ou accès refusé.' }, 404);
    projet = data;
  }

  // Recherche documentaire hybride (le vecteur est facultatif : en cas d'échec, plein texte seul)
  let vecteur: number[] | null = null;
  try { vecteur = await vecteurTexte({ cle, texte: question, type: 'RETRIEVAL_QUERY' }); } catch { vecteur = null; }
  let { data: passages, error: ep } = await sb.rpc('rechercher_passages', { texte: question, vecteur, nombre: 6 });
  if (ep && vecteur) ({ data: passages, error: ep } = await sb.rpc('rechercher_passages', { texte: question, vecteur: null, nombre: 6 }));
  const { texte: extraits, sources } = formaterPassages(ep ? [] : (passages || []));

  const contexte = `DONNÉES DU PROJET (enregistrées en base) :\n${resumerProjet(projet)}\n\nEXTRAITS DOCUMENTAIRES :\n${extraits || '(aucun extrait trouvé pour cette question)'}`;
  const messages = [
    ...historique.filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.texte === 'string' && m.texte)
      .map((m: any) => ({ role: m.role, texte: m.texte.slice(0, 2000) })),
    { role: 'user' as const, texte: `${contexte}\n\nQUESTION : ${question}` },
  ];

  try {
    const r = await genererTexte({ cle, modeles: listeModeles(lireEnv), systeme: CONSIGNES_SYSTEME + (corps.langue === 'en' ? CONSIGNE_ANGLAIS : ''), messages });
    return reponseJson(req, { reponse: r.texte, sources, rechercheSemantique: !!vecteur, modele: r.modele });
  } catch (e) {
    const err = e as ErreurGemini;
    return reponseJson(req, { erreur: err.message, code: err.code }, err.statut === 429 ? 429 : 502);
  }
}
