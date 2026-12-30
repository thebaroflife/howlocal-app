// Finding a spot by its name, for a review or a plan. The names are in files of their own, one for each big square of the
// map (scripts/names.mjs), so that a search doesn't have to read every listing around. Loaded when somebody types.
import { haversineMi, tileOf } from "./geo.js";
import { decodePlace } from "./places.js";

export const NAMES_DEG = 0.5; // about 35 miles north to south
const MOST = 30;

/** Small letters without accents or signs: "Café Brisa's" and "cafe brisas" are the same. */
export const plain = (words) =>
  String(words || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’‘`´.]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// How well a name fits what was typed: 0 it starts with it, 1 one of its words does, 2 every word is somewhere, or null.
export function fits(name, want) {
  const all = plain(name);
  if (all.startsWith(want)) return 0;
  if (` ${all}`.includes(` ${want}`)) return 1;
  return want.split(" ").every((word) => ` ${all}`.includes(` ${word}`)) ? 2 : null;
}

/** Puts spots in order: the best fit first, and of those the nearest. Each spot is { name, lat, lon, … }. */
export function pickNamed(spots, words, { lat, lon }, { miles = 25, most = MOST, nameOf = (p) => p.name } = {}) {
  const want = plain(words);
  if (!want) return [];
  const hits = [];
  for (const p of spots) {
    const fit = fits(nameOf(p), want) ?? fits(p.name, want);
    if (fit == null) continue;
    const dist = haversineMi(lat, lon, p.lat, p.lon);
    if (dist <= miles) hits.push({ p, fit, dist });
  }
  return hits.sort((a, b) => a.fit - b.fit || a.dist - b.dist).slice(0, most).map(({ p, dist }) => ({ ...p, dist }));
}

// The big squares that touch a circle around a point, as "row_col".
export function squares({ lat, lon }, miles) {
  const dLat = miles / 69;
  const dLon = dLat / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const [row0, col0] = tileOf(lat - dLat, lon - dLon, NAMES_DEG);
  const [row1, col1] = tileOf(lat + dLat, lon + dLon, NAMES_DEG);
  const out = [];
  for (let row = row0; row <= row1; row++) for (let col = col0; col <= col1; col++) out.push(`${row}_${col}`);
  return out;
}

const read = new Map(); // "row_col" -> its spots

/** Spots with this name around a point, from the app's own files. `load` reads one of them and is null when there is none. */
export async function findNamed(words, at, { load, miles = 25, ...more }) {
  if (!plain(words)) return [];
  const index = await load("index.json");
  const there = new Set((index && index.squares) || []);
  const lists = await Promise.all(squares(at, miles).filter((key) => there.has(key)).map((key) => {
    if (!read.has(key)) {
      const rows = load(`${key}.json`).then((list) => (list || []).map(decodePlace));
      read.set(key, rows);
      rows.catch(() => read.delete(key)); // the next search tries again
    }
    return read.get(key);
  }));
  return pickNamed(lists.flat(), words, at, { miles, ...more });
}
