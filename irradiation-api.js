// ================================================================
//  PULSAR ECO GROUP — IRRADIATION « MÉTÉO MONDIALE » (Option 2)
//  Plusieurs sources RÉELLES, au choix de l'utilisateur :
//   • PVGIS (Commission européenne, satellite) — panneaux inclinés à
//     l'angle optimal : c'est la valeur la plus proche de ce que
//     reçoivent réellement les panneaux (gratuit, sans clé) ;
//   • NASA POWER — moyenne réelle (tous temps) et « ciel clair »
//     (journées sans nuages = irradiation haute réelle), gratuit ;
//   • Solcast — PAYANT, seulement si la clé SOLCAST_API_KEY est
//     enregistrée dans les secrets Supabase (jamais dans ce fichier).
//  PVGIS et Solcast sont interrogés par la fonction serveur
//  « irradiation » (PVGIS refuse les appels directs depuis un
//  navigateur). Sans serveur : NASA POWER directement.
//  Valeur utilisée par le calcul = maximum mensuel de la source
//  choisie (même principe que l'Option 1 « PDF Afrique »).
//  Ce fichier ne change AUCUNE formule du moteur.
// ================================================================

var IRRADIATION_API = {
  url: 'https://power.larc.nasa.gov/api/temporal/climatology/point',
  parametre: 'ALLSKY_SFC_SW_DWN',
  mois: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
  moisFr: ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'],
  cache: {}
};

// Analyse la réponse NASA POWER -> { mensuel[12], max, moisMax, moyenne, min, moisMin, unite }
function analyserReponsePower(json, parametre) {
  parametre = parametre || IRRADIATION_API.parametre;
  var p = json && json.properties && json.properties.parameter && json.properties.parameter[parametre];
  if (!p) throw new Error('Réponse NASA POWER inattendue');
  var remplissage = (json.header && json.header.fill_value !== undefined) ? json.header.fill_value : -999;
  var mensuel = IRRADIATION_API.mois.map(function (m) {
    var v = Number(p[m]);
    return (isFinite(v) && v !== remplissage && v >= 0) ? v : null;
  });
  if (mensuel.some(function (v) { return v === null; })) throw new Error('Données mensuelles incomplètes pour ce lieu');
  var r = completerSerie({ mensuel: mensuel });
  r.unite = (json.parameters && json.parameters[parametre] && json.parameters[parametre].units) || 'kWh/m²/jour';
  return r;
}

// Ajoute max / min / moyenne à une série de 12 valeurs (kWh/m²/jour)
function completerSerie(s) {
  var m = s.mensuel.map(function (v) { return Math.round(v * 100) / 100; });
  var max = Math.max.apply(null, m), min = Math.min.apply(null, m);
  return {
    mensuel: m, max: max, moisMax: IRRADIATION_API.moisFr[m.indexOf(max)],
    min: min, moisMin: IRRADIATION_API.moisFr[m.indexOf(min)],
    moyenne: Math.round(m.reduce(function (a, b) { return a + b; }, 0) / 12 * 100) / 100
  };
}

// Sans serveur : NASA POWER directement depuis le navigateur (moyenne réelle + ciel clair)
function recupererIrradiationNavigateur(lat, lon) {
  var url = IRRADIATION_API.url + '?parameters=ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN&community=RE&longitude=' + lon.toFixed(4) +
    '&latitude=' + lat.toFixed(4) + '&format=JSON';
  return fetch(url)
    .then(function (r) { if (!r.ok) throw new Error('NASA POWER indisponible (HTTP ' + r.status + ')'); return r.json(); })
    .then(function (j) {
      var tous = analyserReponsePower(j, 'ALLSKY_SFC_SW_DWN');
      var valeurs = [{ id: 'nasa_tous', libelle: 'NASA POWER — moyenne réelle du meilleur mois, plan horizontal', source: 'NASA POWER (ALLSKY_SFC_SW_DWN)', payant: false, type: 'moyenne', serie: tous, detail: 'Moyenne climatologique, tous temps confondus.' }];
      try {
        valeurs.unshift({ id: 'nasa_clair', libelle: 'NASA POWER — jours de ciel clair (irradiation haute réelle)', source: 'NASA POWER (CLRSKY_SFC_SW_DWN)', payant: false, type: 'ciel_clair', serie: analyserReponsePower(j, 'CLRSKY_SFC_SW_DWN'), detail: 'Moyenne des journées sans nuages, plan horizontal.' });
      } catch (e) { /* ciel clair indisponible pour ce point */ }
      return { valeurs: valeurs, parDefaut: 'nasa_tous', avertissement: 'Serveur Pulsar non joignable : seules les données NASA POWER sont proposées (PVGIS et Solcast passent par le serveur).' };
    });
}

// Toutes les sources : serveur Pulsar (PVGIS + NASA + Solcast si payé), sinon NASA en direct
function recupererIrradiationMondiale(lat, lon) {
  var cle = lat.toFixed(3) + ',' + lon.toFixed(3);
  if (IRRADIATION_API.cache[cle]) return Promise.resolve(IRRADIATION_API.cache[cle]);
  var serveur = (typeof backendEstConfigure === 'function' && backendEstConfigure() && typeof appelFonction === 'function')
    ? appelFonction('irradiation', { lat: lat, lon: lon })
    : Promise.reject(new Error('mode local'));
  return serveur.then(function (r) {
    r.valeurs.forEach(function (v) { v.serie = completerSerie(v.serie); });
    if (r.erreurs && Object.keys(r.erreurs).length) r.avertissement = 'Source(s) momentanément indisponible(s) : ' + Object.keys(r.erreurs).join(', ') + '.';
    return r;
  }, function () { return recupererIrradiationNavigateur(lat, lon); })
    .then(function (r) {
      r.dateRecuperation = new Date().toISOString().slice(0, 10);
      IRRADIATION_API.cache[cle] = r;
      return r;
    });
}

function escIrr(t) {
  return String(t === undefined || t === null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

// Cartes de choix : une par source (valeur du meilleur mois + détail mensuel)
function htmlChoixIrradiation(valeurs, idChoisi) {
  return '<div class="irr-choix" role="radiogroup" aria-label="Valeur d\'irradiation utilisée pour le calcul">' + valeurs.map(function (v) {
    var badge = v.payant ? '<span class="irr-badge irr-payant">Payant</span>' : '<span class="irr-badge">Gratuit</span>';
    if (v.type === 'ciel_clair') badge += '<span class="irr-badge irr-haute">Valeur haute</span>';
    return '<label class="irr-carte' + (v.id === idChoisi ? ' choisie' : '') + '">' +
      '<input type="radio" name="irr-valeur" value="' + escIrr(v.id) + '"' + (v.id === idChoisi ? ' checked' : '') + ' onchange="choisirValeurIrradiation(\'' + escIrr(v.id) + '\')">' +
      '<span class="irr-carte-valeur">' + v.serie.max.toFixed(2) + '<small>kWh/m²/j</small></span>' +
      '<span class="irr-carte-texte"><strong>' + escIrr(v.libelle) + '</strong> ' + badge +
      '<span>Meilleur mois : ' + escIrr(v.serie.moisMax) + ' · moyenne annuelle ' + v.serie.moyenne.toFixed(2) + ' · ' + escIrr(v.detail) + '</span></span>' +
      '</label>';
  }).join('') + '</div>';
}

// Tableau lisible des 12 mois (mois maximal en gras)
function htmlIrradiationMensuelle(res) {
  var cellules = res.mensuel.map(function (v, i) {
    var gras = IRRADIATION_API.moisFr[i] === res.moisMax;
    return '<td' + (gras ? ' class="irr-max"' : '') + '>' + (v === null ? '—' : v.toFixed(2)) + '</td>';
  }).join('');
  return '<div class="table-defilante"><table class="irr-mensuel"><tr>' + IRRADIATION_API.moisFr.map(function (m) { return '<th>' + m + '</th>'; }).join('') + '</tr><tr>' + cellules + '</tr></table></div>' +
    '<p class="w-hint">Maximum : <strong>' + res.max + '</strong> (' + res.moisMax + ') · Moyenne : ' + res.moyenne + ' · Mois le plus faible : ' + res.min + ' (' + res.moisMin + ') · Unité : kWh/m²/jour · Source : ' + escIrr(res.source) + (res.dateRecuperation ? ', récupéré le ' + res.dateRecuperation : '') + '.</p>';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { analyserReponsePower: analyserReponsePower, completerSerie: completerSerie, htmlChoixIrradiation: htmlChoixIrradiation };
