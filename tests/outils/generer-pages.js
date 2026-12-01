// Génère agri.html et entreprise.html à partir de menage.html (seuls les libellés du module changent).
// Usage : node tests/outils/generer-pages.js
'use strict';
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', '..');
const base = fs.readFileSync(path.join(R, 'menage.html'), 'utf8');
const HINT_MENAGE = /<p class="w-hint" id="hint-appareils">[^<]*<\/p>/;
const pages = {
  'agri.html': { titre: 'Agricole', type: 'Agricole',
    hint: 'Indiquez vos équipements agricoles (pompe, éclairage, ventilation...) avec leur temps d\'utilisation quotidien réel. Les heures convenables sont proposées automatiquement (colonne « Heures proposées »), modifiables à l\'étape 2.' },
  'entreprise.html': { titre: 'Entreprise &amp; Institution', type: 'Entreprise &amp; Institution',
    hint: 'Indiquez vos équipements (climatisation, serveurs, machines...) avec leur temps d\'utilisation quotidien. Les heures convenables sont proposées automatiquement (colonne « Heures proposées »), modifiables à l\'étape 2.' }
};
for (const [fichier, p] of Object.entries(pages)) {
  let h = base
    .replace('<title>Ménage — Pulsar Eco Group AI</title>', `<title>${p.titre} — Pulsar Eco Group AI</title>`)
    .replace('<h2>Ménage</h2>', `<h2>${p.titre}</h2>`)
    .replace('<h1 id="titre-wizard" data-type="Ménage">Ménage</h1>', `<h1 id="titre-wizard" data-type="${p.type}">${p.titre}</h1>`)
    .replace(HINT_MENAGE, `<p class="w-hint" id="hint-appareils">${p.hint}</p>`);
  if (h === base) throw new Error('Aucun remplacement pour ' + fichier);
  fs.writeFileSync(path.join(R, fichier), h);
  console.log('Généré :', fichier);
}
