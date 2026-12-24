---
titre: Méthode de dimensionnement de la plateforme Pulsar (moteur de calcul)
source: moteur.js et coeff-demarrage.js — plateforme PULSAR-ECO-GROUP-AI
categorie: methode
---

# Principe
Le dimensionnement est calculé par le moteur de la plateforme (moteur.js), à partir des appareils, des heures cochées, de l'irradiation de la ville, du panneau, de l'onduleur et de la batterie choisis. L'assistant IA explique ces calculs mais ne les refait pas.

# Constantes
Rendement onduleur 0,9 ; rendement régulateur 0,9 ; rendement batterie 0,9 ; ratio de performance RP 0,70 ; coefficient de sécurité 1,25 ; résistivité du cuivre 16 × 10⁻⁹ Ω·m ; chute de tension admise 2 % ; autonomie par défaut 1 jour ; marge de stockage 10 % ; part de l'énergie de jour stockée 30 % ; marge d'optimisation des batteries 10 %. Jour = créneaux de 6 h à 18 h (cases 6 à 17), nuit = de 18 h à 6 h (cases 18 à 23 puis 0 à 5). Une case h correspond au créneau h:00 → h+1:00.
Profondeur de décharge (TD) : AGM 0,50 ; GEL 0,80 ; OPzV/OPzS 0,80 ; Lithium-ion 0,90 ; Lithium-LiFePO4 0,95.

# Bilan énergétique
Pour chaque appareil : puissance totale PT = puissance unitaire × nombre ; énergie E = PT × nombre d'heures cochées. L'énergie est répartie en jour et nuit selon les heures cochées. La pointe de démarrage horaire additionne, heure par heure, PT × coefficient de démarrage (coefficients par type d'appareil, ex. réfrigérateur ×3, climatiseur ×4, ventilateur ×2 ; 1 si l'appareil n'est pas reconnu). La pointe maximale et son heure sont retenues.

# Prédimensionnement
Énergie journalière Ej = 1,2 × E totale. Puissance crête Pc = Ej / (0,9 × 0,9 × 0,70 × IR), où IR est l'irradiation de la ville en kWh/m²/jour. Tension système : 12 V si Pc < 500 Wc, 24 V jusqu'à 2 000 Wc, 48 V au-delà.

# Panneaux et arrangement série / parallèle
Nombre de panneaux NP = arrondi supérieur de Pc / puissance du panneau. Si NP × Voc ≤ Voc max de l'onduleur : une seule chaîne en série. Sinon : au moins 2 chaînes parallèles de même longueur, NP étant augmenté si nécessaire pour obtenir des chaînes égales ; on vérifie aussi que Ns × Vmp reste dans la plage MPPT quand les données existent. La tension maximale absolue d'entrée PV (Voc max) est une limite de sécurité, distincte de la plage MPPT.

# Onduleur et contrôleur
Puissance de l'onduleur = 1,25 × pointe maximale, arrondie à la centaine supérieure. Courant du contrôleur = 1,25 × N × Icc, normalisé au calibre supérieur. Contrôle de compatibilité : tension batterie du système dans la plage de l'onduleur ; tension d'une série ≤ Voc max ; courant des chaînes en parallèle ≤ courant max d'entrée PV ; puissance requise ≤ puissance nominale.

# Stockage et batteries
Énergie à stocker = (30 % × énergie de jour + énergie de nuit) × 1,10. Indice de stockage Is = énergie de nuit / énergie totale. Capacité Cb (Ah) = énergie à stocker × jours d'autonomie / (0,9 × 0,9 × tension système × TD). Nombre de batteries = arrondi supérieur de Cb / capacité unitaire, puis optimisation : on retire une batterie tant que l'écart avec le besoin reste au-dessus de −10 %. Les batteries sont montées en parallèle à la tension du système.

# Câbles et protections
Section S (mm²) = 2 × ρ × L × I / ΔV, arrondie à la section commerciale supérieure (1,5 à 240 mm²), avec ΔV = 2 % de la tension. Tronçons : champ PV → onduleur (30 m par défaut), onduleur → batterie (1 m), onduleur → charges (30 m, 230 V). Disjoncteurs : calibre = 1,25 × courant, tension normalisée supérieure.

# Recommandation automatique
Le moteur choisit le plus petit onduleur du catalogue qui accepte la tension batterie et couvre la puissance requise, le panneau qui donne le plus faible surplus de puissance, et la batterie à la tension du système dont l'écart avec le besoin est le plus faible (limite −10 %). Les onduleurs à sortie 120/240 V, ceux dont une donnée obligatoire reste à vérifier et les ensembles en parallèle ne sont pas proposés automatiquement.

# Taux de couverture
Production estimée = NP × puissance du panneau × IR × 0,9 × 0,9 × 0,70. Taux de couverture = production / besoin quotidien. Une marge de 20 à 30 % au-dessus du besoin est normale.
