// Looks on Wikimedia Commons for openly licensed photos of the businesses in wanted.json, and lays them
// out on contact sheets for a person to pick from. Runs in GitHub Actions on the photo-search branch
// only; nothing here is part of the app. Read-only on Commons, one request at a time.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const UA = "HowLocalBot/1.1 (https://github.com/thebaroflife/howlocal-app)";
const API = "https://commons.wikimedia.org/w/api.php";
const STRICT = /^(CC0|Public domain|CC BY [1-4]\.0|CC BY 2\.5)/i; // what new photos may use
const SHARE = /^CC BY-SA ([1-4]\.0|2\.5)/i; // counted, on sheets of their own
const PER = 12;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const fold = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const STOP = new Set("the and of a an at in on la los restaurant cafe coffee shop bar grill market house co company inc deli bakery kitchen books store original san".split(" "));

async function get(url, as = "json") {
  for (let i = 0; i < 6; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      if (res.ok) return as === "json" ? await res.json() : Buffer.from(await res.arrayBuffer());
      if (res.status !== 429 && res.status < 500) return null;
      await sleep(1000 * Math.min(60, Number(res.headers.get("retry-after")) || 5 * (i + 1)));
    } catch {
      await sleep(3000 * (i + 1));
    }
  }
  return null;
}
async function api(params) {
  const url = new URL(API);
  for (const [k, v] of Object.entries({ action: "query", format: "json", formatversion: "2", maxlag: "5", ...params })) url.searchParams.set(k, String(v));
  const data = await get(url);
  await sleep(150);
  return (data && data.query) || {};
}
function meters(a, b, c, d) {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(x)));
}

// The words that make a name this business's own ("apple pan"), and whether a text has them all in a row.
function nameTest(names) {
  const keys = names.map(fold).filter(Boolean);
  const short = keys.map((k) => k.split(" ").filter((w) => !STOP.has(w)).join(" ")).filter((k) => k.length >= 5);
  const all = [...new Set([...keys.filter((k) => k.length >= 5), ...short])];
  return (text) => { const t = ` ${fold(text)} `; return all.some((k) => t.includes(` ${k} `)); };
}

async function info(titles) {
  const out = [];
  for (let i = 0; i < titles.length; i += 40) {
    const q = await api({ titles: titles.slice(i, i + 40).join("|"), prop: "imageinfo|coordinates|categories", cllimit: "max", clshow: "!hidden", iiprop: "url|size|mime|extmetadata", iiurlwidth: 330 });
    out.push(...(q.pages || []).filter((p) => p.imageinfo && /^image\/(jpeg|png|webp)$/.test(p.imageinfo[0].mime)));
  }
  return out;
}

async function search(place) {
  const names = [...new Set([place.title, place.name].filter(Boolean))];
  const isName = nameTest(names);
  const from = new Map(); // title -> how it was found
  const add = (title, how) => { if (title && !from.has(title)) from.set(title, how); };
  const cats = new Set();
  // 1. The categories of the photo the app already uses.
  if (place.hero) {
    const title = decodeURIComponent(place.hero.split("/wiki/")[1] || "").replace(/_/g, " ");
    if (title) {
      const q = await api({ titles: title, prop: "categories", cllimit: "max", clshow: "!hidden" });
      for (const p of q.pages || []) for (const c of p.categories || []) if (isName(c.title)) cats.add(c.title);
    }
  }
  // 2. Categories named after the business.
  for (const name of names) {
    const q = await api({ list: "search", srsearch: `intitle:"${name.replace(/"/g, "")}"`, srnamespace: 14, srlimit: 8 });
    for (const s of q.search || []) if (isName(s.title)) cats.add(s.title);
  }
  for (const cat of [...cats].slice(0, 5)) {
    const q = await api({ list: "categorymembers", cmtitle: cat, cmtype: "file", cmlimit: 60 });
    for (const m of q.categorymembers || []) add(m.title, "category");
  }
  // 3. Files that say the name.
  for (const name of names) {
    const q = await api({ list: "search", srsearch: `"${name.replace(/"/g, "")}" filetype:bitmap`, srnamespace: 6, srlimit: 40 });
    for (const s of q.search || []) add(s.title, "search");
  }
  // 4. Files taken at the door.
  const g = await api({ list: "geosearch", gscoord: `${place.lat}|${place.lon}`, gsradius: 80, gsnamespace: 6, gslimit: 30 });
  for (const s of g.geosearch || []) add(s.title, "near");

  const pages = await info([...from.keys()].slice(0, 160));
  const list = [];
  for (const p of pages) {
    const ii = p.imageinfo[0];
    const m = ii.extmetadata || {};
    const license = strip(m.LicenseShortName?.value);
    const kind = STRICT.test(license) ? "ok" : SHARE.test(license) ? "share" : "";
    if (!kind || Math.min(ii.width, ii.height) < 600) continue;
    const c = p.coordinates && p.coordinates[0];
    const dist = c ? meters(place.lat, place.lon, c.lat, c.lon) : null;
    const how = from.get(p.title);
    const about = `${p.title} ${strip(m.ImageDescription?.value)} ${(p.categories || []).map((x) => x.title).join(" ")}`;
    const named = isName(about);
    const california = /california|los angeles|san francisco|san diego|oakland|berkeley|sacramento|santa |hollywood|pasadena|long beach|\bLA\b/i.test(about);
    // A photo counts when it says the name and is here, or was taken at the door.
    if (dist !== null && dist > 400) continue;
    if (how === "near" ? !(named || dist <= 45) : how === "search" ? !(named && (dist !== null || california)) : false) continue;
    list.push({ title: p.title, page: ii.descriptionurl, w: ii.width, h: ii.height, license, kind, credit: strip(m.Artist?.value).slice(0, 80), date: strip(m.DateTimeOriginal?.value || m.DateTime?.value).slice(0, 20), about: strip(m.ImageDescription?.value).slice(0, 160), dist, how, named, thumb: ii.thumburl || ii.url });
  }
  const rank = (x) => (x.kind === "ok" ? 0 : 100) + (x.how === "category" ? 0 : x.named ? 5 : 20) + (x.dist === null ? 4 : Math.min(9, x.dist / 40));
  return list.sort((a, b) => rank(a) - rank(b));
}

const places = JSON.parse(readFileSync("photo-search/wanted.json", "utf8"));
const only = (process.env.ONLY || "").split(/\s+/).filter(Boolean);
mkdirSync("photo-search/sheets", { recursive: true });
const result = {};
const rows = [];
const W = 210, H = 158, LABEL = 26;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let n = 0;
for (const place of places) {
  if (only.length && !only.includes(place.id)) continue;
  n += 1;
  let found = [];
  try { found = await search(place); } catch (e) { console.log(`${place.name}: ${e.message}`); }
  const pick = [...found.filter((x) => x.kind === "ok").slice(0, PER), ...found.filter((x) => x.kind === "share").slice(0, 4)].slice(0, PER);
  result[place.id] = { name: place.title || place.name, hero: place.hero, ok: found.filter((x) => x.kind === "ok").length, share: found.filter((x) => x.kind === "share").length, photos: pick.map(({ thumb, ...x }, i) => ({ n: i + 1, ...x })) };
  console.log(`${n}. ${place.title || place.name}: ${result[place.id].ok} free to use, ${result[place.id].share} share-alike`);
  if (!pick.length) continue;
  const cells = [];
  for (const [i, x] of pick.entries()) {
    const raw = await get(x.thumb, "bytes");
    await sleep(120);
    if (!raw) continue;
    try {
      const img = await sharp(raw).rotate().resize(W, H, { fit: "contain", background: "#222" }).jpeg({ quality: 78 }).toBuffer();
      const tag = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="${x.kind === "ok" ? "#0b5d2a" : "#7a3b00"}"/><text x="6" y="18" font-family="sans-serif" font-size="14" fill="#fff">${i + 1} · ${esc(x.license.replace("Public domain", "PD"))} · ${x.w}x${x.h}${x.dist === null ? "" : ` · ${x.dist}m`}</text></svg>`)).png().toBuffer();
      cells.push({ img, tag });
    } catch {}
  }
  rows.push({ id: place.id, name: place.title || place.name, hero: !!place.hero, cells });
}
// Contact sheets: six across, a heading per business.
const COLS = 6, PAD = 6, HEAD = 30, SHEET_W = COLS * (W + PAD) + PAD, SHEET_H = 1500;
let sheet = [], y = PAD, sheetNo = 0;
const flush = async () => {
  if (!sheet.length) return;
  sheetNo += 1;
  await sharp({ create: { width: SHEET_W, height: y + PAD, channels: 3, background: "#ffffff" } }).composite(sheet).jpeg({ quality: 80 }).toFile(`photo-search/sheets/sheet-${String(sheetNo).padStart(2, "0")}.jpg`);
  sheet = []; y = PAD;
};
const index = [];
for (const row of rows) {
  const lines = Math.ceil(row.cells.length / COLS);
  const tall = HEAD + lines * (H + LABEL + PAD) + 8;
  if (sheet.length && y + tall > SHEET_H) await flush();
  const head = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_W}" height="${HEAD}"><rect width="100%" height="100%" fill="#001849"/><text x="8" y="21" font-family="sans-serif" font-size="17" font-weight="700" fill="#FEC300">${esc(row.id)} · ${esc(row.name)}${row.hero ? " · has a photo" : ""}</text></svg>`);
  sheet.push({ input: await sharp(head).png().toBuffer(), left: 0, top: y });
  row.cells.forEach((c, i) => {
    const left = PAD + (i % COLS) * (W + PAD);
    const top = y + HEAD + Math.floor(i / COLS) * (H + LABEL + PAD);
    sheet.push({ input: c.img, left, top }, { input: c.tag, left, top: top + H });
  });
  index.push([row.id, row.name, sheetNo + 1]);
  y += tall;
}
await flush();
writeFileSync("photo-search/found.json", `${JSON.stringify(result, null, 1)}\n`);
writeFileSync("photo-search/sheets.json", `${JSON.stringify(index)}\n`);
console.log(`${rows.length} businesses with photos, ${sheetNo} sheets`);
