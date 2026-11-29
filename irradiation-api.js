// ================================================================
//  PULSAR ECO GROUP — IRRADIATION « MÉTÉO MONDIALE » EN DIRECT (Option 2)
//  Source : NASA POWER (gratuit, sans clé), moyennes mensuelles
//  d'irradiation globale horizontale ALLSKY_SFC_SW_DWN en kWh/m²/jour.
//  Valeur retenue pour le calcul = irradiation MAXIMALE mensuelle,
//  même principe que les données du PDF Afrique (Option 1, par défaut).
//  Ce fichier ne change AUCUNE formule : il fournit seulement la
//  valeur d'irradiation (IR) que le moteur utilise déjà.
// ================================================================

var IRRADIATION_API = {
  url: 'https://power.larc.nasa.gov/api/temporal/climatology/point',
  parametre: 'ALLSKY_SFC_SW_DWN',
  mois: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
  moisFr: ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'],
  cache: {}
};

// Analyse la réponse NASA POWER -> { mensuel[12], max, moisMax, moyenne, min, moisMin, unite }
function analyserReponsePower(json) {
  var p = json && json.properties && json.properties.parameter && json.properties.parameter[IRRADIATION_API.parametre];
  if (!p) throw new Error('Réponse NASA POWER inattendue');
  var remplissage = (json.header && json.header.fill_value !== undefined) ? json.header.fill_value : -999;
  var mensuel = IRRADIATION_API.mois.map(function (m) {
    var v = Number(p[m]);
    return (isFinite(v) && v !== remplissage && v >= 0) ? v : null;
  });
  var valides = mensuel.filter(function (v) { return v !== null; });
  if (valides.length < 12) throw new Error('Données mensuelles incomplètes pour ce lieu');
  var max = Math.max.apply(null, valides), min = Math.min.apply(null, valides);
  var unite = (json.parameters && json.parameters[IRRADIATION_API.parametre] && json.parameters[IRRADIATION_API.parametre].units) || 'kWh/m²/jour';
  return {
    mensuel: mensuel,
    max: +max.toFixed(2), moisMax: IRRADIATION_API.moisFr[mensuel.indexOf(max)],
    min: +min.toFixed(2), moisMin: IRRADIATION_API.moisFr[mensuel.indexOf(min)],
    moyenne: +(valides.reduce(function (a, b) { return a + b; }, 0) / 12).toFixed(2),
    unite: unite
  };
}

function recupererIrradiationMondiale(lat, lon) {
  var cle = lat.toFixed(2) + ',' + lon.toFixed(2);
  if (IRRADIATION_API.cache[cle]) return Promise.resolve(IRRADIATION_API.cache[cle]);
  var url = IRRADIATION_API.url + '?parameters=' + IRRADIATION_API.parametre + '&community=RE&longitude=' + lon.toFixed(4) +
    '&latitude=' + lat.toFixed(4) + '&format=JSON';
  return fetch(url)
    .then(function (r) { if (!r.ok) throw new Error('NASA POWER indisponible (HTTP ' + r.status + ')'); return r.json(); })
    .then(function (j) {
      var res = analyserReponsePower(j);
      res.source = 'NASA POWER — climatologie, ' + IRRADIATION_API.parametre;
      res.dateRecuperation = new Date().toISOString().slice(0, 10);
      IRRADIATION_API.cache[cle] = res;
      return res;
    });
}

// Tableau lisible des 12 mois (mois maximal en gras)
function htmlIrradiationMensuelle(res) {
  var cellules = res.mensuel.map(function (v, i) {
    var gras = IRRADIATION_API.moisFr[i] === res.moisMax;
    return '<td' + (gras ? ' class="irr-max"' : '') + '>' + (v === null ? '—' : v.toFixed(2)) + '</td>';
  }).join('');
  return '<table class="irr-mensuel"><tr>' + IRRADIATION_API.moisFr.map(function (m) { return '<th>' + m + '</th>'; }).join('') + '</tr><tr>' + cellules + '</tr></table>' +
    '<p class="w-hint">Maximum : <strong>' + res.max + '</strong> (' + res.moisMax + ') · Moyenne : ' + res.moyenne + ' · Mois le plus faible : ' + res.min + ' (' + res.moisMin + ') · Unité : kWh/m²/jour · Source : ' + res.source + ', récupéré le ' + res.dateRecuperation + '.</p>';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { analyserReponsePower: analyserReponsePower };
