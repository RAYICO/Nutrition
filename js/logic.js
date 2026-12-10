// Logique métier pure (sans DOM) : calculs, analyse, validation.
// Testée avec `npm test` (Node) — voir tests/logic.test.mjs.

// ---------------------------------------------------------------------
// Dates locales au format AAAA-MM-JJ
// ---------------------------------------------------------------------

const RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function versISO(d) {
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${j}`;
}

// Midi heure locale : évite les surprises au changement d'heure.
export function depuisISO(s) {
  const [a, m, j] = s.split('-').map(Number);
  return new Date(a, m - 1, j, 12);
}

export function estDateISO(s) {
  if (typeof s !== 'string') return false;
  const r = RE_DATE.exec(s);
  if (!r) return false;
  const d = depuisISO(s);
  return d.getFullYear() === +r[1] && d.getMonth() + 1 === +r[2] && d.getDate() === +r[3];
}

export function aujourdhui(maintenant = new Date()) {
  return versISO(maintenant);
}

export function ajouterJours(s, n) {
  const d = depuisISO(s);
  d.setDate(d.getDate() + n);
  return versISO(d);
}

// Nombre de jours de a vers b (b - a).
export function ecartJours(a, b) {
  return Math.round((depuisISO(b) - depuisISO(a)) / 86400000);
}

// Lundi de la semaine (ISO) contenant la date.
export function debutSemaine(s) {
  const d = depuisISO(s);
  const jourSemaine = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - jourSemaine);
  return versISO(d);
}

export function arrondi(x, decimales = 1) {
  const f = 10 ** decimales;
  const r = Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

const somme = (liste) => liste.reduce((s, x) => s + x, 0);

// ---------------------------------------------------------------------
// Plan nutritionnel
// ---------------------------------------------------------------------

export function tousLesAliments(config) {
  return config.repas.flatMap((r) => r.aliments.map((a) => ({ ...a, repasId: r.id, repasNom: r.nom })));
}

export function alimentsAjustables(config) {
  return tousLesAliments(config).filter((a) => a.ajustable);
}

// Applique le décalage (en g) aux aliments ajustables ; kcal et protéines
// sont recalculées au prorata de la quantité.
export function aliment(a, decalageG = 0) {
  if (!a.ajustable || !decalageG) return { ...a, quantiteBase: a.quantite, decalageG: 0 };
  const q = Math.max(0, a.quantite + decalageG);
  const f = q / a.quantite;
  return {
    ...a,
    quantiteBase: a.quantite,
    decalageG: q - a.quantite,
    quantite: q,
    kcal: a.kcal * f,
    proteines: a.proteines * f,
  };
}

export function planEffectif(config, decalageG = 0) {
  return config.repas.map((r) => ({
    ...r,
    aliments: r.aliments.map((a) => aliment(a, decalageG)),
  }));
}

export function totauxPlan(config, decalageG = 0) {
  const tous = planEffectif(config, decalageG).flatMap((r) => r.aliments);
  return {
    kcal: somme(tous.map((a) => a.kcal)),
    proteines: somme(tous.map((a) => a.proteines)),
  };
}

// Totaux consommés pour une liste d'identifiants cochés.
export function totauxJour(config, coches = [], decalageG = 0) {
  const ensemble = new Set(coches);
  const parRepas = {};
  let kcal = 0;
  let proteines = 0;
  for (const r of planEffectif(config, decalageG)) {
    const t = { kcal: 0, proteines: 0, kcalTotal: 0, proteinesTotal: 0, coches: 0, nb: r.aliments.length };
    for (const a of r.aliments) {
      t.kcalTotal += a.kcal;
      t.proteinesTotal += a.proteines;
      if (ensemble.has(a.id)) {
        t.kcal += a.kcal;
        t.proteines += a.proteines;
        t.coches += 1;
      }
    }
    parRepas[r.id] = t;
    kcal += t.kcal;
    proteines += t.proteines;
  }
  return { kcal, proteines, parRepas };
}

// Décalage de riz (g par aliment ajustable) en vigueur à une date donnée.
export function decalageAuJour(ajustements = [], date) {
  return somme(ajustements.filter((a) => a.date <= date).map((a) => a.deltaG));
}

// ---------------------------------------------------------------------
// Eau
// ---------------------------------------------------------------------

export function totalEau(entrees = []) {
  return somme(entrees);
}

// ---------------------------------------------------------------------
// Mesures (poids, tour de taille) : objets { 'AAAA-MM-JJ': valeur }
// ---------------------------------------------------------------------

export function triees(mesures = {}) {
  return Object.entries(mesures)
    .map(([date, valeur]) => ({ date, valeur }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Moyenne des pesées sur les `jours` derniers jours (date incluse).
export function moyenneGlissante(mesures, date, jours = 7) {
  const debut = ajouterJours(date, -(jours - 1));
  const valeurs = triees(mesures)
    .filter((m) => m.date >= debut && m.date <= date)
    .map((m) => m.valeur);
  if (!valeurs.length) return null;
  return { moyenne: somme(valeurs) / valeurs.length, n: valeurs.length, debut, fin: date };
}

// Pour le graphique : à chaque pesée, la moyenne des 7 derniers jours.
export function serieMoyenneGlissante(mesures, jours = 7) {
  return triees(mesures).map((m) => ({
    date: m.date,
    valeur: moyenneGlissante(mesures, m.date, jours).moyenne,
  }));
}

export function variationTotale(mesures) {
  const t = triees(mesures);
  if (t.length < 2) return null;
  const debut = t[0];
  const fin = t[t.length - 1];
  return { debut, fin, delta: fin.valeur - debut.valeur };
}

// Autre mesure (date différente) dans la même semaine que `date`.
export function mesureMemeSemaine(mesures, date) {
  const lundi = debutSemaine(date);
  return triees(mesures).find((m) => m.date !== date && debutSemaine(m.date) === lundi) || null;
}

// ---------------------------------------------------------------------
// Analyse hebdomadaire et alerte d'ajustement
// ---------------------------------------------------------------------

// Moyennes par semaine calendaire (lundi → dimanche).
// complete : la semaine est terminée (dimanche ≤ aujourd'hui).
// valide   : complète ET au moins `peseesMin` pesées.
export function moyennesHebdomadaires(poids, aujourdhuiISO, peseesMin = 1) {
  const groupes = new Map();
  for (const { date, valeur } of triees(poids)) {
    if (date > aujourdhuiISO) continue;
    const lundi = debutSemaine(date);
    if (!groupes.has(lundi)) groupes.set(lundi, []);
    groupes.get(lundi).push(valeur);
  }
  return [...groupes.entries()].map(([debut, valeurs]) => {
    const fin = ajouterJours(debut, 6);
    const complete = fin <= aujourdhuiISO;
    return {
      debut,
      fin,
      moyenne: somme(valeurs) / valeurs.length,
      n: valeurs.length,
      complete,
      valide: complete && valeurs.length >= peseesMin,
    };
  });
}

/*
 * Règles (paramètres dans config.ajustement) :
 *  - Seules les semaines complètes avec assez de pesées comptent.
 *  - Perte hebdo (%) = (moyenne semaine précédente − moyenne semaine)
 *    / moyenne semaine précédente × 100, divisée par le nombre de
 *    semaines d'écart s'il manque une semaine. Arrondie à 0,01 %.
 *  - Pas d'alerte avant `semainesMin` semaines valides.
 *  - Après un ajustement, seules comptent les semaines qui commencent
 *    le jour de l'ajustement ou après (on juge le nouvel objectif).
 *  - Perte < perteMinPct deux semaines de suite → alerte « baisse ».
 *  - Perte > perteMaxPct (dernière semaine) → alerte « hausse ».
 */
export function analyserTendance(poids, ajustements, aujourdhuiISO, config) {
  const A = config.ajustement;
  const semaines = moyennesHebdomadaires(poids, aujourdhuiISO, A.peseesMinParSemaine);
  const valides = semaines.filter((s) => s.valide);

  for (let i = 1; i < valides.length; i++) {
    const p = valides[i - 1];
    const s = valides[i];
    const ecart = ecartJours(p.debut, s.debut) / 7;
    s.ecartSemaines = ecart;
    s.pertePct = arrondi(((p.moyenne - s.moyenne) / p.moyenne) * 100 / ecart, 2);
  }

  const dernier = ajustements.length ? ajustements[ajustements.length - 1] : null;
  const depuis = dernier ? dernier.date : null;
  const eligibles = valides.filter((s, i) => i > 0 && (!depuis || s.debut >= depuis));

  const base = { semaines, valides, eligibles, dernierAjustement: dernier, alerte: null };

  if (valides.length < A.semainesMin) {
    return { ...base, etat: 'attente', manquantes: A.semainesMin - valides.length };
  }
  if (!eligibles.length) {
    return { ...base, etat: 'attente-ajustement' };
  }

  const der = eligibles[eligibles.length - 1];
  const avant = eligibles.length >= 2 ? eligibles[eligibles.length - 2] : null;

  if (der.pertePct > A.perteMaxPct) {
    return { ...base, etat: 'trop-rapide', alerte: 'hausse', taux: [der.pertePct] };
  }
  if (der.pertePct < A.perteMinPct && avant && avant.pertePct < A.perteMinPct) {
    return { ...base, etat: 'trop-lent', alerte: 'baisse', taux: [avant.pertePct, der.pertePct] };
  }
  if (der.pertePct < A.perteMinPct) return { ...base, etat: 'lent', taux: [der.pertePct] };
  if (der.pertePct <= A.perteCibleMaxPct) return { ...base, etat: 'cible', taux: [der.pertePct] };
  return { ...base, etat: 'rapide', taux: [der.pertePct] };
}

// Calcule ce que ferait un ajustement, en respectant le plancher de kcal.
export function proposerAjustement(type, config, decalageActuel = 0) {
  const A = config.ajustement;
  const ajustables = alimentsAjustables(config);
  const avant = totauxPlan(config, decalageActuel);
  const res = {
    type,
    deltaG: 0,
    possible: false,
    limiteParPlancher: false,
    kcalAvant: avant.kcal,
    proteinesAvant: avant.proteines,
    kcalApres: avant.kcal,
    proteinesApres: avant.proteines,
    decalageApres: decalageActuel,
    aliments: ajustables,
  };
  if (!ajustables.length) return { ...res, raison: 'aucun-ajustable' };

  let deltaG;
  if (type === 'baisse') {
    const kcalParG = somme(ajustables.map((a) => a.kcal / a.quantite));
    const marge = Math.max(0, avant.kcal - A.plancherKcal);
    const maxPlancher = Math.floor(marge / kcalParG + 1e-9);
    const maxQuantite = Math.min(...ajustables.map((a) => a.quantite + decalageActuel));
    const g = Math.max(0, Math.min(A.pasG, maxPlancher, maxQuantite));
    res.limiteParPlancher = g < A.pasG && maxPlancher < A.pasG;
    deltaG = g === 0 ? 0 : -g;
  } else {
    deltaG = A.pasG;
  }

  const apres = totauxPlan(config, decalageActuel + deltaG);
  return {
    ...res,
    deltaG,
    possible: deltaG !== 0,
    raison: deltaG === 0 ? 'plancher' : null,
    kcalApres: apres.kcal,
    proteinesApres: apres.proteines,
    decalageApres: decalageActuel + deltaG,
  };
}

export function creerAjustement(proposition, date, motif = '', maintenant = new Date()) {
  return {
    id: `${date}-${maintenant.getTime()}`,
    date,
    type: proposition.type,
    deltaG: proposition.deltaG,
    kcalAvant: arrondi(proposition.kcalAvant, 1),
    kcalApres: arrondi(proposition.kcalApres, 1),
    motif,
    creeLe: maintenant.toISOString(),
  };
}

// ---------------------------------------------------------------------
// Données : structure, export / import
// ---------------------------------------------------------------------

export function donneesVides() {
  return { version: 1, jours: {}, poids: {}, taille: {}, ajustements: [] };
}

export function preparerExport(donnees, maintenant = new Date()) {
  return { app: 'suivi-seche', format: 1, exporteLe: maintenant.toISOString(), donnees };
}

function nombrePositif(v) {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
}

// Valide et nettoie des données (import ou lecture du stockage).
// Lève une erreur si le contenu n'est pas reconnu.
export function normaliserDonnees(brut) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) {
    throw new Error("le fichier ne contient pas de données de l'app");
  }
  const src = brut.donnees && typeof brut.donnees === 'object' ? brut.donnees : brut;
  const cles = ['jours', 'poids', 'taille', 'ajustements'];
  if (!cles.some((c) => c in src)) {
    throw new Error("le fichier ne contient pas de données de l'app");
  }

  const out = donneesVides();

  if (src.jours && typeof src.jours === 'object') {
    for (const [date, j] of Object.entries(src.jours)) {
      if (!estDateISO(date) || !j || typeof j !== 'object') continue;
      const coches = Array.isArray(j.coches) ? [...new Set(j.coches.filter((c) => typeof c === 'string'))] : [];
      const eau = Array.isArray(j.eau) ? j.eau.map(nombrePositif).filter((n) => n !== null) : [];
      if (coches.length || eau.length) out.jours[date] = { coches, eau };
    }
  }

  for (const type of ['poids', 'taille']) {
    if (src[type] && typeof src[type] === 'object') {
      for (const [date, v] of Object.entries(src[type])) {
        const n = nombrePositif(v);
        if (estDateISO(date) && n !== null) out[type][date] = n;
      }
    }
  }

  if (Array.isArray(src.ajustements)) {
    out.ajustements = src.ajustements
      .filter((a) => a && estDateISO(a.date) && Number.isFinite(a.deltaG) && ['baisse', 'hausse'].includes(a.type))
      .map((a) => ({
        id: String(a.id ?? `${a.date}-${a.deltaG}`),
        date: a.date,
        type: a.type,
        deltaG: a.deltaG,
        kcalAvant: Number(a.kcalAvant) || 0,
        kcalApres: Number(a.kcalApres) || 0,
        motif: typeof a.motif === 'string' ? a.motif : '',
        creeLe: typeof a.creeLe === 'string' ? a.creeLe : '',
      }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  return out;
}

export function resumeDonnees(d) {
  return {
    jours: Object.keys(d.jours).length,
    poids: Object.keys(d.poids).length,
    taille: Object.keys(d.taille).length,
    ajustements: d.ajustements.length,
  };
}

// Première date pour laquelle il existe une donnée (ou null).
export function premiereDate(d) {
  const dates = [...Object.keys(d.jours), ...Object.keys(d.poids), ...Object.keys(d.taille)].sort();
  return dates[0] || null;
}

// Lecture d'une saisie décimale « 94,5 » ou « 94.5 ».
export function lireDecimal(texte) {
  if (typeof texte !== 'string') return null;
  const t = texte.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}
