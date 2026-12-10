// Tests de la logique métier avec des données fictives.
// Lancer : npm test   (ou : node --test tests/*.test.mjs)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import * as L from '../js/logic.js';
import * as F from '../js/format.js';

const proche = (reel, attendu, tol = 1e-6, msg = '') =>
  assert.ok(Math.abs(reel - attendu) <= tol, `${msg} attendu ${attendu}, obtenu ${reel}`);

const configAvec = (ajustement) => ({ ...CONFIG, ajustement: { ...CONFIG.ajustement, ...ajustement } });

// Bruit journalier de somme nulle : la moyenne de la semaine vaut exactement la cible.
const BRUIT = [0.3, -0.2, 0.1, -0.3, 0.2, -0.1, 0];

/**
 * Génère des pesées journalières.
 * @param {string} lundi  premier lundi
 * @param {number[]} moyennes  moyenne voulue pour chaque semaine
 * @param {object} [o] jours: indices des jours pesés (0 = lundi), par défaut les 7
 */
function pesees(lundi, moyennes, o = {}) {
  const jours = o.jours ?? [0, 1, 2, 3, 4, 5, 6];
  const poids = {};
  moyennes.forEach((m, s) => {
    if (m === null) return; // semaine sans pesée
    // bruit recentré sur les jours pesés pour garder la moyenne exacte
    const b = jours.map((j) => BRUIT[j]);
    const moyB = b.reduce((x, y) => x + y, 0) / b.length;
    jours.forEach((j, k) => {
      poids[L.ajouterJours(lundi, s * 7 + j)] = Math.round((m + b[k] - moyB) * 1000) / 1000;
    });
  });
  return poids;
}

// « Aujourd'hui » fictif : lundi 14 décembre 2026.
const AUJ = '2026-12-14';
// 3 semaines complètes : 23/11, 30/11, 7/12.
const LUNDI_3S = '2026-11-23';

// ---------------------------------------------------------------------

describe('Dates', () => {
  test('début de semaine = lundi', () => {
    assert.equal(L.debutSemaine('2026-12-10'), '2026-12-07'); // jeudi
    assert.equal(L.debutSemaine('2026-12-13'), '2026-12-07'); // dimanche
    assert.equal(L.debutSemaine('2026-12-14'), '2026-12-14'); // lundi
    assert.equal(L.debutSemaine('2027-01-01'), '2026-12-28'); // changement d'année
  });

  test("ajout de jours à travers le changement d'heure", () => {
    assert.equal(L.ajouterJours('2026-03-28', 2), '2026-03-30');
    assert.equal(L.ajouterJours('2026-10-24', 2), '2026-10-26');
    assert.equal(L.ecartJours('2026-03-28', '2026-03-30'), 2);
    assert.equal(L.ajouterJours('2026-12-31', 1), '2027-01-01');
  });

  test('validation des dates', () => {
    assert.ok(L.estDateISO('2026-02-28'));
    assert.ok(!L.estDateISO('2026-02-30'));
    assert.ok(!L.estDateISO('10/12/2026'));
    assert.ok(!L.estDateISO(20261210));
  });
});

describe('Configuration du plan', () => {
  test('identifiants uniques et aliments ajustables présents', () => {
    const ids = L.tousLesAliments(CONFIG).map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(L.alimentsAjustables(CONFIG).map((a) => a.id), ['midi-riz', 'soir-riz']);
  });
});

describe('Totaux nutritionnels', () => {
  test('objectif du plan : 2 105 kcal et 174,5 g de protéines', () => {
    const t = L.totauxPlan(CONFIG);
    proche(t.kcal, 2105);
    proche(t.proteines, 174.5);
  });

  test('totaux par repas', () => {
    const t = L.totauxJour(CONFIG, L.tousLesAliments(CONFIG).map((a) => a.id));
    proche(t.kcal, 2105);
    proche(t.proteines, 174.5);
    proche(t.parRepas.matin.kcalTotal, 500);
    proche(t.parRepas.matin.proteinesTotal, 36.5);
    proche(t.parRepas.midi.kcalTotal, 875);
    proche(t.parRepas.midi.proteinesTotal, 69.5);
    proche(t.parRepas.soir.kcalTotal, 730);
    proche(t.parRepas.soir.proteinesTotal, 68.5);
  });

  test('journée vide : zéro', () => {
    const t = L.totauxJour(CONFIG, []);
    assert.equal(t.kcal, 0);
    assert.equal(t.proteines, 0);
  });

  test('cases cochées partielles (identifiant inconnu ignoré)', () => {
    const t = L.totauxJour(CONFIG, ['matin-oeufs', 'midi-riz', 'aliment-supprime']);
    proche(t.kcal, 700);
    proche(t.proteines, 38.5);
    assert.equal(t.parRepas.matin.coches, 1);
    assert.equal(t.parRepas.midi.coches, 1);
    assert.equal(t.parRepas.soir.coches, 0);
  });

  test('journée type : matin + midi cochés', () => {
    const ids = CONFIG.repas.filter((r) => r.id !== 'soir').flatMap((r) => r.aliments.map((a) => a.id));
    const t = L.totauxJour(CONFIG, ids);
    proche(t.kcal, 1375);
    proche(t.proteines, 106);
  });

  test('riz −20 g par repas : 80 g, 280 kcal chacun, total 1 965 kcal', () => {
    const plan = L.planEffectif(CONFIG, -20);
    const riz = plan.flatMap((r) => r.aliments).filter((a) => a.ajustable);
    for (const r of riz) {
      assert.equal(r.quantite, 80);
      proche(r.kcal, 280);
      proche(r.proteines, 5.6);
      assert.equal(r.decalageG, -20);
    }
    const t = L.totauxPlan(CONFIG, -20);
    proche(t.kcal, 1965);
    proche(t.proteines, 171.7);
    // les autres aliments ne bougent pas
    assert.equal(plan[0].aliments[0].kcal, 350);
  });

  test('cases cochées avec riz ajusté', () => {
    const t = L.totauxJour(CONFIG, ['midi-riz', 'soir-riz'], -15);
    proche(t.kcal, 595); // 2 × 85 g × 3,5 kcal
    proche(t.proteines, 11.9);
  });

  test('décalage en vigueur selon la date des ajustements', () => {
    const aj = [
      { date: '2026-11-02', deltaG: -15 },
      { date: '2026-11-30', deltaG: 20 },
    ];
    assert.equal(L.decalageAuJour(aj, '2026-11-01'), 0);
    assert.equal(L.decalageAuJour(aj, '2026-11-02'), -15);
    assert.equal(L.decalageAuJour(aj, '2026-11-29'), -15);
    assert.equal(L.decalageAuJour(aj, '2026-11-30'), 5);
    assert.equal(L.decalageAuJour([], '2026-11-30'), 0);
  });
});

describe('Eau', () => {
  test('total et annulation de la dernière entrée', () => {
    const entrees = [250, 500, 250, 500];
    assert.equal(L.totalEau(entrees), 1500);
    entrees.pop();
    assert.equal(L.totalEau(entrees), 1000);
    assert.equal(L.totalEau([]), 0);
  });
});

describe('Poids et tour de taille', () => {
  test('moyenne glissante 7 jours (pesées manquantes ignorées)', () => {
    const poids = {
      '2026-12-01': 96, // hors fenêtre
      '2026-12-04': 95.0,
      '2026-12-06': 94.6,
      '2026-12-07': 94.8,
      '2026-12-10': 94.2,
    };
    const m = L.moyenneGlissante(poids, '2026-12-10');
    assert.equal(m.n, 4);
    proche(m.moyenne, (95.0 + 94.6 + 94.8 + 94.2) / 4);
    assert.equal(m.debut, '2026-12-04');
    assert.equal(L.moyenneGlissante(poids, '2026-11-20'), null);
  });

  test('série de moyennes glissantes pour le graphique', () => {
    const s = L.serieMoyenneGlissante({ '2026-12-01': 96, '2026-12-02': 95, '2026-12-09': 94 });
    assert.deepEqual(s.map((p) => p.date), ['2026-12-01', '2026-12-02', '2026-12-09']);
    proche(s[1].valeur, 95.5);
    proche(s[2].valeur, 94); // 01 et 02 sortis de la fenêtre
  });

  test('variation totale depuis le début', () => {
    const v = L.variationTotale({ '2026-12-10': 92.1, '2026-11-01': 95.0, '2026-11-20': 93.4 });
    proche(v.delta, -2.9);
    assert.equal(v.debut.date, '2026-11-01');
    assert.equal(v.fin.date, '2026-12-10');
    assert.equal(L.variationTotale({ '2026-12-10': 92 }), null);
  });

  test('tour de taille : détection d\'une mesure dans la même semaine', () => {
    const taille = { '2026-12-07': 102, '2026-11-30': 103 };
    assert.equal(L.mesureMemeSemaine(taille, '2026-12-10').date, '2026-12-07');
    assert.equal(L.mesureMemeSemaine(taille, '2026-12-07'), null); // même date = modification
    assert.equal(L.mesureMemeSemaine(taille, '2026-12-14'), null);
  });

  test('saisie décimale à la française', () => {
    assert.equal(L.lireDecimal('94,5'), 94.5);
    assert.equal(L.lireDecimal('94.5'), 94.5);
    assert.equal(L.lireDecimal(' 101 '), 101);
    assert.equal(L.lireDecimal(''), null);
    assert.equal(L.lireDecimal('abc'), null);
    assert.equal(L.lireDecimal('94,5,2'), null);
    assert.equal(L.lireDecimal('-3'), null);
  });
});

describe('Moyennes hebdomadaires', () => {
  test('semaines complètes / en cours / pas assez de pesées', () => {
    const poids = {
      ...pesees('2026-11-30', [95.0]), // complète, 7 pesées
      ...pesees('2026-12-07', [94.5], { jours: [0, 3] }), // complète mais 2 pesées
      ...pesees('2026-12-14', [94.0], { jours: [0, 1, 2] }), // en cours
    };
    const s = L.moyennesHebdomadaires(poids, '2026-12-16', 3);
    assert.equal(s.length, 3);
    assert.deepEqual(s.map((x) => [x.debut, x.complete, x.valide, x.n]), [
      ['2026-11-30', true, true, 7],
      ['2026-12-07', true, false, 2],
      ['2026-12-14', false, false, 3],
    ]);
    proche(s[0].moyenne, 95.0, 1e-9);
  });

  test('une semaine est complète dès le dimanche', () => {
    const poids = pesees('2026-12-07', [95]);
    assert.equal(L.moyennesHebdomadaires(poids, '2026-12-12', 3)[0].complete, false); // samedi
    assert.equal(L.moyennesHebdomadaires(poids, '2026-12-13', 3)[0].complete, true); // dimanche
  });
});

describe("Alerte d'ajustement", () => {
  const analyser = (poids, aj = [], auj = AUJ, cfg = CONFIG) => L.analyserTendance(poids, aj, auj, cfg);

  test("pas d'alerte avant 3 semaines de données, même si la perte stagne", () => {
    const a = analyser(pesees('2026-11-30', [95.0, 95.0]));
    assert.equal(a.etat, 'attente');
    assert.equal(a.alerte, null);
    assert.equal(a.manquantes, 1);
  });

  test("pas d'alerte avant 3 semaines, même si la perte est très rapide", () => {
    const a = analyser(pesees('2026-11-30', [95.0, 93.0]));
    assert.equal(a.alerte, null);
  });

  test('perte < 0,5 % deux semaines de suite → −150 kcal', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 94.8, 94.6]));
    assert.equal(a.etat, 'trop-lent');
    assert.equal(a.alerte, 'baisse');
    assert.deepEqual(a.taux, [0.21, 0.21]);
  });

  test('stagnation ou reprise de poids → −150 kcal', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 95.1, 95.2]));
    assert.equal(a.alerte, 'baisse');
    assert.ok(a.taux.every((t) => t < 0));
  });

  test('une seule semaine lente → pas d\'alerte (à surveiller)', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 94.4, 94.3]));
    assert.equal(a.etat, 'lent');
    assert.equal(a.alerte, null);
  });

  test('semaine lente puis bonne semaine → pas d\'alerte', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 94.8, 94.2]));
    assert.equal(a.etat, 'cible');
    assert.equal(a.alerte, null);
  });

  test('perte dans la cible (0,5–0,7 %) → pas d\'alerte', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 94.4, 93.8]));
    assert.equal(a.etat, 'cible');
    assert.deepEqual(a.taux, [0.64]);
    assert.equal(a.alerte, null);
  });

  test('perte entre 0,7 et 1 % → « un peu rapide », pas d\'alerte', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 94.4, 93.6]));
    assert.equal(a.etat, 'rapide');
    assert.equal(a.alerte, null);
  });

  test('perte > 1 % la dernière semaine → +150 kcal', () => {
    const a = analyser(pesees(LUNDI_3S, [95.0, 94.5, 93.4]));
    assert.equal(a.etat, 'trop-rapide');
    assert.equal(a.alerte, 'hausse');
    assert.deepEqual(a.taux, [1.16]);
  });

  test('seuils exacts : 0,5 % = cible, 1 % = pas d\'alerte', () => {
    const exact05 = analyser(pesees(LUNDI_3S, [100, 99.5, 99.0025]));
    assert.equal(exact05.alerte, null);
    assert.equal(exact05.etat, 'cible');
    const exact1 = analyser(pesees(LUNDI_3S, [100, 99, 98.01]));
    assert.equal(exact1.alerte, null);
    assert.equal(exact1.etat, 'rapide');
  });

  test('basé sur la moyenne hebdo, pas sur une pesée isolée', () => {
    // Semaine 3 : moyenne dans la cible mais dernière pesée très basse (déshydratation)
    const poids = pesees(LUNDI_3S, [95.0, 94.4, 93.8]);
    poids['2026-12-13'] = 92.0; // pesée isolée à −1,8 kg
    poids['2026-12-12'] = 94.1; // on compense pour garder ~ la même moyenne
    const a = analyser(poids);
    assert.equal(a.alerte, null);
    // l'inverse : moyenne lente, une pesée isolée très basse ne masque pas l'alerte
    const lent = pesees(LUNDI_3S, [95.0, 94.8, 94.6]);
    lent['2026-12-13'] = 94.3;
    lent['2026-12-12'] = 94.9;
    assert.equal(analyser(lent).alerte, 'baisse');
  });

  test('la semaine en cours (incomplète) est ignorée', () => {
    const poids = {
      ...pesees(LUNDI_3S, [95.0, 94.4, 93.8]),
      ...pesees(AUJ, [90.0], { jours: [0] }), // pesée du jour, chute énorme
    };
    const a = analyser(poids);
    assert.equal(a.etat, 'cible');
    assert.equal(a.semaines.length, 4);
    assert.equal(a.valides.length, 3);
  });

  test('semaine avec trop peu de pesées : écartée, perte ramenée à la semaine', () => {
    // 4 semaines, la 3e n'a que 2 pesées → on compare semaine 2 et semaine 4 (écart de 2 semaines)
    const poids = {
      ...pesees('2026-11-16', [95.0, 94.4]),
      ...pesees('2026-11-30', [94.0], { jours: [1, 4] }),
      ...pesees('2026-12-07', [93.2]),
    };
    const a = analyser(poids);
    assert.equal(a.valides.length, 3);
    const der = a.valides[2];
    assert.equal(der.ecartSemaines, 2);
    proche(der.pertePct, L.arrondi(((94.4 - 93.2) / 94.4) * 100 / 2, 2));
    assert.equal(a.etat, 'cible'); // 0,64 %/sem.
  });

  test('après un ajustement : on attend des semaines avec le nouvel objectif', () => {
    // Alerte −150 le lundi 14/12 → ajustement appliqué ce jour-là
    const poids = pesees(LUNDI_3S, [95.0, 94.8, 94.6]);
    const aj = [{ date: AUJ, deltaG: -15, type: 'baisse' }];
    assert.equal(analyser(poids).alerte, 'baisse');

    const juste = analyser(poids, aj);
    assert.equal(juste.etat, 'attente-ajustement');
    assert.equal(juste.alerte, null);

    // 1 semaine plus tard, toujours lent → seulement « lent », pas d'alerte
    const poids2 = { ...poids, ...pesees(AUJ, [94.45]) };
    const s1 = analyser(poids2, aj, '2026-12-21');
    assert.equal(s1.etat, 'lent');
    assert.equal(s1.alerte, null);

    // 2 semaines lentes avec le nouvel objectif → nouvelle alerte
    const poids3 = { ...poids2, ...pesees('2026-12-21', [94.3]) };
    const s2 = analyser(poids3, aj, '2026-12-28');
    assert.equal(s2.alerte, 'baisse');
    assert.equal(s2.eligibles.length, 2);
  });

  test("après un ajustement : une semaine trop rapide suffit pour l'alerte +150", () => {
    const poids = { ...pesees(LUNDI_3S, [95.0, 94.8, 94.6]), ...pesees(AUJ, [93.4]) };
    const aj = [{ date: AUJ, deltaG: -15, type: 'baisse' }];
    const a = analyser(poids, aj, '2026-12-21');
    assert.equal(a.alerte, 'hausse');
  });

  test('ajustement appliqué en milieu de semaine : cette semaine-là ne compte pas', () => {
    const poids = { ...pesees(LUNDI_3S, [95.0, 94.8, 94.6]), ...pesees(AUJ, [94.5]) };
    const aj = [{ date: '2026-12-16', deltaG: -15, type: 'baisse' }]; // mercredi
    const a = analyser(poids, aj, '2026-12-21');
    assert.equal(a.etat, 'attente-ajustement');
  });
});

describe('Proposition d\'ajustement et plancher de 2 000 kcal', () => {
  test('−150 depuis le plan initial : limité à −15 g/repas pour rester à 2 000 kcal', () => {
    const p = L.proposerAjustement('baisse', CONFIG, 0);
    assert.equal(p.possible, true);
    assert.equal(p.deltaG, -15);
    assert.equal(p.limiteParPlancher, true);
    proche(p.kcalAvant, 2105);
    proche(p.kcalApres, 2000);
    assert.ok(p.kcalApres >= CONFIG.ajustement.plancherKcal);
  });

  test('−150 quand l\'objectif est déjà au plancher : impossible', () => {
    const p = L.proposerAjustement('baisse', CONFIG, -15);
    assert.equal(p.possible, false);
    assert.equal(p.deltaG, 0);
    assert.equal(p.raison, 'plancher');
    proche(p.kcalApres, 2000);
  });

  test('ne descend jamais sous le plancher, même en répétant les baisses', () => {
    let dec = 0;
    for (let i = 0; i < 10; i++) {
      const p = L.proposerAjustement('baisse', CONFIG, dec);
      dec = p.decalageApres;
      assert.ok(L.totauxPlan(CONFIG, dec).kcal >= 2000 - 1e-9);
    }
    assert.equal(dec, -15);
  });

  test('avec un plancher plus bas, retrait complet de 20 g (−140 kcal)', () => {
    const cfg = configAvec({ plancherKcal: 1800 });
    const p = L.proposerAjustement('baisse', cfg, 0);
    assert.equal(p.deltaG, -20);
    assert.equal(p.limiteParPlancher, false);
    proche(p.kcalApres, 1965);
    const p2 = L.proposerAjustement('baisse', cfg, -20);
    proche(p2.kcalApres, 1825);
    const p3 = L.proposerAjustement('baisse', cfg, -40);
    assert.equal(p3.deltaG, -3); // 1825 − 1800 = 25 kcal → 3 g max (21 kcal)
    assert.ok(p3.kcalApres >= 1800);
  });

  test('+150 : remet 20 g de riz par repas', () => {
    const p = L.proposerAjustement('hausse', CONFIG, -15);
    assert.equal(p.deltaG, 20);
    proche(p.kcalApres, 2140); // riz à 105 g
    const p0 = L.proposerAjustement('hausse', CONFIG, 0);
    proche(p0.kcalApres, 2245);
  });

  test('création et historique des ajustements', () => {
    const p = L.proposerAjustement('baisse', CONFIG, 0);
    const a = L.creerAjustement(p, AUJ, 'test', new Date('2026-12-14T08:00:00Z'));
    assert.equal(a.date, AUJ);
    assert.equal(a.type, 'baisse');
    assert.equal(a.deltaG, -15);
    assert.equal(a.kcalAvant, 2105);
    assert.equal(a.kcalApres, 2000);
    assert.equal(L.decalageAuJour([a], AUJ), -15);
  });
});

describe('Scénario complet sur 7 semaines (données fictives)', () => {
  test('départ 95 kg : stagnation → baisse appliquée → perte rapide → hausse', () => {
    const debut = '2026-10-26';
    const aj = [];
    let poids = {};
    const semaine = (i) => L.ajouterJours(debut, i * 7);
    const ajouter = (i, moy) => {
      poids = { ...poids, ...pesees(semaine(i), [moy]) };
    };

    // S0–S2 : 95,0 → 94,6 → 94,3 (0,42 % puis 0,32 %) : trop lent
    ajouter(0, 95.0);
    ajouter(1, 94.6);
    assert.equal(L.analyserTendance(poids, aj, semaine(2), CONFIG).etat, 'attente');
    ajouter(2, 94.3);
    let a = L.analyserTendance(poids, aj, semaine(3), CONFIG);
    assert.equal(a.alerte, 'baisse');

    // On applique : 2 105 → 2 000 kcal
    const p = L.proposerAjustement('baisse', CONFIG, L.decalageAuJour(aj, semaine(3)));
    aj.push(L.creerAjustement(p, semaine(3)));
    assert.equal(L.totauxPlan(CONFIG, L.decalageAuJour(aj, semaine(3))).kcal, 2000);
    assert.equal(L.totauxPlan(CONFIG, L.decalageAuJour(aj, semaine(2))).kcal, 2105); // l'historique garde l'ancien objectif
    assert.equal(L.analyserTendance(poids, aj, semaine(3), CONFIG).alerte, null);

    // S3 : 93,7 (0,64 %) → cible
    ajouter(3, 93.7);
    a = L.analyserTendance(poids, aj, semaine(4), CONFIG);
    assert.equal(a.etat, 'cible');

    // S4 : 92,6 (1,17 %) → trop rapide
    ajouter(4, 92.6);
    a = L.analyserTendance(poids, aj, semaine(5), CONFIG);
    assert.equal(a.alerte, 'hausse');
    const ph = L.proposerAjustement('hausse', CONFIG, L.decalageAuJour(aj, semaine(5)));
    aj.push(L.creerAjustement(ph, semaine(5)));
    assert.equal(L.decalageAuJour(aj, semaine(5)), 5);
    proche(L.totauxPlan(CONFIG, 5).kcal, 2140);

    // Variation totale
    const v = L.variationTotale(poids);
    assert.ok(v.delta < -2);
  });
});

describe('Export / import JSON', () => {
  const exemple = () => ({
    version: 1,
    jours: { '2026-12-10': { coches: ['matin-oeufs', 'matin-pain'], eau: [250, 500] } },
    poids: { '2026-12-09': 94.6, '2026-12-10': 94.2 },
    taille: { '2026-12-07': 102 },
    ajustements: [{ id: 'x', date: '2026-12-07', type: 'baisse', deltaG: -15, kcalAvant: 2105, kcalApres: 2000, motif: 'm', creeLe: '' }],
  });

  test('aller-retour export → import identique', () => {
    const d = exemple();
    const json = JSON.stringify(L.preparerExport(d, new Date('2026-12-10T10:00:00Z')));
    const relu = L.normaliserDonnees(JSON.parse(json));
    assert.deepEqual(relu, d);
  });

  test('accepte aussi les données brutes (sans enveloppe)', () => {
    assert.deepEqual(L.normaliserDonnees(exemple()), exemple());
  });

  test('nettoie les entrées invalides', () => {
    const d = L.normaliserDonnees({
      jours: { 'pas-une-date': { coches: ['a'] }, '2026-12-10': { coches: ['a', 'a', 3], eau: [250, -1, 'x'] }, '2026-12-11': {} },
      poids: { '2026-12-10': '94,5', '2026-13-01': 90, '2026-12-11': -2 },
      taille: { '2026-12-07': null },
      ajustements: [{ date: '2026-12-07', type: 'autre', deltaG: 1 }, { date: '2026-12-08', type: 'hausse', deltaG: 20 }],
    });
    assert.deepEqual(d.jours, { '2026-12-10': { coches: ['a'], eau: [250] } });
    assert.deepEqual(d.poids, { '2026-12-10': 94.5 });
    assert.deepEqual(d.taille, {});
    assert.equal(d.ajustements.length, 1);
    assert.equal(d.ajustements[0].deltaG, 20);
  });

  test('refuse un fichier qui n\'est pas une sauvegarde', () => {
    assert.throws(() => L.normaliserDonnees(null));
    assert.throws(() => L.normaliserDonnees([1, 2]));
    assert.throws(() => L.normaliserDonnees({ nom: 'autre app' }));
  });
});

describe('Mise en forme (français)', () => {
  test('nombres', () => {
    assert.equal(F.kcal(2105).replace(/\s/g, ' '), '2 105');
    assert.equal(F.grammes(174.5), '174,5');
    assert.equal(F.grammes(174), '174');
    assert.equal(F.kg(94), '94,0');
    assert.equal(F.signe(-3.2), '−3,2');
    assert.equal(F.signe(0.04), '0,0');
    assert.equal(F.signe(-105, 0), '−105');
    assert.equal(F.litres(1250), '1,25');
  });

  test('dates', () => {
    assert.equal(F.dateLongue('2026-12-10'), 'Jeudi 10 décembre');
    assert.equal(F.dateLongue('2025-12-10', '2026-12-10'), 'Mercredi 10 décembre 2025');
    assert.equal(F.dateCourte('2026-12-07'), 'lun. 7 déc.');
    assert.equal(F.dateRelative('2026-12-09', '2026-12-10'), 'Hier');
    assert.equal(F.dateRelative('2026-12-05', '2026-12-10'), 'Il y a 5 jours');
  });
});
