// ================================================================
//  PULSAR ECO GROUP — CATALOGUES
//  Entrées marquées "source: officielle" = données vérifiées sur
//  fiche technique constructeur ou distributeur agréé.
//  Utilisez "+ Nouveau" dans l'application pour ajouter vos modèles réels.
// ================================================================

var PANNEAUX_CATALOGUE = [
  { id:'p1', fabricant:'JA Solar', modele:'JAM72S30-550/MR', puissance:550, annee:2024, voc:49.90, icc:14.00, vmp:41.96, imp:13.11, source:'officielle' },
  { id:'p2', fabricant:'JA Solar', modele:'JAM72S30-525/MR', puissance:525, annee:2024, voc:49.15, icc:13.65, vmp:41.15, imp:12.76, source:'officielle' },
  { id:'p3', fabricant:'Pulsar Référence', modele:'PR-600M', puissance:600, annee:2026, voc:41.69, icc:18.40, vmp:34.80, imp:17.20, source:'référence pédagogique' },
  { id:'p4', fabricant:'Jinko Solar', modele:'Tiger Neo 78HL4-BDV', puissance:475, annee:2024, voc:44.90, icc:13.50, vmp:37.50, imp:12.67, source:'courante marché' },
  { id:'p5', fabricant:'Jinko Solar', modele:'Tiger Pro 72HC', puissance:400, annee:2023, voc:37.60, icc:13.60, vmp:31.40, imp:12.74, source:'courante marché' },
  { id:'p6', fabricant:'Canadian Solar', modele:'HiKu6 CS6W', puissance:545, annee:2024, voc:49.50, icc:14.03, vmp:41.40, imp:13.17, source:'courante marché' },
  { id:'p7', fabricant:'Trina Solar', modele:'Vertex S+ TSM', puissance:445, annee:2024, voc:39.90, icc:14.20, vmp:33.40, imp:13.32, source:'courante marché' },
  { id:'p8', fabricant:'Longi', modele:'Hi-MO6 LR5', puissance:585, annee:2025, voc:50.30, icc:14.50, vmp:42.10, imp:13.89, source:'courante marché' },
  { id:'p9', fabricant:'Risen Energy', modele:'Titan RSM', puissance:590, annee:2025, voc:51.20, icc:14.60, vmp:42.90, imp:13.75, source:'courante marché' },
];

var BATTERIES_CATALOGUE = [
  { id:'b1', fabricant:'Pylontech', modele:'US3000C', type:'Lithium-LiFePO4', tension:48, capaciteAh:74, capaciteWh:3552, dod:0.95, cycles:6000, source:'officielle' },
  { id:'b2', fabricant:'Pylontech', modele:'US5000', type:'Lithium-LiFePO4', tension:48, capaciteAh:100, capaciteWh:4800, dod:0.95, cycles:6000, source:'courante marché' },
  { id:'b3', fabricant:'Générique', modele:'LiFePO4 48V 100Ah', type:'Lithium-LiFePO4', tension:48, capaciteAh:100, capaciteWh:4800, dod:0.95, cycles:6000, source:'référence pédagogique' },
  { id:'b4', fabricant:'Générique', modele:'LiFePO4 48V 200Ah', type:'Lithium-LiFePO4', tension:48, capaciteAh:200, capaciteWh:9600, dod:0.95, cycles:6000, source:'référence pédagogique' },
  { id:'b5', fabricant:'Générique', modele:'Lithium-ion 48V 100Ah', type:'Lithium-ion', tension:48, capaciteAh:100, capaciteWh:4800, dod:0.90, cycles:4000, source:'courante marché' },
  { id:'b6', fabricant:'Générique', modele:'OPzV 2V 1000Ah', type:'OPzV / OPzS', tension:2, capaciteAh:1000, capaciteWh:2000, dod:0.80, cycles:1500, source:'courante marché (pompage/agricole)' },
  { id:'b7', fabricant:'Générique', modele:'OPzS 2V 1500Ah', type:'OPzV / OPzS', tension:2, capaciteAh:1500, capaciteWh:3000, dod:0.80, cycles:1500, source:'courante marché (pompage/agricole)' },
  { id:'b8', fabricant:'Générique', modele:'GEL 12V 200Ah', type:'GEL', tension:12, capaciteAh:200, capaciteWh:2400, dod:0.80, cycles:1200, source:'courante marché' },
  { id:'b9', fabricant:'Générique', modele:'AGM 12V 100Ah', type:'AGM', tension:12, capaciteAh:100, capaciteWh:1200, dod:0.50, cycles:600, source:'courante marché' },
  { id:'b10', fabricant:'Générique', modele:'LiFePO4 24V 100Ah', type:'Lithium-LiFePO4', tension:24, capaciteAh:100, capaciteWh:2400, dod:0.95, cycles:6000, source:'courante marché' },
  { id:'b11', fabricant:'Générique', modele:'LiFePO4 12V 100Ah', type:'Lithium-LiFePO4', tension:12, capaciteAh:100, capaciteWh:1200, dod:0.95, cycles:6000, source:'courante marché' },
];

// ================================================================
//  ONDULEURS — gamme élargie 12V à triphasé professionnel
// ================================================================
var ONDULEURS_CATALOGUE = [
  // ----- Petits systèmes résidentiels 12V / 24V (gamme manquante avant) -----
  { id:'o8', fabricant:'MPP Solar', modele:'PIP-1212MSD', puissanceNominale:1200, puissanceCrete:2400,
    tensionBatMin:10, tensionBatMax:15, courantChargeMax:60, courantDechargeMax:60,
    vocMax:90, mpptMin:30, mpptMax:90, nbMppt:1, imppMax:18,
    tensionSortie:'230V mono', type:'Off-grid', rendement:93, source:'courante marché (gamme MPP Solar PIP-MS)' },
  { id:'o9', fabricant:'MPP Solar', modele:'PIP-2424MSD', puissanceNominale:2400, puissanceCrete:4800,
    tensionBatMin:20, tensionBatMax:30, courantChargeMax:60, courantDechargeMax:60,
    vocMax:100, mpptMin:35, mpptMax:100, nbMppt:1, imppMax:18,
    tensionSortie:'230V mono', type:'Off-grid', rendement:93, source:'courante marché (gamme MPP Solar PIP-MS)' },
  // ----- Systèmes 48V petits/moyens -----
  { id:'o5', fabricant:'MPP Solar', modele:'PIP-5048MK', puissanceNominale:5000, puissanceCrete:10000,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:80, courantDechargeMax:80,
    vocMax:450, mpptMin:60, mpptMax:430, nbMppt:1, imppMax:18,
    tensionSortie:'230V mono', type:'Off-grid', rendement:93, source:'courante marché' },
  { id:'o3', fabricant:'Growatt', modele:'SPF 5000 ES', puissanceNominale:5000, puissanceCrete:10000,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:100, courantDechargeMax:100,
    vocMax:450, mpptMin:60, mpptMax:430, nbMppt:1, imppMax:18,
    tensionSortie:'230V mono', type:'Off-grid', rendement:93, source:'courante marché' },
  { id:'o10', fabricant:'Growatt', modele:'SPF 3000 TL', puissanceNominale:3000, puissanceCrete:6000,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:60, courantDechargeMax:60,
    vocMax:450, mpptMin:60, mpptMax:430, nbMppt:1, imppMax:16,
    tensionSortie:'230V mono', type:'Off-grid', rendement:93, source:'courante marché' },
  { id:'o2', fabricant:'Deye', modele:'SUN-3.6K-SG04LP1-EU', puissanceNominale:3600, puissanceCrete:7200,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:70, courantDechargeMax:70,
    vocMax:500, mpptMin:150, mpptMax:425, nbMppt:1, imppMax:17,
    tensionSortie:'230V mono', type:'Hybride', rendement:97.6, source:'officielle' },
  { id:'o1', fabricant:'Deye', modele:'SUN-5K-SG04LP1-EU', puissanceNominale:5000, puissanceCrete:10000,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:120, courantDechargeMax:120,
    vocMax:500, mpptMin:150, mpptMax:425, nbMppt:2, imppMax:13,
    tensionSortie:'230V mono', type:'Hybride', rendement:97.6, source:'officielle' },
  { id:'o4', fabricant:'Victron Energy', modele:'MultiPlus-II 48/5000', puissanceNominale:5000, puissanceCrete:10000,
    tensionBatMin:38, tensionBatMax:66, courantChargeMax:120, courantDechargeMax:120,
    vocMax:null, mpptMin:null, mpptMax:null, nbMppt:0, imppMax:null,
    tensionSortie:'230V mono', type:'Off-grid (MPPT séparé requis)', rendement:96, source:'courante marché' },
  // ----- Systèmes 48V puissants (moyennes entreprises) -----
  { id:'o11', fabricant:'MPP Solar', modele:'MPI 10K', puissanceNominale:10000, puissanceCrete:20000,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:200, courantDechargeMax:200,
    vocMax:900, mpptMin:60, mpptMax:850, nbMppt:2, imppMax:20,
    tensionSortie:'230V mono / 380V tri', type:'Hybride', rendement:96, source:'officielle' },
  { id:'o7', fabricant:'Deye', modele:'SUN-12K-SG04LP3-EU', puissanceNominale:12000, puissanceCrete:24000,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:240, courantDechargeMax:240,
    vocMax:800, mpptMin:200, mpptMax:650, nbMppt:2, imppMax:17,
    tensionSortie:'380V tri', type:'Hybride', rendement:97.6, source:'officielle' },
  // ----- Gros systèmes industriels / triphasés haute tension -----
  { id:'o6', fabricant:'ATESS', modele:'HPS30 (triphasé)', puissanceNominale:30000, puissanceCrete:45000,
    tensionBatMin:400, tensionBatMax:560, courantChargeMax:100, courantDechargeMax:100,
    vocMax:1000, mpptMin:480, mpptMax:800, nbMppt:2, imppMax:94,
    tensionSortie:'380V tri', type:'Hybride pro', rendement:97, source:'courante marché (pro/entreprise)' },
];

// ================================================================
//  ONDULEURS AJOUTÉS LE 29/11/2026 — liste du client (listes_des_onduleur.zip)
//  + modèles vérifiés sur fiches constructeur. Valeurs recopiées des fiches :
//  aucune valeur inventée ; un champ absent de la fiche est laissé vide.
//  imppMax = courant max de fonctionnement PAR MPPT (même convention que ci-dessus).
//  paralleleMax = nombre max d'unités en parallèle annoncé par le fabricant.
// ================================================================
var SOURCE_FELICITY_IVEM = 'Fiche Felicity Solar IVEM4024-II…12048-II (liste client), p.2 — vérifié le 29/11/2026';
var SOURCE_FELICITY_IVGM = 'Fiche Felicity Solar IVGM5-8KLP2G1 (liste client), p.2 — vérifié le 29/11/2026';
var SOURCE_DEYE_SG01LP1 = 'Fiche officielle Deye SUN-7.6/8K-SG01LP1-EU (deyeinverter.com, 2026) — vérifié le 29/11/2026';
ONDULEURS_CATALOGUE.push(
  // ----- Felicity Solar IVEM : hors réseau, haute fréquence, sortie 230 V (liste client) -----
  { id:'o12', fabricant:'Felicity Solar', modele:'IVEM4024-II', puissanceNominale:4000, puissanceVA:4000,
    tensionBatMin:24, tensionBatMax:24, courantChargeMax:120,
    vocMax:500, mpptMin:60, mpptMax:500, tensionDemarrage:60, nbMppt:1, imppMax:27, puissancePVMax:6000, paralleleMax:1,
    tensionSortie:'230 V mono', type:'Off-grid', frequence:'Haute fréquence',
    note:'Tension batterie : 24 V nominal (plage non publiée). Surcharge non publiée.', source:SOURCE_FELICITY_IVEM },
  { id:'o13', fabricant:'Felicity Solar', modele:'IVEM6048-II', puissanceNominale:6000, puissanceVA:6000, puissanceCrete:12000,
    tensionBatMin:48, tensionBatMax:48, courantChargeMax:120,
    vocMax:500, mpptMin:90, mpptMax:450, tensionDemarrage:95, nbMppt:1, imppMax:27, puissancePVMax:7500, paralleleMax:12,
    tensionSortie:'230 V mono', type:'Off-grid', frequence:'Haute fréquence', rendement:93, surcharge:'2 × puissance nominale pendant 5 s',
    note:'Tension batterie : 48 V nominal (plage non publiée).', source:'Fiches Felicity Solar IVEM6048-II EN et FR (liste client), p.2 — vérifié le 29/11/2026' },
  { id:'o14', fabricant:'Felicity Solar', modele:'IVEM8048-II', puissanceNominale:8000, puissanceVA:8000,
    tensionBatMin:48, tensionBatMax:48, courantChargeMax:150,
    vocMax:500, mpptMin:90, mpptMax:450, tensionDemarrage:100, nbMppt:2, imppMax:20, puissancePVMax:10000, paralleleMax:6,
    tensionSortie:'230 V mono', type:'Off-grid', frequence:'Haute fréquence',
    note:'2 entrées PV de 20 A (5 000 W par entrée). Tension batterie : 48 V nominal. Surcharge non publiée.', source:SOURCE_FELICITY_IVEM },
  { id:'o15', fabricant:'Felicity Solar', modele:'IVEM12048-II', puissanceNominale:12000, puissanceVA:12000,
    tensionBatMin:48, tensionBatMax:48, courantChargeMax:240,
    vocMax:500, mpptMin:90, mpptMax:450, tensionDemarrage:100, nbMppt:2, imppMax:27, puissancePVMax:15000, paralleleMax:6,
    tensionSortie:'230 V mono', type:'Off-grid', frequence:'Haute fréquence',
    note:'2 entrées PV de 27 A (7 500 W par entrée). Tension batterie : 48 V nominal. Surcharge non publiée.', source:SOURCE_FELICITY_IVEM },
  // ----- Felicity Solar IVGM : hybride basse tension, SORTIE 120/240 V biphasée (liste client) -----
  { id:'o16', fabricant:'Felicity Solar', modele:'IVGM5KLP2G1', puissanceNominale:5000, puissanceVA:5500,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:120, courantDechargeMax:120,
    vocMax:500, mpptMin:120, mpptMax:425, tensionDemarrage:100, nbMppt:2, imppMax:13, iscMax:17, puissancePVMax:7500, paralleleMax:6,
    tensionSortie:'120/240 V biphasé (208 V)', type:'Hybride', frequence:'Haute fréquence',
    note:'⚠️ Sortie 120/240 V : ne convient pas tel quel à un réseau 230 V monophasé. 13+13 A, Isc 17+17 A.', source:SOURCE_FELICITY_IVGM },
  { id:'o17', fabricant:'Felicity Solar', modele:'IVGM6KLP2G1', puissanceNominale:6000, puissanceVA:6600,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:135, courantDechargeMax:135,
    vocMax:500, mpptMin:120, mpptMax:425, tensionDemarrage:100, nbMppt:2, imppMax:13, iscMax:17, puissancePVMax:9000, paralleleMax:6,
    tensionSortie:'120/240 V biphasé (208 V)', type:'Hybride', frequence:'Haute fréquence',
    note:'⚠️ Sortie 120/240 V. Entrées 26+13 A (valeur la plus faible retenue), Isc 44+17 A.', source:SOURCE_FELICITY_IVGM },
  { id:'o18', fabricant:'Felicity Solar', modele:'IVGM7KLP2G1', puissanceNominale:7600, puissanceVA:8360,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:190, courantDechargeMax:190,
    vocMax:500, mpptMin:120, mpptMax:425, tensionDemarrage:100, nbMppt:2, imppMax:26, iscMax:44, puissancePVMax:11400, paralleleMax:6,
    tensionSortie:'120/240 V biphasé (208 V)', type:'Hybride', frequence:'Haute fréquence',
    note:'⚠️ Sortie 120/240 V. Le nom de fichier client indique « IVGM7K6 », la fiche indique « IVGM7KLP2G1 ».', source:SOURCE_FELICITY_IVGM },
  { id:'o19', fabricant:'Felicity Solar', modele:'IVGM8KLP2G1', puissanceNominale:8000, puissanceVA:8800,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:190, courantDechargeMax:190,
    vocMax:500, mpptMin:120, mpptMax:425, tensionDemarrage:100, nbMppt:2, imppMax:26, iscMax:44, puissancePVMax:12000, paralleleMax:6,
    tensionSortie:'120/240 V biphasé (208 V)', type:'Hybride', frequence:'Haute fréquence',
    note:'⚠️ Sortie 120/240 V : ne convient pas tel quel à un réseau 230 V monophasé.', source:SOURCE_FELICITY_IVGM },
  // ----- Modèles vérifiés sur fiche constructeur -----
  { id:'o20', fabricant:'Deye', modele:'SUN-7.6K-SG01LP1-EU', puissanceNominale:7600, puissanceVA:8360,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:190, courantDechargeMax:190,
    vocMax:500, mpptMin:150, mpptMax:425, tensionDemarrage:125, nbMppt:2, imppMax:22, iscMax:28, puissancePVMax:9880,
    tensionSortie:'230 V mono', type:'Hybride', frequence:'Haute fréquence', source:SOURCE_DEYE_SG01LP1 },
  { id:'o21', fabricant:'Deye', modele:'SUN-8K-SG01LP1-EU', puissanceNominale:8000, puissanceVA:8800,
    tensionBatMin:40, tensionBatMax:60, courantChargeMax:190, courantDechargeMax:190,
    vocMax:500, mpptMin:150, mpptMax:425, tensionDemarrage:125, nbMppt:2, imppMax:22, iscMax:28, puissancePVMax:10400,
    tensionSortie:'230 V mono', type:'Hybride', frequence:'Haute fréquence', source:SOURCE_DEYE_SG01LP1 },
  { id:'o22', fabricant:'Growatt', modele:'SPF 6000 ES Plus', puissanceNominale:6000, puissanceVA:6000, puissanceCrete:12000,
    tensionBatMin:48, tensionBatMax:48, vocMax:500, mpptMin:120, mpptMax:450, nbMppt:2, puissancePVMax:8000, paralleleMax:6,
    tensionSortie:'230 V mono', type:'Off-grid', frequence:'Haute fréquence', rendement:93, surcharge:'12 000 VA (crête)',
    aVerifier:true, note:'Tension batterie : 48 V nominal. Courant max par MPPT non publié sur la fiche consultée : à vérifier (exclu de la recommandation automatique).',
    source:'Fiche Growatt SPF 6000 ES Plus (PDF constructeur diffusé par revendeur) — vérifié le 29/11/2026' }
);

// Onduleurs proposés par la RECOMMANDATION AUTOMATIQUE : on écarte ceux dont la sortie
// n'est pas en 230 V (ex. 120/240 V biphasé), ceux dont une donnée obligatoire reste à
// vérifier, et les ensembles en parallèle. Ils restent sélectionnables à la main.
function onduleursPourRecommandation() {
  return ONDULEURS_CATALOGUE.filter(function (o) {
    return !o.parallele && !o.aVerifier && !/120\/240|208 ?V/.test(o.tensionSortie || '');
  });
}

// ================================================================
//  ONDULEURS RÉSEAU (on-grid) SANS BATTERIE — liste du client (Deye)
//  Présents au catalogue pour information. Ils ne sont PAS sélectionnables
//  dans le parcours actuel, qui dimensionne toujours un parc de batteries.
//  « LV » = sortie réseau 127/220 V (et non batterie basse tension).
// ================================================================
var ONDULEURS_RESEAU_CATALOGUE = (function () {
  var src = 'Fiche Deye fournie par le client (copie deye.com) — relevé le 29/11/2026';
  var l = [];
  function ajouter(modele, kW, pvMaxKW, d) { l.push(Object.assign({ id: 'r' + (l.length + 1), fabricant: 'Deye', modele: modele, puissanceNominale: Math.round(kW * 1000), puissancePVMax: pvMaxKW ? Math.round(pvMaxKW * 1000) : undefined, type: 'Réseau (on-grid), sans batterie', source: src }, d)); }
  var g02 = { phases: 'Monophasé', tensionSortie: '220/230 V', vocMax: 550, mpptMin: 70, mpptMax: 500, tensionDemarrage: 80, nbMppt: 2 };
  ajouter('SUN-7K-G02P1-EU-AM2', 7, 10.5, Object.assign({ imppMaxTexte: '18+26 A', iscTexte: '27+39 A' }, g02));
  ajouter('SUN-7.5K-G02P1-EU-AM2', 7.5, 11.3, Object.assign({ imppMaxTexte: '18+26 A', iscTexte: '27+39 A' }, g02));
  ajouter('SUN-8K-G02P1-EU-AM2', 8, 12, Object.assign({ imppMaxTexte: '18+26 A', iscTexte: '27+39 A' }, g02));
  ajouter('SUN-9K-G02P1-EU-AM2', 9, 13.5, Object.assign({ imppMaxTexte: '26+26 A', iscTexte: '39+39 A' }, g02));
  ajouter('SUN-10K-G02P1-EU-AM2', 10, 15, Object.assign({ imppMaxTexte: '26+26 A', iscTexte: '39+39 A' }, g02));
  ajouter('SUN-10.5K-G02P1-EU-AM2', 10.5, 15.8, Object.assign({ imppMaxTexte: '26+26 A', iscTexte: '39+39 A' }, g02));
  var g04 = { phases: 'Monophasé', tensionSortie: '220/230 V', vocMax: 550, mpptMin: 70, mpptMax: 500, tensionDemarrage: 80, nbMppt: 1, imppMaxTexte: '20 A', iscTexte: '30 A' };
  [[1, 1.3], [1.5, 2], [2, 2.6], [2.2, 2.9], [2.5, 3.3], [2.7, 3.5], [3, 3.9], [3.3, 4.3], [3.6, 4.7], [4, 5.2]].forEach(function (m) {
    ajouter('SUN-' + m[0] + 'K-G04P1-EU-AM1', m[0], m[1], g04);
  });
  var g01 = { phases: 'Triphasé', tensionSortie: '230/400 V', vocMax: 1100, mpptMin: 200, mpptMax: 1000, tensionDemarrage: 250, nbMppt: 8, note: 'Courants par MPPT non fournis : à vérifier sur la fiche officielle.' };
  [120, 125, 130, 135, 136].forEach(function (k) { ajouter('SUN-' + k + 'K-G01P3-EU-AM8', k, null, g01); });
  var g04p3 = { phases: 'Triphasé', tensionSortie: '220/380 V, 230/400 V', vocMax: 1100, mpptMin: 200, mpptMax: 1000, tensionDemarrage: 250, nbMppt: 4, imppMaxTexte: '40×4 A', iscTexte: '60×4 A' };
  [[60, 90], [70, 105], [75, 112.5], [80, 120]].forEach(function (m) { ajouter('SUN-' + m[0] + 'K-G04P3-EU-AM4', m[0], m[1], g04p3); });
  var lv8 = { phases: 'Triphasé basse tension réseau', tensionSortie: '127/220 V, 133/230 V', vocMax: 800, mpptMin: 200, mpptMax: 700, tensionDemarrage: 250, nbMppt: 8, note: 'Courants par MPPT non fournis : à vérifier sur la fiche officielle.' };
  [[60, 90], [70, 105], [75, 112.5]].forEach(function (m) { ajouter('SUN-' + m[0] + 'K-G01P3-EU-AM8-LV', m[0], m[1], lv8); });
  var lv4 = { phases: 'Triphasé basse tension réseau', tensionSortie: '127/220 V, 133/230 V', vocMax: 800, mpptMin: 200, mpptMax: 700, tensionDemarrage: 250, imppMaxTexte: '40 A par MPPT', iscTexte: '60 A par MPPT', note: '3 ou 4 MPPT selon le modèle : à confirmer.' };
  [[23, 36.8], [25, 40], [30, 48]].forEach(function (m) { ajouter('SUN-' + m[0] + 'K-G04-LV', m[0], m[1], lv4); });
  return l;
})();

// ================================================================
//  Ajout de composants personnalisés (localStorage — remplacé par
//  un stockage partagé Firestore, voir catalogue-cloud.js)
// ================================================================
function chargerCataloguesPersonnalises() {
  try {
    var perso = JSON.parse(localStorage.getItem('pulsar_catalogues_perso') || '{}');
    (perso.panneaux || []).forEach(function (p) { PANNEAUX_CATALOGUE.push(p); });
    (perso.batteries || []).forEach(function (b) { BATTERIES_CATALOGUE.push(b); });
    (perso.onduleurs || []).forEach(function (o) { ONDULEURS_CATALOGUE.push(o); });
  } catch (e) { /* localStorage indisponible : on ignore */ }
}

function sauvegarderComposantPersonnalise(categorie, composant) {
  composant.id = categorie[0] + 'perso' + Date.now();
  composant.source = 'ajouté par l\'utilisateur';
  try {
    var perso = JSON.parse(localStorage.getItem('pulsar_catalogues_perso') || '{}');
    if (!perso[categorie]) perso[categorie] = [];
    perso[categorie].push(composant);
    localStorage.setItem('pulsar_catalogues_perso', JSON.stringify(perso));
  } catch (e) { /* stockage plein ou indisponible */ }
  return composant;
}