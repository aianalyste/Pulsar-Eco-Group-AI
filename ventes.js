// ================================================================
//  PULSAR ECO GROUP — MES PAIEMENTS (reçus) ET SUIVI DES VENTES
//  - Mes paiements : chaque client voit et télécharge ses propres reçus.
//  - Suivi des ventes : réservé aux comptes administrateurs. Cacher
//    l'entrée du menu ne protège rien : c'est la base (fonction
//    pulsar_suivi_ventes, migration 6) qui refuse les autres comptes.
//  Ce fichier ne fait que lire : aucun paiement n'est modifié ici.
// ================================================================

var _paiementsAffiches = [];   // liste utilisée par les boutons « Reçu »
var _suiviVentes = null;

function fcfa(n) { return Number(n || 0).toLocaleString('fr-FR') + ' FCFA'; }
function nomFormule(p) {
  var f = p.pulsar_plans || {};
  return f.libelle ? (f.pack === 'etudiant' ? 'Pack Étudiant' : 'Pack Professionnel') + ' — ' + f.libelle : p.plan_id;
}
function badgeTest(p) { return p.mode === 'reel' ? '' : ' <span class="badge-test">Test</span>'; }

// ---------------------------------------------------------------- Mes paiements
function listerMesPaiements() {
  if (estModeLocal()) return Promise.resolve([]);
  return avecDelai(_sb.from('paiements').select('montant,mode,fedapay_id,date_validation,plan_id,pulsar_plans(libelle,pack)')
    .eq('uid', utilisateurActuel().id).not('date_validation', 'is', null).order('date_validation', { ascending: false }))
    .then(function (r) {
      if (r.error) throw r.error;
      var email = utilisateurActuel().email;
      return r.data.map(function (p) { p.email = email; return p; });
    });
}

function afficherMesPaiements() {
  var z = document.getElementById('paiements-contenu');
  z.innerHTML = '<p class="w-hint">⏳ Chargement…</p>';
  listerMesPaiements().then(function (l) {
    _paiementsAffiches = l;
    if (!l.length) { z.innerHTML = '<p class="w-hint">Aucun paiement pour l\'instant.</p>'; return; }
    z.innerHTML = '<div class="recu-nom"><label for="recu-client">Nom ou entreprise à écrire sur le reçu (facultatif)</label>' +
        '<input type="text" id="recu-client" maxlength="80" placeholder="Ex: Solaire Plus Togo"></div>' +
      '<div class="table-defile"><table class="w-table tdb-historique"><tr><th>Date</th><th>Formule</th><th>Montant</th><th></th></tr>' +
      l.map(function (p, i) {
        return '<tr><td>' + dateFr(p.date_validation) + '</td><td>' + esc(nomFormule(p)) + badgeTest(p) + '</td><td>' + fcfa(p.montant) + '</td>' +
          '<td class="tdb-actions-hist"><button type="button" onclick="telechargerRecu(' + i + ', this)">Télécharger le reçu</button></td></tr>';
      }).join('') + '</table></div>';
  }).catch(function (e) { z.innerHTML = '<p class="w-alerte">Impossible de charger vos paiements : ' + esc(e.message) + '</p>'; });
}

function telechargerRecu(i, bouton) {
  var champ = document.getElementById('recu-client'), p = _paiementsAffiches[i];
  bouton.disabled = true;
  genererRecuPDF(p, champ && champ.offsetParent ? champ.value.trim() : '')
    .catch(function (e) { console.error(e); alert('Le PDF n\'a pas pu être créé. Vérifiez votre connexion internet puis réessayez.'); })
    .then(function () { bouton.disabled = false; });
}

// Après un paiement confirmé : le reçu est proposé tout de suite
function proposerRecu() {
  var tdb = document.getElementById('ecran-dashboard'), ancien = document.getElementById('recu-propose');
  if (ancien) ancien.remove();
  var d = document.createElement('div');
  d.id = 'recu-propose'; d.setAttribute('role', 'status');
  d.innerHTML = '<span>✅ Paiement confirmé. Merci !</span><button type="button">Voir mon reçu</button>';
  d.querySelector('button').onclick = function () { d.remove(); allerSection('paiements'); };
  tdb.insertBefore(d, tdb.children[1] || null);
}

// ---------------------------------------------------------------- Suivi des ventes (administrateur)
function montrerMenuAdmin(admin) {
  var b = document.getElementById('menu-ventes');
  if (b) b.hidden = !admin;
}

function afficherSuiviVentes() {
  var z = document.getElementById('ventes-contenu');
  z.innerHTML = '<p class="w-hint">⏳ Chargement…</p>';
  if (estModeLocal()) { z.innerHTML = '<p class="w-hint">Aucune vente : mode démonstration local.</p>'; return; }
  avecDelai(_sb.rpc('pulsar_suivi_ventes')).then(function (r) {
    if (r.error) throw r.error;
    _suiviVentes = r.data; _paiementsAffiches = r.data.ventes;
    var t = r.data.totaux, max = Math.max.apply(null, r.data.mois.map(function (m) { return m.recettes; }).concat([1]));
    var chiffre = function (v, lib) { return '<div class="chiffre"><span>' + v + '</span>' + lib + '</div>'; };
    z.innerHTML = '<div class="tdb-chiffres">' +
        chiffre(fcfa(t.recettes_mois), 'recettes du mois') + chiffre(fcfa(t.recettes), 'recettes totales') +
        chiffre(t.nb_ventes, 'ventes') + chiffre(t.clients, 'clients inscrits') + chiffre(t.actifs, 'accès actifs') + '</div>' +
      '<h3>Recettes par mois</h3>' + r.data.mois.map(function (m) {
        return '<div class="barre-ligne"><span class="barre-lib">' + esc(m.mois) + '</span><span class="barre"><span style="width:' + Math.round(m.recettes / max * 100) + '%"></span></span><span class="barre-val">' + fcfa(m.recettes) + '</span></div>';
      }).join('') +
      '<p class="w-hint">Les paiements de test ne sont pas comptés dans les recettes.</p>' +
      '<div class="ventes-titre"><h3>Clients</h3><input type="search" id="recherche-clients" placeholder="Rechercher un email" aria-label="Rechercher un email" oninput="afficherClients()">' +
        '<button type="button" class="w-btn-back" onclick="exporterVentes(\'clients\')">Exporter en Excel</button></div><div id="liste-clients"></div>' +
      '<div class="ventes-titre"><h3>Ventes</h3><button type="button" class="w-btn-back" onclick="exporterVentes(\'ventes\')">Exporter en Excel</button></div><div id="liste-ventes"></div>';
    afficherClients();
    document.getElementById('liste-ventes').innerHTML = !r.data.ventes.length ? '<p class="w-hint">Aucune vente pour l\'instant.</p>' :
      '<div class="table-defile"><table class="w-table tdb-historique"><tr><th>Date</th><th>Client</th><th>Formule</th><th>Montant</th><th></th></tr>' + r.data.ventes.map(function (p, i) {
        return '<tr><td>' + dateFr(p.date_validation) + '</td><td data-sans-traduction>' + esc(p.email) + '</td><td>' + esc(nomFormule(p)) + badgeTest(p) + '</td><td>' + fcfa(p.montant) + '</td>' +
          '<td class="tdb-actions-hist"><button type="button" onclick="telechargerRecu(' + i + ', this)">Reçu</button></td></tr>';
      }).join('') + '</table></div>';
  }).catch(function (e) { z.innerHTML = '<p class="w-alerte">Impossible de charger le suivi des ventes : ' + esc(e.message) + '</p>'; });
}

function etatClient(c) { return c.gratuit ? 'Accès illimité' : c.actif ? 'Actif jusqu\'au ' + dateFr(c.expire_le) : c.expire_le ? 'Terminé le ' + dateFr(c.expire_le) : 'Jamais abonné'; }

function afficherClients() {
  var q = document.getElementById('recherche-clients').value.toLowerCase().trim();
  var l = _suiviVentes.clients.filter(function (c) { return !q || String(c.email || '').toLowerCase().indexOf(q) > -1; });
  document.getElementById('liste-clients').innerHTML = !l.length ? '<p class="w-hint">Aucun client ne correspond à la recherche.</p>' :
    '<div class="table-defile"><table class="w-table tdb-historique"><tr><th>Client</th><th>Inscrit le</th><th>Accès</th><th>Projets</th><th>Total payé</th></tr>' + l.map(function (c) {
      return '<tr><td data-sans-traduction>' + esc(c.email) + '</td><td>' + dateFr(c.inscrit_le) + '</td><td class="' + (c.actif ? 'acces-actif' : 'acces-termine') + '">' + esc(etatClient(c)) + '</td><td>' + esc(c.projets) + '</td><td>' + fcfa(c.total) + '</td></tr>';
    }).join('') + '</table></div>';
}

function exporterVentes(quoi) {
  var lignes = quoi === 'clients'
    ? [['Client', 'Inscrit le', 'Accès', 'Projets', 'Total payé (FCFA)']].concat(_suiviVentes.clients.map(function (c) { return [c.email, dateFr(c.inscrit_le), etatClient(c), c.projets, c.total]; }))
    : [['Date', 'Client', 'Formule', 'Montant (FCFA)', 'Mode', 'Transaction FedaPay']].concat(_suiviVentes.ventes.map(function (p) { return [dateFr(p.date_validation), p.email, nomFormule(p), p.montant, p.mode === 'reel' ? 'Réel' : 'Test', p.fedapay_id]; }));
  var client = quoi === 'clients' ? 0 : 1;
  lignes = lignes.map(function (l, i) { return l.map(function (v, j) { return i && j === client ? v : T(v); }); });
  var ws = XLSX.utils.aoa_to_sheet(lignes);
  ws['!cols'] = lignes[0].map(function () { return { wch: 26 }; });
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, T(quoi === 'clients' ? 'Clients' : 'Ventes'));
  XLSX.writeFile(wb, 'Pulsar_' + quoi + '_' + new Date().toISOString().slice(0, 10) + '.xlsx');
}
