// Service worker : met l'app en cache pour qu'elle marche hors ligne.
// VERSION est remplacée à chaque déploiement par le workflow GitHub
// Actions (hash du commit) : le nouveau cache remplace alors l'ancien.
const VERSION = '__VERSION__';
const CACHE = `suivi-seche-${VERSION}`;

// Chemins RELATIFS (au dossier du service worker) : l'app fonctionne
// dans un sous-dossier, par ex. pseudo.github.io/nom-du-repo/.
const FICHIERS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/charts.js',
  './js/config.js',
  './js/format.js',
  './js/logic.js',
  './js/store.js',
  './js/version.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

// En local (développement) : réseau d'abord, pour voir les modifications.
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname) || VERSION.startsWith('__');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FICHIERS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) => Promise.all(cles.filter((c) => c.startsWith('suivi-seche-') && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

// La page demande d'activer la nouvelle version (bouton « Mettre à jour »).
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (DEV) {
    event.respondWith(
      fetch(req)
        .then((rep) => {
          if (rep.ok) {
            const copie = rep.clone();
            caches.open(CACHE).then((c) => c.put(req, copie));
          }
          return rep;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
    );
    return;
  }

  // Production : cache d'abord (rapide, hors ligne), réseau sinon.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((enCache) => {
      if (enCache) return enCache;
      if (req.mode === 'navigate') {
        return caches.match('./index.html').then((index) => index || fetch(req));
      }
      return fetch(req);
    }),
  );
});
