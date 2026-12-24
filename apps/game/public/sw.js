/* DREAMFALL ARENA service worker — offline-first PWA shell.
 *
 * Strategy:
 *  - Install: precache the app shell (index + hashed JS/CSS discovered from
 *    the served index), manifest, icons, and every GLB listed in
 *    models/manifest.json (~4 MB) so the installed game plays fully offline.
 *    Every precache add is best-effort: one missing file never fails install.
 *  - Navigations: network-first (fresh deploys win), cache fallback offline.
 *  - /assets/* (content-hashed by Vite): cache-first, immutable by name.
 *  - /models/*.glb: stale-while-revalidate — instant/offline from cache,
 *    silently refreshed in the background when a same-named model is swapped.
 *  - models/manifest.json: network-first so new models are discovered.
 * Bump VERSION when the shell contract changes; old dreamfall-* caches are
 * deleted on activate. Updates do NOT auto-activate mid-game: main.tsx shows
 * an "update ready" prompt and posts SKIP_WAITING on the player's tap. */
'use strict';

var VERSION = 'dreamfall-v10';
var SHELL = VERSION + '-shell';
var RUNTIME = VERSION + '-runtime';
var MODELS = VERSION + '-models';
var CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/brand/logo-transparent.png',
  '/brand/splash-poster.jpg',
  '/music/menu-theme.mp3',
  '/music/gameplay.mp3',
  '/music/br-1.mp3',
  '/music/br-2.mp3',
  '/music/br-3.mp3',
  '/voice/queen/intro.mp3',
  '/voice/queen/heads.mp3',
  '/voice/queen/round2.mp3',
  '/voice/queen/round3.mp3',
  '/voice/queen/stagger.mp3',
  '/voice/queen/defeat.mp3',
  '/voice/queen/taunt-1.mp3',
  '/voice/queen/taunt-2.mp3',
  '/voice/queen/taunt-3.mp3',
];

function addAll(cache, urls) {
  return Promise.all(urls.map(function (url) {
    return cache.add(url).catch(function () { /* best-effort precache */ });
  }));
}

/* Hashed bundle URLs are only known from the served index.html. */
function discoverShellAssets(cache) {
  return fetch('/index.html', { cache: 'no-cache' })
    .then(function (res) { return res.ok ? res.text() : ''; })
    .then(function (html) {
      var urls = [];
      var re = /(?:src|href)="(\/[^"]+)"/g;
      var m;
      while ((m = re.exec(html)) !== null) {
        if (m[1].indexOf('/assets/') === 0) urls.push(m[1]);
      }
      return addAll(cache, urls);
    })
    .catch(function () { /* shell CORE is already cached */ });
}

/* Walk models/manifest.json for every .glb url and precache them all. */
function precacheModels() {
  return fetch('/models/manifest.json', { cache: 'no-cache' })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (manifest) {
      if (!manifest) return undefined;
      // Entries carry both `path` ("operators/ego.glb", source-relative)
      // and `url` ("models/operators/ego.glb", served). Prefer served urls;
      // fall back to prefixing paths if a future manifest drops `url`.
      var served = {}, relative = {};
      (function walk(node) {
        if (!node || typeof node !== 'object') return;
        Object.keys(node).forEach(function (key) {
          var value = node[key];
          if (typeof value === 'string' && /\.glb$/i.test(value)) {
            var clean = value.replace(/^\.?\//, '');
            if (clean.indexOf('models/') === 0) served['/' + clean] = true;
            else relative['/models/' + clean] = true;
          } else {
            walk(value);
          }
        });
      })(manifest);
      var urls = Object.keys(served).length ? served : relative;
      return caches.open(MODELS).then(function (cache) {
        return addAll(cache, Object.keys(urls));
      });
    })
    .catch(function () { /* models still cache at runtime via SWR below */ });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL)
      .then(function (cache) {
        return addAll(cache, CORE).then(function () {
          return discoverShellAssets(cache);
        });
      })
      .then(precacheModels)
  );
});

self.addEventListener('activate', function (event) {
  var keep = [SHELL, RUNTIME, MODELS];
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          return key.indexOf('dreamfall-') === 0 && keep.indexOf(key) === -1
            ? caches.delete(key)
            : undefined;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function put(cacheName, request, response) {
  if (response && response.ok) {
    var copy = response.clone();
    caches.open(cacheName).then(function (cache) { cache.put(request, copy); });
  }
  return response;
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // multiplayer/API untouched
  if (request.headers.has('range')) return; // never cache partial responses

  // Page loads: fresh deploy when online, cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(function (res) { return put(SHELL, '/index.html', res); })
        .catch(function () {
          return caches.match('/index.html').then(function (cached) {
            return cached || caches.match('/');
          });
        })
    );
    return;
  }

  // Model manifest: discover new/changed models promptly.
  if (url.pathname === '/models/manifest.json') {
    event.respondWith(
      fetch(request)
        .then(function (res) { return put(MODELS, request, res); })
        .catch(function () { return caches.match(request); })
    );
    return;
  }

  // GLBs: serve from cache instantly (offline play), refresh behind it.
  if (/^\/models\/.*\.glb$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(MODELS).then(function (cache) {
        return cache.match(request).then(function (cached) {
          var network = fetch(request)
            .then(function (res) { return put(MODELS, request, res); })
            .catch(function () { return cached; });
          return cached || network;
        });
      })
    );
    return;
  }

  // Hashed bundles + icons/screenshots: cache-first.
  if (url.pathname.indexOf('/assets/') === 0 ||
      url.pathname.indexOf('/icons/') === 0 ||
      url.pathname.indexOf('/screenshots/') === 0 ||
      url.pathname.indexOf('/brand/') === 0 ||
      url.pathname.indexOf('/music/') === 0 ||
      url.pathname.indexOf('/voice/') === 0) {
    event.respondWith(
      caches.match(request).then(function (cached) {
        return cached || fetch(request).then(function (res) {
          return put(RUNTIME, request, res);
        });
      })
    );
    return;
  }

  // Everything else same-origin: network-first with cache fallback.
  event.respondWith(
    fetch(request)
      .then(function (res) { return put(RUNTIME, request, res); })
      .catch(function () { return caches.match(request); })
  );
});
