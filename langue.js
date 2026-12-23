// ================================================================
//  PULSAR ECO GROUP — FRANÇAIS / ENGLISH
//  Le site reste écrit en français. En anglais, ce fichier remplace
//  les textes au moment de l'affichage (page, messages, plan 3D, PDF)
//  avec le dictionnaire langue-en.js.
//  Les données enregistrées et les calculs ne sont jamais traduits.
//  Texte absent du dictionnaire = affiché en français : l'ajouter
//  dans langue-en.js ({} = partie variable : nombre, nom…).
//  À charger EN PREMIER, juste après langue-en.js.
// ================================================================
(function () {
  var CLE = 'pulsar_langue';
  var langue = 'fr';
  try { if (localStorage.getItem(CLE) === 'en') langue = 'en'; } catch (e) { /* stockage bloqué : français */ }

  // ---------------------------------------------------------------- Dictionnaire
  var exacts = Object.create(null), modeles = [], memo = new Map();
  var manquants = new Set();   // textes affichés sans traduction complète (voir T.manquants dans la console)
  Object.keys(window.TEXTES_EN || {}).forEach(function (fr) {
    var en = window.TEXTES_EN[fr];
    fr = fr.replace(/\s+/g, ' ');
    if (fr.indexOf('{}') === -1) { exacts[fr] = en; return; }
    modeles.push({ poids: fr.replace(/\{\}/g, '').length, en: en.split('{}'),
      re: new RegExp('^' + fr.split('{}').map(function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('([\\s\\S]*?)') + '$') });
  });
  modeles.sort(function (a, b) { return b.poids - a.poids; });   // le plus précis d'abord

  // Retour des fonctions ci-dessous : { t: texte anglais, manque: nombre de lettres non traduites } ou null
  function lettres(t) { return t.replace(/[^A-Za-zÀ-ÿ]/g, '').length; }

  // Texte connu tel quel, ou modèle avec parties variables (on garde le modèle le plus complet)
  function direct(t, niveau) {
    if (exacts[t] !== undefined) return { t: exacts[t], manque: 0 };
    if (niveau > 5) return null;
    var mieux = null;
    for (var i = 0; i < modeles.length && !(mieux && !mieux.manque); i++) {
      var m = modeles[i].re.exec(t);
      if (!m) continue;
      var r = { t: modeles[i].en[0], manque: 0 };
      for (var k = 1; k < m.length; k++) {
        var c = /^(\s*)([\s\S]*?)(\s*)$/.exec(m[k]), y = morceaux(c[2], niveau + 1);
        r.t += c[1] + y.t + c[3] + modeles[i].en[k]; r.manque += y.manque;
      }
      if (!mieux || r.manque < mieux.manque) mieux = r;
    }
    return mieux;
  }
  // Idem, sans tenir compte de l'icône, de la puce ou de la ponctuation autour
  function sansBords(t, niveau) {
    var r = direct(t, niveau);
    if (r) return r;
    var a = /^([^A-Za-zÀ-ÿ0-9«(]*(?:[IVX]+\. )?)([\s\S]*)$/.exec(t), b = /^([\s\S]*?)([\s:,;.!?…→)»*]*)$/.exec(a[2]);
    if (a[1] && (r = direct(a[2], niveau))) return { t: a[1] + r.t, manque: r.manque };
    if (b[2] && b[1] && (r = direct(b[1], niveau))) return { t: a[1] + r.t + b[2].replace(/^\s+:/, ':'), manque: r.manque };
    return null;
  }
  var SEPARATEURS = [/( · )/, /( — )/, /([.!?] )/, /( : )/, /( • )/, /(, )/, /( \()/];
  function morceaux(t, niveau) {
    if (!/[A-Za-zÀ-ÿ]/.test(t)) return { t: t, manque: 0 };
    var mieux = sansBords(t, niveau);
    if (mieux && !mieux.manque) return mieux;
    if (!mieux) mieux = { t: t, manque: lettres(t) };
    if (niveau > 5) return mieux;
    SEPARATEURS.forEach(function (sep) {
      if (!mieux.manque) return;
      var p = t.split(sep);
      if (p.length < 3) return;
      for (var q = 1; q < p.length; q += 2) if (/^[.!?] $/.test(p[q])) { p[q - 1] += p[q].charAt(0); p[q] = ' '; }
      var essai = { t: '', manque: 0 };
      p.forEach(function (x) { var y = morceaux(x, niveau + 1); essai.t += y.t; essai.manque += y.manque; });
      if (essai.manque < mieux.manque) { essai.t = essai.t.replace(/ : /g, ': '); mieux = essai; }
    });
    return mieux;
  }
  function chercher(t, niveau) {
    if (!/[A-Za-zÀ-ÿ]/.test(t)) return null;
    var r = morceaux(t, niveau);
    if (r.manque > 2 && manquants.size < 500) manquants.add(t);
    return r.t === t ? null : r.t;
  }

  function traduire(texte, niveau) {
    if (typeof texte !== 'string' || !texte) return texte;
    if (texte.indexOf('\n') !== -1 && !niveau && /\S\s*\n\s*\S/.test(texte)) {
      var entier = texte.replace(/\s+/g, ' ').trim();
      if (chercherMemo(entier) === null) return texte.split('\n').map(function (l) { return traduire(l, 1); }).join('\n');
    }
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(texte);
    var en = chercherMemo(m[2].replace(/\s+/g, ' '));
    return en === null ? texte : m[1] + en + m[3];
  }
  function chercherMemo(t) {
    if (!t) return null;
    if (!memo.has(t)) { if (memo.size > 5000) memo.clear(); memo.set(t, null); memo.set(t, chercher(t, 0)); }
    return memo.get(t);
  }
  function T(texte) { return langue === 'en' ? traduire(texte, 0) : texte; }

  // ---------------------------------------------------------------- Page : textes et attributs
  var ATTRIBUTS = ['placeholder', 'title', 'aria-label', 'alt'];
  var origTextes = new WeakMap(), origAttrs = new WeakMap();   // { fr, vu } : texte français et dernier texte affiché

  function ignorer(el) { return !el || /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(el.nodeName) || (el.closest && el.closest('[data-sans-traduction]')); }

  function majTexte(n) {
    if (ignorer(n.parentNode)) return;
    var o = origTextes.get(n);
    if (!o || n.data !== o.vu) { if (langue === 'fr') { if (o) origTextes.delete(n); return; } o = { fr: n.data }; }
    var parent = n.parentNode;
    // <option> sans value : sa valeur est son texte. On la fige en français avant de traduire.
    if (parent.nodeName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', o.fr.replace(/\s+/g, ' ').trim());
    o.vu = T(o.fr);
    origTextes.set(n, o);
    if (n.data !== o.vu) n.data = o.vu;
  }
  function majAttribut(el, a) {
    if (!el.hasAttribute(a) || ignorer(el.nodeName === 'TEXTAREA' ? el.parentNode : el)) return;
    var tous = origAttrs.get(el) || {}, v = el.getAttribute(a), o = tous[a];
    if (!o || v !== o.vu) { if (langue === 'fr') { delete tous[a]; return; } o = { fr: v }; }
    o.vu = T(o.fr);
    tous[a] = o; origAttrs.set(el, tous);
    if (v !== o.vu) el.setAttribute(a, o.vu);
  }
  function majArbre(racine) {
    if (racine.nodeType === 3) return majTexte(racine);
    if (racine.nodeType !== 1) return;
    ATTRIBUTS.forEach(function (a) { majAttribut(racine, a); });
    racine.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(function (el) { ATTRIBUTS.forEach(function (a) { majAttribut(el, a); }); });
    var w = document.createTreeWalker(racine, 4), n, liste = [];
    while ((n = w.nextNode())) liste.push(n);
    liste.forEach(majTexte);
  }
  new MutationObserver(function (l) {
    if (langue === 'fr') return;
    l.forEach(function (m) {
      if (m.type === 'attributes') majAttribut(m.target, m.attributeName);
      else if (m.type === 'characterData') majTexte(m.target);
      else m.addedNodes.forEach(majArbre);
    });
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTS });

  // Texte français d'un élément, quelle que soit la langue affichée
  function texteFr(el) {
    var w = document.createTreeWalker(el, 4), n, r = '';
    while ((n = w.nextNode())) { var o = origTextes.get(n); r += o && o.vu === n.data ? o.fr : n.data; }
    return r;
  }

  // ---------------------------------------------------------------- Messages, plan 3D, PDF
  ['alert', 'confirm', 'prompt'].forEach(function (f) {
    var natif = window[f];
    window[f] = function (message, defaut) { return f === 'prompt' ? natif.call(window, T(message), defaut) : natif.call(window, T(message)); };
  });
  var fillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t) { arguments[0] = T(t); return fillText.apply(this, arguments); };

  function traduireCellule(c) {
    if (typeof c === 'string') return T(c);
    if (Array.isArray(c)) return c.map(traduireCellule);
    if (c && typeof c === 'object' && 'content' in c) { var r = Object.assign({}, c); r.content = traduireCellule(c.content); return r; }
    return c;
  }
  function brancherPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF || window.jspdf.jsPDF.bilingue) return;
    var Origine = window.jspdf.jsPDF;
    var Bilingue = new Proxy(Origine, {
      get: function (c, k) { return k === 'bilingue' ? true : c[k]; },
      construct: function (C, args) {
        var doc = new C(...args), text = doc.text, couper = doc.splitTextToSize, tableau = doc.autoTable;
        doc.text = function (t) { arguments[0] = Array.isArray(t) ? t : T(t); return text.apply(this, arguments); };
        doc.splitTextToSize = function (t) { arguments[0] = T(t); return couper.apply(this, arguments); };
        if (tableau) doc.autoTable = function (o) {
          if (langue === 'en' && o && typeof o === 'object') { o = Object.assign({}, o); ['head', 'body', 'foot'].forEach(function (k) { if (o[k]) o[k] = traduireCellule(o[k]); }); }
          return tableau.call(this, o);
        };
        return doc;
      }
    });
    try { window.jspdf.jsPDF = Bilingue; } catch (e) { /* */ }
    if (window.jspdf.jsPDF !== Bilingue) window.jspdf = Object.assign({}, window.jspdf, { jsPDF: Bilingue });
  }

  // ---------------------------------------------------------------- Noms d'appareils saisis en anglais
  // « Fridge » est reconnu comme « Réfrigérateur » : mêmes heures proposées, même coefficient de démarrage.
  // Le nom affiché reste celui de l'utilisateur. Les noms français passent sans changement.
  var APPAREILS_EN = window.APPAREILS_EN || {};
  var mots = Object.keys(APPAREILS_EN).sort(function (a, b) { return b.length - a.length; });
  var reAppareils = mots.length ? new RegExp('(^|[^a-zà-ÿ])(' + mots.join('|') + ')(?:e?s)?(?![a-zà-ÿ])', 'gi') : null;
  function nomAppareilFr(nom) {
    if (!reAppareils || typeof nom !== 'string') return nom;
    return nom.replace(/[-_]/g, ' ').search(reAppareils) === -1 ? nom
      : nom.replace(/[-_]/g, ' ').replace(reAppareils, function (_, avant, m) { return avant + APPAREILS_EN[m.toLowerCase()]; });
  }
  function brancherAppareils() {
    ['trouverCoeffDemarrage', 'trouverCleCatalogue', 'trouverProfilHoraire', 'trouverProfilCochage', 'nomIndiqueH24'].forEach(function (f) {
      var origine = window[f];
      if (typeof origine !== 'function' || origine.bilingue) return;
      window[f] = function (nom) { return origine(nomAppareilFr(nom)); };
      window[f].bilingue = true;
    });
  }

  // ---------------------------------------------------------------- Bouton FR | EN
  function creerBouton() {
    if (document.getElementById('choix-langue')) return;
    var d = document.createElement('div');
    d.id = 'choix-langue'; d.className = 'choix-langue'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Langue / Language');
    d.setAttribute('data-sans-traduction', '');
    d.innerHTML = '<button type="button" lang="fr" data-langue="fr" title="Français">FR</button><button type="button" lang="en" data-langue="en" title="English">EN</button>';
    d.addEventListener('click', function (e) { var l = e.target.getAttribute('data-langue'); if (l) changerLangue(l); });
    var s = document.createElement('style');
    s.textContent = '.choix-langue{position:absolute;top:12px;right:12px;z-index:1200;display:flex;border:1px solid #1565c0;border-radius:8px;overflow:hidden;background:#fff}' +
      '.choix-langue button{all:unset;box-sizing:border-box;min-width:44px;padding:9px 10px;text-align:center;font:600 14px/1.2 "Segoe UI",Arial,sans-serif;color:#0d2244;cursor:pointer}' +
      '.choix-langue button[aria-pressed="true"]{background:#1565c0;color:#fff}.choix-langue button:focus-visible{outline:3px solid #ff9800;outline-offset:-3px}' +
      // Espace connecté : ne pas couvrir l'état d'enregistrement, passer sous le panneau de l'assistant
      'body.app-connecte .choix-langue{z-index:30}@media (min-width:901px){.statut-sauvegarde{margin-right:112px}}';
    document.head.appendChild(s);
    document.body.appendChild(d);
    majBouton();
  }
  function majBouton() {
    document.documentElement.lang = langue;
    document.querySelectorAll('#choix-langue button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-langue') === langue)); });
  }
  function changerLangue(l) {
    l = l === 'en' ? 'en' : 'fr';
    if (l === langue) return;
    langue = l;
    try { localStorage.setItem(CLE, l); } catch (e) { /* */ }
    majArbre(document.documentElement);
    majBouton();
    window.dispatchEvent(new Event('langue-changee'));
  }

  T.manquants = manquants;
  window.T = T; window.texteFr = texteFr; window.nomAppareilFr = nomAppareilFr;
  window.langueActuelle = function () { return langue; };
  window.changerLangue = changerLangue;
  document.documentElement.lang = langue;
  function demarrer() { creerBouton(); brancherPdf(); brancherAppareils(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
