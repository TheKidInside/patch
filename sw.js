// BUILD is made from the files in ASSETS: `node tests/stamp.mjs` before each release, or tests/assets.test.mjs fails.
// The app opens from this copy without asking the network, so a release with an old BUILD would never reach anyone.
const BUILD = 'ce670e5379';
const CACHE = 'habits-v28-' + BUILD;
const ASSETS = ['./index.html', './manifest.json', './icon.svg', './thirteen.js', './thirteen-core.js', './help.js', './sync-merge.js', './thirteen.css', './check.js', './check-core.js', './check.css', './week.js', './week-core.js',
  './ui.js', './speech.js', './store.js', './cards.js', './journal-core.js', './journal.js', './crests.js', './tags.js', './row-core.js', './row.js', './weekpage.js', './dates.js', './life.js', './life-core.js', './space.css', './row.css', './life.css'];
// The painted crests: wanted offline too, but a slow line never holds back the update for a picture.
const PICTURES = ['church', 'church-s', 'marriage', 'marriage-s', 'kids', 'kids-s', 'work', 'work-s', 'group', 'group-s', 'school', 'school-s', 'chores', 'chores-s',
  'drums', 'chess', 'apps', 'lifting', 'cards', 'games'].map(n => `./crests/${n}.webp`);
const FONTS = 'habits-fonts';     // kept between versions: a font file never changes under the same address

// From other addresses: without them the page does not start offline. A failure here never blocks the update.
const OUTSIDE = [
  'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js', 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js', 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/Sortable.min.js',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' }))).then(() => Promise.allSettled([...PICTURES, ...OUTSIDE].map(a => c.add(a)))))
  );
  // No skipWaiting: an open page keeps the copy it started with, so the page and its scripts never drift apart.
  // The new copy takes over when Patch is next started, or at once when the page asks (the Update button).
});
self.addEventListener('message', e => { if (e.data === 'use now') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  // Never touch the Firebase Auth handler — the redirect sign-in flow navigates
  // through /__/auth/*, and serving a cached page there kills the round trip.
  if (new URL(e.request.url).pathname.startsWith('/__/')) return;

  // Google Fonts: what was used once works offline. The list of fonts is asked for again in the background.
  const host = new URL(e.request.url).hostname;
  if (host === 'fonts.gstatic.com' || host === 'fonts.googleapis.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(e.request).then(hit => {
      const fresh = () => fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; });
      if (!hit) return fresh();
      if (host === 'fonts.googleapis.com') e.waitUntil(fresh().catch(() => {}));
      return hit;
    })));
    return;
  }

  const code = /\.(js|css)$/.test(new URL(e.request.url).pathname) && new URL(e.request.url).origin === location.origin;
  if (e.request.destination === 'document' || code) {
    // The page and its scripts, all from the one copy of this version. The network only for what is not in it.
    const own = new URL(e.request.url), home = own.origin === location.origin && /\/(index\.html)?$/.test(own.pathname);
    e.respondWith(
      caches.open(CACHE).then(c => c.match(home ? './index.html' : e.request, { ignoreSearch: true }).then(hit => hit ||
        (code ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request))
          .catch(() => (code ? Response.error() : c.match('./index.html')))))
    );
  } else {
    // Cache-first for other assets
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request))
    );
  }
});
