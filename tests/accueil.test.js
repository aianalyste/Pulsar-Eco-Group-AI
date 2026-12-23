// ================================================================
//  PAGE D'ACCUEIL INCHANGÉE — §1.2 du prompt, test T-19
//  1) fichiers de la page d'accueil identiques (empreinte) ;
//  2) structure et textes identiques dans Chrome ;
//  3) rendu identique à la capture de référence (tolérance anti-crénelage).
//  Le 3e contrôle n'est strict que sur la machine qui a produit la
//  référence ; ailleurs (polices différentes), il est informatif.
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch');
const { RACINE } = require('./aides/charger');
const { FORMATS, ouvrirAccueil, structureAccueil } = require('./aides/accueil');

const DOSSIER = path.join(__dirname, 'references', 'accueil');
const STRUCT = require('./references/accueil/structure.json');
const EMPREINTES = require('./references/accueil/empreintes.json');
const STRICT_VISUEL = process.env.ACCUEIL_VISUEL_STRICT === '1';

// Seul ajout accepté depuis la référence : les deux scripts du choix Français / English
const SCRIPTS_LANGUE = '    <script src="langue-en.js"></script>\n    <script src="langue.js"></script>\n';
const sha = (f) => {
  let c = fs.readFileSync(path.join(RACINE, f));
  if (f === 'index.html') c = c.toString('utf8').replace(SCRIPTS_LANGUE, '');
  return crypto.createHash('sha256').update(c).digest('hex');
};

test('Fichiers de la page d\'accueil identiques', () => {
  for (const [f, h] of Object.entries(EMPREINTES)) assert.equal(sha(f), h, f + ' a changé');
});

test('Structure, textes, cartes et contacts identiques ; rendu comparé aux captures', async () => {
  await ouvrirAccueil(async (nav, url) => {
    for (const [nom, vp] of Object.entries(FORMATS)) {
      const page = await nav.newPage({ viewport: vp, deviceScaleFactor: 1 });
      await page.goto(url + '/index.html', { waitUntil: 'networkidle' });
      if (nom === 'ordinateur') assert.deepEqual(await structureAccueil(page), STRUCT);
      const ref = PNG.sync.read(fs.readFileSync(path.join(DOSSIER, nom + '.png')));
      const act = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }));
      await page.close();
      if (ref.width !== act.width || ref.height !== act.height) {
        const msg = nom + ' : dimensions ' + act.width + '×' + act.height + ' au lieu de ' + ref.width + '×' + ref.height;
        if (STRICT_VISUEL) assert.fail(msg); else { console.log('# info ' + msg); continue; }
      }
      const diff = pixelmatch(ref.data, act.data, null, ref.width, ref.height, { threshold: 0.1 });
      const part = diff / (ref.width * ref.height);
      console.log('# ' + nom + ' : ' + (part * 100).toFixed(3) + ' % de pixels différents');
      if (STRICT_VISUEL) assert.ok(part < 0.001, nom + ' : rendu différent de la référence');
    }
  });
});
