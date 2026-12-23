// Parcours navigateur des corrections du 30/11 :
//  1. Connexion : jamais bloquée, messages clairs, compte créé et activé tout de suite
//     (simulé avec le VRAI client Supabase contre un faux serveur Supabase)
//  2. Cochage : tous les appareils cochés, même inconnus, même projets anciens
//  3. Irradiation Option 2 : choix entre plusieurs sources réelles, valeur haute possible
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ouvrirSite } = require('./aides/navigateur');

const R = path.join(__dirname, '..');
const FAUX = 'https://faux-projet.supabase.co';

function jwt(sub, email) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return b({ alg: 'HS256', typ: 'JWT' }) + '.' + b({ sub, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.signature';
}

// Branche la page sur un faux Supabase (comptes.js reçoit une URL et une clé de test)
async function brancherFauxSupabase(ctx, etat) {
  await ctx.route('**/comptes.js', async (route) => {
    const code = fs.readFileSync(path.join(R, 'comptes.js'), 'utf8')
      .replace(/var SUPABASE_URL = '[^']*'/, `var SUPABASE_URL = '${FAUX}'`)
      .replace(/var SUPABASE_ANON_KEY = '[^']*'/, "var SUPABASE_ANON_KEY = 'cle-anon-test'");
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: code });
  });
  await ctx.route(FAUX + '/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    const corps = req.postData() ? JSON.parse(req.postData()) : null;
    etat.appels.push(req.method() + ' ' + url.pathname);
    const json = (status, o) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (url.pathname === '/functions/v1/creer-compte') {
      if (!etat.fonctionDeployee) return json(404, { code: 'NOT_FOUND', message: 'Requested function was not found' });
      const c = etat.comptes[corps.email];
      if (!c) { etat.comptes[corps.email] = { id: 'id-' + corps.email, mdp: corps.motDePasse, confirme: true }; return json(201, { code: 'cree' }); }
      if (!c.confirme) { c.confirme = true; c.mdp = corps.motDePasse; return json(200, { code: 'repare' }); }
      return json(409, { code: 'compte_existe', erreur: 'Un compte existe déjà avec cet email.' });
    }
    if (url.pathname === '/auth/v1/token') {
      if (corps.email === 'lent@pulsar.tg') return;                         // le serveur ne répond jamais
      const c = etat.comptes[corps.email];
      if (c && c.mdp === corps.password && !c.confirme) return json(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
      if (!c || c.mdp !== corps.password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      const user = { id: c.id, email: corps.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
      return json(200, { access_token: jwt(c.id, corps.email), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + c.id, user });
    }
    if (url.pathname === '/auth/v1/recover') return json(429, { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' });
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (url.pathname === '/auth/v1/user') return json(200, { id: 'x', email: 'x' });
    if (url.pathname === '/rest/v1/projets' && req.method() === 'GET') return json(200, []);
    if (url.pathname === '/rest/v1/catalogue_partage') return json(200, []);
    if (url.pathname === '/rest/v1/rpc/pulsar_mon_acces') return json(200, { actif: true, gratuit: true, expire_le: null, maintenant: new Date().toISOString() });
    if (url.pathname === '/functions/v1/irradiation') return json(200, etat.irradiation);
    return json(404, { message: 'non simulé' });
  });
}

test('Connexion (Supabase) : jamais bloquée, messages clairs, compte activé tout de suite', { timeout: 120000 }, async () => {
  const etat = { comptes: { 'ancien@pulsar.tg': { id: 'id-ancien', mdp: 'ancienmdp1', confirme: false } }, appels: [], fonctionDeployee: true };
  await ouvrirSite(async (ctx, url) => {
    await brancherFauxSupabase(ctx, etat);
    const page = await ctx.newPage();
    const erreursJs = []; page.on('pageerror', (e) => erreursJs.push(e.message));
    await page.goto(url + '/menage.html');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    assert.equal(await page.isVisible('#bandeau-mode-local'), false, 'Supabase configuré : pas de mode démonstration');

    // Le client clique « Se connecter » 3 fois AVANT d'avoir un compte : message clair à chaque fois, jamais bloqué
    await page.fill('#auth-email', 'kossi@pulsar.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    for (let i = 0; i < 3; i++) {
      await page.click('#auth-bouton');
      await page.waitForSelector('.auth-message.auth-erreur');
      assert.match(await page.textContent('#auth-message'), /Email ou mot de passe incorrect.*Créer mon compte/);
      assert.equal(await page.isEnabled('#auth-bouton'), true, 'bouton toujours utilisable');
    }
    // Un clic sur « Mot de passe oublié » (limite d'emails atteinte) ne bloque pas non plus
    await page.click('#lien-oubli');
    await page.click('#oubli-bouton');
    await page.waitForSelector('.auth-message.auth-erreur');
    assert.match(await page.textContent('#auth-message'), /Trop d'emails.*une heure/);
    await page.click('.auth-action:has-text("Retour à la connexion")');
    assert.equal(await page.isVisible('#form-auth'), true);
    // Le bouton d'action du message crée le compte avec le même email : entrée immédiate
    await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.click('.auth-action:has-text("Créer mon compte avec cet email")');
    assert.equal(await page.getAttribute('#onglet-inscription', 'aria-selected'), 'true');
    assert.equal(await page.inputValue('#auth-email'), 'kossi@pulsar.tg');
    await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    assert.equal(etat.comptes['kossi@pulsar.tg'].confirme, true, 'compte confirmé sans email');
    assert.equal(etat.appels.filter((a) => a.includes('/auth/v1/signup')).length, 0, 'aucun email de confirmation');

    // Déconnexion puis « Créer mon compte » avec un email déjà utilisé : on lui dit de se connecter
    await page.click('#menu-lateral .menu-deconnexion');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    await page.click('#onglet-inscription');
    await page.fill('#auth-email', 'kossi@pulsar.tg'); await page.fill('#auth-mdp', 'autremdp12');
    await page.click('#auth-bouton');
    await page.waitForSelector('.auth-message.auth-erreur');
    assert.match(await page.textContent('#auth-message'), /déjà un compte/);

    // Ancien compte jamais confirmé (ancien système par email) : activé automatiquement à la connexion
    await page.click('.auth-action:has-text("J\'ai déjà un compte")');
    await page.fill('#auth-email', 'ancien@pulsar.tg'); await page.fill('#auth-mdp', 'ancienmdp1');
    await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    assert.equal(etat.comptes['ancien@pulsar.tg'].confirme, true);

    // Serveur qui ne répond pas : message clair après le délai, bouton réutilisable
    await page.click('#menu-lateral .menu-deconnexion');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    await page.evaluate(() => { DELAI_AUTH_MS = 1500; });
    await page.fill('#auth-email', 'lent@pulsar.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('.auth-message.auth-erreur', { timeout: 8000 });
    assert.match(await page.textContent('#auth-message'), /trop de temps/);
    assert.equal(await page.isEnabled('#auth-bouton'), true);
    // … et la connexion suivante fonctionne normalement (rien n'est resté verrouillé)
    await page.fill('#auth-email', 'kossi@pulsar.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    assert.deepEqual(erreursJs, []);
  });
});

test('Connexion (Supabase) : fonction « creer-compte » pas encore déployée → ancienne inscription, message clair', { timeout: 60000 }, async () => {
  const etat = { comptes: {}, appels: [], fonctionDeployee: false };
  await ouvrirSite(async (ctx, url) => {
    await brancherFauxSupabase(ctx, etat);
    await ctx.route(FAUX + '/auth/v1/signup**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ id: 'u9', email: 'n@pulsar.tg', aud: 'authenticated', role: '', confirmation_sent_at: new Date().toISOString() }) }));
    const page = await ctx.newPage();
    await page.goto(url + '/menage.html');
    await page.click('#onglet-inscription');
    await page.fill('#auth-email', 'n@pulsar.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('.auth-message.auth-erreur');
    assert.match(await page.textContent('#auth-message'), /Compte créé\. Ouvrez l'email/);
    assert.equal(await page.isEnabled('#auth-bouton'), true);
  });
});

test('Cochage : tous les appareils cochés (même inconnus), projet ancien sans heures re-proposé', { timeout: 90000 }, async () => {
  await ouvrirSite(async (ctx, url) => {
    const page = await ctx.newPage();
    const erreursJs = []; page.on('pageerror', (e) => erreursJs.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(url + '/entreprise.html');
    await page.click('#onglet-inscription');
    await page.fill('#auth-email', 'cochage@test.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await page.fill('#nouveau-projet-nom', 'Atelier'); await page.click('text=+ Créer et commencer');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    await page.fill('#villeInput', 'Lom'); await page.click('.ville-item:has-text("Lomé")');
    const appareils = [['Machine XYZ-3000', 2000, 1, 7], ['Bidule inconnu', 50, 3, 3], ['Zzz', 10, 1, 24], ['Appareil spécial', 400, 2, 13], ['Réfrigérateur', 150, 1, 9], ['Imprimante 3D', 300, 1, 19]];
    for (let i = 0; i < appareils.length; i++) {
      if (i) await page.click('text=+ Ajouter un équipement');
      const r = page.locator('#equipmentTable tr').nth(i + 1);
      const [nom, pu, nb, t] = appareils[i];
      await r.locator('td:nth-child(1) input').fill(nom);
      await r.locator('td:nth-child(2) input').fill(String(pu));
      await r.locator('td:nth-child(3) input').fill(String(nb));
      await r.locator('td:nth-child(4) input').fill(String(t));
      assert.ok((await r.locator('td:nth-child(5)').textContent()).trim().length > 0, 'aperçu des heures pour ' + nom);
    }
    await page.click('#panel-1 .w-btn-next');
    await page.waitForSelector('#panel-2', { state: 'visible' });
    for (let i = 0; i < appareils.length; i++) {
      const n = await page.$$eval(`input[data-idx="${i}"]:checked`, (l) => l.length);
      assert.equal(n, appareils[i][3], appareils[i][0] + ' : ' + n + ' cases cochées');
      assert.match(await page.textContent('#compteur-' + i), new RegExp('^' + appareils[i][3] + ' / ' + appareils[i][3] + ' h'));
    }
    // Projet enregistré par une ancienne version : heures toutes vides -> re-proposées automatiquement
    await page.evaluate(() => { ETAT.equipements.forEach((e) => { e.heuresActives = new Array(24).fill(false); e.cochageManuel = false; }); return sauvegardeAuto('test'); });
    const id = await page.evaluate(() => ETAT.projetId);
    await page.click('text=← Tableau de bord');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await page.evaluate((pid) => ouvrirProjet(pid), id);
    await page.waitForSelector('#panel-2', { state: 'visible' });
    for (let i = 0; i < appareils.length; i++) {
      assert.equal(await page.$$eval(`input[data-idx="${i}"]:checked`, (l) => l.length), appareils[i][3], 'projet ancien : ' + appareils[i][0]);
    }
    await page.click('text=⚡ Lancer le prédimensionnement');
    await page.waitForSelector('#nav-vers-3', { state: 'visible' });
    assert.deepEqual(erreursJs, []);
  });
});

const NASA = (() => {
  const p = (b, pic) => Object.fromEntries(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'ANN'].map((m) => [m, m === 'FEB' ? pic : b]));
  return { header: { fill_value: -999 }, parameters: { ALLSKY_SFC_SW_DWN: { units: 'kW-hr/m^2/day' } }, properties: { parameter: { ALLSKY_SFC_SW_DWN: p(4.9, 5.97), CLRSKY_SFC_SW_DWN: p(6.4, 7.12) } } };
})();

test('Irradiation Option 2 (sans serveur) : NASA moyenne réelle par défaut, « ciel clair » au choix', { timeout: 90000 }, async () => {
  await ouvrirSite(async (ctx, url) => {
    await ctx.route('https://power.larc.nasa.gov/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(NASA) }));
    const page = await ctx.newPage();
    const erreursJs = []; page.on('pageerror', (e) => erreursJs.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(url + '/menage.html');
    await page.click('#onglet-inscription');
    await page.fill('#auth-email', 'irr@test.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await page.fill('#nouveau-projet-nom', 'Maison Lomé'); await page.click('text=+ Créer et commencer');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    await page.check('input[name="irr-mode"][value="api"]');
    await page.fill('#irr-api-ville', 'Lomé'); await page.fill('#irr-api-pays', 'Togo');
    await page.click('text=🌍 Rechercher l\'irradiation');
    await page.waitForSelector('.irr-carte');
    assert.equal(await page.locator('.irr-carte').count(), 2);
    assert.equal(await page.inputValue('input[name="irr-valeur"]:checked'), 'nasa_tous');
    assert.match(await page.textContent('.irr-ok'), /5\.97 kWh\/m²\/jour/);
    await page.check('input[name="irr-valeur"][value="nasa_clair"]');
    await page.waitForFunction(() => /7\.12/.test(document.querySelector('.irr-ok').textContent));
    assert.match(await page.textContent('#irr-api-resultat'), /ciel clair/i);
    const r = page.locator('#equipmentTable tr').nth(1);
    await r.locator('td:nth-child(1) input').fill('Lampe'); await r.locator('td:nth-child(2) input').fill('15');
    await r.locator('td:nth-child(3) input').fill('4'); await r.locator('td:nth-child(4) input').fill('6');
    await page.click('#panel-1 .w-btn-next');
    await page.waitForSelector('#panel-2', { state: 'visible' });
    assert.equal(await page.evaluate(() => ETAT.IR), 7.12, 'la valeur choisie est celle utilisée par le calcul');
    // Retour à l'étape 1 : le choix est conservé
    await page.click('#panel-2 .w-btn-back');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    assert.equal(await page.inputValue('input[name="irr-valeur"]:checked'), 'nasa_clair');
    assert.deepEqual(erreursJs, []);
  });
});

test('Irradiation Option 2 (avec serveur) : PVGIS incliné par défaut, Solcast payant affiché', { timeout: 90000 }, async () => {
  const serie = (max, mois) => ({ mensuel: Array.from({ length: 12 }, (_, i) => (i === mois ? max : max - 0.6)), max, moisMax: ['Janv.', 'Févr.', 'Mars'][mois], moyenne: max - 0.55 });
  const etat = { comptes: { 'pro@pulsar.tg': { id: 'id-pro', mdp: 'motdepasse1', confirme: true } }, appels: [], fonctionDeployee: true,
    irradiation: { parDefaut: 'pvgis_incline', solcastConfigure: true, erreurs: {}, valeurs: [
      { id: 'solcast_incline', libelle: 'Solcast — panneaux inclinés, moyenne réelle du meilleur mois', source: 'Solcast (TMY satellite, payant)', payant: true, type: 'moyenne', serie: serie(6.18, 1), detail: 'Année type.' },
      { id: 'pvgis_incline', libelle: 'PVGIS — panneaux inclinés à l\'angle optimal, moyenne réelle du meilleur mois', source: 'PVGIS', payant: false, type: 'moyenne', serie: serie(6.26, 1), detail: 'Angle optimal 9°.' },
      { id: 'nasa_clair', libelle: 'NASA POWER — jours de ciel clair (irradiation haute réelle)', source: 'NASA POWER', payant: false, type: 'ciel_clair', serie: serie(7.12, 2), detail: 'Ciel clair.' }] } };
  await ouvrirSite(async (ctx, url) => {
    await brancherFauxSupabase(ctx, etat);
    await ctx.route(FAUX + '/rest/v1/projets*', (route) => {
      if (route.request().method() === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ id: '0b6c1f9e-0000-4000-8000-000000000001', reference: 'PEG-2026-000001', nom_projet: 'Maison Lomé', type_module: 'Ménage', etape: 1, statut: 'brouillon', resume: {}, version: 1, date_creation: new Date().toISOString(), date_maj: new Date().toISOString() }) });
      if (route.request().method() === 'PATCH') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ id: '0b6c1f9e-0000-4000-8000-000000000001', version: 2, date_maj: new Date().toISOString(), reference: 'PEG-2026-000001' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '[]' });
    });
    const page = await ctx.newPage();
    const erreursJs = []; page.on('pageerror', (e) => erreursJs.push(e.message));
    await page.goto(url + '/menage.html');
    await page.fill('#auth-email', 'pro@pulsar.tg'); await page.fill('#auth-mdp', 'motdepasse1');
    await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await page.fill('#nouveau-projet-nom', 'Maison Lomé'); await page.click('text=+ Créer et commencer');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    await page.check('input[name="irr-mode"][value="api"]');
    await page.fill('#irr-api-ville', 'Lomé');
    await page.click('text=🌍 Rechercher l\'irradiation');
    await page.waitForSelector('.irr-carte');
    assert.equal(await page.locator('.irr-carte').count(), 3);
    assert.equal(await page.inputValue('input[name="irr-valeur"]:checked'), 'pvgis_incline');
    assert.match(await page.textContent('.irr-ok'), /6\.26/);
    assert.match(await page.textContent('.irr-carte:has-text("Solcast")'), /Payant/);
    assert.ok(etat.appels.includes('POST /functions/v1/irradiation'));
    assert.deepEqual(erreursJs, []);
  });
});
