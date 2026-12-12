# CardIA

Application mobile prototype de gestion sécurisée des accès dans un scénario de suivi cardiaque. Développée avec **React Native**, **Expo** et **Supabase**, elle distingue les espaces patient et médecin et utilise les politiques **RLS** de PostgreSQL pour contrôler l’accès aux données.


## Fonctionnalités

- Authentification et vérification du rôle associé au profil.
- Espaces distincts pour les patients et les médecins.
- Simulation de la fréquence cardiaque et affichage d’alertes.
- Gestion du consentement pour certains accès aux données.
- Consultation des informations autorisées selon les politiques RLS.
- Création et consultation de rendez-vous.

## Technologies

- React Native, Expo et Expo Router
- TypeScript
- Supabase Auth et PostgreSQL
- Politiques RLS et fonctions SQL

## Prérequis

- Node.js et npm
- Un projet Supabase configuré
- Expo Go sur un téléphone, ou un émulateur compatible

## Installation et lancement

1. Clonez le dépôt et installez les dépendances :

   ```bash
   git clone https://github.com/pcrdemma/CardIA.git
   cd CardIA/mobile
   npm install
   ```

2. Créez un fichier `.env` à la racine du projet et ajoutez les variables Supabase attendues par l’application :

   ```env
   EXPO_PUBLIC_SUPABASE_URL=votre_url_supabase
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=votre_cle_publique_supabase
   ```

3. Configurez dans Supabase les tables, fonctions SQL, comptes de démonstration et politiques RLS nécessaires.

4. Lancez l’application :

   ```bash
   npx expo start
   ```

   Scannez le code QR avec Expo Go ou choisissez un émulateur dans le terminal Expo.

## Configuration Supabase

L’application dépend de la configuration Supabase : authentification, tables, fonctions SQL et politiques RLS. Avant de tester le prototype, vérifiez que ces éléments sont configurés et que les variables de connexion correspondent à votre environnement.

## Déploiement

Pour une démonstration sur téléphone, lancez le serveur Expo avec `npx expo start`, puis ouvrez l’application avec Expo Go. Pour distribuer une application installable, configurez un profil de compilation avec **EAS Build** et les variables d’environnement nécessaires.

Le prototype n’a pas été évalué pour un déploiement médical ni pour le traitement de données de santé réelles. Une mise en production nécessiterait notamment une revue de sécurité, des tests approfondis des politiques RLS et une évaluation des exigences réglementaires applicables.

## Dépôt

Code source : [https://github.com/pcrdemma/CardIA.git](URL_DU_DEPOT)
