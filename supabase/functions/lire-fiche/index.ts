// ================================================================
//  FONCTION SERVEUR « lire-fiche » — lecture d'une fiche technique
//  en photo (panneau, batterie, onduleur) par Google Gemini (vision).
//  ⚠️ Même secret que l'assistant : supabase secrets set GEMINI_API_KEY=VOTRE_CLE_GEMINI
// ================================================================
import { reponseJson, reponseOptions } from '../_shared/cors.ts';
import { utilisateurConnecte } from '../_shared/supabase.ts';
import { refusSansAbonnement } from '../_shared/acces.ts';
import { trouverCleGemini, listeModeles, genererTexte, ErreurGemini } from '../_shared/gemini.ts';

const lireEnv = (n: string) => Deno.env.get(n);

const PROMPTS: Record<string, string> = {
  panneau: `Tu regardes la fiche technique d'un panneau solaire photovoltaïque. Extrais UNIQUEMENT ces valeurs et réponds en JSON strict, sans texte autour :
{"fabricant":"","modele":"","puissance":0,"voc":0,"icc":0,"vmp":0,"imp":0}
puissance en W, voc/vmp en V, icc/imp en A. Si une valeur est illisible ou absente, mets null. N'invente rien.`,
  batterie: `Tu regardes la fiche technique d'une batterie de stockage solaire. Extrais UNIQUEMENT ces valeurs et réponds en JSON strict, sans texte autour :
{"fabricant":"","modele":"","type":"","tension":0,"capaciteAh":0,"capaciteWh":0,"dod":0,"cycles":0}
type parmi: "Lithium-LiFePO4","Lithium-ion","GEL","AGM","OPzV / OPzS". tension en V, dod en fraction. Si illisible ou absent, mets null. N'invente rien.`,
  onduleur: `Tu regardes la fiche technique d'un onduleur solaire. Extrais UNIQUEMENT ces valeurs et réponds en JSON strict, sans texte autour :
{"fabricant":"","modele":"","puissanceNominale":0,"puissanceCrete":0,"tensionBatMin":0,"tensionBatMax":0,"vocMax":0,"mpptMin":0,"mpptMax":0,"imppMax":0,"type":""}
vocMax = tension PV maximale ABSOLUE (pas la plage MPPT). imppMax = courant max par MPPT. Puissances en W, tensions en V, courant en A. type parmi "Hybride","Off-grid","On-grid". Si illisible ou absent, mets null. N'invente rien.`,
};

Deno.serve(async (req) => {
  try { return await traiter(req); } catch (e) {
    console.error(e);
    return reponseJson(req, { code: 'erreur', erreur: 'Erreur inattendue du serveur. Réessayez dans un instant.' }, 500);
  }
});

async function traiter(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return reponseOptions(req);
  if (req.method !== 'POST') return reponseJson(req, { erreur: 'Méthode non autorisée' }, 405);
  const u = await utilisateurConnecte(req);
  if (!u) return reponseJson(req, { erreur: 'Votre session a expiré : reconnectez-vous.' }, 401);
  const refus = await refusSansAbonnement(req, u.sb);
  if (refus) return refus;

  let corps: any;
  try { corps = await req.json(); } catch { return reponseJson(req, { erreur: 'Requête invalide' }, 400); }
  const { imageBase64, categorie } = corps;
  const mimeType = ['image/png', 'image/webp'].includes(corps.mediaType) ? corps.mediaType : 'image/jpeg';
  if (!imageBase64 || !PROMPTS[categorie]) return reponseJson(req, { erreur: 'Image ou catégorie manquante (panneau|batterie|onduleur).' }, 400);
  if (imageBase64.length > 8_000_000) return reponseJson(req, { erreur: 'Photo trop lourde : reprenez-la en plus petit.' }, 413);

  const { cle } = trouverCleGemini(lireEnv);
  if (!cle) return reponseJson(req, { erreur: 'Lecture par photo non configurée : créez le secret GEMINI_API_KEY dans Supabase.' }, 503);

  try {
    const r = await genererTexte({
      cle, modeles: listeModeles(lireEnv), json: true, maxTokens: 4096,
      messages: [{ role: 'user', texte: PROMPTS[categorie], image: { mimeType, base64: imageBase64 } }],
    });
    try {
      return reponseJson(req, { donnees: JSON.parse(r.texte.replace(/```json|```/g, '').trim()) });
    } catch {
      return reponseJson(req, { erreur: 'La photo n\'a pas pu être lue : reprenez-la bien nette, de face, ou saisissez les valeurs à la main.' }, 502);
    }
  } catch (e) {
    const err = e as ErreurGemini;
    return reponseJson(req, { erreur: err.message, code: err.code }, err.statut === 429 ? 429 : 502);
  }
}
