# PULSAR ECO GROUP — Configuration avant redéploiement

Les vraies clés FedaPay et Firebase ont été retirées du projet. Le site fonctionne tout de suite en **mode démonstration local** : les comptes et projets restent dans le navigateur. Pour le mettre en production, remplacez les valeurs ci-dessous.

## 1. Où changer les clés (tableau récapitulatif)

| Fichier | Ligne / variable | Valeur à mettre | Où la trouver |
| --- | --- | --- | --- |
| `paiement.js` | `FEDAPAY_PUBLIC_KEY = 'CLE_PUBLIQUE_FEDAPAY_LIVE_A_REMPLACER'` | Clé **publique LIVE** FedaPay (`pk_live_...`) | Tableau de bord FedaPay > Paramètres > Clés API |
| `paiement.js` | ligne commentée `CLE_PUBLIQUE_FEDAPAY_SANDBOX_A_REMPLACER` | Clé **publique sandbox** (`pk_sandbox_...`), pour les tests seulement | Idem, mode Test |
| `comptes.js` | `SUPABASE_URL = 'https://VOTRE_PROJET_A_REMPLACER.supabase.co'` | URL du projet Supabase | Supabase > Project Settings > API > Project URL |
| `comptes.js` | `SUPABASE_ANON_KEY = 'SUPABASE_ANON_KEY_A_REMPLACER'` | Clé **anon public** | Supabase > Project Settings > API > anon public |
| `comptes.js` | bloc commenté `firebaseConfig` (`FIREBASE_API_KEY_A_REMPLACER`…) | Seulement si vous réactivez Firebase (non utilisé par le site) | Console Firebase |
| Secrets Supabase (jamais dans un fichier) | `ANTHROPIC_API_KEY` | Clé API Claude (assistant IA + lecture de fiche) | console.anthropic.com |
| Secrets Supabase | `VOYAGE_API_KEY` (facultatif) | Clé Voyage AI (recherche sémantique du RAG) | dash.voyageai.com |
| Secrets Supabase | `ALLOWED_ORIGIN` | Adresse du site, ex. `https://aianalyste.github.io` | — |
| Secrets Supabase (si besoin serveur) | `FEDAPAY_SECRET_KEY` | Clé **secrète** FedaPay — jamais dans le code du site | Tableau de bord FedaPay |

Chaque emplacement est marqué dans le code par le commentaire `⚠️ REMPLACE ICI PAR TA VRAIE CLÉ AVANT DE REDÉPLOYER`.

Important : les anciennes clés restent visibles dans l'historique Git et sur GitHub. Régénérez-les dans FedaPay (et dans Firebase si le projet est conservé) avant de mettre les nouvelles.

## 2. Créer la base Supabase (gratuit)

1. Créez un compte sur https://supabase.com puis **New project** (région la plus proche).
2. **SQL Editor** > collez et exécutez, dans l'ordre :
   - `supabase/migrations/20261129000001_pulsar_base.sql` (projets, historique, catalogue partagé, sécurité par utilisateur) ;
   - `supabase/migrations/20261129000002_pulsar_rag.sql` (base documentaire de l'assistant IA).
3. **Authentication > Providers > Email** : activé. **Authentication > URL Configuration** : *Site URL* = adresse de votre site (ex. `https://aianalyste.github.io/Pulsar-Eco-Group-AI/`), et ajoutez-la dans *Redirect URLs* (pour la confirmation d'email et la réinitialisation du mot de passe).
4. Copiez l'URL et la clé anon public dans `comptes.js` (tableau ci-dessus).

## 3. Assistant IA et lecture de fiche par photo (fonctions serveur)

Installez la CLI Supabase (https://supabase.com/docs/guides/cli), puis dans le dossier du projet :

```bash
supabase login
supabase link --project-ref VOTRE_REF_PROJET
supabase secrets set ANTHROPIC_API_KEY=VOTRE_CLE_ANTHROPIC
supabase secrets set VOYAGE_API_KEY=VOTRE_CLE_VOYAGE        # facultatif
supabase secrets set ALLOWED_ORIGIN=https://aianalyste.github.io
supabase functions deploy assistant
supabase functions deploy lire-fiche
```

## 4. Remplir la base documentaire (RAG)

Les documents de départ sont dans `supabase/rag/documents/` (fiches onduleurs de la liste du client, méthode de calcul, guide). Ajoutez-y vos guides, normes et catalogues fabricants (PDF, Word, Markdown), puis :

```bash
cd supabase/rag
npm install
SUPABASE_URL=https://VOTRE_PROJET.supabase.co SUPABASE_SERVICE_ROLE_KEY=VOTRE_CLE_SERVICE_ROLE VOYAGE_API_KEY=VOTRE_CLE_VOYAGE node indexer.mjs
```

La clé `service_role` est secrète : tapez-la seulement dans le terminal, jamais dans un fichier du dépôt. Relancez la commande après chaque ajout de document.

## 5. Redéployer

```bash
git add .
git commit -m "Mise à jour Pulsar : backend Supabase, tableau de bord, cochage, Excel, irradiation, onduleurs, assistant IA"
git push
```

## 6. Vérifier (tests fournis)

```bash
cd tests && npm ci
npm test               # calculs identiques au code d'origine + nouvelles fonctions
npm run test:accueil   # page d'accueil inchangée (Google Chrome requis)
npm run test:parcours  # parcours complet dans Chrome (mode démonstration)
```
