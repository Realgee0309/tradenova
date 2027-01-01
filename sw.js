const CACHE = 'tradenova-v26';
const SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/main.js',
  './js/config.js',
  './js/utils.js',
  './js/state.js',
  './js/logger.js',
  './js/backend.js',
  './js/deriv/client.js',
  './js/account/account.js',
  './js/builder/blocks.js',
  './js/builder/workspace.js',
  './js/engine/interpreter.js',
  './js/engine/engine.js',
  './js/charts/chart.js',
  './js/run/panel.js',
  './js/strategies/loader.js',
  './strategies/starter.xml',
  './strategies/martingale.xml',
  './strategies/dalembert.xml',
  './strategies/oscars_grind.xml',
  './assets/logo.svg',
  './favicon.svg',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
      return response;
    }).catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
  );
});
