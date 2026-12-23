# 📋 PULSAR ECO GROUP — Guide Administrateur Complet

## 🗂️ Structure des fichiers

```
Pulsar-Eco-Group/
├── index.html          → Page d'accueil + choix profil
├── menage.html         → Module Ménage
├── agri.html           → Module Agricole
├── entreprise.html     → Module Entreprises
├── paiement.js         ⭐ Abonnements + FedaPay
├── ai-engine.js        ⭐ Moteur IA (calculs FES12)
├── guide.js            ⭐ Guide interactif avec doigt
├── ville-data.js       ⭐ Base données +60 villes africaines
├── ville-input.js      ⭐ Champ ville + OpenStreetMap
├── menage.js / agri.js / entre.js → Logiques modules
├── form.css / style.css → Styles
└── images/             → Images et panneaux Gemini
```

---

## 1️⃣ à 4️⃣ Abonnements, accès gratuits, tarifs et paiement

L'abonnement est lié au compte du client et vérifié par Supabase. Tout se règle dans Supabase, plus dans `paiement.js` : voir **CONFIGURATION.md, section 8**.

1. Le client ouvre un module et se connecte à son compte
2. Sans abonnement actif, la page des formules s'affiche
3. Il choisit une formule et paie sur la page FedaPay (T-Money ou Flooz)
4. Le serveur vérifie le paiement auprès de FedaPay, puis ouvre l'accès
5. Sur un autre téléphone, il se connecte avec le même compte et retrouve son accès

---

## 5️⃣ Mettre en ligne sur GitHub (sans changer le lien)

### Première mise en ligne
```bash
git init
git add .
git commit -m "Pulsar Eco Group v8 - Version complète"
git branch -M main
git remote add origin https://github.com/blanckombate93-web/Pulsar-Eco-Group.git
git push -u origin main
```
Puis : **Settings → Pages → main → / (root) → Save**

### Mettre à jour (le lien ne change JAMAIS)
```bash
git add .
git commit -m "Description de la modification"
git push
```
Site mis à jour en 2-3 minutes automatiquement.

---

## 6️⃣ Tableau de bord : où modifier chaque chose

| Quoi modifier | Fichier | Chercher |
|---|---|---|
| Accès gratuits | Supabase > SQL Editor | CONFIGURATION.md, section 8 |
| Tarifs abonnement | Supabase > table `pulsar_plans` | CONFIGURATION.md, section 8 |
| Clé FedaPay | Supabase > Edge Functions > Secrets | `FEDAPAY_SECRET_KEY` |
| Données villes | `ville-data.js` | `var VILLES_DATA` |
| Formules calcul IA | `ai-engine.js` | `recalculerMenage` |
| Styles / couleurs | `form.css` et `style.css` | — |
| Contacts footer | Chaque `.html` | section `<footer>` |

---

## 7️⃣ Test de paiement (mode sandbox)

Utilisez ces numéros de test FedaPay sandbox :
- **T-Money test :** 90000000 (PIN: 1234)
- **Flooz test :** 91000000 (PIN: 1234)

---

*Pulsar Eco Group © 2026 — Lomé, Togo*
*Développé avec IA Claude (Anthropic)*
