#!/usr/bin/env node
// ================================================================
//  Fige les références de non-régression à partir du code ACTUEL.
//  À n'exécuter qu'une fois (phase 0), ou après une évolution du
//  moteur AUTORISÉE PAR ÉCRIT par le propriétaire :
//      node outils/figer-references.js --force --motif "texte"
//  Le motif est enregistré dans le fichier de référence.
// ================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { calculerReferences, calculerEmpreintes } = require('../aides/references');

const DOSSIER = path.join(__dirname, '..', 'references');
const FICHIER = path.join(DOSSIER, 'moteur-reference.json');
const args = process.argv.slice(2);
const force = args.includes('--force');
const iMotif = args.indexOf('--motif');
const motif = iMotif > -1 ? args[iMotif + 1] : null;

if (fs.existsSync(FICHIER) && !force) {
  console.error('Références déjà figées : ' + FICHIER + '\nRefus d\'écraser. Utilisez --force --motif "<autorisation écrite>".');
  process.exit(1);
}
if (fs.existsSync(FICHIER) && !motif) {
  console.error('--motif obligatoire pour écraser les références.');
  process.exit(1);
}

fs.mkdirSync(DOSSIER, { recursive: true });
const sortie = {
  _info: {
    description: 'Résultats du moteur de calcul PULSAR figés avant toute évolution. Ne pas modifier à la main.',
    figeLe: new Date().toISOString(),
    motif: motif || 'Référence initiale phase 0 (code du commit aca63fa)'
  },
  empreintes: calculerEmpreintes(),
  references: calculerReferences()
};
fs.writeFileSync(FICHIER, JSON.stringify(sortie, null, 1) + '\n');
console.log('Références écrites : ' + FICHIER);
console.log('Cas : ' + Object.keys(sortie.references.cas).length + ' · profils : ' + sortie.references.profils.length + ' · arrangements : ' + sortie.references.arrangements.length);
