// Exécute les VRAIES fonctions serveur (Deno, comme sur Supabase) contre un faux Supabase local
// et des réponses enregistrées de Google Gemini / PVGIS / NASA.
// Nécessite Deno (variable DENO, ou « deno » dans le PATH). Sinon : tests ignorés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrerFauxSupabase } from './fonctions-serveur/faux-supabase.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const DENO = process.env.DENO || 'deno';
let denoOk = true;
try { execFileSync(DENO, ['--version'], { stdio: 'ignore' }); } catch { denoOk = false; }
const PORT_SB = 54331;

async function lancer(fonction, port, scenario, envSup = {}) {
  const p = spawn(DENO, ['run', '-A', '--quiet', path.join(ICI, 'fonctions-serveur', 'lanceur.ts'), fonction, String(port), scenario || 'normal'], {
    env: { ...process.env, SUPABASE_URL: `http://127.0.0.1:${PORT_SB}`, SUPABASE_ANON_KEY: 'cle-anon-test', SUPABASE_SERVICE_ROLE_KEY: 'cle-service-test', ...envSup },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let sortie = '';
  await new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('Démarrage trop long : ' + sortie)), 60000);
    p.stdout.on('data', (d) => { sortie += d; if (sortie.includes('PRET')) { clearTimeout(t); ok(); } });
    p.stderr.on('data', (d) => { sortie += d; });
  });
  return p;
}
const appeler = (port, corps, jeton = 'jeton-valide', origine = 'https://aianalyste.github.io') =>
  fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton, apikey: 'cle-anon-test', Origin: origine }, body: JSON.stringify(corps) })
    .then(async (r) => ({ statut: r.status, cors: r.headers.get('access-control-allow-origin'), corps: await r.json() }));

test('Fonctions serveur réelles (Deno)', { skip: !denoOk && 'Deno absent : définir DENO=/chemin/vers/deno' }, async (t) => {
  const sb = await demarrerFauxSupabase(PORT_SB);
  const procs = [];
  try {
    await t.test('assistant : clé GEMINI_API_KEY lue, projet + extraits envoyés à Gemini, modèle retiré contourné, sources renvoyées', async () => {
      const p = await lancer('assistant', 54401, 'normal', { GEMINI_API_KEY: 'CLE-GEMINI-TEST', ALLOWED_ORIGIN: 'https://aianalyste.github.io/Pulsar-Eco-Group-AI/' }); procs.push(p);
      const r = await appeler(54401, { question: 'Quelle est la tension PV max de mon onduleur ?', projetId: 'p1', historique: [{ role: 'user', texte: 'Bonjour' }, { role: 'assistant', texte: 'Bonjour !' }] });
      assert.equal(r.statut, 200, JSON.stringify(r.corps));
      assert.equal(r.cors, 'https://aianalyste.github.io');
      assert.match(r.corps.reponse, /500 V/);
      assert.equal(r.corps.sources[0].titre, 'Fiche Felicity IVEM6048');
      assert.equal(r.corps.rechercheSemantique, true);
      assert.notEqual(r.corps.modele, 'gemini-flash-latest');
      const g = JSON.parse(fs.readFileSync('/tmp/gemini-54401.json', 'utf8'));
      assert.ok(g.every((x) => x.cle === 'CLE-GEMINI-TEST'));
      const gen = g.filter((x) => x.url.includes(':generateContent')).pop();
      assert.deepEqual(gen.corps.contents.map((c) => c.role), ['user', 'model', 'user']);
      assert.match(gen.corps.contents[2].parts[0].text, /PEG-2026-000007/);
      assert.match(gen.corps.contents[2].parts[0].text, /Tension PV maximale : 500 V/);
      assert.match(gen.corps.systemInstruction.parts[0].text, /N'invente jamais/);
      assert.doesNotMatch(gen.corps.systemInstruction.parts[0].text, /anglais/, 'réponse en français par défaut');
      await appeler(54401, { question: 'Is my inverter OK?', langue: 'en' });
      const en = JSON.parse(fs.readFileSync('/tmp/gemini-54401.json', 'utf8')).filter((x) => x.url.includes(':generateContent')).pop();
      assert.match(en.corps.systemInstruction.parts[0].text, /Réponds entièrement en anglais/);
      const rpc = sb.etat.appels.find((a) => a.p === '/rest/v1/rpc/rechercher_passages');
      assert.equal(rpc.auth, 'Bearer jeton-valide', 'la recherche se fait avec les droits de l\'utilisateur');
      assert.equal(rpc.corps.vecteur.length, 1024);
    });

    await t.test('assistant : diagnostic sans session ni clé affichée ; session invalide refusée', async () => {
      const d = await appeler(54401, { diagnostic: true }, 'mauvais');
      assert.equal(d.statut, 200);
      assert.match(d.corps.diagnostic.cle_gemini, /trouvée \(secret GEMINI_API_KEY\)/);
      assert.equal(d.corps.diagnostic.gemini, 'répond correctement');
      assert.ok(!JSON.stringify(d.corps).includes('CLE-GEMINI-TEST'), 'la clé ne doit jamais être renvoyée');
      const r = await appeler(54401, { question: 'x' }, 'mauvais');
      assert.equal(r.statut, 401); assert.match(r.corps.erreur, /reconnectez-vous/);
    });

    await t.test('assistant : clé sous un autre nom (GOOGLE_API_KEY) acceptée ; clé refusée par Google → message clair', async () => {
      const p = await lancer('assistant', 54402, 'cle-invalide', { GOOGLE_API_KEY: 'MAUVAISE' }); procs.push(p);
      const r = await appeler(54402, { question: 'Bonjour' });
      assert.equal(r.statut, 502); assert.equal(r.corps.code, 'cle_invalide');
      assert.match(r.corps.erreur, /clé Gemini est refusée/);
    });

    await t.test('assistant : sans clé → explique où la créer', async () => {
      const p = await lancer('assistant', 54403, 'normal', {}); procs.push(p);
      const r = await appeler(54403, { question: 'Bonjour' });
      assert.equal(r.statut, 503); assert.match(r.corps.erreur, /GEMINI_API_KEY/);
      const d = await appeler(54403, { diagnostic: true });
      assert.match(d.corps.diagnostic.cle_gemini, /ABSENTE/);
    });

    await t.test('lire-fiche : photo envoyée à Gemini (vision) et valeurs JSON renvoyées', async () => {
      const p = await lancer('lire-fiche', 54404, 'normal', { GEMINI_API_KEY: 'CLE-GEMINI-TEST' }); procs.push(p);
      const r = await appeler(54404, { imageBase64: 'QUJDRA==', mediaType: 'image/jpeg', categorie: 'onduleur' });
      assert.equal(r.statut, 200, JSON.stringify(r.corps));
      assert.deepEqual(r.corps.donnees, { fabricant: 'Felicity', puissance: 6000 });
      const g = JSON.parse(fs.readFileSync('/tmp/gemini-54404.json', 'utf8')).pop();
      assert.deepEqual(g.corps.contents[0].parts[0], { inlineData: { mimeType: 'image/jpeg', data: 'QUJDRA==' } });
    });

    await t.test('assistant et lire-fiche : refusés sans abonnement actif', async () => {
      sb.etat.accesActif = false;
      for (const [port, corps] of [[54401, { question: 'x' }], [54404, { imageBase64: 'QUJDRA==', categorie: 'onduleur' }]]) {
        const r = await appeler(port, corps);
        assert.equal(r.statut, 402); assert.equal(r.corps.code, 'abonnement_requis');
      }
      sb.etat.accesActif = true;
    });

    await t.test('creer-compte : compte créé confirmé, ancien compte bloqué réparé, compte actif intouché', async () => {
      const p = await lancer('creer-compte', 54405, 'normal'); procs.push(p);
      let r = await appeler(54405, { email: 'Nouveau@Pulsar.tg', motDePasse: 'motdepasse1' }, 'cle-anon-test');
      assert.equal(r.statut, 201); assert.equal(r.corps.code, 'cree');
      assert.equal(sb.etat.comptes['nouveau@pulsar.tg'].confirme, true);
      r = await appeler(54405, { email: 'bloque@pulsar.tg', motDePasse: 'nouveau123' }, 'cle-anon-test');
      assert.equal(r.corps.code, 'repare');
      assert.deepEqual([sb.etat.comptes['bloque@pulsar.tg'].confirme, sb.etat.comptes['bloque@pulsar.tg'].mdp], [true, 'nouveau123']);
      r = await appeler(54405, { email: 'actif@pulsar.tg', motDePasse: 'pirate123' }, 'cle-anon-test');
      assert.equal(r.statut, 409); assert.equal(sb.etat.comptes['actif@pulsar.tg'].mdp, 'secret123');
      r = await appeler(54405, { email: 'x@y.tg', motDePasse: '123' }, 'cle-anon-test');
      assert.equal(r.corps.code, 'mot_de_passe_court');
      const admin = sb.etat.appels.find((a) => a.p === '/auth/v1/admin/users');
      assert.equal(admin.auth, 'Bearer cle-service-test', 'création avec la clé service_role du serveur');
    });

    await t.test('irradiation : PVGIS + NASA interrogés côté serveur, valeurs mensuelles, cache', async () => {
      const p = await lancer('irradiation', 54406, 'normal'); procs.push(p);
      const r = await appeler(54406, { lat: 6.137, lon: 1.212 });
      assert.equal(r.statut, 200, JSON.stringify(r.corps));
      const ids = r.corps.valeurs.map((v) => v.id);
      assert.deepEqual(ids, ['pvgis_incline', 'nasa_clair', 'nasa_tous', 'pvgis_horizontal']);
      assert.equal(r.corps.parDefaut, 'pvgis_incline');
      assert.equal(r.corps.valeurs[0].serie.max, 6.25);
      assert.equal(r.corps.valeurs[1].serie.max, 7.1);
      assert.equal(r.corps.solcastConfigure, false);
      const ext = JSON.parse(fs.readFileSync('/tmp/externe-54406.json', 'utf8'));
      assert.ok(ext.some((x) => /re\.jrc\.ec\.europa\.eu\/api\/v5_3\/MRcalc\?lat=6\.137&lon=1\.212&horirrad=1&optrad=1&outputformat=json/.test(x.url)));
      assert.ok(ext.some((x) => /parameters=ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN/.test(x.url)));
      const avant = ext.length;
      await appeler(54406, { lat: 6.137, lon: 1.212 });
      assert.equal(JSON.parse(fs.readFileSync('/tmp/externe-54406.json', 'utf8')).length, avant, '2e demande : servie par le cache');
      const r2 = await appeler(54406, { lat: 6.1, lon: 1.2 }, 'mauvais');
      assert.equal(r2.statut, 401);
    });
  } finally {
    procs.forEach((p) => p.kill());
    sb.fermer();
  }
});
