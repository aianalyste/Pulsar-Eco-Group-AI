// Petit serveur statique local : sert le site tel que GitHub Pages le servirait.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { RACINE } = require('./charger');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.jfif': 'image/jpeg', '.svg': 'image/svg+xml' };

function demarrer() {
  return new Promise((ok) => {
    const srv = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const fichier = path.join(RACINE, url === '/' ? 'index.html' : url);
      if (!fichier.startsWith(RACINE) || !fs.existsSync(fichier) || fs.statSync(fichier).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(fichier).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port, fermer: () => srv.close() }));
  });
}

module.exports = { demarrer };
