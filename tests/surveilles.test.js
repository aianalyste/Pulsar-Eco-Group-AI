// ================================================================
//  FICHIERS SURVEILLÉS — changements légitimes, mais à signaler.
//  Profils horaires et catalogues vont évoluer (phases 3 et 5) avec
//  l'accord du propriétaire. Ces tests rendent le changement VISIBLE
//  (règle 1.1 : « une programmation différente est une entrée
//  différente ») ; on met alors à jour la référence avec un motif.
// ================================================================
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculerReferences, calculerEmpreintes } = require('./aides/references');
const FIGE = require('./references/moteur-reference.json');

const actuel = calculerReferences();
const ref = FIGE.references;

test('Profils horaires actuels inchangés (évolution prévue en phase 3, sur accord)', () => {
  assert.deepEqual(actuel.profilsHoraires, ref.profilsHoraires);
  assert.deepEqual(actuel.profils, ref.profils);
});

test('Catalogues inchangés depuis la dernière référence', () => {
  assert.deepEqual(actuel.catalogues, ref.catalogues);
});

// La recommandation automatique dépend du catalogue (entrée du moteur) :
// elle change légitimement quand on ajoute des équipements.
for (const id of Object.keys(ref.cas)) {
  test('Cas ' + id + ' : recommandation identique à la dernière référence', () => {
    assert.deepEqual(actuel.cas[id].recommandation, ref.cas[id].recommandation);
  });
}

test('Fichiers rapport.js, catalogues.js, ville-data.js : empreintes connues', () => {
  assert.deepEqual(calculerEmpreintes().surveilles, FIGE.empreintes.surveilles);
});
