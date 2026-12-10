// Graphiques SVG légers (sans bibliothèque) : points + courbes datés,
// curseur et infobulle au toucher / survol / clavier.
import { ajouterJours, ecartJours } from './logic.js';
import { dateAxe, dateCourte, nombre } from './format.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function pasJoli(etendue, cible) {
  const brut = etendue / cible;
  const p = 10 ** Math.floor(Math.log10(brut));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= brut - 1e-9) return m * p;
  return 10 * p;
}

/**
 * @param {HTMLElement} el conteneur
 * @param {object} o
 *   series : [{ nom, couleur, type: 'points' | 'ligne', donnees: [{date, valeur}] }]
 *   unite, decimales, titre, vide (texte si pas assez de données)
 */
export function dessinerGraphique(el, o) {
  el._abort?.abort();
  el.textContent = '';
  const decimales = o.decimales ?? 1;
  const series = o.series.filter((s) => s.donnees.length);
  const toutes = series.flatMap((s) => s.donnees);
  const datesUniques = [...new Set(toutes.map((p) => p.date))].sort();

  if (datesUniques.length < 2) {
    const p = document.createElement('p');
    p.className = 'graphique-vide';
    p.textContent = o.vide;
    el.append(p);
    return;
  }

  const L = Math.max(260, Math.round(el.clientWidth || 320));
  const H = 210;
  const m = { g: 44, d: 14, h: 16, b: 28 };

  // Domaine X (dates) et Y (valeurs)
  const x0 = datesUniques[0];
  const x1 = datesUniques[datesUniques.length - 1];
  const nJours = Math.max(1, ecartJours(x0, x1));
  const valeurs = toutes.map((p) => p.valeur);
  let ymin = Math.min(...valeurs);
  let ymax = Math.max(...valeurs);
  if (ymax - ymin < 1) {
    const c = (ymax + ymin) / 2;
    ymin = c - 0.5;
    ymax = c + 0.5;
  }
  const pas = pasJoli(ymax - ymin, 4);
  ymin = Math.floor(ymin / pas + 1e-9) * pas;
  ymax = Math.ceil(ymax / pas - 1e-9) * pas;
  const nTicks = Math.round((ymax - ymin) / pas);
  const decTicks = pas < 1 ? (pas < 0.5 ? 2 : 1) : 0;

  const X = (d) => m.g + (ecartJours(x0, d) / nJours) * (L - m.g - m.d);
  const Y = (v) => m.h + (1 - (v - ymin) / (ymax - ymin)) * (H - m.h - m.b);

  let svg = `<svg viewBox="0 0 ${L} ${H}" width="${L}" height="${H}" role="img" tabindex="0" aria-label="${esc(o.titre)}">`;

  // Grille + graduations Y
  for (let i = 0; i <= nTicks; i++) {
    const v = ymin + i * pas;
    const y = Y(v).toFixed(1);
    svg += `<line class="grille" x1="${m.g}" x2="${L - m.d}" y1="${y}" y2="${y}"/>`;
    svg += `<text class="axe" x="${m.g - 8}" y="${(+y + 4).toFixed(1)}" text-anchor="end">${nombre(v, decTicks, decTicks)}</text>`;
  }

  // Graduations X : jusqu'à 4 dates régulièrement espacées
  const nLabels = nJours >= 3 ? 4 : 2;
  const vues = new Set();
  for (let i = 0; i < nLabels; i++) {
    const d = ajouterJours(x0, Math.round((i * nJours) / (nLabels - 1)));
    if (vues.has(d)) continue;
    vues.add(d);
    const ancre = i === 0 ? 'start' : i === nLabels - 1 ? 'end' : 'middle';
    svg += `<text class="axe" x="${X(d).toFixed(1)}" y="${H - 6}" text-anchor="${ancre}">${dateAxe(d)}</text>`;
  }

  // Séries : points d'abord, courbes ensuite (au-dessus)
  const ordre = [...series].sort((a, b) => (a.type === 'points' ? -1 : 0) - (b.type === 'points' ? -1 : 0));
  for (const s of ordre) {
    if (s.type === 'points') {
      for (const p of s.donnees) {
        svg += `<circle class="point" cx="${X(p.date).toFixed(1)}" cy="${Y(p.valeur).toFixed(1)}" r="4" fill="${esc(s.couleur)}"/>`;
      }
    } else {
      const d = s.donnees.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)},${Y(p.valeur).toFixed(1)}`).join(' ');
      svg += `<path class="courbe" d="${d}" stroke="${esc(s.couleur)}"/>`;
      if (s.marqueurs) {
        for (const p of s.donnees) {
          svg += `<circle class="point" cx="${X(p.date).toFixed(1)}" cy="${Y(p.valeur).toFixed(1)}" r="4" fill="${esc(s.couleur)}"/>`;
        }
      }
      // Valeur en bout de courbe (étiquette sélective)
      const der = s.donnees[s.donnees.length - 1];
      const ex = X(der.date);
      const ey = Y(der.valeur);
      svg += `<circle class="point" cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4.5" fill="${esc(s.couleur)}"/>`;
      const haut = ey - 12 > m.h;
      svg += `<text class="etiquette" x="${(ex - 2).toFixed(1)}" y="${(haut ? ey - 11 : ey + 20).toFixed(1)}" text-anchor="end">${nombre(der.valeur, decimales, decimales)}</text>`;
    }
  }

  svg += `<line class="curseur" x1="0" x2="0" y1="${m.h}" y2="${H - m.b}" visibility="hidden"/>`;
  svg += `<g class="curseur-points"></g>`;
  svg += '</svg>';
  el.innerHTML = svg;

  // ----- Interaction : curseur + infobulle -----
  const svgEl = el.querySelector('svg');
  const curseur = svgEl.querySelector('.curseur');
  const groupePoints = svgEl.querySelector('.curseur-points');
  const bulle = document.createElement('div');
  bulle.className = 'infobulle';
  bulle.hidden = true;
  el.append(bulle);

  const parDate = series.map((s) => new Map(s.donnees.map((p) => [p.date, p.valeur])));
  let index = -1;

  function afficher(i) {
    index = i;
    const date = datesUniques[i];
    const cx = X(date);
    curseur.setAttribute('x1', cx);
    curseur.setAttribute('x2', cx);
    curseur.setAttribute('visibility', 'visible');
    groupePoints.innerHTML = '';

    bulle.textContent = '';
    const titre = document.createElement('div');
    titre.className = 'infobulle-date';
    titre.textContent = dateCourte(date);
    bulle.append(titre);
    series.forEach((s, k) => {
      const v = parDate[k].get(date);
      if (v === undefined) return;
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('class', 'point point-actif');
      c.setAttribute('cx', cx);
      c.setAttribute('cy', Y(v));
      c.setAttribute('r', 5.5);
      c.setAttribute('fill', s.couleur);
      groupePoints.append(c);

      const ligne = document.createElement('div');
      ligne.className = 'infobulle-ligne';
      const cle = document.createElement('span');
      cle.className = s.type === 'points' ? 'cle-point' : 'cle-ligne';
      cle.style.background = s.couleur;
      const val = document.createElement('strong');
      val.textContent = `${nombre(v, decimales, decimales)} ${o.unite}`;
      const nom = document.createElement('span');
      nom.className = 'infobulle-nom';
      nom.textContent = s.nom;
      ligne.append(cle, val, nom);
      bulle.append(ligne);
    });
    bulle.hidden = false;
    const r = svgEl.getBoundingClientRect();
    const echelle = r.width / L;
    const bw = bulle.offsetWidth;
    const gauche = Math.min(Math.max(0, cx * echelle - bw / 2), r.width - bw);
    bulle.style.left = `${gauche}px`;
  }

  function cacher() {
    index = -1;
    curseur.setAttribute('visibility', 'hidden');
    groupePoints.innerHTML = '';
    bulle.hidden = true;
  }

  function depuisPointeur(clientX) {
    const r = svgEl.getBoundingClientRect();
    const px = (clientX - r.left) * (L / r.width);
    let meilleur = 0;
    let ecart = Infinity;
    datesUniques.forEach((d, i) => {
      const e = Math.abs(X(d) - px);
      if (e < ecart) {
        ecart = e;
        meilleur = i;
      }
    });
    afficher(meilleur);
  }

  const ac = new AbortController();
  el._abort = ac;
  const opt = { signal: ac.signal };
  svgEl.addEventListener('pointerdown', (e) => depuisPointeur(e.clientX), opt);
  svgEl.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.buttons) depuisPointeur(e.clientX);
  }, opt);
  svgEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') cacher();
  }, opt);
  svgEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dep = e.key === 'ArrowLeft' ? -1 : 1;
      const i = index < 0 ? datesUniques.length - 1 : Math.min(datesUniques.length - 1, Math.max(0, index + dep));
      afficher(i);
    } else if (e.key === 'Escape') {
      cacher();
    }
  }, opt);
  svgEl.addEventListener('blur', cacher, opt);
  document.addEventListener('pointerdown', (e) => {
    if (!el.contains(e.target)) cacher();
  }, opt);
}
