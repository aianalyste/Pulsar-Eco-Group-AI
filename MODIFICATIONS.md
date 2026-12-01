# Modifications du 30/11/2026 — fichier par fichier

Base : la livraison précédente (Pulsar-DEPLOY.zip). Les fichiers de calcul **n'ont pas changé** : `moteur.js`, `coeff-demarrage.js`, `cochage.js` et `rapport.js` sont identiques, et les 32 cas de calcul donnent les mêmes résultats qu'à l'origine. La page d'accueil (`index.html`, `style.css`) n'a pas changé non plus.

Les étapes de mise en ligne et l'emplacement des clés sont dans **CONFIGURATION.md**.

## 1. Clé IA : Gemini uniquement

| Fichier | Modification |
| --- | --- |
| `supabase/functions/_shared/gemini.ts` | **Nouveau.** Appels à Google Gemini (texte, photo, vecteurs). La clé est lue dans le secret `GEMINI_API_KEY`, ou sous un autre nom courant (`GOOGLE_API_KEY`…). Si Google retire un modèle, le suivant est essayé automatiquement. Les erreurs sont traduites en français clair. |
| `supabase/functions/assistant/index.ts` | Réécrit pour Gemini (plus rien de Claude). Ajout d'un **diagnostic** (bouton « Tester la connexion »). |
| `supabase/functions/lire-fiche/index.ts` | La lecture de fiche par photo passe par Gemini (vision). |
| `supabase/functions/_shared/cors.ts` | Accepte `ALLOWED_ORIGIN` même si l'adresse contient un chemin. Avant, une adresse avec chemin faisait bloquer les réponses par le navigateur. |
| `supabase/functions/_shared/supabase.ts` | **Nouveau.** Vérification de la session, commune à toutes les fonctions. |
| `supabase/functions/_shared/rag.ts` | Le libellé de la source d'irradiation vient maintenant du projet. |
| `supabase/rag/indexer.mjs` | Les vecteurs de la base documentaire sont calculés avec Gemini (`GEMINI_API_KEY`) au lieu de Voyage. |
| `supabase/config.toml` | **Nouveau.** `verify_jwt = false` pour les 4 fonctions. Sans ce réglage, Supabase répond 401. |
| `assistant-ia.js` | Le panneau s'ouvre depuis le menu de gauche et se fixe au bord droit (plus de bouton flottant). Ajout du bouton « Tester la connexion » et de messages d'erreur précis (fonction non déployée, clé absente, 401…). |
| `lecture-fiche.js` | Utilise le même appel serveur et les mêmes messages clairs. |
| `functions/index.js`, `GUIDE.md`, `GUIDE_V11.md` | Ancienne version Firebase passée à Gemini. Plus aucune mention de clé Claude. |

## 2. Cochage automatique des heures

| Fichier | Modification |
| --- | --- |
| `wizard.js` | Nouvelle fonction `cochageAReproposer`. Le cochage est refait automatiquement si un appareil n'a aucune case cochée, ou si le nombre de cases ne correspond pas au temps saisi. Cela couvre aussi les appareils inconnus et les projets enregistrés avec des heures vides : c'était la cause des appareils non cochés (`ouvrirProjet` remplissait les heures avec 24 cases vides). Les choix faits à la main sont conservés. |

## 3. Interface et tableau de bord

| Fichier | Modification |
| --- | --- |
| `menage.html` | **Menu latéral fixe** à gauche, avec des cartes : Tableau de bord, Nouveau projet, Mes projets, Historique, Statistiques. Quand un projet est ouvert, les étapes 1 à 6 s'y ajoutent, puis Assistant IA et Déconnexion. Le contenu est rangé en cartes séparées. Nouvel écran de connexion. |
| `agri.html`, `entreprise.html` | Générés depuis `menage.html` (seuls les libellés changent) par `tests/outils/generer-pages.js`. |
| `espace.css` | Styles du menu fixe, des cartes, de l'écran de connexion et des choix d'irradiation. **La photo de panneaux solaires n'apparaît plus** une fois connecté (fond uni). Sur téléphone, le menu passe en haut, en grille. |
| `tableau-de-bord.js` | Affichage par entrée du menu (titre, sous-titre, blocs), carte « kWc dimensionnés », démarrage plus sûr après la connexion. |

## 4. Connexion simple, sans blocage

| Fichier | Modification |
| --- | --- |
| `supabase/functions/creer-compte/index.ts` et `_shared/comptes.ts` | **Nouveaux.** Le compte est créé **et activé immédiatement** : aucun email à confirmer, rien à créer à la main. Les anciens comptes « non confirmés » sont débloqués. Protections : mot de passe de 8 caractères minimum, 10 comptes maximum par heure et par connexion, un compte actif n'est jamais modifié. |
| `supabase/migrations/20261130000003_pulsar_comptes_irradiation.sql` | **Nouveau.** Recherche de compte et journal des inscriptions (réservés au serveur), cache d'irradiation. |
| `comptes.js` | Inscription par la fonction `creer-compte` (avec repli sur l'ancien mode si elle n'est pas encore déployée). Activation automatique d'un ancien compte non confirmé à la connexion. Chaque appel est limité à 20 secondes pour que l'écran ne reste jamais bloqué. Le verrou de session qui pouvait figer la connexion après plusieurs clics est supprimé. **Les lignes 14 et 19 (URL et clé Supabase) sont à remettre.** |
| `wizard.js` (partie connexion) | Onglets « J'ai déjà un compte » / « Créer mon compte », formulaire « Mot de passe oublié » avec retour, formulaire « Nouveau mot de passe » (plus de fenêtre `prompt`). Chaque erreur affiche un message simple et un bouton qui fait l'action à faire, par exemple « Créer mon compte avec cet email ». Les boutons sont toujours réactivés. |

## 5. Irradiation

| Fichier | Modification |
| --- | --- |
| `supabase/functions/irradiation/index.ts` et `_shared/irradiation.ts` | **Nouveaux.** Interrogation côté serveur de PVGIS (panneaux inclinés, gratuit), de NASA POWER (moyenne réelle et ciel clair, gratuit) et de Solcast (payant, seulement si `SOLCAST_API_KEY` existe). Les résultats sont gardés en cache. |
| `irradiation-api.js` | Récupère les sources, avec repli sur NASA en direct sans serveur, et affiche les cartes de choix. |
| `ville-input.js` | Option 2 : le client choisit la valeur (PVGIS incliné par défaut, « ciel clair » = valeur haute avec avertissement). Le choix est enregistré dans le projet et réaffiché au retour. |

## 6. Tests ajoutés

`tests/serveur.test.mjs`, `tests/fonctions-serveur.test.mjs` (les vraies fonctions exécutées sous Deno, avec Gemini simulé), `tests/connexion-cochage-irradiation.test.js` (Chrome), `tests/sql/test-comptes-irradiation.sql`, plus la mise à jour de `tests/parcours.test.js`, `tests/fonctions.test.js` et `tests/secrets.test.js`.
