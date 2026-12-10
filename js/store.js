// Stockage local (localStorage) — aucune donnée ne quitte le téléphone.
import { donneesVides, normaliserDonnees } from './logic.js';

const CLE_DONNEES = 'suivi-seche/donnees';
const CLE_PREFS = 'suivi-seche/prefs';
const CLE_SECOURS = 'suivi-seche/donnees-illisibles';

export function charger() {
  const brut = localStorage.getItem(CLE_DONNEES);
  if (!brut) return donneesVides();
  try {
    return normaliserDonnees(JSON.parse(brut));
  } catch (e) {
    // On garde une copie du contenu illisible plutôt que de l'écraser.
    try { localStorage.setItem(CLE_SECOURS, brut); } catch { /* plein */ }
    console.error('Données illisibles', e);
    return donneesVides();
  }
}

export function sauvegarder(donnees) {
  localStorage.setItem(CLE_DONNEES, JSON.stringify(donnees));
}

export function effacer() {
  localStorage.removeItem(CLE_DONNEES);
}

export function lirePrefs() {
  try {
    return JSON.parse(localStorage.getItem(CLE_PREFS)) || {};
  } catch {
    return {};
  }
}

export function ecrirePrefs(modif) {
  const prefs = { ...lirePrefs(), ...modif };
  localStorage.setItem(CLE_PREFS, JSON.stringify(prefs));
  return prefs;
}

// Demande au navigateur de ne pas effacer les données sous pression de
// stockage. Renvoie true / false, ou null si l'API n'existe pas.
export async function demanderPersistance() {
  if (!navigator.storage || !navigator.storage.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
