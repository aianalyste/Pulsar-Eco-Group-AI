// Fonctions serveur (TypeScript, testé sous Node 22) : Gemini, CORS, création de compte, irradiation.
// Les appels réseau sont simulés : on vérifie EXACTEMENT ce qui est envoyé à Google
// et comment chaque réponse (succès, clé invalide, quota, modèle retiré) est traitée.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.Deno = { env: { get: () => undefined, toObject: () => ({}) } };   // cors.ts lit ALLOWED_ORIGIN au chargement
const G = await import('../supabase/functions/_shared/gemini.ts');
const CORS = await import('../supabase/functions/_shared/cors.ts');
const CPT = await import('../supabase/functions/_shared/comptes.ts');
const IRR = await import('../supabase/functions/_shared/irradiation.ts');

function faux(reponses) {
  const appels = [];
  const f = async (url, init) => {
    appels.push({ url, init, corps: init && init.body ? JSON.parse(init.body) : null });
    const r = reponses.shift();
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.json };
  };
  return { f, appels };
}
const OK = (texte) => ({ status: 200, json: { candidates: [{ content: { role: 'model', parts: [{ text: texte }] }, finishReason: 'STOP' }] } });

// ---------------------------------------------------------------- Gemini
test('Gemini : la clé est trouvée sous GEMINI_API_KEY ou un nom équivalent, jamais ailleurs', () => {
  assert.deepEqual(G.trouverCleGemini((n) => ({ GEMINI_API_KEY: ' abc ' }[n])), { cle: 'abc', nom: 'GEMINI_API_KEY' });
  assert.deepEqual(G.trouverCleGemini((n) => ({ GOOGLE_API_KEY: 'k' }[n])), { cle: 'k', nom: 'GOOGLE_API_KEY' });
  assert.deepEqual(G.trouverCleGemini(() => undefined), { cle: null, nom: null });
  assert.equal(G.listeModeles((n) => (n === 'GEMINI_MODEL' ? 'gemini-x' : undefined))[0], 'gemini-x');
  assert.equal(G.listeModeles(() => undefined)[0], 'gemini-flash-latest');
});

test('Gemini : requête generateContent conforme (URL, clé en en-tête, rôles user/model, consignes système)', async () => {
  G._reinitialiserModeleRetenu();
  const { f, appels } = faux([OK('Bonjour')]);
  const r = await G.genererTexte({ cle: 'CLE', modeles: ['gemini-a'], systeme: 'SYS', fetchFn: f,
    messages: [{ role: 'user', texte: 'q1' }, { role: 'assistant', texte: 'r1' }, { role: 'user', texte: 'q2' }] });
  assert.equal(r.texte, 'Bonjour'); assert.equal(r.modele, 'gemini-a');
  const a = appels[0];
  assert.equal(a.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-a:generateContent');
  assert.equal(a.init.headers['x-goog-api-key'], 'CLE');
  assert.ok(!a.url.includes('CLE'), 'la clé ne doit pas apparaître dans l\'URL');
  assert.deepEqual(a.corps.contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.deepEqual(a.corps.systemInstruction, { parts: [{ text: 'SYS' }] });
  assert.equal(a.corps.contents[2].parts[0].text, 'q2');
});

test('Gemini : photo envoyée en inlineData + réponse JSON demandée (lecture de fiche)', async () => {
  G._reinitialiserModeleRetenu();
  const { f, appels } = faux([OK('{"puissance":550}')]);
  await G.genererTexte({ cle: 'K', modeles: ['m'], json: true, fetchFn: f, messages: [{ role: 'user', texte: 'Lis', image: { mimeType: 'image/jpeg', base64: 'QUJD' } }] });
  assert.deepEqual(appels[0].corps.contents[0].parts[0], { inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
  assert.equal(appels[0].corps.generationConfig.responseMimeType, 'application/json');
});

test('Gemini : modèle retiré (404) → essai automatique du modèle suivant, puis mémorisé', async () => {
  G._reinitialiserModeleRetenu();
  const { f, appels } = faux([{ status: 404, json: { error: { code: 404, message: 'models/vieux is not found for API version v1beta', status: 'NOT_FOUND' } } }, OK('ok'), OK('ok2')]);
  const r = await G.genererTexte({ cle: 'K', modeles: ['vieux', 'recent'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] });
  assert.equal(r.modele, 'recent');
  assert.equal(appels.length, 2);
  await G.genererTexte({ cle: 'K', modeles: ['vieux', 'recent'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] });
  assert.match(appels[2].url, /recent:generateContent/);
});

test('Gemini : modèle saturé (503) ou quota épuisé (429) → modèle suivant ; tous en panne → message clair', async () => {
  G._reinitialiserModeleRetenu();
  const sature = { status: 503, json: { error: { code: 503, message: 'The model is overloaded', status: 'UNAVAILABLE' } } };
  const quota = { status: 429, json: { error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } } };
  const disparu = { status: 404, json: { error: { code: 404, message: 'not found', status: 'NOT_FOUND' } } };
  let { f } = faux([sature, quota, OK('ok')]);
  assert.equal((await G.genererTexte({ cle: 'K', modeles: ['a', 'b', 'c'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] })).modele, 'c');
  G._reinitialiserModeleRetenu();
  ({ f } = faux([disparu, sature, disparu]));
  await assert.rejects(G.genererTexte({ cle: 'K', modeles: ['a', 'b', 'c'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] }), (e) => e.code === 'service_indisponible');
});

test('Gemini : modèle qui ne répond pas → le suivant prend le relais après 8 s', async () => {
  G._reinitialiserModeleRetenu();
  let annule = false;
  const f = (url, init) => (url.includes('/lent:') ? new Promise((_, ko) => init.signal.addEventListener('abort', () => { annule = true; ko(new Error('abort')); }))
    : Promise.resolve(new Response(JSON.stringify(OK('ok').json), { status: 200 })));
  const debut = Date.now();
  assert.equal((await G.genererTexte({ cle: 'K', modeles: ['lent', 'b'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] })).modele, 'b');
  assert.ok(Date.now() - debut < 9500); assert.equal(annule, true, 'l\'appel lent est arrêté');
});

test('Gemini : clé invalide → message clair, sans réessayer d\'autres modèles ; quota → message clair', async () => {
  G._reinitialiserModeleRetenu();
  let { f, appels } = faux([{ status: 400, json: { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } } }]);
  await assert.rejects(G.genererTexte({ cle: 'K', modeles: ['a', 'b'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] }), (e) => e.code === 'cle_invalide' && /clé Gemini est refusée/.test(e.message));
  assert.equal(appels.length, 1);
  ({ f } = faux([{ status: 429, json: { error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } } }]));
  await assert.rejects(G.genererTexte({ cle: 'K', modeles: ['a'], fetchFn: f, messages: [{ role: 'user', texte: 'x' }] }), (e) => e.code === 'quota' && /Quota Gemini/.test(e.message));
});

test('Gemini : réponse avec « pensées » filtrées, réponse bloquée signalée', () => {
  assert.equal(G.texteReponse({ candidates: [{ content: { parts: [{ text: 'réflexion', thought: true }, { text: 'Réponse' }] } }] }), 'Réponse');
  assert.throws(() => G.texteReponse({ promptFeedback: { blockReason: 'SAFETY' } }), /bloquée/);
});

test('Gemini : vecteur de 1024 dimensions, normalisé, tâche RETRIEVAL_QUERY', async () => {
  const brut = Array.from({ length: 1024 }, (_, i) => (i === 0 ? 3 : i === 1 ? 4 : 0));
  const { f, appels } = faux([{ status: 200, json: { embedding: { values: brut } } }]);
  const v = await G.vecteurTexte({ cle: 'K', texte: 'onduleur', type: 'RETRIEVAL_QUERY', fetchFn: f });
  assert.equal(v.length, 1024); assert.ok(Math.abs(v[0] - 0.6) < 1e-9 && Math.abs(v[1] - 0.8) < 1e-9);
  assert.match(appels[0].url, /gemini-embedding-001:embedContent$/);
  assert.equal(appels[0].corps.taskType, 'RETRIEVAL_QUERY');
  assert.equal(appels[0].corps.outputDimensionality, 1024);
});

// ---------------------------------------------------------------- CORS
test('CORS : une adresse avec chemin est ramenée à l\'origine ; origine du site renvoyée', () => {
  const a = CORS.originesAutorisees('https://aianalyste.github.io/Pulsar-Eco-Group-AI/, https://exemple.com');
  assert.deepEqual(a, ['https://aianalyste.github.io', 'https://exemple.com']);
  assert.equal(CORS.origineReponse('https://aianalyste.github.io', a), 'https://aianalyste.github.io');
  assert.equal(CORS.origineReponse('https://exemple.com', a), 'https://exemple.com');
  assert.equal(CORS.origineReponse('http://127.0.0.1:5500', a), 'http://127.0.0.1:5500');
  assert.equal(CORS.origineReponse('https://pirate.com', a), 'https://aianalyste.github.io');
  assert.equal(CORS.origineReponse('https://nimporte.com', []), '*');
});

// ---------------------------------------------------------------- Création de compte
function depsComptes(etat) {
  return {
    journal: [],
    creerUtilisateur: async (email) => (etat.comptes[email] ? { erreur: { code: 'email_exists', message: 'A user with this email address has already been registered', status: 422 } } : (etat.comptes[email] = { id: 'id-' + email, confirme: true, mdp: 'x' }, {})),
    chercherCompte: async (email) => etat.comptes[email] || null,
    confirmerAvecMotDePasse: async (id, mdp) => { const c = Object.values(etat.comptes).find((x) => x.id === id); c.confirme = true; c.mdp = mdp; return {}; },
    nombreInscriptionsRecentes: async (ip) => etat.journal.filter((x) => x === ip).length,
    journaliser: async (ip) => { etat.journal.push(ip); },
  };
}

test('Création de compte : immédiate et confirmée (aucun email à ouvrir)', async () => {
  const etat = { comptes: {}, journal: [] };
  const r = await CPT.creerOuReparerCompte(depsComptes(etat), ' Kossi@Gmail.com ', 'motdepasse1', '1.1.1.1');
  assert.equal(r.code, 'cree'); assert.equal(r.statut, 201);
  assert.equal(etat.comptes['kossi@gmail.com'].confirme, true);
});

test('Création de compte : ancien compte bloqué « non confirmé » → activé avec le mot de passe saisi', async () => {
  const etat = { comptes: { 'ama@yahoo.fr': { id: 'u1', confirme: false, mdp: 'ancien' } }, journal: [] };
  const r = await CPT.creerOuReparerCompte(depsComptes(etat), 'ama@yahoo.fr', 'nouveau123', 'ip');
  assert.equal(r.code, 'repare');
  assert.deepEqual(etat.comptes['ama@yahoo.fr'], { id: 'u1', confirme: true, mdp: 'nouveau123' });
});

test('Création de compte : un compte ACTIF n\'est jamais modifié', async () => {
  const etat = { comptes: { 'a@b.fr': { id: 'u2', confirme: true, mdp: 'secret' } }, journal: [] };
  const r = await CPT.creerOuReparerCompte(depsComptes(etat), 'a@b.fr', 'autreMotDePasse', 'ip');
  assert.equal(r.code, 'compte_existe'); assert.equal(r.statut, 409);
  assert.equal(etat.comptes['a@b.fr'].mdp, 'secret');
});

test('Création de compte : email invalide, mot de passe court, limite de 10 par heure et par IP', async () => {
  const etat = { comptes: {}, journal: [] };
  assert.equal((await CPT.creerOuReparerCompte(depsComptes(etat), 'kossi', 'motdepasse1', 'ip')).code, 'email_invalide');
  assert.equal((await CPT.creerOuReparerCompte(depsComptes(etat), 'k@g.com', '123', 'ip')).code, 'mot_de_passe_court');
  for (let i = 0; i < 10; i++) assert.equal((await CPT.creerOuReparerCompte(depsComptes(etat), `c${i}@g.com`, 'motdepasse1', 'ip9')).code, 'cree');
  assert.equal((await CPT.creerOuReparerCompte(depsComptes(etat), 'c11@g.com', 'motdepasse1', 'ip9')).code, 'trop_de_demandes');
  assert.equal((await CPT.creerOuReparerCompte(depsComptes(etat), 'c11@g.com', 'motdepasse1', 'autre-ip')).code, 'cree');
});

// ---------------------------------------------------------------- Irradiation
test('Irradiation PVGIS : kWh/m²/mois → kWh/m²/jour, moyenne des années, angle optimal', () => {
  const monthly = [];
  for (const year of [2020, 2021]) for (let m = 1; m <= 12; m++) {
    const j = IRR.joursDansMois(year, m);
    monthly.push({ year, month: m, 'H(h)_m': (m === 2 ? 6.0 : 5.0) * j, 'H(i_opt)_m': (m === 2 ? (year === 2020 ? 6.2 : 6.4) : 5.2) * j });
  }
  const r = IRR.analyserPvgis({ inputs: { plane: { 'fixed(i_opt)': { slope: { value: 9, optimal: true } } } }, outputs: { monthly } });
  assert.equal(r.incline.max, 6.3); assert.equal(r.incline.moisMax, 'Févr.');
  assert.equal(r.horizontal.max, 6); assert.equal(r.angle, 9); assert.equal(r.periode, '2020–2021');
});

test('Irradiation NASA POWER : moyenne tous temps et ciel clair lus séparément', () => {
  const p = (base) => Object.fromEntries(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'ANN'].map((m, i) => [m, base + (m === 'MAR' ? 1 : 0) + i * 0.001]));
  const j = { header: { fill_value: -999 }, properties: { parameter: { ALLSKY_SFC_SW_DWN: p(5), CLRSKY_SFC_SW_DWN: p(6.2) } } };
  assert.equal(IRR.analyserPower(j, 'ALLSKY_SFC_SW_DWN').moisMax, 'Mars');
  assert.equal(IRR.analyserPower(j, 'CLRSKY_SFC_SW_DWN').max, 7.2);
  j.properties.parameter.ALLSKY_SFC_SW_DWN.JUL = -999;
  assert.throws(() => IRR.analyserPower(j, 'ALLSKY_SFC_SW_DWN'), /incomplètes/);
});

test('Irradiation Solcast (payant) : W/m² horaires → kWh/m²/jour par mois', () => {
  const l = [];
  for (let m = 0; m < 12; m++) for (let h = 1; h <= 24; h++) {
    const d = new Date(Date.UTC(2059, m, 15, h));
    const soleil = h >= 7 && h <= 18 ? 1 : 0;     // 12 heures de soleil
    l.push({ period_end: d.toISOString(), period: 'PT60M', gti: soleil * (m === 2 ? 550 : 500), clearsky_gti: soleil * 600 });
  }
  const r = IRR.analyserSolcast({ estimated_actuals: l });
  assert.equal(r.incline.max, 6.6); assert.equal(r.incline.moisMax, 'Mars');
  assert.equal(r.cielClair.max, 7.2);
});

test('Irradiation : valeur par défaut = la plus haute MOYENNE réelle (le ciel clair reste un choix)', () => {
  const s = (x) => IRR.serie(Array(12).fill(x));
  const v = IRR.valeursProposees({ pvgis: { incline: s(6.25), horizontal: s(6.0), angle: 9, periode: '2005–2023' }, nasaTous: s(5.97), nasaClair: s(7.1) });
  assert.deepEqual(v.map((x) => x.id), ['pvgis_incline', 'nasa_clair', 'nasa_tous', 'pvgis_horizontal']);
  assert.equal(IRR.valeurParDefaut(v), 'pvgis_incline');
});
