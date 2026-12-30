// The lists above the deck (js/tags.js): Trending, New Spots, Hidden Gems, Known For and
// HowLocal Are You? What puts a spot on one, when it comes off again, and the deck a list deals.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TAGS, NEWS_DAYS, NEW_DAYS, TagFeed, dayRange, isFresh, whenText, tagInfo, tagsOf, tagsFor, tagsNear, spotsNear, repeatsTag, knownBeside } from "../js/tags.js";
import { setProfiles } from "../js/profiles.js";
import { Store, safeStorage } from "../js/store.js";
import { destination } from "../js/geo.js";
import { checkProfiles, lineProblem } from "../scripts/profiles.mjs";
import { CENTER, fakeStorage } from "./helpers.mjs";

// Noon on a phone, on a given day. Every test sets its own "today", so none of them age.
const on = (day) => new Date(`${day}T12:00:00`);
const TODAY = on("2026-12-30");
const ids = (profile, now = TODAY) => tagsOf(profile, now).map((tag) => tag.id);
const why = (profile, id, now = TODAY) => (tagsOf(profile, now).find((tag) => tag.id === id) || {}).why;

test("dates in a profile are a day or a month, and nothing else", () => {
  const [a, b] = dayRange("2026-12-11");
  assert.equal(a, b);
  const [first, last] = dayRange("2026-02");
  assert.equal(last - first, 27, "a month runs from its first day to its last");
  assert.equal(dayRange("2024-02")[1] - dayRange("2024-02")[0], 28, "leap years too");
  for (const bad of ["2026-02-30", "2026-13", "2026-00-10", "2026-12-00", "2026", "12/11/2026", "", null, undefined, 20261211]) assert.equal(dayRange(bad), null, String(bad));
  assert.equal(whenText("2026-12-11"), "on Dec 11, 2026");
  assert.equal(whenText("2026-11"), "in November 2026");
  assert.equal(whenText("2026-02-30"), "");
  assert.equal(whenText(undefined), "");
});

test("something is fresh from the day it happens until its days run out", () => {
  assert.equal(isFresh("2026-12-30", 90, TODAY), true, "today");
  assert.equal(isFresh("2026-12-31", 90, TODAY), false, "tomorrow has not happened yet");
  assert.equal(isFresh("2026-10-01", 90, TODAY), true, "90 days ago");
  assert.equal(isFresh("2026-09-30", 90, TODAY), false, "91 days ago");
  assert.equal(isFresh("2026-12", 90, TODAY), true, "this month");
  assert.equal(isFresh("2027-01", 90, TODAY), false, "next month");
  assert.equal(isFresh("2026-10", 90, on("2027-01-29")), true, "a month counts from its last day");
  assert.equal(isFresh("2026-10", 90, on("2027-01-30")), false);
  assert.equal(isFresh("not a date", 90, TODAY), false);
  // It goes by the phone's own calendar day, morning and night.
  assert.equal(isFresh("2026-12-30", 90, new Date("2026-12-30T00:05:00")), true);
  assert.equal(isFresh("2026-12-31", 90, new Date("2026-12-30T23:55:00")), false);
});

test("a spot is on a list only for a checked reason, and the reason is what the app shows", () => {
  assert.deepEqual(ids(null), []);
  assert.deepEqual(ids({}), [], "a profile alone puts a spot on no list");
  assert.deepEqual(ids({ facts: ["Cash only"], order: ["Pie"] }), []);

  const all = { news: { what: "Reopened", on: "2026-11-19" }, opened: "2026-12-11", hidden: "Behind the bookshop", known: "Meat pies", since: 1924 };
  assert.deepEqual(ids(all), ["trending", "new", "hidden", "known", "local"], "in the order of the row");
  assert.equal(why(all, "trending"), "Reopened on Nov 19, 2026");
  assert.equal(why(all, "new"), "Opened on Dec 11, 2026");
  assert.equal(why(all, "hidden"), "Behind the bookshop");
  assert.equal(why(all, "known"), "Meat pies");
  assert.equal(why(all, "local"), "Since 1924");
  assert.equal(why({ news: { what: "Turned 20", on: "2026-11" } }, "trending"), "Turned 20 in November 2026");

  // Fields that are not what they should be put a spot on nothing.
  assert.deepEqual(ids({ news: { what: "", on: "2026-12-01" }, opened: 2026, hidden: true, known: 7, since: "1924" }), []);
  assert.deepEqual(ids({ news: "Reopened" }), []);
  assert.deepEqual(ids({ news: { what: "Reopened" } }), [], "news with no date is not news");
});

test("Trending and New Spots end by themselves, and a classic is 25 years old or more", () => {
  const news = { news: { what: "Reopened", on: "2026-11-19" } };
  assert.deepEqual(ids(news, on("2026-11-18")), [], "not before it happens");
  assert.deepEqual(ids(news, on("2027-02-17")), ["trending"], `day ${NEWS_DAYS}`);
  assert.deepEqual(ids(news, on("2027-02-18")), []);
  const fresh = { opened: "2026-12-11" };
  assert.deepEqual(ids(fresh, on("2027-12-11")), ["new"], `day ${NEW_DAYS}`);
  assert.deepEqual(ids(fresh, on("2027-12-12")), []);
  assert.deepEqual(ids({ since: 2001 }), ["local"]);
  assert.deepEqual(ids({ since: 2002 }), []);
  assert.deepEqual(ids({ since: 2002 }, on("2027-01-01")), ["local"]);
});

test("the lists never claim a rating or a popularity count", () => {
  assert.deepEqual(TAGS.map((tag) => tag.label), ["Trending", "New Spots", "Hidden Gems", "Known For", "HowLocal Are You?"]);
  for (const tag of TAGS) {
    assert.equal(tagInfo(tag.id), tag);
    assert.ok(tag.one && tag.plural && tag.about, tag.id);
    assert.doesNotMatch(tag.about, /popular|best|favou?rite|rated|loved|most|top\b|famous/i, tag.about);
  }
  assert.equal(tagInfo(""), null);
  assert.equal(tagInfo("popular"), null);
});

test("a spot that changed hands is on no list", () => {
  setProfiles({ places: { n1: { name: "Moon Pies", at: [34.05, -118.25], known: "Meat pies", since: 1950 } } });
  assert.deepEqual(tagsFor({ id: "n1", name: "Moon Pies" }, TODAY).map((tag) => tag.id), ["known", "local"]);
  assert.deepEqual(tagsFor({ id: "n1", name: "Next Tenant" }, TODAY), []);
  assert.deepEqual(tagsFor({ id: "n2", name: "No Profile" }, TODAY), []);
});

test("the details do not repeat what a list already says", () => {
  const tags = tagsOf({ since: 1947, hidden: "Inside a comic book shop", news: { what: "Reopened", on: "2026-11-19" } }, TODAY);
  for (const line of ["Open since 1947", "Opened in 1947", "Serving since 1947", "Founded in 1947", "In business since 1947.", "Inside a comic-book shop", "Reopened on Nov. 19, 2026"]) assert.equal(repeatsTag(line, tags), true, line);
  for (const line of ["Open since 1948", "In the same building since 1947", "Family-run since 1947", "Cash only", "Reopened after a fire", "Open daily from 7 am"]) assert.equal(repeatsTag(line, tags), false, line);
  assert.equal(repeatsTag("Open since 1947", []), false, "it stays when no list says it");
});

test("a Known for line never says the year twice", () => {
  const local = tagsOf({ since: 1966 }, TODAY);
  for (const [line, short] of [
    ["Burritos, since 1966", "Burritos"],
    ["Records, sold here since 1966", "Records"],
    ["A tiki bar open since 1966", "A tiki bar"],
    ["Bonsai and pottery, family-owned since 1966", "Bonsai and pottery"],
    ["Ramen in Little Tokyo since 1966", "Ramen in Little Tokyo"],
  ]) assert.equal(knownBeside(line, local), short);
  assert.equal(knownBeside("Burritos, since 1967", local), "Burritos, since 1967", "another year says something else");
  assert.equal(knownBeside("Burritos, since 1966", []), "Burritos, since 1966", "it stays when nothing else says it");
  assert.equal(knownBeside("", local), "");
});

/* ---- a small street of checked spots, 1 to 9 miles from the middle ---- */

const spot = (id, miles, extra = {}) => {
  const [lat, lon] = destination(CENTER.lat, CENTER.lon, 90, miles);
  return { id, name: `Spot ${id}`, kind: "food", lat, lon, ...extra };
};
const STREET = [
  spot("a", 3),
  spot("b", 1),
  spot("c", 2, { kind: "shop" }),
  spot("d", 4),
  spot("e", 9),
  spot("f", 2.5),
];
const gem = (p) => ({ name: p.name, at: [p.lat, p.lon], hidden: `Behind door ${p.id}` });
function street({ profiles = Object.fromEntries(STREET.map((p) => [p.id, gem(p)])), listed = STREET } = {}) {
  setProfiles({ places: profiles });
  const source = {
    calls: 0,
    down: 0,
    asked: [],
    async fetchCell(lat, lon, radiusM, kinds) {
      source.calls += 1;
      source.asked.push(radiusM);
      if (source.down > 0) {
        source.down -= 1;
        throw new Error("offline");
      }
      return listed.filter((p) => kinds.includes(p.kind) && Math.abs(p.lat - lat) < 0.002 && Math.abs(p.lon - lon) < 0.002).map((p) => ({ ...p }));
    },
  };
  return source;
}
const feedFor = (source, store, more = {}) => new TagFeed({ source, store, center: CENTER, radiusMi: 5, maxMi: 100, kinds: ["food", "shop"], tag: "hidden", now: () => TODAY, ...more });
const newStore = () => new Store(safeStorage(fakeStorage()));

test("a list deals its spots nearest first, once each, and then it is done", async () => {
  const source = street();
  const feed = feedFor(source, newStore());
  const one = await feed.take(2);
  assert.deepEqual(one.places.map((p) => p.id), ["b", "c"]);
  assert.equal(one.done, false);
  assert.equal(one.stalled, false);
  assert.ok(Math.abs(one.places[0].dist - 1) < 0.01, "every card knows how far away it is");
  const two = await feed.take(10);
  assert.deepEqual(two.places.map((p) => p.id), ["f", "a", "d"]);
  assert.equal(two.done, true);
  assert.equal(feed.bare, false);
  assert.equal(feed.beyond, 0, "the cards never wait for the look farther out");
  await feed.findBeyond();
  assert.ok(Math.abs(feed.beyond - 9) < 0.01, "it knows how far the next one is");
  assert.deepEqual((await feed.take(10)).places, [], "nothing comes twice");
  assert.ok(source.asked.every((m) => m <= 300), "it only looks right around each spot");
});

test("a list leaves out what was swiped, what is filtered away and what is not there any more", async () => {
  const store = newStore();
  store.save(STREET[1]); // b
  const feed = feedFor(street(), store, { kinds: ["food"] });
  assert.deepEqual((await feed.take(10)).places.map((p) => p.id), ["f", "a", "d"], "b was saved, c is a shop");
  assert.equal(feed.bare, false, "there was something: it has been swiped already");

  const gone = feedFor(street({ listed: STREET.filter((p) => p.id !== "f").map((p) => (p.id === "a" ? { ...p, name: "Next Tenant" } : p)) }), newStore());
  assert.deepEqual((await gone.take(10)).places.map((p) => p.id), ["b", "c", "d"], "f closed, a changed hands");
});

test("an empty list says how far the next spot is, skipping ones that cannot be dealt", async () => {
  const near = feedFor(street(), newStore(), { radiusMi: 0.5 });
  const got = await near.take(10);
  assert.deepEqual(got, { places: [], done: true, stalled: false });
  assert.equal(near.bare, true);
  await near.findBeyond();
  assert.ok(Math.abs(near.beyond - 1) < 0.01);

  const store = newStore();
  store.hide(STREET[1]); // b, the nearest
  const next = feedFor(street(), store, { radiusMi: 0.5, kinds: ["food"] });
  await next.take(10);
  await next.findBeyond();
  assert.ok(Math.abs(next.beyond - 2.5) < 0.01, "b was passed on and c is a shop, so f is next");

  const none = feedFor(street(), newStore(), { radiusMi: 5, tag: "trending" });
  await none.take(10);
  await none.findBeyond();
  assert.equal(none.beyond, 0, "nothing on this list anywhere near");
  assert.equal(none.bare, true);
});

test("the look farther out goes past any number of spots already swiped or filtered away", async () => {
  // Twenty shops just outside the circle, ten of them passed on, and one restaurant behind them all.
  const row = [...Array(20)].map((_, i) => spot(`s${i}`, 6 + i * 0.1, { kind: "shop" })).concat(spot("last", 12));
  const profiles = Object.fromEntries(row.map((p) => [p.id, gem(p)]));
  const store = newStore();
  for (const p of row.slice(0, 10)) store.hide(p);
  const source = street({ profiles, listed: row });
  const feed = feedFor(source, store, { kinds: ["food"] });
  assert.deepEqual(await feed.take(10), { places: [], done: true, stalled: false });
  await feed.findBeyond();
  assert.ok(Math.abs(feed.beyond - 12) < 0.01, `next at ${feed.beyond}`);
  assert.equal(source.calls <= 12, true, "swiped ones are not loaded again");
});

test("when loading fails nothing is lost: the next try picks up where it stopped", async () => {
  const source = street();
  const feed = feedFor(source, newStore());
  source.down = 5;
  await assert.rejects(feed.take(2), /offline/);
  source.down = 0;
  assert.deepEqual((await feed.take(2)).places.map((p) => p.id), ["b", "c"]);
  source.down = 3;
  await assert.rejects(feed.take(10), /offline/);
  assert.deepEqual((await feed.take(10)).places.map((p) => p.id), ["f", "a", "d"]);

  // One file that does not load holds back only its own spot, and that one is next in line.
  const patchy = street();
  const some = feedFor(patchy, newStore());
  patchy.down = 1;
  const first = await some.take(10);
  assert.deepEqual(first.places.map((p) => p.id), ["c", "f", "a", "d"], "b did not load, the others did");
  assert.equal(first.done, false, "the list is not over while one is missing");
  const rest = await some.take(10);
  assert.deepEqual(rest.places.map((p) => p.id), ["b"]);
  assert.equal(rest.done, true);

  // If only the look beyond the circle fails, the list still ends properly, without a distance.
  const late = street();
  const end = feedFor(late, newStore(), { radiusMi: 0.5 });
  assert.deepEqual(await end.take(10), { places: [], done: true, stalled: false });
  late.down = 9;
  await end.findBeyond();
  assert.equal(end.beyond, 0);
});

test("the row offers only lists with a checked spot within reach", () => {
  const [far] = [spot("z", 60)];
  const entries = new Map([
    ["a", { ...gem(STREET[0]), known: "Pies" }],
    ["z", { name: far.name, at: [far.lat, far.lon], opened: "2026-12-11" }],
    ["y", { name: "No point", known: "Tea" }],
  ]);
  const labels = (miles) => tagsNear(CENTER, miles, TODAY, entries).map((tag) => tag.id);
  assert.deepEqual(labels(5), ["hidden", "known"]);
  assert.deepEqual(labels(100), ["new", "hidden", "known"], "in the order of the row, not of the file");
  assert.deepEqual(labels(1), []);
  assert.deepEqual(tagsNear(CENTER, 100, TODAY, new Map()), []);
  assert.deepEqual(spotsNear("hidden", CENTER, 5, TODAY, entries).map((s) => s.id), ["a"]);
});

test("the checker holds the lists to dated, sourced, plain reasons", () => {
  const SRC = "https://news.example/reopened";
  const good = {
    name: "Moon Pies",
    at: [34.05, -118.25],
    news: { what: "Reopened", on: "2026-11-19", from: SRC },
    opened: "2026-12-11",
    hidden: "Behind the bookshop",
    sources: [SRC],
    checked: "2026-12-29",
  };
  const broken = (change) => checkProfiles({ places: { n7: { ...good, ...change } } }, { today: "2026-12-30" });
  assert.deepEqual(broken({}), []);
  assert.deepEqual(broken({ news: { what: "Turned 20", on: "2026-11", from: SRC } }), [], "a month is fine when the day is not known");
  assert.match(broken({ news: { ...good.news, what: "Reopened in 2026" } })[0], /the app adds the date/);
  assert.match(broken({ news: { ...good.news, what: "Reopened." } })[0], /no full stop/);
  assert.match(broken({ news: { ...good.news, on: "2027-01-05" } })[0], /not a future one/);
  assert.match(broken({ news: { ...good.news, on: "last week" } })[0], /day or month it happened/);
  assert.match(broken({ news: { ...good.news, from: "https://elsewhere.example/" } })[0], /must be one of the sources/);
  assert.match(broken({ news: { what: "Reopened", on: "2026-11-19" } })[0], /needs "from"/);
  assert.match(broken({ news: { ...good.news, votes: 12 } })[0], /field the app does not know: votes/);
  assert.match(broken({ news: { ...good.news, what: "Reopened with a brand new kitchen, bar and patio" } })[0], /short phrase/);
  assert.match(broken({ news: { ...good.news, what: "Voted the best pie" } })[0], /rating or a ranking/);
  assert.match(broken({ news: { ...good.news, what: "Went viral on TikTok" } })[0], /boast/);
  assert.match(broken({ news: { ...good.news, what: "Named one of the hottest restaurants" } })[0], /rating or a ranking/);
  assert.match(broken({ news: { ...good.news, what: "Made the Top Ten list" } })[0], /rating or a ranking/);
  assert.match(broken({ hidden: "The coolest bar in town" })[0], /boast/);
  assert.match(broken({ news: { ...good.news, what: "Reopened on November 19" } })[0], /the app adds the date/);
  assert.match(broken({ news: { ...good.news, what: "Reopened Nov. 19" } })[0], /the app adds the date/);
  assert.deepEqual(broken({ news: { ...good.news, what: "Moved to Mar Vista" } }), [], "Mar Vista is not a month");
  assert.match(broken({ opened: "2027-02" })[0], /not a future one/);
  assert.match(broken({ opened: "2026" })[0], /day or month it opened/);
  assert.match(broken({ since: 2025 })[0], /name different years/);
  assert.deepEqual(broken({ since: 2026 }), []);
  assert.match(broken({ hidden: "A hidden gem" })[0], /boast nobody can check/);
  assert.match(broken({ hidden: "Behind the bookshop." })[0], /no full stop/);
  assert.match(broken({ hidden: true })[0], /Hidden Gems reason/);
});

test("the lists that ship say nothing the rules do not allow", () => {
  const shipped = JSON.parse(readFileSync(new URL("../data/profiles.json", import.meta.url), "utf8"));
  const places = Object.values(shipped.places);
  assert.ok(places.some((p) => p.hidden), "Hidden Gems has spots");
  for (const p of places) {
    if (p.hidden) assert.equal(lineProblem(p.hidden), "", p.name);
    if (p.news) assert.ok(p.sources.includes(p.news.from), `${p.name}: its news has a source`);
    if (p.opened) assert.ok(dayRange(p.opened), `${p.name}: when it opened`);
  }
});
