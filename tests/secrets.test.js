// ================================================================
//  AUCUN SECRET DANS LE DÉPÔT — §3 du prompt (« aucun secret dans le
//  frontend ou le dépôt »). Analyse les fichiers suivis par Git.
//  Les clés PUBLIQUES (FedaPay pk_..., configuration web Firebase)
//  sont autorisées : elles sont conçues pour être visibles.
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { RACINE } = require('./aides/charger');

const MOTIFS = [
  { nom: 'Clé secrète FedaPay', re: /\bsk_(live|sandbox)_[A-Za-z0-9_-]{8,}/ },
  { nom: 'Clé API Anthropic', re: /\bsk-ant-[A-Za-z0-9_-]{10,}/ },
  { nom: 'Clé API OpenAI', re: /\bsk-(proj-)?[A-Za-z0-9]{20,}/ },
  { nom: 'Clé privée', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { nom: 'Jeton GitHub', re: /\bgh[pousr]_[A-Za-z0-9]{30,}/ },
  { nom: 'Clé de service Supabase / JWT service_role', re: /service_role[^\n]{0,40}eyJ[A-Za-z0-9_-]{20,}/ },
  { nom: 'Clé API Google (Gemini / Firebase)', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { nom: 'Mot de passe en clair', re: /(password|mot_?de_?passe|mdp)\s*[:=]\s*['"][^'"\s]{6,}['"]/i, horsTests: true }
];
const EXTENSIONS = /\.(js|mjs|cjs|ts|html|css|md|json|yml|yaml|toml|env|txt|sql|sh)$/i;

function fichiersSuivis() {
  try {
    return execSync('git ls-files -co --exclude-standard', { cwd: RACINE, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch (e) {
    return [];
  }
}

test('Aucun secret dans les fichiers du dépôt', () => {
  const trouves = [];
  fichiersSuivis()
    .filter((f) => EXTENSIONS.test(f) && !f.includes('node_modules/') && !f.endsWith('package-lock.json') && f !== 'tests/secrets.test.js')
    .forEach((f) => {
      const txt = fs.readFileSync(path.join(RACINE, f), 'utf8');
      txt.split('\n').forEach((ligne, i) => {
        MOTIFS.forEach((m) => {
          if (m.horsTests && f.startsWith('tests/')) return;   // comptes fictifs des tests automatiques
          if (m.re.test(ligne)) trouves.push(f + ':' + (i + 1) + ' — ' + m.nom);
        });
      });
    });
  assert.deepEqual(trouves, [], 'Secrets détectés :\n' + trouves.join('\n'));
});
