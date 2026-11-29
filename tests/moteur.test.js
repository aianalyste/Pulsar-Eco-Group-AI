// ================================================================
//  NON-RÉGRESSION DU MOTEUR — règle 1.1 du prompt v1.2
//  Mêmes entrées = mêmes résultats, au chiffre près.
//  Un échec ici signifie qu'un résultat de calcul a changé :
//  NE PAS régénérer les références sans autorisation écrite.
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculerReferences, calculerEmpreintes } = require('./aides/references');
const FIGE = require('./references/moteur-reference.json');

const actuel = calculerReferences();
const ref = FIGE.references;

test('Empreinte de moteur.js et coeff-demarrage.js inchangée', () => {
  assert.deepEqual(calculerEmpreintes().moteur, FIGE.empreintes.moteur,
    'Le fichier du moteur a été modifié. Interdit sans autorisation écrite du propriétaire (règle 1.1).');
});

test('Constantes, coefficients et tables normalisées inchangés', () => {
  assert.deepEqual(actuel.constantes, ref.constantes);
});

test('Au moins 30 cas couvrant les 3 modules', () => {
  const ids = Object.keys(ref.cas);
  assert.ok(ids.length >= 30);
  ['M', 'E', 'A'].forEach((p) => assert.ok(ids.filter((i) => i.startsWith(p)).length >= 10, 'module ' + p));
});

for (const id of Object.keys(ref.cas)) {
  test('Cas ' + id + ' : prédimensionnement et dimensionnement identiques', () => {
    assert.deepEqual(actuel.cas[id].predim, ref.cas[id].predim);
    assert.deepEqual(actuel.cas[id].resultat, ref.cas[id].resultat);
  });
  test('Cas ' + id + ' : valeurs du rapport identiques', () => {
    assert.deepEqual(actuel.rapport[id], ref.rapport[id]);
  });
}

test('Arrangements série / parallèle identiques', () => {
  assert.deepEqual(actuel.arrangements, ref.arrangements);
});

test('Coefficients de démarrage retrouvés à l\'identique', () => {
  assert.deepEqual(actuel.coefficients, ref.coefficients);
});

// ---------------------------------------------------------------
// Preuve permanente : résultats identiques au code d'origine (commit aca63fa)
// ---------------------------------------------------------------
const INITIALE = require('./references/moteur-reference-initiale-aca63fa.json');
test('Empreinte du moteur identique au code d\'origine (aca63fa)', () => {
  assert.deepEqual(calculerEmpreintes().moteur, INITIALE.empreintes.moteur);
});
for (const id of Object.keys(INITIALE.references.cas)) {
  test('Cas ' + id + ' : identique au code d\'origine (prédim, dimensionnement, valeurs du rapport)', () => {
    assert.deepEqual(actuel.cas[id].predim, INITIALE.references.cas[id].predim);
    assert.deepEqual(actuel.cas[id].resultat, INITIALE.references.cas[id].resultat);
    assert.deepEqual(actuel.rapport[id], INITIALE.references.rapport[id]);
  });
}
