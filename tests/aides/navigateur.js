// Ouvre le site dans Chrome, hors ligne : les bibliothèques des CDN sont servies depuis node_modules.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const { demarrer } = require('./serveur');

const NM = path.join(__dirname, '..', 'node_modules');
const CDN = [
  [/supabase-js@2\/dist\/umd\/supabase\.min\.js/, path.join(NM, '@supabase/supabase-js/dist/umd/supabase.js')],
  [/xlsx\.full\.min\.js/, path.join(NM, 'xlsx/dist/xlsx.full.min.js')],
  [/jspdf\/2\.5\.1\/jspdf\.umd\.min\.js/, path.join(NM, 'jspdf/dist/jspdf.umd.min.js')],
  [/jspdf-autotable\/3\.8\.2\/jspdf\.plugin\.autotable\.min\.js/, path.join(NM, 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js')]
];

async function ouvrirSite(fn) {
  const srv = await demarrer();
  const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.url)) return route.continue();
    const local = CDN.find(([re]) => re.test(url));
    if (local) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(local[1]) });
    return route.fulfill({ status: 503, body: '' });   // aucun appel externe pendant les tests
  });
  const erreurs = [];
  try {
    return await fn(ctx, srv.url, erreurs);
  } finally {
    await nav.close();
    srv.fermer();
  }
}

module.exports = { ouvrirSite };
