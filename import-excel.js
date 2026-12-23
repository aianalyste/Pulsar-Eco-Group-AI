// ================================================================
//  PULSAR ECO GROUP — IMPORT EXCEL DES APPAREILS (étape 1)
//  Colonnes minimales : nom de l'appareil, puissance unitaire (W),
//  nombre d'appareils, temps d'utilisation (h/jour).
//  Détection automatique des colonnes, validation ligne par ligne,
//  aperçu, puis ajout au projet sans ressaisie.
//  Deux lignes de même nom restent deux appareils distincts.
//  Bibliothèque : SheetJS (xlsx.full.min.js, chargée par la page).
// ================================================================

var IMPORT_COLONNES = {
  nom: ['nom', 'appareil', 'designation', 'equipement', 'nom de l appareil', 'recepteur', 'materiel', 'article', 'appliance', 'appliance name', 'name', 'equipment', 'device', 'item'],
  pu: ['puissance', 'puissance unitaire', 'p unitaire', 'watt', 'watts', 'w', 'pu', 'puissance w', 'power', 'unit power', 'wattage'],
  nombre: ['nombre', 'quantite', 'qte', 'qty', 'nb', 'nombre d appareils', 'unites', 'number', 'quantity', 'units'],
  temps: ['temps', 'duree', 'heures', 'temps d utilisation', 'h jour', 'utilisation', 'heures par jour', 'h', 'time', 'usage time', 'usage', 'hours', 'duration']
};
var _importLignes = [];

function importNormaliser(t) {
  return String(t === undefined || t === null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

function importNombre(v) {
  if (typeof v === 'number') return v;
  var t = String(v === undefined || v === null ? '' : v).replace(/\s/g, '').replace(',', '.').replace(/[a-zA-Z/]+$/, '');
  return t === '' ? NaN : Number(t);
}

// Repère la ligne d'en-tête et la colonne de chaque champ
function importDetecterColonnes(lignes) {
  for (var i = 0; i < Math.min(lignes.length, 10); i++) {
    var trouve = {};
    (lignes[i] || []).forEach(function (cellule, j) {
      var c = importNormaliser(cellule);
      if (!c) return;
      Object.keys(IMPORT_COLONNES).forEach(function (champ) {
        if (trouve[champ] !== undefined) return;
        var ok = IMPORT_COLONNES[champ].some(function (syn) { return c === syn || (syn.length > 3 && c.indexOf(syn) === 0); });
        if (ok) trouve[champ] = j;
      });
    });
    if (Object.keys(trouve).length >= 3 && trouve.nom !== undefined) return { ligneEntete: i, colonnes: trouve };
  }
  return null;
}

// lignes = tableau de tableaux (première feuille). Retour : { lignes[], erreur }
function analyserFeuilleAppareils(lignes) {
  var det = importDetecterColonnes(lignes);
  if (!det) return { lignes: [], erreur: 'En-têtes introuvables. Colonnes attendues : Nom de l\'appareil, Puissance unitaire (W), Nombre, Temps d\'utilisation (h/jour). Téléchargez le modèle.' };
  var manquantes = Object.keys(IMPORT_COLONNES).filter(function (k) { return det.colonnes[k] === undefined; });
  var res = [];
  for (var i = det.ligneEntete + 1; i < lignes.length; i++) {
    var l = lignes[i] || [];
    var brut = function (k) { return det.colonnes[k] === undefined ? '' : l[det.colonnes[k]]; };
    if ([brut('nom'), brut('pu'), brut('nombre'), brut('temps')].every(function (v) { return v === undefined || v === null || String(v).trim() === ''; })) continue;
    var nom = String(brut('nom') === undefined ? '' : brut('nom')).trim();
    var pu = importNombre(brut('pu')), nombre = importNombre(brut('nombre')), temps = importNombre(brut('temps'));
    var erreurs = [];
    if (!nom) erreurs.push('nom manquant');
    if (!(pu > 0)) erreurs.push('puissance invalide');
    if (!(nombre > 0) || Math.floor(nombre) !== nombre) erreurs.push('nombre invalide (entier > 0)');
    if (!(temps > 0) || temps > 24) erreurs.push('temps invalide (1 à 24 h)');
    else if (Math.floor(temps) !== temps) erreurs.push('temps en heures entières (le calcul fonctionne heure par heure)');
    res.push({ ligneExcel: i + 1, nom: nom, pu: pu, nombre: nombre, temps: temps, valide: erreurs.length === 0, erreurs: erreurs });
  }
  return { lignes: res, erreur: manquantes.length ? 'Colonne(s) non trouvée(s) : ' + manquantes.join(', ') + '.' : null };
}

function telechargerModeleExcel() {
  if (typeof XLSX === 'undefined') { alert('Module Excel non chargé : vérifiez votre connexion internet.'); return; }
  var donnees = [
    ['Nom de l\'appareil', 'Puissance unitaire (W)', 'Nombre', 'Temps d\'utilisation (h/jour)'],
    ['Réfrigérateur', 150, 1, 12],
    ['Télévision salon', 100, 1, 5],
    ['Lampe terrasse', 15, 4, 12],
    ['Ventilateur', 75, 2, 6],
    ['Wi-Fi', 12, 1, 24]
  ];
  if (typeof T === 'function') donnees = donnees.map(function (l) { return l.map(T); });   // modèle dans la langue affichée
  var ws = XLSX.utils.aoa_to_sheet(donnees);
  ws['!cols'] = [{ wch: 28 }, { wch: 24 }, { wch: 10 }, { wch: 28 }];
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Appareils');
  XLSX.writeFile(wb, 'Modele_appareils_Pulsar.xlsx');
}

function importerFichierExcel(input) {
  var f = input.files && input.files[0];
  if (!f) return;
  if (typeof XLSX === 'undefined') { alert('Module Excel non chargé : vérifiez votre connexion internet.'); return; }
  if (f.size > 5 * 1024 * 1024) { alert('Fichier trop lourd (5 Mo maximum).'); input.value = ''; return; }
  var r = new FileReader();
  r.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      var feuille = wb.Sheets[wb.SheetNames[0]];
      var lignes = XLSX.utils.sheet_to_json(feuille, { header: 1, raw: true, defval: '' });
      afficherApercuImport(analyserFeuilleAppareils(lignes), f.name);
    } catch (err) {
      alert('Lecture du fichier impossible : ' + err.message);
    }
    input.value = '';
  };
  r.readAsArrayBuffer(f);
}

function afficherApercuImport(analyse, nomFichier) {
  _importLignes = analyse.lignes;
  var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var valides = analyse.lignes.filter(function (l) { return l.valide; }).length;
  var html = '<h3>Aperçu de l\'import — ' + esc(nomFichier) + '</h3>';
  if (analyse.erreur) html += '<p class="w-alerte">⚠️ ' + esc(analyse.erreur) + '</p>';
  if (analyse.lignes.length) {
    html += '<p class="w-hint">' + valides + ' ligne(s) valide(s) sur ' + analyse.lignes.length + '. Les lignes en erreur ne sont pas importées : corrigez-les dans Excel ou ajoutez-les à la main.</p>' +
      '<div class="import-table-wrap"><table class="w-table"><tr><th></th><th>Ligne</th><th>Appareil</th><th>Puissance (W)</th><th>Nombre</th><th>Temps (h)</th><th>Contrôle</th></tr>' +
      analyse.lignes.map(function (l, i) {
        return '<tr class="' + (l.valide ? '' : 'import-erreur') + '"><td><input type="checkbox" data-import="' + i + '" ' + (l.valide ? 'checked' : 'disabled') + '></td>' +
          '<td>' + l.ligneExcel + '</td><td>' + esc(l.nom) + '</td><td>' + (isFinite(l.pu) ? l.pu : '—') + '</td><td>' + (isFinite(l.nombre) ? l.nombre : '—') + '</td>' +
          '<td>' + (isFinite(l.temps) ? l.temps : '—') + '</td><td>' + (l.valide ? '✅' : '❌ ' + esc(l.erreurs.join(', '))) + '</td></tr>';
      }).join('') + '</table></div>' +
      '<label class="import-remplacer"><input type="checkbox" id="import-remplacer"> Remplacer la liste d\'appareils actuelle (sinon : ajout à la suite)</label>';
  }
  html += '<div class="w-nav"><button class="w-btn-back" type="button" onclick="fermerModal(\'modal-import-excel\')">Annuler</button>' +
    (valides ? '<button class="w-btn-next" type="button" onclick="validerImportExcel()">Ajouter les appareils cochés</button>' : '<span></span>') + '</div>';
  document.getElementById('import-apercu').innerHTML = html;
  document.getElementById('modal-import-excel').style.display = 'flex';
}

function validerImportExcel() {
  var choisies = [];
  document.querySelectorAll('#import-apercu input[data-import]').forEach(function (cb) {
    if (cb.checked) choisies.push(_importLignes[parseInt(cb.getAttribute('data-import'), 10)]);
  });
  if (!choisies.length) { alert('Aucune ligne cochée.'); return; }
  var remplacer = document.getElementById('import-remplacer') && document.getElementById('import-remplacer').checked;
  ajouterAppareilsImportes(choisies.map(function (l) { return { nom: l.nom, pu: l.pu, nombre: l.nombre, temps: l.temps }; }), remplacer);
  fermerModal('modal-import-excel');
}

if (typeof module !== 'undefined' && module.exports) module.exports = { analyserFeuilleAppareils: analyserFeuilleAppareils };
