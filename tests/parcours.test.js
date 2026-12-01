// ================================================================
//  PARCOURS COMPLET DANS CHROME (mode démonstration local)
//  Connexion -> tableau de bord -> nouveau projet -> étapes 1 à 6,
//  retour en arrière sans perte, rafraîchissement, historique,
//  statistiques, import Excel, isolation entre deux comptes.
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const os = require('os');
const XLSX = require('xlsx');
const { ouvrirSite } = require('./aides/navigateur');

const casesCochees = (page, idx) => page.$$eval(`input[data-idx="${idx}"]`, (l) => l.filter((c) => c.checked).map((c) => +c.dataset.h).sort((a, b) => a - b));

async function creerCompteUI(page, email, mdp) {
  await page.click('#onglet-inscription');
  await page.fill('#auth-email', email);
  await page.fill('#auth-mdp', mdp);
  await page.click('#auth-bouton');
}

async function remplirLigne(page, i, nom, pu, nb, temps) {
  const r = page.locator('#equipmentTable tr').nth(i);
  await r.locator('td:nth-child(1) input').fill(nom);
  await r.locator('td:nth-child(2) input').fill(String(pu));
  await r.locator('td:nth-child(3) input').fill(String(nb));
  if (temps !== null) await r.locator('td:nth-child(4) input').fill(String(temps));
}

test('Parcours complet Ménage : tableau de bord, 6 étapes, retour sans perte, historique, statistiques', { timeout: 180000 }, async () => {
  await ouvrirSite(async (ctx, url) => {
    const page = await ctx.newPage();
    const erreursJs = [];
    page.on('pageerror', (e) => erreursJs.push(e.message));
    page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Copie Kossi' : undefined));

    await page.goto(url + '/menage.html');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    assert.ok(await page.isVisible('#bandeau-mode-local'), 'bandeau mode démonstration');

    // Inscription -> tableau de bord (et non « Ville et Appareils »)
    await creerCompteUI(page, 'kossi@test.tg', 'motdepasse1');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    assert.equal(await page.isVisible('#ecran-wizard'), false);
    for (const t of ['Nouveau projet', 'Mes projets', 'Historique', 'Statistiques']) assert.ok(await page.locator('#menu-lateral .menu-carte', { hasText: t }).count(), t);

    // Nouveau projet -> étape 1
    await page.fill('#nouveau-projet-nom', 'Maison Kossi');
    await page.click('text=+ Créer et commencer');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    const ref = await page.textContent('#reference-projet');
    assert.match(ref, /^Réf\. PEG-\d{4}-000001$/);
    const onglets = await page.$$eval('.w-step', (l) => l.map((e) => e.textContent.trim()));
    assert.deepEqual(onglets, ['1Ville & Appareils', "2Heures d'utilisation", '3Panneaux', '4Onduleurs', '5Batteries', '6Validation'], 'onglets dans l\'ordre, dans le menu latéral fixe');
    assert.equal(await page.$eval('#menu-lateral', (e) => getComputedStyle(e).position), 'fixed', 'menu latéral fixe');
    assert.equal(await page.$eval('body', (e) => getComputedStyle(e).backgroundImage), 'none', 'pas de photo de panneaux dans l\'espace connecté');
    assert.equal(await page.locator('input[name="irr-mode"][value="pdf"]').isChecked(), true, 'Option 1 (PDF) par défaut');
    assert.ok(await page.locator('text=Option 2 — Météo mondiale en direct').count());

    // Ville (Option 1 — PDF Afrique)
    await page.fill('#villeInput', 'Lom');
    await page.click('.ville-item:has-text("Lomé")');
    // Appareils (le temps du Wi-Fi est proposé automatiquement : 24 h)
    await remplirLigne(page, 1, 'Télé salon', 100, 1, 5);
    await page.click('text=+ Ajouter un équipement'); await remplirLigne(page, 2, 'Wi-Fi', 12, 1, null);
    assert.equal(await page.inputValue('#equipmentTable tr:nth-child(3) td:nth-child(4) input'), '24');
    await page.click('text=+ Ajouter un équipement'); await remplirLigne(page, 3, 'Réfrigérateur', 150, 1, 12);
    await page.click('text=+ Ajouter un équipement'); await remplirLigne(page, 4, 'Fer à repasser', 1000, 1, 1);
    await page.click('text=+ Ajouter un équipement'); await remplirLigne(page, 5, 'Lampe terrasse', 15, 4, 12);
    assert.equal((await page.textContent('#equipmentTable tr:nth-child(6) td:nth-child(5)')).trim(), '18h–6h');

    // Étape 2 : cochage automatique conforme aux règles
    await page.click('#panel-1 .w-btn-next');
    await page.waitForSelector('#panel-2', { state: 'visible' });
    assert.deepEqual(await casesCochees(page, 0), [17, 18, 19, 20, 21]);
    assert.equal((await casesCochees(page, 1)).length, 24);
    assert.deepEqual(await casesCochees(page, 2), [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
    assert.deepEqual(await casesCochees(page, 3), [5]);
    assert.deepEqual(await casesCochees(page, 4), [0, 1, 2, 3, 4, 5, 18, 19, 20, 21, 22, 23]);

    // Correction manuelle : télé 17 h -> 22 h
    await page.uncheck('#cb-0-17');
    await page.check('#cb-0-22');
    await page.click('text=⚡ Lancer le prédimensionnement');
    await page.waitForSelector('#nav-vers-3', { state: 'visible' });
    const pc = await page.textContent('#predim-resultats');
    assert.match(pc, /Puissance crête Pc/);

    // Étape 3 puis retour 2 puis 1 : rien n'est perdu
    await page.click('#nav-vers-3 .w-btn-next');
    await page.waitForSelector('#panel-3', { state: 'visible' });
    await page.click('#panel-3 .w-btn-back');
    await page.waitForSelector('#panel-2', { state: 'visible' });
    assert.deepEqual(await casesCochees(page, 0), [18, 19, 20, 21, 22], 'correction manuelle conservée');
    assert.match(await page.textContent('#note-cochage-0'), /choisies par vous/);
    assert.ok(await page.isVisible('#nav-vers-3'), 'résultats conservés');
    await page.click('#panel-2 .w-btn-back');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    assert.equal(await page.inputValue('#equipmentTable tr:nth-child(2) td:nth-child(1) input'), 'Télé salon');
    assert.equal(await page.inputValue('#villeInput'), 'Lomé');
    assert.match(await page.textContent('#equipmentTable tr:nth-child(2) td:nth-child(5)'), /vos choix/);

    // Bouton retour du navigateur : revient à l'étape précédente
    await page.click('.w-step[data-step="3"]');
    await page.waitForSelector('#panel-3', { state: 'visible' });
    await page.goBack();
    await page.waitForSelector('#panel-1', { state: 'visible' });
    await page.goForward();
    await page.waitForSelector('#panel-3', { state: 'visible' });

    // Étapes 4 et 5 : catalogue enrichi, calculs
    await page.click('.w-step[data-step="3"]');
    await page.click('#btn-vers-4');
    await page.waitForSelector('#panel-4', { state: 'visible' });
    const listeOnd = await page.textContent('#tableau-onduleurs');
    assert.match(listeOnd, /IVEM6048-II/);
    assert.match(listeOnd, /Onduleurs réseau \(on-grid\) sans batterie — 31 modèles/);
    await page.check('input[name="onduleurChoix"] >> nth=0');
    const compat = await page.textContent('#resultat-compat');
    assert.ok(compat.length > 0);
    if (await page.isEnabled('#btn-vers-5')) {
      await page.click('#btn-vers-5');
    } else {   // choisit un onduleur compatible
      for (let i = 0; i < 25 && !(await page.isEnabled('#btn-vers-5')); i++) {
        const radios = page.locator('input[name="onduleurChoix"]');
        if (i >= await radios.count()) break;
        await radios.nth(i).check();
      }
      await page.click('#btn-vers-5');
    }
    await page.waitForSelector('#panel-5', { state: 'visible' });
    await page.fill('#jours-autonomie', '2');
    await page.click('text=🔋 Calculer le nombre de batteries');
    await page.waitForSelector('#btn-vers-6:not([disabled])');

    // Rafraîchissement : on revient au même projet, même étape, mêmes données
    await page.waitForTimeout(1800);
    await page.reload();
    await page.waitForSelector('#panel-5', { state: 'visible' });
    assert.equal(await page.inputValue('#jours-autonomie'), '2');
    await page.click('.w-step[data-step="2"]');
    await page.waitForSelector('#panel-2', { state: 'visible' });
    assert.deepEqual(await casesCochees(page, 0), [18, 19, 20, 21, 22], 'cases conservées après rafraîchissement');

    // Étape 6 : rapport avec la référence du projet
    await page.click('.w-step[data-step="5"]');
    await page.click('#btn-vers-6');
    await page.waitForSelector('#panel-6', { state: 'visible' });
    await page.fill('#nom-entreprise', 'Solaire Plus Togo');
    await page.click('#btn-valider-final');
    await page.waitForSelector('#btn-pdf', { state: 'visible' });
    assert.match(await page.textContent('#ia-results'), new RegExp(ref.replace('Réf. ', '')));
    const [telechargement] = await Promise.all([page.waitForEvent('download'), page.click('#btn-pdf')]);
    assert.match(telechargement.suggestedFilename(), /^Rapport_Solaire_PEG-\d{4}-000001\.pdf$/);

    // Tableau de bord : mes projets, historique, statistiques
    await page.click('text=← Tableau de bord');
    await page.waitForSelector('#tdb-projets', { state: 'visible' });
    assert.match(await page.textContent('#liste-projets'), /Maison Kossi/);
    assert.match(await page.textContent('#liste-projets'), /Terminé/);
    await page.click('#liste-projets button:has-text("Dupliquer")');
    await page.waitForFunction(() => document.querySelectorAll('#liste-projets .projet-carte').length === 2);
    assert.match(await page.textContent('#liste-projets'), /PEG-\d{4}-000002/);
    await page.click('.tdb-onglet[data-section="historique"]');
    await page.waitForSelector('.tdb-historique');
    assert.ok((await page.$$('.tdb-historique tr')).length > 5);
    await page.click('.tdb-onglet[data-section="statistiques"]');
    await page.waitForSelector('#stats-contenu .chiffre');
    assert.match(await page.textContent('#stats-contenu'), /2\s*projets créés/);
    assert.match(await page.textContent('#stats-contenu'), /1\s*dimensionnements terminés/);

    // Isolation : un autre compte ne voit aucun projet
    await page.click('text=Déconnexion');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    await creerCompteUI(page, 'ami@test.tg', 'autremotdepasse');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await page.click('.tdb-onglet[data-section="projets"]');
    await page.waitForSelector('#liste-projets');
    await page.waitForFunction(() => !/Chargement/.test(document.getElementById('liste-projets').textContent));
    assert.match(await page.textContent('#liste-projets'), /Aucun projet/);

    assert.deepEqual(erreursJs, [], 'aucune erreur JavaScript');
  });
});

test('Import Excel : modèle, aperçu, validation, ajout sans ressaisie', { timeout: 90000 }, async () => {
  const fichier = path.join(os.tmpdir(), 'appareils-test.xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["Nom de l'appareil", 'Puissance unitaire (W)', 'Nombre', "Temps d'utilisation (h/jour)"],
    ['Ventilateur', 75, 2, 6], ['Ventilateur', 100, 1, 4], ['Pompe immergée', 750, 1, 5], ['Fer', 1000, 1, 1.5]
  ]), 'Appareils');
  XLSX.writeFile(wb, fichier);
  await ouvrirSite(async (ctx, url) => {
    const page = await ctx.newPage();
    const erreursJs = []; page.on('pageerror', (e) => erreursJs.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(url + '/agri.html');
    await page.waitForSelector('#ecran-auth', { state: 'visible' });
    await creerCompteUI(page, 'agri@test.tg', 'motdepasse1');
    await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
    assert.equal(await page.inputValue('#nouveau-projet-type'), 'Agricole');
    await page.fill('#nouveau-projet-nom', 'Ferme Kossi');
    await page.click('text=+ Créer et commencer');
    await page.waitForSelector('#panel-1', { state: 'visible' });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Télécharger le modèle Excel')]);
    assert.equal(dl.suggestedFilename(), 'Modele_appareils_Pulsar.xlsx');
    await page.setInputFiles('#fichier-excel', fichier);
    await page.waitForSelector('#modal-import-excel', { state: 'visible' });
    assert.match(await page.textContent('#import-apercu'), /3 ligne\(s\) valide\(s\) sur 4/);
    assert.match(await page.textContent('#import-apercu'), /heures entières/);
    await page.click('text=Ajouter les appareils cochés');
    const noms = await page.$$eval('#equipmentTable tr td:first-child input', (l) => l.map((i) => i.value));
    assert.deepEqual(noms, ['Ventilateur', 'Ventilateur', 'Pompe immergée'], 'deux ventilateurs distincts, pas de fusion');
    assert.equal((await page.textContent('#equipmentTable tr:nth-child(4) td:nth-child(5)')).trim(), '9h–14h', 'pompe aux heures de soleil');
    assert.deepEqual(erreursJs, []);
  });
});
