// Reviews and the Feed on the real backend: who can read, who can write, and that no picture gets out unchecked.
// Needs the test copy: supabase start, then npm run test:cloud.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { call, sql, signUp, member, serveListings, wipe, wipeFiles, mod, JPG } from "./stack.mjs";
import { RULES } from "../review-rules.mjs";

const SPOT = { id: "n10013747446", lat: 37.777593, lon: -122.423282 }; // Klein & Epstein Parker, San Francisco
const HERE = { lat: 37.77, lon: -122.42 };
const FAR = { lat: 34.05, lon: -118.24, miles: 25 };
let server;
before(async () => {
  wipe();
  await wipeFiles();
  server = await serveListings();
});
after(() => server.close());

const jpg = () => Buffer.concat([JPG, Buffer.from(randomUUID())]); // never the same bytes twice
const mp4 = () => Buffer.concat([Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex"), Buffer.from(randomUUID())]);
const review = (more = {}) => ({ what: { place: SPOT, again: true, words: "Great room for a slow afternoon.", ...more } });
const read = (name, body, who) => call(`/rest/v1/rpc/${name}`, { body, token: who && who.token }).then((r) => r.data);
const link = async (paths, who) => {
  const got = await Promise.all(paths.map((path) => call(`/storage/v1/object/authenticated/reviews/${path}`, { method: "GET", token: who && who.token })));
  return paths.filter((_, i) => got[i].status === 200);
};

// A file goes into the folder of its review.
async function put(who, bytes, id, type = "image/jpeg") {
  const path = `${id}/${randomUUID()}.${type === "video/mp4" ? "mp4" : "jpg"}`;
  const res = await who.upload(path, bytes, type, "reviews");
  return res.status < 300 ? path : null;
}
async function photo(who, id) {
  const path = await put(who, jpg(), id);
  const got = await who.rpc("add_media", { what: { review: id, path, w: 800, h: 600 } });
  return got.error ? got : got.media.find((m) => m.path === path);
}

test("anybody can read a review, with the first name and a drawn face, and nothing to find that person with", async () => {
  const maya = await member("Maya");
  const r = await maya.rpc("save_review", review({ went: "2026-12-20" }));
  assert.equal(r.error, undefined);
  assert.deepEqual([r.again, r.words, r.went, r.feed, r.me, r.place.name, r.hearts, r.answers], [true, "Great room for a slow afternoon.", "2026-12-20", true, true, "Klein & Epstein Parker", 0, 0]);
  const out = await read("reviews", { place: SPOT.id });
  assert.deepEqual([out.n, out.again, out.reviews.length, out.more, out.mine], [1, 1, 1, false, null]);
  assert.deepEqual([out.reviews[0].who.name, out.reviews[0].who.id, out.reviews[0].who.photo, out.reviews[0].me], ["Maya", null, null, false]);
  assert.ok(!JSON.stringify(out).includes(maya.id), "the id of a person got out");
  const one = await read("review", { id: r.id });
  assert.deepEqual([one.words, one.talk], ["Great room for a slow afternoon.", []]);
  const { spots, miles } = await read("spots_reviewed", { near: HERE });
  assert.equal(miles, null, "all of them are here");
  assert.deepEqual([spots[SPOT.id].n, spots[SPOT.id].again, spots[SPOT.id].faces.length, spots[SPOT.id].photos], [1, 1, 1, []]);
  // Somebody with a profile of their own can open hers.
  const diego = await member("Diego");
  const seen = await diego.rpc("reviews", { place: SPOT.id });
  assert.equal(seen.reviews[0].who.id, maya.id);
  for (const [name, body] of [["save_review", review()], ["heart", { review: r.id, yes: true }], ["answer", { review: r.id, words: "Hi" }], ["add_media", { what: {} }], ["drop_review", { review: r.id }], ["drop_answer", { answer: 1 }], ["drop_media", { media: r.id }], ["desk_media", { media: r.id, ok: true }]]) {
    const res = await call(`/rest/v1/rpc/${name}`, { body });
    assert.ok(res.status >= 400, `${name} answered ${res.status} to somebody who isn't signed in`);
  }
  const ghost = await signUp();
  assert.equal((await ghost.rpc("save_review", review())).error, "no_profile");
});

test("one review for each spot, changed later; the words are checked", async () => {
  const ana = await member("Ana");
  const first = await ana.rpc("save_review", review());
  const second = await ana.rpc("save_review", review({ again: false, words: "Went back. Too loud now.", feed: false, id: first.id }));
  assert.equal(second.id, first.id);
  assert.deepEqual([second.again, second.words, second.changed, second.feed], [false, "Went back. Too loud now.", true, false]);
  assert.equal((await ana.rpc("hello")).reviewed[SPOT.id], first.id);
  const bad = await member("Bo");
  for (const [more, code] of [[{ again: "yes" }, "again"], [{ again: undefined }, "again"], [{ words: "Call me on 310 555 0199" }, "contact"], [{ words: "See www.example.com" }, "link"], [{ words: "x".repeat(1001) }, "too_long"], [{ place: { id: "n1", lat: 37.7, lon: -122.4 } }, "not_in_app"]]) {
    const got = await bad.rpc("save_review", review(more));
    assert.equal(got.error, code, JSON.stringify(more));
    sql(`delete from hl.acts where person = '${bad.id}'`);
  }
  // A day that hasn't been yet, or isn't a day, is left out.
  const one = await bad.rpc("save_review", review({ went: "2031-01-01" }));
  assert.equal(one.went, null);
  assert.equal((await bad.rpc("save_review", review({ went: "soon", id: one.id }))).went, null);
  // Without words it is still a yes or a no.
  assert.equal((await bad.rpc("save_review", review({ words: "", id: one.id }))).words, "");
});

test("a lot at once is slowed down, but sending the same review again on a bad connection isn't", async () => {
  const eve = await member("Eve");
  const tries = [];
  let mine = null;
  for (let i = 0; i < 12; i++) {
    const saved = await eve.rpc("save_review", review({ words: `Try ${i}.`, id: mine }));
    mine = saved.id || mine;
    tries.push(saved.error);
  }
  assert.deepEqual(tries.slice(-2), [undefined, "slow_down"]);
  assert.equal(sql(`select string_agg(what || ' ' || n, ', ' order by what) from (select what, count(*) n from hl.acts where person = '${eve.id}' and what <> 'profile' group by what) x`), "change 10, review 1");
  sql(`delete from hl.acts where person = '${eve.id}'; insert into hl.acts (person, what, at) select '${eve.id}', 'answer', now() - interval '2 hours' from generate_series(1, 150)`);
  const { id } = (await read("reviews", { place: SPOT.id })).reviews[0];
  assert.equal((await eve.rpc("answer", { review: id, words: "One more" })).error, "tomorrow");
});

test("a photo: nobody sees it before the desk has looked, also not with its address", async () => {
  const [maya, diego, boss] = [await member("Maya"), await member("Diego"), await member("Boss")];
  mod(boss);
  const r = await maya.rpc("save_review", review());
  const m = await photo(maya, r.id);
  assert.deepEqual([m.kind, m.state, m.w, m.h], ["photo", "waiting", 800, 600]);
  assert.deepEqual(await link([m.path], maya), [m.path]);
  assert.deepEqual(await link([m.path], diego), []);
  assert.deepEqual(await link([m.path]), []);
  assert.deepEqual((await read("review", { id: r.id }, diego)).media, []);
  assert.deepEqual((await read("spots_reviewed", { near: HERE })).spots[SPOT.id].photos, []);
  const desk = await boss.rpc("desk");
  const waiting = desk.media.find((x) => x.id === m.id);
  assert.deepEqual([waiting.spot, waiting.words, waiting.who.name], ["Klein & Epstein Parker", "Great room for a slow afternoon.", "Maya"]);
  assert.ok((await boss.rpc("hello")).desk.photos >= 1);
  assert.equal((await maya.rpc("desk_media", { media: m.id, ok: true })).error, "not_yours");
  assert.equal((await boss.rpc("desk_media", { media: m.id, ok: true })).error, undefined);
  assert.deepEqual(await link([m.path]), [m.path], "a checked photo is for everybody");
  assert.deepEqual((await read("spots_reviewed", { near: HERE })).spots[SPOT.id].photos, [{ by: "Maya", path: m.path }]);
  // The file can't be swapped for another one after it was checked.
  await call("/storage/v1/object/reviews", { method: "DELETE", token: maya.token, body: { prefixes: [m.path] } });
  const swap = await maya.upload(m.path, jpg(), "image/jpeg", "reviews");
  assert.ok(swap.status >= 400, "another file took the place of a checked one");
  // Down for good: the same picture doesn't come back, from anybody.
  const bytes = jpg();
  const path = await put(maya, bytes, r.id);
  const bad = (await maya.rpc("add_media", { what: { review: r.id, path } })).media.find((x) => x.path === path);
  const after = await boss.rpc("desk_media", { media: bad.id, ok: false, why: "Too revealing.", for_good: true });
  assert.ok(after.review_files.includes(path));
  assert.equal((await maya.rpc("hello")).news.filter((n) => n.kind === "media_no").length, 1);
  const own = await diego.rpc("save_review", review());
  const again = await put(diego, bytes, own.id);
  assert.equal((await diego.rpc("add_media", { what: { review: own.id, path: again } })).error, "not_this_photo");
});

test("a video needs its still; four pictures and one video are the most", async () => {
  const maya = await member("Maya");
  const r = await maya.rpc("save_review", review());
  const film = await put(maya, mp4(), r.id, "video/mp4");
  assert.ok(film);
  assert.equal((await maya.rpc("add_media", { what: { review: r.id, path: film } })).error, "no_file");
  const still = await put(maya, jpg(), r.id);
  const got = await maya.rpc("add_media", { what: { review: r.id, path: film, poster: still, w: 540, h: 960, secs: 12 } });
  assert.deepEqual([got.media[0].kind, got.media[0].poster, got.media[0].secs], ["video", still, 12]);
  const film2 = await put(maya, mp4(), r.id, "video/mp4");
  assert.equal((await maya.rpc("add_media", { what: { review: r.id, path: film2, poster: still } })).error, "one_video");
  // A photo can't be passed off as a video, or the other way around.
  const wrong = `${r.id}/${randomUUID()}.mp4`;
  if ((await maya.upload(wrong, jpg(), "image/jpeg", "reviews")).status < 300) assert.equal((await maya.rpc("add_media", { what: { review: r.id, path: wrong, poster: still } })).error, "no_file");
  // A file that a phone or a network would keep for good is refused: it has to go when it is taken down.
  const kept = `${r.id}/${randomUUID()}.jpg`;
  await call(`/storage/v1/object/reviews/${kept}`, { token: maya.token, raw: jpg(), headers: { "Content-Type": "image/jpeg", "cache-control": "public, max-age=31536000" } });
  assert.equal((await maya.rpc("add_media", { what: { review: r.id, path: kept } })).error, "no_file");
  for (let i = 0; i < 3; i++) assert.equal((await photo(maya, r.id)).state, "waiting");
  assert.equal((await photo(maya, r.id)).error, "four");
  // Somebody else's folder, somebody else's file, somebody else's review.
  const diego = await member("Diego");
  assert.equal(await put(diego, jpg(), r.id), null);
  assert.equal(await put(diego, jpg(), diego.id), null, "a file that says whose it is");
  const mine = await diego.rpc("save_review", review());
  assert.equal((await diego.rpc("add_media", { what: { review: mine.id, path: still } })).error, "no_file");
  assert.equal((await diego.rpc("add_media", { what: { review: r.id, path: await put(diego, jpg(), mine.id) } })).error, "gone");
  // Taking one away names the files to delete, and makes room.
  const gone = await maya.rpc("drop_media", { media: got.media[0].id });
  assert.deepEqual(gone.files.sort(), [film, still].sort());
  assert.equal(gone.media.length, 3);
  assert.equal((await diego.rpc("drop_media", { media: gone.media[0].id })).error, "gone");
  // Deleting the review names every file.
  const all = await maya.rpc("drop_review", { review: r.id });
  assert.equal(all.files.length, 3);
  assert.equal((await maya.rpc("review", { id: r.id })).error, "gone");
});

test("too many loose files, and a folder that fills up", async () => {
  const maya = await member("Maya");
  const { id } = await maya.rpc("save_review", review());
  let made = 0;
  for (let i = 0; i < 14; i++) if (await put(maya, jpg(), id)) made += 1;
  assert.equal(made, 12);
  const diego = await member("Diego");
  const his = await diego.rpc("save_review", review());
  assert.deepEqual([his.room, his.room_video], [true, true]);
  sql("update hl.settings set value = '3000' where key = 'room';");
  try {
    assert.equal(await put(diego, jpg(), his.id), null, "a full store took another photo");
    assert.equal((await diego.rpc("save_review", review({ id: his.id }))).room, false);
  } finally {
    sql("update hl.settings set value = '1000000000' where key = 'room';");
  }
});

test("the feed: near, by kind, by spot, older ones, and nothing that is only a thumb", async () => {
  sql("delete from hl.reviews");
  const people = [];
  for (let i = 0; i < 4; i++) people.push(await member(["Ana", "Ben", "Cleo", "Dan"][i]));
  const ids = [];
  for (const [i, who] of people.entries()) ids.push((await who.rpc("save_review", review({ words: i === 3 ? "" : `Visit ${i}` }))).id);
  assert.ok(ids.every(Boolean));
  assert.equal((await people[2].rpc("save_review", review({ words: "Only at the spot", feed: false, id: ids[2] }))).error, undefined);
  const near = await read("feed", { want: { near: { ...HERE, miles: 25 } } });
  assert.deepEqual(near.feed.map((x) => x.words), ["Visit 1", "Visit 0"]);
  assert.ok(near.feed[0].dist < 2);
  assert.deepEqual((await read("feed", { want: { near: FAR } })).feed, []);
  const kind = near.feed[0].place.group;
  assert.equal((await read("feed", { want: { groups: [kind] } })).feed.length, 2);
  assert.equal((await read("feed", { want: { groups: ["pet"] } })).feed.length, 0);
  assert.equal((await read("feed", { want: { places: [SPOT.id] } })).feed.length, 2);
  assert.equal((await read("feed", { want: { places: [] } })).feed.length, 2);
  assert.equal((await read("feed", { want: { places: ["n1"] } })).feed.length, 0);
  assert.deepEqual((await read("feed", { before: near.feed[0].at })).feed.map((x) => x.words), ["Visit 0"]);
  // At the spot all four count.
  assert.equal((await read("reviews", { place: SPOT.id })).n, 4);
  // 15 at a time.
  sql(`insert into hl.places (id, name, lat, lon, grp, label) select 'n9' || g, 'Spot ' || g, 37.77, -122.42, 'eat', 'Restaurant' from generate_series(1, 20) g on conflict do nothing; insert into hl.reviews (person, place, again, words, made_at) select '${people[0].id}', 'n9' || g, true, 'Old ' || g, now() - g * interval '1 day' from generate_series(1, 20) g;`);
  const page = await read("feed", { want: {} });
  assert.deepEqual([page.feed.length, page.more], [15, true]);
  const next = await read("feed", { want: {}, before: page.feed[14].at });
  assert.deepEqual([next.feed.length, next.more], [7, false]);
  assert.equal(new Set([...page.feed, ...next.feed].map((x) => x.id)).size, 22);
  // The cards get the nearest 500 spots, and hear how far those reach.
  sql(`insert into hl.places (id, name, lat, lon, grp, label) select 'n8' || g, 'Far ' || g, 37.9 + g * 0.0005, -122.42, 'eat', 'Restaurant' from generate_series(1, 520) g on conflict do nothing; insert into hl.reviews (person, place, again) select '${people[0].id}', 'n8' || g, true from generate_series(1, 520) g;`);
  const cards = await read("spots_reviewed", { near: HERE });
  assert.equal(Object.keys(cards.spots).length, 500);
  assert.ok(cards.spots[SPOT.id] && cards.spots.n81 && !cards.spots.n8520);
  assert.ok(cards.miles > 20 && cards.miles < 30, String(cards.miles));
  sql("delete from hl.reviews where place like 'n8%'; delete from hl.places where id like 'n8%'");
});

test("hearts and answers, and one line of news for each review", async () => {
  sql("delete from hl.reviews");
  const [maya, diego, noor] = [await member("Maya"), await member("Diego"), await member("Noor")];
  const r = await maya.rpc("save_review", review());
  assert.deepEqual(await diego.rpc("heart", { review: r.id, yes: true }), { hearts: 1, hearted: true });
  assert.deepEqual(await diego.rpc("heart", { review: r.id, yes: true }), { hearts: 1, hearted: true });
  assert.deepEqual(await noor.rpc("heart", { review: r.id, yes: true }), { hearts: 2, hearted: true });
  let news = (await maya.rpc("hello")).news;
  assert.deepEqual(news.map((n) => [n.kind, n.why, n.who.name, n.review, n.title]), [["heart", "2", "Noor", r.id, "Klein & Epstein Parker"]]);
  assert.deepEqual(await noor.rpc("heart", { review: r.id, yes: false }), { hearts: 1, hearted: false });
  const said = await diego.rpc("answer", { review: r.id, words: "What did you order?" });
  assert.deepEqual(said.talk.map((a) => [a.words, a.who.name, a.me]), [["What did you order?", "Diego", true]]);
  await noor.rpc("answer", { review: r.id, words: "The toast is good." });
  assert.equal((await noor.rpc("answer", { review: r.id, words: "Write me: noor@example.com" })).error, "contact");
  assert.equal((await noor.rpc("answer", { review: r.id, words: "  " })).error, "empty");
  assert.deepEqual((await diego.rpc("hello")).news.map((n) => n.kind), ["answer_too"]);
  news = (await maya.rpc("hello")).news;
  assert.deepEqual(news.map((n) => n.kind).sort(), ["answer", "heart"]);
  // Reading one tab's news leaves the other's alone.
  await maya.rpc("news_read", { ids: [news.find((n) => n.kind === "heart").id] });
  assert.deepEqual((await maya.rpc("hello")).news.map((n) => [n.kind, n.read]).sort(), [["answer", false], ["heart", true]]);
  await maya.rpc("news_read");
  assert.ok((await maya.rpc("hello")).news.every((n) => n.read));
  const card = (await read("reviews", { place: SPOT.id })).reviews[0];
  assert.deepEqual([card.answers, card.last.length, card.last[0].words, card.hearts], [2, 2, "What did you order?", 1]);
  assert.ok(!JSON.stringify(card).includes(diego.id));
  // Take back: my own, or one below my review. Nobody else's.
  const [first, second] = said.talk.concat((await diego.rpc("review", { id: r.id })).talk.slice(1));
  assert.equal((await noor.rpc("drop_answer", { answer: first.id })).error, "gone");
  assert.equal((await maya.rpc("drop_answer", { answer: second.id })).talk.length, 1);
  assert.equal((await diego.rpc("drop_answer", { answer: first.id })).talk.length, 0);
});

test("a block hides both from each other, also here", async () => {
  sql("delete from hl.reviews");
  const [maya, diego] = [await member("Maya"), await member("Diego")];
  const r = await maya.rpc("save_review", review());
  await diego.rpc("save_review", review({ words: "I was there too." }));
  await diego.rpc("answer", { review: r.id, words: "Hello there" });
  await maya.rpc("block_person", { who: diego.id });
  assert.equal((await diego.rpc("review", { id: r.id })).error, "gone");
  assert.equal((await diego.rpc("heart", { review: r.id, yes: true })).error, "gone");
  assert.equal((await diego.rpc("answer", { review: r.id, words: "Hello?" })).error, "gone");
  const hers = await maya.rpc("reviews", { place: SPOT.id });
  assert.deepEqual([hers.n, hers.reviews[0].answers], [1, 0]);
  assert.deepEqual((await maya.rpc("feed", { want: {} })).feed.map((x) => x.who.name), ["Maya"]);
  assert.equal((await maya.rpc("spots_reviewed", { near: HERE })).spots[SPOT.id].n, 1);
});

test("reports: what is worst disappears at once, and the desk decides", async () => {
  sql("delete from hl.reviews");
  const [maya, diego, boss] = [await member("Maya"), await member("Diego"), await member("Boss")];
  mod(boss);
  const r = await maya.rpc("save_review", review());
  const m = await photo(maya, r.id);
  await boss.rpc("desk_media", { media: m.id, ok: true });
  const a = (await maya.rpc("answer", { review: r.id, words: "Come by on Sunday." })).talk[0];
  const about = (kind, id, why) => diego.rpc("report", { about: { kind, id: String(id), why, words: "" } });
  assert.deepEqual(await about("media", m.path, "private"), { thanks: true });
  assert.deepEqual(await link([m.path]), [], "a reported photo stayed up");
  const find = async (kind) => (await boss.rpc("desk")).reports.find((x) => x.kind === kind);
  await boss.rpc("desk_report", { report: (await find("media")).id, what: "nothing" });
  assert.deepEqual(await link([m.path]), [m.path], "fine after all: it comes back");
  await about("answer", a.id, "sexual");
  assert.equal((await read("review", { id: r.id })).talk.length, 0);
  await boss.rpc("desk_report", { report: (await find("answer")).id, what: "nothing" });
  assert.equal((await read("review", { id: r.id })).talk.length, 1);
  assert.equal((await maya.rpc("report", { about: { kind: "review", id: r.id, why: "rude" } })).error, "gone", "nobody reports themselves");
  await about("review", r.id, "made_up");
  assert.equal((await read("review", { id: r.id })).words, "Great room for a slow afternoon.", "made up: stays until the desk has looked");
  const rep = await find("review");
  assert.deepEqual([rep.copy.spot, rep.copy.media[0].path, rep.about.name], ["Klein & Epstein Parker", m.path, "Maya"]);
  await boss.rpc("desk_report", { report: rep.id, what: "take_down" });
  assert.equal((await read("review", { id: r.id })).message, "gone");
  assert.deepEqual(await link([m.path]), []);
  const mine = await maya.rpc("review", { id: r.id });
  assert.equal(mine.gone, true, "the writer still sees it, and that it was taken down");
  assert.equal((await maya.rpc("save_review", review({ words: "Again!", id: r.id }))).error, "taken_down");
  assert.ok((await maya.rpc("hello")).news.some((n) => n.kind === "review_no" && n.title === "Klein & Epstein Parker"));
  assert.ok((await boss.rpc("desk")).review_files.includes(m.path));
});

test("closing HowLocal closes this too, and a deleted account leaves nothing behind", async () => {
  sql("delete from hl.reviews");
  const [maya, diego, boss] = [await member("Maya"), await member("Diego"), await member("Boss")];
  mod(boss);
  const r = await maya.rpc("save_review", review());
  const m = await photo(maya, r.id);
  await boss.rpc("desk_media", { media: m.id, ok: true });
  await diego.rpc("answer", { review: r.id, words: "Thanks for this." });
  await boss.rpc("desk_switch", { open: false });
  assert.equal((await read("feed", { want: {} })).open, false);
  assert.deepEqual(await read("spots_reviewed", { near: HERE }), { spots: {}, miles: null });
  assert.equal((await read("reviews", { place: SPOT.id })).open, false);
  assert.equal((await maya.rpc("save_review", review())).error, "closed");
  assert.equal((await diego.rpc("answer", { review: r.id, words: "More" })).error, "closed");
  await boss.rpc("desk_switch", { open: true });
  assert.deepEqual(await diego.rpc("delete_account"), { deleted: true });
  assert.equal((await read("review", { id: r.id })).talk.length, 0);
  // Paused: out of sight, and back when the desk says so.
  await boss.rpc("desk_person", { who: maya.id, what: "pause" });
  assert.equal((await read("review", { id: r.id })).message, "gone");
  assert.deepEqual(await link([m.path]), []);
  await boss.rpc("desk_person", { who: maya.id, what: "unpause" });
  assert.equal((await read("review", { id: r.id })).words, "Great room for a slow afternoon.");
  await maya.rpc("delete_account");
  assert.equal((await read("review", { id: r.id })).message, "gone");
  assert.ok((await boss.rpc("desk")).review_files.includes(m.path), "a file nobody owns any more is on the list to delete");
  assert.equal(sql("select count(*) from hl.media"), "0");
});

/* ---------- the rules that the practice copy follows too (tests/review-rules.mjs) ---------- */

const same = new Map(); // the same mark, the same bytes
const bytes = (mark, make) => same.get(mark) || same.set(mark, make()).get(mark);
const crew = {
  member,
  spot: SPOT,
  nobody: { rpc: (name, body) => call(`/rest/v1/rpc/${name}`, { body }).then(({ status, data }) => (data && data.refused ? { error: data.refused } : status < 300 ? data : { error: data.message })) },
  desk: async () => {
    const who = await member("Boss");
    mod(who);
    return who;
  },
  file: (mark = randomUUID()) => bytes(mark, jpg),
  film: (mark = randomUUID()) => bytes(mark, mp4),
  put: (who, file, review) => put(who, file, review, file.includes("ftyp") ? "video/mp4" : "image/jpeg"),
  profile: async (who, file) => {
    const path = `${who.id}/${randomUUID()}.jpg`;
    assert.ok((await who.upload(path, file)).status < 300);
    return (await who.rpc("add_photo", { path })).error || path;
  },
  opens: async (who, path, where = "reviews") => (await call(`/storage/v1/object/authenticated/${where}/${path}`, { method: "GET", token: who && who.token })).status === 200,
  drop: (who, prefixes, where) => call(`/storage/v1/object/${where}`, { method: "DELETE", token: who.token, body: { prefixes } }),
};
for (const [name, rule] of Object.entries(RULES)) {
  test(`also here: ${name}`, async () => {
    sql("delete from hl.reviews; delete from hl.shut; delete from hl.reports; delete from hl.letters; delete from hl.moderators; delete from hl.bad_files;");
    await rule(crew);
  });
}
