// GexVex service worker.
// Keeps the app shell (page, manifest, icons) available so the app installs
// and opens even on a flaky connection. Live data is never cached: requests to
// other origins (the GitHub Gist API, the live server) go straight to the network.
// Bump CACHE_VERSION whenever you want installed phones to drop old files.
const CACHE_VERSION = "gexvex-v461";
// v7.14 no black screen: the network answer is used only if ALL of it arrives within WHOLE_MS. Before, a page whose first
// bytes came in time could then crawl in for ten seconds on a weak signal (the 1.2 MB page after a new version), with a
// black screen all that time. Now the phone's copy opens instead, and the new one is saved for the next open (and the
// NEW VERSION bar offers it at once). With no copy on the phone, the network answer streams in as before.
const WHOLE_MS = 1000;
// v7.14: once one answer came from the phone's copy because the network was too slow, the next 30 s of the app's own files
// (the TERMINAL's page and scripts, the day list) open from the copy at once too, instead of each waiting WHOLE_MS in turn.
// They are still fetched behind and saved for the next open.
let slowUntil = 0;
// v7.09: the chart library and the font live on the app's own site (they used to come from cdn.jsdelivr.net and
// fonts.googleapis.com, where a stalled connection left the page or the TERMINAL blank until a refresh). Their names
// don't change, so the phone's copy answers at once; a release (new CACHE_VERSION) fetches them again.
const IMMUT_RE = /\/(lib\/[^/]+\.js|fonts\/[^/]+\.(?:css|woff2))$/;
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

// v7.23 iPad stuck on v6.92: up to v7.06 every version check (index.html?vc=..., every 10 min and each time the app came
// to the front) saved a whole 1.2 MB page in the phone's copy, and those copies were only cleared when a NEW service worker
// started. A device left open for days filled its storage with them, and then the new service worker couldn't save its
// files, so it never installed, the old one stayed in charge for good and kept serving the old app. Now the new one
// (1) throws those version-check copies away first, (2) if saving still fails, drops the old version's files and tries
// again, and (3) takes over even if it couldn't save anything (v7.26: keeping the old copy until it has its own).
const junk = (u) => /[?&](vc|r)=/.test(u);   // version-check and refresh-button copies: never needed again
async function install() {
  try {
    for (const k of await caches.keys()) {
      if (k === CACHE_VERSION || k === DATA_CACHE) continue;
      const c = await caches.open(k);
      for (const r of await c.keys()) if (junk(r.url)) await c.delete(r);
    }
  } catch (e) {}
  const save = () => caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL));
  try { await save(); return; } catch (e) { if (!(await full(e))) return; }
  // v7.26: only when storage is really full do the old version's files go early. A download that failed for any other
  // reason (a weak signal, the site mid-update) keeps them, so the app can still open from them (v7.23 dropped them
  // every time, and a tablet that couldn't fetch the page was left with nothing: "can't reach this page").
  try {
    for (const k of await caches.keys()) if (k !== CACHE_VERSION && k !== DATA_CACHE) await caches.delete(k);
    await save();
  } catch (e) {}
}
async function full(e) {
  if (e && e.name === "QuotaExceededError") return true;
  try { const q = await navigator.storage.estimate(); return q.quota > 0 && q.usage > 0.9 * q.quota; } catch (x) { return false; }
}
// v7.26: the old version's files are dropped only once this version has its own copy of the page. Until then the app opens
// from the old copy when the site can't be reached; tidy() drops it as soon as a new page has been saved.
const PAGES = [new URL("./index.html", self.location.href).href, new URL("./", self.location.href).href];
async function tidy() {
  try {
    const mine = await caches.open(CACHE_VERSION);
    if (!(await mine.match(PAGES[0])) && !(await mine.match(PAGES[1]))) return;
    for (const k of await caches.keys()) if (k !== CACHE_VERSION && k !== DATA_CACHE) await caches.delete(k);
  } catch (e) {}
}
self.addEventListener("install", (event) => {
  event.waitUntil(install().then(() => self.skipWaiting(), () => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(tidy().then(() => self.clients.claim()));
});

// Network first, cache as fallback: you always get the newest index.html when
// online, and the last good copy when offline.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // v7.07 speed: the app's version check (index.html?vc=...) goes straight to the network: the page reads only the top of
  // the answer and stops, and a copy of every check no longer piles up in the cache (one whole page each time).
  if (url.searchParams.has("vc")) return;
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
  if (IMMUT_RE.test(url.pathname)) {
    event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)); }
      return res;
    })));
    return;
  }
  const fresh = /\/(orbs|studio|scan)\/[^/]+\.(js|css)$/.test(url.pathname);
  const net = req.mode === "navigate"
    ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then((r) => (r.redirected ? fetch(req) : r))
    : fresh ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(req);
  const copyOf = () => caches.match(req, { ignoreSearch: true }).then(
    (hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined)
  );
  // v7.23: a page is saved under its plain address, so refresh-button (?r=) and notification (?tab=) opens replace the one
  // copy instead of each adding another whole page to the phone's storage
  const key = req.mode === "navigate" ? url.origin + url.pathname : req;
  const main = net
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(key, copy))
          .then(() => (req.mode === "navigate" ? tidy() : undefined)).catch(() => {});
      }
      return res;
    })
    .catch(() => copyOf().then((hit) => hit || Response.error()));
  // v7.07 speed: on a weak signal (connected, but answers crawl) the page and the TERMINAL's scripts don't wait long for the
  // network: the phone's copy opens instead, and the network answer still lands in the cache for next time (and the NEW
  // VERSION bar still offers an update). On a normal connection nothing changes: the network answers first.
  // v7.09: the same for every other file of the site (the TERMINAL's day list, icons), which used to wait with no limit.
  // v7.14: the limit is WHOLE_MS for the whole answer (it was 4 s for its first bytes).
  event.waitUntil(main.then(() => {}, () => {}));
  event.respondWith(new Promise((resolve) => {
    let done = false;
    const answer = (r) => { if (!done && r) { done = true; resolve(r); } };
    // v7.14: wait for the whole answer (read from a copy, so the original can still stream if the phone has no copy)
    if (Date.now() < slowUntil) copyOf().then(answer, () => {});
    const t = setTimeout(() => copyOf().then((hit) => {
      if (!hit) return main.then(answer);
      if (!done) slowUntil = Date.now() + 30000;
      answer(hit);
    }, () => main.then(answer)), WHOLE_MS);
    main.then((r) => (r.ok ? r.clone().arrayBuffer().then((b) => {
      const h = new Headers(r.headers); h.delete("content-length"); h.delete("content-encoding");
      return new Response(b, { status: r.status, statusText: r.statusText, headers: h });
    }) : r)).catch(() => main).then((r) => { clearTimeout(t); answer(r); });
  }));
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
