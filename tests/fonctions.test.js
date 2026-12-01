// ================================================================
//  NOUVELLES FONCTIONS : cochage des heures, import Excel, irradiation API
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const R = path.resolve(__dirname, '..');
const { proposerCochage, dureeSuggereeCochage, plagesLisibles } = require(path.join(R, 'cochage.js'));
const { analyserFeuilleAppareils } = require(path.join(R, 'import-excel.js'));
const { analyserReponsePower } = require(path.join(R, 'irradiation-api.js'));

const heures = (p) => p.heures.join(',');

test('Cochage : la durée saisie est TOUJOURS respectée exactement (tous appareils, 1 à 24 h, 3 modules)', () => {
  const noms = ['Wi-Fi', 'wirefile', 'Box internet', 'Réfrigérateur', 'Congélateur', 'Télé salon', 'TV', 'Fer à repasser', 'Lampe terrasse',
    'Ampoule devanture', 'Lampe chambre', 'Ventilo', 'Climatiseur', 'Pompe immergée', 'Ordinateur', 'Bouilloire', 'Machine à laver',
    'Chargeur téléphone', 'Chauffe-eau', 'Moulin', 'Appareil inconnu', 'Concentrateur oxygène'];
  for (const m of ['Ménage', 'Entreprise & Institution', 'Agricole'])
    for (const n of noms)
      for (let d = 1; d <= 24; d++) {
        const p = proposerCochage(n, d, m);
        assert.equal(p.heuresActives.filter(Boolean).length, d, `${n} ${d} h (${m})`);
        assert.equal(new Set(p.heures).size, d);
      }
});

test('Cochage : Wi-Fi « H24 » = 24 heures cochées', () => {
  assert.equal(proposerCochage('Wi-Fi', 24, 'Ménage').heures.length, 24);
  assert.equal(proposerCochage('mon wirefile fonctionne H24', 24, 'Ménage').resume, '24 h/24');
  assert.equal(dureeSuggereeCochage('Wi-Fi'), 24);
  assert.equal(dureeSuggereeCochage('Télé H24'), 24);
});

test('Cochage : fer à repasser 1 h = 5 h–6 h ; 2 h = 5 h–7 h', () => {
  assert.equal(heures(proposerCochage('Fer à repasser', 1, 'Ménage')), '5');
  assert.equal(heures(proposerCochage('Fer à repasser', 2, 'Ménage')), '5,6');
});

test('Cochage : télé salon = soir 17 h/18 h–22 h, puis matin ~6 h', () => {
  assert.equal(heures(proposerCochage('Télé salon', 4, 'Ménage')), '18,19,20,21');
  assert.equal(heures(proposerCochage('Télé salon', 5, 'Ménage')), '17,18,19,20,21');
  assert.equal(heures(proposerCochage('Télé salon', 6, 'Ménage')), '6,17,18,19,20,21');
});

test('Cochage : lampe terrasse / devanture 12 h = 18 h–6 h ; 14 h = complétée par les heures voisines', () => {
  assert.equal(proposerCochage('Lampe terrasse', 12, 'Ménage').resume, '18h–6h');
  assert.equal(proposerCochage('Ampoule devanture', 12, 'Entreprise & Institution').resume, '18h–6h');
  const p = proposerCochage('Lampe terrasse', 14, 'Ménage');
  assert.equal(p.heures.length, 14);
  assert.equal(p.resume, '17h–7h');
});

test('Cochage : réfrigérateur 12 h = cycles 1 h sur 2 (jamais forcé à 24 h)', () => {
  const p = proposerCochage('Réfrigérateur', 12, 'Ménage');
  assert.equal(heures(p), '0,2,4,6,8,10,12,14,16,18,20,22');
  assert.equal(proposerCochage('Frigo', 8, 'Ménage').heures.length, 8);
  assert.equal(proposerCochage('Réfrigérateur', 24, 'Ménage').heures.length, 24);
});

test('Cochage : deux appareils de même nom = deux propositions indépendantes', () => {
  assert.equal(proposerCochage('Ventilateur', 4, 'Ménage').heures.length, 4);
  assert.equal(proposerCochage('Ventilateur', 6, 'Ménage').heures.length, 6);
});

test('Cochage : durée invalide = aucune proposition', () => {
  assert.equal(proposerCochage('Lampe', 0, 'Ménage'), null);
  assert.equal(proposerCochage('Lampe', 25, 'Ménage'), null);
  assert.equal(proposerCochage('Lampe', '', 'Ménage'), null);
});

test('Cochage : lecture des plages avec passage de minuit', () => {
  assert.equal(plagesLisibles([22, 23, 0, 1, 2, 3, 4]), '22h–5h');
  assert.equal(plagesLisibles([6, 7, 18, 19, 20, 21]), '6h–8h, 18h–22h');
});

test('Import Excel : colonnes reconnues, lignes valides et erreurs signalées, pas de fusion par nom', () => {
  const lignes = [
    ['Liste des appareils — Maison Kossi'],
    ["Nom de l'appareil", 'Puissance unitaire (W)', 'Nombre', "Temps d'utilisation (h/jour)"],
    ['Ventilateur', 75, 2, 6],
    ['Ventilateur', '100', '1', '4'],
    ['Lampe', '15 W', 4, 12],
    ['', '', '', ''],
    ['Fer', 1000, 1, 1.5],
    ['Frigo', 0, 1, 12],
    ['', 50, 1, 3],
    ['Box', 12, 1, 30]
  ];
  const a = analyserFeuilleAppareils(lignes);
  assert.equal(a.erreur, null);
  assert.equal(a.lignes.length, 7);
  assert.deepEqual(a.lignes.filter((l) => l.valide).map((l) => [l.nom, l.pu, l.nombre, l.temps]),
    [['Ventilateur', 75, 2, 6], ['Ventilateur', 100, 1, 4], ['Lampe', 15, 4, 12]]);
  assert.match(a.lignes[3].erreurs.join(), /heures entières/);
  assert.match(a.lignes[4].erreurs.join(), /puissance/);
  assert.match(a.lignes[5].erreurs.join(), /nom manquant/);
  assert.match(a.lignes[6].erreurs.join(), /temps invalide/);
});

test('Import Excel : synonymes d\'en-têtes (Désignation, Qté, Watts, Durée)', () => {
  const a = analyserFeuilleAppareils([['Désignation', 'Watts', 'Qté', 'Durée (h)'], ['Pompe', 750, 1, 4]]);
  assert.equal(a.lignes[0].valide, true);
  assert.equal(a.lignes[0].pu, 750);
});

test('Import Excel : fichier sans en-têtes reconnus = message clair', () => {
  const a = analyserFeuilleAppareils([['a', 'b'], [1, 2]]);
  assert.equal(a.lignes.length, 0);
  assert.match(a.erreur, /En-têtes introuvables/);
});

test('Irradiation API : maximum, moyenne et mois le plus faible ; valeurs manquantes refusées', () => {
  const mois = { JAN: 5.1, FEB: 5.6, MAR: 5.9, APR: 5.8, MAY: 5.5, JUN: 4.6, JUL: 4.2, AUG: 4.3, SEP: 4.7, OCT: 5.3, NOV: 5.4, DEC: 5.0, ANN: 5.12 };
  const j = { properties: { parameter: { ALLSKY_SFC_SW_DWN: mois } }, header: { fill_value: -999 }, parameters: { ALLSKY_SFC_SW_DWN: { units: 'kW-hr/m^2/day' } } };
  const r = analyserReponsePower(j);
  assert.equal(r.max, 5.9); assert.equal(r.moisMax, 'Mars');
  assert.equal(r.min, 4.2); assert.equal(r.moisMin, 'Juil.');
  assert.equal(r.moyenne, 5.12);
  const incomplet = JSON.parse(JSON.stringify(j)); incomplet.properties.parameter.ALLSKY_SFC_SW_DWN.JUL = -999;
  assert.throws(() => analyserReponsePower(incomplet), /incomplètes/);
  assert.throws(() => analyserReponsePower({}), /inattendue/);
});

test('Cochage : pour TOUT appareil (connu, inconnu, vide, bizarre) et toute durée 1–24 h, exactement la durée est cochée', () => {
  const { proposerCochage: pc } = require(path.join(R, 'cochage.js'));
  const noms = ['', 'Machine XYZ-3000', 'Bidule', 'Zzz', '???', 'Réfrigérateur', 'Congélateur coffre', 'Wi-Fi', 'Lampe terrasse', 'Fer à repasser', 'Télé salon',
    'Climatiseur 1.5 CV', 'Pompe immergée', 'Imprimante 3D', 'Moulin à maïs', 'Caméra H24', 'Ordinateur', 'ÉQUIPEMENT SPÉCIAL N°7', '12345', 'chauffe-eau'];
  for (const module of ['Ménage', 'Entreprise & Institution', 'Agricole', 'Inconnu']) {
    for (const nom of noms) {
      for (let n = 1; n <= 24; n++) {
        const p = pc(nom, n, module);
        assert.ok(p, `${nom} ${n} h`);
        assert.equal(p.heuresActives.filter(Boolean).length, n, `${module} / « ${nom} » / ${n} h`);
        assert.equal(p.heures.length, n);
      }
    }
  }
});
