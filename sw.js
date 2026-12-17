// Laterano Study Portal - Root Service Worker (Scoped & Hardened)
const CACHE_NAME = 'hihi-portal-v3.5-neobrutalism';
const CACHE_PREFIX = 'hihi-portal-';
const STATIC_ASSETS = [
  './',
  './hihi-leaderboard.js',
  './hihi-monitor.js',
  './index.html',
  './hihi-phiquiz.css',
  './laterano-pwa.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './swarm-rebuild.js'
];

const SUB_APP_PATH_RE = /^\/(tuvung|chinhta|dich|dich-ios|note|bamhuyet|indo|rosa|rosa-audio|lich|nhachocbai|3000tv)(\/|$)/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        STATIC_ASSETS.map((asset) =>
          fetch(new Request(asset, { cache: 'no-cache' }))
            .then((res) => (res && res.ok ? cache.put(asset, res) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => (key.startsWith(CACHE_PREFIX) || key.startsWith('hihi-study-')) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.headers.has('range')) return;
  const url = new URL(event.request.url);

  // Không can thiệp vào đường dẫn của các ứng dụng con trên cùng domain
  if (url.origin === self.location.origin && SUB_APP_PATH_RE.test(url.pathname)) {
    return;
  }
  if (url.pathname.endsWith('.mp3') || url.pathname.endsWith('.m4a')) {
    return;
  }

  // 1. Static immutable fonts & icons: CacheFirst
  if (
    url.hostname.includes('fonts.') ||
    url.hostname.includes('cdnjs.') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.svg')
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }));
      })
    );
    return;
  }

  // 2. HTML, JS, CSS & JSON: Network-First với Cache fallback an toàn theo đúng scope trang chủ
  const networkReq = url.origin === self.location.origin
    ? new Request(event.request.url, { cache: 'no-cache' })
    : event.request;
  const isPortalHome = url.origin === self.location.origin && (url.pathname === '/' || url.pathname === '/index.html');

  event.respondWith(
    fetch(networkReq)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate' && isPortalHome) {
            return caches.match('./index.html').then((home) => home || new Response('', { status: 504, statusText: 'Offline' }));
          }
          return new Response('', { status: 504, statusText: 'Offline' });
        })
      )
  );
});
