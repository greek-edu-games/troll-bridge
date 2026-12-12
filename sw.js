/* Service worker: πλήρως offline παιχνίδι (όλα τα assets, και οι φωνές, είναι τοπικά).
   Ανέβασε το CACHE version σε κάθε deploy με αλλαγές. */
const CACHE = 'troll-bridge-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './audio/bite.mp3',
  './audio/defeat.mp3',
  './audio/intro.mp3',
  './audio/long1.mp3',
  './audio/retry.mp3',
  './audio/sfx-chomp.mp3',
  './audio/sfx-goat.mp3',
  './audio/sfx-plank.mp3',
  './audio/sfx-splash.mp3',
  './audio/sfx-trot.mp3',
  './audio/short1.mp3',
  './audio/short2.mp3',
  './audio/stars3.mp3',
  './audio/taunt.mp3',
  './audio/win1.mp3',
  './audio/win2.mp3',
  './audio/win3.mp3'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Το Safari ζητά Range για ήχο: σερβίρουμε 206 από την cache.
async function rangeResponse(req, res) {
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  const size = buf.byteLength;
  let start = m && m[1] ? parseInt(m[1], 10) : 0;
  let end = m && m[2] ? parseInt(m[2], 10) : size - 1;
  if (end >= size) end = size - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1)
    }
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  if (req.headers.has('range')) {
    e.respondWith(
      caches.match(req.url).then(hit => hit ? rangeResponse(req, hit) : fetch(req))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }))
  );
});
