// ================================================================
//  Exécute un cas EXACTEMENT comme wizard.js appelle le moteur
//  (mêmes arguments, mêmes valeurs par défaut L1/L2/L3 et Vmax_MPPT).
// ================================================================
'use strict';
const { pur } = require('./charger');

function trouver(liste, id) {
  if (id === null || id === undefined) return null;
  const x = liste.find((e) => e.id === id);
  if (!x) throw new Error('Identifiant de catalogue introuvable : ' + id);
  return x;
}

function executerCas(ctx, cas) {
  const panneau = trouver(ctx.PANNEAUX_CATALOGUE, cas.panneau);
  const batterie = trouver(ctx.BATTERIES_CATALOGUE, cas.batterie);
  const onduleur = trouver(ctx.ONDULEURS_CATALOGUE, cas.onduleur);

  // Étape 2 du wizard : prédimensionnement puis recommandation
  const bilan = ctx.calculerBilanV10(cas.equipements, ctx.C.JOUR_DEBUT, ctx.C.JOUR_FIN);
  const Ej = ctx.calculerEnergieJournaliere(bilan.E_total);
  const Pc = ctx.calculerPuissanceCrete(Ej, cas.IR);
  const recommandation = ctx.recommanderEquipements({
    Pc, bilan, joursAutonomie: cas.jours,
    panneaux: ctx.PANNEAUX_CATALOGUE, onduleurs: (ctx.onduleursPourRecommandation ? ctx.onduleursPourRecommandation() : ctx.ONDULEURS_CATALOGUE), batteries: ctx.BATTERIES_CATALOGUE
  });

  // Étape 6 du wizard : dimensionnement complet
  const input = {
    equipements: cas.equipements, IR: cas.IR, joursAutonomie: cas.jours,
    heureLever: ctx.C.JOUR_DEBUT, heureCoucher: ctx.C.JOUR_FIN,
    panneau, Vmax_MPPT: 150,
    batterie: { type: batterie.type, capacite: batterie.capaciteAh },
    onduleur, L1: 30, L2: 1, L3: 30
  };
  const resultat = ctx.calculDimensionnementComplet(input);

  return { json: pur({ predim: { Ej, Pc }, recommandation, resultat }), brut: resultat };
}

function sectionsRapport(ctx, cas, resultat) {
  const contexte = { nomModule: 'Projet ' + cas.id + ' — ' + cas.module, ville: { nom: 'Ville ' + cas.id }, marque: { nom: '', logoDataUrl: null }, prefixeRef: 'PEG' };
  return pur(ctx.construireSectionsRapport(resultat, contexte));
}

module.exports = { executerCas, sectionsRapport };
