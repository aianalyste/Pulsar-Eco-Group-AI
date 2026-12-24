// ================================================================
//  PAGE D'ACCUEIL CONFORME À LA RÉFÉRENCE (refonte du 23/12/2026)
//  Changement voulu : npm run captures:accueil -- --force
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

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(RACINE, f))).digest('hex');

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

test('Tarifs affichés sur l\'accueil = tarifs encaissés (base de données)', () => {
  const dossier = path.join(RACINE, 'supabase', 'migrations');
  const sql = fs.readdirSync(dossier).sort().map((f) => fs.readFileSync(path.join(dossier, f), 'utf8')).join('\n');
  const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');
  const [etudiant, pro] = html.split('class="pack').slice(-2).map((b) => [...b.matchAll(/<dd>([\d ]+) FCFA/g)].map((m) => Number(m[1].replace(/ /g, ''))));
  // Dernier prix écrit : création de la formule (insert) ou changement de prix (update, migration 7)
  const prix = (id) => { const m = [...sql.matchAll(new RegExp("\\('" + id + "',[^\\n]*?(\\d{3,5})\\b|set prix = (\\d+)[^\\n]*id = '" + id + "'", 'g'))].pop(); return m && Number(m[1] || m[2]); };
  assert.deepEqual(etudiant, ['etu_jour', 'etu_semaine', 'etu_mois'].map(prix));
  assert.deepEqual(pro, ['pro_jour', 'pro_semaine', 'pro_mois'].map(prix));
});
