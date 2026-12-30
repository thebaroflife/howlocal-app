// The parts of Meetups that need no screen: days and times, the words for each refusal, and the line to the backend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { addDays, ago, calendarFile, clock, daysFor, dayParts, firstPick, friendText, inviteText, laClock, momentAt, startTimes, whenLine } from "../js/community/when.js";
import { ideasFor, newsLine, REASONS, sayError, seatsLine } from "../js/community/words.js";
import { FACES, faceSvg } from "../js/community/faces.js";
import { fit } from "../js/community/photos.js";
import { joined } from "../js/community/feed.js";
import { Cloud } from "../js/community/cloud.js";
import { CloudError } from "../js/community/errors.js";
import { openOnDay } from "../js/profiles.js";
import { safeStorage } from "../js/store.js";
import { fakeStorage } from "./helpers.mjs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
// What a later file writes again takes the place of what an earlier one had.
const [FIRST, SECOND] = ["20261230110000_meetups", "20261230120000_reviews"].map((name) => read(`supabase/migrations/${name}.sql`));
const SQL = SECOND + FIRST;
// Wednesday, December 30, 2026, 3 pm in Los Angeles.
const NOW = Date.UTC(2026, 11, 30, 23, 0);

/* ---- days and times ---- */

test("a day and a time are always Los Angeles ones, also when the clocks change", () => {
  assert.equal(new Date(momentAt("2027-01-09", 12 * 60 + 30)).toISOString(), "2027-01-09T20:30:00.000Z");
  assert.equal(new Date(momentAt("2027-07-09", 18 * 60)).toISOString(), "2027-07-10T01:00:00.000Z");
  // the clocks go forward on March 14, 2027 and back on November 7
  for (const day of ["2027-03-13", "2027-03-14", "2027-03-15", "2027-11-06", "2027-11-07", "2027-11-08"]) {
    for (const min of [6 * 60, 12 * 60, 22 * 60]) {
      const la = laClock(momentAt(day, min));
      assert.deepEqual([la.key, la.min], [day, min]);
    }
  }
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("days and times read the way people say them", () => {
  assert.deepEqual([0, 750, 720, 1080, 1439].map(clock), ["12 am", "12:30 pm", "12 pm", "6 pm", "11:59 pm"]);
  assert.equal(whenLine("2026-12-31T02:00:00Z", NOW), "Today at 6 pm");
  assert.equal(whenLine("2026-12-31T20:00:00Z", NOW), "Tomorrow at 12 pm");
  assert.equal(whenLine("2027-01-09T20:30:00Z", NOW), "Sat, Jan 9 at 12:30 pm");
  assert.equal(dayParts("2027-01-09", NOW).weekday, "Sat");
  assert.deepEqual([0, 5, 90, 26 * 60, 5 * 1440].map((min) => ago(NOW - min * 60000, NOW)), ["just now", "5 min ago", "1 h ago", "Yesterday", "Dec 25"]);
});

test("a spot's hours decide which times are offered", () => {
  assert.deepEqual(openOnDay("Mo-Fr 11:00-21:00; Sa-Su 10:00-22:00", 5), [[600, 1320]]);
  assert.deepEqual(openOnDay("Mo-Fr 09:00-17:00", 5), []); // no rule names Saturday: closed
  assert.deepEqual(openOnDay("08:00-14:00", 2), [[480, 840]]);
  assert.deepEqual(openOnDay("Mo-Su 11:00-21:00; Tu off", 1), []);
  assert.deepEqual(openOnDay("Mo-Fr 11:00-15:00; Mo-Th 17:00-21:00", 0), [[660, 900], [1020, 1260]]);
  assert.deepEqual(openOnDay("Mo-Su 11:00-21:00; Fr 11:00-23:00", 4), [[660, 1380]]);
  assert.deepEqual(openOnDay("Mo-Su 17:00-02:00; PH off", 6), [[1020, 1560]]);
  assert.deepEqual(openOnDay("24/7", 3), [[0, 1440]]);
  for (const odd of ["", "sunrise-sunset", "Mo-Fr 9-5", "Jan-Mar: 10:00-12:00"]) assert.equal(openOnDay(odd, 0), null, odd);

  const sat = startTimes("Mo-Fr 11:00-21:00; Sa-Su 10:00-14:00", "2027-01-09", NOW);
  assert.deepEqual([sat.times[0], sat.times.at(-1), sat.known], [600, 13 * 60, true]); // nobody is sent somewhere that is about to close
  assert.deepEqual(startTimes("Mo-Fr 11:00-21:00", "2027-01-09", NOW), { times: [], known: true, closed: true });
  assert.equal(startTimes("", "2027-01-09", NOW).known, false);
  // today: not in the past, and with time to get there
  assert.equal(startTimes("24/7", "2026-12-30", NOW).times[0], 16 * 60);
  for (const { times } of daysFor("24/7", NOW)) assert.ok(times.every((t) => t >= 6 * 60 && t <= 22 * 60));
  assert.equal(startTimes("24/7", "2027-01-05", NOW).times.at(-1), 22 * 60);
});

test("the first pick is the coming weekend, at a usual hour", () => {
  assert.deepEqual(firstPick(daysFor("Mo-Su 11:00-21:00", NOW), "eat"), { day: "2027-01-02", min: 18 * 60 + 30 });
  assert.deepEqual(firstPick(daysFor("Mo-Fr 07:00-15:00", NOW), "coffee"), { day: "2026-12-31", min: 10 * 60 });
  assert.equal(firstPick(daysFor("Mo-Su off", NOW), "eat"), null);
});

const MEET = { id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", at: "2027-01-09T20:30:00Z", title: "Dumplings; then records, twice", size: 4, place: { name: "Paper Moon", addr: "12 Moon Street, Los Angeles", lat: 34.05, lon: -118.24 } };

test("the calendar file and the text for a friend", () => {
  const file = calendarFile(MEET, { link: "https://example.com/?meetup=1", now: NOW });
  assert.match(file, /DTSTART:20270109T203000Z\r\nDTEND:20270109T220000Z\r\n/);
  assert.match(file, /SUMMARY:Dumplings\\; then records\\, twice\r\n/);
  assert.ok(file.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75));
  const text = friendText(MEET, NOW);
  assert.match(text, /at Paper Moon, 12 Moon Street, Los Angeles, Sat, Jan 9 at 12:30 pm\./);
  assert.match(text, /query=34\.05,-118\.24$/);
  assert.ok(!text.includes("Dumplings"));
  assert.match(file.replace(/\r\n /g, ""), /Plans can change\\, so look in the app before you leave/);
  // An invite is read later, so it never says "tomorrow".
  const at = new Date(MEET.at).getTime();
  assert.equal(inviteText(MEET, "https://example.com/?meetup=1", at - 24 * 3600000), "Dumplings; then records, twice. Sat, Jan 9 at 12:30 pm, Paper Moon. Come along on HowLocal: https://example.com/?meetup=1");
});

/* ---- words ---- */

test("every refusal the backend knows has its own sentence", () => {
  const lost = sayError(new CloudError("server"));
  const inside = ["what"]; // can't happen from the app's own screens
  for (const [, code] of SQL.matchAll(/hl\.fail\('(\w+)'\)/g)) {
    if (!inside.includes(code)) assert.notEqual(sayError(new CloudError(code)), lost, code);
  }
  assert.equal(sayError(new Error("boom")), lost);
  assert.equal(sayError(null), lost);
});

test("every reason and every kind of news of the backend has words", () => {
  const reasons = SQL.match(/why_ not in \(([^)]+)\)/)[1].match(/\w+/g);
  assert.deepEqual(REASONS.map(([id]) => id).sort(), reasons.sort());
  const kinds = new Set([...SQL.matchAll(/hl\.tell\([^,]+, (?:case when m\.ask then '(\w+)' else '(\w+)' end|'(\w+)')/g)].flatMap((m) => m.slice(1)).filter(Boolean));
  for (const [, one] of SECOND.matchAll(/(?:hl\.tell_review\([^']*|select [^;']*, )'(\w+)'/g)) if (/^(heart|answer|answer_too|media_no|review_no)$/.test(one)) kinds.add(one);
  assert.ok(["heart", "answer", "answer_too", "media_no", "review_no"].every((kind) => kinds.has(kind)), [...kinds].join());
  for (const kind of [...kinds, "off", "photo_no", "warning", "report_done"]) assert.ok(newsLine({ kind, title: "Tacos", who: { name: "Ana" }, why: "" }), kind);
  assert.equal(newsLine({ kind: "something new" }), null);
});

test("seats, ideas and faces", () => {
  assert.deepEqual([[1, 2], [2, 2], [3, 6], [6, 6]].map(([taken, size]) => seatsLine({ in: taken, size, people: [] })), ["1 seat open", "Both seats are taken", "3 of 6 in", "Full, 6 of 6"]);
  for (const group of ["eat", "coffee", "music", "nothing we know"]) for (const idea of ideasFor(group)) assert.ok(idea.length >= 3 && idea.length <= 60, idea);
  assert.equal(new Set(FACES.map((id) => faceSvg(id))).size, 12);
  assert.deepEqual(FACES, Array.from({ length: 12 }, (_, i) => `f${String(i + 1).padStart(2, "0")}`));
  assert.deepEqual(fit(4000, 3000), [1080, 810]);
  assert.deepEqual(fit(600, 800), [600, 800]);
});

/* ---- the line to the backend ---- */

function line(answers, start = null) {
  const calls = [];
  const storage = safeStorage(fakeStorage());
  if (start) storage.set("hl.account", start);
  let t = NOW;
  const cloud = new Cloud({
    url: "https://x.example/",
    key: "public-key",
    storage,
    now: () => t,
    fetcher: async (url, init) => {
      const path = url.replace("https://x.example", "");
      calls.push({ path, method: init.method, headers: init.headers, body: init.body });
      const answer = answers(path, init, calls.length);
      if (answer instanceof Error) throw answer;
      const [status, data] = answer;
      return new Response(data === undefined ? null : JSON.stringify(data), { status });
    },
  });
  return { cloud, calls, storage, later: (ms) => { t += ms; } };
}
const USER = "0b9f1c52-1111-4a4a-8a8a-000000000001";
const SIGNED = (n = 1) => ({ access_token: `t${n}`, refresh_token: `r${n}`, expires_in: 3600, user: { id: USER, email: "jo@example.com" } });
const KEPT = { token: "t1", refresh: "r1", until: NOW + 3600000, id: USER, email: "jo@example.com" };
const refused = (promise, code) => assert.rejects(promise, (err) => err instanceof CloudError && err.code === code, code);

test("signing in: the code goes out, comes back, and the sign-in stays on the phone", async () => {
  const { cloud, calls, storage } = line((path) => (path.startsWith("/auth/v1/verify") ? [200, SIGNED()] : [200, {}]));
  let heard = 0;
  cloud.onChange(() => { heard += 1; });
  await refused(cloud.sendCode("not an address"), "email");
  assert.equal(calls.length, 0);
  await cloud.sendCode(" jo@example.com ");
  assert.deepEqual(JSON.parse(calls[0].body), { email: "jo@example.com", create_user: true });
  assert.equal(calls[0].headers.Authorization, undefined);
  await refused(cloud.checkCode("jo@example.com", "123"), "code");
  await cloud.checkCode("jo@example.com", "123 456");
  assert.equal(JSON.parse(calls[1].body).token, "123456");
  assert.deepEqual(cloud.session, { id: USER, email: "jo@example.com" });
  assert.equal(heard, 1);
  await cloud.rpc("hello", { step: 2 });
  assert.equal(calls[2].headers.Authorization, "Bearer t1");
  await cloud.signOut();
  assert.equal(cloud.session, null);
  assert.equal(storage.get("hl.account"), null);
  assert.equal(heard, 2);

  const gone = line(() => [200, {}], KEPT);
  await gone.cloud.signOut({ gone: true });
  assert.deepEqual([gone.cloud.session, gone.calls.length], [null, 0]);
});

test("a sign-in is renewed once, also when several calls need it at the same time", async () => {
  const { cloud, calls, later } = line((path) => (path.includes("refresh_token") ? [200, SIGNED(2)] : [200, { fine: true }]), KEPT);
  await cloud.rpc("hello");
  assert.equal(calls.length, 1);
  later(3599000);
  await Promise.all([cloud.rpc("hello"), cloud.rpc("meetups"), cloud.rpc("talk")]);
  assert.equal(calls.filter((c) => c.path.includes("grant_type=refresh_token")).length, 1);
  assert.deepEqual(calls.slice(2).map((c) => c.headers.Authorization), ["Bearer t2", "Bearer t2", "Bearer t2"]);
});

test("a sign-in the backend no longer takes: renewed once, then signed out", async () => {
  const works = line((path, init) => (path.includes("refresh_token") ? [200, SIGNED(2)] : init.headers.Authorization === "Bearer t2" ? [200, { ok: 1 }] : [401, { message: "JWT expired" }]), KEPT);
  assert.deepEqual(await works.cloud.rpc("hello"), { ok: 1 });
  const gone = line((path) => (path.includes("refresh_token") ? [400, { error_code: "refresh_token_not_found" }] : [401, { message: "JWT expired" }]), KEPT);
  await refused(gone.cloud.rpc("hello"), "sign_in");
  assert.equal(gone.cloud.session, null);
  // no connection is no reason to sign anybody out
  const off = line((path) => (path.includes("refresh_token") ? new TypeError("network") : [401, {}]), KEPT);
  await refused(off.cloud.rpc("hello"), "offline");
  assert.ok(off.cloud.session);
});

test("answers that aren't an answer", async () => {
  const cases = [
    [[400, { code: "P0001", message: "full" }], "full"],
    [[400, { code: "P0001", message: "something else entirely" }], "server"],
    [[500, { message: "full" }], "server"],
    [[429, {}], "slow_down"],
    [[429, { error_code: "over_email_send_rate_limit" }], "codes_wait"],
    [[403, { error_code: "otp_expired", msg: "Token has expired or is invalid" }], "code"],
    [[400, { error_code: "email_address_not_authorized" }], "no_mail"],
    [[500, { error_code: "unexpected_failure", msg: "Error sending magic link email" }], "no_mail"],
    [[404, "<html>"], "server"],
    [new TypeError("Failed to fetch"), "offline"],
  ];
  for (const [answer, code] of cases) await refused(line(() => answer).cloud.rpc("hello"), code);
});

test("photos: into my own folder, fetched with my own sign-in, kept at hand, and only the ones I may see", async () => {
  const { cloud, calls } = line((path) => {
    if (path.includes("/object/authenticated/")) return path.includes("no.jpg") ? [400, { error: "not_found" }] : [200, "the file"];
    if (path.includes("/list/")) return [200, [{ name: "a.jpg", id: "1" }, { name: "folder", id: null }]];
    return [200, {}];
  }, KEPT);
  const path = await cloud.upload(new Blob(["x"], { type: "image/jpeg" }));
  assert.match(path, new RegExp(`^${USER}/[0-9a-f-]{36}\\.jpg$`));
  assert.equal(calls[0].headers["Content-Type"], "image/jpeg");
  const [one, twice, no] = await Promise.all([cloud.photo("one.jpg"), cloud.photo("one.jpg"), cloud.photo("no.jpg")]);
  assert.match(one, /^blob:/);
  assert.deepEqual([twice, no], [one, ""]);
  assert.equal(calls.length, 3, "the same photo was asked for twice");
  assert.equal(calls[1].path, "/storage/v1/object/authenticated/people/one.jpg");
  assert.equal(calls[1].headers.Authorization, `Bearer ${KEPT.token}`);
  assert.equal(await cloud.photo("one.jpg"), one);
  assert.equal(calls.length, 3);
  assert.equal(await cloud.photo("no.jpg"), "", "a no isn't kept: it may be checked by now");
  assert.equal(calls.length, 4);
  assert.deepEqual(await cloud.myFiles(), [`${USER}/a.jpg`]);
  await cloud.dropFiles([path, "one.jpg"]);
  assert.deepEqual([calls.at(-1).method, JSON.parse(calls.at(-1).body)], ["DELETE", { prefixes: [path, "one.jpg"] }]);
  await assert.rejects(fetch(one), "a photo that was deleted stayed at hand");
  const out = line(() => [200, "x"]);
  assert.equal(await out.cloud.photo("one.jpg"), ""); // signed out: nothing is asked
  assert.equal(out.calls.length, 0);
});

test("a no that the backend wanted to count is still a no", async () => {
  await refused(line(() => [200, { refused: "not_in_app" }]).cloud.rpc("plan_meetup"), "not_in_app");
});

test("without an address and a key it is off", () => {
  assert.equal(new Cloud({ storage: safeStorage(fakeStorage()) }).on, false);
  assert.equal(line(() => [200, {}]).cloud.on, true);
});

/* ---- shipping ---- */

test("everything the app loads is saved for offline, and the saved list has no dead ends", () => {
  const sw = read("sw.js");
  const shell = [...sw.slice(sw.indexOf("SHELL"), sw.indexOf("];")).matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
  for (const file of shell) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
  const needed = [...readdirSync(new URL("../js", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`), ...readdirSync(new URL("../js/community", import.meta.url)).filter((f) => f.endsWith(".js") && !f.startsWith("practice")).map((f) => `js/community/${f}`)];
  for (const file of needed) assert.ok(shell.includes(file), `${file} is missing in sw.js`);
});

test("nothing secret is in the settings", () => {
  const config = read("js/config.js");
  assert.ok(!/sb_secret|service_role|eyJ[A-Za-z0-9_-]{20}/.test(config));
});

test("a quiet look at the Feed keeps what was loaded below, unless something would be missing in between", () => {
  const at = (...days) => days.map((d) => ({ id: `r${d}`, at: `2026-12-${String(d).padStart(2, "0")}T12:00:00Z` }));
  const ids = (list) => list.map((r) => r.id).join(" ");
  assert.equal(ids(joined(at(30, 29, 28), at(29, 28, 27, 26), true)), "r30 r29 r28 r27 r26");
  assert.equal(ids(joined(at(30, 29), at(28, 27), true)), "r30 r29", "there may be others between the two lists");
  assert.equal(ids(joined(at(30, 28), at(29, 28, 27), true)), "r30 r28 r27", "one that was deleted is gone");
  assert.equal(ids(joined(at(30, 29), at(29, 28), false)), "r30 r29", "the backend says that this is all");
  assert.equal(ids(joined([], at(29), true)), "");
  assert.equal(ids(joined(at(30), [], true)), "r30");
});
