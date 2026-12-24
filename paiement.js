// ================================================================
//  PULSAR ECO GROUP — ABONNEMENT ET PAIEMENT
//  L'abonnement est lié au COMPTE du client et vérifié par Supabase :
//  il le retrouve sur n'importe quel téléphone. Ce fichier n'affiche que
//  ce que le serveur répond ; il ne décide jamais lui-même de l'accès.
//  - prix et durées : table « pulsar_plans » (Supabase)
//  - paiement : fonction serveur « paiement » (FedaPay)
//  - accès gratuit : Supabase > SQL Editor (voir CONFIGURATION.md)
//  ⚠️ AUCUNE CLÉ FEDAPAY ICI. La clé secrète va uniquement dans
//     Supabase > Edge Functions > Secrets : FEDAPAY_SECRET_KEY
// ================================================================

var PACKS = { professionnel: '💼 Pack Professionnel', etudiant: '🎓 Pack Étudiant' };

// ---------------------------------------------------------------- Page d'accueil
// L'accueil laisse passer : la connexion et l'abonnement sont contrôlés dans le module.
function verifierAcces() { return true; }
function afficherBandeauUser() { /* l'échéance est affichée dans le menu du module */ }
function afficherPageAbonnement() { afficherEcranAbonnement(); }

// ---------------------------------------------------------------- État de l'accès
var ACCES = null;            // { uid, actif, gratuit, fin } — « fin » à l'heure de cet appareil
var _minuterieAcces = null;
var _verification = null;    // vérification en cours : { uid, suite } (une seule à la fois)

// Au retour de FedaPay, l'adresse contient ?id=…&status=… : on demande alors au serveur de vérifier.
// Ces valeurs ne prouvent rien et ne sont pas utilisées.
var _retourPaiement = (function () {
  if (typeof location === 'undefined' || typeof URLSearchParams === 'undefined') return false;
  var q = new URLSearchParams(location.search);
  if (!q.has('id') || !q.has('status')) return false;
  history.replaceState(history.state, '', location.pathname);
  return true;
})();

function enregistrerAcces(a) {
  var u = utilisateurActuel();
  // Durée restante calculée avec l'horloge du serveur : l'heure du téléphone peut être fausse
  var fin = a.expire_le ? Date.now() + (Date.parse(a.expire_le) - Date.parse(a.maintenant)) : null;
  ACCES = { uid: u ? u.id : null, actif: !!a.actif, gratuit: !!a.gratuit, admin: !!a.admin, fin: fin, pack: a.pack || 'professionnel', restants: typeof a.restants === 'number' ? a.restants : null };
  montrerMenuAdmin(ACCES.admin);
  clearTimeout(_minuterieAcces);
  if (ACCES.actif && !ACCES.gratuit && fin) {
    // Dernier enregistrement un peu avant la fin, puis nouvelle vérification
    _minuterieAcces = setTimeout(finAccesProche, Math.min(Math.max(fin - Date.now() - 20000, 0), 2000000000));
  }
  afficherEcheance();
  return ACCES;
}

function finAccesProche() {
  if (!ACCES || !ACCES.fin) return;
  var reste = ACCES.fin - Date.now();
  if (reste > 25000) { _minuterieAcces = setTimeout(finAccesProche, Math.min(reste - 20000, 2000000000)); return; }
  if (ETAT.projetId) sauvegardeAuto('fin abonnement');
  _minuterieAcces = setTimeout(accesTermine, Math.max(reste, 0) + 1000);
}

// Déconnexion : rien de l'accès précédent ne reste en mémoire
function oublierAcces() {
  ACCES = null; _verification = null; _paiementEnCours = false;
  montrerMenuAdmin(false);
  clearTimeout(_minuterieAcces);
  fermerEcranAbonnement();
}

// Le serveur a refusé, ou l'échéance est passée : on revérifie
function accesTermine() {
  ACCES = null;
  accesOuvert(function () { /* toujours actif (renouvelé ailleurs) : rien à changer */ });
}

// true : accès confirmé, continuer. false : la suite sera appelée si le serveur confirme.
function accesOuvert(suite) {
  if (estModeLocal()) return true;
  var u = utilisateurActuel();
  if (!u) { afficherEcranAuth(); return false; }
  if (ACCES && ACCES.uid === u.id && ACCES.actif && (ACCES.gratuit || Date.now() < ACCES.fin)) return true;
  if (_verification && _verification.uid === u.id) { _verification.suite = suite; return false; }
  if (_retourPaiement) { _retourPaiement = false; afficherEcranAbonnement(suite); confirmerPaiement(suite); return false; }
  if (document.getElementById('ecran-abonnement') && _paiementEnCours) return false;
  var v = _verification = { uid: u.id, suite: suite };
  lireAcces().then(function (a) {
    if (_verification !== v) return;                 // compte changé entre-temps
    _verification = null;
    if (enregistrerAcces(a).actif) { fermerEcranAbonnement(); v.suite(); } else afficherEcranAbonnement(v.suite);
  }).catch(function (e) {
    if (_verification !== v) return;
    _verification = null;
    console.warn('Vérification de l\'abonnement :', e && e.message);
    afficherEcranAbonnement(suite);
    messageAbonnement('Impossible de vérifier votre abonnement. Contrôlez votre connexion internet puis réessayez.', 'erreur',
      { libelle: 'Réessayer', action: function () { accesOuvert(suite); } });
  });
  return false;
}

function lireAcces() {
  return avecDelai(_sb.rpc('pulsar_mon_acces')).then(function (r) { if (r.error) throw r.error; return r.data; });
}

function appelerPaiement(corps) {
  return jetonSession().then(function (jeton) {
    return avecDelai(fetch(SUPABASE_URL + '/functions/v1/paiement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + jeton },
      body: JSON.stringify(corps)
    }), 45000);
  }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) throw erreurCode(j.code || 'http_' + r.status, j.erreur || 'Le service de paiement ne répond pas (' + r.status + ').');
      return j;
    });
  }, function () { throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion internet puis réessayez.'); });
}

// ---------------------------------------------------------------- Écran d'abonnement
function dateEcheance(ms) {
  return new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Petite ligne sous l'email, dans le menu du module
function afficherEcheance() {
  var email = document.getElementById('tdb-email');
  if (!email) return;
  var l = document.getElementById('menu-echeance');
  if (!l) {
    l = document.createElement('button');
    l.type = 'button'; l.id = 'menu-echeance';
    l.onclick = function () { afficherEcranAbonnement(); };
    email.parentNode.insertBefore(l, email.nextSibling);
  }
  l.hidden = !ACCES || !ACCES.actif;
  if (l.hidden) return;
  l.disabled = ACCES.gratuit;
  l.textContent = ACCES.gratuit ? 'Accès illimité' : 'Accès jusqu\'au ' + dateEcheance(ACCES.fin) + ' · Prolonger';
  afficherRestants(l);
}

var _suiteAbonnement = null;

function fermerEcranAbonnement() {
  var e = document.getElementById('ecran-abonnement');
  if (e) e.remove();
}

function afficherEcranAbonnement(suite) {
  _suiteAbonnement = suite || function () { afficherTableauDeBord('accueil'); };
  var actif = !!(ACCES && ACCES.actif);
  if (typeof ETAT !== 'undefined' && ETAT.projetId) {
    // Projet ouvert : copie de secours, reprise à la réouverture
    lireChampsVersEtat(); copieBrouillonLocal();
    if (actif) sauvegardeAuto('abonnement');
    ETAT.projetId = null;
  }
  ['ecran-auth', 'ecran-dashboard', 'ecran-wizard', 'menu-lateral'].forEach(function (id) { var e = document.getElementById(id); if (e) e.style.display = 'none'; });
  document.body.classList.remove('app-connecte');
  fermerEcranAbonnement();
  _paiementEnCours = false;
  var u = utilisateurActuel();
  var z = document.createElement('div');
  z.id = 'ecran-abonnement';
  z.innerHTML =
    '<div class="abo-boite">' +
      '<h2>' + (actif ? 'Prolonger votre accès' : 'Choisissez votre abonnement') + '</h2>' +
      '<p class="abo-compte">Compte : <strong id="abo-email"></strong></p>' +
      '<p class="abo-aide">' + (actif ? 'Le temps acheté s\'ajoute au temps qu\'il vous reste.' : 'L\'abonnement est lié à votre compte : vous le retrouvez sur tous vos appareils. Vos projets enregistrés sont conservés.') + '</p>' +
      '<div id="abo-message" role="status" aria-live="polite"></div>' +
      '<div id="abo-plans"><p class="abo-aide">⏳ Chargement des formules…</p></div>' +
      '<p class="abo-aide">Paiement par T-Money ou Flooz sur la page sécurisée de FedaPay.</p>' +
      '<div class="abo-actions">' +
        '<button type="button" id="abo-verifier">J\'ai déjà payé : vérifier</button>' +
        (actif ? '<button type="button" id="abo-retour">← Retour à mon espace</button>' : '<button type="button" id="abo-deconnexion">Changer de compte</button>') +
      '</div>' +
    '</div>';
  var auth = document.getElementById('ecran-auth');
  auth.parentNode.insertBefore(z, auth.nextSibling);          // même place que l'écran de connexion
  document.getElementById('abo-email').textContent = u ? u.email : '';
  document.getElementById('abo-verifier').onclick = function () { confirmerPaiement(_suiteAbonnement); };
  if (actif) document.getElementById('abo-retour').onclick = function () { fermerEcranAbonnement(); _suiteAbonnement(); };
  else document.getElementById('abo-deconnexion').onclick = function () { deconnexion(); };
  chargerPlans();
  window.scrollTo({ top: 0 });
}

function messageAbonnement(texte, type, action) {
  var m = document.getElementById('abo-message');
  if (!m) return;
  m.className = texte ? 'abo-' + (type || 'info') : '';
  m.textContent = texte || '';
  if (action) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = action.libelle; b.onclick = action.action;
    m.appendChild(b);
  }
}

var _paiementEnCours = false;
function occuperAbonnement(occupe) {
  _paiementEnCours = !!occupe;
  document.querySelectorAll('#abo-plans button, #abo-verifier').forEach(function (b) { b.disabled = !!occupe; });
}

function chargerPlans() {
  avecDelai(_sb.from('pulsar_plans').select('id,pack,libelle,prix,quota').order('pack', { ascending: false }).order('ordre')).then(function (r) {
    if (r.error) throw r.error;
    var liste = document.getElementById('abo-plans');
    if (!liste) return;
    liste.innerHTML = '';
    var pack = null;
    r.data.forEach(function (p) {
      if (p.pack !== pack) {
        pack = p.pack;
        var h = document.createElement('h3');
        h.textContent = PACKS[pack] || pack;
        liste.appendChild(h);
        if (pack === 'professionnel' && estEtudiant()) {
          var avis = document.createElement('p');
          avis.className = 'abo-aide';
          avis.textContent = 'Le pack Professionnel commence dès le paiement et remplace le temps Étudiant qu\'il vous reste.';
          liste.appendChild(avis);
        }
      }
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'abo-plan'; b.setAttribute('data-plan', p.id);
      var nom = document.createElement('span'), prix = document.createElement('strong');
      nom.textContent = p.libelle;
      if (p.quota) {
        var q = document.createElement('small');
        q.textContent = p.quota + ' dimensionnements';
        nom.appendChild(document.createElement('br')); nom.appendChild(q);
      }
      prix.textContent = Number(p.prix).toLocaleString('fr-FR') + ' FCFA';
      b.appendChild(nom); b.appendChild(prix);
      b.onclick = function () { payer(p.id); };
      liste.appendChild(b);
    });
  }).catch(function () {
    var liste = document.getElementById('abo-plans');
    if (!liste) return;
    liste.innerHTML = '<button type="button" class="abo-plan">Formules non chargées : réessayer</button>';
    liste.firstChild.onclick = chargerPlans;
  });
}

function payer(planId, etudiant) {
  occuperAbonnement(true);
  messageAbonnement('⏳ Ouverture de la page de paiement…');
  appelerPaiement({ action: 'creer', plan: planId, etudiant: etudiant, retour: location.origin + location.pathname }).then(function (r) {
    location.href = r.url;
  }).catch(function (e) {
    occuperAbonnement(false);
    if (e.code === 'etudiant_requis') { messageAbonnement(''); afficherFormulaireEtudiant(planId); return; }
    messageAbonnement(e.message, 'erreur');
  });
}

// Premier achat du pack Étudiant : déclaration demandée une seule fois, contrôlée par le serveur
function afficherFormulaireEtudiant(planId) {
  var zone = document.getElementById('abo-plans');
  if (!zone) return;
  zone.innerHTML =
    '<form id="form-etudiant" novalidate><h3>' + PACKS.etudiant + '</h3>' +
      '<label for="etu-etablissement">Votre établissement</label><input id="etu-etablissement" maxlength="120" placeholder="exemple : Université de Lomé">' +
      '<label for="etu-numero">Numéro de votre carte d\'étudiant</label><input id="etu-numero" maxlength="40" autocomplete="off">' +
      '<label class="etu-declaration"><input type="checkbox" id="etu-declaration"><span>Je déclare sur l\'honneur être étudiant. Une fausse déclaration peut entraîner le blocage du pack Étudiant.</span></label>' +
      '<button type="submit" class="abo-plan">Continuer vers le paiement</button>' +
      '<button type="button" id="etu-retour">← Voir toutes les formules</button></form>';
  document.getElementById('form-etudiant').onsubmit = function (ev) {
    ev.preventDefault();
    payer(planId, { etablissement: document.getElementById('etu-etablissement').value, numero: document.getElementById('etu-numero').value, declaration: document.getElementById('etu-declaration').checked });
  };
  document.getElementById('etu-retour').onclick = function () { messageAbonnement(''); chargerPlans(); };
  document.getElementById('etu-etablissement').focus();
}

// Demande au serveur d'interroger FedaPay. Le paiement mobile peut prendre quelques secondes : plusieurs essais.
function confirmerPaiement(suite, essai) {
  essai = essai || 1;
  occuperAbonnement(true);
  messageAbonnement('⏳ Vérification de votre paiement…');
  var uid = (utilisateurActuel() || {}).id;
  appelerPaiement({ action: 'verifier' }).then(function (r) {
    if ((utilisateurActuel() || {}).id !== uid) return;
    if (r.enAttente && essai < 6) { setTimeout(function () { if (document.getElementById('ecran-abonnement')) confirmerPaiement(suite, essai + 1); }, 4000); return; }
    occuperAbonnement(false);
    if (enregistrerAcces(r.acces).actif) { fermerEcranAbonnement(); (suite || _suiteAbonnement)(); if (r.confirmes) proposerRecu(); return; }
    messageAbonnement(r.enAttente
      ? 'Votre paiement est encore en cours chez l\'opérateur. Validez-le sur votre téléphone, puis cliquez sur « J\'ai déjà payé : vérifier ».'
      : 'Aucun paiement confirmé pour ce compte. Si vous avez été débité, écrivez-nous sur WhatsApp au +228 92 19 67 27.', 'erreur');
  }).catch(function (e) { occuperAbonnement(false); messageAbonnement(e.message, 'erreur'); });
}
