// Lets HowLocal open without a connection once it's on the home screen.
// It always asks the network first, so updates show up right away. The saved copy is used only
// when the network fails. Listing files are saved as they are viewed.
const CACHE = "howlocal-v10";

const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "css/feed.css",
  "css/meetups.css",
  "css/pages.css",
  "privacy.html",
  "rules.html",
  "terms.html",
  "write.html",
  "js/app.js",
  "js/config.js",
  "js/categories.js",
  "js/deck.js",
  "js/draw.js",
  "js/find.js",
  "js/geo.js",
  "js/install.js",
  "js/maps.js",
  "js/moments.js",
  "js/people.js",
  "js/pictures.js",
  "js/places.js",
  "js/profiles.js",
  "js/scene.js",
  "js/store.js",
  "js/storefront.js",
  "js/street.js",
  "js/tags.js",
  "js/town.js",
  "js/ui.js",
  "js/community/cloud.js",
  "js/community/desk.js",
  "js/community/errors.js",
  "js/community/faces.js",
  "js/community/feed.js",
  "js/community/index.js",
  "js/community/join.js",
  "js/community/me.js",
  "js/community/one.js",
  "js/community/open.js",
  "js/community/parts.js",
  "js/community/person.js",
  "js/community/photos.js",
  "js/community/plan.js",
  "js/community/review.js",
  "js/community/tab.js",
  "js/community/video.js",
  "js/community/when.js",
  "js/community/words.js",
  "js/community/write.js",
  "data/places/index.json",
  "data/names/index.json",
  "data/highlights.json",
  "data/profiles.json",
  "assets/favicon.png",
  "assets/icon-192.png",
  "assets/apple-touch-icon.png",
  "assets/brand/howlocal-icon.png",
  "assets/brand/howlocal-icon-132.png",
  "assets/town-day.svg",
  "assets/town-night.svg",
  "assets/fonts/lilita-one-latin-400-normal.woff2",
  "assets/fonts/poppins-latin-500-normal.woff2",
  "assets/fonts/poppins-latin-600-normal.woff2",
  "assets/fonts/poppins-latin-800-normal.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const now = await caches.open(CACHE);
      for (const name of await caches.keys()) {
        if (name === CACHE || !name.startsWith("howlocal-")) continue;
        // The listings somebody has looked at come along: without them there are no spots offline after an update.
        const old = await caches.open(name);
        for (const request of await old.keys()) {
          if (/\/data\/(places|names)\/\d/.test(request.url) && !(await now.match(request))) await now.put(request, await old.match(request));
        }
        await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  // The app itself answers at two addresses, "./" and "index.html". The other pages are saved under their own.
  const page = request.mode === "navigate" && /(\/|\/index\.html)$/.test(new URL(request.url).pathname);
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(page ? "index.html" : request, copy));
        }
        return response;
      })
      .catch(async () => {
        const saved = await caches.match(page ? "index.html" : request, { ignoreSearch: request.mode === "navigate" });
        return saved || Response.error();
      }),
  );
});
