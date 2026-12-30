// Fetches the photos in picks.json from Wikimedia Commons at 1600 px, straight from the original file,
// so a person can look at them and choose the crop. Work branch only; not part of the app.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
const UA = "HowLocalBot/1.1 (https://github.com/thebaroflife/howlocal-app)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, as) {
  for (let i = 0; i < 6; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      if (res.ok) return as === "json" ? await res.json() : Buffer.from(await res.arrayBuffer());
      if (res.status !== 429 && res.status < 500) return null;
      await sleep(1000 * Math.min(60, Number(res.headers.get("retry-after")) || 5 * (i + 1)));
    } catch { await sleep(3000 * (i + 1)); }
  }
  return null;
}
const picks = JSON.parse(readFileSync("photo-search/picks.json", "utf8"));
mkdirSync("photo-search/full", { recursive: true });
const meta = {};
for (let i = 0; i < picks.length; i += 40) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  for (const [k, v] of Object.entries({ action: "query", format: "json", formatversion: "2", titles: picks.slice(i, i + 40).map((p) => p.title).join("|"), prop: "imageinfo", iiprop: "url|size|sha1|extmetadata" })) url.searchParams.set(k, v);
  const data = await get(url, "json");
  for (const page of (data && data.query && data.query.pages) || []) meta[page.title] = page.imageinfo && page.imageinfo[0];
}
const done = [];
for (const p of picks) {
  const m = meta[p.title] || meta[p.title.replace(/_/g, " ")];
  if (!m) { console.log("no file:", p.title); continue; }
  const raw = await get(m.url, "bytes");
  await sleep(400);
  if (!raw) { console.log("no download:", p.title); continue; }
  const img = sharp(raw, { limitInputPixels: false }).rotate();
  await img.resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toFile(`photo-search/full/${p.file}.jpg`);
  const x = m.extmetadata || {};
  done.push({ ...p, sha1: m.sha1, licenseNow: x.LicenseShortName && x.LicenseShortName.value, artist: String((x.Artist && x.Artist.value) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), taken: x.DateTimeOriginal && String(x.DateTimeOriginal.value).replace(/<[^>]+>/g, " ").trim() });
  console.log("ok", p.file);
}
writeFileSync("photo-search/full.json", `${JSON.stringify(done, null, 1)}\n`);
console.log(`${done.length} of ${picks.length}`);
