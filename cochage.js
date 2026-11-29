// ================================================================
//  PULSAR ECO GROUP — COCHAGE AUTOMATIQUE INTELLIGENT DES HEURES
//  Règles (par ordre de priorité) :
//   1. Le nombre d'heures saisi par l'utilisateur est respecté
//      EXACTEMENT (jamais forcé à 24 h, jamais réduit ni augmenté).
//   2. On coche d'abord les heures les plus convenables pour
//      l'appareil (profil), puis on complète avec les heures les plus
//      proches jusqu'à atteindre exactement la durée demandée.
//   3. Appareils à cycle (réfrigérateur, congélateur…) : la durée est
//      répartie en cycles réguliers sur 24 h (12 h = 1 h sur 2).
//   4. Wi-Fi / box / caméra… « H24 » : 24 heures cochées.
//  L'utilisateur peut ensuite cocher / décocher à la main : ses
//  corrections ne sont jamais réécrites.
//  Case h = créneau h:00 → h+1:00 (même convention que moteur.js).
//  Ce fichier ne contient AUCUN calcul de dimensionnement.
// ================================================================

var COCHAGE_PROFILS = [
  { id: 'reseau', nom: 'Wi-Fi / réseau / surveillance (H24)', type: 'permanent', dureeDefaut: 24,
    mots: ['wifi', 'wi fi', 'wirefile', 'wirefil', 'wifie', 'box', 'routeur', 'router', 'modem', 'internet', 'starlink', 'camera', 'videosurveillance', 'surveillance', 'alarme', 'serveur', 'nvr', 'dvr'],
    preferees: [18, 19, 20, 21, 22, 23, 6, 7, 12, 13, 0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 14, 15, 16, 17],
    regle: 'Fonctionne en permanence : 24 h cochées si la durée est 24 h.' },
  { id: 'froid', nom: 'Froid à cycles (réfrigérateur, congélateur)', type: 'cycle', dureeDefaut: 24,
    mots: ['refrigerateur', 'frigo', 'frigidaire', 'congelateur', 'chambre froide', 'vitrine refrigeree', 'vitrine', 'refrigere', 'glaciere', 'fontaine'],
    regle: 'Compresseur par cycles : la durée saisie est répartie régulièrement sur 24 h (ex. 12 h = 1 h sur 2).' },
  { id: 'exterieur', nom: 'Éclairage extérieur / terrasse / devanture', type: 'profil', dureeDefaut: 12,
    mots: ['terrasse', 'devanture', 'exterieur', 'enseigne', 'facade', 'projecteur', 'lampadaire', 'jardin', 'securite', 'portail', 'cour', 'veranda', 'balcon', 'parking'],
    preferees: [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5],
    regle: 'Allumé la nuit, de 18 h à 6 h.' },
  { id: 'fer', nom: 'Fer à repasser', type: 'profil', dureeDefaut: 1,
    mots: ['fer a repasser', 'fer repasser', 'repasser', 'repassage', 'fer electrique', 'fer'],
    preferees: [5, 6],
    regle: 'Le matin avant le travail, vers 5 h–6 h.' },
  { id: 'tv', nom: 'Télévision / multimédia', type: 'profil', dureeDefaut: 5,
    mots: ['television', 'tele', 'tv', 'ecran plat', 'decodeur', 'canal', 'hifi', 'home cinema', 'radio', 'chaine', 'console', 'playstation'],
    preferees: [18, 19, 20, 21, 17, 6],
    regle: 'Le soir (17 h/18 h–22 h) et un peu le matin vers 6 h.' },
  { id: 'eclairage', nom: 'Éclairage intérieur', type: 'profil', dureeDefaut: 5,
    mots: ['lampe', 'ampoule', 'eclairage', 'lumiere', 'led', 'neon', 'reglette', 'halogene', 'spot', 'plafonnier', 'tube'],
    preferees: [18, 19, 20, 21, 22, 5, 6],
    regle: 'Le soir et tôt le matin.' },
  { id: 'clim', nom: 'Climatisation', type: 'profil', dureeDefaut: 8,
    mots: ['climatiseur', 'clim', 'split', 'climatisation', 'pompe a chaleur', 'air conditionne'],
    preferees: [13, 14, 15, 16, 12, 17, 22, 23, 0, 1, 2, 3],
    regle: 'Heures chaudes, puis début de nuit.' },
  { id: 'ventilation', nom: 'Ventilation', type: 'profil', dureeDefaut: 6,
    mots: ['ventilateur', 'ventilo', 'ventilos', 'brasseur', 'aerateur', 'extracteur'],
    preferees: [12, 13, 14, 15, 16, 22, 23, 0, 1],
    regle: 'Heures chaudes, puis début de nuit.' },
  { id: 'pompe', nom: 'Pompage / irrigation', type: 'profil', dureeDefaut: 4,
    mots: ['pompe', 'forage', 'irrigation', 'surpresseur', 'immergee', 'puits', 'arrosage', 'goutte a goutte'],
    preferees: [9, 10, 11, 12, 13, 14, 8, 15],
    regle: 'En journée, aux heures de soleil.' },
  { id: 'bureau', nom: 'Bureautique', type: 'profil', dureeDefaut: 8,
    mots: ['ordinateur', 'pc', 'laptop', 'portable', 'imprimante', 'photocopieur', 'photocopieuse', 'scanner', 'bureau', 'caisse'],
    preferees: [8, 9, 10, 11, 14, 15, 16, 17],
    regle: 'Heures de travail.' },
  { id: 'cuisine', nom: 'Cuisine', type: 'profil', dureeDefaut: 1,
    mots: ['bouilloire', 'micro onde', 'micro-onde', 'microonde', 'cafetiere', 'friteuse', 'mixeur', 'blender', 'robot', 'plaque', 'cuisiniere', 'four', 'grille pain', 'cuiseur', 'autocuiseur'],
    preferees: [6, 12, 19, 7, 13, 18],
    regle: 'Autour des repas (matin, midi, soir).' },
  { id: 'lessive', nom: 'Lessive', type: 'profil', dureeDefaut: 2,
    mots: ['machine a laver', 'lave linge', 'lave-linge', 'seche linge', 'seche-linge', 'lessive'],
    preferees: [9, 10, 11, 14, 15],
    regle: 'En journée.' },
  { id: 'charge', nom: 'Recharge', type: 'profil', dureeDefaut: 3,
    mots: ['chargeur', 'telephone', 'smartphone', 'tablette', 'recharge', 'powerbank'],
    preferees: [20, 21, 22, 23, 19, 18],
    regle: 'En soirée.' },
  { id: 'chauffe', nom: 'Chauffe-eau', type: 'profil', dureeDefaut: 2,
    mots: ['chauffe eau', 'chauffe-eau', 'cumulus', 'chauffage', 'radiateur'],
    preferees: [5, 6, 18, 19, 20],
    regle: 'Matin et soir.' },
  { id: 'atelier', nom: 'Machines / atelier', type: 'profil', dureeDefaut: 4,
    mots: ['moulin', 'decortiqueuse', 'broyeur', 'scie', 'perceuse', 'meuleuse', 'poste a souder', 'soudure', 'compresseur', 'rabot', 'betonniere', 'machine', 'tour'],
    preferees: [8, 9, 10, 11, 14, 15, 16, 17],
    regle: 'Heures de travail en journée.' }
];

// Appareil non reconnu : heures convenables selon le type de structure
var COCHAGE_GENERIQUE = {
  'Ménage': { preferees: [18, 19, 20, 21, 6, 7, 12, 13], regle: 'Appareil non reconnu : heures de présence à la maison (soir, matin, midi).' },
  'Entreprise & Institution': { preferees: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17], regle: 'Appareil non reconnu : horaires d\'ouverture (8 h–18 h).' },
  'Agricole': { preferees: [8, 9, 10, 11, 12, 13, 14, 15, 16], regle: 'Appareil non reconnu : heures de travail aux champs (8 h–17 h).' }
};

function cochageNormaliser(t) {
  return ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9/]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
}

// Mot court (≤ 4 lettres) : mot entier ; mot long : présence dans le nom
function cochageMotPresent(texte, mot) {
  var m = cochageNormaliser(mot).trim();
  if (m.length <= 4) return texte.indexOf(' ' + m + ' ') !== -1;
  return texte.indexOf(m) !== -1;
}

function nomIndiqueH24(nom) {
  var t = cochageNormaliser(nom);
  return /( h24 | 24h | 24 h | 24h 24 | 24 24 | 24 7 | 24\/24 | 24\/7 | jour et nuit | tout le temps | permanent | en continu )/.test(t.replace(/\/ /g, '/'));
}

function trouverProfilCochage(nom) {
  var t = cochageNormaliser(nom);
  for (var i = 0; i < COCHAGE_PROFILS.length; i++) {
    var p = COCHAGE_PROFILS[i];
    for (var j = 0; j < p.mots.length; j++) if (cochageMotPresent(t, p.mots[j])) return p;
  }
  return null;
}

// Durée proposée quand l'utilisateur n'a rien saisi (null = inconnue)
function dureeSuggereeCochage(nom) {
  if (nomIndiqueH24(nom)) return 24;
  var p = trouverProfilCochage(nom);
  return p ? p.dureeDefaut : null;
}

function distanceCirculaire(a, b) { var d = Math.abs(a - b); return Math.min(d, 24 - d); }

// Ordre complet : heures convenables d'abord, puis les plus proches d'elles
function ordreHeures(preferees) {
  var reste = [];
  for (var h = 0; h < 24; h++) if (preferees.indexOf(h) === -1) reste.push(h);
  reste.sort(function (a, b) {
    var da = Math.min.apply(null, preferees.map(function (p) { return distanceCirculaire(a, p); }));
    var db = Math.min.apply(null, preferees.map(function (p) { return distanceCirculaire(b, p); }));
    return (da - db) || (a - b);
  });
  return preferees.concat(reste);
}

// Répartition régulière de N heures sur 24 h (cycles) : 12 h -> 0,2,4…22
function heuresEnCycles(n) {
  var a = [];
  for (var i = 0; i < n; i++) a.push(Math.floor(i * 24 / n));
  return a;
}

function plagesLisibles(heures) {
  var h = heures.slice().sort(function (a, b) { return a - b; });
  if (!h.length) return '';
  if (h.length === 24) return '24 h/24';
  var blocs = [], deb = h[0], prec = h[0];
  for (var i = 1; i <= h.length; i++) {
    if (i < h.length && h[i] === prec + 1) { prec = h[i]; continue; }
    blocs.push([deb, prec + 1]);
    if (i < h.length) { deb = h[i]; prec = h[i]; }
  }
  // Fusion d'un bloc finissant à 24 h avec un bloc commençant à 0 h (passage de minuit)
  if (blocs.length > 1 && blocs[0][0] === 0 && blocs[blocs.length - 1][1] === 24) {
    var dernier = blocs.pop(); blocs[0] = [dernier[0], blocs[0][1]];
  }
  return blocs.map(function (b) { return b[0] + 'h–' + (b[1] % 24) + 'h'; }).join(', ');
}

// Proposition pour un appareil. Retour : null si durée invalide, sinon
// { heuresActives[24], heures[], profil, type, regle, resume }
function proposerCochage(nom, duree, typeModule) {
  var n = parseInt(duree, 10);
  if (!(n >= 1 && n <= 24)) return null;
  var profil = trouverProfilCochage(nom);
  var h24 = nomIndiqueH24(nom);
  var choix, regle, nomProfil, type;

  if (profil && profil.type === 'cycle' && n < 24 && !h24) {
    choix = heuresEnCycles(n);
    nomProfil = profil.nom; type = 'cycle'; regle = profil.regle;
  } else {
    var preferees, base;
    if (profil) { base = profil; preferees = profil.preferees || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]; }
    else { base = COCHAGE_GENERIQUE[typeModule] || COCHAGE_GENERIQUE['Ménage']; preferees = base.preferees; }
    choix = ordreHeures(preferees).slice(0, n);
    nomProfil = profil ? profil.nom : 'Appareil non reconnu'; type = profil ? profil.type : 'generique';
    regle = base.regle + (n > preferees.length ? ' Complété avec les heures les plus proches pour atteindre ' + n + ' h.' : '');
  }

  var a = new Array(24).fill(false);
  choix.forEach(function (h) { a[h] = true; });
  var heures = choix.slice().sort(function (x, y) { return x - y; });
  var resume = plagesLisibles(heures);
  if (type === 'cycle') resume = n + ' h en cycles réguliers' + (24 % n === 0 ? ' (1 h toutes les ' + (24 / n) + ' h)' : '') + ' sur 24 h';
  return { heuresActives: a, heures: heures, profil: nomProfil, type: type, regle: regle, resume: resume };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { proposerCochage: proposerCochage, dureeSuggereeCochage: dureeSuggereeCochage, trouverProfilCochage: trouverProfilCochage, plagesLisibles: plagesLisibles, nomIndiqueH24: nomIndiqueH24 };
}
