# PULSAR-ECO-GROUP-AI — Configuration avant redéploiement

Ce fichier dit **exactement où mettre chaque clé** et comment activer chaque fonction. Aucune vraie clé n'est dans le code : à chaque endroit à remplir, vous trouverez le commentaire `⚠️ REMPLACE ICI PAR TA VRAIE CLÉ AVANT DE REDÉPLOYER`.

---

## 1. Où mettre chaque clé (tableau récapitulatif)

| Où | Quoi | Valeur | Où la trouver |
| --- | --- | --- | --- |
| `comptes.js` ligne 14 | `SUPABASE_URL` | URL de votre projet Supabase | Supabase > Project Settings > API > Project URL |
| `comptes.js` ligne 19 | `SUPABASE_ANON_KEY` | Clé **anon public** (ou `sb_publishable_…`) | Supabase > Project Settings > API |
| **Secret Supabase** | `FEDAPAY_SECRET_KEY` | Clé **secrète** FedaPay (`sk_live_…`, ou `sk_sandbox_…` pour les tests) | FedaPay > Paramètres > Clés API |
| **Secret Supabase** (essais) | `FEDAPAY_SANDBOX_KEY` | Clé de test `sk_sandbox_…`. Prioritaire tant qu'elle existe : **la supprimer avant d'encaisser en réel** | FedaPay sandbox > Clés API |
| **Secret Supabase** | `FEDAPAY_WEBHOOK_SECRET` | Secret du webhook FedaPay | FedaPay > Webhooks (section 8) |
| **Secret Supabase** | `GEMINI_API_KEY` | Votre clé Google Gemini (assistant IA + lecture de fiche par photo) | https://aistudio.google.com/apikey |
| Secret Supabase (facultatif, **payant**) | `SOLCAST_API_KEY` | Clé Solcast (irradiation satellite payante) | https://toolkit.solcast.com.au |
| Secret Supabase (facultatif) | `ALLOWED_ORIGIN` | `https://aianalyste.github.io` | — |
| Secret Supabase (facultatif) | `GEMINI_MODEL` | Forcer un modèle, ex. `gemini-3.5-flash` | — |

⚠️ **Important après avoir décompressé le ZIP** : `comptes.js` contient de nouveau des valeurs « A_REMPLACER ». Remettez-y **votre URL Supabase (ligne 14) et votre clé anon (ligne 19)**, sinon le site repasse en mode démonstration.

Les secrets Supabase ne vont **jamais** dans un fichier du site : ils se saisissent dans **Supabase > Edge Functions > Secrets** (bouton « Add new secret »), ou en ligne de commande avec `supabase secrets set NOM=VALEUR`.

Les anciennes clés FedaPay et Firebase sont encore visibles dans l'historique Git et sur GitHub : régénérez-les avant de mettre les nouvelles. L'ancienne configuration Claude (`ANTHROPIC_API_KEY`, `VOYAGE_API_KEY`) n'est plus utilisée nulle part : vous pouvez supprimer ces secrets dans Supabase.

---

## 2. Base de données Supabase (à faire une fois)

**Supabase > SQL Editor**, exécutez dans l'ordre (si les deux premiers ont déjà été exécutés, lancez seulement le 3) :

1. `supabase/migrations/20261129000001_pulsar_base.sql` — projets, historique, catalogue, sécurité par utilisateur
2. `supabase/migrations/20261129000002_pulsar_rag.sql` — base documentaire de l'assistant
3. `supabase/migrations/20261130000003_pulsar_comptes_irradiation.sql` — **nouveau** : création de compte immédiate + cache d'irradiation
4. `supabase/migrations/20261223000004_pulsar_abonnements.sql` — **nouveau** : abonnements et paiements vérifiés par le serveur
5. `supabase/migrations/20261223000005_pulsar_pack_etudiant.sql` — **nouveau** : pack Étudiant
6. `supabase/migrations/20261224000006_pulsar_suivi_ventes.sql` — **nouveau** : reçus et suivi des ventes

---

## 3. Déployer les 6 fonctions serveur

Installez la CLI Supabase (https://supabase.com/docs/guides/cli), puis dans le dossier du projet :

```bash
supabase login
supabase link --project-ref VOTRE_REF_PROJET          # la référence est dans l'URL : https://VOTRE_REF_PROJET.supabase.co
supabase functions deploy assistant    --no-verify-jwt
supabase functions deploy lire-fiche   --no-verify-jwt
supabase functions deploy creer-compte --no-verify-jwt
supabase functions deploy irradiation  --no-verify-jwt
supabase functions deploy paiement     --no-verify-jwt
supabase functions deploy fedapay-webhook --no-verify-jwt
```

`--no-verify-jwt` est obligatoire (aussi réglé dans `supabase/config.toml`) : chaque fonction vérifie elle-même la session, et `creer-compte` doit répondre à un client qui n'a pas encore de compte. Sans ce réglage, Supabase bloque les appels (erreur 401).

---

## 4. Assistant IA avec Gemini (point 1)

**Pourquoi ça ne marchait pas** : l'ancien code lisait uniquement `ANTHROPIC_API_KEY` (Claude). Votre clé Gemini n'était donc jamais lue. Tout passe maintenant par Gemini (`supabase/functions/_shared/gemini.ts`).

1. Créez la clé sur https://aistudio.google.com/apikey (« Create API key »).
2. Supabase > Edge Functions > Secrets > **Add new secret** : nom `GEMINI_API_KEY`, valeur = votre clé. (Si vous l'avez déjà enregistrée sous `GOOGLE_API_KEY`, `GOOGLE_GEMINI_API_KEY`, `GEMINI_KEY` ou `CLE_GEMINI`, elle est aussi reconnue.)
3. Déployez les fonctions (section 3).
4. **Testez** : connectez-vous au site > menu de gauche **Assistant IA** > bouton **Tester la connexion**. Le panneau affiche : fonction déployée, clé trouvée (nom du secret, jamais la clé), réponse de Gemini, modèle utilisé. S'il y a un problème, le message dit quoi corriger (clé invalide, quota dépassé, fonction non déployée, adresse du site refusée…).

Test sans le site (remplacez les 2 valeurs) :
```bash
curl -X POST "https://VOTRE_REF_PROJET.supabase.co/functions/v1/assistant" \
  -H "Content-Type: application/json" -H "apikey: VOTRE_CLE_ANON" \
  -d '{"diagnostic": true}'
```

Modèle : le code essaie `gemini-flash-latest` (toujours le dernier modèle Flash de Google), puis d'autres modèles récents si Google en retire un. Coût : Gemini a un niveau gratuit limité en nombre de requêtes ; au-delà, paiement à l'usage (https://ai.google.dev/gemini-api/docs/pricing).

**Utilisation** : ouvrez un projet, cliquez **Assistant IA** dans le menu de gauche, posez une question (ex. « Mon onduleur est-il adapté ? »). L'assistant lit le projet enregistré et la base documentaire, et cite ses sources.

---

## 5. Connexion des clients sans email ni blocage (point 4)

Avec la fonction `creer-compte` déployée et la migration 3 exécutée :
- le client clique **Créer mon compte**, tape son email et un mot de passe (8 caractères min.) → son compte est créé **et activé tout de suite**, il entre directement. Aucun email à ouvrir, rien à faire de votre côté ;
- les clients bloqués avec l'ancien système (compte « non confirmé ») sont débloqués automatiquement à leur prochaine connexion ou création de compte ;
- sécurité : mot de passe de 8 caractères minimum, 10 créations de compte maximum par heure et par connexion internet, un compte actif n'est jamais modifié, chaque client ne voit que ses projets.

Réglages conseillés dans **Supabase > Authentication** :
1. **Sign In / Providers > Email** : désactivez **Confirm email** (inutile désormais).
2. **URL Configuration** : *Site URL* = `https://aianalyste.github.io/Pulsar-Eco-Group-AI/`, et ajoutez la même adresse dans *Redirect URLs* (pour le lien « Mot de passe oublié »).
3. **Mot de passe oublié** : le service d'email intégré de Supabase n'envoie que quelques emails par heure et seulement aux membres de votre équipe Supabase. Pour que les clients reçoivent le lien, branchez un service d'email gratuit : **Authentication > Emails > SMTP Settings** (ex. Brevo : 300 emails/jour gratuits ; hôte `smtp-relay.brevo.com`, port `587`, identifiant et clé SMTP fournis par Brevo).

---

## 6. Irradiation réelle (point 5)

### Ce que disent les sources fiables pour Lomé

| Source | Valeur pour Lomé (kWh/m²/jour) |
| --- | --- |
| PDF Afrique du site (Option 1) | 6,13 |
| NASA (moyenne mensuelle, via gaisma.com) | meilleur mois 5,97 (février) ; moyenne annuelle ≈ 5,1 |
| Données climatiques (unipage.net) | 22 MJ/m²/jour de février à mai ≈ 6,1 |
| Profilesolar (NASA, panneaux inclinés 6°) | printemps 5,63 |
| Université de Lomé, mesures au sol (Amou et al., 2010) | moyenne annuelle 4,39 |

Conclusion honnête : aucune source fiable ne donne une **moyenne mensuelle** de 7,2 pour Lomé. Environ **6,2–6,3** correspond au meilleur mois sur des panneaux **inclinés** (calcul PVGIS), et **≈ 7** correspond aux **journées de ciel clair** (NASA « ciel clair ») : c'est une valeur réelle, mais celle des meilleurs jours.

### Les sources proposées dans l'Option 2

Le client tape la ville, clique **Rechercher l'irradiation**, puis choisit la valeur dans une liste (toutes sont des données satellite réelles). La valeur choisie remplace l'irradiation du calcul ; les formules du moteur ne changent pas.

| Choix | Valeur attendue pour Lomé | Prix | Clé |
| --- | --- | --- | --- |
| PVGIS — panneaux inclinés à l'angle optimal, meilleur mois (**choisi par défaut**) | ≈ 6,2 | Gratuit | Aucune |
| NASA POWER — jours de ciel clair (« valeur haute ») | ≈ 7 | Gratuit | Aucune |
| NASA POWER — moyenne réelle, plan horizontal | ≈ 6,0 | Gratuit | Aucune |
| Solcast — panneaux inclinés (moyenne et ciel clair) | ≈ 6,2 / ≈ 7 | **Payant** | `SOLCAST_API_KEY` |

Les valeurs « attendues » viennent des sources ci-dessus : je n'ai pas pu interroger PVGIS ni NASA en direct depuis mon environnement de travail. Le premier essai sur le site affichera les valeurs exactes, mois par mois.

Avec « ciel clair », un avertissement s'affiche : le système est dimensionné pour les meilleurs jours et produira moins par temps couvert.

### Solcast (payant) : comment l'activer

1. Créez un compte sur https://toolkit.solcast.com.au/register (choisissez un compte commercial).
2. Copiez votre clé API (Account > API Key).
3. Supabase > Edge Functions > Secrets : `SOLCAST_API_KEY` = votre clé. Le choix « Solcast » apparaît alors automatiquement, avec le badge « Payant ».
4. Prix : l'accès gratuit des comptes commerciaux comprend **2 années types (TMY) par mois**. Au-delà, les abonnements sont **sur devis** (https://solcast.com/pricing/tmy). Chaque ville est gardée en cache 1 an : une même ville ne coûte qu'une requête par an.

Autre service payant comparable, également sur devis : Solargis (https://solargis.com/pricing/evaluate/api).

---

## 7. Base documentaire de l'assistant (facultatif)

Ajoutez vos guides et fiches (PDF, Word, Markdown) dans `supabase/rag/documents/`, puis :
```bash
cd supabase/rag && npm install
SUPABASE_URL=https://VOTRE_REF_PROJET.supabase.co SUPABASE_SERVICE_ROLE_KEY=VOTRE_CLE_SERVICE_ROLE GEMINI_API_KEY=VOTRE_CLE_GEMINI node indexer.mjs
```
La clé `service_role` est secrète : tapez-la seulement dans le terminal, jamais dans un fichier.

---

## 8. Abonnements et paiement vérifiés par Supabase

L'accès dépend du **compte** du client, plus de son téléphone. Le serveur interroge FedaPay avant d'ouvrir l'accès : une donnée modifiée dans le navigateur n'a plus d'effet.

### Mise en service — respectez cet ordre

⚠️ Publiez le site **en dernier**. Si le site est publié avant les étapes 1 à 4, plus aucun client ne peut entrer. Dès l'étape 1, un compte sans abonnement ne peut plus enregistrer de projet : enchaînez les étapes à une heure calme.

1. **SQL Editor** : exécutez `supabase/migrations/20261223000004_pulsar_abonnements.sql`, puis `20261223000005_pulsar_pack_etudiant.sql`.
2. **SQL Editor** : redonnez l'accès aux personnes concernées (compte gratuit, client qui a déjà payé). Elles doivent d'abord avoir un compte sur le site :
   ```sql
   select public.pulsar_accorder_acces('client@exemple.com');          -- illimité
   select public.pulsar_accorder_acces('client@exemple.com', 'pro_mois');  -- pro_jour, pro_semaine, pro_mois, etu_jour, etu_semaine ou etu_mois
   select public.pulsar_retirer_acces('client@exemple.com');           -- retirer
   ```
3. **Edge Functions > Secrets** : créez `FEDAPAY_SECRET_KEY` avec une clé **neuve** (l'ancienne est visible dans l'historique GitHub : révoquez-la chez FedaPay). Une clé `sk_sandbox_…` passe automatiquement en mode test : à ne pas laisser en production, les faux paiements ouvriraient l'accès.
4. Déployez `paiement`, `fedapay-webhook`, `assistant` et `lire-fiche` (section 3).
5. **FedaPay > Webhooks** : ajoutez `https://VOTRE_REF_PROJET.supabase.co/functions/v1/fedapay-webhook`, événement `transaction.approved`, puis copiez son secret dans le secret Supabase `FEDAPAY_WEBHOOK_SECRET`. L'accès s'ouvre ainsi même si le client ferme la page juste après avoir payé.
6. Publiez le site, puis faites un vrai paiement « 1 Jour » pour contrôler.

### Au quotidien

- **Changer un prix** : Supabase > Table Editor > `pulsar_plans`, colonne `prix`. Le site l'affiche tout de suite.
- **Pack Étudiant** : au premier achat, le client donne son établissement et son numéro d'étudiant et signe une déclaration sur l'honneur. L'accès s'ouvre dès le paiement, 24 h/24. Un numéro ne sert qu'à un compte. Ce contrôle n'interroge pas l'université : parcourez de temps en temps la table `etudiants` et bloquez les fausses déclarations :
  ```sql
  select public.pulsar_bloquer_etudiant('client@exemple.com');  -- ajoutez pulsar_retirer_acces pour couper aussi l'accès en cours
  ```
- **Limite du pack Étudiant** (migration 7, `20261224000007_pulsar_packs.sql`) : 5 dimensionnements avec un jour, 25 avec une semaine, 100 avec un mois. Un dimensionnement = une liste d'appareils et un lieu ; relancer le même calcul ne compte pas. Pour changer une limite : colonne `quota` de `pulsar_plans`. Redéployez la fonction `paiement` après cette migration, puis publiez le site.
- **Devis** : Pulsar ne propose aucun prix. Chaque professionnel saisit les siens ; ils sont gardés par compte dans `profils_pro`.
- **Vidéos** : dossier `videos/` (MP4, sous-titres français et anglais). Le pack Professionnel voit la vidéo de la plateforme, le pack Étudiant voit les cinq cours. Voix de synthèse SIWIS (Université d'Édimbourg, licence CC BY 4.0).
- **Voir les paiements** : table `paiements` (`statut` = `valide` quand FedaPay a confirmé). **Voir les abonnés** : table `abonnements`.
- **Abonnement terminé** : les projets du client sont conservés ; il les retrouve en renouvelant.
- **Remboursement** : il ne coupe pas un accès déjà ouvert ; utilisez `pulsar_retirer_acces`.

### Limite à connaître

Les fichiers de calcul (`moteur.js`, catalogues) sont envoyés au navigateur : une personne très technique peut encore les télécharger et les lancer hors du site. Les comptes, projets, paiements, l'assistant IA et la lecture de fiche sont protégés par le serveur.

### Reçus et suivi des ventes

- Chaque client télécharge ses reçus dans **Mes paiements**. Un paiement de test donne un reçu marqué « PAIEMENT DE TEST ».
- **Suivi des ventes** n'apparaît que pour les comptes administrateurs, et la base refuse les autres. Dans **SQL Editor** : `select public.pulsar_nommer_admin('moi@exemple.com');` (pour retirer : `select public.pulsar_nommer_admin('moi@exemple.com', false);`). Le compte doit aussi avoir un accès actif, par exemple `select public.pulsar_accorder_acces('moi@exemple.com');`.
- Ordre de mise en service : migration 6, puis la fonction `paiement`, puis le site.

---

## 9. Redéployer le site

```bash
git add .
git commit -m "Pulsar : Gemini, cochage, tableau de bord, connexion simple, irradiation"
git push
```

## 10. Vérifier (tests fournis)

```bash
cd tests && npm ci
npm test               # calculs identiques au code d'origine + fonctions serveur + nouvelles fonctions
npm run test:parcours  # parcours complets dans Chrome (connexion, cochage, irradiation, 6 étapes)
npm run test:accueil   # page d'accueil conforme à la référence, tarifs identiques à la base
DENO=/chemin/vers/deno npm run test:paiement  # abonnement et paiement de bout en bout (FedaPay simulé)
DENO=/chemin/vers/deno npm run test:serveur   # exécute les vraies fonctions serveur (Gemini simulé)
```
