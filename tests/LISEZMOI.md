# Tests de non-régression — PULSAR-ECO-GROUP-AI

Ce dossier n'est pas utilisé par le site. Il garantit la règle 1.1 : **mêmes entrées = mêmes résultats**.

## Lancer les tests

```bash
cd tests
npm ci
npm test              # moteur (32 cas identiques au code d'origine), cochage, import Excel, irradiation, onduleurs, assistant, secrets
npm run test:accueil  # page d'accueil (structure + captures) — nécessite Google Chrome
npm run test:parcours # parcours dans Chrome : connexion sans blocage, cochage, irradiation, 6 étapes, retour arrière, isolation entre comptes
npm run test:langues  # même projet en français et en anglais : mêmes résultats, aucun texte français oublié (textes : ../langue-en.js)
DENO=/chemin/deno npm run test:serveur   # VRAIES fonctions serveur (assistant Gemini, lire-fiche, creer-compte, irradiation) contre un faux Supabase
DENO=/chemin/deno npm run test:paiement  # abonnement et paiement vérifiés par le serveur, de bout en bout (FedaPay simulé)
```

`npm test` contient aussi `serveur.test.mjs` : requêtes envoyées à Gemini, messages d'erreur (clé invalide, quota, modèle retiré), création de compte, lecture PVGIS / NASA / Solcast.

Pages des modules : `agri.html` et `entreprise.html` sont générées depuis `menage.html` (`npm run pages`).

Base de données : `sql/test-securite.sql` et `sql/test-comptes-irradiation.sql` vérifient la sécurité par utilisateur sur un PostgreSQL local (`psql -f sql/stub-supabase.sql -f ../supabase/migrations/20261129000001_pulsar_base.sql -f ../supabase/migrations/20261130000003_pulsar_comptes_irradiation.sql -f ../supabase/migrations/20261223000004_pulsar_abonnements.sql -f ../supabase/migrations/20261223000005_pulsar_pack_etudiant.sql -f ../supabase/migrations/20261224000006_pulsar_suivi_ventes.sql -f sql/test-securite.sql -f sql/test-comptes-irradiation.sql -f sql/test-abonnements.sql -f sql/test-etudiants.sql -f sql/test-ventes.sql`).

`references/moteur-reference-initiale-aca63fa.json` est la référence du code d'origine : le prédimensionnement, les résultats et le rapport des 32 cas doivent y rester identiques.

`CHROME_PATH` indique Chrome s'il n'est pas dans `/usr/bin/google-chrome`. `ACCUEIL_VISUEL_STRICT=1` rend la comparaison des captures bloquante (à utiliser sur la machine qui a produit les références : les polices varient d'un système à l'autre).

## Ce qui est figé

| Fichier | Contenu |
| --- | --- |
| `references/moteur-reference.json` | Empreinte de `moteur.js` et `coeff-demarrage.js` ; constantes ; 32 cas (prédimensionnement, recommandation, dimensionnement complet, valeurs du rapport) ; profils horaires ; arrangements ; coefficients |
| `references/accueil/` | Captures ordinateur / tablette / mobile, structure et textes, empreintes de `index.html`, `style.css`, logo |
| `references/rapports-avant/` | Rapports PDF de l'ancienne mise en page (avant `rapport-pdf.js`) : liste courte et longue pour chaque module (sans la vue 3D) |

## Si un test échoue

- **Empreinte du moteur** ou **cas Mxx / Exx / Axx** : un résultat de calcul a changé. C'est interdit sans autorisation écrite du propriétaire. Annuler la modification.
- **Profils horaires** ou **catalogues** (`surveilles.test.js`) : évolution prévue (phases 3 et 5) mais à rendre visible. Après accord, refiger avec un motif :
  `node outils/figer-references.js --force --motif "Accord du JJ/MM/AAAA : ..."`
- **Secrets** : retirer la valeur, puis révoquer la clé chez le fournisseur.
