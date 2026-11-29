// ================================================================
//  Calcule l'ensemble des valeurs de référence à partir du code
//  ACTUEL. Utilisé par le générateur (une seule fois, phase 0) et
//  par les tests (comparaison au fichier figé).
// ================================================================
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { RACINE, chargerMoteurEtRapport, pur } = require('./charger');
const { executerCas, sectionsRapport } = require('./executer');
const { CAS, PROFILS, ARRANGEMENTS } = require('../cas/cas-moteur');

// Empreinte indépendante des fins de ligne (le dépôt contient des copies CRLF et LF)
function empreinte(fichier) {
  const txt = fs.readFileSync(path.join(RACINE, fichier), 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(txt, 'utf8').digest('hex');
}

const FICHIERS_MOTEUR = ['moteur.js', 'coeff-demarrage.js'];
const FICHIERS_SURVEILLES = ['catalogues.js', 'rapport.js', 'ville-data.js'];

function calculerReferences() {
  const ctx = chargerMoteurEtRapport();
  const NOMS_COEFF = ['Réfrigérateur', 'Climatiseur split', 'Pompe immergée', 'Lampe LED', 'Ventilateur', 'Télévision', 'Scie circulaire',
    'Machine à laver le linge', 'Compresseur d\'air', 'Moulin électrique', 'Ordinateur', 'Lampe basse consommation', 'wifi'];

  const cas = {}, rapport = {};
  CAS.forEach((c) => {
    const r = executerCas(ctx, c);
    cas[c.id] = r.json;
    rapport[c.id] = sectionsRapport(ctx, c, r.brut);
  });

  return {
    constantes: pur({
      C: ctx.C, TD_BATTERIE: ctx.TD_BATTERIE, SECTIONS_COMMERCIALES: ctx.SECTIONS_COMMERCIALES,
      CALIBRES_DISJONCTEUR: ctx.CALIBRES_DISJONCTEUR, TENSIONS_DISJONCTEUR: ctx.TENSIONS_DISJONCTEUR,
      COEFF_DEMARRAGE: ctx.COEFF_DEMARRAGE
    }),
    profilsHoraires: pur({ PROFILS_HORAIRES: ctx.PROFILS_HORAIRES, ORDRE_PROFILS: ctx.ORDRE_PROFILS, PROFIL_PAR_CLE_CATALOGUE: ctx.PROFIL_PAR_CLE_CATALOGUE }),
    catalogues: pur({ panneaux: ctx.PANNEAUX_CATALOGUE, batteries: ctx.BATTERIES_CATALOGUE, onduleurs: ctx.ONDULEURS_CATALOGUE }),
    cas,
    rapport,
    profils: PROFILS.map(([nom, t]) => pur({ nom, temps: t, duree: ctx.dureeSuggereeAppareil(nom), proposition: ctx.proposerProfil(nom, t) })),
    arrangements: ARRANGEMENTS.map(([np, voc, vmax, opts]) => pur({ np, voc, vmax, opts: opts || null, r: ctx.calculerArrangementPanneaux(np, voc, vmax, opts) })),
    coefficients: NOMS_COEFF.map((n) => pur({ nom: n, r: ctx.trouverCoeffDemarrage(n) }))
  };
}

function calculerEmpreintes() {
  const e = { moteur: {}, surveilles: {} };
  FICHIERS_MOTEUR.forEach((f) => { e.moteur[f] = empreinte(f); });
  FICHIERS_SURVEILLES.forEach((f) => { e.surveilles[f] = empreinte(f); });
  return e;
}

module.exports = { calculerReferences, calculerEmpreintes, empreinte, FICHIERS_MOTEUR, FICHIERS_SURVEILLES };
