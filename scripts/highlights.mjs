// Writes data/highlights.json: the best-known spots, which the app deals first (js/places.js, PlaceFeed).
// Every other listing stays in the deck. A spot gets on the list in one of three ways, all checkable:
//   1 = on the best-known list, each with a source (social/best-known.json)
//   2 = has its own Wikidata entry, according to the map data (read during the monthly build)
//   3 = featured in a HowLocal post (social/posts.json)
// There are no ratings or popularity scores in the map data, so none are claimed.
//
// Usage: node scripts/highlights.mjs      (run it after adding posts; the monthly build runs it too)
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const readJson = (file, fallback) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
};

/** "node/123" -> "n123", the short id used in the listing files. "extra/1" is a hand-added spot (data/extra-places.json). */
export const shortId = (osm) => {
  const m = /^(node|way|relation|extra)\/(\d+)$/.exec(String(osm || ""));
  return m ? m[1][0] + m[2] : "";
};

// Theme-park stands have Wikidata entries too, but they aren't local spots: they stay in the deck without leading it.
const PARKS = [[33.8045, -117.927, 33.816, -117.915]]; // Disneyland Resort: south, west, north, east
const inPark = ([lat, lon]) => PARKS.some(([s, w, n, e]) => lat > s && lat < n && lon > w && lon < e);

/** places: Map of id -> [lat, lon]. Returns { rows, missing }. */
export function pickHighlights({ places, best = [], known = [], posts = [] }) {
  const rank = new Map();
  const missing = [];
  const add = (id, name, r) => {
    if (!id) return;
    if (!places.has(id)) missing.push(name);
    else if (!rank.has(id)) rank.set(id, r); // the first reason wins
  };
  for (const spot of best) if (spot.source) add(shortId(spot.osm), spot.name, 1);
  for (const id of known) if (places.has(id) && !inPark(places.get(id))) add(id, id, 2);
  for (const post of posts) for (const spot of post.places || []) add(shortId(spot.osm), spot.name, 3);
  const rows = [...rank].map(([id, r]) => [id, ...places.get(id), r]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { rows, missing: [...new Set(missing)] };
}

export function writeHighlights({ dir = "data/places", out = "data/highlights.json", known } = {}) {
  const places = new Map();
  for (const row of readdirSync(dir, { withFileTypes: true })) {
    if (!row.isDirectory()) continue;
    for (const file of readdirSync(join(dir, row.name))) {
      for (const p of readJson(join(dir, row.name, file), [])) places.set(p[0], [p[2], p[3]]);
    }
  }
  const before = existsSync(out) ? readJson(out, {}) : {};
  // Without the map data (a rerun after new posts) the Wikidata spots of the last build are kept.
  const keep = known || before.known || [];
  const { rows, missing } = pickHighlights({ places, best: readJson("social/best-known.json", []), known: keep, posts: readJson("social/posts.json", []) });
  writeFileSync(out, JSON.stringify({ v: 1, places: rows, known: [...keep].filter((id) => places.has(id)).sort() }) + "\n");
  const n = (r) => rows.filter((x) => x[3] === r).length;
  console.log(`highlights: ${rows.length} spots lead the deck (${n(1)} best known, ${n(2)} with a Wikidata entry, ${n(3)} featured in posts)`);
  if (missing.length) console.log(`highlights: featured but not in the listings: ${missing.join(", ")}`);
  return rows;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) writeHighlights();
