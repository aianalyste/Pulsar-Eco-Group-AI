// ================================================================
//  PULSAR ECO GROUP — DIFFÉRENCES ENTRE LES PACKS
//  Étudiant      : nombre limité de dimensionnements (compté par le
//                  serveur, migration 7) et rapport simple sans formules.
//  Professionnel : rapport détaillé et personnalisable, devis (devis.js).
//  Vidéos        : cours de calcul et prise en main de la plateforme.
//  Aucun calcul ici : les valeurs viennent de moteur.js.
// ================================================================

function estEtudiant() { return !!(typeof ACCES !== 'undefined' && ACCES && ACCES.pack === 'etudiant'); }

// ---------------------------------------------------------------- Limite du pack Étudiant
// Un dimensionnement = les appareils et le lieu. Déplacer les heures ou changer de matériel ne compte pas.
function empreinteCalcul() {
  var t = JSON.stringify([ETAT.IR, ETAT.equipements.map(function (e) { return [normaliserNomAppareil(e.nom), +e.pu, +e.nombre, +e.tempsDeclare]; })]);
  var a = 0xdeadbeef, b = 0x41c6ce57;
  for (var i = 0; i < t.length; i++) { a = Math.imul(a ^ t.charCodeAt(i), 2654435761); b = Math.imul(b ^ t.charCodeAt(i), 1597334677); }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
}

var _comptageEnCours = false;
function compterDimensionnement(suite) {
  if (estModeLocal() || !estEtudiant()) { suite(); return; }
  if (_comptageEnCours) return;
  _comptageEnCours = true;
  var projet = ETAT.projetId;
  avecDelai(_sb.rpc('pulsar_compter_dimensionnement', { p_projet: projet, p_empreinte: empreinteCalcul() })).then(function (r) {
    _comptageEnCours = false;
    if (r.error) throw r.error;
    if (ACCES) { ACCES.restants = r.data.restants; afficherEcheance(); }
    if (ETAT.projetId !== projet) return;                 // projet fermé entre-temps
    if (r.data.autorise) { suite(); return; }
    afficherEcranAbonnement();
    messageAbonnement('Vous avez utilisé tous vos dimensionnements. Choisissez une formule pour continuer. Votre projet est enregistré.', 'erreur');
  }).catch(function (e) {
    _comptageEnCours = false;
    if (e && e.code === '42501') { accesTermine(); return; }
    alert('Le calcul n\'a pas pu être lancé. Vérifiez votre connexion internet puis réessayez.');
  });
}

function afficherRestants(apres) {
  var l = document.getElementById('menu-restants');
  if (!l) { l = document.createElement('span'); l.id = 'menu-restants'; l.className = 'menu-email'; apres.parentNode.insertBefore(l, apres.nextSibling); }
  l.hidden = !estEtudiant() || ACCES.restants === null;
  if (!l.hidden) l.textContent = 'Dimensionnements restants : ' + ACCES.restants;
}

// ---------------------------------------------------------------- Rapport du pack Étudiant : résultats, sans formules
function sectionsEtudiant(r) {
  var b = r.bilan, kWc = ((r.NP * r.panneau.puissance) / 1000).toFixed(2);
  return [
    { titre: 'I. Besoins — Appareils', type: 'tableau', entetes: ['Appareil', 'Nombre', 'Puissance (W)', 'Heures par jour', 'Énergie (Wh)'],
      lignes: b.lignes.map(function (l) { return [l.nom, l.nombre, l.pu, l.heures, l.E.toFixed(0)]; }) },
    { titre: 'I. Besoins — Énergie par jour', type: 'kv', lignes: [
      ['Énergie de jour', b.E_jour_total.toFixed(0) + ' Wh'], ['Énergie de nuit', b.E_nuit_total.toFixed(0) + ' Wh'],
      ['Énergie totale', b.E_total.toFixed(0) + ' Wh'], ['Pointe de démarrage', b.P_pointe_max.toFixed(0) + ' W'], ['Irradiation (kWh/m²/jr)', r.IR]] },
    { titre: 'II. Installation — Équipements', type: 'tableau', entetes: ['Composant', 'Modèle', 'Quantité'], lignes: [
      ['Panneaux', r.panneau.fabricant + ' ' + r.panneau.modele + ' (' + r.panneau.puissance + ' W)', r.NP],
      ['Onduleur', r.onduleur ? r.onduleur.fabricant + ' ' + r.onduleur.modele + ' (' + r.onduleur.puissanceNominale + ' W)' : '—', 1],
      ['Batteries', r.batterie.type + ' ' + r.Vsys + ' V, ' + r.batterie.capacite + ' Ah', r.Nb]] },
    { titre: 'II. Installation — Résultats', type: 'kv', lignes: [
      ['Puissance des panneaux', kWc + ' kWc'], ['Montage des panneaux', r.Ns + ' en série × ' + r.N + ' en parallèle'],
      ['Tension du système', r.Vsys + ' V'], ['Puissance onduleur nécessaire', r.Pconv.normalise + ' W'],
      ['Compatibilité onduleur', !r.compatOnduleur ? 'Non vérifiée' : r.compatOnduleur.compatible ? '✅ Compatible' : '❌ Non compatible : choisissez un autre onduleur'],
      ['Jours d\'autonomie', r.joursAuto], ['Taux de couverture', r.comparaison.tauxCouverture + ' %']] },
    { titre: 'III. Câbles et protections — Liaisons', type: 'tableau', entetes: ['Liaison', 'Section minimale', 'Disjoncteur'], lignes: [
      ['Panneaux vers onduleur', r.S1.S_normalise + ' mm²', r.D1.I + ' A'], ['Batteries vers onduleur', r.S2.S_normalise + ' mm²', r.D2.I + ' A'],
      ['Onduleur vers appareils', r.S3.S_normalise + ' mm²', r.D3.I + ' A']],
      note: NOTE_CABLES },
    { titre: 'Pour refaire les calculs', type: 'texte', texte: 'Les formules sont expliquées étape par étape dans les vidéos de Pulsar, au menu « Vidéos ». Refaites le calcul à la main, puis comparez avec ce rapport.' }
  ];
}
var NOTE_CABLES = 'Ces sections limitent la perte de tension à 2 %. Vérifiez aussi que le câble supporte le calibre du disjoncteur, avec le tableau du fabricant.';

// ---------------------------------------------------------------- Rapport du pack Professionnel : détail des calculs
function sectionsDetail(r) {
  var b = r.bilan, n = function (v, d) { return String(+(+v).toFixed(d === undefined ? 1 : d)); };
  // 0.016 Ω·mm²/m = résistivité du cuivre du moteur (16×10⁻⁹ Ω·m), pour une section directement en mm²
  var g = C.ETA_ONDULEUR * C.ETA_REGULATEUR * C.RP, cable = function (L, I, V, S) { return '2 × 0.016 × ' + n(L) + ' × ' + n(I) + ' ÷ (0.02 × ' + n(V) + ') = ' + S.S_calc + ' → ' + S.S_normalise + ' mm²'; };
  return [
    { titre: 'V. Détail des calculs — Énergie et panneaux', type: 'kv', lignes: [
      ['Énergie à produire = 1,2 × énergie totale', '1.2 × ' + n(b.E_total) + ' = ' + n(r.Ej) + ' Wh'],
      ['Puissance crête = énergie ÷ (0,9 × 0,9 × 0,70 × irradiation)', n(r.Ej) + ' ÷ (' + n(g, 3) + ' × ' + r.IR + ') = ' + n(r.Pc) + ' Wc'],
      ['Nombre de panneaux = puissance crête ÷ puissance d\'un panneau', n(r.Pc) + ' ÷ ' + r.panneau.puissance + ' → ' + r.NP_calcule + (r.NP !== r.NP_calcule ? ' → ' + r.NP : '')],
      ['Tension d\'une série = panneaux en série × Voc', r.Ns + ' × ' + r.panneau.voc + ' = ' + r.V_string + ' V']] },
    { titre: 'V. Détail des calculs — Onduleur et batteries', type: 'kv', lignes: [
      ['Onduleur = 1,25 × pointe de démarrage', '1.25 × ' + n(b.P_pointe_max) + ' = ' + n(r.Pconv.brut) + ' → ' + r.Pconv.normalise + ' W'],
      ['Régulateur = 1,25 × séries en parallèle × Icc', '1.25 × ' + r.N + ' × ' + r.panneau.icc + ' = ' + r.Ic.brut + ' → ' + r.Ic.normalise + ' A'],
      ['Énergie à stocker = 1,10 × (0,30 × jour + nuit)', '1.10 × (0.30 × ' + n(b.E_jour_total) + ' + ' + n(b.E_nuit_total) + ') = ' + n(r.stockage.avecMarge) + ' Wh'],
      ['Capacité = énergie × jours ÷ (0,9 × 0,9 × tension × décharge)', n(r.stockage.avecMarge) + ' × ' + r.joursAuto + ' ÷ (0.81 × ' + r.Vsys + ' × ' + r.TD + ') = ' + n(r.Cb) + ' Ah'],
      ['Nombre de batteries', n(r.Cb) + ' ÷ ' + r.batterie.capacite + ' → ' + r.Nb_initial + (r.Nb !== r.Nb_initial ? ' → ' + r.Nb : '')]] },
    { titre: 'V. Détail des calculs — Câbles (perte de tension de 2 %)', type: 'kv', lignes: [
      ['Section = 2 × 0,016 × longueur × courant ÷ (0,02 × tension)', 'résultat en mm²'],
      ['Champ PV → Onduleur', cable(r.L1, r.I1, r.V1, r.S1)], ['Onduleur → Batterie', cable(r.L2, r.I2, r.V2, r.S2)], ['Onduleur → Charges', cable(r.L3, r.I3, r.V3, r.S3)]],
      note: NOTE_CABLES }
  ];
}

// Nom officiel de la plateforme : rapport.js est figé avec le moteur, le nom est donc corrigé à l'affichage
function nomOfficiel(t) { return String(t).replace(/PULSAR ECO GROUP/g, 'PULSAR-ECO-GROUP-AI'); }

// ---------------------------------------------------------------- Contenu du rapport selon le pack
function optionsRapport() { return ETAT.optionsRapport || (ETAT.optionsRapport = {}); }
var PARTIES_RAPPORT = [
  ['detail', 'Détail des calculs avec les formules'],
  ['cables', 'Câbles et protections'],
  ['production', 'Énergie produite et besoin'],
  ['plan3d', 'Plan d\'implantation 3D']
];
function partieMasquee(cle) { return (optionsRapport().masquer || []).indexOf(cle) > -1; }

function sectionsDuPack() {
  if (estEtudiant()) return sectionsEtudiant(ETAT.resultatFinal);
  var o = optionsRapport(), l = ETAT.sectionsRapport.filter(function (s) {
    if (partieMasquee('cables') && /^IV\./.test(s.titre)) return false;
    return !(partieMasquee('production') && /Énergie produite vs besoin$/.test(s.titre));
  });
  var message = Object.assign({}, l.pop());
  if (!(ETAT.contexteRapport.marque || {}).nom) message.texte = nomOfficiel(message.texte);
  if (!partieMasquee('detail')) l = l.concat(sectionsDetail(ETAT.resultatFinal));
  l.push(o.conclusion ? { titre: message.titre, type: 'texte', texte: o.conclusion } : message);
  return l;
}

function contexteDuPack() {
  var c = Object.assign({}, ETAT.contexteRapport);
  if (estEtudiant()) { c.marque = {}; c.etudiant = true; return c; }
  c.options = optionsRapport();
  c.sans3D = partieMasquee('plan3d');
  return c;
}

// Compléments du rapport à l'écran (le rendu commun reste dans rapport.js)
function habillerRapport(zone) {
  var c = contexteDuPack(), o = c.options || {};
  if (c.sans3D) { var p = zone.querySelector('.ia-3d-bloc'); if (p) p.style.display = 'none'; }
  if (c.etudiant) { var t = document.createElement('p'); t.className = 'rapport-etudiant'; t.textContent = 'Pack Étudiant : usage pédagogique'; zone.insertBefore(t, zone.firstChild); return; }
  var h = zone.querySelector('.ia-header');
  if (h && /^#[0-9a-f]{6}$/i.test(o.couleur || '')) h.style.background = o.couleur;
  if (h && o.client) { var d = document.createElement('p'); d.className = 'rapport-client'; d.textContent = 'Client : ' + o.client + (o.clientContact ? ' · ' + o.clientContact : ''); h.parentNode.insertBefore(d, h.nextSibling); }
}

// ---------------------------------------------------------------- Étape 6 : options de personnalisation
var CHAMPS_OPTIONS = [
  ['telephone', 'Téléphone de l\'entreprise', 'tel', 40], ['email', 'Email de l\'entreprise', 'email', 80], ['adresse', 'Adresse de l\'entreprise', 'text', 120],
  ['client', 'Nom du client', 'text', 80], ['clientContact', 'Téléphone ou adresse du client', 'text', 120]
];
function preparerEtape6() {
  var etu = estEtudiant();
  document.querySelector('.marque-blanche-box').style.display = etu ? 'none' : '';
  if (etu) return;
  var o = optionsRapport();
  chargerProfilPro().then(function (profil) {
    if (ETAT.optionsRapport !== o) return;                // projet changé entre-temps
    var e = profil.entreprise, nom = document.getElementById('nom-entreprise');
    // Un nouveau projet reprend l'entreprise du projet précédent
    if (!ETAT.resultatFinal && !o.repris) {
      o.repris = true;
      ['telephone', 'email', 'adresse', 'couleur'].forEach(function (k) { if (!o[k] && e[k]) o[k] = e[k]; });
      if (!nom.value && e.nom) { nom.value = e.nom; ETAT.nomEntreprise = e.nom; }
      if (!ETAT.logoDataUrl && /^data:image\//.test(e.logo || '')) { ETAT.logoDataUrl = e.logo; document.getElementById('logo-apercu').innerHTML = '<img src="' + esc(e.logo) + '" style="max-height:70px;margin-top:8px;border-radius:8px;" alt="logo">'; }
    }
    document.getElementById('options-rapport-champs').innerHTML = CHAMPS_OPTIONS.map(function (c) {
      return '<label for="opt-' + c[0] + '">' + c[1] + '</label><input type="' + c[2] + '" id="opt-' + c[0] + '" maxlength="' + c[3] + '" value="' + esc(o[c[0]] || '') + '">';
    }).join('') +
      '<label for="opt-couleur">Couleur du rapport</label><input type="color" id="opt-couleur" value="' + (/^#[0-9a-f]{6}$/i.test(o.couleur || '') ? o.couleur : '#0d2244') + '">' +
      '<label for="opt-conclusion">Votre message de fin (facultatif)</label><textarea id="opt-conclusion" rows="3" maxlength="800">' + esc(o.conclusion || '') + '</textarea>' +
      '<fieldset><legend>Parties à mettre dans le rapport</legend>' + PARTIES_RAPPORT.map(function (p) {
        return '<label class="option-case"><input type="checkbox" id="partie-' + p[0] + '"' + (partieMasquee(p[0]) ? '' : ' checked') + '> <span>' + p[1] + '</span></label>';
      }).join('') + '</fieldset><p class="w-hint">Cliquez ensuite sur « Valider » pour mettre le rapport à jour.</p>';
  });
}

function lireOptionsRapport() {
  var o = optionsRapport();
  if (estEtudiant() || !document.getElementById('opt-couleur')) return;
  CHAMPS_OPTIONS.forEach(function (c) { o[c[0]] = document.getElementById('opt-' + c[0]).value.trim(); });
  o.couleur = document.getElementById('opt-couleur').value;
  o.conclusion = document.getElementById('opt-conclusion').value.trim();
  o.masquer = PARTIES_RAPPORT.filter(function (p) { return !document.getElementById('partie-' + p[0]).checked; }).map(function (p) { return p[0]; });
}

// ---------------------------------------------------------------- Profil professionnel : entreprise et prix, par compte
var _profilPro = null;      // { uid, promesse }
function cleProfilLocal() { return 'pulsar_profil_pro_' + (utilisateurActuel() || {}).id; }
function chargerProfilPro() {
  var uid = (utilisateurActuel() || {}).id;
  if (_profilPro && _profilPro.uid === uid) return _profilPro.promesse;
  var vide = { entreprise: {}, prix: {} }, p;
  if (estModeLocal()) { try { vide = Object.assign(vide, JSON.parse(localStorage.getItem(cleProfilLocal()) || '{}')); } catch (e) { /* */ } p = Promise.resolve(vide); }
  else p = avecDelai(_sb.from('profils_pro').select('entreprise,prix').eq('uid', uid).maybeSingle()).then(function (r) {
    if (r.error) throw r.error;
    return Object.assign(vide, r.data || {});
  }).catch(function (e) { console.warn('Profil professionnel :', e && e.message); _profilPro = null; vide.nonCharge = true; return vide; });
  _profilPro = { uid: uid, promesse: p };
  return p;
}
function enregistrerProfilPro() {
  if (estEtudiant()) return Promise.resolve();
  var o = optionsRapport(), nom = ETAT.nomEntreprise, logo = ETAT.logoDataUrl;
  return chargerProfilPro().then(function (profil) {
    if (profil.nonCharge) return;                         // ne remplace pas des prix que l'on n'a pas pu lire
    var e = profil.entreprise;
    ['telephone', 'email', 'adresse', 'couleur'].forEach(function (k) { if (o[k] !== undefined) e[k] = o[k]; });
    if (nom) e.nom = nom;
    if (logo) e.logo = logo;
    if (estModeLocal()) { try { localStorage.setItem(cleProfilLocal(), JSON.stringify(profil)); } catch (x) { /* */ } return; }
    return avecDelai(_sb.from('profils_pro').upsert({ uid: utilisateurActuel().id, entreprise: e, prix: profil.prix, date_maj: new Date().toISOString() }))
      .then(function (r) { if (r.error) throw r.error; });
  }).catch(function (e) { console.warn('Profil professionnel non enregistré :', e && e.message); });
}

// ---------------------------------------------------------------- Vidéos
var VIDEOS = [
  { id: 'plateforme', titre: 'Utiliser PULSAR-ECO-GROUP-AI pas à pas', resume: 'Créer un compte, choisir un pack, faire un projet et télécharger le rapport.' },
  { id: 'cours-1-energie', titre: 'Cours 1 : puissances et énergie', resume: 'Le bilan des appareils, le jour, la nuit et la pointe de démarrage.' },
  { id: 'cours-2-panneaux', titre: 'Cours 2 : nombre de panneaux', resume: 'La puissance crête, la tension du système et le montage des panneaux.' },
  { id: 'cours-3-onduleur', titre: 'Cours 3 : onduleur', resume: 'La puissance, le régulateur et les quatre contrôles de compatibilité.' },
  { id: 'cours-4-batteries', titre: 'Cours 4 : batteries', resume: 'L\'énergie à stocker, la capacité et le nombre de batteries.' },
  { id: 'cours-5-cables', titre: 'Cours 5 : sections des câbles', resume: 'La perte de tension, la section et le disjoncteur de chaque liaison.' }
];
// Décision du boss (24/12/2026) : la vidéo de la plateforme pour les professionnels, les cours pour les étudiants
function videosDuPack() { return estEtudiant() ? VIDEOS.slice(1) : VIDEOS.slice(0, 1); }
function sousTitreVideos() { return estEtudiant() ? 'Un cours pour chaque partie des calculs' : 'Apprendre à utiliser PULSAR-ECO-GROUP-AI'; }

// Un seul cours à l'écran. Le cours ouvert et les cours suivis sont retenus dans ce navigateur.
function cleCours() { return 'pulsar_cours_' + (utilisateurActuel() || {}).id; }
function lireSuiviCours() {
  var s = null;
  try { s = JSON.parse(localStorage.getItem(cleCours())); } catch (e) { /* */ }
  return { ouvert: (s && s.ouvert) || '', suivis: (s && Array.isArray(s.suivis)) ? s.suivis : [] };
}
function garderSuiviCours(s) { try { localStorage.setItem(cleCours(), JSON.stringify(s)); } catch (e) { /* */ } }

function afficherVideos() {
  var liste = videosDuPack(), ouvert = lireSuiviCours().ouvert;
  afficherVideo(Math.max(0, liste.findIndex(function (v) { return v.id === ouvert; })), false);
}

function afficherVideo(i, lire) {
  var liste = videosDuPack(), v = liste[i], serie = liste.length > 1, suivi = lireSuiviCours();
  var en = typeof langueActuelle === 'function' && langueActuelle() === 'en', zone = document.getElementById('videos-contenu');
  var bouton = function (sens, texte) {
    var cible = liste[i + sens];
    return '<button type="button" class="cours-' + (sens < 0 ? 'precedent' : 'suivant') + '"' + (cible ? '' : ' disabled') + '><strong>' + texte + '</strong>' + (cible ? '<span>' + cible.titre + '</span>' : '') + '</button>';
  };
  arreterVideos();
  zone.classList.toggle('en-serie', serie);
  zone.innerHTML = '<article class="video-carte" id="video-' + v.id + '">' +
    (serie ? '<p class="cours-position">Cours ' + (i + 1) + ' sur ' + liste.length + '</p>' : '') +
    '<video controls preload="none" playsinline poster="videos/' + v.id + '.jpg" src="videos/' + v.id + '.mp4">' +
    '<track kind="subtitles" srclang="fr" label="Français" src="videos/' + v.id + '.fr.vtt"><track kind="subtitles" srclang="en" label="English" src="videos/' + v.id + '.en.vtt"' + (en ? ' default' : '') + '></video>' +
    '<h3 tabindex="-1">' + v.titre + '</h3><p>' + v.resume + '</p>' +
    (serie ? '<div class="cours-nav">' + bouton(-1, '← Précédent') + bouton(1, 'Suivant →') + '</div>' : '') + '</article>' +
    (serie ? '<nav class="cours-liste" aria-label="Liste des cours"><ol>' + liste.map(function (c, n) {
      var vu = suivi.suivis.indexOf(c.id) > -1;
      return '<li><button type="button" data-cours="' + n + '"' + (n === i ? ' aria-current="true"' : '') + ' class="' + (vu ? 'suivi' : '') + '"><span class="cours-num" aria-hidden="true">' + (vu ? '✓' : n + 1) + '</span><span>' + c.titre + '</span>' + (vu ? '<small>Suivi</small>' : '') + '</button></li>';
    }).join('') + '</ol></nav>' : '');
  if (!serie) return;

  suivi.ouvert = v.id; garderSuiviCours(suivi);
  var video = zone.querySelector('video'), aller = function (n) { return function () { afficherVideo(n, true); }; };
  if (i > 0) zone.querySelector('.cours-precedent').onclick = aller(i - 1);
  if (i < liste.length - 1) zone.querySelector('.cours-suivant').onclick = aller(i + 1);
  zone.querySelectorAll('[data-cours]').forEach(function (b) { b.onclick = aller(Number(b.getAttribute('data-cours'))); });
  video.addEventListener('ended', function () {
    if (suivi.suivis.indexOf(v.id) < 0) suivi.suivis.push(v.id);
    garderSuiviCours(suivi);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () { /* */ });   // sinon le bouton « Suivant » reste caché
    afficherFinCours(zone, i);
  });
  if (!lire) return;
  zone.querySelector('h3').focus({ preventScroll: true });
  zone.querySelector('.video-carte').scrollIntoView({ block: 'nearest' });
  var p = video.play(); if (p && p.catch) p.catch(function () { /* le client appuie lui-même sur lecture */ });
}

// Cours terminé : coché dans la liste, bouton « Suivant » mis en avant
function afficherFinCours(zone, i) {
  var b = zone.querySelector('[data-cours="' + i + '"]');
  if (!b.classList.contains('suivi')) {
    b.classList.add('suivi'); b.querySelector('.cours-num').textContent = '✓';
    b.insertAdjacentHTML('beforeend', '<small>Suivi</small>');
  }
  zone.querySelector('.cours-suivant').classList.add('pret');
}
function arreterVideos() { document.querySelectorAll('#videos-contenu video').forEach(function (v) { v.pause(); }); }

// Tableau de bord : une vidéo est conseillée jusqu'à ce que le client la ferme
function proposerVideo() {
  var z = document.getElementById('video-conseil'), cle = 'pulsar_video_vue_' + (utilisateurActuel() || {}).id, vue = false;
  try { vue = localStorage.getItem(cle) === '1'; } catch (e) { /* */ }
  z.innerHTML = vue ? '' : '<div class="conseil-video"><span>🎬 ' + '</span><p>' + (estEtudiant() ? 'Une vidéo explique chaque partie des calculs.' : 'Première visite ? Une vidéo montre comment utiliser PULSAR-ECO-GROUP-AI, étape par étape.') + '</p>' +
    '<button type="button" id="conseil-voir">' + (estEtudiant() ? 'Voir les cours' : 'Voir la vidéo') + '</button><button type="button" id="conseil-fermer" class="lien-discret">Ne plus afficher</button></div>';
  if (vue) return;
  document.getElementById('conseil-voir').onclick = function () { allerSection('videos'); };
  document.getElementById('conseil-fermer').onclick = function () { try { localStorage.setItem(cle, '1'); } catch (e) { /* */ } z.innerHTML = ''; };
}
