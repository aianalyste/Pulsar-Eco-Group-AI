// ================================================================
//  PULSAR — APPELS À GOOGLE GEMINI (seul fournisseur d'IA du projet)
//  Utilisé par : assistant (questions + RAG), lire-fiche (photo de
//  fiche technique), indexeur RAG (vecteurs).
//
//  ⚠️ LA CLÉ GEMINI NE VA JAMAIS DANS LE CODE DU SITE.
//  Elle se met dans les secrets Supabase :
//     supabase secrets set GEMINI_API_KEY=VOTRE_CLE_GEMINI
//  (ou Supabase > Edge Functions > Secrets > Add new secret).
//  Noms également acceptés si vous l'avez déjà enregistrée ainsi :
//     GOOGLE_API_KEY, GOOGLE_GEMINI_API_KEY, GEMINI_KEY, CLE_GEMINI
//
//  Modèle : GEMINI_MODEL (facultatif). Sans réglage, on essaie dans
//  l'ordre la liste MODELES_PAR_DEFAUT et on garde le premier qui
//  répond (Google retire régulièrement d'anciens modèles).
//  Aucune dépendance : testable sous Node (tests/assistant.test.mjs).
// ================================================================

export const NOMS_SECRET_GEMINI = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GEMINI_API_KEY', 'GEMINI_KEY', 'CLE_GEMINI'];

export const MODELES_PAR_DEFAUT = [
  'gemini-flash-latest',       // alias Google : toujours le dernier modèle Flash
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash',
];

export const MODELE_EMBEDDING = 'gemini-embedding-001';
export const DIMENSION_EMBEDDING = 1024;   // = colonne vector(1024) de la base documentaire
const API = 'https://generativelanguage.googleapis.com/v1beta';

type LireEnv = (nom: string) => string | undefined;

// Trouve la clé Gemini parmi les noms de secret acceptés
export function trouverCleGemini(lireEnv: LireEnv): { cle: string | null; nom: string | null } {
  for (const nom of NOMS_SECRET_GEMINI) {
    const v = (lireEnv(nom) || '').trim();
    if (v) return { cle: v, nom };
  }
  return { cle: null, nom: null };
}

export function listeModeles(lireEnv: LireEnv): string[] {
  const impose = (lireEnv('GEMINI_MODEL') || '').trim();
  return impose ? [impose, ...MODELES_PAR_DEFAUT.filter((m) => m !== impose)] : MODELES_PAR_DEFAUT.slice();
}

export class ErreurGemini extends Error {
  statut: number; code: string;
  constructor(message: string, statut: number, code: string) { super(message); this.statut = statut; this.code = code; }
}

// Traduit une erreur Google en message clair (français simple)
export function expliquerErreurGemini(statut: number, corps: any): ErreurGemini {
  const msg = String(corps?.error?.message || '');
  const raison = JSON.stringify(corps?.error?.details || '') + ' ' + String(corps?.error?.status || '');
  if (statut === 400 && /API key not valid|API_KEY_INVALID/i.test(msg + raison))
    return new ErreurGemini('La clé Gemini est refusée par Google (clé invalide ou mal copiée). Recopiez-la depuis Google AI Studio dans le secret GEMINI_API_KEY.', statut, 'cle_invalide');
  if (statut === 403)
    return new ErreurGemini('Google refuse l\'accès avec cette clé (API « Generative Language » non activée, clé restreinte ou pays non autorisé). Créez une clé sur https://aistudio.google.com/apikey.', statut, 'acces_refuse');
  if (statut === 429)
    return new ErreurGemini('Quota Gemini dépassé (trop de questions en peu de temps ou quota gratuit épuisé). Réessayez dans une minute ou activez la facturation dans Google AI Studio.', statut, 'quota');
  if (statut === 404 || (statut === 400 && /not found|not supported|is not available/i.test(msg)))
    return new ErreurGemini('Modèle Gemini indisponible : ' + msg, statut, 'modele_indisponible');
  if (statut >= 500)
    return new ErreurGemini('Le service Gemini est momentanément indisponible. Réessayez dans quelques instants.', statut, 'service_indisponible');
  return new ErreurGemini('Erreur Gemini (' + statut + ') : ' + (msg || 'réponse inattendue'), statut, 'autre');
}

// Extrait le texte d'une réponse generateContent
export function texteReponse(j: any): string {
  const c = j?.candidates?.[0];
  if (!c) {
    if (j?.promptFeedback?.blockReason) throw new ErreurGemini('Question bloquée par le filtre de sécurité de Gemini (' + j.promptFeedback.blockReason + '). Reformulez la question.', 200, 'bloque');
    throw new ErreurGemini('Réponse Gemini vide.', 200, 'vide');
  }
  const t = (c.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('').trim();
  if (!t) {
    if (c.finishReason === 'SAFETY') throw new ErreurGemini('Réponse bloquée par le filtre de sécurité de Gemini. Reformulez la question.', 200, 'bloque');
    throw new ErreurGemini('Réponse Gemini vide (' + (c.finishReason || 'inconnue') + ').', 200, 'vide');
  }
  return t;
}

let MODELE_RETENU: string | null = null;   // mémorisé tant que la fonction reste chaude

export type MessageIA = { role: 'user' | 'assistant'; texte: string; image?: { mimeType: string; base64: string } };

// Un autre modèle peut répondre : modèle supprimé, saturé (5xx, délai dépassé) ou quota propre à ce modèle épuisé
const CODES_AUTRE_MODELE = ['modele_indisponible', 'service_indisponible', 'quota'];
const DELAI_RELAIS = 8_000, DELAI_TOTAL = 90_000;

// Appel generateContent avec repli automatique sur le modèle suivant
export async function genererTexte(opts: {
  cle: string; modeles: string[]; systeme?: string; messages: MessageIA[];
  maxTokens?: number; json?: boolean; temperature?: number; fetchFn?: typeof fetch;
}): Promise<{ texte: string; modele: string }> {
  const f = opts.fetchFn || fetch;
  const corps: any = {
    contents: opts.messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [
        ...(m.image ? [{ inlineData: { mimeType: m.image.mimeType, data: m.image.base64 } }] : []),
        { text: m.texte },
      ],
    })),
    generationConfig: { maxOutputTokens: opts.maxTokens || 8192, temperature: opts.temperature ?? 0.2 },
  };
  if (opts.systeme) corps.systemInstruction = { parts: [{ text: opts.systeme }] };
  if (opts.json) corps.generationConfig.responseMimeType = 'application/json';

  const essais = MODELE_RETENU ? [MODELE_RETENU, ...opts.modeles.filter((m) => m !== MODELE_RETENU)] : opts.modeles;
  const file = essais.slice(), arret = new AbortController();
  const limite = setTimeout(() => arret.abort(), DELAI_TOTAL);

  // Un appel : { texte } si réussi, { err } sinon (ne rejette jamais)
  const appeler = async (modele: string): Promise<{ modele: string; texte?: string; err?: ErreurGemini }> => {
    try {
      const r = await f(`${API}/models/${encodeURIComponent(modele)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.cle },
        body: JSON.stringify(corps),
        signal: arret.signal,
      });
      let j: any = null;
      try { j = await r.json(); } catch { j = null; }
      if (r.ok && j) return { modele, texte: texteReponse(j) };
      const err = expliquerErreurGemini(r.ok ? 502 : r.status, j);
      console.error(`Gemini ${modele} : ${err.statut} ${String(j?.error?.message || '').slice(0, 200)}`);
      return { modele, err };
    } catch (e) {
      if (e instanceof ErreurGemini) return { modele, err: e };
      if (arret.signal.aborted) return { modele, err: expliquerErreurGemini(504, null) };
      return { modele, err: new ErreurGemini('Impossible de joindre Google Gemini depuis le serveur (réseau).', 0, 'reseau') };
    }
  };

  let derniere: ErreurGemini | null = null;
  const enCours = new Map<string, ReturnType<typeof appeler>>();
  try {
    while (!arret.signal.aborted && (file.length || enCours.size)) {
      if (file.length) { const m = file.shift()!; enCours.set(m, appeler(m)); }
      let minuterie: ReturnType<typeof setTimeout> | undefined;
      const patience = new Promise<null>((ok) => { if (file.length) minuterie = setTimeout(() => ok(null), DELAI_RELAIS); });
      const res = await Promise.race([...enCours.values(), patience]);
      clearTimeout(minuterie);
      if (!res) continue;                       // trop lent : on interroge aussi le modèle suivant, le premier qui répond gagne
      enCours.delete(res.modele);
      if (!res.err) { MODELE_RETENU = res.modele; return { texte: res.texte!, modele: res.modele }; }
      if (!CODES_AUTRE_MODELE.includes(res.err.code)) throw res.err;   // clé refusée… : inutile d'essayer un autre modèle
      if (!derniere || derniere.code === 'modele_indisponible') derniere = res.err;   // garde le message le plus utile
      if (MODELE_RETENU === res.modele) MODELE_RETENU = null;
    }
  } finally { clearTimeout(limite); arret.abort(); }
  throw derniere || new ErreurGemini('Aucun modèle Gemini disponible.', 404, 'modele_indisponible');
}

// Normalise un vecteur (obligatoire pour gemini-embedding-001 en dimension réduite)
export function normaliser(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return n > 0 ? v.map((x) => x / n) : v;
}

// Vecteur d'un texte (RETRIEVAL_QUERY pour une question, RETRIEVAL_DOCUMENT pour un passage)
export async function vecteurTexte(opts: {
  cle: string; texte: string; type: 'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT'; titre?: string; fetchFn?: typeof fetch;
}): Promise<number[]> {
  const f = opts.fetchFn || fetch;
  const texte = (opts.titre ? opts.titre + '\n' : '') + opts.texte;
  const corps: any = {
    content: { parts: [{ text: texte.slice(0, 8000) }] },
    taskType: opts.type,
    outputDimensionality: DIMENSION_EMBEDDING,
  };
  const r = await f(`${API}/models/${MODELE_EMBEDDING}:embedContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.cle },
    body: JSON.stringify(corps),
  });
  let j: any = null;
  try { j = await r.json(); } catch { j = null; }
  if (!r.ok) throw expliquerErreurGemini(r.status, j);
  const valeurs = j?.embedding?.values || j?.embeddings?.[0]?.values;
  if (!Array.isArray(valeurs) || valeurs.length !== DIMENSION_EMBEDDING) throw new ErreurGemini('Vecteur Gemini inattendu.', 200, 'vecteur');
  return normaliser(valeurs);
}

// Pour les tests
export function _reinitialiserModeleRetenu() { MODELE_RETENU = null; }
