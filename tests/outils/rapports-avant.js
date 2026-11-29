#!/usr/bin/env node
// ================================================================
//  Génère les rapports PDF « AVANT » avec le rapport.js ACTUEL,
//  pour 3 modules × (liste courte, liste longue). Sert de base de
//  comparaison pour la phase Rapport (T-27).
//  Limite : la vue 3D (canvas du navigateur) n'est pas incluse ;
//  le logo Pulsar est passé en image comme dans l'application.
// ================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { jsPDF } = require('jspdf');
require('jspdf-autotable');
const { RACINE, charger } = require('../aides/charger');
const { executerCas } = require('../aides/executer');
const { CAS } = require('../cas/cas-moteur');

const SORTIE = path.join(__dirname, '..', 'references', 'rapports-avant');
fs.mkdirSync(SORTIE, { recursive: true });
// Liste courte = un cas existant ; liste longue = tous les appareils des cas du module réunis
const CHOIX = { 'Ménage': ['M01', 'M04', 'M'], 'Entreprise & Institution': ['E05', 'E02', 'E'], 'Agricole': ['A01', 'A03', 'A'] };
function casLong(prefixe, base) {
  const b = CAS.find((c) => c.id === base);
  const eq = CAS.filter((c) => c.id.startsWith(prefixe)).flatMap((c) => c.equipements);
  return Object.assign({}, b, { id: prefixe + '-LONG', equipements: eq });
}

let fichierCourant = null;
// jsPDF définit save() sur chaque instance : on l'intercepte à la création
function JsPDFTest(...a) {
  const doc = new jsPDF(...a);
  doc.save = function () { fs.writeFileSync(path.join(SORTIE, fichierCourant), Buffer.from(doc.output('arraybuffer'))); return doc; };
  return doc;
}

const ctx = charger(['coeff-demarrage.js', 'catalogues.js', 'moteur.js', 'rapport.js'], { window: { jspdf: { jsPDF: JsPDFTest } } });
const logo = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(RACINE, 'images', 'Pulsar Icon.jpeg')).toString('base64');
ctx.capturerScene3D = () => null;

Object.entries(CHOIX).forEach(([module, ids]) => {
  const [court, base, prefixe] = ids;
  [court, prefixe].forEach((id, i) => {
    const cas = i === 0 ? CAS.find((c) => c.id === id) : casLong(prefixe, base);
    const r = executerCas(ctx, cas).brut;
    const contexte = { nomModule: 'Projet ' + cas.id + ' — ' + module, ville: { nom: 'Lomé' }, marque: { nom: '', logoDataUrl: logo }, prefixeRef: 'PEG' };
    const sections = ctx.construireSectionsRapport(r, contexte);
    fichierCourant = 'avant-' + cas.id + '-' + (i === 0 ? 'court' : 'long') + '.pdf';
    ctx.genererPDFDepuisSections(sections, contexte);
    console.log('Écrit : ' + fichierCourant + ' (' + cas.equipements.length + ' appareils)');
  });
});
