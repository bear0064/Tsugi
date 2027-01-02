const CACHE_NAME = 'tsugi-jp-0.5.16';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles/theme.css',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/logo-lockup.png',
  './assets/mark-transparent.png',
  './data/packs.json',
  './data/freq-500.json',
  './data/jlpt-n5.json',
  './data/freq-2.json',
  './data/joinery-glue.json',
  './data/structural-notes.json',
  './engine/version.js',
  './engine/kana.js',
  './engine/bricks.js',
  './engine/fsrs.js',
  './engine/semantics.js',
  './engine/grammar.js',
  './engine/audio.js',
  './engine/store.js',
  './engine/app.js',
  './modes/snap-run.js',
  './modes/clause-weaver.js',
  './modes/focus-pulse.js',
  './modes/joinery-lab.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((resp) => (resp && resp.ok ? cache.put(url, resp) : null))
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isCodeOrDoc = event.request.mode === 'navigate' ||
    /\.(?:html|js|css)$/i.test(url.pathname) ||
    url.pathname.endsWith('/');

  if (isCodeOrDoc) {
    // Network-First for HTML/JS/CSS so GitHub Pages deploys show up immediately; offline falls back to cache
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-cache' }))
        .then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
