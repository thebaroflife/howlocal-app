// Phone-size browser run. Drives the real app in headless Chrome with a made-up neighborhood
// standing in for the listing files, checks the swipe rules end to end, and saves screenshots.
//   npm run test:ui            (hosted app, js modules)
//   npm run test:ui -- preview (single-file preview build with sample cards)
//   SITE_URL=https://example.github.io/howlocal-app/ npm run test:ui   (the live site, same fixture data)
// For a run against the real listings, see tests/real.smoke.mjs.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../scripts/serve.mjs";
import { destination, tileOf } from "../js/geo.js";
import { normalizeElement, dedupe, decodePlace } from "../js/places.js";
import { buildTiles } from "../scripts/tiles-lib.mjs";
import { seeded } from "./helpers.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const MODE = process.argv.includes("preview") ? "preview" : "live";
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const PORT = MODE === "preview" ? 8124 : 8123;
const SITE = MODE === "live" ? process.env.SITE_URL || "" : ""; // test the deployed site instead of local files
const LABEL = SITE ? "hosted" : MODE;
const shots = join(here, "screens");
mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `  (${detail})`}`);
}

/* ---- a made-up neighborhood around ZIP 90012, served in place of the real listing files ---- */

const TOWN_CENTER = { lat: 34.061, lon: -118.238 };
const KINDS = [
  { amenity: "restaurant", cuisine: "thai" },
  { amenity: "cafe", cuisine: "coffee_shop" },
  { amenity: "fast_food", cuisine: "tacos" },
  { shop: "books" },
  { amenity: "restaurant", cuisine: "pizza" },
  { shop: "clothes" },
  { shop: "bakery" },
  { amenity: "bar" },
  { shop: "florist" },
  { shop: "music" },
];
function buildTown() {
  const rng = seeded(5);
  const town = [];
  for (let i = 0; i < 70; i++) {
    const [lat, lon] = destination(TOWN_CENTER.lat, TOWN_CENTER.lon, rng() * 360, 0.05 + Math.sqrt(rng()) * 1.4);
    const tags = { name: `Fixture Spot ${String(i + 1).padStart(2, "0")}`, ...KINDS[i % KINDS.length] };
    if (i % 2 === 0) Object.assign(tags, { "addr:housenumber": String(100 + i), "addr:street": "Fixture St", "addr:city": "Los Angeles" });
    if (i % 3 === 0) tags.opening_hours = "Mo-Fr 11:00-21:00; Sa-Su 10:00-22:00";
    if (i % 4 === 0) tags.website = `https://fixture${i}.example`;
    if (i % 5 === 0) tags.outdoor_seating = "yes";
    town.push({ type: "node", id: 5000 + i, lat, lon, tags });
  }
  const [lat, lon] = destination(TOWN_CENTER.lat, TOWN_CENTER.lon, 45, 0.1);
  town.push({ type: "node", id: 9001, lat, lon, tags: { name: "Fixture Brand Coffee", amenity: "cafe", brand: "Fixture Brand" } });
  town.push({ type: "node", id: 9002, lat, lon, tags: { name: "Starbucks", amenity: "cafe" } });
  town.push({ type: "node", id: 9003, lat, lon, tags: { amenity: "cafe" } });
  town.push({ type: "node", id: 9004, lat, lon, tags: { name: "Fixture Lube", shop: "car_repair" } });
  town.push({ type: "node", id: 9005, lat, lon, tags: { name: "Fixture Twin Deli", shop: "deli" } });
  town.push({ type: "way", id: 9006, center: { lat: lat + 0.0001, lon }, tags: { name: "Fixture Twin Deli", shop: "deli", "addr:street": "Twin Ave" } });
  town.push({ type: "node", id: 9007, lat, lon, tags: { name: "A Very Long Fixture Name For A Family Restaurant And Bakery Café", amenity: "restaurant" } });
  // One spot a long way off, for the end of a list: "The next one is 12 mi away."
  const [farLat, farLon] = destination(TOWN_CENTER.lat, TOWN_CENTER.lon, 45, 12);
  town.push({ type: "node", id: 9008, lat: farLat, lon: farLon, tags: { name: "Fixture Far Spot", amenity: "cafe" } });
  return town;
}
// Run the town through the same steps as the real data build: the app's rules, then tiles.
const listing = buildTiles(dedupe(buildTown().map(normalizeElement).filter(Boolean)), {
  generated: "2026-01-01",
  region: "Fixture Town",
  source: "test fixture",
});
const tiles = { calls: 0, mode: "ok" };
function answer(req, which, row, col) {
  tiles.calls += 1;
  if (tiles.mode === "down") return req.respond({ status: 500, contentType: "text/plain", body: "down" });
  const body = which === "index" ? listing.index : listing.files.get(`${row}/${col}`);
  if (!body) return req.respond({ status: 404, contentType: "text/plain", body: "no such tile" });
  return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

// Stand-in street view photos: every listed place gets one, served from a made-up address.
const street = { index: { v: 1, tile: listing.index.tile, tiles: [] }, files: new Map(), served: 0 };
for (const rows of listing.files.values()) {
  for (const p of rows.map(decodePlace)) {
    const key = tileOf(p.lat, p.lon, listing.index.tile).join("/");
    if (!street.files.has(key)) street.files.set(key, {});
    street.files.get(key)[p.id] = [`m${p.id}`, `https://street.example/${encodeURIComponent(p.id)}.svg`, "fixture_driver", "2025"];
  }
}
street.index.tiles = [...street.files.keys()];

// Stand-in profiles: every third made-up spot has hand-checked details, in three shapes
// (everything, a Known for line only, a photo only). The photo is a real one from the repo.
// A few more spots carry a profile written for an earlier business under the same map id: its
// name no longer matches the listing, so none of it may show.
const PROFILE_PHOTO = {
  src: "assets/places/apple-pan-storefront.jpg",
  credit: "Fixture Photographer",
  license: "CC BY 4.0",
  page: "https://commons.wikimedia.org/wiki/File:Fixture.jpg",
  changes: "resized",
};
const PROFILE_SOURCES = ["https://www.fixture-news.example/story", "https://fixture-guide.example/list"];
const profiles = { mode: "ok", served: 0, file: { v: 1, places: {} }, byName: new Map(), renamed: new Set() };
// What puts some of them on the lists above the deck, dated from today so the run never ages:
// two in the news, one whose news is too old by now, one new, one tucked away.
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dateText = (stamp) => {
  const [y, m, d] = stamp.split("-").map(Number);
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}, ${y}`;
};
const LISTED = {
  11: { news: { what: "Reopened", on: daysAgo(10), from: PROFILE_SOURCES[0] } },
  14: { news: { what: "Turned 20", on: daysAgo(40), from: PROFILE_SOURCES[0] } },
  20: { news: { what: "Reopened", on: daysAgo(200), from: PROFILE_SOURCES[0] } },
  23: { opened: daysAgo(30) },
  26: { hidden: "Behind the fixture shop" },
};
for (const rows of listing.files.values()) {
  for (const p of rows.map(decodePlace)) {
    if (p.name === "Fixture Far Spot") profiles.file.places[p.id] = { name: p.name, at: [p.lat, p.lon], hidden: "Up the fixture canyon", sources: PROFILE_SOURCES, checked: "2026-12-29" };
    const n = Number((/^Fixture Spot (\d+)$/.exec(p.name) || [])[1]);
    if (n && n % 3 === 0) {
      profiles.file.places[p.id] = {
        name: `Earlier Tenant ${n}`,
        title: `Earlier Tenant ${n} Checked`,
        at: [p.lat, p.lon],
        known: "Facts about a business that moved out",
        order: ["Something it no longer sells"],
        hours: "Mo-Su 07:00-15:00",
        hoursFrom: "fixture-news.example",
        addr: `${n} Gone St, Fixture Town`,
        photo: PROFILE_PHOTO,
        sources: PROFILE_SOURCES,
        checked: "2026-12-29",
      };
      profiles.renamed.add(p.name);
      continue;
    }
    if (!n || n % 3 !== 2) continue;
    const shape = ["full", "known", "photo"][((n - 2) / 3) % 3];
    const base = { name: p.name, at: [p.lat, p.lon], ...LISTED[n], sources: PROFILE_SOURCES, checked: "2026-12-29" };
    const profile =
      shape === "full"
        ? {
            ...base,
            title: `${p.name} Checked`,
            known: `Fixture noodles, bowl ${n}`,
            order: ["Fixture dish one", "Fixture dish two"],
            facts: ["Open since 1950", "Cash only"],
            since: 1950,
            hours: "Mo-Su 07:00-15:00",
            hoursFrom: "fixture-news.example",
            addr: `${n} Checked Ave, Fixture Town`,
            photo: { ...PROFILE_PHOTO, pos: "50% 30%" },
          }
        : shape === "known"
          ? { ...base, known: `Fixture pies, slice ${n}` }
          : { ...base, addr: `${n} Photo Ln, Fixture Town`, photo: PROFILE_PHOTO };
    profiles.file.places[p.id] = profile;
    profiles.byName.set(profile.title || p.name, { shape, kind: p.kind, ...profile });
  }
}
const STREET_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" fill="#8aa"/></svg>';

/* ---- page helpers ---- */

const CSP_FOR_PREVIEW =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'";

const server = SITE
  ? null
  : await startServer({
      port: PORT,
      dir: MODE === "preview" ? join(root, "dist") : root,
      headers: MODE === "preview" ? { "Content-Security-Policy": CSP_FOR_PREVIEW } : {},
    });
const URL_BASE = SITE || `http://127.0.0.1:${PORT}/${MODE === "preview" ? "preview.html" : ""}`;
const ORIGIN = `${new URL(URL_BASE).origin}/`;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    ...(SITE && process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : []),
  ],
});
const page = await browser.newPage();
await page.emulate({
  viewport: { width: 390, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
});

const problems = [];
page.on("pageerror", (err) => problems.push(`page error: ${err.message}`));
page.on("console", (msg) => {
  // The loading-problem step answers 500 on purpose; the browser logs each of those as an error.
  // 500s come from the loading-problem step; ERR_FAILED from the blocked map service.
  if (msg.type() === "error" && !/status of 500|net::ERR_FAILED/.test(msg.text())) problems.push(`console error: ${msg.text()}`);
});
const outside = [];
// Requests go straight to the network (or the stand-ins below), not through the offline helper.
await page.setBypassServiceWorker(true);
await page.setRequestInterception(true);
page.on("request", (req) => {
  const url = req.url();
  const tile = MODE === "live" && url.startsWith(ORIGIN) ? /\/data\/places\/(?:(index)|(-?\d+)\/(-?\d+))\.json$/.exec(url) : null;
  if (tile) return answer(req, tile[1], tile[2], tile[3]);
  const st = MODE === "live" && url.startsWith(ORIGIN) ? /\/data\/street\/(?:(index)|(-?\d+\/-?\d+))\.json$/.exec(url) : null;
  if (st) {
    const body = st[1] ? street.index : street.files.get(st[2]);
    return req.respond(body ? { status: 200, contentType: "application/json", body: JSON.stringify(body) } : { status: 404, contentType: "text/plain", body: "none" });
  }
  if (url.startsWith("https://street.example/")) {
    street.served += 1;
    return req.respond({ status: 200, contentType: "image/svg+xml", body: STREET_SVG });
  }
  if (MODE === "live" && url.startsWith(ORIGIN) && /\/data\/profiles\.json$/.test(url)) {
    profiles.served += 1;
    if (profiles.mode === "down") return req.respond({ status: 500, contentType: "text/plain", body: "down" });
    const send = () => req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(profiles.file) });
    return profiles.delay ? setTimeout(send, profiles.delay) : send();
  }
  if (url.startsWith(ORIGIN) || url.startsWith("data:") || url.startsWith("blob:")) return req.continue();
  // The street-map service is the one outside address the app may use. Blocked here, so this run
  // also checks that cards still work without maps.
  if (url.startsWith("https://tiles.openfreemap.org/")) return req.abort();
  outside.push(url);
  return req.abort();
});

const shot = (name) => page.screenshot({ path: join(shots, `${LABEL}-${name}.png`) });
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => null);
const visible = (sel) => page.$eval(sel, (el) => !el.hidden && el.getClientRects().length > 0).catch(() => false);
const topName = () => text('.card[data-pos="0"] .card__name');
const waitCard = () => page.waitForSelector('.card[data-pos="0"]', { timeout: 8000 });
const settle = () => sleep(520);

async function dragTop(dx, { hold = false } = {}) {
  const box = await (await page.$('.card[data-pos="0"]')).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.45;
  await page.touchscreen.touchStart(x, y);
  for (let i = 1; i <= 10; i++) {
    await page.touchscreen.touchMove(x + (dx * i) / 10, y + i);
    await sleep(18);
  }
  if (hold) return;
  await page.touchscreen.touchEnd();
}

async function submitArea(prefix, zip) {
  await page.$eval(`#${prefix}-zip`, (el) => {
    el.value = "";
  });
  await page.type(`#${prefix}-zip`, zip);
  await page.$eval(`#${prefix}-zip`, (el) => el.form.requestSubmit());
}

/* ---- the run ---- */

try {
  await page.goto(URL_BASE, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);

  // 1. First run: the start screen
  check("start screen shows on first run", await visible("#view-start"));
  check("no sideways scroll on start", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  check("brand fonts loaded", await page.evaluate(() => document.fonts.check('400 20px "Lilita One"') && document.fonts.check('600 16px "Poppins"')));
  if (MODE === "live") {
    check("start screen says what area is covered", /^Covers Fixture Town for now\./.test((await text("#start-credit")) || ""), await text("#start-credit"));
  }
  check("start screen credits the maker", /Built by OYO, on his own\./.test((await text(".start__foot")) || ""));
  check("start screen fits without scrolling", await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1));
  await shot("01-start");

  await submitArea("start", "123");
  check("short ZIP is rejected with a message", (await text("#start-zip-msg")) === "Enter a 5-digit ZIP code.");
  if (MODE === "live") {
    await submitArea("start", "00000");
    await sleep(300);
    check("unknown ZIP is rejected with a message", /isn't in our list/.test((await text("#start-zip-msg")) || ""));
  } else {
    await submitArea("start", "10001");
    await sleep(300);
    check("preview explains its ZIP limit", /preview only knows ZIP codes that start with 9/.test((await text("#start-zip-msg")) || ""));
  }

  // 2. Start swiping
  await submitArea("start", "90012");
  await waitCard();
  await settle();
  check("deck appears after entering a ZIP", await visible("#view-swipe"));
  check("area chip shows the ZIP and radius", (await text("#area-chip-zip")) === "90012" && (await text("#area-chip-radius")) === "5 mi");
  check("three cards are stacked", (await page.$$(".card")).length === 3);
  check("no sideways scroll on deck", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot("02-deck");

  // 3. Swipe right by touch = save
  const first = await topName();
  await dragTop(150, { hold: true });
  await shot("03-dragging-right");
  check("SAVE stamp shows while dragging right", await page.$eval('.card[data-pos="0"] .stamp--save', (el) => Number(getComputedStyle(el).opacity) > 0.9));
  await page.touchscreen.touchEnd();
  await settle();
  check("swipe right saves the place", (await text("#saved-count")) === "1");
  check("the next card comes up", (await topName()) !== first);

  // 4. A small drag springs back and saves nothing
  const second = await topName();
  await dragTop(40);
  await settle();
  check("a short drag springs back", (await topName()) === second && (await text("#saved-count")) === "1");

  // 5. Pass with the button, then undo, then pass again with the keyboard
  await page.click("#btn-pass");
  await settle();
  check("pass button removes the card", (await topName()) !== second);
  check("undo is offered after a swipe", await page.$eval("#btn-undo", (el) => !el.disabled));
  await page.click("#btn-undo");
  await settle();
  check("undo brings the card back", (await topName()) === second);
  check("undo works once", await page.$eval("#btn-undo", (el) => el.disabled));
  await page.keyboard.press("ArrowLeft");
  await settle();
  check("left arrow passes", (await topName()) !== second);

  // 6. Swipe left by touch = pass
  const third = await topName();
  await dragTop(-150, { hold: true });
  check("PASS stamp shows while dragging left", await page.$eval('.card[data-pos="0"] .stamp--pass', (el) => Number(getComputedStyle(el).opacity) > 0.9));
  await page.touchscreen.touchEnd();
  await settle();
  check("swipe left passes without saving", (await topName()) !== third && (await text("#saved-count")) === "1");

  // 7. The pictures: a tap on the right half brings the next one, on the left half the one before
  const fourth = await topName();
  const picNow = () =>
    page.evaluate(() => {
      const card = document.querySelector('.card[data-pos="0"]');
      const pic = card.querySelector(".pic");
      return { kind: pic.className.replace(/^pic pic--/, "").split(" ")[0], at: [...card.querySelectorAll(".ticks i")].findIndex((i) => i.classList.contains("is-on")), of: card.querySelectorAll(".ticks i").length, text: pic.textContent.trim(), art: !!pic.querySelector("svg.storefront, svg.moment") };
    });
  const tapPic = async (part) => {
    const m = await (await page.$('.card[data-pos="0"] .card__media')).boundingBox();
    await page.touchscreen.tap(m.x + m.width * part, m.y + m.height * 0.6);
    await sleep(380);
  };
  const pic0 = await picNow();
  await tapPic(0.8);
  const pic1 = await picNow();
  await shot("03b-moment");
  await tapPic(0.2);
  const pic2 = await picNow();
  // Some of the made-up spots have a photo; the rest start with their drawing.
  const hasPhoto = pic0.kind === "photo";
  check("a card starts with the real photo, or else the drawn storefront, marked as a drawing", pic0.at === 0 && pic0.of >= 2 && (hasPhoto ? pic0.text.startsWith("Photo: ") && !pic0.art : pic0.kind === "drawing" && pic0.art && pic0.text.endsWith("Drawing")), JSON.stringify(pic0));
  check("a tap on the picture shows what it is like there, marked as a drawing", pic1.kind === "moment" && pic1.art && pic1.text.endsWith("Drawing") && pic1.text.length > 10 && pic1.at === 1, JSON.stringify(pic1));
  check("a tap on the left half goes back a picture", pic2.kind === pic0.kind && pic2.at === 0, JSON.stringify(pic2));
  check("flipping pictures is not a swipe", (await topName()) === fourth && !(await visible("#sheet")));

  const streetBefore = street.served;
  // Tap the name for details, save from the sheet
  const box = await (await page.$('.card[data-pos="0"] .card__name')).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector(".sheet.is-open", { timeout: 3000 });
  await settle();
  check("tapping a card's name opens its details", (await text("#sheet-title")) === fourth);
  const drawnShots = await page.$$eval(".sheet.is-open .shot figcaption", (els) => els.map((el) => el.textContent.trim()));
  check("details show the same pictures, and say which are drawings", (hasPhoto ? drawnShots[0].startsWith("Photo: ") : drawnShots[0] === "A drawing, until there is a photo of this spot we may show.") && drawnShots[1].endsWith(" A drawing of the kind of place this is."), JSON.stringify(drawnShots));
  if (MODE === "live") {
    check("cards look up no street photos: those are in the details", streetBefore === 0, String(streetBefore));
    await page.waitForSelector(".details__street:not([hidden]) img", { timeout: 5000 }).catch(() => {});
    const cap = (await text(".details__street figcaption")) || "";
    const ownerHref = await page.$eval(".details__owner a", (a) => a.href).catch(() => "");
    const ownerUrl = ownerHref ? new URL(ownerHref) : null;
    check("details link to the owner form with the business filled in", !!ownerUrl && ownerUrl.hostname === "docs.google.com" && ownerUrl.searchParams.get("entry.2013697468") === fourth, ownerHref.slice(0, 120));
    check("details show the street view, credited", /Street view from 2025\. Photo: fixture_driver on Mapillary, CC BY-SA 4\.0/.test(cap) && street.served > 0, cap);
  }
  await shot("04-details");
  await page.click(".details .choice__save");
  await settle();
  check("saving from details works", (await text("#saved-count")) === "2" && (await topName()) !== fourth);

  // 8. My town: a street of the saved spots, or a list
  await page.click("#tab-saved");
  await settle();
  const lots = await page.$$eval("#saved-list .lot:not(.lot--free)", (els) => els.map((el) => `${el.getAttribute("aria-label")}|${!!el.querySelector("svg.storefront")}`));
  check("My town is a street of the saved spots, newest first", lots.length === 2 && lots[0].startsWith(fourth) && lots[1].startsWith(first) && lots.every((l) => l.includes("still to try") && l.endsWith("|true")), lots.join(" / "));
  check("the score starts at the first level", ((await text("#town-score")) || "").includes("New in town"), await text("#town-score"));
  check("no sideways scroll in My town", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot("05-town");
  await page.click('#town-view [data-town="list"]');
  await settle();
  const savedNames = await page.$$eval(".saved-row__name", (els) => els.map((e) => e.textContent));
  check("saved list has both places, newest first", savedNames.length === 2 && savedNames[0] === fourth && savedNames[1] === first, savedNames.join(" | "));
  await shot("05-saved");
  await page.click(".saved-row");
  await page.waitForSelector(".sheet.is-open");
  await settle();
  if (MODE === "live") {
    const maps = await page.$$eval(".details__maps a", (els) => els.map((a) => [a.textContent.trim(), a.href]));
    check("directions open in Apple Maps first on an iPhone", maps[0] && maps[0][0] === "Apple Maps" && /maps\.apple\.com\/\?daddr=-?[\d.]+,-?[\d.]+/.test(maps[0][1]), JSON.stringify(maps[0]));
    check("Google Maps is offered too", maps[1] && maps[1][0] === "Google Maps" && /google\.com\/maps\/dir\/\?api=1&destination=-?[\d.]+,-?[\d.]+/.test(maps[1][1]), JSON.stringify(maps[1]));
    const osm = await page.$eval(".details__source a", (a) => a.href);
    check("listing source link is present", /^https:\/\/www\.openstreetmap\.org\/(node|way)\/\d+$/.test(osm), osm);
  } else {
    check("sample listings have no directions link", (await page.$(".details__maps")) === null);
    check("sample listings say they are samples", /made-up sample listing/.test((await text(".details__source")) || ""));
  }
  await page.click(".details .choice__remove");
  await settle();
  check("removing from saved works", (await page.$$(".saved-row")).length === 1 && (await text("#saved-count")) === "1");
  // Been there after all, and then: no, not yet.
  const markFirst = async () => {
    await page.click(".saved-row");
    await page.waitForSelector(".sheet.is-open .choice__been");
    await settle();
    await page.click(".details .choice__been");
    await settle();
  };
  await markFirst();
  check("a saved spot can be marked as visited", (await page.$$(".saved-row__been")).length === 1 && (await text("#saved-count")) === "1" && ((await text("#town-score")) || "").includes("Been to 1 spot"), await text("#town-score"));
  await markFirst();
  check("and taken back", (await page.$$(".saved-row__been")).length === 0 && (await text("#saved-count")) === "1");

  // 9. Search area sheet: narrow to 1 mile
  await page.click("#tab-discover");
  await settle();
  await page.click("#area-chip");
  await page.waitForSelector(".sheet.is-open");
  await settle();
  await shot("06-search-area");
  check("search sheet counts passed places", /passed on 3 places/.test((await text(".panel")) || ""), await text(".panel__section .panel__text"));
  await page.$eval("#area-radius", (el) => {
    el.value = "1";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  check("radius label follows the slider", (await text("#area-radius-out")) === "1 mile");
  await page.$eval("#area-zip", (el) => el.form.requestSubmit());
  await waitCard();
  await settle();
  check("area chip shows the new radius", (await text("#area-chip-radius")) === "1 mi");

  // 10. Reload: settings and lists persist, and nothing saved or passed ever returns
  const gone = [first, second, third, fourth];
  await page.reload({ waitUntil: "networkidle0" });
  await waitCard();
  await settle();
  check("after reload the app opens on the deck", (await visible("#view-swipe")) && !(await visible("#view-start")));
  check("after reload the saved count is kept", (await text("#saved-count")) === "1");
  const seen = [];
  for (let i = 0; i < 400; i++) {
    const name = await topName();
    if (!name) {
      await sleep(250);
      if (!(await topName()) && (await visible("#deck-state")) && !(await page.$(".deck-msg--busy"))) break;
      continue;
    }
    seen.push(name);
    await page.click("#btn-pass");
    await sleep(60);
  }
  await settle();
  check("swiped through a full radius", seen.length >= (MODE === "live" ? 10 : 5), `${seen.length} cards`);
  check("no card is ever shown twice", new Set(seen).size === seen.length);
  check("saved and passed places never come back", gone.every((n) => !seen.includes(n)), gone.filter((n) => seen.includes(n)).join(" | "));
  if (MODE === "live") {
    check("chains and non-spots are never shown", !seen.some((n) => /Brand Coffee|Starbucks|Lube/.test(n)));
    check("a business mapped twice shows once", seen.filter((n) => n === "Fixture Twin Deli").length <= 1);
  } else {
    check("every preview card is a labeled sample", seen.every((n) => /sample|demo|example|placeholder/i.test(n)));
  }
  check("an end-of-deck message appears", /That's everything within 1 mile/.test((await text(".deck-msg__title")) || ""), await text(".deck-msg__title"));
  check("swipe buttons are off when the deck is empty", await page.$eval("#btn-save", (el) => el.disabled));
  await shot("07-end-of-deck");

  // 11. Widen from the end-of-deck message
  await page.click(".deck-msg .btn--yellow");
  await waitCard();
  await settle();
  check("widening the search deals new cards", (await text("#area-chip-radius")) === "2 mi" && !!(await topName()));
  check("widened deck still hides everything already swiped", !gone.concat(seen).includes(await topName()));

  // 12. Bring back passed places
  await page.click("#area-chip");
  await page.waitForSelector(".sheet.is-open");
  await settle();
  await page.click(".panel__section .btn--ghost");
  await settle();
  await shot("08-confirm");
  await page.click(".panel .btn--yellow");
  await waitCard();
  await settle();
  const after = [];
  for (let i = 0; i < 12; i++) {
    after.push(await topName());
    await page.click("#btn-pass");
    await sleep(120);
  }
  check("passed places return only after asking for them", after.some((n) => seen.includes(n) || n === second || n === third));
  check("saved places stay out of the deck", !after.includes(first));

  // 13. Listing files that fail to load: a clear message, and trying again works.
  //     Then a ZIP outside the listed area is turned away with a reason.
  if (MODE === "live") {
    tiles.mode = "down";
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".deck-msg__note", { timeout: 8000 });
    await settle();
    check("a loading problem shows a clear message", (await text(".deck-msg__title")) === "Places didn't load", await text(".deck-msg__title"));
    check("the message says what failed", /listings index answered 500/.test((await text(".deck-msg__note")) || ""), await text(".deck-msg__note"));
    await shot("09-load-problem");
    tiles.mode = "ok";
    await page.click(".deck-msg .btn--yellow");
    await waitCard();
    check("try again recovers", !!(await topName()));

    await page.click("#area-chip");
    await page.waitForSelector(".sheet.is-open");
    await settle();
    await submitArea("area", "10001");
    await page.waitForFunction(() => /outside it/.test(document.querySelector("#area-zip-msg")?.textContent || ""), { timeout: 8000 });
    check("a ZIP outside the listed area is turned away with a reason", (await text("#area-zip-msg")) === "HowLocal covers Fixture Town for now, and that ZIP is outside it.", await text("#area-zip-msg"));
    await shot("09b-outside-area");
    await submitArea("area", "90019"); // six miles west: still the same region, but nothing within 2 miles
    await page.waitForFunction(() => /Nothing is listed/.test(document.querySelector("#area-zip-msg")?.textContent || ""), { timeout: 8000 });
    check("a ZIP with nothing in range says so", (await text("#area-zip-msg")) === "Nothing is listed within 2 miles of that ZIP yet. Try a wider distance.", await text("#area-zip-msg"));
    await page.keyboard.press("Escape");
    await settle();
    check("the listing files were actually read", tiles.calls > 3, `${tiles.calls} reads`);
  }

  // 14. Short screens (small phone with browser bars)
  await page.setViewport({ width: 360, height: 560, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.click("#area-chip");
  await page.waitForSelector(".sheet.is-open");
  await settle();
  await page.$eval("#area-radius", (el) => {
    el.value = "10"; // wide enough that unswiped places remain
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await submitArea("area", "90012");
  await waitCard();
  await settle();
  // The name, the Known for line (when there is one) and the distance sit one under the other, uncut.
  const fitsNow = () =>
    page.evaluate(() => {
      const card = document.querySelector('.card[data-pos="0"]');
      const rect = (sel) => (card.querySelector(sel) ? card.querySelector(sel).getBoundingClientRect() : null);
      const body = rect(".card__body");
      const rows = [rect(".card__name"), rect(".card__why"), rect(".card__known"), rect(".card__where")].filter((r) => r && r.height > 0);
      const stacked = rows.every((r, i) => i === 0 || rows[i - 1].bottom <= r.top + 1);
      return { ok: stacked && rows[rows.length - 1].bottom <= body.bottom + 1, known: !!rect(".card__known"), why: !!rect(".card__why"), card: card.getBoundingClientRect().height };
    });
  const fits = await fitsNow();
  check("card content fits on a short screen", fits.ok, `card ${Math.round(fits.card)}px`);
  await shot("10-short-screen");
  if (MODE === "live") {
    // Both kinds of card have to fit: with a Known for line and without one.
    const seenFit = { known: fits.known ? fits : null, plain: fits.known ? null : fits };
    for (let i = 0; i < 40 && !(seenFit.known && seenFit.plain); i++) {
      await page.click("#btn-pass");
      await sleep(140);
      if (!(await topName())) break;
      const f = await fitsNow();
      seenFit[f.known ? "known" : "plain"] ||= f;
    }
    check("a card with a Known for line fits on a short screen too", !!seenFit.known && seenFit.known.ok && !!seenFit.plain && seenFit.plain.ok, JSON.stringify(seenFit));
    await shot("10b-short-screen-known");
  }

  // 15. Hand-checked profiles: what a spot is known for, on its card and in its details
  if (MODE === "live") {
    await page.setViewport({ width: 390, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await settle();
    const cardNow = () =>
      page.evaluate(() => {
        const card = document.querySelector('.card[data-pos="0"]');
        const t = (sel) => (card.querySelector(sel) ? card.querySelector(sel).textContent.trim() : null);
        const img = card.querySelector(".card__photo");
        return {
          tag: t(".card__known .known__tag"),
          known: t(".card__known .known__text"),
          src: img ? img.getAttribute("src") : null,
          loaded: !!img && img.complete && img.naturalWidth > 0,
          pos: img ? img.style.objectPosition : "",
          credit: t(".card__credit--photo"),
          addr: t(".card__addr"),
          hours: t(".card__hours"),
          label: card.getAttribute("aria-label"),
        };
      });
    const detailsNow = () =>
      page.evaluate(() => {
        const root = document.querySelector(".sheet.is-open .details");
        const t = (sel) => (root.querySelector(sel) ? root.querySelector(sel).textContent.trim() : null);
        const list = (sel) => [...root.querySelectorAll(sel)].map((el) => el.textContent.trim());
        const before = (a, b) => !!root.querySelector(a) && !!root.querySelector(b) && !!(root.querySelector(a).compareDocumentPosition(root.querySelector(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
        const hero = root.querySelector(".details__photo--hero img");
        const facts = Object.fromEntries([...root.querySelectorAll(".fact")].map((el) => [el.querySelector("dt").textContent.trim(), el.querySelector("dd").textContent.trim()]));
        return {
          title: t("#sheet-title"),
          known: t(".details__known .known__text"),
          reasons: list(".reasons__row").map((line) => line.replace(/\s+/g, " ")),
          orderTitle: t(".order__title"),
          order: list(".order__list li"),
          good: list(".goodtoknow__list li"),
          hero: !!hero && hero.complete && hero.naturalWidth > 0,
          caption: t(".details__photo--hero figcaption"),
          captionLink: root.querySelector(".details__photo--hero figcaption a") ? root.querySelector(".details__photo--hero figcaption a").href : null,
          address: facts.Address || null,
          hoursNote: t(".fact__note"),
          checked: t(".details__checked"),
          sources: [...root.querySelectorAll(".details__checked a")].map((a) => a.href),
          knownFirst: before(".details__known", ".facts"),
          factsBeforeMap: !root.querySelector(".details__map") || before(".facts", ".details__map"),
        };
      });
    const openDetails = async () => {
      await page.click("#btn-info");
      await page.waitForSelector(".sheet.is-open .details", { timeout: 3000 });
      await page
        .waitForFunction(() => { const img = document.querySelector(".sheet.is-open .details__photo--hero img"); return !img || (img.complete && img.naturalWidth > 0); }, { timeout: 5000 })
        .catch(() => {});
      await settle();
      return detailsNow();
    };
    const closeDetails = async () => {
      await page.keyboard.press("Escape");
      await settle();
    };
    const CHECKED = "Checked by HowLocal on Dec 29, 2026. Sources: fixture-news.example, fixture-guide.example.";
    const want = new Set(["full", "known", "photo", "plain", "renamed"]);
    for (let i = 0; i < 70 && want.size; i++) {
      const name = await topName();
      if (!name) break;
      const exp = profiles.byName.get(name);
      const shape = exp ? exp.shape : profiles.renamed.has(name) ? "renamed" : "plain";
      if (want.has(shape)) {
        want.delete(shape);
        if (exp && exp.photo) {
          await page
            .waitForFunction(() => { const img = document.querySelector('.card[data-pos="0"] .card__photo'); return img && img.complete && img.naturalWidth > 0; }, { timeout: 5000 })
            .catch(() => {});
        }
        const card = await cardNow();
        if (shape === "full") {
          check("a profiled card says what the spot is known for", card.tag === "Known for" && card.known === exp.known && card.label.includes(`known for ${exp.known}`), JSON.stringify(card));
          check("a profiled card shows its checked photo, credited", card.loaded && card.src === PROFILE_PHOTO.src && card.pos === "50% 30%" && card.credit === "Photo: Fixture Photographer, CC BY 4.0", JSON.stringify(card));
          check("a profiled card shows the checked name, address and hours", /Checked$/.test(name) && card.addr === exp.addr && card.hours === "Mon–Sun 7am–3pm", JSON.stringify(card));
          await shot("11-profile-card");
          const d = await openDetails();
          check("profile details lead with the photo and what the spot is known for", d.title === name && d.hero && d.known === exp.known && d.knownFirst && d.factsBeforeMap, JSON.stringify(d));
          check(
            "profile details list what to order and what is good to know",
            d.orderTitle === (exp.kind === "shop" ? "What to look for" : "What to order") && d.order.join("|") === exp.order.join("|") && d.good.join("|") === "Cash only",
            JSON.stringify(d),
          );
          check(
            "profile details say which lists a spot is on and why, once",
            d.reasons.includes("HowLocal Are You?Since 1950") && d.reasons.length === 1 + (exp.news && exp.news.on >= daysAgo(90) ? 1 : 0) && !d.good.includes("Open since 1950"),
            JSON.stringify(d),
          );
          check("profile details credit the photo and link to where it came from", d.caption === "Photo: Fixture Photographer, CC BY 4.0 (resized)" && d.captionLink === PROFILE_PHOTO.page, `${d.caption} ${d.captionLink}`);
          check("checked address and hours are shown, and the hours say where they came from", d.address === exp.addr && d.hoursNote === "From fixture-news.example. Hours change, so call ahead.", JSON.stringify(d));
          check("profile details say when the facts were checked and link the sources", d.checked === CHECKED && d.sources.join("|") === PROFILE_SOURCES.join("|"), d.checked);
          await shot("12-profile-details");
          await page.$eval(".sheet.is-open", (el) => el.scrollTo(0, el.scrollHeight));
          await sleep(200);
          await shot("12b-profile-details-end");
          await closeDetails();
        } else if (shape === "known") {
          const d = await openDetails();
          check(
            "a profile with only a Known for line shows just that",
            card.known === exp.known && card.src === null && d.known === exp.known && d.orderTitle === null && d.good.length === 0 && d.caption === null && d.hoursNote === null && d.checked === CHECKED,
            JSON.stringify({ card, d }),
          );
          await closeDetails();
        } else if (shape === "photo") {
          const d = await openDetails();
          check(
            "a profile with only a photo shows it, with no Known for line",
            card.known === null && card.loaded && card.addr === exp.addr && d.known === null && d.hero && d.captionLink === PROFILE_PHOTO.page && d.address === exp.addr && d.checked === CHECKED,
            JSON.stringify({ card, d }),
          );
          await closeDetails();
        } else {
          const d = await openDetails();
          check(
            shape === "renamed" ? "a listing renamed since its profile was checked shows none of the old facts" : "a plain listing looks as it always did: no profile blocks",
            card.known === null && card.src === null && d.title === name && d.known === null && d.orderTitle === null && d.good.length === 0 && d.caption === null && d.checked === null,
            JSON.stringify({ card, d }),
          );
          await closeDetails();
        }
      }
      await page.click("#btn-pass");
      await sleep(140);
    }
    check("every kind of card was seen: full profile, Known for only, photo only, plain, renamed", want.size === 0, [...want].join(", "));

    // Hours that differ by day ("Mo-Fr 11:00-21:00; Sa-Su 10:00-22:00" on every third made-up spot):
    // the card has room for one line, and it is today's.
    let todayLine = null;
    for (let i = 0; i < 30 && todayLine === null; i++) {
      const name = await topName();
      if (!name) break;
      if (Number((/^Fixture Spot (\d+)$/.exec(name) || [])[1]) % 3 === 1) {
        todayLine = await page.$eval('.card[data-pos="0"] .card__hours', (el) => el.textContent.trim());
      } else {
        await page.click("#btn-pass");
        await sleep(140);
      }
    }
    const weekend = [0, 6].includes(new Date().getDay());
    check("a card shows today's hours when they differ by day", todayLine === (weekend ? "Today 10am–10pm" : "Today 11am–9pm"), String(todayLine));

    // The Saved list shows checked names too, even when it is on screen before the profiles arrive.
    let checkedName = "";
    for (let i = 0; i < 40 && !checkedName; i++) {
      const name = await topName();
      if (!name) break;
      if (/Checked$/.test(name)) {
        checkedName = name;
        await page.click("#btn-save");
      } else await page.click("#btn-pass");
      await sleep(140);
    }
    profiles.delay = 700;
    await page.evaluate(() => { location.hash = "#saved"; });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".saved-row__name", { timeout: 8000 });
    const savedEarly = await page.$$eval(".saved-row__name", (els) => els.map((e) => e.textContent));
    await sleep(1300);
    const savedLate = await page.$$eval(".saved-row__name", (els) => els.map((e) => e.textContent));
    check(
      "the Saved list switches to checked names once the profiles arrive",
      !!checkedName && !savedEarly.includes(checkedName) && savedLate.includes(checkedName),
      `${checkedName} | early: ${savedEarly.join(", ")} | late: ${savedLate.join(", ")}`,
    );
    profiles.delay = 0;
    await page.evaluate(() => { location.hash = "#discover"; });
    await settle();

    // Without the profiles file (offline before it was ever fetched) the deck still deals plain cards.
    profiles.mode = "down";
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitCard();
    await settle();
    check("cards still deal as plain listings when the profiles cannot be loaded", !!(await topName()) && (await page.$$(".card__known")).length === 0 && profiles.served >= 2, `${profiles.served} reads`);
    check("without the profiles there are no lists to pick from", !(await visible("#tags")));
    profiles.mode = "ok";
  } else {
    check("sample cards carry no profile blocks", (await page.$$(".card__known")).length === 0);
    check("the preview has no lists above the deck", !(await visible("#tags")));
  }

  // 16. The lists above the deck, on a phone that has swiped nothing yet
  if (MODE === "live") {
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle0" });
    await submitArea("start", "90012");
    await waitCard();
    await settle();
    const row = () => page.$$eval("#tags button", (els) => els.map((el) => `${el.textContent}${el.getAttribute("aria-pressed") === "true" ? "*" : ""}`).join(" | "));
    check("the row above the deck offers every list, with All open", (await row()) === "All* | Trending | New Spots | Hidden Gems | Known For | HowLocal Are You?", await row());
    check("no sideways scroll with the row of lists", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const listCard = () =>
      page.evaluate(() => {
        const card = document.querySelector('.card[data-pos="0"]');
        if (!card) return null;
        const t = (sel) => (card.querySelector(sel) ? card.querySelector(sel).textContent.trim() : null);
        return { name: t(".card__name"), why: t(".card__why .known__text"), whyTag: t(".card__why .known__tag"), marks: [...card.querySelectorAll(".tag-mark")].map((el) => el.textContent), label: card.getAttribute("aria-label") };
      });
    const open = async (id) => {
      await page.$eval(`#tags [data-tag="${id}"]`, (el) => el.click());
      await settle();
    };
    const drain = async (key = "#btn-pass") => {
      const cards = [];
      for (let i = 0; i < 40; i++) {
        const card = await listCard();
        if (!card) break;
        cards.push(card);
        await page.click(key);
        await sleep(160);
      }
      await settle();
      return cards;
    };
    const message = async () => ({ title: await text(".deck-msg__title"), text: await text(".deck-msg__text"), buttons: await page.$$eval(".deck-msg button", (els) => els.map((el) => el.textContent.trim())) });

    const mainBefore = await page.$$eval(".card .card__name", (els) => els.map((el) => el.textContent));
    await open("trending");
    check("opening a list marks it in the row", (await row()).includes("Trending*"), await row());
    await shot("13-list");
    const saveFirst = await listCard();
    await page.click("#btn-save");
    await settle();
    const trending = [saveFirst, ...(await drain())];
    const reasons = trending.map((c) => c && c.why).sort().join(" | ");
    check(
      "Trending deals only what was in the news lately, and each card says why",
      reasons === [`Reopened on ${dateText(daysAgo(10))}`, `Turned 20 on ${dateText(daysAgo(40))}`].sort().join(" | ") && trending.every((c) => c.whyTag === "Trending" && c.label.includes(`Trending: ${c.why}`)),
      JSON.stringify(trending),
    );
    const ended = await message();
    check("a list that has run out says so and leads back to every spot", ended.title === "That's all the Trending spots within 5 miles" && ended.buttons.join("|") === "Show all spots", JSON.stringify(ended));
    await page.click(".deck-msg .btn--yellow");
    await settle();
    const mainAfter = await page.$$eval(".card .card__name", (els) => els.map((el) => el.textContent));
    check("All brings the main deck back as it was", mainAfter[0] === mainBefore.filter((n) => !trending.some((c) => c.name === n))[0] && (await row()).startsWith("All*"), `${mainBefore.join(", ")} -> ${mainAfter.join(", ")}`);
    check("a spot saved on a list is saved", (await text("#saved-count")) === "1");

    await open("new");
    const fresh = await listCard();
    check("New Spots says when a spot opened", !!fresh && fresh.why === `Opened on ${dateText(daysAgo(30))}` && fresh.whyTag === "New Spot", JSON.stringify(fresh));
    await open("hidden");
    const gem = await listCard();
    check("Hidden Gems says how a spot is tucked away", !!gem && gem.why === "Behind the fixture shop" && gem.whyTag === "Hidden Gem", JSON.stringify(gem));
    const gemDetails = await (async () => {
      await page.click("#btn-info");
      await page.waitForSelector(".sheet.is-open .details", { timeout: 3000 });
      await settle();
      const rows = await page.$$eval(".sheet.is-open .reasons__row", (els) => els.map((el) => el.textContent));
      await page.keyboard.press("Escape");
      await settle();
      return rows;
    })();
    check("its details give the same reason", gemDetails.includes("Hidden GemBehind the fixture shop"), gemDetails.join(" | "));
    await drain();
    const more = await message();
    check("the end of a list says how far the next spot is", more.title === "That's all the Hidden Gems within 5 miles" && /^The next one is 12 mi away\.$/.test(more.text) && more.buttons.join("|") === "Widen to 12 miles|Show all spots", JSON.stringify(more));
    await shot("14-list-end");
    await page.click(".deck-msg .btn--yellow");
    await waitCard();
    await settle();
    const farther = await listCard();
    check("widening from a list keeps the list open and reaches that spot", farther.name === "Fixture Far Spot" && (await text("#area-chip-radius")) === "12 mi" && (await row()).includes("Hidden Gems*"), JSON.stringify(farther));

    await open("local");
    const classic = await listCard();
    check("HowLocal Are You? says since when", !!classic && classic.why === "Since 1950" && classic.whyTag === "HowLocal Are You?", JSON.stringify(classic));
    await open("known");
    const known = await listCard();
    const saidAgain = await page.$$eval('.card[data-pos="0"] .card__known', (lines) => lines.length);
    check("Known For cards say what they are known for, once", !!known && known.whyTag === "Known For" && /^Fixture/.test(known.why) && saidAgain === 0 && !known.marks.includes("Known For"), JSON.stringify(known));

    await open("");
    const all = [];
    for (let i = 0; i < 120; i++) {
      const name = await topName();
      if (!name) break;
      all.push(name);
      await page.click("#btn-pass");
      await sleep(60);
    }
    const swiped = trending.map((c) => c.name).concat(gem.name);
    check("what was swiped on a list never comes back in the main deck", all.length > 20 && !swiped.some((n) => all.includes(n)), swiped.filter((n) => all.includes(n)).join(", "));

    await page.reload({ waitUntil: "networkidle0" });
    await settle();
    check("the app opens on the main deck, not on a list", (await row()).startsWith("All*"), await row());
  }

  // 17. Been here, the levels, and a link a friend shared, on a phone that has swiped nothing yet
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL_BASE, { waitUntil: "networkidle0" });
  await page.reload({ waitUntil: "networkidle0" });
  await submitArea("start", "90012");
  await waitCard();
  await settle();
  const visited = [];
  for (let i = 0; i < 2; i++) {
    visited.push(await topName());
    await page.click("#btn-been");
    await settle();
  }
  check("the flag marks a spot as visited and brings the next card", (await text("#saved-count")) === "2" && !visited.includes(await topName()));
  await page.click("#btn-undo");
  await settle();
  check("undo takes a visit back", (await text("#saved-count")) === "1" && (await topName()) === visited[1]);
  await page.click("#btn-been");
  await settle();
  await page.click("#btn-been");
  await sleep(120);
  check("three visited spots reach the next level, and the app says so", ((await text("#toast")) || "").includes("How local are you? Getting around"), await text("#toast"));
  await settle();
  await page.click("#tab-saved");
  await settle();
  const score = (await text("#town-score")) || "";
  check("My town counts the visited spots", score.includes("Getting around") && score.includes("Been to 3 spots") && score.includes("Regular in 5 more") && (await page.$$("#saved-list .lot--been")).length === 3, score);
  await shot("15-town-been");

  // 18. A visit taken back in My town: the keyboard stays on that spot, and Undo no longer brings back the old swipe
  await page.click("#saved-list .lot--been");
  await page.waitForSelector(".sheet.is-open .details", { timeout: 3000 });
  await settle();
  const changed = await text("#sheet-title");
  await page.click(".choice__been");
  await settle();
  const focused = await page.evaluate(() => (document.activeElement.dataset.spot && document.activeElement.getAttribute("aria-label")) || document.activeElement.tagName);
  check("after a change in My town the keyboard is still on that spot", focused.startsWith(changed) && focused.includes("still to try"), focused);
  const lists = await page.evaluate(() => ["hl.saved", "hl.been"].map((key) => JSON.parse(localStorage.getItem(key) || "[]").map((p) => p.id)));
  check("a spot is on one of the two lists, never on both", lists[0].length === 1 && lists[1].length === 2 && !lists[1].includes(lists[0][0]), JSON.stringify(lists));
  await page.click("#tab-discover");
  await waitCard();
  await settle();
  check("Undo is off once that spot was changed elsewhere", await page.$eval("#btn-undo", (el) => el.disabled));

  // 19. A mouse: while it is pressed the card holds on to it, so its click names the card and not the picture
  {
    const at = () => page.$$eval('.card[data-pos="0"] .ticks i', (els) => els.findIndex((el) => el.classList.contains("is-on")));
    const hinted = await page.$$eval(".card--hint", (els) => els.length);
    const box = await (await page.$('.card[data-pos="0"] .card__media')).boundingBox();
    const from = await at();
    await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.5);
    await sleep(300);
    check("a mouse click on the picture brings the next one", from === 0 && (await at()) === 1 && !(await visible("#sheet")), `${from} -> ${await at()}`);
    check("the hint about it is said once, not on every card", hinted > 0 && (await page.$$(".card--hint")).length === 0, String(hinted));
    await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.5);
    await sleep(300);
    check("and on its left side, the one before", (await at()) === 0);
    const name = await (await page.$('.card[data-pos="0"] .card__name')).boundingBox();
    await page.mouse.click(name.x + 20, name.y + name.height / 2);
    await page.waitForSelector(".sheet.is-open .details", { timeout: 3000 }).catch(() => {});
    check("a mouse click on the words opens the details", await visible("#sheet"));
    await settle();
  }

  // 20. Share, where the browser lets the app share, copy, or neither
  if (MODE === "live") {
    const share = async (setup) => {
      await page.evaluate(setup);
      await page.$$eval(".quick__btn", (els) => els.find((el) => el.textContent.trim() === "Share").click());
      await sleep(250);
    };
    await share(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: async (what) => { window.sharedWith = what; } });
    });
    const shared = await page.evaluate(() => window.sharedWith);
    check("Share hands the phone the name and a link to that spot", shared && shared.title === (await text("#sheet-title")) && /[?&]spot=[nwr]\d+&at=/.test(shared.url) && shared.text.endsWith("Found on HowLocal."), JSON.stringify(shared));
    await share(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("not allowed"); } } });
      document.execCommand = () => { window.copied = document.activeElement.value; return true; };
    });
    check("where it may not share, it copies the link", /[?&]spot=[nwr]\d+&at=/.test(await page.evaluate(() => window.copied)) && (await text("#toast")) === "Link copied", await text("#toast"));
    await share(() => {
      document.execCommand = () => false;
    });
    const field = await page.evaluate(() => {
      const input = document.querySelector(".linkfield input");
      return input && { value: input.value, picked: input.selectionEnd - input.selectionStart, on: document.activeElement === input };
    });
    check("where it may do neither, the link is there to copy by hand", field && /[?&]spot=[nwr]\d+&at=/.test(field.value) && field.picked === field.value.length && field.on, JSON.stringify(field));
    await shot("16-share-by-hand");
  }
  await page.keyboard.press("Escape");
  await settle();

  // 21. A picture that fails to load leaves the one somebody is looking at alone
  if (MODE === "live") {
    const kept = await page.evaluate(async () => {
      const at = (path) => new URL(path, document.baseURI).href;
      const ui = await import(at("js/ui.js"));
      const { setProfiles } = await import(at("js/profiles.js"));
      const photo = (n) => ({ src: `assets/share.jpg?${n}`, credit: "A. Photographer", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:P.jpg", shows: `Picture ${n}` });
      const place = { id: "n1", name: "Three Pictures", nk: "three pictures", kind: "food", group: "eat", label: "Taco spot", lat: 34.05, lon: -118.25 };
      setProfiles({ v: 1, places: { n1: { name: place.name, at: [34.05, -118.25], photo: photo(1), photos: [photo(2), photo(3)], sources: ["https://news.example/"], checked: "2026-12-01" } } });
      const card = ui.renderCard(place);
      const src = () => (card.querySelector(".pic img") || { src: "none" }).src.split("?")[1];
      card.flip(1);
      const second = card.querySelector(".pic img");
      card.flip(1);
      const before = src();
      second.dispatchEvent(new Event("error"));
      return { before, after: src(), on: [...card.querySelectorAll(".ticks i")].findIndex((i) => i.classList.contains("is-on")), left: card.pictureCount() };
    });
    check("a picture that fails leaves the one in view where it is", kept.before === "3" && kept.after === "3" && kept.on === 1, JSON.stringify(kept));
  }
  if (MODE === "live") {
    // Spot 01 has no profile and no photo.
    const [friend] = [...listing.files.values()].flat().map(decodePlace).filter((p) => p.name === "Fixture Spot 01");
    const link = new URL(URL_BASE);
    const at = `${friend.lat.toFixed(5)},${friend.lon.toFixed(5)}`;
    link.search = new URLSearchParams({ spot: friend.id, at }).toString();
    await page.goto(link.href, { waitUntil: "networkidle0" });
    await page.waitForSelector(".sheet.is-open .details", { timeout: 5000 });
    await settle();
    check("a shared link opens that spot", (await text("#sheet-title")) === friend.name && !new URL(page.url()).search, page.url());
    check("and offers to save it or say you've been", (await visible(".choice__save")) && (await visible(".choice__been")) && !(await page.$(".choice__pass")));
    const art = await page.$$eval(".sheet.is-open .shot", (els) => els.map((el) => (el.querySelector("svg.storefront") ? "storefront" : el.querySelector("svg.moment") ? "moment" : el.querySelector("img") ? "photo" : "other")));
    check("a spot without a photo shows its storefront, then what it is like there", art[0] === "storefront" && art[1] === "moment", art.join(" "));
    const before = Number(await text("#saved-count"));
    await page.click(".choice__save");
    await settle();
    check("a shared spot can be saved", Number(await text("#saved-count")) === before + 1, await text("#saved-count"));
    link.search = new URLSearchParams({ spot: "n404", at }).toString();
    await page.goto(link.href, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => (document.querySelector("#toast")?.textContent || "").includes("isn't listed any more"), { timeout: 5000 }).catch(() => {});
    // Numbers no map has: the app just opens.
    link.search = "?spot=n1&at=1e300,0";
    await page.goto(link.href, { waitUntil: "domcontentloaded" });
    const alive = await Promise.race([page.evaluate(() => "alive"), sleep(4000).then(() => "stuck")]);
    check("a link with impossible numbers does not freeze the app", alive === "alive" && !(await visible("#sheet")), alive);
    link.search = new URLSearchParams({ spot: "n404", at }).toString();
    await page.goto(link.href, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => (document.querySelector("#toast")?.textContent || "").includes("isn't listed any more"), { timeout: 5000 }).catch(() => {});
    check("a shared spot that is gone says so", ((await text("#toast")) || "").includes("isn't listed any more") && !(await visible("#sheet")), await text("#toast"));
  }
} catch (err) {
  check(`run completed (${err.message.split("\n")[0]})`, false);
  await shot("99-failure").catch(() => {});
}

check("no script errors", problems.length === 0, problems.slice(0, 3).join(" | "));
check("nothing was requested from outside the app", outside.length === 0, [...new Set(outside)].slice(0, 3).join(" | "));

await browser.close();
if (server) server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${LABEL}: ${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
