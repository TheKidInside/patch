const CACHE = 'habits-v25';
const ASSETS = ['./index.html', './manifest.json', './icon.svg', './thirteen.js', './thirteen-core.js', './help.js', './sync-merge.js', './thirteen.css', './check.js', './check-core.js', './check.css', './week.js', './week-core.js'];

// From other addresses: without them the page does not start offline. A failure here never blocks the update.
const OUTSIDE = [
  'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js', 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js', 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/Sortable.min.js',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' }))).then(() => Promise.allSettled(OUTSIDE.map(a => c.add(a)))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  // Never touch the Firebase Auth handler — the redirect sign-in flow navigates
  // through /__/auth/*, and serving a cached page there kills the round trip.
  if (new URL(e.request.url).pathname.startsWith('/__/')) return;

  const code = /\.(js|css)$/.test(new URL(e.request.url).pathname) && new URL(e.request.url).origin === location.origin;
  if (e.request.destination === 'document' || code) {
    // Network-first for HTML and our own code, so the page and its scripts never drift apart
    e.respondWith(
      (code ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request))
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || (code ? Response.error() : caches.match('./index.html'))))
    );
  } else {
    // Cache-first for other assets
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request))
    );
  }
});
