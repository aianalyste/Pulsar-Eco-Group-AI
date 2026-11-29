// ================================================================
//  CAS DE CARACTÉRISATION DU MOTEUR (phase 0)
//  Objectif : figer les résultats ACTUELS du moteur. Ces cas ne
//  disent pas ce qui est « juste » : ils détectent tout changement.
//  plage [a, b] = de a h à b h (b exclue) ; [22, 5] traverse minuit.
// ================================================================
'use strict';

function h(...plages) {
  const a = new Array(24).fill(false);
  plages.forEach(([deb, fin]) => {
    let x = deb;
    do { a[x] = true; x = (x + 1) % 24; } while (x !== fin);
  });
  return a;
}
const H24 = h([0, 0]);
const ap = (nom, pu, nombre, heures) => ({ nom, pu, nombre, heuresActives: heures });

// IR = irradiation de ville-data.js (valeurs actuelles)
const IR = { lome: 6.13, kara: 6.5, dapaong: 6.8, cotonou: 5.51, abidjan: 5.5, dakar: 7.48, bamako: 7.54, tamale: 6.38, inconnue: 5.2 };

const CAS = [
  // ------------------------- MÉNAGE -------------------------
  { id: 'M01', module: 'Ménage', titre: 'Petit kit éclairage + téléphone', IR: IR.lome, panneau: 'p5', batterie: 'b11', onduleur: 'o8', jours: 1,
    equipements: [ap('Lampe LED', 10, 4, h([18, 23])), ap('Chargeur téléphone', 10, 2, h([20, 23]))] },
  { id: 'M02', module: 'Ménage', titre: 'Lampes nuit traversant minuit', IR: IR.lome, panneau: 'p1', batterie: 'b9', onduleur: 'o8', jours: 1,
    equipements: [ap('Lampe chambre', 15, 3, h([22, 5])), ap('Télévision', 80, 1, h([18, 23]))] },
  { id: 'M03', module: 'Ménage', titre: 'Foyer moyen : frigo, ventilateur, TV, fer', IR: IR.lome, panneau: 'p1', batterie: 'b10', onduleur: 'o9', jours: 1,
    equipements: [ap('Réfrigérateur', 150, 1, h([0, 12])), ap('Ventilateur', 75, 2, h([13, 17])), ap('Télévision', 100, 1, h([18, 23])), ap('Fer à repasser', 1000, 1, h([5, 6]))] },
  { id: 'M04', module: 'Ménage', titre: 'Foyer équipé 48 V LiFePO4', IR: IR.lome, panneau: 'p8', batterie: 'b1', onduleur: 'o1', jours: 1,
    equipements: [ap('Réfrigérateur', 200, 1, H24), ap('Congélateur', 250, 1, H24), ap('Climatiseur', 1200, 1, h([13, 17], [22, 2])), ap('Machine à laver le linge', 500, 1, h([9, 11])), ap('Lampe LED', 12, 10, h([18, 23]))] },
  { id: 'M05', module: 'Ménage', titre: 'Deux ventilateurs de même nom', IR: IR.cotonou, panneau: 'p2', batterie: 'b10', onduleur: 'o9', jours: 1,
    equipements: [ap('Ventilateur', 75, 1, h([8, 12])), ap('Ventilateur', 100, 1, h([14, 20]))] },
  { id: 'M06', module: 'Ménage', titre: 'Autonomie 2 jours, GEL 12 V', IR: IR.kara, panneau: 'p7', batterie: 'b8', onduleur: 'o8', jours: 2,
    equipements: [ap('Lampe', 20, 5, h([18, 22])), ap('Radio', 15, 1, h([6, 9])), ap('Box internet', 12, 1, H24)] },
  { id: 'M07', module: 'Ménage', titre: 'Autonomie 1,5 jour, Lithium-ion', IR: IR.abidjan, panneau: 'p6', batterie: 'b5', onduleur: 'o3', jours: 1.5,
    equipements: [ap('Réfrigérateur', 180, 1, H24), ap('Télévision', 120, 2, h([19, 23])), ap('Ordinateur', 65, 1, h([8, 12]))] },
  { id: 'M08', module: 'Ménage', titre: 'Micro-ondes et bouilloire (pointe)', IR: IR.dakar, panneau: 'p9', batterie: 'b1', onduleur: 'o3', jours: 1,
    equipements: [ap('Four à micro-ondes', 1200, 1, h([12, 13])), ap('Bouilloire', 2000, 1, h([6, 7])), ap('Lampe', 10, 6, h([18, 23]))] },
  { id: 'M09', module: 'Ménage', titre: 'Ville inconnue (IR estimée)', IR: IR.inconnue, panneau: 'p4', batterie: 'b10', onduleur: 'o9', jours: 1,
    equipements: [ap('Ampoule', 9, 8, h([18, 23])), ap('Ventilateur', 60, 3, h([12, 16]))] },
  { id: 'M10', module: 'Ménage', titre: 'Onduleur sans entrée PV (Victron)', IR: IR.lome, panneau: 'p1', batterie: 'b1', onduleur: 'o4', jours: 1,
    equipements: [ap('Réfrigérateur', 150, 1, H24), ap('Télévision', 100, 1, h([18, 23]))] },
  { id: 'M11', module: 'Ménage', titre: 'Sans onduleur choisi', IR: IR.lome, panneau: 'p1', batterie: 'b1', onduleur: null, jours: 1,
    equipements: [ap('Réfrigérateur', 150, 1, H24), ap('Lampe', 10, 5, h([18, 23]))] },
  { id: 'M12', module: 'Ménage', titre: 'AGM 12 V, profondeur 50 %', IR: IR.tamale, panneau: 'p5', batterie: 'b9', onduleur: 'o8', jours: 1,
    equipements: [ap('Lampe', 10, 3, h([18, 22])), ap('Chargeur', 5, 2, h([21, 1]))] },

  // ------------------ ENTREPRISES & INSTITUTIONS ------------------
  { id: 'E01', module: 'Entreprise & Institution', titre: 'École : salles + bureau', IR: IR.kara, panneau: 'p1', batterie: 'b2', onduleur: 'o1', jours: 1,
    equipements: [ap('Ordinateur', 65, 10, h([8, 12], [14, 17])), ap('Imprimante', 300, 1, h([9, 10])), ap('Ventilateur', 75, 6, h([10, 16])), ap('Lampe', 18, 20, h([7, 9]))] },
  { id: 'E02', module: 'Entreprise & Institution', titre: 'Clinique 24 h/24', IR: IR.lome, panneau: 'p8', batterie: 'b4', onduleur: 'o7', jours: 1,
    equipements: [ap('Réfrigérateur vaccins', 250, 2, H24), ap('Climatiseur', 1500, 2, h([10, 18])), ap('Éclairage', 20, 30, h([18, 6])), ap('Ordinateur', 80, 4, h([7, 19])), ap('Concentrateur oxygène', 350, 1, h([0, 12]))] },
  { id: 'E03', module: 'Entreprise & Institution', titre: 'PME bureautique', IR: IR.cotonou, panneau: 'p6', batterie: 'b2', onduleur: 'o5', jours: 1,
    equipements: [ap('Ordinateur portable', 60, 8, h([8, 17])), ap('Photocopieur', 800, 1, h([10, 11])), ap('Routeur', 15, 1, H24), ap('Climatiseur', 1000, 1, h([12, 16]))] },
  { id: 'E04', module: 'Entreprise & Institution', titre: 'Atelier menuiserie (inductifs)', IR: IR.tamale, panneau: 'p9', batterie: 'b4', onduleur: 'o11', jours: 1,
    equipements: [ap('Scie circulaire', 1600, 1, h([9, 11])), ap('Rabot', 850, 1, h([14, 15])), ap('Compresseur d\'air', 2200, 1, h([10, 11])), ap('Lampe', 20, 6, h([7, 9]))] },
  { id: 'E05', module: 'Entreprise & Institution', titre: 'Boutique de nuit', IR: IR.lome, panneau: 'p2', batterie: 'b2', onduleur: 'o3', jours: 1,
    equipements: [ap('Enseigne devanture', 40, 2, h([18, 6])), ap('Vitrine réfrigérée', 300, 1, H24), ap('Caméra', 8, 4, H24)] },
  { id: 'E06', module: 'Entreprise & Institution', titre: 'Pressing (fers)', IR: IR.abidjan, panneau: 'p1', batterie: 'b4', onduleur: 'o7', jours: 1,
    equipements: [ap('Fer à repasser', 1200, 3, h([8, 12], [14, 17])), ap('Machine à laver le linge', 2000, 2, h([7, 11])), ap('Sèche-linge', 2400, 1, h([11, 14]))] },
  { id: 'E07', module: 'Entreprise & Institution', titre: 'Industrie : gros besoin', IR: IR.dakar, panneau: 'p8', batterie: 'b4', onduleur: 'o6', jours: 1,
    equipements: [ap('Compresseur d\'air', 2200, 4, h([8, 17])), ap('Climatiseur', 2500, 4, h([9, 18])), ap('Éclairage atelier', 60, 40, h([6, 22]))] },
  { id: 'E08', module: 'Entreprise & Institution', titre: 'Bureau 2 jours d\'autonomie', IR: IR.bamako, panneau: 'p3', batterie: 'b1', onduleur: 'o2', jours: 2,
    equipements: [ap('Ordinateur', 80, 3, h([8, 17])), ap('Imprimante', 250, 1, h([10, 11])), ap('Lampe', 15, 6, h([17, 20]))] },
  { id: 'E09', module: 'Entreprise & Institution', titre: 'Salle serveur + clim', IR: IR.lome, panneau: 'p6', batterie: 'b4', onduleur: 'o11', jours: 1,
    equipements: [ap('Serveur', 400, 2, H24), ap('Climatiseur', 1200, 1, H24), ap('Modem', 20, 2, H24)] },
  { id: 'E10', module: 'Entreprise & Institution', titre: 'Panneau Voc élevé, onduleur 12 V', IR: IR.lome, panneau: 'p9', batterie: 'b11', onduleur: 'o8', jours: 1,
    equipements: [ap('Lampe', 10, 10, h([18, 23])), ap('Ordinateur', 60, 2, h([8, 12]))] },

  // ------------------------- AGRICOLE -------------------------
  { id: 'A01', module: 'Agricole', titre: 'Pompe immergée en journée', IR: IR.kara, panneau: 'p1', batterie: 'b1', onduleur: 'o3', jours: 1,
    equipements: [ap('Pompe immergée', 1100, 1, h([9, 15]))] },
  { id: 'A02', module: 'Agricole', titre: 'Pompe de surface + éclairage', IR: IR.dapaong, panneau: 'p4', batterie: 'b2', onduleur: 'o1', jours: 1,
    equipements: [ap('Pompe de surface', 750, 1, h([8, 12])), ap('Éclairage extérieur', 30, 4, h([18, 6]))] },
  { id: 'A03', module: 'Agricole', titre: 'Chambre froide', IR: IR.tamale, panneau: 'p8', batterie: 'b4', onduleur: 'o7', jours: 1,
    equipements: [ap('Chambre froide', 1500, 1, H24), ap('Lampe', 15, 4, h([18, 22]))] },
  { id: 'A04', module: 'Agricole', titre: 'Irrigation deux plages', IR: IR.bamako, panneau: 'p9', batterie: 'b2', onduleur: 'o5', jours: 1,
    equipements: [ap('Pompe d\'alimentation', 900, 1, h([6, 8], [16, 18]))] },
  { id: 'A05', module: 'Agricole', titre: 'Forage profond, grosse pompe', IR: IR.dakar, panneau: 'p8', batterie: 'b4', onduleur: 'o11', jours: 1,
    equipements: [ap('Pompe forage', 4000, 1, h([9, 16]))] },
  { id: 'A06', module: 'Agricole', titre: 'Pompage de nuit (OPzS)', IR: IR.kara, panneau: 'p1', batterie: 'b7', onduleur: 'o7', jours: 1,
    equipements: [ap('Pompe immergée', 1500, 1, h([20, 2]))] },
  { id: 'A07', module: 'Agricole', titre: 'Élevage : ventilation + éclairage', IR: IR.lome, panneau: 'p2', batterie: 'b2', onduleur: 'o1', jours: 1,
    equipements: [ap('Ventilateur', 150, 6, h([11, 17])), ap('Lampe', 20, 12, h([18, 6]))] },
  { id: 'A08', module: 'Agricole', titre: 'Petite pompe 12 V', IR: IR.cotonou, panneau: 'p5', batterie: 'b11', onduleur: 'o8', jours: 1,
    equipements: [ap('Pompe de surface', 200, 1, h([9, 11]))] },
  { id: 'A09', module: 'Agricole', titre: 'Moulin + pompe', IR: IR.tamale, panneau: 'p6', batterie: 'b4', onduleur: 'o7', jours: 1,
    equipements: [ap('Moulin électrique', 3000, 1, h([8, 10])), ap('Pompe immergée', 1100, 1, h([10, 14]))] },
  { id: 'A10', module: 'Agricole', titre: 'Batterie haute tension (ATESS)', IR: IR.dakar, panneau: 'p8', batterie: 'b4', onduleur: 'o6', jours: 1,
    equipements: [ap('Pompe forage', 7500, 2, h([9, 16]))] }
];

// Programmation : noms × durées testés avec proposerProfil()
const PROFILS = [
  ['Réfrigérateur', 12], ['frigo', 24], ['Congélateur', 8], ['Box internet', 24], ['wifi', 24], ['wirefile', 24], ['Caméra', 24],
  ['Fer à repasser', 1], ['Fer à repasser', 3], ['Télévision', 5], ['TV', 2], ['Lampe', 7], ['Ampoule devanture', 12],
  ['Éclairage extérieur', 10], ['Ventilateur', 4], ['ventilo', 4], ['Climatiseur', 8], ['Pompe immergée', 6],
  ['Ordinateur', 8], ['Bouilloire', 1], ['Machine à laver le linge', 2], ['Chargeur téléphone', 4], ['Chauffe-eau', 2],
  ['Scie circulaire', 3], ['Appareil inconnu XYZ', 5], ['Lampe', 0]
];

// Arrangement série/parallèle : NP × Voc × VocMax (+ MPPT)
const ARRANGEMENTS = [
  [1, 49.9, 450], [7, 49.9, 450], [9, 49.9, 450], [10, 49.9, 450], [13, 49.9, 450], [16, 49.9, 450], [17, 41.69, 500],
  [23, 49.9, 500], [2, 49.9, 90], [3, 37.6, 100], [5, 49.9, 40], [11, 49.9, 0], [31, 51.2, 1000],
  [12, 49.9, 450, { vmp: 41.96, mpptMin: 150, mpptMax: 425 }], [20, 49.9, 800, { vmp: 41.96, mpptMin: 200, mpptMax: 650 }]
];

module.exports = { CAS, PROFILS, ARRANGEMENTS, h };
