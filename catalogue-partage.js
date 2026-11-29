// ================================================================
//  PULSAR ECO GROUP — CATALOGUES PARTAGÉS (Supabase)
//  Quand un utilisateur ajoute un panneau / une batterie / un onduleur
//  via « + Nouveau », l'élément devient visible par TOUS les
//  utilisateurs. Personne ne peut modifier ni supprimer un élément
//  partagé (règle appliquée par la base, voir supabase/migrations/).
//  ⚠️ Doit être chargé APRÈS comptes.js
// ================================================================

function chargerCataloguesPartages() {
  if (!backendEstConfigure()) { chargerCataloguesPersonnalises(); return Promise.resolve(); }
  var cibles = { panneaux: PANNEAUX_CATALOGUE, batteries: BATTERIES_CATALOGUE, onduleurs: ONDULEURS_CATALOGUE };
  return _sb.from('catalogue_partage').select('id,categorie,donnees,date_ajout').order('date_ajout', { ascending: true })
    .then(function (r) {
      if (r.error) throw r.error;
      r.data.forEach(function (ligne) {
        var cible = cibles[ligne.categorie];
        if (!cible || cible.some(function (c) { return c.id === ligne.id; })) return;
        var d = Object.assign({}, ligne.donnees, { id: ligne.id, source: 'ajouté par un utilisateur' });
        cible.push(d);
      });
    })
    .catch(function (e) { console.warn('Chargement du catalogue partagé échoué :', e.message); });
}

// categorie: 'panneaux' | 'batteries' | 'onduleurs' ; callback(composantEnregistré)
function sauvegarderComposantPartage(categorie, composant, tableauLocal, callback) {
  if (!backendEstConfigure()) {
    var savedLocal = sauvegarderComposantPersonnalise(categorie, composant);
    tableauLocal.push(savedLocal);
    alert('⚠️ Mode démonstration local : cet ajout reste sur cet appareil. Configurez Supabase (comptes.js) pour le partager.');
    callback(savedLocal);
    return;
  }
  var donnees = JSON.parse(JSON.stringify(composant));
  delete donnees.id; delete donnees.source;
  _sb.from('catalogue_partage').insert({ categorie: categorie, donnees: donnees }).select('id').single()
    .then(function (r) {
      if (r.error) throw r.error;
      composant.id = r.data.id;
      composant.source = 'ajouté par un utilisateur';
      tableauLocal.push(composant);
      callback(composant);
    })
    .catch(function (e) {
      alert('⚠️ Échec de l\'enregistrement partagé (' + e.message + '). Ajout conservé sur cet appareil uniquement.');
      var savedLocal = sauvegarderComposantPersonnalise(categorie, composant);
      tableauLocal.push(savedLocal);
      callback(savedLocal);
    });
}
