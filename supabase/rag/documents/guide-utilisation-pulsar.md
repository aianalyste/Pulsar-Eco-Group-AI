---
titre: Guide d'utilisation de la plateforme PULSAR-ECO-GROUP-AI
source: Plateforme PULSAR-ECO-GROUP-AI — guide intégré
categorie: guide
---

# Parcours
Après connexion, le tableau de bord propose : Créer un nouveau projet, Mes projets, Historique et Statistiques. Chaque projet reçoit un identifiant unique et une référence lisible du type PEG-2026-000123. Les étapes sont : 1. Ville et Appareils, 2. Heures d'utilisation, 3. Panneaux, 4. Onduleurs, 5. Batteries, 6. Validation. Le projet est enregistré à chaque clic sur Suivant ou Retour ; on peut revenir à n'importe quelle étape déjà visitée sans rien perdre, y compris avec le bouton retour du navigateur.

# Irradiation : deux options
Option 1 (par défaut) : données fixes du PDF interne pour les villes d'Afrique, valeur maximale saisonnière. Option 2 : Météo mondiale en direct via l'API NASA POWER (toutes les villes du monde) ; la plateforme affiche les 12 valeurs mensuelles, la moyenne, le mois le plus faible, et retient la valeur mensuelle maximale pour le calcul, sur le même principe que l'Option 1. Si l'irradiation change après un calcul, les résultats sont marqués « à recalculer ».

# Cochage automatique des heures
Le nombre d'heures saisi est toujours respecté exactement. Les heures les plus convenables pour l'appareil sont cochées d'abord, puis la plateforme complète avec les heures les plus proches. Exemples : télévision du salon le soir (17 h/18 h–22 h) puis vers 6 h ; fer à repasser vers 5 h–6 h ; lampe de terrasse ou de devanture de 18 h à 6 h ; Wi-Fi, box, caméra : 24 h ; réfrigérateur ou congélateur avec une durée inférieure à 24 h : durée répartie en cycles réguliers (12 h = 1 h sur 2) ; pompe aux heures de soleil ; appareil inconnu : heures de présence (ménage), heures d'ouverture (entreprise) ou heures de travail aux champs (agricole). L'utilisateur peut cocher et décocher : ses corrections ne sont jamais réécrites automatiquement.

# Import Excel
Le modèle contient les colonnes : Nom de l'appareil, Puissance unitaire (W), Nombre, Temps d'utilisation (h/jour). Les colonnes sont reconnues aussi sous d'autres noms (Désignation, Watts, Qté, Durée). Chaque ligne est contrôlée (nom présent, puissance positive, nombre entier, temps entier de 1 à 24 h) ; un aperçu montre les lignes valides et les erreurs avant l'ajout. Deux lignes de même nom restent deux appareils distincts.

# Onduleurs
Le catalogue liste les onduleurs avec batterie (hors réseau et hybrides) avec leur tension batterie, Voc max PV, plage MPPT, nombre de MPPT, tension de sortie, type et source de la fiche. Les onduleurs réseau sans batterie fournis par le client sont affichés à part : ils ne conviennent pas à une installation avec batteries. Quand aucun onduleur seul ne couvre la puissance, la plateforme propose une mise en parallèle d'onduleurs identiques dans la limite annoncée par le fabricant.
