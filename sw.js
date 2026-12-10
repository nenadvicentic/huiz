/* Huiz service worker: the app works offline after the first visit.
   Pages, script and word list: network first (so a new push shows up at once), cache when offline or slow.
   Fonts and icons: cache first. */
const CACHE = 'huiz-v1';
const SHELL = [
  './', 'index.html', 'app.js', 'nastavci.html', 'manifest.webmanifest', 'words.json',
  'fonts/bitter-latin-wght-normal.woff2', 'fonts/bitter-latin-ext-wght-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()));
});

function fromNetwork(request, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(request, { cache: 'no-cache' }).then(res => {
      clearTimeout(timer);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(request, copy));
      }
      resolve(res);
    }, err => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (/\/(fonts|icons)\//.test(url.pathname)) {
    event.respondWith(caches.match(req).then(hit => hit || fromNetwork(req, 15000)));
    return;
  }
  event.respondWith(
    fromNetwork(req, 4000).catch(() =>
      caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
