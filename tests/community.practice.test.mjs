// The practice copy of the backend has to behave like the real one: the scenarios are those of
// tests/cloud/meetups.cloud.mjs, and the names, limits and answers are compared with the SQL itself.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Practice, seed, CALLS, TEST_WORDS } from "../js/community/practice.js";
import { Cloud } from "../js/community/cloud.js";
import { safeStorage } from "../js/store.js";
import { DAY, HERE, HOUR, LISTED, MINUTE, SPOT, jpg, put, refused, world } from "./practice-world.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
// The backend as it is once both files ran: a function that the second one writes again counts as written there.
const SECOND = read("supabase/migrations/20261230120000_reviews.sql").replaceAll("create or replace function", "create function");
const SQL = [...SECOND.matchAll(/^create function ([\w.]+)\(/gm)].reduce((sql, [, name]) => {
  const start = sql.indexOf(`create function ${name}(`);
  if (start < 0) return sql;
  return sql.slice(0, start) + sql.slice(sql.indexOf("\nend $$;", start) + 8);
}, read("supabase/migrations/20261230110000_meetups.sql")) + SECOND;
const CODE = read("js/community/practice.js") + read("js/community/practice-reviews.js");
const SAMPLES = JSON.parse(read("data/sample-places.json"));
/* ---------- the same as the SQL ---------- */

// The body of one function in the migration.
function sqlOf(name) {
  const start = SQL.indexOf(`create function ${name}(`);
  assert.ok(start >= 0, name);
  const next = SQL.indexOf("\ncreate ", start + 10);
  return SQL.slice(start, next < 0 ? undefined : next).replace(/--.*$/gm, ""); // without its comments
}
// The keys of every jsonb_build_object in a piece of SQL, in the order they are written.
function builds(sql) {
  return [...sql.matchAll(/jsonb_build_object\(/g)].map((found) => {
    const parts = [""];
    let [depth, quoted] = [1, false];
    for (let i = found.index + found[0].length; depth > 0; i++) {
      const c = sql[i];
      if (c === "'") quoted = !quoted;
      if (!quoted && c === "(") depth += 1;
      if (!quoted && c === ")") depth -= 1;
      if (!quoted && depth === 1 && c === ",") parts.push("");
      else if (depth > 0) parts[parts.length - 1] += c;
    }
    return parts.filter((_, i) => i % 2 === 0).map((key) => key.trim().slice(1, -1));
  });
}
const same = (answer, ...keys) => assert.deepEqual(Object.keys(answer).sort(), keys.flat().sort());

test("every function, every refusal and every limit of the backend is here", () => {
  const list = [...SQL.matchAll(/p\.proname in \(([^)]+)\) loop/g)].flatMap((m) => m[1].match(/\w+/g));
  assert.deepEqual([...CALLS].sort(), [...new Set(list)].sort());

  const theirs = new Set([...SQL.matchAll(/hl\.fail\('(\w+)'\)|refused := '(\w+)'/g)].map((m) => m[1] || m[2]));
  const ours = new Set([...CODE.matchAll(/fail\("(\w+)"\)/g)].map((m) => m[1]));
  for (const extra of ["email", "code", "photo", "server", "look"]) ours.delete(extra); // from signing in and the file store
  assert.deepEqual([...ours].sort(), [...theirs].sort());

  const acts = (text, re) => [...text.matchAll(re)].map((m) => m.slice(1).join(" ")).sort();
  assert.deepEqual(acts(CODE, /countAct\(x, "(\w+)", (\d+), (\d+)\)/g), acts(SQL, /count_act\('(\w+)', (\d+), (\d+)\)/g));

  const known = (word, end) => SQL.includes(`('${createHash("sha256").update(word).digest("hex").slice(0, 20)}'${end}`);
  for (const word of TEST_WORDS.hard) assert.ok(known(word, ")"), word);
  for (const word of TEST_WORDS.careful) assert.ok(known(word, ", false)"), word);
});

test("the answers have the same fields as the backend's", async () => {
  const { app, member, signUp, plan, nobody } = world();
  const [ana, ben, cy, desk] = [await member("Ana"), await member("Ben"), await member("Cy"), await member("Desk")];
  app.putAtDesk(desk.id);
  const [face] = builds(sqlOf("hl.face"));
  const [card, spot] = builds(sqlOf("hl.card"));
  const [meetup, waiting] = builds(sqlOf("public.meetup"));

  const m = await ana.rpc("plan_meetup", plan({ ask: true }));
  same(m, card, meetup);
  same(m.place, spot);
  same(m.people[0], face);
  await ben.rpc("join_meetup", { meetup: m.id });
  same((await ana.rpc("meetup", { id: m.id })).waiting[0], face, waiting);
  await ana.rpc("answer_ask", { meetup: m.id, who: ben.id, yes: true });
  same((await nobody.rpc("meetup", { id: m.id })), card, meetup);
  const list = await nobody.rpc("meetups", {});
  same(list, builds(sqlOf("public.meetups"))[0]);
  same(list.meetups[0], card, "dist");
  assert.equal(list.meetups[0].dist, null);

  const [line, said] = builds(sqlOf("public.talk"));
  const talk = await ben.rpc("say", { meetup: m.id, words: "hello" });
  same(talk, said);
  same(talk.talk[0], line);
  same(talk.talk[0].who, face);

  const [none, all, me, news, counts] = builds(sqlOf("public.hello"));
  await put(ben);
  const hello = await ben.rpc("hello");
  same(hello, all);
  same(await (await signUp()).rpc("hello"), none);
  same(hello.person, me);
  same(hello.person.photos[0], builds(sqlOf("hl.my_photos"))[0]);
  same(hello.news[0], news);
  same((await desk.rpc("hello")).desk, counts);

  const [profile] = builds(sqlOf("public.person"));
  same(await cy.rpc("person", { who: ben.id }), profile);
  await cy.rpc("block_person", { who: ana.id });
  same((await cy.rpc("blocked_people"))[0], builds(sqlOf("public.blocked_people"))[0]);

  await cy.rpc("report", { about: { kind: "person", id: ben.id, why: "rude" } });
  await cy.rpc("write_to_desk", { letter: { kind: "question", words: "Hello there" } });
  const [tables, photo, media, report, about, letter] = builds(sqlOf("public.desk"));
  const wrote = await ben.rpc("save_review", { what: { place: SPOT, again: true, words: "Good room." } });
  await ben.rpc("add_media", { what: { review: wrote.id, path: await ben.view.upload(jpg("a plate"), "reviews", wrote.id), w: 4, h: 3 } });
  const seen = await desk.rpc("desk");
  same(seen, tables);
  same(seen.photos[0], photo);
  same(seen.media[0], media);
  same(seen.reports[0], report);
  same(seen.reports[0].about, face, about);
  same(seen.letters[0], letter);
  const [who] = await desk.rpc("desk_find", { name: "be" });
  const [barred, foundOne] = builds(sqlOf("public.desk_find"));
  same(who, face, foundOne);
  assert.deepEqual([who.id, who.photos.length], [ben.id, 1]);
  // the copy in a report has the columns of the table
  const columns = (table) => SQL.slice(SQL.indexOf(`create table hl.${table} (`)).split("\n);")[0].split("\n").slice(1).map((l) => (l.match(/^ {2}(\w+) \w/) || [])[1]).filter((c) => c && !["primary", "check"].includes(c));
  same(seen.reports[0].copy, columns("people").filter((c) => !["rules", "adult_at"].includes(c)), "photos");
  await cy.rpc("report", { about: { kind: "meetup", id: m.id, why: "fake" } });
  await ana.rpc("report", { about: { kind: "talk", id: talk.talk[0].id, why: "rude" } });
  await desk.rpc("desk_photo", { photo: seen.photos[0].id, ok: true });
  await cy.rpc("report", { about: { kind: "photo", id: hello.person.photos[0].path, why: "fake" } });
  const copies = (await desk.rpc("desk")).reports;
  const copy = (kind) => copies.find((r) => r.kind === kind).copy;
  same(copy("meetup"), columns("meetups"), "spot");
  same(copy("talk"), columns("talk"), "around");
  same(copy("photo"), columns("photos"));
});

test("the answers about reviews have the same fields too", async () => {
  const { app, member, nobody } = world();
  const [ana, ben, desk] = [await member("Ana"), await member("Ben"), await member("Desk")];
  app.putAtDesk(desk.id);
  const [card, spot, ...more] = builds(sqlOf("hl.review_card"));
  const wrote = await ana.rpc("save_review", { what: { place: SPOT, again: true, words: "Good room." } });
  same(wrote, card, "room", "room_video");
  same(wrote.place, spot);
  const { media } = await ana.rpc("add_media", { what: { review: wrote.id, path: await ana.view.upload(jpg("a plate"), "reviews", wrote.id), w: 4, h: 3 } });
  assert.ok(more.some((keys) => JSON.stringify([...keys].sort()) === JSON.stringify(Object.keys(media[0]).sort())), JSON.stringify(Object.keys(media[0])));
  await desk.rpc("desk_media", { media: media[0].id, ok: true });
  await ben.rpc("answer", { review: wrote.id, words: "What did you have?" });

  const [closed, answer, about, picture] = builds(sqlOf("public.spots_reviewed"));
  const cards = await nobody.rpc("spots_reviewed", { near: SPOT });
  same(cards, answer);
  assert.deepEqual(closed, answer);
  same(cards.spots[SPOT.id], about);
  same(cards.spots[SPOT.id].photos[0], picture);
  const [none, page] = builds(sqlOf("public.reviews"));
  assert.deepEqual([...none].sort(), [...page].sort());
  same(await nobody.rpc("reviews", { place: SPOT.id }), page);
  same(await nobody.rpc("feed", { want: {} }), builds(sqlOf("public.feed"))[0]);
  const [row, place, file] = builds(sqlOf("public.desk_reviews")).filter((keys) => keys.length > 1);
  const [found] = await desk.rpc("desk_reviews", { name: "ana" });
  same(found, row);
  same(found.place, place);
  same(found.media[0], file);
});

test("the practice copy has the same methods as the real line to the backend", () => {
  const methods = (C) => Object.getOwnPropertyNames(C.prototype).filter((name) => name !== "constructor" && name !== "on");
  for (const name of methods(Cloud)) assert.ok(methods(Practice).includes(name), name);
  const app = new Practice();
  assert.deepEqual([app.practice, app.on, app.session], [true, true, null]);
});

/* ---------- signing in ---------- */

test("signing in: an address, the practice code, and remembered on the phone", async () => {
  const kept = new Map();
  const storage = safeStorage({ setItem: (k, v) => kept.set(k, v), getItem: (k) => kept.get(k) ?? null, removeItem: (k) => kept.delete(k) });
  const app = new Practice({ storage });
  const heard = [];
  app.onChange((s) => heard.push(s && s.email));
  assert.equal(app.session, null);
  await refused(app.sendCode("not an address"), "email");
  await app.sendCode("Jo@Example.test");
  await refused(app.checkCode("jo@example.test", "000000"), "code");
  await refused(app.rpc("hello"), "sign_in");
  await refused(app.upload(jpg()), "sign_in");
  const session = await app.checkCode("jo@example.test", "123456");
  assert.equal(session.email, "jo@example.test");
  await app.rpc("save_profile", { profile: { name: "Jo", born: "1990-01-01", rules: true } });
  const path = await app.upload(jpg());
  assert.match(path, new RegExp(`^${session.id}/[0-9a-f-]{36}\\.jpg$`));
  const again = new Practice({ storage });
  assert.deepEqual(again.session, session);
  assert.equal((await again.rpc("hello")).person.name, "Jo");
  assert.match(await again.photo(path), /^data:image\/jpeg;base64,/);
  await again.signOut();
  assert.equal(new Practice({ storage }).session, null);
  assert.equal((await again.checkCode("JO@example.test", "123456")).id, session.id);
  assert.deepEqual(heard, ["jo@example.test"]);
});

test("a full phone drops the pictures from its storage before it drops the plans", async () => {
  const kept = new Map();
  const size = () => [...kept.values()].join("").length;
  const storage = safeStorage({
    setItem: (k, v) => { if (size() - (kept.get(k) || "").length + v.length > 9000) throw new Error("full"); kept.set(k, v); },
    getItem: (k) => kept.get(k) ?? null, removeItem: (k) => kept.delete(k),
  });
  const app = new Practice({ storage });
  await app.checkCode("jo@example.test", "123456");
  await app.rpc("save_profile", { profile: { name: "Jo", born: "1990-01-01", rules: true } });
  const path = await app.upload(jpg("x".repeat(6200)));
  for (let i = 0; i < 6; i++) await app.rpc("save_profile", { profile: { name: "Jo", line: `Line ${i} ${"word ".repeat(12)}` } });
  assert.ok(await app.photo(path));
  assert.match((await new Practice({ storage }).rpc("hello")).person.line, /^Line 5/);
});

/* ---------- the scenarios of tests/cloud/meetups.cloud.mjs ---------- */

test("without signing in: the plans, no names, and nothing else", async () => {
  const { member, plan, nobody } = world();
  const maya = await member("Maya");
  const made = await maya.rpc("plan_meetup", plan());
  const open = await nobody.rpc("meetups", { near: HERE });
  const card = open.meetups.find((m) => m.id === made.id);
  assert.deepEqual([card.title, card.people, card.in, card.more, card.place.name], ["Coffee, then shops", [], 1, 1, LISTED.name]);
  assert.ok(card.dist < 2);
  const one = await nobody.rpc("meetup", { id: made.id });
  assert.deepEqual([one.note, one.planner, one.people.length, one.talk], ["", null, 0, false]);
  assert.ok(!JSON.stringify([open, one]).includes("Maya"), "a name got out");
  for (const name of CALLS.filter((n) => !["meetups", "meetup", "write_to_desk", "spots_reviewed", "reviews", "feed", "review"].includes(n))) {
    assert.equal((await nobody.rpc(name, {})).error, "sign_in", name);
  }
});

test("a profile: adults only, a real first name, no contact details, no ugly words", async () => {
  const { signUp, member, clock, db } = world();
  const kid = await signUp("kid@example.test");
  const seventeen = new Date(clock.t - 17.9 * 365.25 * DAY).toISOString().slice(0, 10);
  assert.deepEqual(await kid.rpc("save_profile", { profile: { name: "Kid", born: seventeen, rules: true } }), { young: true });
  assert.ok(!JSON.stringify(db()).includes("kid@"), "an under-18 email was kept");
  assert.ok(!JSON.stringify(db()).includes(seventeen));
  assert.equal((await kid.rpc("hello")).person, null);
  assert.equal((await kid.rpc("save_profile", { profile: { name: "Kid", born: "1980-01-01", rules: true } })).error, "sign_in");

  const joe = await signUp();
  const tryIt = async (more) => (await joe.rpc("save_profile", { profile: { name: "Joe", town: "Los Angeles", born: "1980-01-01", rules: true, ...more } })).error;
  for (const [more, code] of [
    [{ rules: false }, "rules"], [{ born: "" }, "born"], [{ born: "1990-02-31" }, "born"], [{ born: "2090-01-01" }, "born"], [{ name: "" }, "empty"],
    [{ name: "J0e" }, "name"], [{ name: "..." }, "name"], [{ town: "90012" }, "town"], [{ line: "call me 310 555 0142" }, "contact"], [{ line: "joe@example.com" }, "contact"],
    [{ line: "joe@example.travel" }, "contact"], [{ line: "look at www.example.org" }, "link"], [{ line: "s3nd nud3s" }, "words"], [{ line: "only fans" }, "words"],
    [{ line: "x".repeat(91) }, "too_long"], [{ face: "f99" }, "face"],
  ]) assert.equal(await tryIt(more), code, JSON.stringify(more)); // more than ten: a refusal doesn't use up a try
  const ok = await joe.rpc("save_profile", { profile: { name: "  José  ", town: "East L.A.", line: "Records first,\nthen tacos", face: "f07", born: "1980-01-01", rules: true, step: 3 } });
  assert.deepEqual([ok.person.name, ok.person.town, ok.person.line, ok.person.step, ok.person.face], ["José", "East L.A.", "Records first, then tacos", 3, "f07"]);
  assert.ok(!JSON.stringify(db()).includes("1980"), "the birth date was stored");
  assert.equal((await joe.rpc("save_profile", { profile: { name: "Joey", town: "L.A." } })).person.name, "Joey");
  assert.equal((await joe.rpc("hello", { step: 5 })).person.step, 5);
  assert.equal((await joe.rpc("hello", { step: 9 })).person.step, 5);

  // eighteen today is old enough, eighteen tomorrow is not
  const today = new Date(clock.t).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const tomorrow = new Date(clock.t + DAY).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const ago = (day) => `${Number(day.slice(0, 4)) - 18}${day.slice(4)}`;
  if (!today.endsWith("02-29") && !tomorrow.endsWith("02-29")) {
    await member("Birthday", { born: ago(today) });
    assert.deepEqual(await (await signUp()).rpc("save_profile", { profile: { name: "Almost", born: ago(tomorrow), rules: true } }), { young: true });
  }
});

test("photos: three, your own folder, seen by others only once checked", async () => {
  const { app, member, nobody } = world();
  const [ana, ben, desk] = [await member("Ana"), await member("Ben"), await member("Desk")];
  app.putAtDesk(desk.id);
  await refused(ana.view.upload(new Blob(["<script>"], { type: "text/html" })), "photo");
  await refused(ana.view.upload(jpg("x".repeat(1600000))), "photo");
  const paths = [];
  for (const n of [1, 2, 3, 4]) paths.push(await ana.view.upload(jpg(`photo ${n}`)));
  assert.equal((await ben.rpc("add_photo", { path: paths[0] })).error, "no_file");
  assert.equal((await ana.rpc("add_photo", { path: `${ana.id}/${randomUUID()}.jpg` })).error, "no_file");
  for (const path of paths.slice(0, 3)) assert.ok(Array.isArray(await ana.rpc("add_photo", { path })));
  assert.equal((await ana.rpc("add_photo", { path: paths[3] })).error, "three");

  const sees = async (who, path) => !!(await who.view.photo(path));
  assert.equal(await sees(ana, paths[0]), true);
  assert.equal(await sees(ben, paths[0]), false, "an unchecked photo was shown");
  assert.equal(await sees(desk, paths[0]), true);
  assert.deepEqual((await ben.rpc("person", { who: ana.id })).photos, []);
  assert.equal((await ben.rpc("desk")).error, "not_yours");
  assert.equal((await ben.rpc("desk_photo", { photo: randomUUID(), ok: true })).error, "not_yours");
  const list = await desk.rpc("desk");
  assert.equal(list.photos.length, 3);
  const id = (path) => list.photos.find((p) => p.path === path).id;
  await desk.rpc("desk_photo", { photo: id(paths[0]), ok: true });
  await desk.rpc("desk_photo", { photo: id(paths[1]), ok: false, why: "Only photos of you, please." });
  assert.deepEqual([await sees(ben, paths[0]), await sees(ben, paths[1]), await sees(nobody, paths[0])], [true, false, false]);
  assert.deepEqual((await ben.rpc("person", { who: ana.id })).photos, [paths[0]]);
  const me = await ana.rpc("hello");
  assert.deepEqual(me.person.photos.map((p) => p.state), ["ok", "no", "waiting"]);
  assert.deepEqual([me.news[0].kind, me.news[0].why], ["photo_no", "Only photos of you, please."]);
  await ben.view.dropFiles([paths[0]]);
  assert.equal(await sees(ana, paths[0]), true, "deleted somebody else's photo");
  // the main one
  const ids = me.person.photos.map((p) => p.id);
  assert.deepEqual((await ana.rpc("first_photo", { photo: ids[2] })).map((p) => p.id), [ids[2], ids[0], ids[1]]);
  assert.equal((await ben.rpc("first_photo", { photo: ids[0] })).length, 0);
  assert.equal((await ben.rpc("drop_photo", { photo: ids[0] })).length, 0);
  assert.equal((await ana.rpc("drop_photo", { photo: ids[1] })).length, 2);
  // a block hides photos
  await ana.rpc("block_person", { who: ben.id });
  assert.equal(await sees(ben, paths[0]), false, "a blocked person still saw the photo");
  assert.equal((await ben.rpc("person", { who: ana.id })).error, "gone");
  assert.equal((await ana.rpc("person", { who: ben.id })).blocked, true);
  await ana.view.dropFiles([paths[0]]);
  assert.equal(await sees(ana, paths[0]), false);
  assert.deepEqual((await ana.view.myFiles()).sort(), paths.slice(1).sort());
  for (let i = 0; i < 9; i++) await ana.view.upload(jpg());
  await refused(ana.view.upload(jpg()), "server"); // twelve files at most
});

test("a plan: only at a spot in the app, at a sensible time, three at most", async () => {
  const { app, member, plan, soon, clock } = world();
  const lee = await member("Lee");
  const no = async (more) => (await lee.rpc("plan_meetup", plan(more))).error;
  for (const [more, code] of [
    [{ place: { ...SPOT, id: "n999999999999" } }, "not_in_app"], [{ place: { id: "home", lat: 34, lon: -118 } }, "not_in_app"],
    [{ place: { ...SPOT, lat: 40.7, lon: -74 } }, "not_in_app"], [{ place: null }, "not_in_app"],
    [{ at: new Date(clock.t).toISOString() }, "too_soon"], [{ at: "soon" }, "when"], [{ at: soon(60) }, "too_far"], [{ at: soon(3, 3) }, "hours"], [{ at: soon(3, 23) }, "hours"],
    [{ size: 9 }, "size"], [{ size: 1 }, "size"], [{ title: "" }, "empty"], [{ title: "text 3105550142 for the address" }, "contact"], [{ note: "https://evil.example/x" }, "link"],
  ]) assert.equal(await no(more), code, JSON.stringify(more));
  const spoof = await lee.rpc("plan_meetup", plan({ place: { ...SPOT, name: "My house", addr: "1 Home Street" } }));
  assert.deepEqual([spoof.place.name, spoof.place.addr, spoof.me, spoof.talk], [LISTED.name, LISTED.addr, "planner", true]);
  assert.equal((await lee.rpc("plan_meetup", plan({ size: 2, ask: false }))).ask, true, "one on one always asks");
  const third = await lee.rpc("plan_meetup", plan({ at: soon(4, 22) }));
  assert.equal((await lee.rpc("plan_meetup", plan({ at: soon(4, 22) }))).id, third.id, "the same plan went up twice");
  assert.equal(await no({ at: soon(5) }), "three_plans");
  assert.equal((await lee.rpc("hello")).mine.length, 3);
  assert.equal(app.db.acts.filter((a) => a.what === "plan").length, 3, "a refused plan used up a try");

  // the listings can't be reached, and a copy without any listings
  const down = world({ places: async () => { throw new Error("no connection"); } });
  assert.equal((await (await down.member("Lee")).rpc("plan_meetup", down.plan())).error, "listing_check");
  const loose = world({ places: null });
  const kim = await loose.member("Kim");
  const made = await kim.rpc("plan_meetup", loose.plan({ place: { ...LISTED, id: "sample-4" } }));
  assert.deepEqual([made.place.id, made.place.name, made.place.group], ["sample-4", LISTED.name, "eat"]);
  assert.equal((await kim.rpc("plan_meetup", loose.plan({ place: { ...LISTED, id: "home" } }))).error, "not_in_app");
});

test("a group: join, talk, leave, and no more chairs than there are", async () => {
  const { member, plan } = world();
  const [ana, ben, cy, dot] = [await member("Ana"), await member("Ben"), await member("Cy"), await member("Dot")];
  const m = await ana.rpc("plan_meetup", plan({ size: 3 }));
  const joined = await ben.rpc("join_meetup", { meetup: m.id });
  assert.deepEqual([joined.me, joined.in, joined.people.map((p) => p.name), joined.note], ["in", 2, ["Ana", "Ben"], "Look for the yellow jacket"]);
  assert.equal((await ben.rpc("join_meetup", { meetup: m.id })).in, 2);
  assert.equal((await dot.rpc("talk", { meetup: m.id })).error, "not_in");
  assert.equal((await dot.rpc("say", { meetup: m.id, words: "hi" })).error, "not_in");
  await cy.rpc("join_meetup", { meetup: m.id });
  assert.equal((await dot.rpc("join_meetup", { meetup: m.id })).error, "full");

  await ana.rpc("say", { meetup: m.id, words: "I'll get us a table" });
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "see https://spam.example" })).error, "link");
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "   " })).error, "empty");
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "send me the money on Cash App" })).talk[0].careful, true);
  const unread = async (p) => (await p.rpc("hello")).mine.find((x) => x.id === m.id).unread;
  assert.equal(await unread(cy), 2);
  const heard = await cy.rpc("talk", { meetup: m.id });
  assert.deepEqual(heard.talk.map((t) => [t.who.name, t.words, t.careful]), [["Ana", "I'll get us a table", false], ["Ben", "send me the money on Cash App", true]]);
  assert.equal(await unread(cy), 0);
  assert.equal((await cy.rpc("talk", { meetup: m.id, after: heard.talk[1].id })).talk.length, 0);

  await cy.rpc("leave_meetup", { meetup: m.id });
  assert.equal((await cy.rpc("talk", { meetup: m.id })).error, "not_in");
  assert.deepEqual((await ana.rpc("hello")).news.map((n) => n.kind), ["left", "joined", "joined"]);
  await ana.rpc("news_read");
  assert.ok((await ana.rpc("hello")).news.every((n) => n.read));
  assert.equal((await ana.rpc("leave_meetup", { meetup: m.id })).error, "call_it_off");
  assert.equal((await ben.rpc("call_off", { meetup: m.id })).error, "not_yours");
  assert.equal((await ben.rpc("take_out", { meetup: m.id, who: ana.id })).error, "not_yours");
  await ana.rpc("take_out", { meetup: m.id, who: ben.id });
  assert.equal((await ben.rpc("hello")).news[0].kind, "removed");
  assert.equal((await ben.rpc("join_meetup", { meetup: m.id })).error, "not_this_one");
  assert.equal((await cy.rpc("join_meetup", { meetup: m.id })).me, "in");
  await ana.rpc("call_off", { meetup: m.id });
  const cys = await cy.rpc("hello");
  assert.equal(cys.news[0].kind, "off");
  assert.equal(cys.mine.find((x) => x.id === m.id).state, "off");
  assert.equal((await dot.rpc("meetup", { id: m.id })).error, "gone");
  assert.equal((await dot.rpc("join_meetup", { meetup: m.id })).error, "gone");
});

test("ten people want the last three chairs at the same moment", async () => {
  const { member, plan } = world();
  const ana = await member("Ana");
  const crowd = [];
  for (const letter of "abcdefghij") crowd.push(await member(`P${letter}`));
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  const answers = await Promise.all(crowd.map((p) => p.rpc("join_meetup", { meetup: m.id })));
  assert.equal(answers.filter((a) => a.me === "in").length, 3);
  assert.equal(answers.filter((a) => a.error === "full").length, 7);
});

test("one on one: they ask, the planner says yes", async () => {
  const { member, plan } = world();
  const [rosa, ben, cy] = [await member("Rosa"), await member("Ben", { line: "First time" }), await member("Cy")];
  const m = await rosa.rpc("plan_meetup", plan({ size: 2, title: "Dig through the crates" }));
  const asked = await ben.rpc("join_meetup", { meetup: m.id });
  assert.deepEqual([asked.me, asked.in, asked.talk], ["asked", 1, false]);
  assert.equal((await ben.rpc("talk", { meetup: m.id })).error, "not_in");
  await cy.rpc("join_meetup", { meetup: m.id });
  const seen = await rosa.rpc("meetup", { id: m.id });
  assert.deepEqual(seen.waiting.map((p) => [p.name, p.line]), [["Ben", "First time"], ["Cy", ""]]);
  assert.equal(seen.asks, 2);
  assert.deepEqual((await ben.rpc("meetup", { id: m.id })).waiting, [], "somebody else saw who asked");
  assert.equal((await ben.rpc("answer_ask", { meetup: m.id, who: ben.id, yes: true })).error, "not_yours");
  await rosa.rpc("answer_ask", { meetup: m.id, who: ben.id, yes: true });
  assert.equal((await ben.rpc("hello")).news[0].kind, "yes");
  assert.equal((await rosa.rpc("answer_ask", { meetup: m.id, who: cy.id, yes: true })).error, "full");
  await rosa.rpc("answer_ask", { meetup: m.id, who: cy.id, yes: false });
  assert.equal((await cy.rpc("meetup", { id: m.id })).me, "no");
  const told = (await cy.rpc("hello")).news[0];
  assert.deepEqual([told.kind, told.meetup, told.title, told.who], ["no", m.id, "Dig through the crates", null], "a no wasn't told");
  assert.equal((await cy.rpc("join_meetup", { meetup: m.id })).error, "not_this_one");
  assert.equal((await ben.rpc("talk", { meetup: m.id })).talk.length, 0);
});

test("a message: once, also when it is sent again, and counted only while it can be read", async () => {
  const { member, plan, clock } = world();
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan());
  await ben.rpc("join_meetup", { meetup: m.id });
  const words = async () => (await ana.rpc("talk", { meetup: m.id })).talk.map((t) => t.words);
  await ana.rpc("say", { meetup: m.id, words: "By the back door" });
  await ana.rpc("say", { meetup: m.id, words: "By the back door" }); // the first answer got lost
  assert.deepEqual(await words(), ["By the back door"]);
  clock.t += 2 * MINUTE;
  await ana.rpc("say", { meetup: m.id, words: "By the back door" });
  assert.equal((await words()).length, 2, "saying it again later is fine");

  // Called off, with the reason in the talk: it can be read, and nobody can add to it.
  await ana.rpc("say", { meetup: m.id, words: "My train is stuck, so sorry" });
  await ana.rpc("call_off", { meetup: m.id });
  const mine = async () => (await ben.rpc("hello")).mine.find((x) => x.id === m.id);
  assert.equal((await mine()).unread, 3);
  assert.equal((await ben.rpc("meetup", { id: m.id })).talk, true);
  const heard = await ben.rpc("talk", { meetup: m.id });
  assert.deepEqual([heard.talk.at(-1).words, heard.open], ["My train is stuck, so sorry", false]);
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "No worries" })).error, "talk_closed");
  assert.equal((await mine()).unread, 0);

  // A day after a meetup its talk is closed, so what is in there doesn't count any more.
  const next = await ana.rpc("plan_meetup", plan());
  await ben.rpc("join_meetup", { meetup: next.id });
  clock.t = new Date(next.at).getTime() + 2 * HOUR;
  await ana.rpc("say", { meetup: next.id, words: "Great to meet you all" });
  const unread = async () => (await ben.rpc("hello")).mine.find((x) => x.id === next.id).unread;
  assert.equal(await unread(), 1);
  clock.t = new Date(next.at).getTime() + 25 * HOUR;
  assert.equal(await unread(), 0, "a number that nobody can clear");
  assert.equal((await ben.rpc("meetup", { id: next.id })).talk, false);
});

test("a block keeps two people apart everywhere", async () => {
  const { member, plan } = world();
  const [ana, ben, cy] = [await member("Ana"), await member("Ben"), await member("Cy")];
  const byCy = await cy.rpc("plan_meetup", plan({ size: 5 }));
  const byAna = await ana.rpc("plan_meetup", plan({ size: 5 }));
  await ben.rpc("join_meetup", { meetup: byAna.id });
  await ben.rpc("join_meetup", { meetup: byCy.id });
  await ana.rpc("join_meetup", { meetup: byCy.id });
  await ben.rpc("say", { meetup: byCy.id, words: "hello all" });
  const known = await ana.rpc("block_person", { who: ben.id });
  assert.deepEqual([known.shared, known.mine].map((list) => list.map((m) => m.id)), [[byCy.id], [byAna.id]], "what they still know");
  assert.deepEqual((await ana.rpc("block_person", { who: ben.id })).mine, []);
  assert.deepEqual((await ana.rpc("meetup", { id: byAna.id })).people.map((p) => p.name), ["Ana"]);
  assert.equal((await ben.rpc("meetup", { id: byAna.id })).error, "gone");
  assert.equal((await ben.rpc("join_meetup", { meetup: byAna.id })).error, "gone");
  assert.ok(!(await ben.rpc("meetups", { near: HERE })).meetups.some((m) => m.id === byAna.id));
  const shared = await ana.rpc("meetup", { id: byCy.id });
  assert.deepEqual([shared.people.map((p) => p.name), shared.more, shared.in], [["Cy", "Ana"], 1, 3]);
  assert.equal((await ana.rpc("talk", { meetup: byCy.id })).talk.length, 0);
  await ana.rpc("leave_meetup", { meetup: byCy.id });
  assert.equal((await ana.rpc("join_meetup", { meetup: byCy.id })).error, "not_this_one");
  assert.deepEqual((await ana.rpc("blocked_people")).map((p) => p.name), ["Ben"]);
  assert.deepEqual(await ben.rpc("blocked_people"), []);
  await ana.rpc("unblock_person", { who: ben.id });
  assert.equal((await ana.rpc("join_meetup", { meetup: byCy.id })).me, "in");
});

test("reports reach the desk with a copy, and three people's reports pause somebody", async () => {
  const { app, member, plan } = world();
  const [bad, a, b, c, desk] = [await member("Bad"), await member("Ana"), await member("Ben"), await member("Cy"), await member("Desk")];
  app.putAtDesk(desk.id);
  const m = await bad.rpc("plan_meetup", plan({ size: 6 }));
  for (const p of [a, b]) await p.rpc("join_meetup", { meetup: m.id });
  const id = String((await bad.rpc("say", { meetup: m.id, words: "pay me first" })).talk[0].id);
  assert.equal((await c.rpc("report", { about: { kind: "talk", id, why: "money" } })).error, "gone", "somebody outside reported from a talk");
  assert.equal((await a.rpc("report", { about: { kind: "person", id: a.id, why: "rude" } })).error, "gone");
  assert.equal((await a.rpc("report", { about: { kind: "person", id: bad.id, why: "because" } })).error, "why");
  assert.deepEqual(await a.rpc("report", { about: { kind: "talk", id, why: "money", words: "Asked for money" } }), { thanks: true });
  const seen = (await desk.rpc("desk")).reports[0];
  assert.deepEqual([seen.kind, seen.why, seen.by.name, seen.about.name, seen.copy.words, seen.copy.around.length], ["talk", "money", "Ana", "Bad", "pay me first", 1]);
  assert.equal((await a.rpc("desk_report", { report: seen.id, what: "remove" })).error, "not_yours");
  await desk.rpc("desk_report", { report: seen.id, what: "take_down" });
  assert.deepEqual((await b.rpc("talk", { meetup: m.id })).talk.map((t) => [t.words, t.gone]), [["", true]]);
  await b.rpc("report", { about: { kind: "person", id: bad.id, why: "rude" } });
  assert.equal((await bad.rpc("hello")).person.paused, false);
  await c.rpc("report", { about: { kind: "meetup", id: m.id, why: "unsafe" } });
  assert.equal((await bad.rpc("hello")).person.paused, true);
  assert.equal((await bad.rpc("plan_meetup", plan())).error, "paused");
  assert.equal((await bad.rpc("say", { meetup: m.id, words: "hey" })).error, "paused");
  assert.equal((await a.rpc("person", { who: bad.id })).error, "gone");
  assert.equal((await a.rpc("hello")).news[0].kind, "off");
  assert.deepEqual((await desk.rpc("desk")).paused.map((p) => p.name), ["Bad"]);
  await desk.rpc("desk_person", { who: bad.id, what: "unpause" });
  await desk.rpc("desk_person", { who: bad.id, what: "warn" });
  const back = await bad.rpc("hello");
  assert.deepEqual([back.person.paused, back.news[0].kind], [false, "warning"]);
  assert.equal((await desk.rpc("desk_person", { who: desk.id, what: "remove" })).error, "not_yours");
  assert.equal((await desk.rpc("desk_person", { who: bad.id, what: "tickle" })).error, "what");
});

test("the worst reports hide things at once, and a photo in a child safety report is kept", async () => {
  const { app, member } = world();
  const [bad, ana, desk] = [await member("Bad"), await member("Ana"), await member("Desk")];
  app.putAtDesk(desk.id);
  const [one, two] = [await put(bad, "one"), await put(bad, "two")];
  for (const p of (await desk.rpc("desk")).photos) await desk.rpc("desk_photo", { photo: p.id, ok: true });
  const shown = async () => (await ana.rpc("person", { who: bad.id })).photos;
  assert.deepEqual(await shown(), [one, two]);
  await ana.rpc("report", { about: { kind: "photo", id: one, why: "private", words: "That is me and I never said yes" } });
  assert.deepEqual(await shown(), [two], "still shown after the report");
  await desk.rpc("desk_report", { report: (await desk.rpc("desk")).reports[0].id, what: "nothing" });
  assert.deepEqual(await shown(), [one, two]);
  assert.deepEqual((await ana.rpc("hello")).news.map((n) => [n.kind, n.why]), [["report_done", "no_rule"]]);
  await ana.rpc("report", { about: { kind: "photo", id: one, why: "private" } });
  await desk.rpc("desk_report", { report: (await desk.rpc("desk")).reports[0].id, what: "take_down" });
  assert.deepEqual(await shown(), [two]);
  // the very same file can't come back, not from somebody else either
  assert.equal((await ana.rpc("add_photo", { path: await ana.view.upload(jpg("one")) })).error, "not_this_photo");
  // a child in danger: paused at once, and the file can't be deleted by anybody
  await ana.rpc("report", { about: { kind: "photo", id: two, why: "child" } });
  assert.equal((await bad.rpc("hello")).person.paused, true);
  await bad.view.dropFiles([two, one]);
  await desk.view.dropFiles([two]);
  assert.ok(app.db.files[two], "evidence was deleted");
  assert.ok(!app.db.files[one], "couldn't delete my own photo");
});

test("anybody can write to the desk, and get a case number", async () => {
  const { app, member, plan, nobody } = world();
  const send = (letter) => nobody.rpc("write_to_desk", { letter });
  assert.equal((await send({ kind: "poem", words: "Roses are red" })).error, "what");
  assert.equal((await send({ kind: "question", words: "Hi", reach: "me@example.com" })).error, "empty");
  assert.equal((await send({ kind: "private", words: "Take my photo down", reach: "me@example.com" })).error, "name");
  assert.equal((await send({ kind: "question", words: "Hello there" })).error, "reach");
  const ok = await send({ kind: "private", words: "Take my photo down. I did not agree to it.", name: "Jo Ann", reach: "me@example.com" });
  assert.ok(ok.case > 0);
  assert.ok((await send({ kind: "child", words: "Somebody under 18 is in a plan" })).case > ok.case);
  const desk = await member("Desk");
  assert.equal((await desk.rpc("desk_switch", { open: false })).error, "not_yours");
  app.putAtDesk(desk.id);
  assert.deepEqual((await desk.rpc("desk")).letters.map((l) => l.kind), ["private", "child"]);
  assert.equal((await desk.rpc("hello")).desk.reports, 2);
  assert.equal((await desk.rpc("desk_letter", { letter: ok.case })).letters.length, 1);
  assert.equal((await desk.rpc("desk_switch", { open: false })).open, false);
  assert.equal((await desk.rpc("plan_meetup", plan())).error, "closed");
  assert.ok((await send({ kind: "question", words: "Is it open?", reach: "me@example.com" })).case, "letters stopped when plans were closed");
  assert.equal((await desk.rpc("desk_switch", { open: true })).open, true);
  for (let i = 0; i < 3; i++) await send({ kind: "child", words: `Letter number ${i}` });
  assert.equal((await send({ kind: "child", words: "One more letter" })).error, "slow_down");
});

test("somebody who was removed can't come back with the same mailbox", async () => {
  const { app, member, signUp } = world();
  const [bad, desk] = [await member("Bad", { email: "bad.person+one@gmail.com" }), await member("Desk")];
  app.putAtDesk(desk.id);
  await desk.rpc("desk_person", { who: bad.id, what: "remove" });
  assert.equal((await bad.rpc("hello")).person, null);
  const again = await signUp("badperson@gmail.com");
  assert.equal((await again.rpc("save_profile", { profile: { name: "New", born: "1990-01-01", rules: true } })).error, "barred");
  assert.ok(!JSON.stringify(app.db.barred).includes("@"), "a mailbox was kept in plain text");
});

test("the desk: a pause ends when nothing was wrong, and people can be found, removed and let back in", async () => {
  const { app, member, signUp } = world();
  const [bad, ana, desk] = [await member("Bad", { email: "bad@example.com" }), await member("Ana"), await member("Desk")];
  app.putAtDesk(desk.id);
  const tell = async (id, why) => { await ana.rpc("report", { about: { kind: "person", id, why } }); return (await desk.rpc("desk")).reports.at(-1).id; };
  await tell(bad.id, "young");
  assert.equal((await bad.rpc("hello")).person.paused, true);
  await desk.rpc("desk_report", { report: (await desk.rpc("desk")).reports[0].id, what: "nothing" });
  assert.equal((await bad.rpc("hello")).person.paused, false);
  await desk.rpc("desk_person", { who: bad.id, what: "pause" });
  await desk.rpc("desk_report", { report: await tell(bad.id, "rude"), what: "nothing" });
  assert.equal((await bad.rpc("hello")).person.paused, true, "a person paused them, so a person ends it");
  assert.deepEqual((await desk.rpc("desk_find", { name: "BAD@example.com" })).map((p) => p.name), ["Bad"]);
  await bad.rpc("delete_account");
  const again = await signUp("bad@example.com");
  const profile = { name: "New", born: "1990-01-01", rules: true };
  assert.equal((await again.rpc("save_profile", { profile })).error, "barred", "deleting an account shook off the pause");
  assert.deepEqual(await desk.rpc("desk_find", { name: "bad@example.com" }), [{ barred: true, mail: "bad@example.com" }]);
  assert.equal((await ana.rpc("desk_letin", { mail: "bad@example.com" })).error, "not_yours");
  assert.deepEqual(await desk.rpc("desk_letin", { mail: "bad@example.com" }), { done: true });
  assert.equal((await again.rpc("save_profile", { profile })).person.name, "New");
});

test("the desk can keep a new photo that shows a child in danger, and nobody can report what they can't see", async () => {
  const { app, member } = world();
  const [bad, ana, desk] = [await member("Bad"), await member("Ana"), await member("Desk")];
  app.putAtDesk(desk.id);
  const path = await put(bad, "worst");
  assert.equal((await ana.rpc("report", { about: { kind: "photo", id: path, why: "child" } })).error, "gone");
  assert.equal((await desk.rpc("report", { about: { kind: "photo", id: path, why: "child" } })).thanks, true);
  await desk.rpc("desk_person", { who: bad.id, what: "remove" });
  assert.ok(!(await desk.rpc("desk")).files.includes(path));
  await desk.view.dropFiles([path]);
  assert.ok(await desk.view.photo(path), "the file was deleted");
  assert.equal(await ana.view.photo(path), "");
});

test("who came: counted once somebody else says so, not before the meetup", async () => {
  const { app, clock, member, plan } = world();
  const [ana, ben, cy, dot] = [await member("Ana"), await member("Ben"), await member("Cy"), await member("Dot")];
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  for (const p of [ben, cy]) await p.rpc("join_meetup", { meetup: m.id });
  assert.equal((await ana.rpc("who_came", { meetup: m.id, people: [ben.id] })).error, "not_yet");
  clock.t = app.db.meetups[0].at + 2 * HOUR;
  assert.equal((await dot.rpc("who_came", { meetup: m.id, people: [ben.id] })).error, "not_in");
  assert.equal((await dot.rpc("join_meetup", { meetup: m.id })).error, "over");
  assert.equal((await ben.rpc("leave_meetup", { meetup: m.id })).error, "over");
  await ana.rpc("who_came", { meetup: m.id, people: [ben.id, ana.id, dot.id] });
  await cy.rpc("who_came", { meetup: m.id, people: [ben.id, ana.id] });
  const came = [];
  for (const p of [ana, ben, cy, dot]) came.push((await p.rpc("hello")).person.came);
  assert.deepEqual(came, [1, 1, 0, 0]);
  assert.equal((await ana.rpc("hello")).mine.find((x) => x.id === m.id).told, true);
  clock.t += 25 * HOUR;
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "that was good" })).error, "talk_closed");
  assert.equal((await ben.rpc("talk", { meetup: m.id })).open, false);
  clock.t += 7 * DAY;
  assert.equal((await ben.rpc("who_came", { meetup: m.id, people: [ana.id] })).error, "over");
});

test("deleting an account takes everything with it", async () => {
  const { app, member, plan } = world();
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan());
  const other = await ben.rpc("plan_meetup", plan());
  await ben.rpc("join_meetup", { meetup: m.id });
  await ana.rpc("join_meetup", { meetup: other.id });
  await ana.rpc("say", { meetup: other.id, words: "see you there" });
  assert.deepEqual(await ana.rpc("delete_account"), { deleted: true });
  const { acts, ...rest } = app.db; // what somebody did lately stays for two days, as in the backend
  assert.ok(!JSON.stringify(rest).includes(ana.id));
  const bens = await ben.rpc("hello");
  const off = bens.news.find((n) => n.kind === "off");
  assert.deepEqual([off.title, off.who, off.meetup], ["Coffee, then shops", null, null]);
  assert.deepEqual((await ben.rpc("talk", { meetup: other.id })).talk, []);
  assert.equal((await ana.rpc("hello")).person, null, "the old sign-in still had a profile");
  assert.equal((await ana.rpc("plan_meetup", plan())).error, "no_profile");
});

test("floods are slowed down, and the switch closes everything", async () => {
  const { app, clock, member, plan, nobody } = world();
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan());
  await ben.rpc("join_meetup", { meetup: m.id });
  const answers = [];
  for (let i = 0; i < 14; i++) answers.push((await ben.rpc("say", { meetup: m.id, words: `hello ${i}` })).error);
  assert.deepEqual(answers.slice(-3), [undefined, "slow_down", "slow_down"]);
  clock.t += 2 * MINUTE;
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "hello again" })).error, undefined);
  // Eight plans are enough for one day, and that is said the way it is.
  const plans = [];
  for (let i = 0; i < 8; i++) {
    clock.t += MINUTE + 1;
    const made = await ana.rpc("plan_meetup", plan({ title: `Coffee number ${i}` }));
    plans.push(made.error);
    if (made.id) await ana.rpc("call_off", { meetup: made.id, reason: "Rain" });
  }
  assert.deepEqual(plans.slice(-2), [undefined, "tomorrow"]);
  // Writing about new spots is counted apart from changing what is there.
  const saves = [];
  let id = null;
  for (let i = 0; i < 12; i++) {
    const saved = await ben.rpc("save_review", { what: { place: SPOT, again: true, words: `Try ${i}.`, id } });
    id = saved.id || id;
    saves.push(saved.error);
  }
  assert.deepEqual(saves.slice(-2), [undefined, "slow_down"]);
  app.db.open = false;
  assert.equal((await ben.rpc("plan_meetup", plan())).error, "closed");
  assert.deepEqual(await nobody.rpc("meetups", {}), { open: false, meetups: [] });
  assert.equal((await ben.rpc("hello")).open, false);
});

test("old things are thrown away", async () => {
  const { app, clock, member, signUp, plan } = world();
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const lost = await signUp();
  const m = await ana.rpc("plan_meetup", plan());
  await ben.rpc("join_meetup", { meetup: m.id });
  await ben.rpc("say", { meetup: m.id, words: "bye" });
  clock.t += 34 * DAY;
  await ana.rpc("hello");
  assert.equal(app.db.talk.length, 0);
  assert.equal(app.db.meetups.length, 1);
  assert.ok(!app.db.users.some((u) => u.id === lost.id));
  assert.ok(app.db.users.some((u) => u.id === ana.id));
});

/* ---------- the example people ---------- */

test("the example people: made-up spots, plans ahead, drawn photos, and words the app itself would accept", async () => {
  const { app, clock, member, nobody } = world();
  seed(app, SAMPLES);
  assert.equal(app.db.people.length, 7);
  assert.equal(new Set(app.db.people.map((p) => p.face)).size, 7);
  const { meetups } = await nobody.rpc("meetups", { near: { lat: 34.05, lon: -118.24 } });
  assert.equal(meetups.length, 6);
  assert.ok(meetups.some((m) => m.size === 2) && meetups.some((m) => m.size > 4) && meetups.some((m) => m.in === m.size));
  for (const m of meetups) {
    const card = SAMPLES[Number(m.place.id.replace("sample-", ""))];
    assert.equal(m.place.name, card.name);
    assert.ok(m.place.label && m.place.group && m.place.hours && m.dist < 10, m.place.name);
    const [ahead, hour] = [Date.parse(m.at) - clock.t, Number(new Date(m.at).toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", hourCycle: "h23" }))];
    assert.ok(ahead > 0 && ahead < 10 * DAY && [12, 13, 18, 19].includes(hour), `${m.title}: ${m.at}`);
  }
  assert.equal(app.db.seats.filter((s) => s.state === "asked").length, 1);
  const visitor = await member("Vi");
  for (const p of [...app.db.people].filter((p) => p.id !== visitor.id)) {
    const seen = await visitor.rpc("person", { who: p.id });
    for (const url of await Promise.all(seen.photos.map((path) => visitor.view.photo(path)))) assert.ok(url.startsWith("data:image/svg+xml,") && !/NaN|undefined/.test(decodeURIComponent(url)));
    const again = await app.as(p.id).rpc("save_profile", { profile: { name: p.name, town: p.town, line: p.line, face: p.face } });
    assert.equal(again.person.line, p.line);
  }
  for (const t of app.db.talk) assert.ok(!/https?:|[\u2014!]/.test(t.words), t.words);

  seed(app, SAMPLES); // opening the page again adds nobody and nothing
  assert.deepEqual([app.db.people.length, app.db.meetups.length], [8, 6]);
  clock.t += 20 * DAY;
  seed(app, SAMPLES); // and weeks later there are plans again
  assert.equal((await nobody.rpc("meetups", {})).meetups.length, 6);

  const bare = world(); // without the list of cards
  seed(bare.app);
  assert.equal((await bare.nobody.rpc("meetups", {})).meetups.length, 6);
});

test("when it is lively, the example people answer and photos get approved; otherwise nothing moves", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const wait = async (ms) => {
    for (let i = 0; i < ms; i += 500) {
      t.mock.timers.tick(500);
      for (let n = 0; n < 20; n++) await Promise.resolve();
    }
  };
  const start = async (lively) => {
    const w = world({ lively, places: null });
    seed(w.app, SAMPLES);
    let news = 0;
    w.app.onNews(() => (news += 1));
    await w.app.checkCode("me@example.test", "123456");
    await w.app.rpc("save_profile", { profile: { name: "Vi", born: "1990-01-01", rules: true } });
    return { ...w, news: () => news, make: (more) => w.app.rpc("plan_meetup", w.plan({ place: { ...LISTED, id: "sample-3" }, ...more })) };
  };

  const { app, make, news } = await start(true);
  const group = await make({ size: 5 });
  await wait(5000);
  assert.equal((await app.rpc("meetup", { id: group.id })).in, 2);
  assert.equal((await app.rpc("talk", { meetup: group.id })).talk.length, 1);
  await app.rpc("say", { meetup: group.id, words: "Shall we meet outside?" });
  await wait(3000);
  assert.equal((await app.rpc("talk", { meetup: group.id })).talk.length, 3);

  const pair = await make({ size: 2 });
  await wait(5000);
  const [asker] = (await app.rpc("meetup", { id: pair.id })).waiting;
  await app.rpc("answer_ask", { meetup: pair.id, who: asker.id, yes: true });
  await wait(3000);
  assert.equal((await app.rpc("talk", { meetup: pair.id })).talk[0].who.id, asker.id);

  const theirs = (await app.rpc("meetups", {})).meetups.find((m) => m.ask && m.size === 5);
  assert.equal((await app.rpc("join_meetup", { meetup: theirs.id })).me, "asked");
  await wait(5000);
  assert.equal((await app.rpc("meetup", { id: theirs.id })).me, "in");
  assert.equal((await app.rpc("talk", { meetup: theirs.id })).talk.length, 1);

  const path = await app.upload(jpg());
  assert.equal((await app.rpc("add_photo", { path }))[0].state, "waiting");
  const before = news();
  await wait(6000);
  assert.equal((await app.rpc("hello")).person.photos[0].state, "ok");
  assert.equal(news(), before + 1);
  assert.ok(before >= 6);
  await make({ size: 3 });
  app.stop();
  await wait(6000);
  assert.equal(news(), before + 1, "somebody still answered after stop()");

  const still = await start(false);
  const quiet = await still.make({ size: 5 });
  await still.app.rpc("add_photo", { path: await still.app.upload(jpg()) });
  await wait(8000);
  assert.equal((await still.app.rpc("meetup", { id: quiet.id })).in, 1);
  assert.equal((await still.app.rpc("hello")).person.photos[0].state, "waiting");
  assert.equal(still.news(), 0);
});
