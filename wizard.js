// ================================================================
//  PULSAR ECO GROUP — PARCOURS COMPLET
//  6 étapes : 1 Ville & Appareils -> 2 Heures d'utilisation -> 3 Panneaux
//             -> 4 Onduleurs -> 5 Batteries -> 6 Validation
//  Sauvegarde serveur à chaque clic sur « Suivant / Retour » et à chaque
//  calcul ; retour en arrière sans perte (saisies, cases cochées, choix).
//  Les calculs restent ceux de moteur.js (aucune formule ici).
// ================================================================
var ETAT = {
  equipements: [],
  bilan: null, Ej: 0, Pc: 0, IR: 5.2,
  heureLever: C.JOUR_DEBUT, heureCoucher: C.JOUR_FIN,   // source unique : moteur.js
  panneauChoisi: null, NP: 0, Ns: 1, N: 1, Vsys: 48,
  controleurType: 'MPPT', VmaxMPPT: 150,
  onduleurChoisi: null,
  batterieChoisie: null, Cb: 0, Nb: 0, joursAuto: 1,
  logoDataUrl: null, nomEntreprise: '',
  resultatFinal: null,
  recommandation: null, choixManuel: { panneau: false, onduleur: false, batterie: false },
  projetId: null, projetNom: null, projetReference: null, typeModule: null,
  ville: null, etapeMax: 1, aRecalculer: false
};
var ETAPE_COURANTE = 1;
var TYPE_MODULE_PAGE = (document.getElementById('titre-wizard') || {}).getAttribute ? document.getElementById('titre-wizard').getAttribute('data-type') : 'Ménage';

function esc(t) {
  return String(t === undefined || t === null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function nouvelUid() { return 'app-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }

// Horaires jour/nuit : fixés par le système (C dans moteur.js).
function figerHorairesInterface() {
  var l = document.getElementById('heure-lever'), c = document.getElementById('heure-coucher');
  if (l) l.value = C.JOUR_DEBUT;
  if (c) c.value = C.JOUR_FIN;
  var zone = (l && l.closest('.w-inline-fields')) || (c && c.closest('.w-inline-fields'));
  if (zone) {
    zone.innerHTML = '<p class="w-hint">☀️ Jour : ' + C.JOUR_DEBUT + 'h – ' + C.JOUR_FIN + 'h &nbsp;·&nbsp; 🌙 Nuit : ' + (C.JOUR_FIN + 1) + 'h – ' + (C.JOUR_DEBUT - 1) + 'h (horaires fixés par le système)</p>';
  }
}
figerHorairesInterface();

initBackend();
chargerCataloguesPartages();   // catalogue commun (Supabase) ou ajouts locaux en mode démonstration

// ================================================================
//  AUTHENTIFICATION — écran simple : « J'ai déjà un compte » /
//  « Créer mon compte » / « Mot de passe oublié ». Les boutons sont
//  toujours réactivés (même après une erreur) et chaque erreur affiche
//  un message clair qui dit exactement quoi faire.
// ================================================================
var AUTH = { mode: 'connexion', enCours: false };
var AIDE_WHATSAPP = 'Besoin d\'aide ? Écrivez-nous sur WhatsApp au +228 92 19 67 27.';

function afficherEcranAuth() {
  oublierAcces();
  ['ecran-dashboard', 'ecran-wizard', 'menu-lateral'].forEach(function (id) { var e = document.getElementById(id); if (e) e.style.display = 'none'; });
  document.body.classList.remove('app-connecte');
  document.getElementById('ecran-auth').style.display = 'block';
  var b = document.getElementById('bandeau-mode-local');
  if (b) b.style.display = estModeLocal() ? 'block' : 'none';
  if (!AUTH.recuperation) choisirModeAuth(AUTH.mode || 'connexion', true);
}

function elAuth(id) { return document.getElementById(id); }

function choisirModeAuth(mode, garderMessage) {
  AUTH.mode = mode;
  AUTH.recuperation = false;
  var connexion = mode === 'connexion', inscription = mode === 'inscription', oubli = mode === 'oubli';
  var oc = elAuth('onglet-connexion'), oi = elAuth('onglet-inscription');
  if (oc) { oc.classList.toggle('actif', connexion); oc.setAttribute('aria-selected', connexion); }
  if (oi) { oi.classList.toggle('actif', inscription); oi.setAttribute('aria-selected', inscription); }
  if (elAuth('form-auth')) elAuth('form-auth').hidden = oubli;
  if (elAuth('form-oubli')) elAuth('form-oubli').hidden = !oubli;
  if (elAuth('form-nouveau-mdp')) elAuth('form-nouveau-mdp').hidden = true;
  if (elAuth('auth-onglets')) elAuth('auth-onglets').hidden = oubli;
  if (elAuth('lien-oubli')) elAuth('lien-oubli').hidden = !connexion;
  var bouton = elAuth('auth-bouton');
  if (bouton) bouton.textContent = inscription ? 'Créer mon compte' : 'Se connecter';
  var mdp = elAuth('auth-mdp');
  if (mdp) mdp.setAttribute('autocomplete', inscription ? 'new-password' : 'current-password');
  var aide = elAuth('auth-aide-mode');
  if (aide) aide.textContent = inscription
    ? 'Gratuit et immédiat : choisissez un mot de passe (8 caractères minimum), votre espace s\'ouvre tout de suite.'
    : 'Tapez l\'email et le mot de passe choisis lors de la création de votre compte.';
  if (oubli && elAuth('oubli-email')) elAuth('oubli-email').value = (elAuth('auth-email') || {}).value || '';
  if (!garderMessage) messageAuth('');
  occuperAuth(false);
}

function afficherOubli() { choisirModeAuth('oubli'); }

function voirMotDePasse(id) {
  var c = elAuth(id || 'auth-mdp');
  c.type = c.type === 'password' ? 'text' : 'password';
}

// Message sous le formulaire : type 'erreur' | 'info' | 'ok', actions = boutons « que faire »
function messageAuth(texte, type, actions) {
  var zone = elAuth('auth-message');
  if (!zone) return;
  zone.className = 'auth-message' + (texte ? ' auth-' + (type || 'erreur') : '');
  zone.innerHTML = '';
  if (!texte) return;
  var p = document.createElement('p'); p.textContent = texte; zone.appendChild(p);
  (actions || []).forEach(function (a) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'auth-action'; b.textContent = a.libelle;
    b.onclick = a.action;
    zone.appendChild(b);
  });
}

function occuperAuth(occupe) {
  AUTH.enCours = !!occupe;
  ['auth-bouton', 'oubli-bouton', 'nouveau-mdp-bouton', 'onglet-connexion', 'onglet-inscription'].forEach(function (id) {
    var b = elAuth(id); if (b) b.disabled = !!occupe;
  });
}

function emailCorrect(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email); }

// Compatibilité : soumettreAuth('inscription') / soumettreAuth('connexion')
function soumettreAuth(modeForce) {
  if (AUTH.enCours) return;
  if (modeForce === 'inscription' || modeForce === 'connexion') choisirModeAuth(modeForce, true);
  var mode = AUTH.mode === 'inscription' ? 'inscription' : 'connexion';
  var email = elAuth('auth-email').value.trim().toLowerCase();
  var mdp = elAuth('auth-mdp').value;
  if (!email) { messageAuth('Tapez votre adresse email (exemple : kossi@gmail.com).'); elAuth('auth-email').focus(); return; }
  if (!emailCorrect(email)) { messageAuth('Cette adresse email n\'est pas complète. Elle doit ressembler à : kossi@gmail.com'); elAuth('auth-email').focus(); return; }
  if (!mdp) { messageAuth('Tapez votre mot de passe.'); elAuth('auth-mdp').focus(); return; }
  if (mode === 'inscription' && mdp.length < 8) { messageAuth('Mot de passe trop court : choisissez au moins 8 caractères (lettres et chiffres).'); elAuth('auth-mdp').focus(); return; }

  occuperAuth(true);
  messageAuth(mode === 'inscription' ? '⏳ Création de votre compte…' : '⏳ Connexion…', 'info');
  var action = mode === 'inscription' ? creerCompte(email, mdp) : seConnecter(email, mdp);
  action.then(function () {
    messageAuth('');
    elAuth('auth-mdp').value = '';
    afficherTableauDeBord('accueil');
  }).catch(function (err) {
    var m = expliquerErreurAuth(err, mode, email);
    messageAuth(m.texte, 'erreur', m.actions);
  }).then(function () { occuperAuth(false); });
}

// Traduit toute erreur en message simple + boutons d'action
function expliquerErreurAuth(err, mode, email) {
  var code = String((err && (err.code || err.error_code)) || ''), texte = String((err && err.message) || '');
  var statut = err && err.status;
  var versInscription = { libelle: 'Créer mon compte avec cet email', action: function () { choisirModeAuth('inscription'); elAuth('auth-email').value = email; elAuth('auth-mdp').focus(); } };
  var versConnexion = { libelle: 'Aller à « J\'ai déjà un compte »', action: function () { choisirModeAuth('connexion'); elAuth('auth-email').value = email; elAuth('auth-mdp').focus(); } };
  var versOubli = { libelle: 'Mot de passe oublié', action: function () { choisirModeAuth('oubli'); } };

  if (code === 'compte_inconnu') return { texte: 'Aucun compte n\'existe avec cet email. Cliquez sur « Créer mon compte » : c\'est gratuit et immédiat.', actions: [versInscription] };
  if (code === 'invalid_credentials' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || /invalid login credentials/i.test(texte))
    return { texte: 'Email ou mot de passe incorrect. Vérifiez les deux (attention aux majuscules). Vous n\'avez pas encore de compte ? Cliquez sur « Créer mon compte avec cet email ».', actions: [versInscription, versOubli] };
  if (code === 'compte_existe' || code === 'user_already_exists' || code === 'email_exists' || code === 'auth/email-already-in-use')
    return { texte: 'Vous avez déjà un compte avec cet email. Connectez-vous avec votre mot de passe. Vous l\'avez oublié ? Cliquez sur « Mot de passe oublié ».', actions: [versConnexion, versOubli] };
  if (code === 'mot_de_passe_court' || code === 'mot_de_passe_faible' || code === 'weak_password' || code === 'auth/weak-password')
    return { texte: 'Mot de passe trop simple : au moins 8 caractères, avec des lettres et des chiffres.', actions: [] };
  if (code === 'email_invalide' || code === 'email_address_invalid' || code === 'validation_failed')
    return { texte: 'Cette adresse email n\'est pas acceptée. Vérifiez-la (exemple : kossi@gmail.com).', actions: [] };
  if (code === 'email_not_confirmed')
    return { texte: 'Votre compte n\'était pas encore activé. Cliquez sur « Créer mon compte avec cet email » et tapez un mot de passe : il sera activé tout de suite.', actions: [versInscription] };
  if (code === 'confirmation')
    return { texte: 'Compte créé. Ouvrez l\'email que nous venons de vous envoyer (regardez aussi dans « Spam ») et cliquez sur le lien, puis revenez ici et cliquez sur « J\'ai déjà un compte ».', actions: [versConnexion] };
  if (code === 'over_email_send_rate_limit' || /email rate limit/i.test(texte))
    return { texte: 'Trop d\'emails envoyés en peu de temps. Attendez une heure avant de redemander un lien. ' + AIDE_WHATSAPP, actions: [versConnexion] };
  if (code === 'trop_de_demandes' || code === 'over_request_rate_limit' || statut === 429 || /rate limit/i.test(texte))
    return { texte: 'Trop d\'essais en peu de temps. Attendez 5 minutes puis réessayez. ' + AIDE_WHATSAPP, actions: [] };
  if (code === 'delai')
    return { texte: 'Le serveur met trop de temps à répondre (connexion internet lente ou coupée). Vérifiez votre connexion puis cliquez à nouveau sur le bouton.', actions: [] };
  if (code === 'mode_local')
    return { texte: 'En mode démonstration, le mot de passe ne peut pas être réinitialisé. Créez un compte avec une autre adresse email.', actions: [versInscription] };
  if (/failed to fetch|networkerror|load failed|network/i.test(texte))
    return { texte: 'Impossible de joindre le serveur. Vérifiez votre connexion internet puis cliquez à nouveau sur le bouton.', actions: [] };
  return { texte: 'La connexion n\'a pas abouti. Réessayez dans un instant. ' + AIDE_WHATSAPP, actions: [] };
}
// Ancien nom conservé (tests et autres pages)
function traduireErreurAuth(err) { return expliquerErreurAuth(err, AUTH.mode, '').texte; }

function motDePasseOublie() {
  if (AUTH.enCours) return;
  var email = (elAuth('oubli-email').value || '').trim().toLowerCase();
  if (!emailCorrect(email)) { messageAuth('Tapez l\'adresse email de votre compte (exemple : kossi@gmail.com).'); elAuth('oubli-email').focus(); return; }
  occuperAuth(true);
  messageAuth('⏳ Envoi du lien…', 'info');
  reinitialiserMotDePasse(email).then(function () {
    messageAuth('Si un compte existe avec ' + email + ', un lien vient d\'être envoyé. Ouvrez l\'email (regardez aussi dans « Spam »), cliquez sur le lien, puis choisissez votre nouveau mot de passe.', 'ok',
      [{ libelle: '← Retour à la connexion', action: function () { choisirModeAuth('connexion'); elAuth('auth-email').value = email; } }]);
  }).catch(function (e) {
    var m = expliquerErreurAuth(e, 'oubli', email);
    m.actions = (m.actions || []).concat([{ libelle: '← Retour à la connexion', action: function () { choisirModeAuth('connexion'); } }]);
    messageAuth(m.texte, 'erreur', m.actions);
  }).then(function () { occuperAuth(false); });
}

// Lien « mot de passe oublié » ouvert : formulaire du nouveau mot de passe
function demanderNouveauMotDePasse() {
  afficherEcranAuth();
  AUTH.recuperation = true;
  ['form-auth', 'form-oubli', 'auth-onglets', 'lien-oubli'].forEach(function (id) { if (elAuth(id)) elAuth(id).hidden = true; });
  elAuth('form-nouveau-mdp').hidden = false;
  messageAuth('Choisissez votre nouveau mot de passe (8 caractères minimum).', 'info');
  elAuth('nouveau-mdp').focus();
}
function enregistrerNouveauMotDePasse() {
  if (AUTH.enCours) return;
  var mdp = elAuth('nouveau-mdp').value;
  if (!mdp || mdp.length < 8) { messageAuth('Mot de passe trop court : au moins 8 caractères.'); return; }
  occuperAuth(true);
  changerMotDePasse(mdp).then(function () {
    AUTH.recuperation = false;
    elAuth('nouveau-mdp').value = '';
    messageAuth('');
    afficherTableauDeBord('accueil');
  }).catch(function (e) {
    messageAuth(expliquerErreurAuth(e, 'nouveau', '').texte + ' Si le lien est trop ancien, redemandez-en un.', 'erreur',
      [{ libelle: 'Redemander un lien', action: function () { choisirModeAuth('oubli'); } }]);
  }).then(function () { occuperAuth(false); });
}

function deconnexion() {
  var fin = function () {
    seDeconnecter().then(function () { ETAT.projetId = null; history.replaceState({ ecran: 'auth' }, ''); choisirModeAuth('connexion'); afficherEcranAuth(); });
  };
  if (ETAT.projetId && document.getElementById('ecran-wizard').style.display !== 'none') sauvegardeAuto('deconnexion').then(fin, fin); else fin();
}

// ================================================================
//  INDICATEUR DE SAUVEGARDE + SAUVEGARDE
// ================================================================
var _sauvegardeEnCours = null, _sauvegardeEnAttente = false, _minuterieSauvegarde = null;

function afficherStatutSauvegarde(etat, detail) {
  var el = document.getElementById('statut-sauvegarde');
  if (!el) return;
  var t = { attente: '● Modifications non enregistrées', encours: '⏳ Enregistrement…', ok: '✓ Enregistré', echec: '⚠️ Échec de l\'enregistrement — nouvel essai automatique', local: '✓ Enregistré (mode démonstration local)' };
  el.textContent = t[etat] + (detail ? ' · ' + detail : '');
  el.className = 'statut-sauvegarde statut-' + etat;
}

function copieBrouillonLocal() {
  if (!ETAT.projetId) return;
  try { localStorage.setItem('pulsar_brouillon_' + ETAT.projetId, JSON.stringify({ etat: JSON.parse(JSON.stringify(ETAT)), etape: ETAPE_COURANTE, horodatage: Date.now() })); } catch (e) { /* stockage plein */ }
}

function resumeProjet() {
  var r = ETAT.resultatFinal;
  return {
    ville: ETAT.ville ? ETAT.ville.nom : null, modeIrradiation: ETAT.ville ? ETAT.ville.mode : null, IR: ETAT.IR,
    nbAppareils: ETAT.equipements.length, Ej_Wh: ETAT.Ej ? Math.round(ETAT.Ej) : null, Pc_Wc: ETAT.Pc ? Math.round(ETAT.Pc) : null,
    kWc: r ? +((r.NP * r.panneau.puissance) / 1000).toFixed(2) : null, NP: r ? r.NP : null, Nb: r ? r.Nb : null,
    onduleur: r && r.onduleur ? r.onduleur.fabricant + ' ' + r.onduleur.modele : null, termine: !!r
  };
}

// Enregistre tout l'état (serveur + copie locale de secours). Retourne une promesse.
function sauvegardeAuto(raison) {
  if (!ETAT.projetId) return Promise.resolve();
  lireChampsVersEtat();
  copieBrouillonLocal();
  if (_sauvegardeEnCours) { _sauvegardeEnAttente = true; return _sauvegardeEnCours; }
  afficherStatutSauvegarde('encours');
  var etat = JSON.parse(JSON.stringify(ETAT));
  var statut = ETAT.resultatFinal ? 'termine' : (ETAPE_COURANTE > 1 || ETAT.equipements.length ? 'en_cours' : 'brouillon');
  _sauvegardeEnCours = sauvegarderProgressionProjet(ETAT.projetId, ETAPE_COURANTE, etat, resumeProjet(), statut)
    .then(function (r) {
      try { localStorage.removeItem('pulsar_brouillon_' + ETAT.projetId); } catch (e) { /* */ }
      afficherStatutSauvegarde(estModeLocal() ? 'local' : 'ok', new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      return r;
    })
    .catch(function (e) {
      console.warn('Sauvegarde échouée :', e.message);
      afficherStatutSauvegarde('echec');
      if (e.code === '42501') { accesTermine(); return; }   // refus de la base : abonnement terminé (copie locale gardée)
      clearTimeout(_minuterieSauvegarde);
      _minuterieSauvegarde = setTimeout(function () { sauvegardeAuto('nouvel essai'); }, 15000);
    })
    .finally(function () {
      _sauvegardeEnCours = null;
      if (_sauvegardeEnAttente) { _sauvegardeEnAttente = false; sauvegardeAuto('en attente'); }
    });
  return _sauvegardeEnCours;
}
// Sauvegarde différée (frappe au clavier, cases cochées)
function sauvegardeDifferee() {
  if (!ETAT.projetId) return;
  afficherStatutSauvegarde('attente');
  copieBrouillonLocal();
  clearTimeout(_minuterieSauvegarde);
  _minuterieSauvegarde = setTimeout(function () { sauvegardeAuto('saisie'); }, 1500);
}
window.addEventListener('online', function () { if (ETAT.projetId) sauvegardeAuto('reconnexion'); });
window.addEventListener('beforeunload', function () { if (ETAT.projetId) { lireChampsVersEtat(); copieBrouillonLocal(); } });

// ================================================================
//  OUVERTURE D'UN PROJET (création, reprise, restauration des champs)
// ================================================================
function reinitialiserEtat() {
  var vierge = {
    equipements: [], bilan: null, Ej: 0, Pc: 0, IR: 5.2, heureLever: C.JOUR_DEBUT, heureCoucher: C.JOUR_FIN,
    panneauChoisi: null, NP: 0, Ns: 1, N: 1, Vsys: 48, controleurType: 'MPPT', VmaxMPPT: 150, onduleurChoisi: null,
    batterieChoisie: null, Cb: 0, Nb: 0, joursAuto: 1, logoDataUrl: null, nomEntreprise: '', resultatFinal: null,
    recommandation: null, choixManuel: { panneau: false, onduleur: false, batterie: false }, ville: null, etapeMax: 1, aRecalculer: false
  };
  Object.keys(ETAT).forEach(function (k) { delete ETAT[k]; });
  Object.assign(ETAT, vierge);
  window._villeSelectionnee = null;
  ETAPE_COURANTE = 0;
}

function creerNouveauProjet() {
  var nom = document.getElementById('nouveau-projet-nom').value.trim();
  var type = document.getElementById('nouveau-projet-type').value;
  if (!nom) { alert('Donnez un nom à votre projet (ex. « Maison Kossi »).'); return; }
  creerProjet(nom, type).then(function (p) {
    reinitialiserEtat();
    ETAT.projetId = p.id; ETAT.projetNom = p.nom_projet; ETAT.projetReference = p.reference; ETAT.typeModule = type;
    document.getElementById('nouveau-projet-nom').value = '';
    ouvrirWizard(type, 1);
  }).catch(function (e) { alert('Création impossible : ' + e.message); });
}

function ouvrirProjet(projetId) {
  if (!accesOuvert(function () { ouvrirProjet(projetId); })) return;   // abonnement vérifié par le serveur
  chargerProjet(projetId).then(function (p) {
    reinitialiserEtat();
    var etat = p.etat || {};
    var etape = p.etape || 1;
    // Un brouillon local plus récent (coupure réseau, fermeture brutale) est repris puis renvoyé au serveur
    try {
      var b = JSON.parse(localStorage.getItem('pulsar_brouillon_' + p.id) || 'null');
      if (b && b.horodatage > Date.parse(p.date_maj) + 1000) { etat = b.etat; etape = b.etape || etape; }
    } catch (e) { /* */ }
    Object.assign(ETAT, etat);
    ETAT.heureLever = C.JOUR_DEBUT; ETAT.heureCoucher = C.JOUR_FIN;   // anciens projets : horaires du système
    ETAT.projetId = p.id; ETAT.projetNom = p.nom_projet; ETAT.projetReference = p.reference; ETAT.typeModule = p.type_module;
    if (!ETAT.choixManuel) ETAT.choixManuel = { panneau: false, onduleur: false, batterie: false };
    (ETAT.equipements || []).forEach(function (eq) { if (!eq.uid) eq.uid = nouvelUid(); });   // heures manquantes : proposées à l'étape 2
    ETAT.etapeMax = Math.max(ETAT.etapeMax || 1, etape);
    ouvrirWizard(p.type_module, etape);
  }).catch(function (e) { alert(e.message); });
}

function ouvrirWizard(typeModule, etapeDepart) {
  afficherEspaceConnecte(true);
  document.getElementById('ecran-dashboard').style.display = 'none';
  document.getElementById('ecran-wizard').style.display = 'block';
  ETAT.typeModule = typeModule || ETAT.typeModule || TYPE_MODULE_PAGE;
  document.getElementById('titre-wizard').textContent = ETAT.projetNom + ' — ' + ETAT.typeModule;
  document.getElementById('menu-projet-nom').textContent = ETAT.projetNom || '';
  document.querySelectorAll('.tdb-onglet[data-section]').forEach(function (o) { o.classList.remove('actif'); o.removeAttribute('aria-current'); });
  var ref = document.getElementById('reference-projet');
  if (ref) ref.textContent = ETAT.projetReference ? 'Réf. ' + ETAT.projetReference : '';
  creerChampVille('ville-container');
  restaurerChamps();
  reconstruireTableauDepuisEtat();
  history.pushState({ ecran: 'wizard', projetId: ETAT.projetId, etape: etapeDepart || 1 }, '');
  allerEtape(etapeDepart || 1, { sansHistorique: true, sansControle: true });
}

// Remet dans les champs ce qui a été enregistré
function restaurerChamps() {
  if (ETAT.ville) restaurerVille(ETAT.ville);
  var j = document.getElementById('jours-autonomie'); if (j) j.value = ETAT.joursAuto || 1;
  var v = document.getElementById('vmax-mppt'); if (v) v.value = ETAT.VmaxMPPT || 150;
  var n = document.getElementById('nom-entreprise'); if (n) n.value = ETAT.nomEntreprise || '';
  var a = document.getElementById('logo-apercu');
  if (a) a.innerHTML = ETAT.logoDataUrl ? '<img src="' + esc(ETAT.logoDataUrl) + '" style="max-height:70px;margin-top:8px;border-radius:8px;" alt="logo">' : '';
  document.getElementById('predim-resultats').innerHTML = '';
  ['resultat-panneaux', 'resultat-compat', 'resultat-batteries', 'ia-results', 'devis-zone'].forEach(function (id) { var e = document.getElementById(id); if (e) e.innerHTML = ''; });
  var pdf = document.getElementById('btn-pdf'); if (pdf) pdf.style.display = 'none';
}

// Lit les champs simples vers ETAT (appelé avant chaque sauvegarde)
function lireChampsVersEtat() {
  if (document.getElementById('ecran-wizard').style.display === 'none') return;
  var v = getVilleSelectionnee();
  if (v) { ETAT.ville = { nom: v.nom, data: v.data, mode: v.mode || 'pdf' }; ETAT.IR = v.data.hsp; }
  var j = parseFloat((document.getElementById('jours-autonomie') || {}).value); if (j > 0) ETAT.joursAuto = j;
  var vm = parseFloat((document.getElementById('vmax-mppt') || {}).value); if (vm > 0) ETAT.VmaxMPPT = vm;
  var n = document.getElementById('nom-entreprise'); if (n) ETAT.nomEntreprise = n.value.trim();
  if (ETAPE_COURANTE === 1) synchroniserEquipementsDepuisTableau();
}

function surChangementVille() {
  var v = getVilleSelectionnee();
  var irAvant = ETAT.IR;
  if (v) { ETAT.ville = { nom: v.nom, data: v.data, mode: v.mode || 'pdf' }; ETAT.IR = v.data.hsp; } else ETAT.ville = null;
  if (ETAT.bilan && v && v.data.hsp !== irAvant) marquerARecalculer('L\'irradiation a changé (' + irAvant + ' → ' + v.data.hsp + ').');
  sauvegardeDifferee();
}

function marquerARecalculer(motif) {
  if (!ETAT.bilan) return;
  ETAT.aRecalculer = true;
  ETAT.motifRecalcul = motif || 'Des données d\'entrée ont changé.';
  ETAT.resultatFinal = null;
}

// ================================================================
//  ÉTAPE 1 : appareils (saisie, import Excel, heures proposées)
// ================================================================
function reconstruireTableauDepuisEtat() {
  var t = document.getElementById('equipmentTable');
  while (t.rows.length > 1) t.deleteRow(1);
  if (!ETAT.equipements.length) { addRow(); return; }
  ETAT.equipements.forEach(function (eq) { ajouterLigne(eq); });
  verifierEtape1();
}

function addRow() { ajouterLigne(null); }

function ajouterLigne(eq) {
  var t = document.getElementById('equipmentTable');
  var r = t.insertRow();
  r.setAttribute('data-uid', eq ? eq.uid : nouvelUid());
  r.innerHTML =
    '<td><input type="text" placeholder="Ex: Réfrigérateur" aria-label="Nom de l\'appareil" oninput="suggererTemps(this); majApercuHeures(this); verifierEtape1(); sauvegardeDifferee()"></td>' +
    '<td><input type="number" placeholder="150" min="0" aria-label="Puissance unitaire (W)" oninput="verifierEtape1(); sauvegardeDifferee()"></td>' +
    '<td><input type="number" placeholder="1" min="1" aria-label="Nombre" oninput="verifierEtape1(); sauvegardeDifferee()"></td>' +
    '<td><input type="number" placeholder="Ex: 5" min="1" max="24" step="1" aria-label="Temps d\'utilisation (h)" oninput="this.removeAttribute(\'data-auto\'); majApercuHeures(this); verifierEtape1(); sauvegardeDifferee()"></td>' +
    '<td class="apercu-heures w-hint"></td>' +
    '<td><button class="del-btn" type="button" aria-label="Supprimer" onclick="deleteRow(this)">✕</button></td>';
  if (eq) {
    r.cells[0].children[0].value = eq.nom;
    r.cells[1].children[0].value = eq.pu;
    r.cells[2].children[0].value = eq.nombre;
    r.cells[3].children[0].value = eq.tempsDeclare || '';
  }
  majApercuHeures(r.cells[0].children[0]);
  verifierEtape1();
  return r;
}

// Appareils venant de l'import Excel (aucune fusion par nom)
function ajouterAppareilsImportes(liste, remplacer) {
  var t = document.getElementById('equipmentTable');
  if (remplacer) while (t.rows.length > 1) t.deleteRow(1);
  else {   // retire une éventuelle ligne vide
    for (var i = t.rows.length - 1; i >= 1; i--) {
      var c = t.rows[i].cells;
      if (!c[0].children[0].value && !c[1].children[0].value && !c[3].children[0].value) t.deleteRow(i);
    }
  }
  liste.forEach(function (a) { ajouterLigne({ uid: nouvelUid(), nom: a.nom, pu: a.pu, nombre: a.nombre, tempsDeclare: a.temps }); });
  synchroniserEquipementsDepuisTableau();
  sauvegardeAuto('import Excel');
  alert('✅ ' + liste.length + ' appareil(s) ajouté(s). Vérifiez la ville puis cliquez « Étape suivante ».');
}

// Pré-remplit le temps d'utilisation selon l'appareil (sans écraser une saisie de l'utilisateur)
function suggererTemps(champNom) {
  var cellTemps = champNom.closest('tr').cells[3].children[0];
  if (cellTemps.value && cellTemps.getAttribute('data-auto') !== '1') return;   // saisie manuelle : on ne touche pas
  var d = dureeSuggereeCochage(champNom.value);
  if (d === null) d = dureeSuggereeAppareil(champNom.value);
  if (d) { cellTemps.value = d; cellTemps.setAttribute('data-auto', '1'); }
  else if (cellTemps.getAttribute('data-auto') === '1') { cellTemps.value = ''; cellTemps.removeAttribute('data-auto'); }
}

// Aperçu des heures qui seront cochées (étape 2)
function majApercuHeures(champ) {
  var tr = champ.closest('tr');
  var nom = tr.cells[0].children[0].value, temps = tr.cells[3].children[0].value;
  var eq = ETAT.equipements.find(function (e) { return e.uid === tr.getAttribute('data-uid'); });
  var cell = tr.cells[4];
  if (eq && eq.cochageManuel && eq.nom === nom && String(eq.tempsDeclare) === String(temps)) {
    cell.textContent = '✋ ' + plagesLisibles(heuresDe(eq)) + ' (vos choix)';
    return;
  }
  var p = (nom && temps) ? proposerCochage(nom, temps, ETAT.typeModule || TYPE_MODULE_PAGE) : null;
  cell.textContent = p ? p.resume : '';
  cell.title = p ? p.profil + ' — ' + p.regle : '';
}
function rafraichirApercusHeures() {
  document.querySelectorAll('#equipmentTable tr[data-uid] td:first-child input').forEach(function (champ) { majApercuHeures(champ); });
}
function heuresDe(eq) { var a = []; (eq.heuresActives || []).forEach(function (v, h) { if (v) a.push(h); }); return a; }

function deleteRow(btn) { btn.closest('tr').remove(); verifierEtape1(); synchroniserEquipementsDepuisTableau(); sauvegardeDifferee(); }

function verifierEtape1() {
  var t = document.getElementById('equipmentTable');
  var ok = false;
  for (var i = 1; i < t.rows.length; i++) {
    var c = t.rows[i].cells;
    if (c[0].children[0].value && parseFloat(c[1].children[0].value) > 0 && parseFloat(c[2].children[0].value) > 0 && parseFloat(c[3].children[0].value) > 0) { ok = true; break; }
  }
  return ok;
}

// Tableau -> ETAT.equipements, en conservant les cases déjà cochées (même ligne = même uid)
function synchroniserEquipementsDepuisTableau() {
  var t = document.getElementById('equipmentTable');
  var anciens = {}; (ETAT.equipements || []).forEach(function (e) { anciens[e.uid] = e; });
  var nouveaux = [], change = false;
  for (var i = 1; i < t.rows.length; i++) {
    var r = t.rows[i], c = r.cells, uid = r.getAttribute('data-uid');
    var nom = c[0].children[0].value.trim(), pu = parseFloat(c[1].children[0].value), nombre = parseFloat(c[2].children[0].value);
    var temps = parseInt(c[3].children[0].value, 10);
    if (!nom || !(pu > 0) || !(nombre > 0) || !(temps > 0)) continue;
    var a = anciens[uid];
    if (a) {
      if (a.nom !== nom || a.tempsDeclare !== temps) {         // nom ou durée modifiés : nouvelle proposition d'heures
        a.heuresActives = null; a.cochageManuel = false; change = true;
      }
      if (a.pu !== pu || a.nombre !== nombre) change = true;
      a.nom = nom; a.pu = pu; a.nombre = nombre; a.tempsDeclare = temps;
      nouveaux.push(a);
    } else {
      nouveaux.push({ uid: uid, nom: nom, pu: pu, nombre: nombre, tempsDeclare: temps, heuresActives: null, cochageManuel: false });
      change = true;
    }
  }
  if (Object.keys(anciens).length !== nouveaux.length) change = true;
  ETAT.equipements = nouveaux;
  if (change) marquerARecalculer('La liste des appareils a changé.');
}

// ================================================================
//  NAVIGATION : boutons, étapes cliquables, retour du navigateur
// ================================================================
var NB_ETAPES = 6;
function allerEtape(n, opts) {
  opts = opts || {};
  if (ETAPE_COURANTE === 1 && document.getElementById('ecran-wizard').style.display !== 'none') synchroniserEquipementsDepuisTableau();
  if (!opts.sansControle) {
    if (n >= 2 && !passageVersEtape2Valide()) return;
    if (n >= 3 && (!ETAT.bilan || ETAT.aRecalculer)) {
      alert('⚠️ ' + (ETAT.aRecalculer ? (ETAT.motifRecalcul || 'Des données ont changé.') + ' ' : '') + 'Relancez le prédimensionnement à l\'étape 2.');
      n = 2;
    }
    if (n === 6 && !tousLesTempsAtteints()) { alert('⚠️ Complétez toutes les heures déclarées à l\'étape 2 avant de continuer.'); return; }
  } else if (n >= 2 && !getVilleSelectionnee() && !(ETAT.ville)) {
    n = 1;
  } else if (n >= 3 && (!ETAT.bilan || ETAT.aRecalculer)) {
    n = 2;
  }
  if (n >= 2 && ETAT.ville && !getVilleSelectionnee()) restaurerVille(ETAT.ville);

  ETAPE_COURANTE = n;
  ETAT.etapeMax = Math.max(ETAT.etapeMax || 1, n);
  for (var i = 1; i <= NB_ETAPES; i++) {
    var panel = document.getElementById('panel-' + i);
    if (panel) panel.style.display = (i === n) ? 'block' : 'none';
    var stepEl = document.querySelector('.w-step[data-step="' + i + '"]');
    if (stepEl) {
      stepEl.classList.remove('active', 'done', 'accessible');
      if (i === n) stepEl.classList.add('active'); else if (i < n) stepEl.classList.add('done');
      if (i <= ETAT.etapeMax) stepEl.classList.add('accessible');
      stepEl.setAttribute('aria-current', i === n ? 'step' : 'false');
    }
  }
  var lib = document.getElementById('etape-libelle');
  var etapeEl = document.querySelector('.w-step[data-step="' + n + '"]');
  if (lib) lib.textContent = 'Étape ' + n + ' sur ' + NB_ETAPES + (etapeEl ? ' — ' + (typeof texteFr === 'function' ? texteFr(etapeEl) : etapeEl.textContent).replace(/^\s*\d+\s*/, '') : '');
  if (n === 1) rafraichirApercusHeures();
  if (n === 2) construireBande24h();
  if (n === 3) construireTableauPanneaux();
  if (n === 4) construireTableauOnduleurs();
  if (n === 5) construireTableauBatteries();
  if (n === 6) afficherEtape6();
  if (!opts.sansHistorique) history.pushState({ ecran: 'wizard', projetId: ETAT.projetId, etape: n }, '');
  sauvegardeAuto('étape ' + n);   // « Suivant » / « Retour » = enregistrement
  window.scrollTo({ top: 0, behavior: 'smooth' });   // haut de page : barre du projet + étape visibles
}

// Étapes cliquables
document.querySelectorAll('.w-step').forEach(function (s) {
  s.setAttribute('role', 'button'); s.setAttribute('tabindex', '0');
  var aller = function () {
    var n = parseInt(s.getAttribute('data-step'), 10);
    if (n <= (ETAT.etapeMax || 1) || n === ETAPE_COURANTE + 1) allerEtape(n);
  };
  s.addEventListener('click', aller);
  s.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aller(); } });
});

// Bouton retour du navigateur / du téléphone
window.addEventListener('popstate', function (e) {
  var st = e.state;
  if (!utilisateurActuel()) { afficherEcranAuth(); return; }
  if (st && st.ecran === 'wizard' && st.projetId === ETAT.projetId && ETAT.projetId) {
    if (document.getElementById('ecran-wizard').style.display === 'none') {
      document.getElementById('ecran-dashboard').style.display = 'none';
      document.getElementById('ecran-wizard').style.display = 'block';
    }
    allerEtape(st.etape, { sansHistorique: true, sansControle: true });
  } else if (st && st.ecran === 'dashboard') {
    quitterVersTableauDeBord(st.section, true);
  } else {
    quitterVersTableauDeBord('accueil', true);
  }
});

function passageVersEtape2Valide() {
  var ville = getVilleSelectionnee();
  if (!ville) { alert('⚠️ Sélectionnez d\'abord une ville (Option 1 ou Option 2).'); return false; }
  if (!verifierEtape1() && !ETAT.equipements.length) { alert('⚠️ Ajoutez au moins un appareil complet (nom, puissance, nombre, temps d\'utilisation).'); return false; }
  var t = document.getElementById('equipmentTable');
  for (var i = 1; i < t.rows.length; i++) {
    var v = t.rows[i].cells[3].children[0].value;
    if (v && (parseFloat(v) !== parseInt(v, 10) || parseFloat(v) > 24 || parseFloat(v) < 1)) {
      alert('⚠️ Ligne ' + i + ' : le temps d\'utilisation doit être un nombre entier d\'heures entre 1 et 24 (le calcul fonctionne heure par heure).');
      return false;
    }
  }
  if (ETAT.IR !== ville.data.hsp && ETAT.bilan) marquerARecalculer('L\'irradiation a changé.');
  ETAT.IR = ville.data.hsp;
  ETAT.ville = { nom: ville.nom, data: ville.data, mode: ville.mode || 'pdf' };
  return true;
}

// ================================================================
//  ÉTAPE 2 : DEUX BANDES SÉPARÉES — Jour (06h-17h) / Nuit (18h-05h)
//  Les cases déjà cochées (automatiquement ou à la main) sont conservées.
// ================================================================
function construireBande24h() {
  var cont = document.getElementById('bande24h-container');
  cont.innerHTML = '';
  var hl = C.JOUR_DEBUT, hc = C.JOUR_FIN;
  ETAT.heureLever = hl; ETAT.heureCoucher = hc;
  var heuresJour = heuresJourListe();
  var heuresNuit = heuresNuitListe();

  function construireCases(listeHeures, idx) {
    return listeHeures.map(function (h) {
      return '<div class="bande24h-case"><label for="cb-' + idx + '-' + h + '">' + h + 'h</label>' +
        '<input type="checkbox" id="cb-' + idx + '-' + h + '" data-idx="' + idx + '" data-h="' + h + '" onchange="caseModifiee(' + idx + ')"></div>';
    }).join('');
  }

  ETAT.equipements.forEach(function (eq, idx) {
    if (cochageAReproposer(eq)) {
      var proposition = proposerCochage(eq.nom, eq.tempsDeclare, ETAT.typeModule || TYPE_MODULE_PAGE);
      eq.heuresActives = proposition ? proposition.heuresActives.slice() : new Array(24).fill(false);
      eq.cochageManuel = false;
      eq.profil = proposition ? proposition.profil : null;
      eq.regleCochage = proposition ? proposition.regle : null;
    }
    var coeffInfo = trouverCoeffDemarrage(eq.nom);
    var badge = coeffInfo ? ' <span style="color:#e65100;font-weight:700;">(inductif ×' + coeffInfo.coeff + ')</span>' : '';
    var bloc = document.createElement('div');
    bloc.className = 'bande24h-appareil';
    bloc.innerHTML =
      '<div class="bande24h-titre"><span>' + esc(eq.nom) + ' (' + esc(eq.pu) + ' W × ' + esc(eq.nombre) + ')' + badge + '</span>' +
      '<span class="bande24h-compteur" id="compteur-' + idx + '">0 / ' + eq.tempsDeclare + ' h déclarées</span></div>' +
      '<div class="bande24h-groupe bande24h-groupe-jour">' +
        '<div class="bande24h-soustitre">☀️ Heures de jour (' + hl + 'h - ' + hc + 'h)</div>' +
        '<div class="bande24h-grille" id="grille-jour-' + idx + '">' + construireCases(heuresJour, idx) + '</div>' +
      '</div>' +
      '<div class="bande24h-groupe bande24h-groupe-nuit">' +
        '<div class="bande24h-soustitre">🌙 Heures de nuit (' + (hc + 1) + 'h - ' + (hl === 0 ? 23 : hl - 1) + 'h)</div>' +
        '<div class="bande24h-grille" id="grille-nuit-' + idx + '">' + construireCases(heuresNuit, idx) + '</div>' +
      '</div>' +
      '<p class="w-hint note-cochage" id="note-cochage-' + idx + '"></p>';
    cont.appendChild(bloc);
    cont.querySelectorAll('input[data-idx="' + idx + '"]').forEach(function (cb) {
      cb.checked = !!eq.heuresActives[parseInt(cb.getAttribute('data-h'), 10)];
    });
    afficherNoteCochage(idx);
    majCompteurHeures(idx);
  });

  if (ETAT.bilan && !ETAT.aRecalculer) afficherPredim();
  else if (ETAT.bilan && ETAT.aRecalculer) {
    document.getElementById('predim-resultats').innerHTML = '<div class="w-alerte">⚠️ ' + esc(ETAT.motifRecalcul || 'Des données ont changé.') + ' Les résultats sont <strong>à recalculer</strong> : cliquez « Lancer le prédimensionnement ».</div>';
    document.getElementById('nav-vers-3').style.display = 'none';
  } else {
    document.getElementById('predim-resultats').innerHTML = '';
    document.getElementById('nav-vers-3').style.display = 'none';
  }
}

// RÈGLE : aucun appareil ne reste sans heures cochées. Le cochage automatique
// est (re)proposé quand les heures manquent, quand aucune case n'est cochée,
// ou quand le nombre de cases ne correspond plus au temps saisi (sans avoir
// été choisi à la main). Les choix faits à la main sont conservés.
function cochageAReproposer(eq) {
  var ha = eq.heuresActives;
  if (!Array.isArray(ha) || ha.length !== 24) return true;
  var n = ha.filter(Boolean).length;
  if (n === 0) return true;
  return !eq.cochageManuel && n !== parseInt(eq.tempsDeclare, 10);
}

function afficherNoteCochage(idx) {
  var eq = ETAT.equipements[idx], el = document.getElementById('note-cochage-' + idx);
  if (!el) return;
  if (eq.cochageManuel) el.textContent = '✋ Heures choisies par vous : ' + plagesLisibles(heuresDe(eq)) + '. Elles ne seront jamais modifiées automatiquement.';
  else if (eq.profil) el.textContent = '🕒 Proposition automatique « ' + eq.profil + ' » : ' + plagesLisibles(heuresDe(eq)) + '. ' + (eq.regleCochage || '') + ' Modifiable : cochez / décochez.';
  else el.textContent = '';
}

function caseModifiee(idx) {
  var eq = ETAT.equipements[idx];
  eq.cochageManuel = true;
  majCompteurHeures(idx);
  afficherNoteCochage(idx);
  marquerARecalculer('Les heures d\'utilisation ont changé.');
  if (ETAT.aRecalculer) {
    document.getElementById('predim-resultats').innerHTML = '<div class="w-alerte">⚠️ Les heures ont changé : résultats <strong>à recalculer</strong>.</div>';
    document.getElementById('nav-vers-3').style.display = 'none';
  }
  sauvegardeDifferee();
}

function majCompteurHeures(idx) {
  var eq = ETAT.equipements[idx];
  var boxes = document.querySelectorAll('input[data-idx="' + idx + '"]');
  var n = 0;
  boxes.forEach(function (b) {
    var h = parseInt(b.getAttribute('data-h'));
    eq.heuresActives[h] = b.checked;
    if (b.checked) n++;
  });
  var compteurEl = document.getElementById('compteur-' + idx);
  var atteint = n >= eq.tempsDeclare;
  compteurEl.textContent = n + ' / ' + eq.tempsDeclare + ' h déclarées';
  compteurEl.style.color = atteint ? '#2e7d32' : '#1565c0';
  // VERROUILLAGE : dès que le total déclaré est atteint, les cases non cochées se grisent
  boxes.forEach(function (b) { if (!b.checked) b.disabled = atteint; });
  var gJour = document.getElementById('grille-jour-' + idx);
  var gNuit = document.getElementById('grille-nuit-' + idx);
  if (gJour) gJour.classList.toggle('grille-verrouillee', atteint);
  if (gNuit) gNuit.classList.toggle('grille-verrouillee', atteint);
}

function tousLesTempsAtteints() {
  return ETAT.equipements.every(function (eq) {
    return (eq.heuresActives || []).filter(Boolean).length === eq.tempsDeclare;
  });
}

function lancerPredimensionnement() {
  if (!tousLesTempsAtteints()) {
    var manquants = ETAT.equipements.filter(function (eq) { return eq.heuresActives.filter(Boolean).length !== eq.tempsDeclare; });
    var detail = manquants.map(function (eq) {
      return eq.nom + ' : ' + eq.heuresActives.filter(Boolean).length + 'h cochées sur ' + eq.tempsDeclare + 'h déclarées';
    }).join(' · ');
    alert('⚠️ Complétez les heures avant de continuer :\n' + detail);
    return;
  }
  compterDimensionnement(calculerPredimensionnement);   // pack Étudiant : nombre limité, compté par le serveur
}

function calculerPredimensionnement() {
  ETAT.bilan = calculerBilanV10(ETAT.equipements, ETAT.heureLever, ETAT.heureCoucher);
  ETAT.Ej = calculerEnergieJournaliere(ETAT.bilan.E_total);
  ETAT.Pc = calculerPuissanceCrete(ETAT.Ej, ETAT.IR);
  ETAT.aRecalculer = false; ETAT.motifRecalcul = null;
  lancerRecommandation();
  afficherPredim();
  sauvegardeAuto('prédimensionnement');
}

function afficherPredim() {
  var b = ETAT.bilan;
  var html = '<table class="recap-table"><tr><th>Appareil</th><th>Temps</th><th>Jour(Wh)</th><th>Nuit(Wh)</th><th>PT(W)</th></tr>';
  b.lignes.forEach(function (l) {
    html += '<tr><td>' + esc(l.nom) + '</td><td>' + l.heures + 'h</td><td>' + l.E_jour.toFixed(0) + '</td><td>' + l.E_nuit.toFixed(0) + '</td><td>' + l.PT.toFixed(0) + '</td></tr>';
  });
  html += '<tr style="font-weight:700;background:#e3f2fd;"><td>TOTAL</td><td></td><td>' + b.E_jour_total.toFixed(0) + '</td><td>' + b.E_nuit_total.toFixed(0) + '</td><td>' + b.PT_total.toFixed(0) + '</td></tr></table>';
  html += '<table class="recap-table"><tr><td>Énergie journalière Ej</td><td><strong>' + ETAT.Ej.toFixed(1) + ' Wh</strong></td></tr>' +
    '<tr><td>Puissance crête Pc</td><td><strong>' + ETAT.Pc.toFixed(0) + ' Wc</strong></td></tr>' +
    '<tr><td>Irradiation utilisée</td><td><strong>' + ETAT.IR + ' kWh/m²/jour</strong> (' + (ETAT.ville && ETAT.ville.mode === 'api' ? 'Météo mondiale, NASA POWER' : 'PDF Afrique') + ')</td></tr></table>';
  html += htmlRecommandation();
  document.getElementById('predim-resultats').innerHTML = html;
  document.getElementById('nav-vers-3').style.display = 'flex';
}

// ================================================================
//  RECOMMANDATION AUTOMATIQUE après prédimensionnement
// ================================================================
function lancerRecommandation() {
  var reco = recommanderEquipements({
    Pc: ETAT.Pc, bilan: ETAT.bilan, joursAutonomie: parseFloat((document.getElementById('jours-autonomie') || {}).value) || ETAT.joursAuto || 1,
    panneaux: PANNEAUX_CATALOGUE, onduleurs: onduleursPourRecommandation(), batteries: BATTERIES_CATALOGUE
  });
  ETAT.recommandation = {
    panneauId: reco.panneau && reco.panneau.id, onduleurId: reco.onduleur && reco.onduleur.id, batterieId: reco.batterie && reco.batterie.id,
    NP: reco.arrangement && reco.arrangement.NP_final, Nb: reco.Nb, justifications: reco.justifications, alertes: reco.alertes
  };
  if (!ETAT.choixManuel) ETAT.choixManuel = { panneau: false, onduleur: false, batterie: false };
  if (reco.panneau && !ETAT.choixManuel.panneau) ETAT.panneauChoisi = reco.panneau;
  if (reco.onduleur && !ETAT.choixManuel.onduleur) ETAT.onduleurChoisi = reco.onduleur;
  if (reco.batterie && !ETAT.choixManuel.batterie) ETAT.batterieChoisie = reco.batterie;
}

function htmlRecommandation() {
  var r = ETAT.recommandation;
  if (!r) return '';
  var h = '<div class="w-alerte" style="background:#e8f5e9;border-color:#2e7d32;color:#1b5e20;"><strong>✨ Recommandation automatique</strong> (pré-sélectionnée, modifiable aux étapes suivantes)<ul>' +
    r.justifications.map(function (j) { return '<li>' + esc(j) + '</li>'; }).join('') + '</ul></div>';
  if (r.alertes.length) h += '<div class="w-alerte"><ul>' + r.alertes.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div>';
  return h;
}

function estRecommande(categorie, id) {
  var r = ETAT.recommandation;
  if (!r) return false;
  return (categorie === 'panneau' && r.panneauId === id) || (categorie === 'onduleur' && r.onduleurId === id) || (categorie === 'batterie' && r.batterieId === id);
}
function badgeReco(categorie, id) { return estRecommande(categorie, id) ? ' <span style="color:#2e7d32;font-weight:700;">★ Recommandé</span>' : ''; }

// Retrouve l'objet du catalogue (après rechargement, l'état contient une copie)
function retrouverDansCatalogue(liste, obj) {
  if (!obj) return null;
  return liste.find(function (x) { return x.id === obj.id; }) || obj;
}

// ================================================================
//  ÉTAPE 3 : PANNEAUX
// ================================================================
function construireTableauPanneaux() {
  ETAT.panneauChoisi = retrouverDansCatalogue(PANNEAUX_CATALOGUE, ETAT.panneauChoisi) || PANNEAUX_CATALOGUE[0];
  if (ETAT.recommandation && ETAT.recommandation.justifications.length) {
    var jp = ETAT.recommandation.justifications.filter(function (j) { return j.indexOf('Panneau') === 0 || j.indexOf('Onduleur') === 0 && j.indexOf('panneau') > -1; });
    var zr = document.getElementById('reco-panneaux');
    if (!zr) { zr = document.createElement('div'); zr.id = 'reco-panneaux'; document.getElementById('tableau-panneaux').parentNode.insertBefore(zr, document.getElementById('tableau-panneaux')); }
    zr.innerHTML = jp.length ? '<p class="w-hint">✨ ' + jp.map(esc).join('<br>✨ ') + '</p>' : '';
  }
  var html = '<table class="w-table"><tr><th></th><th>Fabricant</th><th>Modèle</th><th>Puissance</th><th>VOC</th><th>Icc</th><th>Source</th></tr>';
  PANNEAUX_CATALOGUE.forEach(function (p) {
    var checked = ETAT.panneauChoisi.id === p.id ? 'checked' : '';
    html += '<tr class="' + (checked ? 'selected' : '') + '"><td><input type="radio" name="panneauChoix" aria-label="Choisir ' + esc(p.modele) + '" ' + checked + ' onchange="choisirPanneau(\'' + esc(p.id) + '\')"></td>' +
      '<td>' + esc(p.fabricant) + badgeReco('panneau', p.id) + '</td><td>' + esc(p.modele) + '</td><td>' + esc(p.puissance) + ' W</td><td>' + esc(p.voc) + '</td><td>' + esc(p.icc) + '</td><td class="w-hint">' + esc(p.source) + '</td></tr>';
  });
  html += '</table>';
  document.getElementById('tableau-panneaux').innerHTML = html;
  if (ETAT.Pc) calculerNbPanneauxUI(true);   // calcul automatique avec le choix pré-sélectionné
}

function choisirPanneau(id) {
  ETAT.panneauChoisi = PANNEAUX_CATALOGUE.find(function (x) { return x.id === id; });
  ETAT.choixManuel.panneau = true;
  ETAT.resultatFinal = null;
  if (ETAT.Pc) calculerNbPanneauxUI(true);
}

function calculerNbPanneauxUI(silencieux) {
  if (!ETAT.panneauChoisi) { if (!silencieux) alert('Sélectionnez un panneau.'); return; }
  var champ = parseFloat(document.getElementById('vmax-mppt').value) || 150;
  ETAT.VmaxMPPT = champ;
  var VocMax = limiteVocOnduleur(ETAT.onduleurChoisi, champ);
  var opt = calculerNombrePanneauxOptimise(ETAT.Pc, ETAT.panneauChoisi.voc, VocMax, optionsMppt(ETAT.panneauChoisi, ETAT.onduleurChoisi))(ETAT.panneauChoisi.puissance);
  ETAT.NP = opt.NP_final; ETAT.Ns = opt.Ns; ETAT.N = opt.N; ETAT.V_string = opt.V_string;
  ETAT.Vsys = tensionSysteme(ETAT.Pc);

  var origine = (ETAT.onduleurChoisi && ETAT.onduleurChoisi.vocMax) ? 'Voc max de l\'onduleur ' + ETAT.onduleurChoisi.modele : 'tension max saisie ci-dessus';
  var note = '<p class="w-hint">Règle : NP × Voc comparé à la ' + esc(origine) + ' (' + VocMax + ' V). ' + esc(opt.motif) + '</p>';
  var avert = (opt.avertissements || []).map(function (a) { return '<p class="w-alerte">⚠️ ' + esc(a) + '</p>'; }).join('');
  if (!opt.possible) avert = '<p class="w-alerte">❌ ' + esc(opt.motif) + (opt.avertissements && opt.avertissements[0] ? ' ' + esc(opt.avertissements[0]) : '') + '</p>';
  document.getElementById('resultat-panneaux').innerHTML = note + avert +
    '<table class="recap-table">' +
    '<tr><td>Nombre total de panneaux</td><td><strong>' + ETAT.NP + '</strong>' + (opt.NP_final !== opt.NP_calcule ? ' (calculé : ' + opt.NP_calcule + ')' : '') + '</td></tr>' +
    '<tr><td>Arrangement</td><td><strong>' + ETAT.Ns + ' en série × ' + ETAT.N + ' en parallèle</strong></td></tr>' +
    '<tr><td>Tension d\'une série</td><td><strong>' + ETAT.V_string + ' V</strong></td></tr>' +
    '<tr><td>Puissance installée</td><td><strong>' + ((ETAT.NP * ETAT.panneauChoisi.puissance) / 1000).toFixed(2) + ' kWc</strong></td></tr>' +
    '<tr><td>Tension du système</td><td><strong>' + ETAT.Vsys + ' V</strong></td></tr></table>';
  document.getElementById('btn-vers-4').disabled = !opt.possible;
  if (!silencieux) sauvegardeAuto('panneaux');
}

function viderChamps(ids) {
  ids.forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === 'SELECT') el.selectedIndex = 0;
    else el.value = '';
  });
}

function ouvrirAjoutPanneau() {
  viderChamps(['np-fabricant','np-modele','np-puissance','np-voc','np-icc','np-vmp','np-imp']);
  document.getElementById('modal-ajout-panneau').style.display = 'flex';
}
function fermerModal(id) { document.getElementById(id).style.display = 'none'; }
function photoPanneau(input) {
  lireFicheParPhoto(input, 'panneau', function (d) {
    document.getElementById('np-fabricant').value = d.fabricant || '';
    document.getElementById('np-modele').value = d.modele || '';
    document.getElementById('np-puissance').value = d.puissance || '';
    document.getElementById('np-voc').value = d.voc || '';
    document.getElementById('np-icc').value = d.icc || '';
    document.getElementById('np-vmp').value = d.vmp || '';
    document.getElementById('np-imp').value = d.imp || '';
  }, function (msg) { alert(msg); });
}
function validerAjoutPanneau() {
  var p = {
    fabricant: document.getElementById('np-fabricant').value, modele: document.getElementById('np-modele').value,
    puissance: parseFloat(document.getElementById('np-puissance').value), voc: parseFloat(document.getElementById('np-voc').value),
    icc: parseFloat(document.getElementById('np-icc').value), vmp: parseFloat(document.getElementById('np-vmp').value),
    imp: parseFloat(document.getElementById('np-imp').value), annee: new Date().getFullYear()
  };
  if (!p.fabricant || !p.puissance || !p.voc) { alert('Renseignez au moins fabricant, puissance et Voc.'); return; }
  sauvegarderComposantPartage('panneaux', p, PANNEAUX_CATALOGUE, function (saved) {
    ETAT.panneauChoisi = saved; ETAT.choixManuel.panneau = true;
    fermerModal('modal-ajout-panneau');
    construireTableauPanneaux();
  });
}

// ================================================================
//  ÉTAPE 4 : ONDULEURS (liste filtrable, mise en parallèle, contrôle)
// ================================================================
function filtreOnduleurs() {
  var q = ((document.getElementById('filtre-onduleur') || {}).value || '').toLowerCase().trim();
  var type = (document.getElementById('filtre-type-onduleur') || {}).value || '';
  var adaptes = (document.getElementById('filtre-adaptes') || {}).checked;
  var Pconv = ETAT.bilan ? calculerPuissanceConvertisseur(ETAT.bilan.P_pointe_max).normalise : 0;
  return ONDULEURS_CATALOGUE.filter(function (o) {
    if (q && (o.fabricant + ' ' + o.modele).toLowerCase().indexOf(q) === -1) return false;
    if (type && (o.type || '').toLowerCase().indexOf(type) === -1) return false;
    if (adaptes && !(o.tensionBatMin <= ETAT.Vsys && ETAT.Vsys <= o.tensionBatMax && o.puissanceNominale >= Pconv)) return false;
    return true;
  });
}

function construireTableauOnduleurs() {
  ETAT.onduleurChoisi = retrouverDansCatalogue(ONDULEURS_CATALOGUE, ETAT.onduleurChoisi) || ONDULEURS_CATALOGUE[0];
  if (ETAT.onduleurChoisi && ETAT.onduleurChoisi.parallele && !ONDULEURS_CATALOGUE.some(function (o) { return o.id === ETAT.onduleurChoisi.id; })) ONDULEURS_CATALOGUE.push(ETAT.onduleurChoisi);
  var liste = filtreOnduleurs();
  if (liste.indexOf(ETAT.onduleurChoisi) === -1) liste.unshift(ETAT.onduleurChoisi);
  var html = '<table class="w-table"><tr><th></th><th>Fabricant</th><th>Modèle</th><th>Type</th><th>P. nominale</th><th>Batterie</th><th>Voc max PV</th><th>MPPT</th><th>Sortie</th></tr>';
  liste.forEach(function (o) {
    var checked = ETAT.onduleurChoisi.id === o.id ? 'checked' : '';
    html += '<tr class="' + (checked ? 'selected' : '') + '" title="' + esc((o.source || '') + (o.note ? ' — ' + o.note : '')) + '"><td><input type="radio" name="onduleurChoix" aria-label="Choisir ' + esc(o.modele) + '" ' + checked + ' onchange="choisirOnduleur(\'' + esc(o.id) + '\')"></td>' +
      '<td>' + esc(o.fabricant) + badgeReco('onduleur', o.id) + '</td><td>' + esc(o.modele) + (o.note ? ' <span class="w-hint">ⓘ</span>' : '') + '</td><td class="w-hint">' + esc(o.type || '') + (o.frequence ? '<br>' + esc(o.frequence) : '') + '</td>' +
      '<td>' + esc(o.puissanceNominale) + ' W</td>' +
      '<td>' + esc(o.tensionBatMin) + (o.tensionBatMax !== o.tensionBatMin ? '-' + esc(o.tensionBatMax) : '') + ' V</td><td>' + (o.vocMax || '—') + ' V</td><td>' + (o.mpptMin ? esc(o.mpptMin) + '-' + esc(o.mpptMax) + ' V' + (o.nbMppt ? ' (' + esc(o.nbMppt) + ')' : '') : '—') + '</td>' +
      '<td class="w-hint">' + esc(o.tensionSortie || '') + '</td></tr>';
  });
  html += '</table>';
  if (!liste.length) html = '<p class="w-hint">Aucun onduleur ne correspond au filtre.</p>';
  document.getElementById('tableau-onduleurs').innerHTML = html + htmlSuggestionsParallele() + htmlOnduleursReseau();
  verifierCompatibiliteUI();
}

// Forte puissance : n onduleurs identiques en parallèle (si le fabricant l'autorise)
function suggestionsParallele() {
  if (!ETAT.bilan) return [];
  var Pconv = calculerPuissanceConvertisseur(ETAT.bilan.P_pointe_max).normalise;
  var seulOk = ONDULEURS_CATALOGUE.some(function (o) { return !o.parallele && o.vocMax && o.tensionBatMin <= ETAT.Vsys && ETAT.Vsys <= o.tensionBatMax && o.puissanceNominale >= Pconv; });
  if (seulOk) return [];
  var s = [];
  ONDULEURS_CATALOGUE.forEach(function (o) {
    if (o.parallele || !(o.paralleleMax > 1) || !(o.tensionBatMin <= ETAT.Vsys && ETAT.Vsys <= o.tensionBatMax)) return;
    var n = Math.ceil(Pconv / o.puissanceNominale);
    if (n >= 2 && n <= o.paralleleMax) s.push({ base: o, n: n, total: n * o.puissanceNominale });
  });
  return s.sort(function (a, b) { return (a.total - b.total) || (a.n - b.n); }).slice(0, 5);
}

function htmlSuggestionsParallele() {
  var s = suggestionsParallele();
  if (!s.length) return '';
  var Pconv = calculerPuissanceConvertisseur(ETAT.bilan.P_pointe_max).normalise;
  return '<div class="w-alerte bloc-parallele"><strong>⚡ Aucun onduleur seul ne couvre ' + Pconv + ' W à ' + ETAT.Vsys + ' V.</strong> Mise en parallèle d\'onduleurs identiques (autorisée par le fabricant) :<ul>' +
    s.map(function (x) {
      return '<li>' + x.n + ' × ' + esc(x.base.fabricant + ' ' + x.base.modele) + ' = ' + x.total + ' W (jusqu\'à ' + x.base.paralleleMax + ' unités) ' +
        '<button type="button" class="petit-btn" onclick="choisirParallele(\'' + esc(x.base.id) + '\',' + x.n + ')">Choisir</button></li>';
    }).join('') + '</ul><p class="w-hint">Chaque unité reçoit sa part du champ PV et reste soumise aux limites de sa fiche. Configuration à faire valider par l\'installateur. Les formules du moteur ne changent pas : seule la puissance totale de l\'ensemble est utilisée.</p></div>';
}

function choisirParallele(idBase, n) {
  var o = ONDULEURS_CATALOGUE.find(function (x) { return x.id === idBase; });
  if (!o) return;
  var id = 'par-' + idBase + '-' + n;
  var p = ONDULEURS_CATALOGUE.find(function (x) { return x.id === id; });
  if (!p) {
    p = Object.assign({}, o, {
      id: id, modele: n + ' × ' + o.modele + ' (parallèle)', puissanceNominale: n * o.puissanceNominale,
      puissanceCrete: o.puissanceCrete ? n * o.puissanceCrete : undefined, nbMppt: o.nbMppt ? n * o.nbMppt : undefined,
      imppMax: o.imppMax ? n * o.imppMax : undefined, puissancePVMax: o.puissancePVMax ? n * o.puissancePVMax : undefined,
      parallele: { base: o.id, n: n }, note: n + ' unités ' + o.modele + ' en parallèle (max ' + o.paralleleMax + ' selon le fabricant).'
    });
    ONDULEURS_CATALOGUE.push(p);
  }
  choisirOnduleur(id);
  construireTableauOnduleurs();
}

function htmlOnduleursReseau() {
  if (typeof ONDULEURS_RESEAU_CATALOGUE === 'undefined' || !ONDULEURS_RESEAU_CATALOGUE.length) return '';
  return '<details class="onduleurs-reseau"><summary>Onduleurs réseau (on-grid) sans batterie — ' + ONDULEURS_RESEAU_CATALOGUE.length + ' modèles, non compatibles avec une installation à batteries</summary>' +
    '<table class="w-table"><tr><th>Modèle</th><th>Phases / sortie</th><th>P. nominale</th><th>Voc max PV</th><th>MPPT</th><th>Démarrage</th><th>Courant / Isc</th></tr>' +
    ONDULEURS_RESEAU_CATALOGUE.map(function (o) {
      return '<tr class="ligne-inactive" title="' + esc(o.source + (o.note ? ' — ' + o.note : '')) + '"><td>' + esc(o.fabricant + ' ' + o.modele) + '</td><td>' + esc(o.phases + ', ' + o.tensionSortie) + '</td><td>' + o.puissanceNominale + ' W</td>' +
        '<td>' + o.vocMax + ' V</td><td>' + o.mpptMin + '-' + o.mpptMax + ' V (' + esc(o.nbMppt || '?') + ')</td><td>' + o.tensionDemarrage + ' V</td><td>' + esc((o.imppMaxTexte || '—') + ' / ' + (o.iscTexte || '—')) + '</td></tr>';
    }).join('') + '</table></details>';
}

function choisirOnduleur(id) {
  ETAT.onduleurChoisi = ONDULEURS_CATALOGUE.find(function (o) { return o.id === id; });
  ETAT.choixManuel.onduleur = true;
  ETAT.resultatFinal = null;
  if (ETAT.Pc && ETAT.panneauChoisi) calculerNbPanneauxUI(true);   // l'arrangement dépend de la tension de l'onduleur
  verifierCompatibiliteUI();
  sauvegardeDifferee();
}

function verifierCompatibiliteUI() {
  if (!ETAT.onduleurChoisi || !ETAT.NP) { document.getElementById('resultat-compat').innerHTML = ''; return; }
  var Pconv = calculerPuissanceConvertisseur(ETAT.bilan.P_pointe_max);
  var compat = verifierCompatibiliteOnduleur(ETAT.onduleurChoisi, ETAT.Vsys, ETAT.V_string, ETAT.N * ETAT.panneauChoisi.icc, Pconv.normalise);
  var notesMppt = '';
  var optArr = calculerNombrePanneauxOptimise(ETAT.Pc, ETAT.panneauChoisi.voc, limiteVocOnduleur(ETAT.onduleurChoisi, ETAT.VmaxMPPT), optionsMppt(ETAT.panneauChoisi, ETAT.onduleurChoisi))(ETAT.panneauChoisi.puissance);
  (optArr.avertissements || []).forEach(function (a) {
    if (a.indexOf('hors de la plage') > -1) { compat.alertes.push(a); compat.compatible = false; }
    else notesMppt += '<p class="w-hint">ℹ️ ' + esc(a) + '</p>';
  });
  if (ETAT.onduleurChoisi.note) notesMppt += '<p class="w-hint">ⓘ ' + esc(ETAT.onduleurChoisi.note) + '</p>';
  var html = compat.compatible
    ? '<div class="w-alerte" style="background:#e8f5e9;border-color:#2e7d32;color:#1b5e20;">✅ Compatible avec vos panneaux et batteries.</div>'
    : '<div class="w-alerte">❌ Incompatibilité détectée :<ul>' + compat.alertes.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div>';
  document.getElementById('resultat-compat').innerHTML = html + notesMppt;
  document.getElementById('btn-vers-5').disabled = !compat.compatible;
}

function ouvrirAjoutOnduleur() {
  viderChamps(['no-fabricant','no-modele','no-pnom','no-vbatmin','no-vbatmax','no-vocmax','no-mpptmin','no-mpptmax','no-imppmax']);
  var sel = document.getElementById('no-modele-connu');
  if (sel) {
    sel.innerHTML = '<option value="">— Choisir un modèle du catalogue de référence (recommandé) —</option>' +
      ONDULEURS_CATALOGUE.filter(function (o) { return !o.parallele; }).map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.fabricant + ' ' + o.modele + ' — ' + o.puissanceNominale + ' W') + '</option>'; }).join('');
  }
  document.getElementById('modal-ajout-onduleur').style.display = 'flex';
}
function choisirModeleConnu(id) {
  if (!id) return;
  fermerModal('modal-ajout-onduleur');
  choisirOnduleur(id);
  construireTableauOnduleurs();
}
function photoOnduleur(input) {
  lireFicheParPhoto(input, 'onduleur', function (d) {
    document.getElementById('no-fabricant').value = d.fabricant || '';
    document.getElementById('no-modele').value = d.modele || '';
    document.getElementById('no-pnom').value = d.puissanceNominale || '';
    document.getElementById('no-vbatmin').value = d.tensionBatMin || '';
    document.getElementById('no-vbatmax').value = d.tensionBatMax || '';
    document.getElementById('no-vocmax').value = d.vocMax || '';
    document.getElementById('no-mpptmin').value = d.mpptMin || '';
    document.getElementById('no-mpptmax').value = d.mpptMax || '';
    document.getElementById('no-imppmax').value = d.imppMax || '';
  }, function (msg) { alert(msg); });
}
function validerAjoutOnduleur() {
  var o = {
    fabricant: document.getElementById('no-fabricant').value, modele: document.getElementById('no-modele').value,
    puissanceNominale: parseFloat(document.getElementById('no-pnom').value),
    puissanceCrete: parseFloat(document.getElementById('no-pnom').value) * 2,
    tensionBatMin: parseFloat(document.getElementById('no-vbatmin').value), tensionBatMax: parseFloat(document.getElementById('no-vbatmax').value),
    vocMax: parseFloat(document.getElementById('no-vocmax').value) || null,
    mpptMin: parseFloat(document.getElementById('no-mpptmin').value) || null, mpptMax: parseFloat(document.getElementById('no-mpptmax').value) || null,
    imppMax: parseFloat(document.getElementById('no-imppmax').value) || null, type: 'Personnalisé'
  };
  if (!o.fabricant || !o.puissanceNominale) { alert('Renseignez au moins fabricant et puissance nominale.'); return; }
  sauvegarderComposantPartage('onduleurs', o, ONDULEURS_CATALOGUE, function (saved) {
    ETAT.onduleurChoisi = saved; ETAT.choixManuel.onduleur = true;
    fermerModal('modal-ajout-onduleur');
    construireTableauOnduleurs();
  });
}

// ================================================================
//  ÉTAPE 5 : BATTERIES (+ stockage/Is + boucle d'optimisation)
// ================================================================
function construireTableauBatteries() {
  ETAT.batterieChoisie = retrouverDansCatalogue(BATTERIES_CATALOGUE, ETAT.batterieChoisie) || BATTERIES_CATALOGUE.find(function (b) { return b.type === 'Lithium-LiFePO4'; });
  var html = '<table class="w-table"><tr><th></th><th>Fabricant</th><th>Modèle</th><th>Type</th><th>Tension</th><th>Capacité</th></tr>';
  BATTERIES_CATALOGUE.forEach(function (b) {
    var checked = ETAT.batterieChoisie.id === b.id ? 'checked' : '';
    html += '<tr class="' + (checked ? 'selected' : '') + '"><td><input type="radio" name="batterieChoix" aria-label="Choisir ' + esc(b.modele) + '" ' + checked + ' onchange="choisirBatterie(\'' + esc(b.id) + '\')"></td>' +
      '<td>' + esc(b.fabricant) + badgeReco('batterie', b.id) + '</td><td>' + esc(b.modele) + '</td><td>' + esc(b.type) + '</td><td>' + esc(b.tension) + ' V</td><td>' + esc(b.capaciteAh) + ' Ah / ' + esc(b.capaciteWh) + ' Wh</td></tr>';
  });
  html += '</table>';
  document.getElementById('tableau-batteries').innerHTML = html;
  if (ETAT.bilan) calculerNbBatteriesUI(true);   // calcul automatique avec le choix pré-sélectionné
}
function choisirBatterie(id) {
  ETAT.batterieChoisie = BATTERIES_CATALOGUE.find(function (b) { return b.id === id; });
  ETAT.choixManuel.batterie = true;
  ETAT.resultatFinal = null;
  if (ETAT.bilan) calculerNbBatteriesUI(true);
  sauvegardeDifferee();
}

function ouvrirAjoutBatterie() {
  viderChamps(['nb-fabricant','nb-modele','nb-type','nb-tension','nb-ah','nb-wh']);
  document.getElementById('modal-ajout-batterie').style.display = 'flex';
}
function photoBatterie(input) {
  lireFicheParPhoto(input, 'batterie', function (d) {
    document.getElementById('nb-fabricant').value = d.fabricant || '';
    document.getElementById('nb-modele').value = d.modele || '';
    document.getElementById('nb-type').value = d.type || 'Lithium-LiFePO4';
    document.getElementById('nb-tension').value = d.tension || '';
    document.getElementById('nb-ah').value = d.capaciteAh || '';
    document.getElementById('nb-wh').value = d.capaciteWh || '';
  }, function (msg) { alert(msg); });
}
function validerAjoutBatterie() {
  var b = {
    fabricant: document.getElementById('nb-fabricant').value, modele: document.getElementById('nb-modele').value,
    type: document.getElementById('nb-type').value, tension: parseFloat(document.getElementById('nb-tension').value),
    capaciteAh: parseFloat(document.getElementById('nb-ah').value), capaciteWh: parseFloat(document.getElementById('nb-wh').value),
    dod: TD_BATTERIE[document.getElementById('nb-type').value] || 0.8, cycles: 4000
  };
  if (!b.fabricant || !b.tension || !b.capaciteAh) { alert('Renseignez au moins fabricant, tension et capacité.'); return; }
  sauvegarderComposantPartage('batteries', b, BATTERIES_CATALOGUE, function (saved) {
    ETAT.batterieChoisie = saved; ETAT.choixManuel.batterie = true;
    fermerModal('modal-ajout-batterie');
    construireTableauBatteries();
  });
}

function calculerNbBatteriesUI(silencieux) {
  if (!ETAT.batterieChoisie) { if (!silencieux) alert('Sélectionnez une batterie.'); return; }
  ETAT.joursAuto = parseFloat(document.getElementById('jours-autonomie').value) || 1;

  var stockage = calculerBesoinStockage(ETAT.bilan.E_jour_total, ETAT.bilan.E_nuit_total);
  var Is = calculerIndiceStockage(ETAT.bilan.E_nuit_total, ETAT.bilan.E_total);
  var TD = TD_BATTERIE[ETAT.batterieChoisie.type] || 0.8;
  var Cb = calculerCapaciteBatterie(stockage.avecMarge, ETAT.joursAuto, ETAT.Vsys, TD);
  var Nb0 = calculerNombreBatteries(Cb, ETAT.batterieChoisie.capaciteAh);
  var optim = optimiserNombreBatteries(Nb0, ETAT.batterieChoisie.capaciteAh, stockage.avecMarge * ETAT.joursAuto, ETAT.Vsys, TD);

  ETAT.Cb = Cb; ETAT.Nb = optim.Nb_final; ETAT.Is = Is; ETAT.stockage = stockage; ETAT.optimBatteries = optim;

  var jaugeIs = Math.round(Is * 100);
  var noteOptim = optim.Nb_final < optim.Nb_avant_optimisation
    ? '<p class="w-alerte" style="background:#e8f5e9;border-color:#2e7d32;color:#1b5e20;">✅ Optimisation : ' + optim.Nb_avant_optimisation + ' → ' + optim.Nb_final + ' batteries (écart ≤10% conservé, économie pour le client).</p>'
    : '<p class="w-hint">Aucune réduction possible sans dépasser 10% d\'écart avec le besoin réel.</p>';

  document.getElementById('resultat-batteries').innerHTML =
    '<div class="jauge-is"><div class="jauge-is-label">Indice de stockage (Is) : <strong>' + Is + '</strong></div>' +
    '<div class="jauge-is-barre"><div class="jauge-is-remplissage" style="width:' + jaugeIs + '%"></div></div></div>' +
    '<table class="recap-table">' +
    '<tr><td>Énergie à stocker (30%×jour + nuit, +10%)</td><td><strong>' + stockage.avecMarge.toFixed(0) + ' Wh</strong></td></tr>' +
    '<tr><td>Capacité batterie calculée (Cb)</td><td><strong>' + Cb.toFixed(1) + ' Ah</strong></td></tr>' +
    '<tr><td>Nombre de batteries (avant optimisation)</td><td>' + Nb0 + '</td></tr>' +
    '<tr><td>Nombre de batteries retenu</td><td><strong>' + ETAT.Nb + ' × ' + esc(ETAT.batterieChoisie.capaciteAh) + ' Ah</strong></td></tr></table>' +
    noteOptim;
  document.getElementById('btn-vers-6').disabled = false;
  if (!silencieux) sauvegardeAuto('batteries');
}

// ================================================================
//  ÉTAPE 6 : VALIDATION
// ================================================================
function afficherEtape6() {
  preparerEtape6();
  if (ETAT.resultatFinal && ETAT.sectionsRapport && ETAT.contexteRapport) afficherRapport();
}

function onLogoChange(e) {
  var f = e.target.files[0]; if (!f) return;
  if (f.size > 400 * 1024) { alert('Logo trop lourd (400 Ko maximum) : réduisez l\'image.'); e.target.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function (ev) {
    ETAT.logoDataUrl = ev.target.result;
    document.getElementById('logo-apercu').innerHTML = '<img src="' + esc(ev.target.result) + '" style="max-height:70px;margin-top:8px;border-radius:8px;" alt="logo">';
    sauvegardeDifferee();
  };
  reader.readAsDataURL(f);
}

function validerEtLancerAnalyseIA() {
  ETAT.nomEntreprise = (document.getElementById('nom-entreprise').value || '').trim();
  lireOptionsRapport();
  var ia = document.getElementById('ia-results');
  ia.innerHTML = '<div class="ia-loading">⚡ PULSAR-AI assemble votre dossier...</div>';
  ia.scrollIntoView({ behavior: 'smooth' });

  setTimeout(function () {
    var input = {
      equipements: ETAT.equipements, IR: ETAT.IR, joursAutonomie: ETAT.joursAuto,
      heureLever: ETAT.heureLever, heureCoucher: ETAT.heureCoucher,
      panneau: ETAT.panneauChoisi, Vmax_MPPT: ETAT.VmaxMPPT,
      batterie: { type: ETAT.batterieChoisie.type, capacite: ETAT.batterieChoisie.capaciteAh },
      onduleur: ETAT.onduleurChoisi, L1: 30, L2: 1, L3: 30
    };
    var r = calculDimensionnementComplet(input);
    ETAT.resultatFinal = r;

    var ville = getVilleSelectionnee();
    var contexte = {
      nomModule: ETAT.projetNom, ville: ville ? { nom: ville.nom } : null,
      marque: { nom: ETAT.nomEntreprise, logoDataUrl: ETAT.logoDataUrl }, prefixeRef: 'PEG', reference: ETAT.projetReference
    };
    ETAT.sectionsRapport = construireSectionsRapport(r, contexte);
    ETAT.contexteRapport = contexte;
    ETAT.optionsRapport.auteur = estEtudiant() ? 'etudiant' : 'professionnel';
    enregistrerProfilPro();
    afficherRapport();
    sauvegardeAuto('validation');
  }, 500);
}

function afficherRapport() {
  var r = ETAT.resultatFinal;
  var ia = document.getElementById('ia-results');
  var contexte = contexteDuPack(), html = rendreRapportHTML(sectionsDuPack(), contexte);
  ia.innerHTML = contexte.marque && contexte.marque.nom ? html : nomOfficiel(html);
  habillerRapport(ia);
  var ville = ETAT.ville;
  setTimeout(function () {
    dessiner3DBlocs('rapport-3d', {
      Ns: r.Ns, N: r.N, inclinaisonDeg: (ville && ville.data && ville.data.inclinaison) || 8,
      kWc: ((r.NP * r.panneau.puissance) / 1000).toFixed(2), ville: { nom: (ville && ville.nom) || '' }
    });
  }, 250);
  document.getElementById('btn-pdf').style.display = 'inline-block';
  afficherDevis();
}

function genererPDF() {
  if (!ETAT.sectionsRapport) { alert('Lancez d\'abord l\'analyse IA.'); return; }
  var b = document.getElementById('btn-pdf');
  b.disabled = true;
  genererPDFDepuisSections(sectionsDuPack(), contexteDuPack(), ETAT.resultatFinal)
    .catch(function (e) { console.error(e); alert('Le PDF n\'a pas pu être créé. Vérifiez votre connexion internet puis réessayez.'); })
    .then(function () { b.disabled = false; });
}
