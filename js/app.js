// Interface de l'app : rendu des 3 onglets, actions, réglages, PWA.
import { CONFIG } from './config.js';
import * as L from './logic.js';
import * as F from './format.js';
import * as S from './store.js';
import { dessinerGraphique } from './charts.js';
import { VERSION } from './version.js';

// ---------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------

const A = CONFIG.ajustement;

// Couleurs des séries (validées daltonisme sur fond sombre)
const C = {
  kcal: '#e76624',
  prot: '#00a888',
  eau: '#338ced',
  pesee: '#338ced',
  moyenne: '#00a888',
  taille: '#00a888',
};

const svg = (contenu, taille = 24) =>
  `<svg viewBox="0 0 24 24" width="${taille}" height="${taille}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${contenu}</svg>`;

const I = {
  gauche: svg('<path d="M15 18l-6-6 6-6"/>'),
  droite: svg('<path d="M9 18l6-6-6-6"/>'),
  reglages: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
  coche: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18),
  goutte: svg('<path d="M12 3c3.5 4.2 6 7.6 6 10.5a6 6 0 0 1-12 0C6 10.6 8.5 7.2 12 3z"/>', 18),
  annuler: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', 20),
  attention: svg('<path d="M12 3.5L2.5 20h19L12 3.5z"/><path d="M12 10v4.5M12 17.5v.01"/>', 20),
  ok: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>', 18),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', 18),
  crayon: svg('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', 20),
  poubelle: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 20),
  exporter: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 20),
  importer: svg('<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>', 20),
  fermer: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  partager: svg('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M8 11H6v10h12V11h-2"/>', 18),
  ongletJour: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>'),
  ongletMesures: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M7.5 10a5.5 5.5 0 0 1 9 0"/><path d="M12 10l1.6-2.2"/>'),
  ongletEvolution: svg('<path d="M4 4v16h16"/><path d="M7.5 8.5l4 4 3-3 4.5 4.5"/>'),
};

const TYPES = {
  poids: {
    titre: 'Poids', sous: 'le matin, à jeun', unite: 'kg', libelle: 'Poids (kg)', exemple: '94,5',
    fmt: F.kg, nom: 'pesée', enregistre: 'Poids enregistré',
  },
  taille: {
    titre: 'Tour de taille', sous: 'au nombril, une fois par semaine', unite: 'cm', libelle: 'Tour (cm)', exemple: '98,5',
    fmt: F.cm, nom: 'mesure', enregistre: 'Tour de taille enregistré',
  },
};

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = (sel, racine = document) => racine.querySelector(sel);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// ---------------------------------------------------------------------
// État
// ---------------------------------------------------------------------

const etat = {
  donnees: S.charger(),
  prefs: S.lirePrefs(),
  onglet: 'jour',
  jour: L.aujourdhui(),
  aujourdhuiConnu: L.aujourdhui(),
  plage: '3m',
  toutPoids: false,
  persistant: undefined,
  enregistrement: null, // service worker
  majDemandee: false,
};

const entete = $('#entete');
const vue = $('#vue');

const aujourdhui = () => L.aujourdhui();
const decalage = (date) => L.decalageAuJour(etat.donnees.ajustements, date);
const jourDonnees = (date) => etat.donnees.jours[date] || { coches: [], eau: [] };
const analyse = () => L.analyserTendance(etat.donnees.poids, etat.donnees.ajustements, aujourdhui(), CONFIG);

function enregistrer() {
  try {
    S.sauvegarder(etat.donnees);
  } catch (e) {
    console.error(e);
    toast("Impossible d'enregistrer (stockage plein ?). Exporte tes données.");
  }
}

function modifierJour(date, fn) {
  const j = structuredClone(jourDonnees(date));
  fn(j);
  if (!j.coches.length && !j.eau.length) delete etat.donnees.jours[date];
  else etat.donnees.jours[date] = j;
  enregistrer();
}

// ---------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------

function rendre() {
  const cleFocus = document.activeElement?.dataset?.cle;
  document.body.dataset.onglet = etat.onglet;
  entete.innerHTML = rendreEntete();
  vue.innerHTML = { jour: rendreJour, mesures: rendreMesures, evolution: rendreEvolution }[etat.onglet]();
  rendreOnglets();
  if (etat.onglet === 'evolution') dessinerGraphiques();
  if (etat.onglet === 'mesures') vue.querySelectorAll('form.saisie').forEach(brancherFormulaire);
  if (cleFocus) document.querySelector(`[data-cle="${CSS.escape(cleFocus)}"]`)?.focus({ preventScroll: true });
}

function rendreOnglets() {
  const onglets = [
    ['jour', "Aujourd'hui", I.ongletJour],
    ['mesures', 'Mesures', I.ongletMesures],
    ['evolution', 'Évolution', I.ongletEvolution],
  ];
  $('#onglets').innerHTML = onglets
    .map(([id, nom, icone]) => {
      const badge = id === 'evolution' && analyse().alerte ? '<span class="pastille" aria-label="alerte"></span>' : '';
      return `<button class="onglet" data-action="onglet" data-onglet="${id}" ${etat.onglet === id ? 'aria-current="page"' : ''}>
        <span class="onglet-icone">${icone}${badge}</span><span>${nom}</span></button>`;
    })
    .join('');
}

function jauge(type, libelle, valeur, objectif, texteValeur, nomAccessible = libelle) {
  const pct = objectif > 0 ? Math.min(100, (valeur / objectif) * 100) : 0;
  return `<div class="jauge jauge-${type}">
    <div class="jauge-texte"><span class="jauge-libelle">${libelle}</span><span class="jauge-valeur">${texteValeur}</span></div>
    <div class="jauge-piste" role="progressbar" aria-label="${esc(nomAccessible)}" aria-valuemin="0" aria-valuemax="${Math.round(objectif)}" aria-valuenow="${Math.round(valeur)}">
      <div class="jauge-remplie" style="width:${pct.toFixed(1)}%"></div>
    </div>
  </div>`;
}

function rendreEntete() {
  const reglages = `<button class="btn-icone" data-action="reglages" data-cle="reglages" aria-label="Réglages et sauvegarde">${I.reglages}</button>`;
  if (etat.onglet !== 'jour') {
    const titre = etat.onglet === 'mesures' ? 'Mesures' : 'Évolution';
    return `<div class="entete-ligne"><h1 class="entete-titre-onglet">${titre}</h1>${reglages}</div>`;
  }
  const auj = aujourdhui();
  const estAuj = etat.jour === auj;
  const dec = decalage(etat.jour);
  const obj = L.totauxPlan(CONFIG, dec);
  const t = L.totauxJour(CONFIG, jourDonnees(etat.jour).coches, dec);
  return `
  <div class="entete-ligne">
    <button class="btn-icone" data-action="jour-prec" data-cle="jour-prec" aria-label="Jour précédent">${I.gauche}</button>
    <button class="entete-date" data-action="jour-aujourdhui" ${estAuj ? 'aria-disabled="true"' : ''}>
      <span class="entete-titre">${F.dateLongue(etat.jour, auj)}</span>
      <span class="entete-sous">${estAuj ? "Aujourd'hui" : `${F.dateRelative(etat.jour, auj)} · <span class="lien">revenir à aujourd'hui</span>`}</span>
    </button>
    <button class="btn-icone" data-action="jour-suiv" data-cle="jour-suiv" aria-label="Jour suivant" ${estAuj ? 'disabled' : ''}>${I.droite}</button>
    ${reglages}
  </div>
  <div class="jauges">
    ${jauge('kcal', 'Calories', t.kcal, obj.kcal, `<strong>${F.kcal(t.kcal)}</strong> / ${F.kcal(obj.kcal)} kcal`)}
    ${jauge('prot', 'Protéines', t.proteines, obj.proteines, `<strong>${F.grammes(t.proteines)}</strong> / ${F.grammes(obj.proteines)} g`)}
  </div>`;
}

// ----- Onglet Aujourd'hui -----

function rendreJour() {
  const date = etat.jour;
  const j = jourDonnees(date);
  const dec = decalage(date);
  const t = L.totauxJour(CONFIG, j.coches, dec);
  let html = '';
  if (date === aujourdhui()) html += rendreAlerte('jour') + rendreRappelSauvegarde();
  html += rendreEau(j.eau);
  for (const r of L.planEffectif(CONFIG, dec)) html += rendreRepas(r, j.coches, t.parRepas[r.id]);
  return html;
}

function rendreEau(entrees) {
  const total = L.totalEau(entrees);
  const obj = CONFIG.eau.objectifMl;
  const der = entrees[entrees.length - 1];
  const boutons = CONFIG.eau.boutonsMl
    .map((ml) => `<button class="btn btn-eau" data-action="eau-ajouter" data-ml="${ml}" data-cle="eau-${ml}">+${ml} ml</button>`)
    .join('');
  return `<section class="carte carte-eau" aria-label="Eau">
    ${jauge('eau', `${I.goutte}<span>Eau</span>`, total, obj, `<strong>${F.litres(total)}</strong> / ${F.litres(obj)} L`, 'Eau')}
    <div class="eau-boutons">
      ${boutons}
      <button class="btn btn-secondaire btn-annuler" data-action="eau-annuler" data-cle="eau-annuler" ${der ? '' : 'disabled'}
        aria-label="${der ? `Annuler la dernière entrée (${der} ml)` : 'Rien à annuler'}">${I.annuler}<span>${der ? `${der}` : ''}</span></button>
    </div>
    ${total >= obj ? `<p class="statut statut-ok">${I.ok}<span>Objectif d'eau atteint</span></p>` : ''}
  </section>`;
}

function texteQuantite(a) {
  const q = a.unite === 'piece' ? `×${F.nombre(a.quantite, 1)}` : `${F.nombre(a.quantite, 1)} ${a.unite}`;
  return [q, a.precision].filter(Boolean).join(' · ');
}

function rendreRepas(r, coches, tr) {
  const tous = tr.coches === tr.nb;
  const aliments = r.aliments
    .map((a) => {
      const coche = coches.includes(a.id);
      const badge = a.decalageG ? ` <span class="badge">${F.signe(a.decalageG, 0)} g</span>` : '';
      return `<li><button class="aliment" role="checkbox" aria-checked="${coche}" data-action="cocher" data-id="${esc(a.id)}" data-cle="al-${esc(a.id)}">
        <span class="case" aria-hidden="true">${I.coche}</span>
        <span class="aliment-texte"><span class="aliment-nom">${esc(a.nom)}</span><span class="aliment-qte">${esc(texteQuantite(a))}${badge}</span></span>
        <span class="aliment-valeurs"><span>${F.kcal(a.kcal)} kcal</span><span>${F.grammes(a.proteines)} g P</span></span>
      </button></li>`;
    })
    .join('');
  return `<section class="carte repas" aria-label="${esc(r.nom)}">
    <header class="repas-entete">
      <div>
        <h2>${esc(r.nom)}${r.precision ? ` <span class="repas-precision">${esc(r.precision)}</span>` : ''}</h2>
        <p class="repas-total">${F.kcal(tr.kcal)} / ${F.kcal(tr.kcalTotal)} kcal · ${F.grammes(tr.proteines)} / ${F.grammes(tr.proteinesTotal)} g P</p>
      </div>
      <button class="btn-petit" data-action="cocher-repas" data-repas="${esc(r.id)}" data-cle="repas-${esc(r.id)}">${tous ? 'Tout décocher' : 'Tout cocher'}</button>
    </header>
    <ul class="aliments">${aliments}</ul>
  </section>`;
}

// « riz basmati cru au midi et au soir »
function descriptionAjustables() {
  const groupes = new Map();
  for (const a of L.alimentsAjustables(CONFIG)) {
    const nom = `${a.nom.toLowerCase()}${a.precision ? ` ${a.precision}` : ''}`;
    if (!groupes.has(nom)) groupes.set(nom, []);
    groupes.get(nom).push(`au ${a.repasNom.toLowerCase()}`);
  }
  const listeFr = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}`);
  return listeFr([...groupes.entries()].map(([nom, repas]) => `${nom} ${listeFr(repas)}`));
}

const pct = (x) => `${F.nombre(Math.abs(x), 2, 2)} %`;
// Variation signée à partir d'une perte (perte 0,21 → « −0,21 % »)
const variation = (perte) => `${F.signe(-perte, 2)} %`;
const decrirePerte = (x) => (x >= 0 ? `perte de ${pct(x)}` : `prise de ${pct(x)}`);
const cibleTexte = () => `${F.nombre(A.perteMinPct, 1)}–${F.nombre(A.perteCibleMaxPct, 1)} %`;

function contenuAlerte(a, p, decActuel) {
  const qui = descriptionAjustables();
  if (a.alerte === 'baisse') {
    const constat = `Perte moyenne inférieure à ${F.nombre(A.perteMinPct, 1)} % par semaine, deux semaines de suite (${variation(a.taux[0])} puis ${variation(a.taux[1])}).`;
    let action;
    if (!p.possible) {
      action = `L'objectif est déjà au plancher de ${F.kcal(A.plancherKcal)} kcal : aucun retrait possible.`;
    } else {
      action = `Proposition : retirer ${Math.abs(p.deltaG)} g de ${qui} → objectif <strong>${F.kcal(p.kcalApres)} kcal</strong> (${F.signe(p.kcalApres - p.kcalAvant, 0)} kcal).`;
      if (p.limiteParPlancher) action += ` Limité à ${Math.abs(p.deltaG)} g pour ne pas passer sous ${F.kcal(A.plancherKcal)} kcal.`;
    }
    return { titre: 'Ajustement conseillé : −150 kcal', constat, action };
  }
  const constat = `${decrirePerte(a.taux[0]).replace(/^./, (c) => c.toUpperCase())} la semaine dernière (cible ${cibleTexte()}, alerte au-delà de ${F.nombre(A.perteMaxPct, 1)} %).`;
  const verbe = decActuel < 0 ? 'remettre' : 'ajouter';
  const action = `Proposition : ${verbe} ${p.deltaG} g de ${qui} → objectif <strong>${F.kcal(p.kcalApres)} kcal</strong> (${F.signe(p.kcalApres - p.kcalAvant, 0)} kcal).`;
  return { titre: 'Perte trop rapide, risque de perte musculaire : +150 kcal conseillé', constat, action };
}

function rendreAlerte(contexte) {
  const a = analyse();
  if (!a.alerte) return '';
  const dec = decalage(aujourdhui());
  const p = L.proposerAjustement(a.alerte, CONFIG, dec);
  const c = contenuAlerte(a, p, dec);
  return `<section class="alerte alerte-${a.alerte}" role="status">
    <h2 class="alerte-titre">${I.attention}<span>${c.titre}</span></h2>
    <p>${c.constat}</p>
    <p>${c.action}</p>
    <div class="alerte-actions">
      ${p.possible ? `<button class="btn btn-primaire" data-action="ajustement-appliquer" data-type="${a.alerte}">Appliquer</button>` : ''}
      ${contexte === 'jour' ? '<button class="btn btn-secondaire" data-action="onglet" data-onglet="evolution">Voir le détail</button>' : ''}
    </div>
  </section>`;
}

function rendreRappelSauvegarde() {
  const premiere = L.premiereDate(etat.donnees);
  if (!premiere) return '';
  const auj = aujourdhui();
  const der = etat.prefs.derniereSauvegarde;
  const ref = der || premiere;
  if (L.ecartJours(ref, auj) < (der ? 14 : 7)) return '';
  const texte = der
    ? `Dernière sauvegarde : ${F.dateRelative(der, auj).toLowerCase()}.`
    : "Aucune sauvegarde pour l'instant.";
  return `<section class="rappel">${I.exporter}<p>${texte} iOS peut effacer les données locales : exporte-les régulièrement.</p>
    <button class="btn-petit" data-action="exporter">Exporter</button></section>`;
}

// ----- Onglet Mesures -----

function rendreMesures() {
  return rendreBlocMesure('poids') + rendreBlocMesure('taille');
}

function rendreBlocMesure(type) {
  const T = TYPES[type];
  const mesures = etat.donnees[type];
  const liste = L.triees(mesures).reverse(); // plus récent d'abord
  const auj = aujourdhui();

  let resume;
  if (type === 'poids') {
    const mg = L.moyenneGlissante(mesures, auj, 7);
    const der = liste[0];
    resume = `<div class="stats">
      <div class="stat"><span class="stat-libelle">Moyenne 7 jours</span>
        <span class="stat-valeur">${mg ? `${F.kg(mg.moyenne)} kg` : '—'}</span>
        <span class="stat-sous">${mg ? pluriel(mg.n, 'pesée') : 'aucune pesée récente'}</span></div>
      <div class="stat"><span class="stat-libelle">Dernière pesée</span>
        <span class="stat-valeur">${der ? `${F.kg(der.valeur)} kg` : '—'}</span>
        <span class="stat-sous">${der ? F.dateRelative(der.date, auj) : '&nbsp;'}</span></div>
    </div>`;
  } else {
    const semaine = liste.find((m) => L.debutSemaine(m.date) === L.debutSemaine(auj));
    resume = semaine
      ? `<p class="statut statut-ok">${I.ok}<span>Mesure de la semaine faite : ${F.cm(semaine.valeur)} cm (${F.dateCourte(semaine.date, auj)})</span></p>`
      : `<p class="statut">${I.info}<span>Mesure de la semaine à faire</span></p>`;
  }

  const visibles = type === 'poids' && !etat.toutPoids ? liste.slice(0, 10) : liste;
  const lignes = visibles
    .map((m, i) => {
      const prec = liste[i + 1];
      const delta = prec ? F.signe(m.valeur - prec.valeur, 1) : '';
      const quand = F.dateCourte(m.date, auj);
      return `<li class="mesure">
        <span class="mesure-date">${quand}</span>
        <span class="mesure-valeur">${T.fmt(m.valeur)} ${T.unite}</span>
        <span class="mesure-delta">${delta}</span>
        <button class="btn-icone" data-action="mesure-modifier" data-type="${type}" data-date="${m.date}" aria-label="Modifier la ${T.nom} du ${quand}">${I.crayon}</button>
        <button class="btn-icone" data-action="mesure-supprimer" data-type="${type}" data-date="${m.date}" aria-label="Supprimer la ${T.nom} du ${quand}">${I.poubelle}</button>
      </li>`;
    })
    .join('');
  const plus = type === 'poids' && liste.length > 10
    ? `<button class="btn-lien" data-action="tout-poids">${etat.toutPoids ? 'Afficher moins' : `Tout afficher (${liste.length})`}</button>`
    : '';

  const valeurAuj = mesures[auj];
  return `<section class="carte" aria-labelledby="titre-${type}">
    <div class="carte-titre"><h2 id="titre-${type}">${T.titre}</h2><span class="carte-sous">${T.sous}</span></div>
    ${resume}
    <form class="saisie" data-type="${type}" novalidate>
      <div class="saisie-champs">
        <label class="champ"><span>Date</span>
          <input type="date" name="date" value="${auj}" max="${auj}" required></label>
        <label class="champ"><span>${T.libelle}</span>
          <input type="text" name="valeur" inputmode="decimal" autocomplete="off" enterkeyhint="done"
            placeholder="${T.exemple}" value="${valeurAuj !== undefined ? F.nombre(valeurAuj, 2) : ''}"
            ${valeurAuj !== undefined ? 'data-prerempli="1"' : ''}></label>
      </div>
      <p class="aide" data-aide aria-live="polite"></p>
      <button class="btn btn-primaire btn-large" type="submit">Enregistrer</button>
    </form>
    ${liste.length ? `<ul class="liste-mesures">${lignes}</ul>${plus}` : `<p class="vide">Aucune ${T.nom} pour l'instant.</p>`}
  </section>`;
}

function majFormulaire(form) {
  const type = form.dataset.type;
  const T = TYPES[type];
  const mesures = etat.donnees[type];
  const date = form.elements.date.value;
  const champ = form.elements.valeur;
  const aide = $('[data-aide]', form);
  const bouton = $('button[type=submit]', form);
  aide.classList.remove('erreur');
  let texte = '';
  if (L.estDateISO(date) && mesures[date] !== undefined) {
    champ.value = F.nombre(mesures[date], 2);
    champ.dataset.prerempli = '1';
    bouton.textContent = 'Mettre à jour';
    texte = `Une ${T.nom} existe déjà ce jour-là (${T.fmt(mesures[date])} ${T.unite}) : elle sera remplacée.`;
  } else {
    if (champ.dataset.prerempli) {
      champ.value = '';
      delete champ.dataset.prerempli;
    }
    bouton.textContent = 'Enregistrer';
    if (type === 'taille' && L.estDateISO(date)) {
      const autre = L.mesureMemeSemaine(mesures, date);
      if (autre) texte = `Déjà une mesure cette semaine-là (${F.cm(autre.valeur)} cm, ${F.dateCourte(autre.date)}) : elle sera remplacée.`;
    }
  }
  aide.textContent = texte;
}

function brancherFormulaire(form) {
  majFormulaire(form);
  form.elements.date.addEventListener('change', () => majFormulaire(form));
  form.elements.valeur.addEventListener('input', () => {
    delete form.elements.valeur.dataset.prerempli;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    soumettreMesure(form);
  });
}

function soumettreMesure(form) {
  const type = form.dataset.type;
  const T = TYPES[type];
  const auj = aujourdhui();
  const date = form.elements.date.value;
  const aide = $('[data-aide]', form);
  const erreur = (msg) => {
    aide.textContent = msg;
    aide.classList.add('erreur');
  };
  if (!L.estDateISO(date)) return erreur('Choisis une date.');
  if (date > auj) return erreur('La date ne peut pas être dans le futur.');
  const v = L.lireDecimal(form.elements.valeur.value);
  const b = CONFIG.bornes[type];
  if (v === null || v < b.min || v > b.max) {
    return erreur(`Entre une valeur entre ${b.min} et ${b.max} ${T.unite} (ex. ${T.exemple}).`);
  }
  const mesures = etat.donnees[type];
  if (type === 'taille') {
    const autre = L.mesureMemeSemaine(mesures, date);
    if (autre) {
      const ok = confirm(`Une mesure existe déjà cette semaine-là (${F.cm(autre.valeur)} cm le ${F.dateCourte(autre.date)}).\n\nLa remplacer par ${F.cm(v)} cm le ${F.dateCourte(date)} ?`);
      if (!ok) return;
      delete mesures[autre.date];
    }
  }
  const existait = mesures[date] !== undefined;
  mesures[date] = L.arrondi(v, 2);
  enregistrer();
  form.elements.valeur.blur();
  rendre();
  toast(`${existait ? `${T.titre} mis à jour` : T.enregistre} : ${T.fmt(v)} ${T.unite}`);
}

// ----- Onglet Évolution -----

function rendreEvolution() {
  const auj = aujourdhui();
  const plages = [['1m', '1 mois'], ['3m', '3 mois'], ['tout', 'Tout']];
  let html = `<div class="segmente" role="group" aria-label="Période des graphiques">${plages
    .map(([k, l]) => `<button data-action="plage" data-plage="${k}" aria-pressed="${etat.plage === k}">${l}</button>`)
    .join('')}</div>`;

  html += rendreAlerte('evolution');

  const vp = L.variationTotale(etat.donnees.poids);
  const mg = L.moyenneGlissante(etat.donnees.poids, auj, 7);
  html += `<section class="carte">
    <div class="carte-titre"><h2>Poids</h2>${mg ? `<span class="carte-sous">moy. 7 j : ${F.kg(mg.moyenne)} kg</span>` : ''}</div>
    <div class="variation">
      <span class="variation-valeur">${vp ? `${F.signe(vp.delta, 1)} kg` : '—'}</span>
      <span class="variation-detail">${vp ? `depuis le début<br>${F.kg(vp.debut.valeur)} → ${F.kg(vp.fin.valeur)} kg` : 'Variation totale disponible dès 2 pesées'}</span>
    </div>
    <div class="legende">
      <span><i class="cle-point" style="background:${C.pesee}"></i>Pesée du jour</span>
      <span><i class="cle-ligne" style="background:${C.moyenne}"></i>Moyenne 7 jours</span>
    </div>
    <div class="graphique" id="graphique-poids"></div>
  </section>`;

  const vt = L.variationTotale(etat.donnees.taille);
  html += `<section class="carte">
    <div class="carte-titre"><h2>Tour de taille</h2><span class="carte-sous">1 mesure / semaine</span></div>
    <div class="variation">
      <span class="variation-valeur">${vt ? `${F.signe(vt.delta, 1)} cm` : '—'}</span>
      <span class="variation-detail">${vt ? `depuis le début<br>${F.cm(vt.debut.valeur)} → ${F.cm(vt.fin.valeur)} cm` : 'Variation totale disponible dès 2 mesures'}</span>
    </div>
    <div class="graphique" id="graphique-taille"></div>
  </section>`;

  html += rendreAnalyse();
  html += rendreAjustements();
  return html;
}

function filtrePlage(liste) {
  const auj = aujourdhui();
  const debut = { '1m': L.ajouterJours(auj, -30), '3m': L.ajouterJours(auj, -91), tout: '' }[etat.plage];
  return liste.filter((m) => m.date >= debut);
}

function dessinerGraphiques() {
  const gp = $('#graphique-poids');
  const gt = $('#graphique-taille');
  if (gp) {
    dessinerGraphique(gp, {
      titre: 'Évolution du poids : pesées du jour et moyenne sur 7 jours',
      unite: 'kg',
      decimales: 1,
      vide: 'Ajoute au moins 2 pesées pour voir la courbe.',
      series: [
        { nom: 'Pesée', type: 'points', couleur: C.pesee, donnees: filtrePlage(L.triees(etat.donnees.poids)) },
        { nom: 'Moyenne 7 j', type: 'ligne', couleur: C.moyenne, donnees: filtrePlage(L.serieMoyenneGlissante(etat.donnees.poids)) },
      ],
    });
  }
  if (gt) {
    dessinerGraphique(gt, {
      titre: 'Évolution du tour de taille',
      unite: 'cm',
      decimales: 1,
      vide: 'Ajoute au moins 2 mesures (une par semaine) pour voir la courbe.',
      series: [
        { nom: 'Tour de taille', type: 'ligne', marqueurs: true, couleur: C.taille, donnees: filtrePlage(L.triees(etat.donnees.taille)) },
      ],
    });
  }
}

function rendreAnalyse() {
  const a = analyse();
  const auj = aujourdhui();
  const der = a.taux?.[a.taux.length - 1];
  const statuts = {
    attente: ['info', 'En attente de données',
      `L'analyse démarre après ${A.semainesMin} semaines complètes (lundi → dimanche, au moins ${A.peseesMinParSemaine} pesées chacune). Encore ${pluriel(a.manquantes ?? 0, 'semaine')}.`],
    'attente-ajustement': ['info', 'Nouvel objectif en test',
      `Depuis l'ajustement du ${a.dernierAjustement ? F.dateCourte(a.dernierAjustement.date, auj) : ''}, l'analyse attend une semaine complète (lundi → dimanche) avec le nouvel objectif.`],
    'trop-lent': ['attention', 'Perte trop lente',
      `Sous ${F.nombre(A.perteMinPct, 1)} % deux semaines de suite. Ajustement conseillé ci-dessus.`],
    lent: ['attention', 'Perte lente cette semaine',
      `${der !== undefined ? decrirePerte(der).replace(/^./, (c) => c.toUpperCase()) : ''} (cible ${cibleTexte()}). Alerte si cela se répète la semaine suivante.`],
    cible: ['ok', 'Dans la cible',
      `${der !== undefined ? decrirePerte(der).replace(/^./, (c) => c.toUpperCase()) : ''} la semaine dernière (cible ${cibleTexte()}).`],
    rapide: ['info', 'Un peu rapide',
      `${der !== undefined ? decrirePerte(der).replace(/^./, (c) => c.toUpperCase()) : ''} : au-dessus de la cible (${cibleTexte()}), sous le seuil d'alerte de ${F.nombre(A.perteMaxPct, 1)} %.`],
    'trop-rapide': ['attention', 'Perte trop rapide',
      `Au-delà de ${F.nombre(A.perteMaxPct, 1)} % par semaine : risque de perte musculaire. Ajustement conseillé ci-dessus.`],
  };
  const [icone, titre, detail] = statuts[a.etat];
  const classe = { ok: 'statut-ok', attention: 'statut-attention', info: '' }[icone];

  const semaines = [...a.semaines].reverse().slice(0, 10);
  const lignes = semaines
    .map((s) => {
      let variation;
      if (!s.complete) variation = '<span class="discret">en cours</span>';
      else if (!s.valide) variation = `<span class="discret">&lt; ${A.peseesMinParSemaine} pesées</span>`;
      else if (s.pertePct === undefined) variation = '<span class="discret">référence</span>';
      else variation = `${F.signe(-s.pertePct, 2)} %`;
      return `<tr><td>${F.dateAxe(s.debut)}</td><td>${F.kg(s.moyenne)}</td><td>${s.n}</td><td>${variation}</td></tr>`;
    })
    .join('');

  return `<section class="carte">
    <div class="carte-titre"><h2>Analyse hebdomadaire</h2><span class="carte-sous">cible ${cibleTexte()} / sem.</span></div>
    <div class="statut ${classe}">${I[icone]}<div><strong>${titre}</strong><p>${detail}</p></div></div>
    ${semaines.length ? `<table class="tableau">
      <thead><tr><th>Semaine du</th><th>Moy. (kg)</th><th>Pesées</th><th>Var. / sem.</th></tr></thead>
      <tbody>${lignes}</tbody></table>` : '<p class="vide">Pas encore de pesée.</p>'}
    <p class="note">Calcul sur la moyenne de chaque semaine (lundi → dimanche), jamais sur une pesée isolée.</p>
  </section>`;
}

function rendreAjustements() {
  const auj = aujourdhui();
  const dec = decalage(auj);
  const t = L.totauxPlan(CONFIG, dec);
  const ajustable = L.alimentsAjustables(CONFIG)[0];
  const liste = [...etat.donnees.ajustements].reverse();
  const lignes = liste
    .map((a) => `<li>
      <div class="ajustement-ligne"><strong>${F.dateCourte(a.date, auj)}</strong>
        <span>${F.signe(a.deltaG, 0)} g / repas · ${F.kcal(a.kcalAvant)} → ${F.kcal(a.kcalApres)} kcal</span></div>
      ${a.motif ? `<p class="note">${esc(a.motif)}</p>` : ''}
    </li>`)
    .join('');
  return `<section class="carte">
    <div class="carte-titre"><h2>Objectif et ajustements</h2></div>
    <div class="stats">
      <div class="stat"><span class="stat-libelle">Objectif actuel</span>
        <span class="stat-valeur">${F.kcal(t.kcal)} kcal</span>
        <span class="stat-sous">${F.grammes(t.proteines)} g de protéines</span></div>
      ${ajustable ? `<div class="stat"><span class="stat-libelle">${esc(ajustable.nom)} / repas</span>
        <span class="stat-valeur">${F.nombre(Math.max(0, ajustable.quantite + dec), 1)} g</span>
        <span class="stat-sous">${dec ? `${F.signe(dec, 0)} g vs plan initial` : 'plan initial'}</span></div>` : ''}
    </div>
    <p class="note">Plancher : ${F.kcal(A.plancherKcal)} kcal. Pas d'ajustement : ±${A.pasG} g par repas.</p>
    ${liste.length ? `<h3 class="sous-titre">Historique</h3><ul class="liste-ajustements">${lignes}</ul>
      <button class="btn btn-secondaire btn-large" data-action="ajustement-annuler">Annuler le dernier ajustement</button>`
      : '<p class="vide">Aucun ajustement appliqué pour l\'instant.</p>'}
  </section>`;
}

// ----- Réglages -----

function rendreReglages() {
  const auj = aujourdhui();
  const r = L.resumeDonnees(etat.donnees);
  const der = etat.prefs.derniereSauvegarde;
  const persistance = {
    true: `${I.ok}<span>Stockage persistant accordé</span>`,
    false: `${I.info}<span>Stockage persistant non accordé par le navigateur : pense aux exports.</span>`,
    null: `${I.info}<span>Stockage persistant non pris en charge : pense aux exports.</span>`,
    undefined: `${I.info}<span>Vérification du stockage…</span>`,
  }[String(etat.persistant)];
  return `
    <section class="reglages-bloc">
      <h3>Sauvegarde (fichier JSON)</h3>
      <p>Tes données restent uniquement sur ce téléphone. iOS peut les effacer (app peu utilisée, stockage plein) : exporte-les régulièrement dans Fichiers ou iCloud Drive.</p>
      <p class="note">Dernier export : ${der ? `${F.dateCourte(der, auj)} (${F.dateRelative(der, auj).toLowerCase()})` : 'jamais'}</p>
      <div class="boutons-ligne">
        <button class="btn btn-primaire" data-action="exporter">${I.exporter}<span>Exporter</span></button>
        <button class="btn btn-secondaire" data-action="importer">${I.importer}<span>Importer</span></button>
      </div>
    </section>
    <section class="reglages-bloc">
      <h3>Stockage</h3>
      <p class="statut ${etat.persistant ? 'statut-ok' : ''}">${persistance}</p>
      <p class="note">${pluriel(r.jours, 'jour')} suivis · ${pluriel(r.poids, 'pesée')} · ${pluriel(r.taille, 'mesure')} de taille · ${pluriel(r.ajustements, 'ajustement')}</p>
    </section>
    <section class="reglages-bloc">
      <h3>Plan nutritionnel</h3>
      <p class="note">Le plan se modifie dans le fichier <code>js/config.js</code> du dépôt GitHub. Objectif actuel : ${F.kcal(L.totauxPlan(CONFIG, decalage(auj)).kcal)} kcal, eau ${F.litres(CONFIG.eau.objectifMl)} L.</p>
    </section>
    <section class="reglages-bloc">
      <h3>Zone sensible</h3>
      <button class="btn btn-danger btn-large" data-action="tout-effacer">${I.poubelle}<span>Effacer toutes les données</span></button>
    </section>
    <p class="note version">Suivi sèche · version ${VERSION.startsWith('__') ? 'dev' : esc(VERSION)}</p>`;
}

function ouvrirReglages() {
  $('#reglages-contenu').innerHTML = rendreReglages();
  const d = $('#reglages');
  if (!d.open) d.showModal();
}

// ---------------------------------------------------------------------
// Export / import
// ---------------------------------------------------------------------

function marquerSauvegarde() {
  etat.prefs = S.ecrirePrefs({ derniereSauvegarde: aujourdhui() });
  rendre();
  if ($('#reglages').open) ouvrirReglages();
}

async function exporter() {
  const json = JSON.stringify(L.preparerExport(etat.donnees), null, 2);
  const nom = `suivi-seche-${aujourdhui()}.json`;
  const fichier = new File([json], nom, { type: 'application/json' });
  // Sur iPhone : feuille de partage → « Enregistrer dans Fichiers ».
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: 'Sauvegarde Suivi sèche' });
      marquerSauvegarde();
      toast('Sauvegarde exportée');
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
      console.warn('Partage impossible, téléchargement à la place', e);
    }
  }
  const url = URL.createObjectURL(fichier);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  marquerSauvegarde();
  toast('Sauvegarde téléchargée');
}

async function importer(fichier) {
  let donnees;
  try {
    donnees = L.normaliserDonnees(JSON.parse(await fichier.text()));
  } catch (e) {
    toast(`Import impossible : ${e instanceof SyntaxError ? "ce n'est pas un fichier JSON valide" : e.message}`);
    return;
  }
  const r = L.resumeDonnees(donnees);
  const ok = confirm(`Remplacer toutes les données actuelles par cette sauvegarde ?\n\n${pluriel(r.jours, 'jour')} · ${pluriel(r.poids, 'pesée')} · ${pluriel(r.taille, 'mesure')} de taille · ${pluriel(r.ajustements, 'ajustement')}`);
  if (!ok) return;
  etat.donnees = donnees;
  enregistrer();
  rendre();
  ouvrirReglages();
  toast('Données importées');
}

// ---------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------

function appliquerAjustement(type) {
  const auj = aujourdhui();
  const a = analyse();
  if (a.alerte !== type) return;
  const dec = decalage(auj);
  const p = L.proposerAjustement(type, CONFIG, dec);
  if (!p.possible) return;
  const verbe = type === 'baisse' ? 'Retirer' : dec < 0 ? 'Remettre' : 'Ajouter';
  const ok = confirm(`${verbe} ${Math.abs(p.deltaG)} g de ${descriptionAjustables()} ?\n\nNouvel objectif : ${F.kcal(p.kcalApres)} kcal (au lieu de ${F.kcal(p.kcalAvant)}), à partir d'aujourd'hui.`);
  if (!ok) return;
  const motif = type === 'baisse'
    ? `Perte < ${F.nombre(A.perteMinPct, 1)} %/sem. deux semaines de suite (${variation(a.taux[0])} puis ${variation(a.taux[1])})`
    : `Perte > ${F.nombre(A.perteMaxPct, 1)} %/sem. (${variation(a.taux[0])} sur la semaine)`;
  etat.donnees.ajustements.push(L.creerAjustement(p, auj, motif));
  enregistrer();
  rendre();
  toast(`Nouvel objectif : ${F.kcal(p.kcalApres)} kcal`);
}

function annulerDernierAjustement() {
  const der = etat.donnees.ajustements[etat.donnees.ajustements.length - 1];
  if (!der) return;
  const ok = confirm(`Annuler l'ajustement du ${F.dateCourte(der.date)} (${F.signe(der.deltaG, 0)} g par repas) ?\n\nL'objectif repassera à ${F.kcal(der.kcalAvant)} kcal.`);
  if (!ok) return;
  etat.donnees.ajustements.pop();
  enregistrer();
  rendre();
  toast('Ajustement annulé');
}

function changerOnglet(onglet) {
  if (!['jour', 'mesures', 'evolution'].includes(onglet)) return;
  const meme = etat.onglet === onglet;
  etat.onglet = onglet;
  if (onglet === 'jour' && meme) etat.jour = aujourdhui();
  rendre();
  window.scrollTo({ top: 0 });
}

const actions = {
  onglet: (b) => changerOnglet(b.dataset.onglet),
  'jour-prec': () => {
    etat.jour = L.ajouterJours(etat.jour, -1);
    rendre();
  },
  'jour-suiv': () => {
    if (etat.jour >= aujourdhui()) return;
    etat.jour = L.ajouterJours(etat.jour, 1);
    rendre();
  },
  'jour-aujourdhui': () => {
    if (etat.jour === aujourdhui()) return;
    etat.jour = aujourdhui();
    rendre();
  },
  cocher: (b) => {
    const id = b.dataset.id;
    modifierJour(etat.jour, (j) => {
      j.coches = j.coches.includes(id) ? j.coches.filter((c) => c !== id) : [...j.coches, id];
    });
    rendre();
  },
  'cocher-repas': (b) => {
    const repas = CONFIG.repas.find((r) => r.id === b.dataset.repas);
    if (!repas) return;
    const ids = repas.aliments.map((a) => a.id);
    modifierJour(etat.jour, (j) => {
      const tous = ids.every((id) => j.coches.includes(id));
      j.coches = tous ? j.coches.filter((c) => !ids.includes(c)) : [...new Set([...j.coches, ...ids])];
    });
    rendre();
  },
  'eau-ajouter': (b) => {
    const ml = Number(b.dataset.ml);
    modifierJour(etat.jour, (j) => j.eau.push(ml));
    rendre();
  },
  'eau-annuler': () => {
    const j = jourDonnees(etat.jour);
    if (!j.eau.length) return;
    const ml = j.eau[j.eau.length - 1];
    modifierJour(etat.jour, (jj) => jj.eau.pop());
    rendre();
    toast(`${ml} ml retirés`);
  },
  'mesure-modifier': (b) => {
    const form = $(`form.saisie[data-type="${b.dataset.type}"]`);
    if (!form) return;
    form.elements.date.value = b.dataset.date;
    majFormulaire(form);
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    form.elements.valeur.focus({ preventScroll: true });
    form.elements.valeur.select();
  },
  'mesure-supprimer': (b) => {
    const { type, date } = b.dataset;
    const T = TYPES[type];
    const v = etat.donnees[type][date];
    if (v === undefined) return;
    if (!confirm(`Supprimer la ${T.nom} du ${F.dateCourte(date)} (${T.fmt(v)} ${T.unite}) ?`)) return;
    delete etat.donnees[type][date];
    enregistrer();
    rendre();
    toast(`${T.nom.charAt(0).toUpperCase() + T.nom.slice(1)} supprimée`);
  },
  'tout-poids': () => {
    etat.toutPoids = !etat.toutPoids;
    rendre();
  },
  plage: (b) => {
    etat.plage = b.dataset.plage;
    rendre();
  },
  'ajustement-appliquer': (b) => appliquerAjustement(b.dataset.type),
  'ajustement-annuler': annulerDernierAjustement,
  reglages: ouvrirReglages,
  'reglages-fermer': () => $('#reglages').close(),
  exporter: () => exporter(),
  importer: () => $('#fichier-import').click(),
  'tout-effacer': () => {
    if (!confirm('Effacer TOUTES les données (repas, eau, pesées, tour de taille, ajustements) ?\n\nExporte-les avant si tu veux les garder.')) return;
    if (!confirm('Dernière confirmation : effacer définitivement ?')) return;
    etat.donnees = L.donneesVides();
    enregistrer();
    $('#reglages').close();
    rendre();
    toast('Toutes les données ont été effacées');
  },
  'installation-fermer': () => {
    S.ecrirePrefs({ installationMasquee: true });
    $('#installation').hidden = true;
    document.body.classList.remove('avec-installation');
  },
  'maj-appliquer': () => {
    const attente = etat.enregistrement?.waiting;
    if (!attente) return location.reload();
    etat.majDemandee = true;
    attente.postMessage('SKIP_WAITING');
  },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
  const fn = actions[b.dataset.action];
  if (fn) {
    e.preventDefault();
    fn(b);
  }
});

$('#fichier-import').addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (f) importer(f);
});

// Fermer la feuille de réglages en touchant le fond
$('#reglages').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});

// ---------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------

let minuteurToast;
function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('visible');
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => t.classList.remove('visible'), 2600);
}

// ---------------------------------------------------------------------
// iOS : bandeau d'installation, persistance, changement de jour
// ---------------------------------------------------------------------

function estIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function estInstallee() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

function initialiserInstallation() {
  const b = $('#installation');
  if (estIOS() && !estInstallee() && !etat.prefs.installationMasquee) {
    $('.icone-partager', b).innerHTML = I.partager;
    b.hidden = false;
    document.body.classList.add('avec-installation');
  }
}

// Si l'app reste ouverte (ou revient de l'arrière-plan) après minuit,
// on passe automatiquement au nouveau jour.
function verifierChangementDeJour() {
  const auj = aujourdhui();
  if (auj === etat.aujourdhuiConnu) return;
  if (etat.jour === etat.aujourdhuiConnu) etat.jour = auj;
  etat.aujourdhuiConnu = auj;
  rendre();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  verifierChangementDeJour();
  etat.enregistrement?.update().catch(() => {});
});
setInterval(verifierChangementDeJour, 60 * 1000);

let largeurPrecedente = window.innerWidth;
let minuteurResize;
window.addEventListener('resize', () => {
  clearTimeout(minuteurResize);
  minuteurResize = setTimeout(() => {
    if (window.innerWidth === largeurPrecedente) return;
    largeurPrecedente = window.innerWidth;
    if (etat.onglet === 'evolution') dessinerGraphiques();
  }, 150);
});

// ---------------------------------------------------------------------
// Service worker (hors ligne + mises à jour)
// ---------------------------------------------------------------------

function proposerMiseAJour() {
  $('#mise-a-jour').hidden = false;
}

async function initialiserServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    etat.enregistrement = reg;
    if (reg.waiting && navigator.serviceWorker.controller) proposerMiseAJour();
    reg.addEventListener('updatefound', () => {
      const nouveau = reg.installing;
      nouveau?.addEventListener('statechange', () => {
        if (nouveau.state === 'installed' && navigator.serviceWorker.controller) proposerMiseAJour();
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (etat.majDemandee) location.reload();
    });
  } catch (e) {
    console.warn('Service worker non enregistré', e);
  }
}

// ---------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------

rendre();
initialiserInstallation();
initialiserServiceWorker();
S.demanderPersistance().then((r) => {
  etat.persistant = r;
  if ($('#reglages').open) ouvrirReglages();
});

// Accès pour les tests automatisés et le débogage.
window.__suiviSeche = { etat, rendre };
