// GexVex service worker.
// Keeps the app shell (page, manifest, icons) available so the app installs
// and opens even on a flaky connection. Live data is never cached: requests to
// other origins (the GitHub Gist API, Google Fonts) go straight to the network.
// Bump CACHE_VERSION whenever you want installed phones to drop old files.
const CACHE_VERSION = "gexvex-v350";
// v6.06: the bundled history (Studio 5-min bars, PHOENIX stored days) goes in its own cache that a release doesn't clear.
// It opens from the phone's copy at once and is re-checked in the background, so a changed file shows on the next open.
const DATA_CACHE = "gexvex-data-v1";
const DATA_RE = /\/(studio\/(?:bars|maps)\/[^/]+\.json|orbs\/data\/[^/]+\/[^/]+\.json)$/;   // v6.07: + studio/maps (2024-26 map pack)
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION && k !== DATA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, cache as fallback: you always get the newest index.html when
// online, and the last good copy when offline.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (DATA_RE.test(url.pathname)) {   // v6.06: stored history, phone's copy first, refreshed behind
    const box = caches.open(DATA_CACHE);
    const net = box.then((cache) => fetch(req.url, { cache: "no-cache", credentials: "same-origin" })
      .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }));
    event.waitUntil(net.then(() => {}, () => {}));
    event.respondWith(box.then((cache) => cache.match(req, { ignoreSearch: true })).then((hit) => hit || net));
    return;
  }

  // v5.34: opening the app asks the site whether the page changed (cache "no-cache"), so the browser's own
  // 10-minute copy can't keep an old version on screen. A redirected answer can't serve a page, so then ask plainly.
  // v5.48: the PHOENIX and ALERT STUDIO frames' own scripts and styles re-check too, so an update can't leave
  // a new page running an old chart script for the browser's 10 minutes.
  const fresh = /\/(orbs|studio|scan|requiem)\/[^/]+\.(js|css)$/.test(url.pathname) || /\/requiem\/[^/]+\.json$/.test(url.pathname);
  const net = req.mode === "navigate"
    ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then((r) => (r.redirected ? fetch(req) : r))
    : fresh ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(req);
  event.respondWith(
    net
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(
          (hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined)
        ).then((hit) => hit || Response.error())
      )
  );
});

// Phone notifications (v3.95): our server sends {title, body, tag, tab, cat}; tapping opens the app on that tab.
// End-of-day rule (v4.42): 0DTE alerts are erased after the close. The bot sends {clear: ["zero"]} at 4:15 ET;
// as a backup, any later push (or opening the app) also closes 0DTE alerts left from an earlier session.
const EOD_CATS = ["zero"], EOD_HM = "16:15";
const etParts = (ms) => {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).reduce((o, x) => (o[x.type] = x.value, o), {});
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
};
const stale = (n, now) => {  // an alert from before the last end-of-day cutoff
  const a = etParts(n.timestamp || 0), b = etParts(now);
  return a.day < b.day || (b.hm >= EOD_HM && a.hm < EOD_HM);
};
async function clearCats(cats, all) {
  const now = Date.now(), ns = await self.registration.getNotifications();
  for (const n of ns) if (cats.includes((n.data || {}).cat) && (all || stale(n, now))) n.close();
}
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil((async () => {
    if (Array.isArray(d.clear)) {
      await clearCats(d.clear, true);
      // the phone must show something for each push: a quiet note, unless other alerts are still showing
      if ((await self.registration.getNotifications()).length) return;
      return self.registration.showNotification(d.title || "Alerts cleared", { body: d.body || "", tag: d.tag || "clear",
        silent: true, icon: "./icons/icon-192.png", data: { tab: d.tab || "0dte" } });
    }
    await clearCats(EOD_CATS, false);
    return self.registration.showNotification(d.title || "GEX/VEX", {
      body: d.body || "", tag: d.tag || undefined, renotify: !!d.tag, icon: "./icons/icon-192.png",
      timestamp: d.ts ? d.ts * 1000 : Date.now(), data: { tab: d.tab || "0dte", cat: d.cat || "" },
    });
  })());
});
self.addEventListener("message", (event) => {
  if (event.data && event.data.gexvexEod) event.waitUntil(clearCats(EOD_CATS, false));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tab = (event.notification.data && event.notification.data.tab) || "0dte";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ gexvexTab: tab }); return c.focus(); }
    return self.clients.openWindow("./?tab=" + encodeURIComponent(tab));
  }));
});
