// Ouvre la page d'accueil dans Chrome et en extrait ce qui ne doit jamais changer (§1.2).
'use strict';
const { chromium } = require('playwright-core');
const { demarrer } = require('./serveur');

const FORMATS = { ordinateur: { width: 1280, height: 800 }, tablette: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };

function cheminChrome() {
  return process.env.CHROME_PATH || '/usr/bin/google-chrome';
}

async function ouvrirAccueil(fn) {
  const srv = await demarrer();
  const navigateur = await chromium.launch({ executablePath: cheminChrome(), args: ['--font-render-hinting=none'] });
  try {
    return await fn(navigateur, srv.url);
  } finally {
    await navigateur.close();
    srv.fermer();
  }
}

// Structure et textes visibles : logo, titres, 3 cartes, tarifs, contacts
async function structureAccueil(page) {
  return page.evaluate(() => {
    const t = (s) => Array.from(document.querySelectorAll(s)).map((e) => e.textContent.replace(/\s+/g, ' ').trim());
    const a = (s, attr) => Array.from(document.querySelectorAll(s)).map((e) => e.getAttribute(attr));
    return {
      titreOnglet: document.title,
      logo: a('header img#logo', 'src'),
      titres: t('h1, h2, h3'),
      cartes: Array.from(document.querySelectorAll('.cards a.card')).map((c) => ({ lien: c.getAttribute('href'), texte: c.textContent.replace(/\s+/g, ' ').trim() })),
      tarifs: t('#tarifs .pack dl div'),
      liensContact: a('footer .contact a', 'href'),
      textesContact: t('footer .contact a'),
      pied: t('footer small')
    };
  });
}

module.exports = { FORMATS, ouvrirAccueil, structureAccueil };
