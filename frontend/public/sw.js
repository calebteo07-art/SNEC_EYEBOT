const CACHE = 'eyeq-v4'; // a new name purges the old cache on activate
const SHELL = ['/'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Skip non-GET and cross-origin requests
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Network-first for API calls (so real data takes priority when online)
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.match(e.request).then((c) => c ?? new Response('{"error":"offline"}', {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }))
      )
    );
    return;
  }

  // Network-first for page navigations — otherwise deploys stay invisible
  // until the second visit. Each route's HTML is cached under its own URL
  // (Next renders per-route documents, unlike the single SPA shell).
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(e.request).then((c) => c ?? caches.match('/'))
        )
    );
    return;
  }

  // Next's own page data belongs to one build and one place in the app: never from a cache.
  if (e.request.headers.get('RSC') || url.searchParams.has('_rsc')) return;

  // Cache-first for everything else (hashed /_next/static chunks, anatomy
  // images, generated media, icons). A video asks for part of a file (206), which a
  // cache cannot hold.
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const network = fetch(e.request).then((res) => {
        if (res.status === 200) {
          // Cloned before the page can read it: by the time the cache has opened, it may have.
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      });
      return cached ?? network;
    })
  );
});

// Rewards that could not be sent wait in the IDB queue, each with a one-time id and the student who
// earned it (src/lib/rewards.ts). The server refuses one that belongs to somebody else and pays a
// repeat nothing, so sending too often is safe and guessing who is signed in is not needed here.
const REWARD_KEPT_MS = 24 * 60 * 60 * 1000;

self.addEventListener("sync", (e) => {
  // Rejecting is how the browser learns to try again later.
  if (e.tag === "sync-gamification") e.waitUntil(sendWaitingRewards());
});

self.addEventListener("message", (e) => {
  if (e.data === "send-waiting-rewards") e.waitUntil(sendWaitingRewards().catch(() => {}));
});

const answered = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function sendWaitingRewards() {
  const opening = indexedDB.open("eyebot", 1);
  opening.onupgradeneeded = () => {
    const d = opening.result;
    if (!d.objectStoreNames.contains("qcache")) d.createObjectStore("qcache");
    if (!d.objectStoreNames.contains("syncQueue")) d.createObjectStore("syncQueue", { autoIncrement: true });
  };
  const db = await answered(opening);
  try {
    const queue = (mode) => db.transaction("syncQueue", mode).objectStore("syncQueue");
    const store = queue("readonly");
    const [keys, items] = await Promise.all([answered(store.getAllKeys()), answered(store.getAll())]);
    for (let i = 0; i < keys.length; i++) {
      const { queued_at, ...reward } = items[i];
      let done = !reward.student_id || !(Date.now() - queued_at < REWARD_KEPT_MS);
      if (!done) {
        const res = await fetch("/api/gamification/sync", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reward),
        });
        // Paid, or never payable. Anything else (nobody or somebody else signed in, too many at
        // once, the server is down) says nothing about the reward, so it waits.
        done = res.ok || res.status === 400 || res.status === 422;
      }
      // By its own key: positions move as entries leave.
      if (done) await answered(queue("readwrite").delete(keys[i]));
    }
  } finally {
    db.close();
  }
}
