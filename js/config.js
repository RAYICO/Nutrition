// =====================================================================
//  PLAN NUTRITIONNEL ET RÉGLAGES — c'est le seul fichier à modifier.
// =====================================================================
//
//  • Valeurs pour les aliments CRUS. « kcal » et « proteines » (en g)
//    correspondent à la quantité indiquée dans « quantite ».
//  • « id » : identifiant unique de l'aliment. Ne le change pas une fois
//    que tu as de l'historique, sinon les cases déjà cochées pour cet
//    aliment ne seront plus comptées les jours passés.
//  • « unite » : 'g', 'ml' ou 'piece' (affiché « ×5 »).
//  • « precision » (facultatif) : petit texte affiché sous le nom.
//  • « ajustable: true » : aliment dont la quantité change quand tu
//    appliques un ajustement (±20 g de riz). Ses kcal et protéines sont
//    recalculées au prorata de la quantité.
//
//  Après modification, pousse sur GitHub : l'app se met à jour seule
//  (un bandeau « Nouvelle version » apparaît).
// =====================================================================

export const CONFIG = {
  repas: [
    {
      id: 'matin',
      nom: 'Matin',
      aliments: [
        { id: 'matin-oeufs', nom: 'Œufs entiers', quantite: 5, unite: 'piece', kcal: 350, proteines: 31.5 },
        { id: 'matin-pain', nom: 'Pain complet', quantite: 60, unite: 'g', precision: '2 tranches', kcal: 150, proteines: 5 },
      ],
    },
    {
      id: 'midi',
      nom: 'Midi',
      aliments: [
        { id: 'midi-poulet', nom: 'Blanc de poulet', quantite: 250, unite: 'g', precision: 'cru', kcal: 275, proteines: 57.5 },
        { id: 'midi-riz', nom: 'Riz basmati', quantite: 100, unite: 'g', precision: 'cru', kcal: 350, proteines: 7, ajustable: true },
        { id: 'midi-legumes', nom: 'Légumes', quantite: 200, unite: 'g', kcal: 60, proteines: 4 },
        { id: 'midi-huile', nom: "Huile d'olive", quantite: 10, unite: 'g', kcal: 90, proteines: 0 },
        { id: 'midi-banane', nom: 'Banane', quantite: 1, unite: 'piece', kcal: 100, proteines: 1 },
      ],
    },
    {
      id: 'soir',
      nom: 'Soir',
      precision: 'après la séance',
      aliments: [
        { id: 'soir-poulet', nom: 'Blanc de poulet', quantite: 250, unite: 'g', precision: 'cru', kcal: 275, proteines: 57.5 },
        { id: 'soir-riz', nom: 'Riz basmati', quantite: 100, unite: 'g', precision: 'cru', kcal: 350, proteines: 7, ajustable: true },
        { id: 'soir-legumes', nom: 'Légumes', quantite: 200, unite: 'g', kcal: 60, proteines: 4 },
        { id: 'soir-huile', nom: "Huile d'olive", quantite: 5, unite: 'g', kcal: 45, proteines: 0 },
      ],
    },
  ],

  // Eau
  eau: {
    objectifMl: 2500,
    boutonsMl: [250, 500],
  },

  // Ajustement automatique des calories
  ajustement: {
    pasG: 20,                 // g retirés / ajoutés à chaque aliment « ajustable »
    plancherKcal: 2000,       // l'objectif ne descend jamais en dessous
    perteMinPct: 0.5,         // cible : perte hebdo entre 0,5 %…
    perteCibleMaxPct: 0.7,    // …et 0,7 % du poids
    perteMaxPct: 1.0,         // au-delà : perte trop rapide
    semainesMin: 3,           // pas d'alerte avant 3 semaines de données
    peseesMinParSemaine: 3,   // une semaine compte si elle a au moins 3 pesées
  },

  // Bornes de saisie (sécurité contre les fautes de frappe)
  bornes: {
    poids: { min: 30, max: 300 },
    taille: { min: 40, max: 250 },
  },
};
