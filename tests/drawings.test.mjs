// The drawings: a storefront for every spot, and what it is like there for every kind of place.
import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS, classify } from "../js/categories.js";
import { storefrontSvg } from "../js/storefront.js";
import { momentOf, platesFor, SCENE_NAMES } from "../js/moments.js";
import { cast, kid } from "../js/people.js";
import { dice, sky } from "../js/draw.js";
import { orDrawing, photosOf, picturesOf, stepAside, MAX_PHOTOS } from "../js/pictures.js";
import { lineProblem } from "../scripts/profiles.mjs";
import { LEVELS, levelOf, reached } from "../js/town.js";
import { setProfiles } from "../js/profiles.js";

// A drawing with its one-time sky name taken out, so two of the same can be compared.
const plain = (svg) => svg.replace(/sky\d+/g, "sky");
const broken = /NaN|undefined|null|\[object|Infinity/;

// Every label the app can give a spot, by the tags that lead to it.
const KINDS = [
  ...["restaurant", "fast_food"].flatMap((amenity) => ["", "mexican", "pizza", "burger", "ramen", "pho", "chinese", "dumpling", "sushi", "japanese", "thai", "korean", "bbq", "steak_house", "breakfast", "italian", "indian", "mediterranean", "fried_chicken", "seafood", "poke", "sandwich", "hot_dog", "salvadoran", "french", "ethiopian", "vegan", "crepe", "soul", "tex-mex"].map((cuisine) => ({ amenity, cuisine }))),
  ...["", "bubble_tea", "tea", "juice", "bagel", "coffee_shop", "donut", "frozen_yogurt", "dessert"].map((cuisine) => ({ amenity: "cafe", cuisine })),
  { amenity: "bar" }, { amenity: "bar", cuisine: "wine" }, { amenity: "bar", cuisine: "cocktail" }, { amenity: "pub" }, { amenity: "biergarten" }, { amenity: "ice_cream" },
  ...["bakery", "pastry", "confectionery", "chocolate", "coffee", "tea", "deli", "cheese", "butcher", "seafood", "greengrocer", "farm", "spices", "wine", "clothes", "shoes", "jewelry", "watches", "fabric", "wool", "cosmetics", "perfumery", "books", "stationery", "art", "craft", "frame", "photo", "camera", "music", "musical_instrument", "toys", "games", "video_games", "party", "bicycle", "sports", "outdoor", "surf", "fishing", "golf", "florist", "garden_centre", "furniture", "kitchen", "carpet", "pet", "gift", "antiques", "second_hand", "charity", "variety_store"].map((shop) => ({ shop })),
];

test("every kind of spot has a drawn moment, by day and after dark, with a few words to go with it", () => {
  const groups = new Set();
  for (const tags of KINDS) {
    const kind = classify(tags);
    assert.ok(kind, JSON.stringify(tags));
    groups.add(kind.group);
    for (const id of ["n1", "n2", "w77", "n123456789"]) {
      for (const night of [false, true]) {
        const { say, svg } = momentOf({ id, group: kind.group, label: kind.label }, { night });
        assert.ok(say.length >= 4 && say.length <= 32, `${kind.label}: ${say}`);
        assert.ok(!/[<>&]/.test(say), say);
        assert.equal(lineProblem(say), "", `${kind.label}: ${say}`); // no boasts, not even in a drawing
        assert.ok(!night || !/morning|sunshine|noon/i.test(say), `after dark: ${say}`);
        assert.ok(svg.startsWith('<svg class="moment"') && svg.endsWith("</svg>"), kind.label);
        assert.ok(!broken.test(svg), `${kind.label} ${id}: ${(svg.match(broken) || [])[0]}`);
      }
    }
  }
  assert.deepEqual([...groups].sort(), Object.keys(GROUPS).sort(), "no kind of place is left out");
  assert.ok(momentOf({ id: "n1", group: "something new" }).svg, "a kind the drawings don't know gets one too");
});

test("the same spot always gets the same drawings, and another spot gets others", () => {
  const spot = { id: "n5", group: "eat", label: "Taco spot", name: "Joe's Tacos" };
  assert.equal(plain(storefrontSvg(spot)), plain(storefrontSvg(spot)));
  assert.equal(momentOf(spot).svg, momentOf(spot).svg);
  assert.notEqual(plain(storefrontSvg(spot)), plain(storefrontSvg({ ...spot, id: "n6" })));
  assert.notEqual(momentOf(spot).svg, momentOf({ ...spot, id: "n6" }).svg);
});

test("nobody is shown the wrong food", () => {
  const fits = [
    ["Taco spot", "", "tacos"], ["Tex-Mex restaurant", "", "tacos"], ["Burger spot", "", "burgers"], ["Thai restaurant", "", "noodles"],
    ["Fish and chips shop", "", "fishchips"], ["Steakhouse", "", "steak"], ["Salvadoran restaurant", "", "pupusas"],
    // these say nothing by themselves: the shared table, unless the name on the sign tells
    ["Latin American restaurant", "", "shared"], ["Ethiopian restaurant", "Lalibela", "shared"], ["Korean restaurant", "Park's BBQ", "shared"],
    ["Restaurant", "Gwen", "shared supper family"], ["Quick eats", "Lola's", "shared supper family"], ["American restaurant", "Redbird LA", "shared supper family"],
    ["Restaurant", "Los Portales Taco Shop", "tacos"], ["Quick eats", "Mr. Pizza", "pizza"], ["Restaurant", "The Old Diner", "burgers"],
    ["Restaurant", "Harbor Fish and Chips", "fishchips"], ["Restaurant", "Sam's Philly Steak", "sandwich"], ["Restaurant", "Cheese Steak Shop", "sandwich"],
    ["Restaurant", "Great Oak Steakhouse", "steak"], ["Restaurant", "Daikon Korean BBQ", "shared"], ["Restaurant", "L&L Hawaiian BBQ", "bowls"],
    ["Restaurant", "Roscoe's Chicken & Waffles", "chicken"], ["Restaurant", "Indian Canyons Golf Resort", "shared supper family"], ["Restaurant", "Tandoori House", "curry"],
    ["Restaurant", "Mama's Kabab", "kebab"], ["Quick eats", "Xiao Long Bao Restaurant", "dumplings"],
    // a name never overrules a kind that already says it
    ["Sushi bar", "Taco Nori", "sushi"],
  ];
  for (const [label, name, plates] of fits) assert.equal(platesFor(label, name).join(" "), plates, `${label}, ${name}`);

  const say = (spot) => Array.from({ length: 40 }, (_, i) => momentOf({ id: `n${i}`, ...spot }).say);
  const lines = (spot) => [...new Set(say(spot))].sort().join("|");
  assert.equal(lines({ group: "eat", label: "Restaurant", name: "The Donut Hole" }), lines({ group: "sweets", label: "Donut shop" }), "a donut shop on the map as a restaurant");
  assert.equal(lines({ group: "drinks", label: "Wine shop" }), "Ask what to open first|Something for tonight", "a shop, not a bar");
  assert.equal(lines({ group: "active", label: "Sporting goods shop", name: "Rip City Skates" }), "Drop in|One more run");
  assert.notEqual(momentOf({ id: "n1", group: "eat", label: "Taco spot", patio: true }).svg, momentOf({ id: "n1", group: "eat", label: "Taco spot" }).svg, "a table outside where the map says there is one");
});

test("a profile can ask for another scene, and only for one that exists", () => {
  const spot = { id: "n5", group: "coffee", label: "Coffee shop", name: "Sapp Coffee Shop" };
  for (const scene of SCENE_NAMES) {
    for (const night of [false, true]) {
      const { say, svg } = momentOf({ ...spot, scene }, { night });
      assert.ok(say && !broken.test(svg), `${scene}: ${(svg.match(broken) || [])[0]}`);
      assert.equal(lineProblem(say), "", say);
    }
  }
  assert.notEqual(momentOf({ ...spot, scene: "noodles" }).svg, momentOf(spot).svg);
  for (const odd of ["toString", "constructor", "__proto__", "no such scene"]) assert.equal(momentOf({ ...spot, scene: odd }).svg, momentOf(spot).svg, odd);
});

test("no child walks past a bar at night", () => {
  let small = 0;
  for (let i = 0; i < 400; i++) {
    assert.ok(!/scale\(-?0\.72 0\.72\)/.test(storefrontSvg({ id: `n${i}`, group: "drinks", name: "Bar" }, { night: true })), `n${i}`);
    small += /scale\(-?0\.72 0\.72\)/.test(storefrontSvg({ id: `n${i}`, group: "sweets", name: "Candy" })) ? 1 : 0;
  }
  assert.ok(small > 40, "and there are children in front of other places");
});

test("a name on a drawn sign is only ever text", () => {
  for (const group of Object.keys(GROUPS)) {
    for (const street of [false, true]) {
      const svg = storefrontSvg({ id: "n5", group, name: '<img src=x onerror="alert(1)">&\'' }, { street });
      assert.ok(!/<img|onerror="/.test(svg), group);
      assert.ok(!broken.test(svg), `${group}: ${(svg.match(broken) || [])[0]}`);
    }
  }
  for (const name of ["", "A", "東京ラーメン", "A Very Long Name For A Family Restaurant And Bakery Café", "Supercalifragilistic"]) {
    assert.ok(!broken.test(storefrontSvg({ id: "n5", group: "eat", name })), name);
  }
});

test("two drawings never share the name of a gradient", () => {
  const names = (svg) => [...svg.matchAll(/id="(sky\d+)"/g)].map((m) => m[1]);
  const a = storefrontSvg({ id: "n5", group: "eat", name: "One" });
  const b = storefrontSvg({ id: "n5", group: "eat", name: "One" });
  assert.equal(names(a).length, 1);
  assert.notEqual(names(a)[0], names(b)[0]);
  assert.ok(a.includes(`url(#${names(a)[0]})`));
  assert.notEqual(sky("#fff", "#000").fill, sky("#fff", "#000").fill);
});

test("the people in one picture don't look alike, and children have no beards", () => {
  for (let i = 0; i < 200; i++) {
    const who = cast(dice(`people ${i}`), 3);
    assert.equal(new Set(who.map((w) => w.look)).size, 3);
    assert.equal(new Set(who.map((w) => w.top)).size, 3);
    assert.equal(new Set(who.map((w) => w.skin)).size, 3);
    for (const w of who.map(kid)) assert.ok(!w.beard && !["bald", "silver"].includes(w.look));
    assert.ok(cast(dice(`bar ${i}`), 3, ["scarf"]).every((w) => w.look !== "scarf"));
  }
});

const photo = (n, more = {}) => ({ src: `assets/places/p${n}.jpg`, credit: "A. Photographer", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:P.jpg", shows: `Picture ${n}`, ...more });
const spot = (id) => ({ id, name: `Spot ${id}`, kind: "food", group: "eat", label: "Taco spot", lat: 34.05, lon: -118.25 });
const profile = (id, more) => ({ name: `Spot ${id}`, at: [34.05, -118.25], sources: ["https://news.example/"], checked: "2026-12-01", ...more });

test("real photos come first, and a drawn moment makes up for the ones that are missing", () => {
  setProfiles({
    v: 1,
    places: {
      n1: profile("n1", { known: "Tacos" }),
      n2: profile("n2", { photo: photo(1), order: ["Al pastor"] }),
      n3: profile("n3", { photo: photo(1), photos: [photo(2), photo(3)] }),
      n4: profile("n4", { photo: photo(1), photos: [photo(1), photo(2), photo(3), photo(4), photo(5)] }),
    },
  });
  const kinds = (id) => picturesOf(spot(id)).map((p) => p.kind).filter((k) => k !== "map").join(" ");
  assert.equal(kinds("n1"), "drawing moment", "no photo: the storefront, then what it is like");
  assert.equal(kinds("n2"), "photo moment board");
  assert.equal(kinds("n3"), "photo photo photo", "enough real photos: no drawing needed");
  assert.equal(photosOf(spot("n4")).length, MAX_PHOTOS, "never more than four, and never one twice");
  assert.equal(new Set(photosOf(spot("n4")).map((p) => p.url)).size, MAX_PHOTOS);
  assert.equal(picturesOf(spot("n2"))[1].kind, "moment");
  setProfiles({ v: 1, places: {} });
});

test("the levels of How local are you?", () => {
  assert.equal(levelOf(0).name, "New in town");
  assert.equal(levelOf(2).toGo, 1);
  assert.equal(levelOf(3).name, "Getting around");
  assert.equal(levelOf(LEVELS.at(-1).at + 500).next, null);
  assert.equal(levelOf(LEVELS.at(-1).at).part, 1);
  for (const odd of [-4, NaN, undefined, "x"]) assert.equal(levelOf(odd).been, 0);
  for (let n = 0; n < 80; n++) {
    const level = levelOf(n);
    assert.ok(level.part >= 0 && level.part <= 1, String(n));
    assert.equal(level.next ? level.next.at - n : 0, level.toGo);
  }
  assert.equal(reached(2, 3), "Getting around");
  assert.equal(reached(3, 4), "", "nothing new between levels");
  assert.equal(reached(3, 2), "", "taking a visit back is no level up");
});

test("drawings step aside for photos from people's reviews, and come back when none can be shown", () => {
  const list = (kinds) => kinds.split(" ").map((kind) => ({ kind }));
  const kinds = (pics) => pics.map((p) => p.kind).join(" ");
  assert.equal(kinds(stepAside(list("drawing moment board map"))), "drawing moment board map");
  assert.equal(kinds(stepAside(list("visit drawing moment board map"))), "visit moment board map");
  assert.equal(kinds(stepAside(list("visit visit visit drawing moment map"))), "visit visit visit map");
  assert.equal(kinds(stepAside(list("visit visit photo moment"))), "visit visit photo");
  // The picture somebody is looking at doesn't vanish.
  const now = list("drawing visit moment");
  assert.equal(kinds(stepAside(now, now[0])), "drawing visit moment");
  assert.equal(kinds(orDrawing(list("board map"))), "drawing board map");
  assert.equal(kinds(orDrawing(list("visit board"))), "visit board");
});
