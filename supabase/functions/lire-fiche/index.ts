// ================================================================
//  FONCTION SERVEUR « lire-fiche » — lecture d'une fiche technique
//  en photo (panneau, batterie, onduleur) par le modèle Claude.
//  Remplace l'ancienne Cloud Function Firebase (functions/index.js).
//  Secret : supabase secrets set ANTHROPIC_API_KEY=...
// ================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import { enTetesCors, reponseJson } from '../_shared/cors.ts';

const MODELE = Deno.env.get('ANTHROPIC_MODEL_VISION') || 'claude-sonnet-5-5';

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
  if (req.method === 'OPTIONS') return new Response('ok', { headers: enTetesCors });
  const jeton = req.headers.get('Authorization') || '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: jeton } } });
  const { data: u } = await sb.auth.getUser(jeton.replace('Bearer ', ''));
  if (!u?.user) return reponseJson({ erreur: 'Connexion requise' }, 401);

  let corps: any;
  try { corps = await req.json(); } catch { return reponseJson({ erreur: 'Requête invalide' }, 400); }
  const { imageBase64, categorie } = corps;
  const mediaType = corps.mediaType === 'image/png' ? 'image/png' : 'image/jpeg';
  if (!imageBase64 || !PROMPTS[categorie]) return reponseJson({ erreur: 'Image ou catégorie manquante (panneau|batterie|onduleur).' }, 400);
  if (imageBase64.length > 8_000_000) return reponseJson({ erreur: 'Image trop lourde.' }, 413);

  const cle = Deno.env.get('ANTHROPIC_API_KEY');
  if (!cle) return reponseJson({ erreur: 'Clé ANTHROPIC_API_KEY non configurée côté serveur.' }, 503);

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': cle, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODELE, max_tokens: 500,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
        { type: 'text', text: PROMPTS[categorie] },
      ] }],
    }),
  });
  if (!r.ok) return reponseJson({ erreur: 'Lecture IA indisponible (' + r.status + ')' }, 502);
  const j = await r.json();
  const texte = (j.content || []).map((b: any) => b.text || '').join('').trim();
  try {
    return reponseJson({ donnees: JSON.parse(texte.replace(/```json|```/g, '').trim()) });
  } catch {
    return reponseJson({ erreur: 'Réponse IA non exploitable' }, 502);
  }
});
