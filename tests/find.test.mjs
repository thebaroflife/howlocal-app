import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { findNamed, fits, pickNamed, plain, squares } from "../js/find.js";

const file = (path) => new URL(`../${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(file(path), "utf8"));
const LA = { lat: 34.05, lon: -118.25 };

test("names are compared without accents, signs and capitals", () => {
  assert.equal(plain("  Café Brisa’s "), "cafe brisas");
  assert.equal(plain("Klein & Epstein"), "klein and epstein");
  assert.equal(plain("In-N-Out"), "in n out");
  assert.equal(plain("東京 Ramen"), "東京 ramen");
  assert.deepEqual([fits("The Apple Pan", "the ap"), fits("The Apple Pan", "apple"), fits("The Apple Pan", "pan apple"), fits("The Apple Pan", "pple")], [0, 1, 2, null]);
});

test("the best fit comes first, then the nearest, and nothing from far away", () => {
  const at = (name, miles) => ({ id: name, name, lat: LA.lat + miles / 69, lon: LA.lon });
  const list = [at("Old Joe's", 1), at("Joe's Pizza", 9), at("Joe's Falafel", 3), at("Joe's of Fresno", 200), at("Banjos", 0)];
  assert.deepEqual(pickNamed(list, "joes", LA).map((p) => p.name), ["Joe's Falafel", "Joe's Pizza", "Old Joe's"]);
  assert.deepEqual(pickNamed(list, "joes", LA, { most: 1 }).map((p) => p.name), ["Joe's Falafel"]);
  assert.deepEqual(pickNamed(list, " ' ", LA), []);
  // A spot that goes by another name in its profile is found by both.
  assert.equal(pickNamed([at("Philippe Restaurant", 1)], "the original", LA, { nameOf: () => "Philippe the Original" }).length, 1);
});

test("every listed spot is in the names, and a search reads only the squares around", async () => {
  const names = new Map();
  for (const key of json("data/names/index.json").squares) for (const row of json(`data/names/${key}.json`)) names.set(row[0], row);
  let count = 0;
  for (const row of readdirSync(file("data/places"), { withFileTypes: true })) {
    if (!row.isDirectory()) continue;
    for (const name of readdirSync(file(`data/places/${row.name}`))) {
      for (const spot of json(`data/places/${row.name}/${name}`)) {
        count += 1;
        assert.deepEqual(names.get(spot[0]), spot.slice(0, 7), `run "node scripts/names.mjs": ${spot[1]}`);
      }
    }
  }
  assert.equal(names.size, count);

  const asked = [];
  const load = async (name) => {
    asked.push(name);
    return existsSync(file(`data/names/${name}`)) ? json(`data/names/${name}`) : null;
  };
  const [first] = await findNamed("apple pan", LA, { load });
  assert.deepEqual([first.name, first.label, Math.round(first.dist)], ["The Apple Pan", "Burger spot", 10]);
  assert.ok(asked.length <= 1 + squares(LA, 25).length && asked.length < 9, asked.join(" "));
  const before = asked.length;
  await findNamed("philippe", LA, { load });
  assert.equal(asked.length, before + 1, "a square is read once"); // the index comes from the app's own store
  assert.deepEqual(await findNamed("", LA, { load }), []);
});
