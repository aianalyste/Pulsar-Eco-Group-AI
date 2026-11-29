// ================================================================
//  FONCTION SERVEUR « assistant » — Assistant IA + RAG avec sources
//  1. Vérifie l'utilisateur (jeton de session Supabase).
//  2. Lit le projet en base AVEC LES DROITS DE L'UTILISATEUR (RLS) :
//     impossible de lire le projet d'un autre compte.
//  3. Cherche les passages documentaires (plein texte + vecteurs).
//  4. Interroge le modèle Claude avec les consignes « pas d'invention ».
//  Secrets (jamais dans le code) :
//    supabase secrets set ANTHROPIC_API_KEY=...   (obligatoire)
//    supabase secrets set VOYAGE_API_KEY=...      (facultatif : recherche sémantique)
// ================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enTetesCors, reponseJson } from '../_shared/cors.ts';
import { resumerProjet, formaterPassages, CONSIGNES_SYSTEME } from '../_shared/rag.ts';

const MODELE = Deno.env.get('ANTHROPIC_MODEL') || 'claude-haiku-5-5';
const MODELE_EMBEDDING = Deno.env.get('VOYAGE_MODEL') || 'voyage-3.5';   // doit produire des vecteurs de 1024 dimensions

async function vecteurQuestion(texte: string): Promise<number[] | null> {
  const cle = Deno.env.get('VOYAGE_API_KEY');
  if (!cle) return null;
  try {
    const r = await fetch('https://api.voyageai.com/v1/embeddings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: [texte], model: MODELE_EMBEDDING, input_type: 'query', output_dimension: 1024 }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j.data?.[0]?.embedding ?? null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: enTetesCors });
  if (req.method !== 'POST') return reponseJson({ erreur: 'Méthode non autorisée' }, 405);

  const jeton = req.headers.get('Authorization') || '';
  if (!jeton.startsWith('Bearer ')) return reponseJson({ erreur: 'Connexion requise' }, 401);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: jeton } } });
  const { data: u, error: eu } = await sb.auth.getUser(jeton.slice(7));
  if (eu || !u?.user) return reponseJson({ erreur: 'Session invalide : reconnectez-vous' }, 401);

  let corps: any;
  try { corps = await req.json(); } catch { return reponseJson({ erreur: 'Requête invalide' }, 400); }
  const question = String(corps.question || '').trim().slice(0, 2000);
  if (!question) return reponseJson({ erreur: 'Question vide' }, 400);
  const historique = Array.isArray(corps.historique) ? corps.historique.slice(-6) : [];

  // Projet : lu en base avec les droits de l'utilisateur (RLS)
  let projet = null;
  if (corps.projetId) {
    const { data, error } = await sb.from('projets').select('reference,nom_projet,type_module,etape,statut,etat').eq('id', corps.projetId).single();
    if (error || !data) return reponseJson({ erreur: 'Projet introuvable ou accès refusé' }, 404);
    projet = data;
  }

  // Recherche documentaire hybride
  const vecteur = await vecteurQuestion(question);
  const { data: passages, error: ep } = await sb.rpc('rechercher_passages', { texte: question, vecteur, nombre: 6 });
  const { texte: extraits, sources } = formaterPassages(ep ? [] : (passages || []));

  const cle = Deno.env.get('ANTHROPIC_API_KEY');
  if (!cle) return reponseJson({ erreur: 'Assistant non configuré : clé ANTHROPIC_API_KEY absente côté serveur.' }, 503);

  const contexte = `DONNÉES DU PROJET (enregistrées en base) :\n${resumerProjet(projet)}\n\nEXTRAITS DOCUMENTAIRES :\n${extraits || '(aucun extrait trouvé pour cette question)'}`;
  const messages = [
    ...historique.filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.texte === 'string')
      .map((m: any) => ({ role: m.role, content: m.texte.slice(0, 2000) })),
    { role: 'user', content: `${contexte}\n\nQUESTION : ${question}` },
  ];

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': cle, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODELE, max_tokens: 1200, system: CONSIGNES_SYSTEME, messages }),
  });
  if (!r.ok) return reponseJson({ erreur: 'Service IA indisponible (' + r.status + '). Réessayez plus tard.' }, 502);
  const j = await r.json();
  const reponse = (j.content || []).map((b: any) => b.text || '').join('').trim();
  return reponseJson({ reponse, sources, rechercheSemantique: !!vecteur });
});
