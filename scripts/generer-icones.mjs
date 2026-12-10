// Génère les icônes PNG à partir de icons/icone.svg (Playwright requis).
// Usage : node scripts/generer-icones.mjs
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

// require() trouve aussi une installation globale de Playwright.
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = await readFile(new URL('../icons/icone.svg', import.meta.url), 'utf8');
// Version « maskable » : glyphe réduit pour rester dans la zone sûre (cercle de 80 %).
const svgMaskable = svg.replace('<g id="glyphe">', '<g id="glyphe" transform="translate(512 512) scale(0.78) translate(-512 -490)">');

const sorties = [
  ['icons/apple-touch-icon.png', 180, svg],
  ['icons/icon-192.png', 192, svg],
  ['icons/icon-512.png', 512, svg],
  ['icons/icon-maskable-512.png', 512, svgMaskable],
];

const navigateur = await chromium.launch();
for (const [fichier, taille, source] of sorties) {
  const page = await navigateur.newPage({ viewport: { width: taille, height: taille }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0">${source.replace('<svg ', `<svg width="${taille}" height="${taille}" `)}</body></html>`);
  await page.screenshot({ path: new URL(`../${fichier}`, import.meta.url).pathname, omitBackground: false });
  await page.close();
  console.log('✓', fichier);
}
await navigateur.close();
