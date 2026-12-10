// Mise en forme française des nombres et des dates.
import { depuisISO, ecartJours } from './logic.js';

const formats = new Map();
function fmt(min, max) {
  const cle = `${min}-${max}`;
  if (!formats.has(cle)) {
    formats.set(cle, new Intl.NumberFormat('fr-FR', { minimumFractionDigits: min, maximumFractionDigits: max }));
  }
  return formats.get(cle);
}

// Nombre avec au plus `max` décimales (et au moins `min`).
export function nombre(x, max = 0, min = 0) {
  return fmt(min, max).format(x);
}

export const kcal = (x) => nombre(Math.round(x));
export const grammes = (x) => nombre(x, 1);
export const kg = (x) => nombre(x, 1, 1);
export const cm = (x) => nombre(x, 1);

// Valeur signée avec un vrai signe moins : « −1,2 » / « +0,4 ».
export function signe(x, max = 1, min = max) {
  const v = nombre(Math.abs(x), max, min);
  if (Number(v.replace(',', '.').replace(/\s/g, '')) === 0) return v;
  return `${x < 0 ? '−' : '+'}${v}`;
}

export function litres(ml) {
  return nombre(ml / 1000, 2);
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// « Jeudi 10 décembre » (+ année si différente de l'année de référence)
export function dateLongue(iso, reference = iso) {
  const d = depuisISO(iso);
  const annee = d.getFullYear() !== depuisISO(reference).getFullYear() ? ` ${d.getFullYear()}` : '';
  return majuscule(`${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}${annee}`);
}

// « jeu. 10 déc. »
export function dateCourte(iso, reference = iso) {
  const d = depuisISO(iso);
  const annee = d.getFullYear() !== depuisISO(reference).getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${JOURS_COURTS[d.getDay()]} ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}${annee}`;
}

// « 10 déc. » (axes des graphiques)
export function dateAxe(iso) {
  const d = depuisISO(iso);
  return `${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
}

export function dateRelative(iso, aujourdhuiISO) {
  const n = ecartJours(iso, aujourdhuiISO);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Hier';
  if (n === -1) return 'Demain';
  if (n > 1) return `Il y a ${n} jours`;
  return `Dans ${-n} jours`;
}
