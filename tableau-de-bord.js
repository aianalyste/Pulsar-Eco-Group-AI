// ================================================================
//  PULSAR ECO GROUP — TABLEAU DE BORD (après connexion)
//  Créer un nouveau projet · Mes projets · Historique · Statistiques
//  Les données viennent du serveur (comptes.js) : chaque utilisateur
//  ne voit que ses propres projets.
// ================================================================

var _projetsCache = [];
var SECTIONS_TDB = ['accueil', 'nouveau', 'projets', 'historique', 'statistiques', 'videos', 'paiements', 'ventes'];
// Blocs affichés pour chaque entrée du menu latéral
var BLOCS_TDB = {
  accueil: ['tdb-accueil', 'tdb-nouveau', 'tdb-recents-section'],
  nouveau: ['tdb-nouveau', 'tdb-recents-section'],
  projets: ['tdb-projets'],
  historique: ['tdb-historique'],
  statistiques: ['tdb-statistiques'],
  videos: ['tdb-videos'],
  paiements: ['tdb-paiements'],
  ventes: ['tdb-ventes']
};
var TITRES_TDB = {
  accueil: ['Tableau de bord', 'Vue d\'ensemble de vos projets solaires'],
  nouveau: ['Nouveau projet', 'Donnez un nom au projet, choisissez le type, puis suivez les 6 étapes'],
  projets: ['Mes projets', 'Ouvrir, dupliquer, renommer ou supprimer vos projets'],
  historique: ['Historique', 'Toutes les versions enregistrées de vos projets'],
  statistiques: ['Statistiques', 'Chiffres clés de votre compte'],
  videos: ['Vidéos', ''],   // sous-titre selon le pack : sousTitreVideos()
  paiements: ['Mes paiements', 'Vos abonnements payés et vos reçus'],
  ventes: ['Suivi des ventes', 'Vos clients, leurs abonnements et vos recettes']
};

// Espace connecté : menu latéral fixe + fond uni (sans la photo de panneaux)
function afficherEspaceConnecte(dansProjet) {
  document.body.classList.add('app-connecte');
  document.getElementById('ecran-auth').style.display = 'none';
  document.getElementById('menu-lateral').style.display = '';
  document.getElementById('menu-projet').style.display = dansProjet ? '' : 'none';
  var u = utilisateurActuel();
  document.getElementById('tdb-email').textContent = u ? u.email : '';
  if (!dansProjet) document.querySelectorAll('.menu-carte.w-step').forEach(function (e) { e.classList.remove('active'); });
}

function afficherTableauDeBord(section, depuisHistorique) {
  if (!accesOuvert(function () { afficherTableauDeBord(section, depuisHistorique); })) return;   // abonnement vérifié par le serveur
  section = SECTIONS_TDB.indexOf(section) > -1 ? section : 'accueil';
  afficherEspaceConnecte(false);
  document.getElementById('ecran-wizard').style.display = 'none';
  document.getElementById('ecran-dashboard').style.display = 'block';
  document.getElementById('bandeau-mode-local-tdb').style.display = estModeLocal() ? 'block' : 'none';
  document.getElementById('tdb-titre').textContent = TITRES_TDB[section][0];
  document.getElementById('tdb-sous-titre').textContent = section === 'videos' ? sousTitreVideos() : TITRES_TDB[section][1];
  var visibles = BLOCS_TDB[section];
  document.querySelectorAll('#ecran-dashboard .tdb-section').forEach(function (el) { el.style.display = visibles.indexOf(el.id) > -1 ? 'block' : 'none'; });
  document.querySelectorAll('.tdb-onglet[data-section]').forEach(function (o) {
    var actif = o.getAttribute('data-section') === section;
    o.classList.toggle('actif', actif);
    if (actif) o.setAttribute('aria-current', 'page'); else o.removeAttribute('aria-current');
  });
  if (!depuisHistorique) history.pushState({ ecran: 'dashboard', section: section }, '');
  if (section === 'accueil' || section === 'nouveau' || section === 'projets' || section === 'statistiques') chargerProjetsTdb(section);
  if (section === 'historique') afficherHistorique();
  if (section === 'videos') afficherVideos(); else arreterVideos();
  if (section === 'accueil') proposerVideo();
  if (section === 'paiements') afficherMesPaiements();
  if (section === 'ventes') afficherSuiviVentes();
  if (section === 'nouveau' || section === 'accueil') {
    var sel = document.getElementById('nouveau-projet-type');
    if (sel && !sel.getAttribute('data-init')) { sel.value = TYPE_MODULE_PAGE; sel.setAttribute('data-init', '1'); }
  }
  if (section === 'nouveau') setTimeout(function () { var c = document.getElementById('nouveau-projet-nom'); if (c) c.focus(); }, 50);
  window.scrollTo({ top: 0 });
}

// Clic dans le menu latéral : depuis un projet, on enregistre d'abord
function allerSection(section) {
  if (document.getElementById('ecran-wizard').style.display !== 'none') quitterVersTableauDeBord(section);
  else afficherTableauDeBord(section);
}

// Retour au tableau de bord depuis un projet (enregistre d'abord)
function quitterVersTableauDeBord(section, depuisHistorique) {
  var fin = function () { afficherTableauDeBord(section || 'accueil', depuisHistorique); };
  if (ETAT.projetId) sauvegardeAuto('retour tableau de bord').then(fin, fin); else fin();
}

function chargerProjetsTdb(section) {
  var zone = document.getElementById(section === 'statistiques' ? 'stats-contenu' : (section === 'accueil' || section === 'nouveau' ? 'tdb-recents' : 'liste-projets'));
  if (zone) zone.innerHTML = '<p class="w-hint">⏳ Chargement…</p>';
  listerMesProjets().then(function (liste) {
    _projetsCache = liste;
    if (section === 'statistiques') afficherStatistiques(liste);
    else if (section === 'accueil' || section === 'nouveau') afficherAccueilTdb(liste);
    else afficherListeProjets();
  }).catch(function (e) {
    if (zone) zone.innerHTML = '<p class="w-alerte">Impossible de charger vos projets : ' + esc(e.message) + '</p>';
  });
}

function libelleStatut(p) {
  return { brouillon: 'Brouillon', en_cours: 'En cours', termine: 'Terminé' }[p.statut] || 'Brouillon';
}
function dateFr(iso) { return iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }

function carteProjet(p) {
  var r = p.resume || {};
  return '<div class="projet-carte">' +
    '<div class="projet-infos"><span class="badge-ref">' + esc(p.reference) + '</span> <span class="badge-statut statut-' + esc(p.statut) + '">' + libelleStatut(p) + '</span>' +
    '<br><strong>' + esc(p.nom_projet) + '</strong>' +
    '<br><span class="w-hint">' + esc(p.type_module) + ' · étape ' + esc(p.etape) + '/6' + (r.ville ? ' · ' + esc(r.ville) : '') + (r.kWc ? ' · ' + esc(r.kWc) + ' kWc' : '') + ' · modifié le ' + dateFr(p.date_maj) + '</span></div>' +
    '<div class="projet-actions">' +
    '<button type="button" onclick="ouvrirProjet(\'' + esc(p.id) + '\')">Ouvrir</button>' +
    '<button type="button" onclick="dupliquerProjetUI(\'' + esc(p.id) + '\')">Dupliquer</button>' +
    '<button type="button" onclick="renommerProjetUI(\'' + esc(p.id) + '\')">Renommer</button>' +
    '<button type="button" onclick="supprimerProjetUI(\'' + esc(p.id) + '\')" class="del-btn">Supprimer</button>' +
    '</div></div>';
}

function afficherAccueilTdb(liste) {
  var termines = liste.filter(function (p) { return p.statut === 'termine'; });
  var enCours = liste.length - termines.length;
  var kwc = termines.reduce(function (a, p) { return a + (Number((p.resume || {}).kWc) || 0); }, 0);
  document.getElementById('tdb-chiffres').innerHTML =
    '<div class="chiffre"><em aria-hidden="true">📁</em><span>' + liste.length + '</span>projet(s)</div>' +
    '<div class="chiffre"><em aria-hidden="true">⏳</em><span>' + enCours + '</span>en cours</div>' +
    '<div class="chiffre"><em aria-hidden="true">✅</em><span>' + termines.length + '</span>terminé(s)</div>' +
    '<div class="chiffre"><em aria-hidden="true">⚡</em><span>' + kwc.toFixed(2) + '</span>kWc dimensionnés</div>';
  var z = document.getElementById('tdb-recents');
  z.innerHTML = liste.length ? liste.slice(0, 3).map(carteProjet).join('') + (liste.length > 3 ? '<p><a href="#" onclick="afficherTableauDeBord(\'projets\');return false;">Voir tous mes projets (' + liste.length + ') →</a></p>' : '')
    : '<p class="w-hint">Aucun projet pour l\'instant : créez votre premier projet ci-dessus.</p>';
}

function afficherListeProjets() {
  var q = ((document.getElementById('recherche-projets') || {}).value || '').toLowerCase().trim();
  var st = (document.getElementById('filtre-statut') || {}).value || '';
  var liste = _projetsCache.filter(function (p) {
    if (st && p.statut !== st) return false;
    return !q || (p.nom_projet + ' ' + p.reference + ' ' + p.type_module + ' ' + ((p.resume || {}).ville || '')).toLowerCase().indexOf(q) > -1;
  });
  var cont = document.getElementById('liste-projets');
  if (!_projetsCache.length) { cont.innerHTML = '<p class="w-hint">Aucun projet pour l\'instant.</p>'; return; }
  cont.innerHTML = liste.length ? liste.map(carteProjet).join('') : '<p class="w-hint">Aucun projet ne correspond à la recherche.</p>';
}

function dupliquerProjetUI(projetId) {
  var p = _projetsCache.find(function (x) { return x.id === projetId; });
  var nouveauNom = prompt('Nom du nouveau projet dupliqué :', p ? p.nom_projet + ' (copie)' : '');
  if (!nouveauNom) return;
  dupliquerProjet(projetId, nouveauNom.trim()).then(function (n) { alert('✅ Copie créée avec une nouvelle référence : ' + n.reference); chargerProjetsTdb('projets'); })
    .catch(function (e) { alert(e.message); });
}
function renommerProjetUI(projetId) {
  var p = _projetsCache.find(function (x) { return x.id === projetId; });
  var nouveauNom = prompt('Nouveau nom :', p ? p.nom_projet : '');
  if (!nouveauNom || (p && nouveauNom === p.nom_projet)) return;
  renommerProjet(projetId, nouveauNom.trim()).then(function () { chargerProjetsTdb('projets'); }).catch(function (e) { alert(e.message); });
}
function supprimerProjetUI(projetId) {
  var p = _projetsCache.find(function (x) { return x.id === projetId; });
  if (!confirm('Supprimer définitivement le projet ' + (p ? p.reference + ' « ' + p.nom_projet + ' »' : '') + ' ?')) return;
  supprimerProjet(projetId).then(function () { try { localStorage.removeItem('pulsar_brouillon_' + projetId); } catch (e) { /* */ } chargerProjetsTdb('projets'); })
    .catch(function (e) { alert(e.message); });
}

// ---------------------------------------------------------------- Historique
var LIBELLES_ACTION = { creation: 'Création', etape: 'Enregistrement', renommage: 'Renommage', duplication: 'Copie créée' };
function afficherHistorique() {
  var cont = document.getElementById('historique-contenu');
  cont.innerHTML = '<p class="w-hint">⏳ Chargement…</p>';
  listerHistorique(150).then(function (h) {
    if (!h.length) { cont.innerHTML = '<p class="w-hint">Aucune activité pour l\'instant.</p>'; return; }
    cont.innerHTML = '<table class="w-table tdb-historique"><tr><th>Date</th><th>Projet</th><th>Action</th><th>Étape</th><th></th></tr>' +
      h.map(function (x) {
        return '<tr><td>' + dateFr(x.date_action) + '</td><td><span class="badge-ref">' + esc(x.reference) + '</span> ' + esc(x.nom_projet) + '</td>' +
          '<td>' + esc(LIBELLES_ACTION[x.action] || x.action) + (x.version ? ' (v' + esc(x.version) + ')' : '') + '</td><td>' + (x.etape ? esc(x.etape) + '/6' : '') + '</td>' +
          '<td class="tdb-actions-hist"><button type="button" onclick="ouvrirProjet(\'' + esc(x.projet_id) + '\')">Ouvrir</button>' +
          '<button type="button" onclick="restaurerVersionUI(\'' + esc(x.id) + '\')" title="Remettre le projet dans l\'état de cette date">Restaurer</button></td></tr>';
      }).join('') + '</table><p class="w-hint">Les 50 dernières versions de chaque projet sont conservées. Restaurer crée une nouvelle version : rien n\'est effacé.</p>';
  }).catch(function (e) { cont.innerHTML = '<p class="w-alerte">' + esc(e.message) + '</p>'; });
}
function restaurerVersionUI(id) {
  if (!confirm('Remettre le projet dans l\'état de cette version ? (l\'état actuel reste dans l\'historique)')) return;
  restaurerVersion(id).then(function (projetId) { ouvrirProjet(projetId); }).catch(function (e) { alert(e.message); });
}

// ---------------------------------------------------------------- Statistiques
function afficherStatistiques(liste) {
  var cont = document.getElementById('stats-contenu');
  if (!liste.length) { cont.innerHTML = '<p class="w-hint">Aucune donnée : créez un premier projet.</p>'; return; }
  var termines = liste.filter(function (p) { return p.statut === 'termine'; });
  var somme = function (champ) { return termines.reduce(function (a, p) { return a + (Number((p.resume || {})[champ]) || 0); }, 0); };
  var parType = {}; liste.forEach(function (p) { parType[p.type_module] = (parType[p.type_module] || 0) + 1; });
  var parMois = {}; liste.forEach(function (p) { var m = (p.date_creation || '').slice(0, 7); if (m) parMois[m] = (parMois[m] || 0) + 1; });
  var mois = Object.keys(parMois).sort().slice(-6);
  var maxMois = Math.max.apply(null, mois.map(function (m) { return parMois[m]; }).concat([1]));
  var maxType = Math.max.apply(null, Object.keys(parType).map(function (k) { return parType[k]; }).concat([1]));
  var barre = function (lib, v, max) {
    return '<div class="barre-ligne"><span class="barre-lib">' + esc(lib) + '</span><span class="barre"><span style="width:' + Math.round(v / max * 100) + '%"></span></span><span class="barre-val">' + v + '</span></div>';
  };
  cont.innerHTML =
    '<div class="tdb-chiffres">' +
      '<div class="chiffre"><span>' + liste.length + '</span>projets créés</div>' +
      '<div class="chiffre"><span>' + termines.length + '</span>dimensionnements terminés</div>' +
      '<div class="chiffre"><span>' + somme('kWc').toFixed(2) + '</span>kWc dimensionnés</div>' +
      '<div class="chiffre"><span>' + (somme('Ej_Wh') / 1000).toFixed(1) + '</span>kWh/jour couverts</div>' +
      '<div class="chiffre"><span>' + somme('Nb') + '</span>batteries prévues</div>' +
    '</div>' +
    '<div class="stats-grille"><div><h3>Projets par type</h3>' + Object.keys(parType).map(function (k) { return barre(k, parType[k], maxType); }).join('') + '</div>' +
    '<div><h3>Projets créés par mois</h3>' + mois.map(function (m) { return barre(m, parMois[m], maxMois); }).join('') + '</div></div>' +
    '<p class="w-hint">Statistiques de votre compte, calculées à partir de vos projets enregistrés. Les totaux (kWc, kWh, batteries) portent sur les projets terminés.</p>';
}

// ---------------------------------------------------------------- Démarrage
surChangementAuth(function (user, evenement) {
  if (user) {
    if (AUTH.recuperation) return;                                  // formulaire « nouveau mot de passe » ouvert
    var dejaDedans = document.body.classList.contains('app-connecte');
    if (dejaDedans && evenement === 'SIGNED_IN') return;           // connexion déjà affichée (ou jeton renouvelé)
    var st = history.state;
    if (st && st.ecran === 'wizard' && st.projetId) ouvrirProjet(st.projetId);
    else afficherTableauDeBord((st && st.section) || 'accueil', false);
  } else afficherEcranAuth();
});
