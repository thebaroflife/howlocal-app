// Downloads openly licensed photos listed in social/photos.json (Wikimedia Commons, or Mapillary
// street-level photos by id) into
// social/media/, and records who took each one and under which license in social/media/credits.json.
// Runs in GitHub Actions (.github/workflows/fetch-photos.yml). Only licenses that allow reuse in a
// video with a credit line are accepted.
// A Commons entry can set "width" (px, 1280 if left out). The daily highlight posts fill the whole screen,
// so they ask for 1920 to 3840: Commons keeps ready-made copies at 500, 960, 1280, 1920 and 3840.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const media = join(here, "media");
mkdirSync(media, { recursive: true });
const UA = "HowLocalBot/1.0 (https://github.com/thebaroflife/howlocal-app)";
const OK_LICENSES = /^(CC0|Public domain|CC BY(-SA)? [1-4]\.0|CC BY(-SA)? 2\.5|GFDL)/i;

const wanted = JSON.parse(readFileSync(join(here, "photos.json"), "utf8"));
const creditsFile = join(media, "credits.json");
const credits = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, "utf8")) : {};
const strip = (html) => String(html || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Commons answers 429 (or 503) when it's busy and says how long to wait. Wait that long, a few times.
async function get(url) {
  let res;
  for (let i = 0; i < 6; i++) {
    res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status !== 429 && res.status !== 503) return res;
    await sleep(1000 * Math.min(60, Number(res.headers.get("retry-after")) || 10 * (i + 1)));
  }
  return res;
}

for (const { name, commons, mapillary, width = 1280 } of wanted) {
  const target = join(media, `${name}.jpg`);
  if (existsSync(target) && credits[name]) continue;
  if (mapillary) {
    // Mapillary street-level photo (CC BY-SA 4.0), picked from social/candidates.
    const token = process.env.MAPILLARY_TOKEN;
    if (!token) { console.log(`skip ${name}: MAPILLARY_TOKEN not set`); continue; }
    const api = `https://graph.mapillary.com/${mapillary}?fields=thumb_1024_url,creator&access_token=${token}`;
    const meta = await (await fetch(api, { headers: { "User-Agent": UA } })).json();
    if (!meta.thumb_1024_url) { console.log(`skip ${name}: Mapillary ${mapillary} not found`); continue; }
    const res = await fetch(meta.thumb_1024_url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`${name}: download answered ${res.status}`);
    writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    credits[name] = {
      mapillary,
      credit: `${meta.creator?.username || "a contributor"} on Mapillary`,
      license: "CC BY-SA 4.0",
      source: `https://www.mapillary.com/app/?pKey=${mapillary}`,
    };
    console.log(`got ${name}: ${credits[name].credit}`);
    await sleep(500);
    continue;
  }
  const api = new URL("https://commons.wikimedia.org/w/api.php");
  for (const [k, v] of Object.entries({ action: "query", titles: commons, prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: String(width), format: "json" })) api.searchParams.set(k, v);
  const info = await (await get(api)).json();
  const page = Object.values(info.query.pages)[0];
  const ii = page.imageinfo && page.imageinfo[0];
  if (!ii) {
    console.log(`skip ${name}: ${commons} not found`);
    continue;
  }
  const license = strip(ii.extmetadata.LicenseShortName?.value);
  if (!OK_LICENSES.test(license)) {
    console.log(`skip ${name}: license "${license}" isn't one we reuse`);
    continue;
  }
  // A picture smaller than the width we ask for comes as it is.
  const res = await get(ii.width <= width ? ii.url : ii.thumburl);
  if (!res.ok) throw new Error(`${name}: download answered ${res.status}`);
  writeFileSync(target, Buffer.from(await res.arrayBuffer()));
  credits[name] = {
    commons,
    credit: strip(ii.extmetadata.Artist?.value) || "unknown",
    license,
    source: ii.descriptionurl,
  };
  console.log(`got ${name}: ${credits[name].credit}, ${license}`);
  await sleep(1500);
}
writeFileSync(creditsFile, `${JSON.stringify(credits, null, 2)}\n`);
