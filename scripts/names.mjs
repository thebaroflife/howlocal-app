// Writes data/names: the listings by name, for finding a spot by typing it (js/find.js).
//   data/names/index.json        which big squares of the map there are
//   data/names/<row>_<col>.json  the spots in one of them: [id, name, lat, lon, kind, group, label]
//
// scripts/build-places.mjs does this at the end. By itself: node scripts/names.mjs
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { tileOf } from "../js/geo.js";
import { NAMES_DEG } from "../js/find.js";

export function writeNames({ from = "data/places", to = "data/names" } = {}) {
  const found = new Map();
  for (const row of readdirSync(from, { withFileTypes: true })) {
    if (!row.isDirectory()) continue;
    for (const file of readdirSync(join(from, row.name))) {
      for (const spot of JSON.parse(readFileSync(join(from, row.name, file), "utf8"))) {
        const key = tileOf(spot[2], spot[3], NAMES_DEG).join("_");
        if (!found.has(key)) found.set(key, []);
        found.get(key).push(spot.slice(0, 7));
      }
    }
  }
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  let count = 0;
  let biggest = 0;
  for (const [key, list] of found) {
    list.sort((a, b) => (a[0] < b[0] ? -1 : 1)); // a steady order keeps refreshes small
    const body = JSON.stringify(list);
    writeFileSync(join(to, `${key}.json`), body);
    count += list.length;
    biggest = Math.max(biggest, body.length);
  }
  writeFileSync(join(to, "index.json"), JSON.stringify({ v: 1, squares: [...found.keys()].sort() }));
  return { count, files: found.size, biggest };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { count, files, biggest } = writeNames();
  console.log(`names: ${count} spots in ${files} files, the largest ${Math.round(biggest / 1024)} KB`);
}
