// ================================================================
//  Charge les scripts du site (scripts globaux ES5) dans un contexte
//  isolé, SANS les modifier, pour les tester sous Node.js.
// ================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..', '..');

// Document minimal : suffit aux scripts qui injectent une feuille de style au chargement (rapport.js).
function documentMinimal() {
  const noeud = () => ({ style: {}, appendChild() {}, setAttribute() {}, textContent: '' });
  return { createElement: noeud, head: noeud(), body: noeud(), getElementById: () => null, querySelector: () => null };
}

function charger(fichiers, extra) {
  const ctx = Object.assign({ console, document: documentMinimal() }, extra || {});
  vm.createContext(ctx);
  fichiers.forEach((f) => {
    const code = fs.readFileSync(path.join(RACINE, f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
  });
  return ctx;
}

// Moteur + catalogues tels que chargés par menage.html / agri.html / entreprise.html
function chargerMoteur() {
  return charger(['coeff-demarrage.js', 'catalogues.js', 'moteur.js']);
}

function chargerMoteurEtRapport() {
  return charger(['coeff-demarrage.js', 'catalogues.js', 'moteur.js', 'rapport.js']);
}

// Copie « JSON pure » : supprime les prototypes du contexte vm pour comparer proprement
function pur(x) { return JSON.parse(JSON.stringify(x)); }

module.exports = { RACINE, charger, chargerMoteur, chargerMoteurEtRapport, pur };
