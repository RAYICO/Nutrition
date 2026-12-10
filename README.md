# Suivi sèche

PWA iPhone de suivi nutritionnel et de mesures corporelles : cases à cocher pour le plan du jour, eau, poids, tour de taille, graphiques et alerte d'ajustement des calories. 100 % statique, sans compte ni serveur : les données restent sur le téléphone.

## Modifier le plan

Tout est dans **`js/config.js`** : aliments (quantités, kcal, protéines), objectif d'eau, plancher de 2 000 kcal, seuils de l'alerte. Pousse la modification sur `main` : le site se redéploie et l'app affiche « Nouvelle version disponible ».

## Lancer en local

```bash
python3 -m http.server 8080
```

Puis ouvre http://localhost:8080. Tests de la logique (totaux, moyennes, alertes) :

```bash
npm test
```

(Node 20 ou plus, aucune dépendance à installer.)

## Publier sur GitHub Pages

1. Crée un dépôt sur GitHub et pousse ce dossier sur la branche `main`.
2. Dans le dépôt : **Settings > Pages > Source : GitHub Actions**.
3. Chaque push sur `main` lance les tests puis déploie (onglet **Actions**). L'adresse sera `https://<pseudo>.github.io/<nom-du-repo>/`.

Tous les chemins sont relatifs : l'app marche dans ce sous-dossier sans réglage.

## Installer sur iPhone

1. Ouvre l'adresse dans **Safari**.
2. Touche **Partager** (carré avec une flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Lance l'app depuis l'icône « Sèche » : plein écran, fonctionne hors ligne.

Installe-la **avant** de saisir des données : sur iOS, l'app installée ne voit pas les données saisies dans Safari.

## Sauvegarde

iOS peut effacer les données locales d'une web app. Exporte-les régulièrement : **Réglages (icône en haut à droite) > Exporter (JSON)**, puis « Enregistrer dans Fichiers ». **Importer** remplace toutes les données par celles d'un fichier exporté.

## Comment l'alerte est calculée

- Moyenne du poids par semaine calendaire (lundi → dimanche). Seules les semaines terminées et avec au moins 3 pesées comptent.
- Perte hebdomadaire = baisse de la moyenne par rapport à la semaine précédente, en % du poids.
- Aucune alerte avant 3 semaines complètes.
- Perte < 0,5 % deux semaines de suite : « Ajustement conseillé : −150 kcal » (−20 g de riz cru au midi et au soir).
- Perte > 1 % sur la dernière semaine : « +150 kcal conseillé » (+20 g de riz par repas).
- L'objectif ne descend jamais sous 2 000 kcal : depuis le plan de départ (2 105 kcal), le premier retrait est donc limité à 15 g par repas (−105 kcal).
- Après un ajustement, l'analyse ne prend en compte que les semaines commencées à partir de cette date.
