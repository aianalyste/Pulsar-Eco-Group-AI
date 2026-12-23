#!/usr/bin/env node
// Fige les captures et la structure de référence de la page d'accueil (phase 0, avant travaux).
// Refuse d'écraser une référence existante sans --force.
'use strict';
const fs = require('fs');
const path = require('path');
const { FORMATS, ouvrirAccueil, structureAccueil } = require('../aides/accueil');

const DOSSIER = path.join(__dirname, '..', 'references', 'accueil');
const STRUCT = path.join(DOSSIER, 'structure.json');
if (fs.existsSync(STRUCT) && !process.argv.includes('--force')) {
  console.error('Référence de la page d\'accueil déjà figée. Refus d\'écraser (--force pour forcer).');
  process.exit(1);
}
fs.mkdirSync(DOSSIER, { recursive: true });

ouvrirAccueil(async (nav, url) => {
  let structure = null;
  for (const [nom, vp] of Object.entries(FORMATS)) {
    const page = await nav.newPage({ viewport: vp, deviceScaleFactor: 1 });
    await page.goto(url + '/index.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(DOSSIER, nom + '.png'), fullPage: true, animations: 'disabled' });
    if (!structure) structure = await structureAccueil(page);
    await page.close();
    console.log('Capture ' + nom + ' : ' + vp.width + '×' + vp.height);
  }
  fs.writeFileSync(STRUCT, JSON.stringify(structure, null, 2) + '\n');
  const crypto = require('crypto');
  const { RACINE } = require('../aides/charger');
  const emp = {};
  ['index.html', 'style.css', 'commun.css', 'images/accueil/logo.jpg'].forEach((f) => {
    emp[f] = crypto.createHash('sha256').update(fs.readFileSync(path.join(RACINE, f))).digest('hex');
  });
  fs.writeFileSync(path.join(DOSSIER, 'empreintes.json'), JSON.stringify(emp, null, 2) + '\n');
  console.log('Structure écrite : ' + STRUCT);
}).catch((e) => { console.error(e); process.exit(1); });
