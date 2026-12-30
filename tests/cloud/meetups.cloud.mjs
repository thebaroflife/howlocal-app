// Tries the backend the way the app does, and the way somebody who wants to misuse it would.
// Needs the test copy: supabase start, then npm run test:cloud.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { call, sql, signUp, member, serveListings, wipe, wipeFiles, mod, soon, JPG } from "./stack.mjs";

const SPOT = { id: "n10013747446", lat: 37.777593, lon: -122.423282 }; // Klein & Epstein Parker, San Francisco
const HERE = { lat: 37.77, lon: -122.42 };
let server;
before(async () => {
  wipe();
  await wipeFiles();
  server = await serveListings();
});
after(() => server.close());

const plan = (more = {}) => ({ plan: { place: SPOT, at: soon(2), title: "Coffee, then shops", note: "Look for the yellow jacket", size: 4, ...more } });

test("without signing in: the plans, no names, and nothing else", async () => {
  const maya = await member("Maya");
  const made = await maya.rpc("plan_meetup", plan());
  assert.equal(made.error, undefined);
  const open = await call("/rest/v1/rpc/meetups", { body: { near: HERE } });
  assert.equal(open.status, 200);
  const card = open.data.meetups.find((m) => m.id === made.id);
  assert.equal(card.title, "Coffee, then shops");
  assert.deepEqual(card.people, []);
  assert.equal(card.in, 1);
  assert.equal(card.place.name, "Klein & Epstein Parker");
  assert.ok(card.dist < 2);
  const one = await call("/rest/v1/rpc/meetup", { body: { id: made.id } });
  assert.deepEqual([one.data.note, one.data.planner, one.data.people.length, one.data.talk], ["", null, 0, false]);
  assert.ok(!JSON.stringify([open.data, one.data]).includes("Maya"), "a name got out");
  for (const name of ["hello", "person", "talk", "desk", "report", "plan_meetup", "save_profile", "delete_account", "blocked_people", "say"]) {
    const res = await call(`/rest/v1/rpc/${name}`, { body: name === "person" ? { who: maya.id } : name === "talk" ? { meetup: made.id } : {} });
    assert.ok(res.status >= 400, `${name} answered ${res.status} to somebody who isn't signed in`);
  }
});

test("the tables can't be reached", async () => {
  const ana = await member("Ana");
  for (const table of ["people", "photos", "talk", "reports", "users", "meetups"]) {
    const res = await call(`/rest/v1/${table}?select=*`, { method: "GET", token: ana.token });
    assert.ok(res.status >= 400, `${table}: ${res.status}`);
    const other = await call(`/rest/v1/${table}?select=*`, { method: "GET", token: ana.token, headers: { "Accept-Profile": "hl" } });
    assert.ok(other.status >= 400, `hl.${table}: ${other.status}`);
  }
  for (const inner of ["has_word", "need", "clear_plans", "call_off_", "tidy", "spot"]) {
    assert.ok((await ana.rpc(inner)).status >= 400, inner);
  }
});

test("a profile: adults only, a real first name, no contact details, no ugly words", async () => {
  const kid = await signUp();
  const seventeen = new Date(Date.now() - 17.9 * 365.25 * 86400000).toISOString().slice(0, 10);
  assert.deepEqual(await kid.rpc("save_profile", { profile: { name: "Kid", born: seventeen, rules: true } }), { young: true });
  assert.equal(sql(`select count(*) from auth.users where id='${kid.id}'`), "0", "an under-18 email was kept");
  assert.equal((await kid.rpc("hello")).person ?? null, null);

  const joe = await signUp();
  const tryIt = async (more) => (await joe.rpc("save_profile", { profile: { name: "Joe", town: "Los Angeles", born: "1980-01-01", rules: true, ...more } })).error;
  assert.equal(await tryIt({ rules: false }), "rules");
  assert.equal(await tryIt({ born: "" }), "born");
  assert.equal(await tryIt({ born: "2090-01-01" }), "born");
  assert.equal(await tryIt({ name: "" }), "empty");
  assert.equal(await tryIt({ name: "J0e" }), "name");
  sql("delete from hl.acts");
  assert.equal(await tryIt({ line: "call me 310 555 0142" }), "contact");
  assert.equal(await tryIt({ line: "joe@example.com" }), "contact");
  assert.equal(await tryIt({ line: "look at www.example.org" }), "link");
  assert.equal(await tryIt({ line: "s3nd nud3s" }), "words");
  assert.equal(await tryIt({ line: "x".repeat(91) }), "too_long");
  assert.equal(await tryIt({ face: "f99" }), "face");
  sql("delete from hl.acts");
  const ok = await joe.rpc("save_profile", { profile: { name: "  José  ", town: "East L.A.", line: "Records first, then tacos", face: "f07", born: "1980-01-01", rules: true, step: 3 } });
  assert.deepEqual([ok.person.name, ok.person.town, ok.person.step, ok.person.face], ["José", "East L.A.", 3, "f07"]);
  assert.equal(sql(`select row_to_json(p)::text from hl.people p where id='${joe.id}'`).includes("1980"), false, "the birth date was stored");
  assert.equal((await joe.rpc("save_profile", { profile: { name: "Joey", town: "L.A." } })).person.name, "Joey");
});

test("photos: three, your own folder, seen by others only once checked", async () => {
  const [ana, ben, desk] = [await member("Ana"), await member("Ben"), await member("Desk")];
  mod(desk);
  const mine = () => `${ana.id}/${randomUUID()}.jpg`;
  const paths = [mine(), mine(), mine(), mine()];
  assert.ok((await ana.upload(`${ben.id}/${randomUUID()}.jpg`, JPG)).status >= 400, "wrote into somebody else's folder");
  assert.ok((await ana.upload(`${ana.id}/../${ben.id}/${randomUUID()}.jpg`, JPG)).status >= 400);
  assert.ok((await ana.upload(`${ana.id}/page.html`, Buffer.from("<script>"), "text/html")).status >= 400, "a web page went in");
  assert.ok((await ana.upload(mine(), Buffer.alloc(1600000), "image/jpeg")).status >= 400, "too big went in");
  for (const path of paths) assert.equal((await ana.upload(path, JPG)).status, 200);
  assert.equal((await ben.rpc("add_photo", { path: paths[0] })).error, "no_file");
  assert.equal((await ana.rpc("add_photo", { path: `${ana.id}/${randomUUID()}.jpg` })).error, "no_file");
  for (const path of paths.slice(0, 3)) assert.ok(Array.isArray(await ana.rpc("add_photo", { path })));
  assert.equal((await ana.rpc("add_photo", { path: paths[3] })).error, "three");

  const signs = (who, path) => who.sees(path);
  assert.equal(await signs(ana, paths[0]), true);
  assert.equal(await signs(ben, paths[0]), false, "an unchecked photo was shown");
  assert.deepEqual((await ben.rpc("person", { who: ana.id })).photos, []);
  assert.equal((await ben.rpc("desk")).error, "not_yours");
  assert.equal((await ben.rpc("desk_photo", { photo: randomUUID(), ok: true })).error, "not_yours");
  const list = await desk.rpc("desk");
  assert.equal(list.photos.length, 3);
  await desk.rpc("desk_photo", { photo: list.photos.find((p) => p.path === paths[0]).id, ok: true });
  await desk.rpc("desk_photo", { photo: list.photos.find((p) => p.path === paths[1]).id, ok: false, why: "Only photos of you, please." });
  assert.equal(await signs(ben, paths[0]), true);
  assert.equal(await signs(ben, paths[1]), false);
  assert.deepEqual((await ben.rpc("person", { who: ana.id })).photos, [paths[0]]);
  const me = await ana.rpc("hello");
  assert.deepEqual(me.person.photos.map((p) => p.state), ["ok", "no", "waiting"]);
  assert.equal(me.news[0].kind, "photo_no");
  assert.ok((await call(`/storage/v1/object/authenticated/people/${paths[0]}`, { method: "GET" })).status >= 400, "a stranger saw a photo");
  assert.ok((await call(`/storage/v1/object/public/people/${paths[0]}`, { method: "GET" })).status >= 400);
  assert.ok((await call(`/storage/v1/object/people/${paths[0]}`, { method: "DELETE", token: ben.token })).status >= 400 || (await signs(ana, paths[0])), "deleted somebody else's photo");
  // the main one
  const ids = me.person.photos.map((p) => p.id);
  assert.deepEqual((await ana.rpc("first_photo", { photo: ids[2] })).map((p) => p.id), [ids[2], ids[0], ids[1]]);
  assert.equal((await ben.rpc("first_photo", { photo: ids[0] })).length, 0);
  assert.equal((await ben.rpc("drop_photo", { photo: ids[0] })).length, 0);
  assert.equal((await ana.rpc("drop_photo", { photo: ids[1] })).length, 2);
  // a block hides photos
  await ana.rpc("block_person", { who: ben.id });
  assert.equal(await signs(ben, paths[0]), false, "a blocked person still saw the photo");
  assert.equal((await ben.rpc("person", { who: ana.id })).error, "gone");
  assert.equal((await ana.rpc("person", { who: ben.id })).blocked, true);
});

test("a plan: only at a spot in the app, at a sensible time, three at most", async () => {
  const lee = await member("Lee");
  const no = async (more) => { sql("delete from hl.acts"); return (await lee.rpc("plan_meetup", plan(more))).error; };
  assert.equal(await no({ place: { ...SPOT, id: "n999999999999" } }), "not_in_app");
  assert.equal(await no({ place: { id: "home", lat: 34, lon: -118 } }), "not_in_app");
  assert.equal(await no({ place: { id: "n5550001", lat: 34.05, lon: -118.24 } }), "not_in_app");
  assert.equal(await no({ place: { id: "n5550001", lat: 40.7, lon: -74 } }), "not_in_app");
  assert.equal(await no({ place: null }), "not_in_app");
  assert.equal(await no({ at: new Date().toISOString() }), "too_soon");
  assert.equal(await no({ at: "soon" }), "when");
  assert.equal(await no({ at: soon(60) }), "too_far");
  assert.equal(await no({ at: soon(3, 3) }), "hours");
  assert.equal(await no({ size: 9 }), "size");
  assert.equal(await no({ size: 1 }), "size");
  assert.equal(await no({ title: "" }), "empty");
  assert.equal(await no({ title: "text 3105550142 for the address" }), "contact");
  assert.equal(await no({ note: "https://evil.example/x" }), "link");
  sql("delete from hl.acts");
  const spoof = await lee.rpc("plan_meetup", { plan: { ...plan().plan, place: { ...SPOT, name: "My house", addr: "1 Home Street" } } });
  assert.equal(spoof.place.name, "Klein & Epstein Parker");
  assert.equal(spoof.place.addr, "467 Gough Street, San Francisco");
  assert.equal((await lee.rpc("plan_meetup", plan({ size: 2, ask: false }))).ask, true, "one on one always asks");
  const third = await lee.rpc("plan_meetup", plan({ title: "Something else" }));
  sql("delete from hl.acts");
  assert.equal((await lee.rpc("plan_meetup", plan({ title: "Something else" }))).id, third.id, "the same plan went up twice");
  assert.equal((await lee.rpc("plan_meetup", plan({ title: "One too many" }))).error, "three_plans");
  assert.equal((await lee.rpc("hello")).mine.length, 3);
});

test("a group: join, talk, leave, and no more chairs than there are", async () => {
  const [ana, ben, cy, dot] = [await member("Ana"), await member("Ben"), await member("Cy"), await member("Dot")];
  const m = await ana.rpc("plan_meetup", plan({ size: 3 }));
  const joined = await ben.rpc("join_meetup", { meetup: m.id });
  assert.deepEqual([joined.me, joined.in, joined.people.map((p) => p.name)], ["in", 2, ["Ana", "Ben"]]);
  assert.equal(joined.note, "Look for the yellow jacket");
  assert.equal((await ben.rpc("join_meetup", { meetup: m.id })).in, 2);
  assert.equal((await dot.rpc("talk", { meetup: m.id })).error, "not_in");
  assert.equal((await dot.rpc("say", { meetup: m.id, words: "hi" })).error, "not_in");
  await cy.rpc("join_meetup", { meetup: m.id });
  assert.equal((await dot.rpc("join_meetup", { meetup: m.id })).error, "full");

  await ana.rpc("say", { meetup: m.id, words: "I'll get us a table" });
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "see https://spam.example" })).error, "link");
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "see joe@example.com/spam.example.com" })).error, "link");
  assert.equal((await ben.rpc("say", { meetup: m.id, words: "   " })).error, "empty");
  const soft = await ben.rpc("say", { meetup: m.id, words: "send me the money on Cash App" });
  assert.equal(soft.talk[0].careful, true);
  assert.equal((await cy.rpc("hello")).mine.find((x) => x.id === m.id).unread, 2);
  const heard = await cy.rpc("talk", { meetup: m.id });
  assert.deepEqual(heard.talk.map((t) => [t.who.name, t.words]), [["Ana", "I'll get us a table"], ["Ben", "send me the money on Cash App"]]);
  assert.equal((await cy.rpc("hello")).mine.find((x) => x.id === m.id).unread, 0);
  assert.equal((await cy.rpc("talk", { meetup: m.id, after: heard.talk[1].id })).talk.length, 0);

  await cy.rpc("leave_meetup", { meetup: m.id });
  assert.equal((await cy.rpc("talk", { meetup: m.id })).error, "not_in");
  assert.deepEqual((await ana.rpc("hello")).news.map((n) => n.kind), ["left", "joined", "joined"]);
  assert.equal((await ana.rpc("leave_meetup", { meetup: m.id })).error, "call_it_off");
  assert.equal((await ben.rpc("call_off", { meetup: m.id })).error, "not_yours");
  assert.equal((await ben.rpc("take_out", { meetup: m.id, who: ana.id })).error, "not_yours");
  await ana.rpc("take_out", { meetup: m.id, who: ben.id });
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
  const ana = await member("Ana");
  const crowd = await Promise.all(Array.from({ length: 10 }, (_, i) => member(`P${"abcdefghij"[i]}`)));
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  const answers = await Promise.all(crowd.map((p) => p.rpc("join_meetup", { meetup: m.id })));
  assert.equal(answers.filter((a) => a.me === "in").length, 3);
  assert.equal(answers.filter((a) => a.error === "full").length, 7);
  assert.equal(sql(`select count(*) from hl.seats where meetup='${m.id}' and state='in'`), "4");
});

test("one on one: they ask, the planner says yes", async () => {
  const [rosa, ben, cy] = [await member("Rosa"), await member("Ben", { line: "First time" }), await member("Cy")];
  const m = await rosa.rpc("plan_meetup", plan({ size: 2, title: "Dig through the crates" }));
  const asked = await ben.rpc("join_meetup", { meetup: m.id });
  assert.deepEqual([asked.me, asked.in, asked.talk], ["asked", 1, false]);
  assert.equal((await ben.rpc("talk", { meetup: m.id })).error, "not_in");
  await cy.rpc("join_meetup", { meetup: m.id });
  const seen = await rosa.rpc("meetup", { id: m.id });
  assert.deepEqual(seen.waiting.map((p) => [p.name, p.line]), [["Ben", "First time"], ["Cy", ""]]);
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
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan());
  await ben.rpc("join_meetup", { meetup: m.id });
  const words = async () => (await ana.rpc("talk", { meetup: m.id })).talk.map((t) => t.words);
  await Promise.all([1, 2].map(() => ana.rpc("say", { meetup: m.id, words: "By the back door" }))); // the first answer got lost
  assert.deepEqual(await words(), ["By the back door"]);
  sql(`update hl.talk set at = at - interval '2 minutes' where meetup='${m.id}'`);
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
  await ana.rpc("say", { meetup: next.id, words: "Great to meet you all" });
  const unread = async () => (await ben.rpc("hello")).mine.find((x) => x.id === next.id).unread;
  sql(`update hl.meetups set at = now() - interval '2 hours' where id='${next.id}'`);
  assert.equal(await unread(), 1);
  sql(`update hl.meetups set at = now() - interval '25 hours' where id='${next.id}'`);
  assert.equal(await unread(), 0, "a number that nobody can clear");
  assert.equal((await ben.rpc("meetup", { id: next.id })).talk, false);
});

test("a block keeps two people apart everywhere", async () => {
  const [ana, ben, cy] = [await member("Ana"), await member("Ben"), await member("Cy")];
  const byCy = await cy.rpc("plan_meetup", plan({ size: 5 }));
  const byAna = await ana.rpc("plan_meetup", plan({ size: 5 }));
  await ben.rpc("join_meetup", { meetup: byAna.id });
  await ben.rpc("join_meetup", { meetup: byCy.id });
  await ana.rpc("join_meetup", { meetup: byCy.id });
  await ben.rpc("say", { meetup: byCy.id, words: "hello all" });
  const after_ = await ana.rpc("block_person", { who: ben.id });
  assert.deepEqual([after_.shared, after_.mine].map((list) => list.map((m) => m.id)), [[byCy.id], [byAna.id]], "what they still know");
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
  const [bad, a, b, c, desk] = [await member("Bad"), await member("Ana"), await member("Ben"), await member("Cy"), await member("Desk")];
  mod(desk);
  const m = await bad.rpc("plan_meetup", plan({ size: 6 }));
  for (const p of [a, b]) await p.rpc("join_meetup", { meetup: m.id });
  const said = await bad.rpc("say", { meetup: m.id, words: "pay me first" });
  const id = String(said.talk[0].id);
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
  const now = await bad.rpc("hello");
  assert.equal(now.person.paused, true);
  assert.equal((await bad.rpc("plan_meetup", plan())).error, "paused");
  assert.equal((await bad.rpc("say", { meetup: m.id, words: "hey" })).error, "paused");
  assert.equal((await a.rpc("person", { who: bad.id })).error, "gone");
  assert.equal((await a.rpc("hello")).news[0].kind, "off");
  assert.deepEqual((await desk.rpc("desk")).paused.map((p) => p.name), ["Bad"]);
  await desk.rpc("desk_person", { who: bad.id, what: "unpause" });
  assert.equal((await bad.rpc("hello")).person.paused, false);
  assert.equal((await desk.rpc("desk_person", { who: desk.id, what: "remove" })).error, "not_yours");
});

test("the worst reports hide things at once, and a photo in a child safety report is kept", async () => {
  const [bad, ana, desk] = [await member("Bad"), await member("Ana"), await member("Desk")];
  mod(desk);
  const put = async (who, bytes = JPG) => { const path = `${who.id}/${randomUUID()}.jpg`; assert.equal((await who.upload(path, bytes)).status, 200); await who.rpc("add_photo", { path }); return path; };
  const approve = async () => { for (const p of (await desk.rpc("desk")).photos) await desk.rpc("desk_photo", { photo: p.id, ok: true }); };
  const [one, two] = [await put(bad), await put(bad, Buffer.concat([JPG, Buffer.from("x")]))];
  await approve();
  assert.deepEqual((await ana.rpc("person", { who: bad.id })).photos, [one, two]);
  await ana.rpc("report", { about: { kind: "photo", id: one, why: "private", words: "That is me and I never said yes" } });
  assert.deepEqual((await ana.rpc("person", { who: bad.id })).photos, [two], "still shown after the report");
  let open = (await desk.rpc("desk")).reports.filter((r) => r.about && r.about.id === bad.id);
  await desk.rpc("desk_report", { report: open[0].id, what: "nothing" });
  assert.deepEqual((await ana.rpc("person", { who: bad.id })).photos, [one, two]);
  assert.deepEqual((await ana.rpc("hello")).news.slice(0, 1).map((n) => [n.kind, n.why]), [["report_done", "no_rule"]]);
  await ana.rpc("report", { about: { kind: "photo", id: one, why: "private" } });
  open = (await desk.rpc("desk")).reports.filter((r) => r.about && r.about.id === bad.id);
  await desk.rpc("desk_report", { report: open[0].id, what: "take_down" });
  assert.deepEqual((await ana.rpc("person", { who: bad.id })).photos, [two]);
  // the very same file can't come back, not from somebody else either
  const copy = `${ana.id}/${randomUUID()}.jpg`;
  await ana.upload(copy, JPG);
  assert.equal((await ana.rpc("add_photo", { path: copy })).error, "not_this_photo");
  // a child in danger: paused at once, and the file can't be deleted by anybody
  await ana.rpc("report", { about: { kind: "photo", id: two, why: "child" } });
  assert.equal((await bad.rpc("hello")).person.paused, true);
  await call(`/storage/v1/object/people`, { method: "DELETE", token: bad.token, body: { prefixes: [two, one] } });
  assert.equal(sql(`select count(*) from storage.objects where name='${two}'`), "1", "evidence was deleted");
  assert.equal(sql(`select count(*) from storage.objects where name='${one}'`), "0", "couldn't delete my own photo");
});

test("a letter about a photo: the desk finds it, takes every exact copy down, and the files go", async () => {
  const [bad, other, desk] = [await member("Diego"), await member("Dina"), await member("Desk")];
  assert.equal((await other.rpc("desk_find", { name: "di" })).error, "not_yours");
  mod(desk);
  const drop = (prefixes) => call("/storage/v1/object/people", { method: "DELETE", token: desk.token, body: { prefixes } });
  for (let left; (left = (await desk.rpc("desk")).files).length; ) assert.equal((await drop(left)).status, 200); // from the tests before this one
  const put = async (who, bytes) => { const path = `${who.id}/${randomUUID()}.jpg`; await who.upload(path, bytes); await who.rpc("add_photo", { path }); return path; };
  const photo = (mark) => Buffer.concat([JPG, Buffer.from(mark)]);
  const [shown, copy, fine] = [await put(bad, photo("letter")), await put(other, photo("letter")), await put(other, photo("mine"))];
  for (const p of (await desk.rpc("desk")).photos) await desk.rpc("desk_photo", { photo: p.id, ok: true });
  const found = await desk.rpc("desk_find", { name: " di" });
  assert.deepEqual(found.map((p) => [p.name, p.photos.length]), [["Diego", 1], ["Dina", 2]]);
  assert.deepEqual(await desk.rpc("desk_find", { name: "" }), []);
  const after = await desk.rpc("desk_photo", { photo: found[0].photos[0].id, ok: false, why: "Somebody in it didn't agree to it.", for_good: true });
  assert.deepEqual(after.files.sort(), [shown, copy].sort());
  assert.equal((await bad.rpc("hello")).news[0].why, "Somebody in it didn't agree to it.");
  await drop(after.files);
  assert.equal(sql(`select count(*) from storage.objects where bucket_id='people' and name in ('${shown}','${copy}')`), "0");
  assert.equal(sql(`select count(*) from storage.objects where name='${fine}'`), "1");
  assert.deepEqual((await desk.rpc("desk")).files, []);
  // somebody who is removed leaves files behind: they go too
  await desk.rpc("desk_person", { who: other.id, what: "remove" });
  assert.deepEqual((await desk.rpc("desk")).files, [fine]);
});

test("a face that isn't sent again stays as it was", async () => {
  const ana = await member("Ana", { face: "f07" });
  assert.equal((await ana.rpc("save_profile", { profile: { name: "Ana", town: "Venice" } })).person.face, "f07");
});

test("anybody can write to the desk, and get a case number", async () => {
  const send = (letter) => call("/rest/v1/rpc/write_to_desk", { body: { letter } });
  assert.equal((await send({ kind: "private", words: "Take my photo down", reach: "me@example.com" })).data.message, "name");
  assert.equal((await send({ kind: "question", words: "Hello there" })).data.message, "reach");
  const ok = await send({ kind: "private", words: "Take my photo down. I did not agree to it.", name: "Jo Ann", reach: "me@example.com" });
  assert.ok(ok.data.case > 0);
  assert.ok((await send({ kind: "child", words: "Somebody under 18 is in a plan" })).data.case > ok.data.case);
  const desk = await member("Desk");
  assert.equal((await desk.rpc("desk_switch", { open: false })).error, "not_yours");
  mod(desk);
  const mine = await desk.rpc("desk");
  assert.deepEqual(mine.letters.map((l) => l.kind).slice(0, 2), ["private", "child"]);
  await desk.rpc("desk_letter", { letter: ok.data.case });
  assert.equal((await desk.rpc("desk")).letters.length, mine.letters.length - 1);
  assert.equal((await desk.rpc("desk_switch", { open: false })).open, false);
  assert.equal((await desk.rpc("plan_meetup", plan())).error, "closed");
  assert.ok((await send({ kind: "question", words: "Is it open?", reach: "me@example.com" })).data.case, "letters stopped when plans were closed");
  assert.equal((await desk.rpc("desk_switch", { open: true })).open, true);
});

test("somebody who was removed can't come back with the same mailbox", async () => {
  const [bad, desk] = [await member("Bad", { email: "bad.person+one@gmail.com" }), await member("Desk")];
  mod(desk);
  await desk.rpc("desk_person", { who: bad.id, what: "remove" });
  assert.equal(sql(`select count(*) from auth.users where id='${bad.id}'`), "0");
  assert.equal((await bad.rpc("hello")).person, null);
  const again = await signUp("badperson@gmail.com");
  assert.equal((await again.rpc("save_profile", { profile: { name: "New", born: "1990-01-01", rules: true } })).error, "barred");
  assert.ok(!sql("select string_agg(mail, ' ') from hl.barred").includes("@"), "a mailbox was kept in plain text");
});

test("who came: counted once somebody else says so, not before the meetup", async () => {
  const [ana, ben, cy, dot] = [await member("Ana"), await member("Ben"), await member("Cy"), await member("Dot")];
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  for (const p of [ben, cy]) await p.rpc("join_meetup", { meetup: m.id });
  assert.equal((await ana.rpc("who_came", { meetup: m.id, people: [ben.id] })).error, "not_yet");
  sql(`update hl.meetups set at = now() - interval '2 hours' where id = '${m.id}'`);
  assert.equal((await dot.rpc("who_came", { meetup: m.id, people: [ben.id] })).error, "not_in");
  assert.equal((await dot.rpc("join_meetup", { meetup: m.id })).error, "over");
  await ana.rpc("who_came", { meetup: m.id, people: [ben.id, ana.id, dot.id] });
  await cy.rpc("who_came", { meetup: m.id, people: [ben.id, ana.id] });
  const came = async (p) => (await p.rpc("hello")).person.came;
  assert.deepEqual([await came(ana), await came(ben), await came(cy), await came(dot)], [1, 1, 0, 0]);
  assert.equal((await ana.rpc("hello")).mine.find((x) => x.id === m.id).told, true);
});

test("deleting an account takes everything with it", async () => {
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  const other = await ben.rpc("plan_meetup", plan({ size: 4 }));
  await ben.rpc("join_meetup", { meetup: m.id });
  await ana.rpc("join_meetup", { meetup: other.id });
  await ana.rpc("say", { meetup: other.id, words: "see you there" });
  assert.deepEqual(await ana.rpc("delete_account"), { deleted: true });
  for (const q of [`auth.users where id`, `hl.people where id`, `hl.seats where person`, `hl.photos where person`, `hl.news where person`, `hl.talk where person`, `hl.meetups where planner`]) {
    assert.equal(sql(`select count(*) from ${q} = '${ana.id}'`), "0", q);
  }
  const bens = await ben.rpc("hello");
  assert.equal(bens.news.find((n) => n.kind === "off").title, "Coffee, then shops");
  assert.equal(bens.news.find((n) => n.kind === "off").who, null);
  assert.deepEqual((await ben.rpc("talk", { meetup: other.id })).talk, []);
  assert.equal((await ana.rpc("hello")).person, null, "the old sign-in still had a profile");
  assert.equal((await ana.rpc("plan_meetup", plan())).error, "no_profile");
});

test("floods are slowed down, and the switch closes everything", async () => {
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  await ben.rpc("join_meetup", { meetup: m.id });
  const answers = [];
  for (let i = 0; i < 14; i++) answers.push((await ben.rpc("say", { meetup: m.id, words: `hello ${i}` })).error);
  assert.deepEqual(answers.slice(-2), ["slow_down", "slow_down"]);
  sql("update hl.settings set value='no' where key='open'");
  assert.equal((await ben.rpc("plan_meetup", plan())).error, "closed");
  assert.deepEqual((await call("/rest/v1/rpc/meetups", { body: {} })).data, { open: false, meetups: [] });
  assert.equal((await ben.rpc("hello")).open, false);
  sql("update hl.settings set value='yes' where key='open'");
});

test("old things are thrown away", async () => {
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const lost = await signUp();
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  await ben.rpc("join_meetup", { meetup: m.id });
  await ben.rpc("say", { meetup: m.id, words: "bye" });
  sql(`update hl.meetups set at = now() - interval '31 days' where id='${m.id}'; update auth.users set created_at = now() - interval '8 days' where id in ('${lost.id}','${ana.id}'); update hl.settings set value='2000-01-01' where key='tidied';`);
  await ana.rpc("hello");
  assert.equal(sql(`select count(*) from hl.talk where meetup='${m.id}'`), "0");
  assert.equal(sql(`select count(*) from auth.users where id='${lost.id}'`), "0");
  assert.equal(sql(`select count(*) from auth.users where id='${ana.id}'`), "1");
});

/* ---------- what a stranger with some code could try ---------- */

test("photos can't be listed, linked to, swapped or put in place in another way", async () => {
  const [ana, eve, desk] = [await member("Ana"), await member("Eve"), await member("Desk")];
  mod(desk);
  const storage = (path, who, body, more = {}) => call(`/storage/v1/object/${path}`, { token: who && who.token, body, ...more });
  const mine = () => `${ana.id}/${randomUUID()}.jpg`;
  const [shown, early] = [mine(), mine()];
  // an address for a later upload, asked for before the photo is there
  assert.ok((await storage(`upload/sign/people/${early}`, ana, {}, { headers: { "x-upsert": "true" } })).status >= 400, "an upload link was handed out");
  await ana.upload(shown, Buffer.concat([JPG, Buffer.from("a nice portrait")]));
  assert.equal((await ana.rpc("add_photo", { path: shown })).length, 1);
  for (const p of (await desk.rpc("desk")).photos) await desk.rpc("desk_photo", { photo: p.id, ok: true });
  assert.equal(await eve.sees(shown), true);
  // no list of people through their folders
  for (const how of [["list/people", { prefix: "", limit: 100 }], ["list/people", { prefix: `${ana.id}/`, limit: 100 }], ["list-v2/people", { prefix: "", limit: 100 }]]) {
    const { data } = await storage(how[0], eve, how[1]);
    assert.ok(!JSON.stringify(data).includes(ana.id.slice(0, 13)) && !JSON.stringify(data).includes(shown.slice(-20)), `${how[0]}: ${JSON.stringify(data).slice(0, 200)}`);
  }
  assert.equal((await storage("list/people", ana, { prefix: `${ana.id}/`, limit: 100 })).data.length, 1, "my own folder can be listed, for deleting it");
  // no links that go on working after a block
  for (const who of [eve, ana, desk]) {
    const { data } = await storage("sign/people", who, { expiresIn: 60, paths: [shown] });
    assert.ok(!(data && data[0] && data[0].signedURL), "a link was handed out");
    assert.ok((await storage(`sign/people/${shown}`, who, { expiresIn: 60 })).status >= 400);
  }
  // the checked file stays the one that was checked
  const other = Buffer.concat([JPG, Buffer.from("something else")]);
  assert.ok((await ana.upload(shown, other)).status >= 400);
  assert.ok((await call(`/storage/v1/object/people/${shown}`, { token: ana.token, raw: other, headers: { "Content-Type": "image/jpeg", "x-upsert": "true" } })).status >= 400);
  assert.ok((await call(`/storage/v1/object/people/${shown}`, { method: "PUT", token: ana.token, raw: other, headers: { "Content-Type": "image/jpeg" } })).status >= 400);
  const spare = mine();
  await ana.upload(spare, other);
  for (const how of ["move", "copy"]) assert.ok((await storage(how, ana, { bucketId: "people", sourceKey: spare, destinationKey: `${ana.id}/${randomUUID()}.jpg` })).status >= 400, how);
  await storage("people", ana, { prefixes: [shown] }, { method: "DELETE" });
  assert.ok((await ana.upload(shown, other)).status >= 400, "another photo took the place of a checked one");
  assert.equal(await eve.sees(shown), false);
  // and if a file did change some other way, nobody sees it
  sql(`update hl.photos set tag = 'another file' where path = '${shown}'`);
  assert.equal(await eve.sees(shown), false);
});

test("at the same moment is no way around a limit", async () => {
  const [bad, ...many] = [await member("Bad"), ...(await Promise.all(Array.from({ length: 6 }, (_, i) => member(`P${"abcdef"[i]}`))))];
  const answers = await Promise.all(many.map((p) => bad.rpc("report", { about: { kind: "person", id: p.id, why: "young" } })));
  assert.equal(answers.filter((a) => a.thanks).length, 2, JSON.stringify(answers));
  assert.equal(sql(`select count(*) from hl.people where paused and id in (${many.map((p) => `'${p.id}'`).join(",")})`), "2");
});

test("spots that aren't in the app: every try counts, and they can't hold up the others", async () => {
  const ana = await member("Ana");
  const tries = [];
  for (let i = 0; i < 4; i++) tries.push((await ana.rpc("plan_meetup", plan({ place: { ...SPOT, id: `n99${i}` } }))).error);
  assert.deepEqual(tries, ["not_in_app", "not_in_app", "not_in_app", "slow_down"]);
  assert.ok(Number(sql("select count(*) from pg_locks where locktype = 'advisory' and classid = 1230")) === 0);
});

test("nothing endless gets stored", async () => {
  const [ana, ben] = [await member("Ana"), await member("Ben")];
  const m = await ana.rpc("plan_meetup", plan({ size: 4 }));
  await ben.rpc("join_meetup", { meetup: m.id });
  const { talk } = await ana.rpc("say", { meetup: m.id, words: "hello" });
  assert.equal((await ben.rpc("report", { about: { kind: "talk", id: `${" ".repeat(200000)}${talk[0].id}`, why: "rude" } })).thanks, true);
  assert.equal(sql(`select ref from hl.reports where by = '${ben.id}'`), String(talk[0].id));
  assert.equal((await ben.rpc("report", { about: { kind: "person", id: "x".repeat(5000), why: "rude" } })).error, "gone");
  await call("/auth/v1/user", { method: "PUT", token: ben.token, body: { data: { junk: "x".repeat(900000) } } });
  assert.equal(sql(`select length(raw_user_meta_data::text) from auth.users where id = '${ben.id}'`), "2", "an account was used as storage");
});

test("the letter box can't be filled up so that urgent letters bounce", async () => {
  const send = (letter, from, token) => call("/rest/v1/rpc/write_to_desk", { body: { letter }, token, headers: { "cf-connecting-ip": from } });
  const filler = { kind: "question", words: "Hello there", reach: "me@example.com" };
  const first = await Promise.all(Array.from({ length: 8 }, (_, i) => send(filler, `2001:db8:1:1::${i + 1}`)));
  assert.equal(first.filter((r) => r.data.case).length, 6);
  assert.equal((await send(filler, "2001:db8:1:1::99")).data.message, "slow_down", "one connection counted as many senders");
  for (let block = 2; block < 14; block++) await Promise.all(Array.from({ length: 6 }, () => send(filler, `2001:db8:1:${block}::1`)));
  assert.equal((await send(filler, "198.51.100.7")).data.message, "slow_down");
  const urgent = await send({ kind: "private", words: "Take my photo down please", name: "Jo Ann", reach: "me@example.com" }, "198.51.100.8");
  assert.ok(urgent.data.case > 0, "an urgent letter bounced");
  const ana = await member("Ana");
  assert.ok((await send(filler, "198.51.100.9", ana.token)).data.case > 0, "somebody with a profile was shut out by strangers");
  const desk = await member("Desk");
  mod(desk);
  const { letters } = await desk.rpc("desk");
  assert.ok(letters.some((l) => l.id === urgent.data.case), "the urgent letter was buried");
  sql("delete from hl.letters where reach = 'me@example.com'");
});

test("a pause can't be shaken off by deleting the account, and ends when nothing was wrong", async () => {
  const [bad, ana, desk] = [await member("Bad", { email: "bad.again@example.test" }), await member("Ana"), await member("Desk")];
  mod(desk);
  const about = async (id) => (await desk.rpc("desk")).reports.filter((r) => (r.about ? r.about.id === id : r.copy.id === id));
  await ana.rpc("report", { about: { kind: "person", id: bad.id, why: "unsafe" } });
  await ana.rpc("report", { about: { kind: "person", id: bad.id, why: "young" } });
  assert.equal((await bad.rpc("hello")).person.paused, true);
  const [one, two] = await about(bad.id);
  await desk.rpc("desk_report", { report: one.id, what: "nothing" });
  assert.equal((await bad.rpc("hello")).person.paused, true, "another report is still open");
  await desk.rpc("desk_report", { report: two.id, what: "nothing" });
  assert.equal((await bad.rpc("hello")).person.paused, false, "nothing was wrong, and the pause stayed");
  // a pause by a person stays until a person ends it
  await desk.rpc("desk_person", { who: bad.id, what: "pause" });
  await ana.rpc("report", { about: { kind: "person", id: bad.id, why: "rude" } });
  await desk.rpc("desk_report", { report: (await about(bad.id))[0].id, what: "nothing" });
  assert.equal((await bad.rpc("hello")).person.paused, true);
  await ana.rpc("report", { about: { kind: "person", id: bad.id, why: "unsafe" } });
  await bad.rpc("delete_account");
  const fresh = await signUp("bad.again@example.test");
  const profile = { name: "New", born: "1990-01-01", rules: true };
  assert.equal((await fresh.rpc("save_profile", { profile })).error, "barred");
  assert.deepEqual(await desk.rpc("desk_find", { name: "Bad.Again@example.test" }), [{ barred: true, mail: "bad.again@example.test" }]);
  assert.equal((await ana.rpc("desk_letin", { mail: "bad.again@example.test" })).error, "not_yours");
  await desk.rpc("desk_report", { report: (await about(bad.id))[0].id, what: "remove" });
  assert.equal(sql("select until is null from hl.barred order by at desc limit 1"), "t", "removed after they had left");
  assert.equal((await fresh.rpc("save_profile", { profile })).error, "barred");
  assert.deepEqual(await desk.rpc("desk_letin", { mail: " Bad.Again@example.test " }), { done: true });
  assert.equal((await fresh.rpc("save_profile", { profile })).person.name, "New");
  assert.deepEqual((await desk.rpc("desk_find", { name: "bad.again@example.test" })).map((p) => p.name), ["New"]);
});

test("the desk keeps the file when a child is in danger, and lets everything of somebody under 18 go", async () => {
  const [bad, kid, ana, desk] = [await member("Bad"), await member("Kid"), await member("Ana"), await member("Desk")];
  mod(desk);
  const put = async (who, mark) => { const path = `${who.id}/${randomUUID()}.jpg`; await who.upload(path, Buffer.concat([JPG, Buffer.from(mark)])); await who.rpc("add_photo", { path }); return path; };
  const [worst, selfie] = [await put(bad, "worst"), await put(kid, "selfie")];
  // seen while checking new photos: nobody else has seen it yet
  assert.equal((await desk.rpc("report", { about: { kind: "photo", id: worst, why: "child" } })).thanks, true);
  assert.equal((await ana.rpc("report", { about: { kind: "photo", id: selfie, why: "child" } })).error, "gone", "somebody else can't report what they can't see");
  await desk.rpc("desk_photo", { photo: (await desk.rpc("desk")).photos.find((p) => p.path === selfie).id, ok: true });
  await ana.rpc("report", { about: { kind: "photo", id: selfie, why: "young" } });
  for (const who of [bad, kid]) await desk.rpc("desk_person", { who: who.id, what: "remove" });
  const { files } = await desk.rpc("desk");
  assert.ok(files.includes(selfie) && !files.includes(worst), JSON.stringify(files));
  await call("/storage/v1/object/people", { method: "DELETE", token: desk.token, body: { prefixes: [...files, worst] } });
  assert.deepEqual([await desk.sees(worst), await desk.sees(selfie), await ana.sees(worst)], [true, false, false]);
});

test("an email address that is deleted is really gone, also from the sign-in log", async () => {
  const everywhere = (mail) => sql(`select (select count(*) from auth.users where email = '${mail}') + (select count(*) from auth.audit_log_entries where payload::text like '%${mail}%')`);
  const ana = await member("Ana", { email: "ana.leaves@example.test" });
  assert.notEqual(everywhere("ana.leaves@example.test"), "0");
  await ana.rpc("delete_account");
  assert.equal(everywhere("ana.leaves@example.test"), "0");
  const kid = await signUp("kid.leaves@example.test");
  assert.deepEqual(await kid.rpc("save_profile", { profile: { name: "Kid", born: "2015-01-01", rules: true } }), { young: true });
  assert.equal(everywhere("kid.leaves@example.test"), "0");
  const half = await signUp("half.way@example.test");
  sql(`update auth.users set created_at = now() - interval '8 days' where id = '${half.id}'; update hl.settings set value = (now() - interval '2 days')::text where key = 'tidied'`);
  await (await member("Ben")).rpc("hello");
  assert.equal(everywhere("half.way@example.test"), "0");
});
