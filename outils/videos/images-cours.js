// Images des leçons : node images-cours.js <dossier de travail>   (CHROME_PATH si besoin)
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require(path.join(__dirname, '../../tests/node_modules/playwright-core'));
const LECONS = require('./scenes-cours');
const LOGO = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, '../../images/Pulsar Icon.jpeg')).toString('base64');
const CSS = fs.readFileSync(path.join(__dirname, 'style-video.css'), 'utf8');

(async () => {
  const travail = path.resolve(process.argv[2]);
  const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  await Promise.all(Object.entries(LECONS).map(async ([nom, lecon]) => {
    const page = await nav.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
    const total = lecon.scenes.reduce((s, x) => s + x.dits.length, 0), etapes = [];
    for (const [i, sc] of lecon.scenes.entries()) {
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}</style><body class="${sc.plein ? 'couverture' : ''}"><header><img src="${LOGO}">${lecon.nom}<span>PULSAR-ECO-GROUP-AI</span></header><main>${sc.html}</main><div id="barre"></div>`);
      const trop = await page.evaluate(() => { const m = document.querySelector('main'); return m.scrollHeight > m.clientHeight || m.scrollWidth > m.clientWidth; });
      if (trop) console.log('DÉBORDE', nom, i);
      for (const [n, [fr, en]] of sc.dits.entries()) {
        await page.evaluate(([n, part]) => {
          document.querySelectorAll('[data-s]').forEach((e) => e.classList.toggle('vu', +e.dataset.s <= n));
          document.querySelectorAll('[data-f]').forEach((e) => e.classList.toggle('foyer', +e.dataset.f === n));
          document.getElementById('barre').style.width = part * 100 + '%';
        }, [n, (etapes.length + 1) / total]);
        const image = path.join(travail, `${nom}-${i}-${n}.png`);
        await page.screenshot({ path: image });
        etapes.push({ image, fr, en, pause: n === 0 && sc.pause ? sc.pause : 0 });
      }
    }
    fs.writeFileSync(path.join(travail, nom + '.json'), JSON.stringify(etapes));
  }));
  await nav.close();
})();
