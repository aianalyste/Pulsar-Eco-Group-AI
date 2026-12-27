// ================================================================
//  FRANÇAIS / ENGLISH (langue.js, langue-en.js) dans Chrome
//  Même projet dans les deux langues : mêmes résultats, aucun texte
//  français oublié en anglais, retour au français sans trace.
//  CAPTURES=dossier : enregistre une image de chaque écran.
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { ouvrirSite } = require('./aides/navigateur');

const APPAREILS = [['Télé salon', 100, 1, 5], ['Réfrigérateur', 150, 1, 12], ['Fer à repasser', 1000, 1, 1], ['Lampe terrasse', 15, 4, 12], ['Pompe immergée', 750, 1, 5]];
// Noms propres et données saisies : ni français ni anglais à traduire
const PERMIS = /[Uu]niversité de Lomé|Télé salon|Réfrigérateur|Fer à repasser|Lampe terrasse|Pompe immergée|Maison Kossi|Lomé|Français/g;
const FRANCAIS = /[éèêàùçôîâû]|\b(le|la|les|des|du|une|est|et|de|pour|votre|vous|avec|sur|par|dans|aucun|puissance|projet|panneaux?|batteries choisies|onduleurs?|heures?|jours?|ville|retour|suivant)\b/i;

const restesFrancais = (page) => page.evaluate(() => {
  const l = new Set(), w = document.createTreeWalker(document.body, 4); let n;
  while ((n = w.nextNode())) { const p = n.parentElement; if (n.data.trim() && !p.closest('script,style,[data-sans-traduction]') && p.checkVisibility()) l.add(n.data.replace(/\s+/g, ' ').trim()); }
  document.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach((e) => { if (!e.closest('[data-sans-traduction]') && e.checkVisibility()) ['placeholder', 'title', 'aria-label', 'alt'].forEach((a) => e.getAttribute(a) && l.add(e.getAttribute(a))); });
  return [...l];
}).then((l) => l.filter((t) => FRANCAIS.test(t.replace(PERMIS, ''))));

async function parcours(langue) {
  const oublis = {}, messages = []; let etat, pdf, retour, devisPdf;
  await ouvrirSite(async (ctx, url) => {
    const page = await ctx.newPage();
    const erreurs = []; page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('dialog', (d) => { messages.push(d.message()); d.accept(); });
    const T = (t) => page.evaluate((x) => window.T(x), t);
    const cliquer = async (t) => page.locator('button:visible, a:visible', { hasText: await T(t) }).first().click();
    const controler = async (nom) => {
      if (process.env.CAPTURES) await page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}-${langue}.png`), fullPage: true });
      if (langue === 'en') { const r = await restesFrancais(page); if (r.length) oublis[nom] = r; }
    };
    await page.goto(url + '/index.html');
    if (langue === 'en') { await page.click('#choix-langue [data-langue="en"]'); assert.equal(await page.getAttribute('html', 'lang'), 'en'); }
    await controler('0-accueil');
    await page.goto(url + '/menage.html');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    assert.equal(await page.getAttribute('html', 'lang'), langue, 'choix gardé d\'une page à l\'autre');
    await controler('1-connexion');
    await page.click('#onglet-inscription');
    await controler('1-inscription');
    await page.fill('#auth-email', 'kossi@test.tg'); await page.fill('#auth-mdp', 'motdepasse1'); await page.click('#auth-bouton');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await controler('2-tableau');
    await page.click('.tdb-onglet[data-section="videos"]'); await page.waitForSelector('#videos-contenu video');
    const videos = () => page.$$eval('#videos-contenu .video-carte', (l) => l.map((x) => x.id));
    assert.deepEqual(await videos(), ['video-plateforme'], 'professionnel : la vidéo de la plateforme seulement');
    if (langue === 'fr') assert.ok(await page.evaluate(async () => { const v = document.querySelector('#videos-contenu video'); v.muted = true; await v.play(); v.pause(); return v.videoWidth === 1920 && v.duration > 100; }), 'la vidéo se lit');
    await controler('2-videos');
    await page.evaluate(() => { window._acces = ACCES; ACCES = { ...(ACCES || {}), pack: 'etudiant' }; allerSection('accueil'); allerSection('videos'); });
    assert.deepEqual(await videos(), ['video-cours-1-energie'], 'étudiant : un seul cours à la fois');
    assert.equal(await page.locator('.cours-precedent').isDisabled(), true, 'rien avant le premier cours');
    assert.deepEqual(await page.$$eval('.cours-liste button', (l) => l.length), 5, 'les cinq cours, sans la vidéo de la plateforme');
    await page.evaluate(() => document.querySelector('#videos-contenu video').dispatchEvent(new Event('ended')));
    assert.equal(await page.locator('.cours-suivant.pret').count(), 1, 'cours fini : « Suivant » mis en avant');
    await controler('2-videos-etudiant');
    for (const n of [2, 3, 4, 5]) { await page.click('.cours-suivant'); assert.match((await videos()).join(), new RegExp('^video-cours-' + n + '-')); }
    assert.equal(await page.locator('.cours-suivant').isDisabled(), true, 'rien après le dernier cours');
    await page.click('.cours-precedent'); assert.match((await videos()).join(), /^video-cours-4-/);
    await page.evaluate(() => { allerSection('accueil'); allerSection('videos'); });
    assert.match((await videos()).join(), /^video-cours-4-/, 'le cours ouvert est retrouvé');
    assert.equal(await page.locator('.cours-liste .suivi').count(), 1, 'le cours suivi reste coché');
    await controler('2-videos-etudiant-4');
    await page.evaluate(() => { ACCES = window._acces; });
    await page.click('.tdb-onglet[data-section="accueil"]');
    await page.fill('#nouveau-projet-nom', 'Maison Kossi');
    assert.equal(await page.inputValue('#nouveau-projet-type'), 'Ménage', 'la valeur enregistrée reste en français');
    await cliquer('+ Créer et commencer');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    await page.fill('#villeInput', 'Lom'); await page.click('.ville-item:has-text("Lomé")');
    for (let i = 0; i < APPAREILS.length; i++) {
      if (i) await cliquer('+ Ajouter un équipement');
      const r = page.locator('#equipmentTable tr').nth(i + 1);
      for (let c = 0; c < 4; c++) await r.locator(`td:nth-child(${c + 1}) input`).fill(String(APPAREILS[i][c]));
    }
    await controler('3-etape1');
    await page.click('#panel-1 .w-btn-next');
    await page.waitForSelector('#panel-2', { state: 'visible' });
    await cliquer('⚡ Lancer le prédimensionnement');
    await page.waitForSelector('#nav-vers-3', { state: 'visible' });
    await controler('4-etape2');
    await page.click('#nav-vers-3 .w-btn-next'); await page.waitForSelector('#panel-3', { state: 'visible' });
    await controler('5-etape3');
    await page.click('#btn-vers-4'); await page.waitForSelector('#panel-4', { state: 'visible' });
    const radios = page.locator('input[name="onduleurChoix"]');
    for (let i = 0; i < await radios.count() && !(await page.isEnabled('#btn-vers-5')); i++) await radios.nth(i).check();
    await controler('6-etape4');
    await page.click('#btn-vers-5'); await page.waitForSelector('#panel-5', { state: 'visible' });
    await page.fill('#jours-autonomie', '2');
    await cliquer('🔋 Calculer le nombre de batteries');
    await page.waitForSelector('#btn-vers-6:not([disabled])');
    await controler('7-etape5');
    await page.click('#btn-vers-6'); await page.waitForSelector('#panel-6', { state: 'visible' });
    await page.fill('#nom-entreprise', 'Solaire Plus Togo');
    await page.click('#options-rapport summary');
    await page.fill('#opt-telephone', '+228 90 00 00 00'); await page.fill('#opt-client', 'Kossi Test'); await page.fill('#opt-couleur', '#7a1f3d');
    await page.uncheck('#partie-production');
    await controler('8-options');
    await page.click('#btn-valider-final'); await page.waitForSelector('#btn-pdf', { state: 'visible' });
    await controler('8-etape6');
    // Devis : aucun prix proposé, prix saisis, remise et TVA
    await page.waitForSelector('#devis-lignes tr');
    messages.length = 0; await page.click('#btn-devis');
    assert.equal(messages.length, 1, 'un devis sans prix est refusé');
    const prixDevis = page.locator('#devis-lignes input[aria-label="' + await T('Prix unitaire (FCFA)') + '"]');
    for (let i = 0; i < await prixDevis.count(); i++) { assert.equal(await prixDevis.nth(i).inputValue(), ''); await prixDevis.nth(i).fill('1000'); }
    await page.fill('#devis-remise', '10'); await page.fill('#devis-tva', '18');
    await controler('9-devis');
    const [dv] = await Promise.all([page.waitForEvent('download'), page.click('#btn-devis')]);
    const fd = path.join(process.env.CAPTURES || os.tmpdir(), `devis-${langue}.pdf`); await dv.saveAs(fd);
    try { devisPdf = execFileSync('pdftotext', ['-layout', fd, '-']).toString(); } catch (e) { devisPdf = null; }
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-pdf')]);
    const f = path.join(process.env.CAPTURES || os.tmpdir(), `rapport-${langue}.pdf`); await dl.saveAs(f);
    try { pdf = execFileSync('pdftotext', ['-layout', f, '-']).toString(); } catch (e) { pdf = null; }
    if (process.env.MANQUANTS) console.log((await page.evaluate(() => [...T.manquants])).join('\n'));
    etat = await page.evaluate(() => JSON.parse(JSON.stringify(ETAT)));
    const avant = await page.evaluate(() => document.getElementById('panel-6').innerText);
    await page.click(`#choix-langue [data-langue="${langue === 'en' ? 'fr' : 'en'}"]`);
    retour = { avant, apres: await page.evaluate(() => document.getElementById('panel-6').innerText) };
    await page.click(`#choix-langue [data-langue="${langue}"]`);
    assert.equal(await page.evaluate(() => document.getElementById('panel-6').innerText), avant, 'aller-retour sans perte');
    await cliquer('← Tableau de bord');
    await page.waitForSelector('#tdb-projets', { state: 'visible' }); await page.waitForTimeout(500);
    await controler('9-projets');
    for (const s of ['historique', 'statistiques']) { await page.click(`.tdb-onglet[data-section="${s}"]`); await page.waitForTimeout(500); await controler('9-' + s); }
    if (process.env.MANQUANTS) console.log((await page.evaluate(() => [...T.manquants])).join('\n'));
    assert.deepEqual(erreurs, []);
  });
  return { etat, pdf, devisPdf, oublis, messages, retour };
}
const sansDates = (o) => JSON.parse(JSON.stringify(o, (k, v) => (/date|^id$|_le$|At$|^uid$|^projetId$/i.test(k) ? undefined : v)));

test('Même projet en français et en anglais : mêmes résultats, écrans et PDF traduits', { timeout: 300000 }, async () => {
  const [fr, en] = await Promise.all([parcours('fr'), parcours('en')]);
  assert.deepEqual(sansDates(en.etat), sansDates(fr.etat), 'données et résultats identiques');
  assert.equal(en.retour.apres, fr.retour.avant, 'retour au français : texte d\'origine');
  assert.deepEqual(en.oublis, {}, 'textes restés en français');
  if (fr.devisPdf) {   // 112 articles à 1 000 F, remise 10 %, TVA 18 %
    assert.match(fr.devisPdf.replace(/\s/g, ' '), /Kossi Test.*112 000 FCFA.*11 200 FCFA.*100 800 FCFA.*18 144 FCFA.*118 944 FCFA/);
    assert.deepEqual(en.devisPdf.split('\n').map((l) => l.trim()).filter((l) => FRANCAIS.test(l.replace(PERMIS, ''))), [], 'devis : lignes restées en français');
  }
  assert.deepEqual(en.messages.filter((m) => FRANCAIS.test(m.replace(PERMIS, ''))), []);
  if (en.pdf) {
    const reste = en.pdf.split('\n').map((l) => l.trim()).filter((l) => FRANCAIS.test(l.replace(PERMIS, '')));
    assert.deepEqual(reste, [], 'PDF : lignes restées en français');
  }
});

test('Écran d\'abonnement, formulaire étudiant et messages en anglais', { timeout: 60000 }, async () => {
  await ouvrirSite(async (ctx, url) => {
    const page = await ctx.newPage();
    await page.goto(url + '/menage.html');
    await page.click('#choix-langue [data-langue="en"]');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    const plans = [['etudiant', '1 Jour', 1000], ['etudiant', '1 Semaine', 3000], ['professionnel', '1 Jour', 1000], ['professionnel', '1 Mois', 15000]];
    const ecran = (actif) => page.evaluate(([plans, actif]) => {
      chargerPlans = () => { document.getElementById('abo-plans').innerHTML = plans.map((p) => `<h3>${PACKS[p[0]]}</h3><button class="abo-plan"><span>${p[1]}</span><strong>${p[2]} FCFA</strong></button>`).join(''); };
      if (actif) ACCES = { actif: true, fin: Date.now() + 1e6 };
      afficherEcranAbonnement();
      messageAbonnement('Votre paiement est encore en cours chez l\'opérateur. Validez-le sur votre téléphone, puis cliquez sur « J\'ai déjà payé : vérifier ».', 'erreur');
      afficherEcheance();
    }, [plans, actif]);
    for (const actif of [false, true]) { await ecran(actif); await page.waitForTimeout(100); if (process.env.CAPTURES) await page.screenshot({ path: path.join(process.env.CAPTURES, `abo-${actif}.png`) }); assert.deepEqual(await restesFrancais(page), []); }
    await page.evaluate(() => afficherFormulaireEtudiant('x')); await page.waitForTimeout(100);
    assert.deepEqual(await restesFrancais(page), []);
    // Messages renvoyés par les fonctions serveur
    const racine = path.join(__dirname, '..', 'supabase', 'functions'), msgs = new Set();
    for (const d of fs.readdirSync(racine)) for (const f of fs.readdirSync(path.join(racine, d))) for (const m of fs.readFileSync(path.join(racine, d, f), 'utf8').matchAll(/erreur: *(['"`])((?:\\.|(?!\1).)*)\1/g)) msgs.add(m[2].replace(/\\(.)/g, '$1').replace(/\$\{[^}]*\}/g, '12'));
    assert.ok(msgs.size > 5);
    const traduits = await page.evaluate((l) => l.map((t) => T(t)), [...msgs]);
    assert.deepEqual(traduits.filter((t) => FRANCAIS.test(t.replace(PERMIS, ''))), []);
  });
});

test('Appareils saisis en anglais : reconnus comme en français, noms français inchangés', { timeout: 60000 }, async () => {
  await ouvrirSite(async (ctx, url) => {
    const page = await ctx.newPage();
    await page.goto(url + '/menage.html');
    const r = await page.evaluate(() => {
      const f = (n) => [trouverCoeffDemarrage(n), trouverCleCatalogue(n), nomIndiqueH24(n), trouverProfilCochage(n)];
      const paires = [['Fridge', 'Réfrigérateur'], ['Living room TV', 'TV'], ['Air conditioner', 'Climatiseur'], ['Ceiling fans', 'Ventilateur'], ['Clothes iron', 'Fer à repasser'], ['Submersible pump', 'Pompe immergée'], ['Freezer', 'Congélateur'], ['Washing machine', 'Machine à laver le linge'], ['Microwave', 'Four à micro-ondes']];
      const fr = ['Télé salon', 'Réfrigérateur', 'Fer à repasser', 'Lampe terrasse', 'Compresseur d\'air', 'Mixer', 'Four', 'Wi-Fi', 'Poste à souder', 'Perceuse', 'Imprimante', 'Moulin', 'Chauffe-eau électrique', 'Pompe de surface'];
      return { paires: paires.map(([a, b]) => [a, JSON.stringify(f(a)), JSON.stringify(f(b))]), changes: fr.filter((n) => nomAppareilFr(n) !== n) };
    });
    for (const [n, a, b] of r.paires) assert.equal(a, b, n);
    assert.deepEqual(r.changes, []);
  });
});
