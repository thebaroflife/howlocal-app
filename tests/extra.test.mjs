// Spots added by hand (data/extra-places.json): each one has to be showable, placed and sourced.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeElement, encodePlace, decodePlace, dedupe } from "../js/places.js";
import { pickHighlights, shortId } from "../scripts/highlights.mjs";

const readData = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const spots = readData("data/extra-places.json");
const asPlace = (spot) => normalizeElement({ ...spot, type: "extra" });

test("every hand-added spot can be shown, sits in California and names its source", () => {
  for (const spot of spots) {
    const name = spot.tags.name;
    const p = asPlace(spot);
    assert.ok(p, `${name} passes the app's own rules`);
    assert.ok(p.lat > 32.5 && p.lat < 42.01 && p.lon > -124.5 && p.lon < -114.1, `${name} is in California`);
    assert.ok(p.addr, `${name} has an address`);
    assert.match(spot.source, /^https?:\/\//, `${name} has a source`);
    assert.match(spot.checked, /^\d{4}-\d{2}-\d{2}$/, `${name} has the date it was checked`);
  }
  assert.equal(new Set(spots.map((s) => s.id)).size, spots.length, "no id is used twice");
});

test("a hand-added spot keeps its own id in the listing files and on the best-known list", () => {
  const p = asPlace({ id: 7, lat: 34, lon: -118, tags: { name: "Paper Moon Noodles", amenity: "restaurant" } });
  const back = decodePlace(JSON.parse(JSON.stringify(encodePlace(p))));
  assert.equal(back.id, "e7");
  assert.equal(back.osm, "extra/7");
  assert.equal(shortId(back.osm), back.id);
  const { rows, missing } = pickHighlights({ places: new Map([["e7", [34, -118]]]), best: [{ osm: "extra/7", name: "Paper Moon Noodles", source: "x" }] });
  assert.deepEqual(rows, [["e7", 34, -118, 1]]);
  assert.deepEqual(missing, []);
});

test("once the map has a hand-added spot too, one listing is left", () => {
  const tags = { name: "Paper Moon Noodles", amenity: "restaurant", "addr:street": "Main St" };
  const ours = asPlace({ id: 7, lat: 34, lon: -118, tags });
  const mapped = normalizeElement({ type: "node", id: 5, lat: 34.0003, lon: -118.0002, tags: { ...tags, opening_hours: "24/7" } });
  assert.deepEqual(dedupe([mapped, ours]).map((p) => p.id), ["n5"]);
  assert.deepEqual(dedupe([ours, mapped]).map((p) => p.id), ["n5"], "the fuller one wins in either order");
});

test("every best-known spot added by hand is on the hand-added list", () => {
  const ids = new Set(spots.map((s) => `extra/${s.id}`));
  for (const spot of readData("social/best-known.json")) {
    if (spot.osm.startsWith("extra/")) assert.ok(ids.has(spot.osm), `${spot.name} (${spot.osm})`);
  }
});
