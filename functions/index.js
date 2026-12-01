// ================================================================
//  PULSAR ECO GROUP — CLOUD FUNCTION : LECTURE DE FICHE TECHNIQUE (point 4)
//  ANCIENNE VERSION (pages v11 uniquement). Les pages actuelles utilisent
//  la fonction Supabase « lire-fiche » (supabase/functions/lire-fiche).
//  Reçoit une image en base64, appelle Google Gemini (vision) pour
//  extraire les caractéristiques, renvoie un JSON prêt à remplir.
//
//  ⚠️ CONFIGURATION (seulement si vous utilisez encore Firebase) :
//  1. Créer une clé sur https://aistudio.google.com/apikey
//  2. Dans le dossier functions/ :  firebase functions:config:set gemini.key="VOTRE_CLE_GEMINI"
//     (ou variable d'environnement GEMINI_API_KEY)
//  3. Déployer :  firebase deploy --only functions
// ================================================================

const functions = require("firebase-functions");
const fetch = require("node-fetch");

const PROMPTS = {
  panneau: `Tu regardes la fiche technique d'un panneau solaire photovoltaïque. Extrais UNIQUEMENT ces valeurs et réponds en JSON strict, sans texte autour :
{"fabricant":"","modele":"","puissance":0,"voc":0,"icc":0,"vmp":0,"imp":0}
puissance en W, voc/vmp en V, icc/imp en A. Si une valeur est illisible, mets null.`,
  batterie: `Tu regardes la fiche technique d'une batterie de stockage solaire. Extrais UNIQUEMENT ces valeurs et réponds en JSON strict, sans texte autour :
{"fabricant":"","modele":"","type":"","tension":0,"capaciteAh":0,"capaciteWh":0,"dod":0,"cycles":0}
type parmi: "Lithium-LiFePO4","Lithium-ion","GEL","AGM","OPzV / OPzS". tension en V, dod en fraction (ex 0.9 pour 90%). Si illisible, mets null.`,
  onduleur: `Tu regardes la fiche technique d'un onduleur/convertisseur solaire. Extrais UNIQUEMENT ces valeurs et réponds en JSON strict, sans texte autour :
{"fabricant":"","modele":"","puissanceNominale":0,"puissanceCrete":0,"tensionBatMin":0,"tensionBatMax":0,"vocMax":0,"mpptMin":0,"mpptMax":0,"imppMax":0,"type":""}
puissances en W, tensions en V, courant en A. type parmi "Hybride","Off-grid","On-grid". Si illisible, mets null.`
};

exports.lireFicheTechnique = functions.https.onCall(async (data, context) => {
  const { imageBase64, categorie } = data;
  if (!imageBase64 || !PROMPTS[categorie]) {
    throw new functions.https.HttpsError('invalid-argument', 'Image ou catégorie manquante (panneau|batterie|onduleur).');
  }

  const cfg = functions.config();
  const apiKey = (cfg.gemini && cfg.gemini.key) || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new functions.https.HttpsError('failed-precondition', 'Clé Gemini non configurée côté serveur.');
  }

  const mediaType = imageBase64.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
  const modele = process.env.GEMINI_MODEL || 'gemini-flash-latest';

  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modele + ':generateContent', {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [
        { inlineData: { mimeType: mediaType, data: imageBase64 } },
        { text: PROMPTS[categorie] }
      ] }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 4096, temperature: 0.1 }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new functions.https.HttpsError('internal', 'Erreur API lecture image : ' + errText);
  }

  const result = await response.json();
  const parts = (result.candidates && result.candidates[0] && result.candidates[0].content && result.candidates[0].content.parts) || [];
  const texte = parts.filter(p => !p.thought).map(p => p.text || '').join('').trim();

  try {
    const cleaned = texte.replace(/```json|```/g, '').trim();
    return { donnees: JSON.parse(cleaned) };
  } catch (e) {
    throw new functions.https.HttpsError('internal', 'Réponse IA non exploitable : ' + texte);
  }
});
