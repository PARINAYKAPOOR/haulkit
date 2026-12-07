// Haulkit service worker: caches the app shell so the camera screen opens with no signal.
// Uploads made offline are queued in IndexedDB by the page and sent when back online.
const CACHE = "haulkit-shell-v1";
const SHELL = ["/app", "/app/documents", "/manifest.webmanifest", "/icon.svg", "/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // never cache API or uploads
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return r; }).catch(() => caches.match(req).then((r) => r || caches.match("/app"))));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || SHELL.includes(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return r; })));
  }
});

// Push notifications (renewal reminders) — wired once VAPID keys are set up.
self.addEventListener("push", (e) => {
  const data = e.data ? e.data.json() : { title: "Haulkit", body: "You have a reminder" };
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: "/icon-192.png", data: data.url }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data || "/app"));
});
