// ================================================================
//  PULSAR ECO GROUP — COMPTES, PROJETS ET HISTORIQUE (backend Supabase)
//  Base PostgreSQL + authentification + sécurité par ligne (RLS) :
//  chaque utilisateur ne voit et ne modifie QUE ses propres projets,
//  contrôlé par le serveur (voir supabase/migrations/).
//
//  Tant que les 2 valeurs ci-dessous ne sont pas renseignées, le site
//  fonctionne en « mode démonstration local » (données dans le
//  navigateur uniquement) pour pouvoir tester le parcours.
// ================================================================

// ⚠️ REMPLACE ICI PAR TA VRAIE CLÉ AVANT DE REDÉPLOYER — URL du projet Supabase
//    (Supabase > Project Settings > API > Project URL)
var SUPABASE_URL = 'https://fjqtbbewujvauboznowv.supabase.co';

// ⚠️ REMPLACE ICI PAR TA VRAIE CLÉ AVANT DE REDÉPLOYER — clé « anon public » Supabase
//    (Supabase > Project Settings > API > Project API keys > anon public).
//    Ne JAMAIS mettre ici la clé « service_role » (secrète).
var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZqcXRiYmV3dWp2YXVib3pub3d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5ODMxODgsImV4cCI6MjExMTU1OTE4OH0.ZrEj_EeChyfBzKhNu6TAABmPPy92jrRKKBZ8CTUltVs';

// Ancienne configuration Firebase : n'est plus utilisée par le site (remplacée par Supabase).
// Les vraies valeurs ont été retirées. ⚠️ À remplir UNIQUEMENT si vous réactivez Firebase :
// var firebaseConfig = {
//   apiKey: "FIREBASE_API_KEY_A_REMPLACER",                 // ⚠️ REMPLACE ICI PAR TA VRAIE CLÉ
//   authDomain: "FIREBASE_PROJET_A_REMPLACER.firebaseapp.com",
//   projectId: "FIREBASE_PROJET_A_REMPLACER",
//   storageBucket: "FIREBASE_PROJET_A_REMPLACER.firebasestorage.app",
//   messagingSenderId: "FIREBASE_SENDER_ID_A_REMPLACER",
//   appId: "FIREBASE_APP_ID_A_REMPLACER"
// };

var _sb = null, _utilisateur = null, _modeLocal = false;

function cleRenseignee(v) { return v && v.indexOf('A_REMPLACER') === -1; }

function initBackend() {
  if (cleRenseignee(SUPABASE_URL) && cleRenseignee(SUPABASE_ANON_KEY) && window.supabase && window.supabase.createClient) {
    _sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      // lock : verrou simple (sans « navigator.locks ») — évite le blocage de la
      // connexion après plusieurs clics rapides, connu avec le verrou par défaut.
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
        lock: function (nom, delai, fn) { return fn(); } }
    });
    _modeLocal = false;
  } else if (cleRenseignee(SUPABASE_URL) && cleRenseignee(SUPABASE_ANON_KEY)) {
    // Bibliothèque Supabase non chargée (réseau, bloqueur) : jamais de repli sur le mode démonstration
    _modeLocal = false;
    console.error('Bibliothèque Supabase non chargée : connexion impossible.');
  } else {
    _modeLocal = true;
    console.warn('Supabase non configuré (comptes.js) : mode démonstration local.');
  }
  return !_modeLocal;
}
function backendEstConfigure() { return !!_sb && !_modeLocal; }
function estModeLocal() { return _modeLocal; }
// Alias conservés pour les anciens appels
function initFirebase() { return initBackend(); }
function firebaseEstConfigure() { return backendEstConfigure(); }

function jetonSession() {
  if (!backendEstConfigure()) return Promise.resolve(null);
  return _sb.auth.getSession().then(function (r) { return r.data.session ? r.data.session.access_token : null; });
}

// ================================================================
//  MODE DÉMONSTRATION LOCAL (navigateur) — même interface que Supabase
// ================================================================
var LOCAL = {
  lire: function (cle, defaut) { try { var v = localStorage.getItem(cle); return v ? JSON.parse(v) : defaut; } catch (e) { return defaut; } },
  ecrire: function (cle, v) { localStorage.setItem(cle, JSON.stringify(v)); },
  uuid: function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  },
  hacher: function (txt) {
    var data = new TextEncoder().encode('pulsar-local:' + txt);
    return crypto.subtle.digest('SHA-256', data).then(function (b) {
      return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  },
  cleProjets: function () { return 'pulsar_local_projets_' + (_utilisateur ? _utilisateur.id : 'x'); },
  cleHistorique: function () { return 'pulsar_local_historique_' + (_utilisateur ? _utilisateur.id : 'x'); },
  journaliser: function (p, action) {
    var h = LOCAL.lire(LOCAL.cleHistorique(), []);
    h.unshift({ id: Date.now() + Math.random(), projet_id: p.id, reference: p.reference, nom_projet: p.nom_projet, action: action,
      etape: p.etape, version: p.version, etat: p.etat, date_action: new Date().toISOString() });
    LOCAL.ecrire(LOCAL.cleHistorique(), h.slice(0, 300));
  },
  prochaineReference: function () {
    var n = (LOCAL.lire('pulsar_local_compteur', 0) || 0) + 1;
    LOCAL.ecrire('pulsar_local_compteur', n);
    return 'PEG-' + new Date().getFullYear() + '-' + String(n).padStart(6, '0');
  }
};
var _abonnesAuth = [];
function notifierAuth() { _abonnesAuth.forEach(function (cb) { try { cb(_utilisateur); } catch (e) { console.error(e); } }); }

// ================================================================
//  AUTHENTIFICATION — simple pour le client, sans blocage :
//  - « Créer mon compte » : compte créé ET activé tout de suite par la
//    fonction serveur « creer-compte » (aucun email à ouvrir) ;
//  - ancien compte resté « non confirmé » : activé automatiquement ;
//  - chaque appel est limité à 20 s : l'écran ne reste jamais bloqué.
// ================================================================
var DELAI_AUTH_MS = 20000;

function avecDelai(promesse, ms) {
  return new Promise(function (ok, ko) {
    var t = setTimeout(function () { var e = new Error('delai'); e.code = 'delai'; ko(e); }, ms || DELAI_AUTH_MS);
    Promise.resolve(promesse).then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); ko(e); });
  });
}

function erreurCode(code, message) { var e = new Error(message || code); e.code = code; return e; }

// Appel de la fonction serveur « creer-compte » -> { statut, corps } (statut 0 = injoignable)
function appelerCreerCompte(email, motDePasse) {
  return avecDelai(fetch(SUPABASE_URL + '/functions/v1/creer-compte', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: email, motDePasse: motDePasse })
  })).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) { return { statut: r.status, corps: j }; });
  }, function (e) { return { statut: 0, corps: {}, erreur: e }; });
}

// Ancien mode (si la fonction serveur n'est pas encore déployée)
function inscriptionClassique(email, motDePasse) {
  return avecDelai(_sb.auth.signUp({ email: email, password: motDePasse, options: { emailRedirectTo: window.location.href.split('#')[0] } }))
    .then(function (r) {
      if (r.error) throw r.error;
      if (!r.data.session) throw erreurCode('confirmation');
      _utilisateur = r.data.user; return r.data.user;
    });
}

function connexionDirecte(email, motDePasse) {
  return avecDelai(_sb.auth.signInWithPassword({ email: email, password: motDePasse })).then(function (r) {
    if (r.error) throw r.error;
    _utilisateur = r.data.user; return r.data.user;
  });
}

function creerCompte(email, motDePasse) {
  email = String(email || '').trim().toLowerCase();
  if (!_modeLocal) {
    return appelerCreerCompte(email, motDePasse).then(function (r) {
      if (r.statut === 200 || r.statut === 201) return connexionDirecte(email, motDePasse);
      if (r.statut === 0 || r.statut === 404) return inscriptionClassique(email, motDePasse);   // fonction absente
      throw erreurCode(r.corps.code || ('http_' + r.statut), r.corps.erreur || r.corps.message);
    });
  }
  var comptes = LOCAL.lire('pulsar_local_comptes', {});
  if (comptes[email]) return Promise.reject(erreurCode('compte_existe'));
  if (!motDePasse || motDePasse.length < 8) return Promise.reject(erreurCode('mot_de_passe_court'));
  return LOCAL.hacher(motDePasse).then(function (h) {
    comptes[email] = { id: LOCAL.uuid(), email: email, mdp: h };
    LOCAL.ecrire('pulsar_local_comptes', comptes);
    return seConnecter(email, motDePasse);
  });
}

function seConnecter(email, motDePasse) {
  email = String(email || '').trim().toLowerCase();
  if (!_modeLocal) {
    return connexionDirecte(email, motDePasse).catch(function (e) {
      // Compte créé avec l'ancien système et jamais confirmé : on l'active, puis on reconnecte
      if (e && (e.code === 'email_not_confirmed' || /email not confirmed/i.test(e.message || ''))) {
        return appelerCreerCompte(email, motDePasse).then(function (r) {
          if (r.statut === 200 || r.statut === 201) return connexionDirecte(email, motDePasse);
          throw e;
        });
      }
      throw e;
    });
  }
  var c = LOCAL.lire('pulsar_local_comptes', {})[email];
  if (!c) return Promise.reject(erreurCode('compte_inconnu'));
  return LOCAL.hacher(motDePasse).then(function (h) {
    if (h !== c.mdp) throw erreurCode('invalid_credentials');
    _utilisateur = { id: c.id, email: c.email };
    LOCAL.ecrire('pulsar_local_session', _utilisateur);
    notifierAuth();
    return _utilisateur;
  });
}

function reinitialiserMotDePasse(email) {
  if (_modeLocal) return Promise.reject(erreurCode('mode_local'));
  return avecDelai(_sb.auth.resetPasswordForEmail(String(email).trim().toLowerCase(), { redirectTo: window.location.href.split('#')[0].split('?')[0] }))
    .then(function (r) { if (r.error) throw r.error; });
}
function changerMotDePasse(nouveau) {
  if (_modeLocal) return Promise.reject(erreurCode('mode_local'));
  return avecDelai(_sb.auth.updateUser({ password: nouveau })).then(function (r) { if (r.error) throw r.error; });
}

function seDeconnecter() {
  _utilisateur = null;
  if (!_modeLocal) return avecDelai(_sb.auth.signOut(), 8000).catch(function () { /* session locale effacée quand même */ });
  localStorage.removeItem('pulsar_local_session');
  notifierAuth();
  return Promise.resolve();
}

function utilisateurActuel() { return _utilisateur; }

function surChangementAuth(callback) {
  if (!_modeLocal && !_sb) {
    setTimeout(function () { callback(null); messageAuth('Le service de connexion n\'a pas pu se charger. Vérifiez votre connexion internet puis rechargez la page.'); occuperAuth(true); }, 0);
    return;
  }
  if (!_modeLocal && _sb) {
    _sb.auth.onAuthStateChange(function (evenement, session) {
      _utilisateur = session ? session.user : null;
      // Différé : ne jamais appeler Supabase depuis l'intérieur de ce rappel (risque de blocage)
      setTimeout(function () {
        if (evenement === 'PASSWORD_RECOVERY' && typeof demanderNouveauMotDePasse === 'function') { demanderNouveauMotDePasse(); return; }
        if (evenement === 'INITIAL_SESSION' || evenement === 'SIGNED_IN' || evenement === 'SIGNED_OUT') callback(_utilisateur, evenement);
      }, 0);
    });
    return;
  }
  _abonnesAuth.push(callback);
  _utilisateur = LOCAL.lire('pulsar_local_session', null);
  setTimeout(function () { callback(_utilisateur); }, 0);
}

// ================================================================
//  PROJETS — chaque projet a un UUID + une référence PEG-AAAA-NNNNNN
// ================================================================
var CHAMPS_LISTE = 'id,reference,nom_projet,type_module,etape,statut,resume,version,date_creation,date_maj';

function erreurSiNonConnecte() { if (!_utilisateur) return Promise.reject(new Error('Non connecté')); return null; }

function creerProjet(nomProjet, typeModule, etatInitial) {
  var e = erreurSiNonConnecte(); if (e) return e;
  var etat = etatInitial || {};
  if (!_modeLocal) {
    return _sb.from('projets').insert({ nom_projet: nomProjet, type_module: typeModule, etat: etat, etape: (etat._etape || 1) })
      .select(CHAMPS_LISTE).single().then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  var liste = LOCAL.lire(LOCAL.cleProjets(), []);
  var maintenant = new Date().toISOString();
  var p = { id: LOCAL.uuid(), reference: LOCAL.prochaineReference(), nom_projet: nomProjet, type_module: typeModule,
    etape: etat._etape || 1, statut: 'brouillon', resume: {}, version: 1, etat: etat, date_creation: maintenant, date_maj: maintenant };
  liste.unshift(p);
  LOCAL.ecrire(LOCAL.cleProjets(), liste);
  LOCAL.journaliser(p, etat._origine || 'creation');
  return Promise.resolve(p);
}

// Enregistre l'étape courante et TOUT l'état du parcours (saisies, cases cochées, choix)
function sauvegarderProgressionProjet(projetId, etape, etat, resume, statut) {
  var e = erreurSiNonConnecte(); if (e) return e;
  var maj = { etape: etape, etat: etat };
  if (resume) maj.resume = resume;
  if (statut) maj.statut = statut;
  if (!_modeLocal) {
    return _sb.from('projets').update(maj).eq('id', projetId).select('id,version,date_maj,reference').single()
      .then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  var liste = LOCAL.lire(LOCAL.cleProjets(), []);
  var p = liste.find(function (x) { return x.id === projetId; });
  if (!p) return Promise.reject(new Error('Projet introuvable'));
  Object.assign(p, maj, { version: p.version + 1, date_maj: new Date().toISOString() });
  LOCAL.ecrire(LOCAL.cleProjets(), liste);
  LOCAL.journaliser(p, 'etape');
  return Promise.resolve({ id: p.id, version: p.version, date_maj: p.date_maj, reference: p.reference });
}

function listerMesProjets() {
  if (!_utilisateur) return Promise.resolve([]);
  if (!_modeLocal) {
    return _sb.from('projets').select(CHAMPS_LISTE).order('date_maj', { ascending: false })
      .then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  return Promise.resolve(LOCAL.lire(LOCAL.cleProjets(), []).map(function (p) {
    var c = Object.assign({}, p); delete c.etat; return c;
  }).sort(function (a, b) { return a.date_maj < b.date_maj ? 1 : -1; }));
}

function chargerProjet(projetId) {
  if (!_modeLocal) {
    return _sb.from('projets').select('*').eq('id', projetId).single().then(function (r) {
      if (r.error || !r.data) throw new Error('Projet introuvable ou accès refusé');
      return r.data;
    });
  }
  var p = LOCAL.lire(LOCAL.cleProjets(), []).find(function (x) { return x.id === projetId; });
  return p ? Promise.resolve(JSON.parse(JSON.stringify(p))) : Promise.reject(new Error('Projet introuvable'));
}

function dupliquerProjet(projetId, nouveauNom) {
  return chargerProjet(projetId).then(function (p) {
    var etat = JSON.parse(JSON.stringify(p.etat || {}));
    etat._origine = 'duplication';
    etat._etape = p.etape;
    return creerProjet(nouveauNom, p.type_module, etat);
  });
}

function renommerProjet(projetId, nouveauNom) {
  if (!_modeLocal) return _sb.from('projets').update({ nom_projet: nouveauNom }).eq('id', projetId).then(function (r) { if (r.error) throw r.error; });
  var liste = LOCAL.lire(LOCAL.cleProjets(), []);
  var p = liste.find(function (x) { return x.id === projetId; });
  if (p) { p.nom_projet = nouveauNom; p.version++; p.date_maj = new Date().toISOString(); LOCAL.journaliser(p, 'renommage'); }
  LOCAL.ecrire(LOCAL.cleProjets(), liste);
  return Promise.resolve();
}

function supprimerProjet(projetId) {
  if (!_modeLocal) return _sb.from('projets').delete().eq('id', projetId).then(function (r) { if (r.error) throw r.error; });
  LOCAL.ecrire(LOCAL.cleProjets(), LOCAL.lire(LOCAL.cleProjets(), []).filter(function (x) { return x.id !== projetId; }));
  LOCAL.ecrire(LOCAL.cleHistorique(), LOCAL.lire(LOCAL.cleHistorique(), []).filter(function (x) { return x.projet_id !== projetId; }));
  return Promise.resolve();
}

// Historique des enregistrements (toutes étapes, tous projets de l'utilisateur)
function listerHistorique(limite) {
  if (!_utilisateur) return Promise.resolve([]);
  if (!_modeLocal) {
    return _sb.from('projets_historique').select('id,projet_id,reference,nom_projet,action,etape,version,date_action')
      .order('date_action', { ascending: false }).limit(limite || 100)
      .then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  return Promise.resolve(LOCAL.lire(LOCAL.cleHistorique(), []).slice(0, limite || 100).map(function (h) {
    var c = Object.assign({}, h); delete c.etat; return c;
  }));
}

// Restaure une version de l'historique dans le projet (crée une nouvelle version, rien n'est effacé)
function restaurerVersion(historiqueId) {
  var lecture = _modeLocal
    ? Promise.resolve(LOCAL.lire(LOCAL.cleHistorique(), []).find(function (h) { return String(h.id) === String(historiqueId); }))
    : _sb.from('projets_historique').select('projet_id,etape,etat').eq('id', historiqueId).single().then(function (r) { if (r.error) throw r.error; return r.data; });
  return lecture.then(function (h) {
    if (!h) throw new Error('Version introuvable');
    return sauvegarderProgressionProjet(h.projet_id, h.etape || 1, h.etat || {}).then(function () { return h.projet_id; });
  });
}
