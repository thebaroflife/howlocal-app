// A stand-in for the backend that lives inside the page: for the preview, for the tests of the screens, and
// for trying everything without an account. Nothing here goes over the internet.
// The real one is supabase/migrations/20261230110000_meetups.sql. Both have to answer the same, with the same
// names, the same limits and the same short words when they refuse. Change one, change the other.
import { haversineMi, destination } from "../geo.js";
import { normalizeElement } from "../places.js";
import { C, G, L, P, R, dice, shade, sky } from "../draw.js";
import { faceSvg } from "./faces.js";
import { CloudError } from "./errors.js";
import { momentOf } from "../moments.js";
import { reviewPart, seedReviews } from "./practice-reviews.js";

export const PRACTICE_CODE = "123456";
const RULES = "2026-12-30";
const KEEP = { db: "hl.practice", who: "hl.practice.session", file: "hl.practice.file." };
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MAX_FILE = 1500000;
const MAX_FILES = 12;
const MAX_REVIEW_FILE = 9000000;

// The backend keeps a longer list, as fingerprints, so that nobody has to read it. For practice a few plain
// words are enough: the first ones are refused, the second ones only bring a warning.
export const TEST_WORDS = { hard: ["nudes", "escort", "porn", "onlyfans"], careful: ["cashapp", "venmo", "zelle", "telegram", "whatsapp", "bitcoin"] };

const empty = () => ({
  open: true, tidied: 0, last: 0,
  users: [], people: [], photos: [], places: [], meetups: [], seats: [], talk: [], came: [], news: [], blocks: [],
  reports: [], letters: [], badFiles: [], moderators: [], barred: [], acts: [], files: {}, examples: [],
  reviews: [], media: [], hearts: [], answers: [], shut: [], owners: {}, // `owners`: whose a file in a review is
});

/* ---------- small helpers ---------- */

const fail = (code) => {
  throw new CloudError(code);
};
const by = (...keys) => (a, b) => {
  for (const key of keys) {
    const [x, y] = [key(a), key(b)];
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
};
const letters = (text) => [...text].length; // an emoji counts as one
const cut = (text, most) => [...text].slice(0, most).join("");
// What the database makes of a value in a letter or a plan: words stay words, nothing stays nothing.
const text = (value) => (value == null ? null : typeof value === "object" ? JSON.stringify(value) : String(value));
const number = (value) => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
// Times are kept as numbers and answered the way the database writes them.
const iso = (t) => (t == null ? null : new Date(t).toISOString().replace("Z", "+00:00"));
const TIMES = ["at", "made_at", "seen_at", "off_at", "checked_at", "changed_at"];
const record = (row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, TIMES.includes(key) ? iso(value) : value]));

// crypto.randomUUID is missing on pages without https, so the number is put together here.
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const hex = [...b].map((v) => v.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

// A fingerprint, to tell whether two things are the same without keeping them. Good enough for practice only.
function mark(words) {
  const roll = dice(words);
  return [roll(), roll(), roll()].map((v) => Math.floor(v * 4294967296).toString(16).padStart(8, "0")).join("") + words.length.toString(16);
}

function mailMark(mail) {
  let [name, host = ""] = mail.toLowerCase().split("@");
  name = name.split("+")[0];
  if (host === "gmail.com" || host === "googlemail.com") [name, host] = [name.replaceAll(".", ""), "gmail.com"];
  return mark(`${name}@${host}`);
}

// The day and the hour in Los Angeles, wherever the phone is.
const CLOCK = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" });
function inLA(t) {
  const part = Object.fromEntries(CLOCK.formatToParts(t).map((p) => [p.type, p.value]));
  return { day: `${part.year}-${part.month}-${part.day}`, hour: Number(part.hour) };
}

// A day like 1990-05-05 that really exists, or null.
function realDay(value) {
  const day = text(value) || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const t = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === day ? day : null;
}

function eighteen(born) {
  const day = `${Number(born.slice(0, 4)) + 18}${born.slice(4)}`;
  return realDay(day) || day.replace("-02-29", "-02-28");
}

function moment(value) {
  const words = (text(value) || "").trim().replace(" ", "T");
  if (!/^\d{4}-\d{2}-\d{2}/.test(words)) return null;
  // Without a time zone the database takes it as UTC, so the phone's own zone must not creep in.
  const t = Date.parse(words.includes("T") && !/T.*(Z|[+-]\d\d:?\d\d)$/i.test(words) ? `${words}Z` : words);
  return Number.isFinite(t) ? Math.floor(t / MINUTE) * MINUTE : null;
}

const SWAP = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };
// Looks at single words and at two in a row ("cash app"), also when they are dressed up ("nud3s").
function hasWord(words, list) {
  const one = words.split(/[^\p{L}\p{N}@$!']+/u)
    .map((w) => w.toLowerCase().replace(/[013457@$!]/g, (c) => SWAP[c]).replace(/[^a-z]/g, ""))
    .filter(Boolean);
  const all = [...one, ...one.slice(1).map((w, i) => one[i] + w)];
  return all.some((w) => [w, w.replace(/(.)\1{2,}/g, "$1"), w.replace(/(.)\1{2,}/g, "$1$1")].some((form) => list.includes(form)));
}

const HIDDEN = /[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g;
const LINK = /(https?:|www\.|[a-z0-9-]\.(com|net|org|info|app|link|xyz|ru|cn|shop|site|online|gg|ly|tv|biz|club|vip|top|io)(\/|[^a-z]|$))/i;
// Tidies something a person typed and refuses what doesn't belong. `chat` lets contact details through.
function clean(value, least, most, chat = false) {
  let t = (text(value) || "").replace(HIDDEN, "");
  t = t.replace(/[ \t\u00A0]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/^[ \n]+|[ \n]+$/g, "");
  if (!chat) t = t.replaceAll("\n", " ");
  if (letters(t) < least) fail("empty");
  if (letters(t) > most) fail("too_long");
  if (!chat && (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t) || /(\+?\d[\s().-]*){9,}/.test(t))) fail("contact");
  if (LINK.test(t.replace(/[^\s@/]+@[^\s@/]+\.[a-z]{2,}/gi, " "))) fail("link"); // an email address isn't a link
  if (hasWord(t, TEST_WORDS.hard)) fail("words");
  return t;
}
// For reports and letters, which are kept as they were written.
const plainWords = (value, most) => cut((text(value) || "").replace(/[\u0001-\u0008\u000B-\u001F]/g, ""), most);
const trim = (words) => words.replace(/^ +| +$/g, "");

async function asDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${blob.type};base64,${btoa(raw)}`;
}

/* ---------- what the functions share. `x` is one call: { db, me (an id or null), now } ---------- */

const personOf = (x, id) => x.db.people.find((p) => p.id === id) || null;
const meetupOf = (x, id) => x.db.meetups.find((m) => m.id === id) || null;
const seatOf = (x, m, id) => x.db.seats.find((s) => s.meetup === m.id && s.person === id) || null;
const seatsOf = (x, m, ...states) => x.db.seats.filter((s) => s.meetup === m.id && states.includes(s.state));
const isMod = (x) => x.me != null && x.db.moderators.includes(x.me);
const apart = (x, one, other) => x.db.blocks.some((b) => (b.by === one && b.who === other) || (b.by === other && b.who === one));
const nextId = (x) => (x.db.last += 1);
const photosOf = (x, id) => x.db.photos.filter((f) => f.person === id).sort(by((f) => f.pos, (f) => f.made_at));
const myPhotos = (x, id) => photosOf(x, id).map((f) => ({ id: f.id, path: f.path, state: f.state, why: f.why }));
const isMember = (x) => !!(personOf(x, x.me) && !personOf(x, x.me).paused);
const talkOpen = (x, m) => m.state === "on" && x.now < m.at + DAY;

const signedIn = (x) => x.me || fail("sign_in");
const needMod = (x) => isMod(x) || fail("not_yours");
// The person asking. Refuses when they aren't signed in, have no profile, or are paused.
function need(x) {
  if (!x.db.open) fail("closed");
  signedIn(x);
  const me = personOf(x, x.me) || fail("no_profile");
  if (me.paused) fail("paused");
  return me;
}

function countAct(x, what, perMinute, perDay) {
  const mine = x.db.acts.filter((a) => a.person === x.me && a.what === what);
  if (mine.filter((a) => a.at > x.now - DAY).length >= perDay) fail("tomorrow");
  if (mine.filter((a) => a.at > x.now - MINUTE).length >= perMinute) fail("slow_down");
  x.db.acts.push({ person: x.me, what, at: x.now });
}

function face(x, p) {
  const photo = photosOf(x, p.id).find((f) => f.state === "ok");
  return { id: p.id, name: p.name, face: p.face, step: p.step, came: p.came, photo: photo ? photo.path : null };
}
const faceOf = (x, id) => {
  const p = personOf(x, id);
  return p ? face(x, p) : null;
};

const tell = (x, person, kind, { meetup = null, review = null, title = "", who = null, why = "" } = {}) =>
  x.db.news.push({ id: nextId(x), person, kind, meetup, review, title, who, why, read: false, at: x.now });
const tellOf = (x, person, kind, m, who = null, why = "") => tell(x, person, kind, { meetup: m.id, title: m.title, who, why });

// A meetup as the list shows it. Names and faces are only for people with a profile (`member`).
function card(x, m, member) {
  const spot = x.db.places.find((s) => s.id === m.place);
  const seat = x.me ? seatOf(x, m, x.me) : null;
  const seated = seatsOf(x, m, "in");
  const faces = !member ? [] : seated
    .map((s) => ({ s, p: personOf(x, s.person) }))
    .filter(({ p }) => !p.paused && !apart(x, p.id, x.me))
    .sort(by(({ p }) => (p.id === m.planner ? 0 : 1), ({ s }) => s.in_at))
    .map(({ p }) => face(x, p));
  const planner = x.me != null && x.me === m.planner;
  return {
    id: m.id, title: m.title, at: iso(m.at), size: m.size, ask: m.ask, state: m.state, in: seated.length,
    place: { id: spot.id, name: spot.name, lat: spot.lat, lon: spot.lon, group: spot.grp, label: spot.label, addr: spot.addr, hours: spot.hours },
    people: faces,
    more: seated.length - faces.length,
    me: planner ? "planner" : seat ? seat.state : "",
    asks: planner ? seatsOf(x, m, "asked").length : 0,
    unread: seat && seat.state === "in" && x.now < m.at + DAY
      ? x.db.talk.filter((t) => t.meetup === m.id && t.id > seat.read_to && !t.gone && t.person !== x.me && (t.person == null || !apart(x, t.person, x.me))).length
      : 0,
    told: !!(seat && seat.told_at != null),
  };
}

// Calls a meetup off and tells everybody who was in or had asked.
function callOff(x, m, why = "") {
  if (m.state !== "on") return;
  Object.assign(m, { state: "off", off_at: x.now });
  for (const s of seatsOf(x, m, "in", "asked")) if (s.person !== m.planner) tellOf(x, s.person, "off", m, m.planner, why);
}

// Takes somebody out of everything that is still to come.
function clearPlans(x, id) {
  const ahead = x.db.meetups.filter((m) => m.state === "on" && m.at > x.now);
  for (const m of ahead.filter((m) => m.planner === id)) callOff(x, m);
  for (const m of ahead.filter((m) => m.planner !== id)) {
    const seat = seatOf(x, m, id);
    if (!seat || !["in", "asked"].includes(seat.state)) continue;
    seat.state = "out";
    tellOf(x, m.planner, "left", m);
  }
}

function dropMeetups(x, gone) {
  const ids = new Set(x.db.meetups.filter(gone).map((m) => m.id));
  if (!ids.size) return;
  x.db.meetups = x.db.meetups.filter((m) => !ids.has(m.id));
  for (const list of ["seats", "talk", "came"]) x.db[list] = x.db[list].filter((row) => !ids.has(row.meetup));
  for (const n of x.db.news) if (ids.has(n.meetup)) n.meetup = null;
}

// Somebody is gone, and everything that was theirs goes along, also what they said.
function dropUser(x, id) {
  const { db } = x;
  db.users = db.users.filter((u) => u.id !== id);
  if (!personOf(x, id)) return;
  dropMeetups(x, (m) => m.planner === id);
  part.dropUser(x, id);
  db.people = db.people.filter((p) => p.id !== id);
  for (const list of ["photos", "seats", "news"]) db[list] = db[list].filter((row) => row.person !== id);
  db.came = db.came.filter((c) => c.about !== id && c.by !== id);
  db.blocks = db.blocks.filter((b) => b.by !== id && b.who !== id);
  db.moderators = db.moderators.filter((m) => m !== id);
  db.examples = db.examples.filter((e) => e !== id);
  db.talk = db.talk.filter((t) => t.person !== id);
  for (const n of db.news) if (n.who === id) n.who = null;
}

// What nobody needs any more goes away by itself, once a day.
function tidy(x) {
  const { db, now } = x;
  if (db.tidied >= now - DAY) return;
  db.tidied = now;
  const old = new Set(db.meetups.filter((m) => m.at < now - 30 * DAY).map((m) => m.id));
  db.talk = db.talk.filter((t) => !old.has(t.meetup));
  db.acts = db.acts.filter((a) => a.at >= now - 2 * DAY);
  db.news = db.news.filter((n) => n.at >= now - 60 * DAY);
  dropMeetups(x, (m) => m.at < now - 365 * DAY);
  const kept = (row) => row.state !== "done" || row.done_at >= now - 365 * DAY;
  db.reports = db.reports.filter(kept);
  db.letters = db.letters.filter(kept);
  for (const u of db.users.filter((u) => u.made_at < now - 7 * DAY && !personOf(x, u.id))) dropUser(x, u.id);
}

// Takes a photo down, and every exact copy of it when it must not come back.
function dropFile(x, path, why, forGood) {
  const f = x.db.photos.find((f) => f.path === path) || {};
  part.takeOff(x, [path], forGood ? part.neverAgain(x, [x.db.files[path], f.tag]) : [], why);
}

const BROKE = "It broke the house rules.";
// The worst reports put something out of sight at once, until somebody at the desk has looked.
const hides = (why) => ["child", "private", "sexual", "minor"].includes(why);
// True while an open report, other than this one, keeps something out of sight.
const held = (x, kind, ref, but = 0) => x.db.reports.some((r) => r.state === "open" && r.id !== but && r.kind === kind && r.ref === String(ref) && hides(r.why));
// The desk has looked at this very thing and found nothing wrong. Then the next report still reaches the desk, but it hides
// nothing and pauses nobody by itself. Only somebody else who says that they are in it, or that a child is in danger, may
// know more than the last one did.
const answered = (x, kind, ref, why) => x.db.reports.some((r) => r.outcome === "nothing" && r.kind === kind && r.ref === String(ref) && (r.by === x.me || (r.why === why && !["private", "child"].includes(why))));
// New photos for the desk. One that a report has put out of sight waits with that report.
const newPhotos = (x) => x.db.photos.filter((f) => f.state === "waiting" && !held(x, "photo", f.path));

// Closes reports, and answers the people who sent them.
function closeReports(x, which, what) {
  const list = x.db.reports.filter((r) => r.state === "open" && which.includes(r.id));
  for (const id of new Set(list.map((r) => r.by))) if (id !== x.me && personOf(x, id)) tell(x, id, "report_done", { why: what === "nothing" ? "no_rule" : "action" });
  for (const r of list) Object.assign(r, { state: "done", outcome: what, done_at: x.now, done_by: x.me });
}

function maySee(x, path) {
  if (!x.me) return false;
  if (path.split("/")[0] === x.me || isMod(x)) return true;
  const photo = x.db.photos.find((f) => f.path === path && f.state === "ok");
  return !!photo && x.db.open && isMember(x) && !personOf(x, photo.person).paused && !apart(x, photo.person, x.me);
}

// A photo of somebody lies in their own folder, and a file in a review in the folder of that review.
const ownerOf = (x, path) => x.db.owners[path] || path.split("/")[0];
// A file that belongs to a child safety report has to be kept.
const kept = (x, path) => x.db.reports.some((r) => r.why === "child" && (r.ref === path || JSON.stringify(r.copy).includes(path)));
const mayDrop = (x, path) => !!x.me && (ownerOf(x, path) === x.me || isMod(x)) && !kept(x, path);

/* ---------- what the app can call: the same names as in the backend ---------- */

const part = reviewPart({ BROKE, TEST_WORDS, apart, by, clean, closeReports, countAct, cut, face, faceOf, fail, hasWord, held, hides, inLA, isMember, isMod, iso, kept, need, needMod, nextId, number, ownerOf, personOf, record, signedIn, tell, text, uuid });
const OPEN_TO_ALL = ["meetups", "meetup", "write_to_desk", ...part.openToAll];
const DESK_FIRST = ["child", "young", "minor", "private", "unsafe"];

const calls = {
  // Everything about me: my profile, my meetups, my news.
  hello(x, { step } = {}) {
    signedIn(x);
    const { db, now } = x;
    const me = personOf(x, x.me);
    if (!me) return { person: null, news: [], mine: [], desk: null, open: db.open };
    const fits = Number.isInteger(step) && step >= 0 && step <= 5;
    if (me.seen_at < now - HOUR || (fits && step !== me.step)) Object.assign(me, { seen_at: now, step: fits ? step : me.step });
    tidy(x);
    return {
      open: db.open,
      person: { id: me.id, name: me.name, town: me.town, line: me.line, face: me.face, step: me.step, came: me.came, paused: me.paused, photos: myPhotos(x, me.id) },
      news: db.news.filter((n) => n.person === me.id).sort(by((n) => -n.at, (n) => -n.id)).slice(0, 30).map((n) => ({
        id: n.id, kind: n.kind, at: iso(n.at), read: n.read, meetup: n.meetup, review: n.review || null, title: n.title, why: n.why,
        who: n.who && !apart(x, n.who, me.id) ? faceOf(x, n.who) : null,
      })),
      mine: db.meetups
        .filter((m) => ["in", "asked"].includes((seatOf(x, m, me.id) || {}).state) && m.at > now - 7 * DAY && (m.state === "on" || m.off_at > now - 2 * DAY))
        .sort(by((m) => m.at))
        .map((m) => card(x, m, !me.paused)),
      reviewed: Object.fromEntries(db.reviews.filter((r) => r.person === me.id).map((r) => [r.place, r.id])),
      desk: isMod(x)
        ? {
            photos: newPhotos(x).length + part.newMedia(x).length,
            reports: [...db.reports, ...db.letters].filter((r) => r.state === "open").length,
          }
        : null,
    };
  },

  // Makes or changes my profile. The first time it needs a birth date and a yes to the house rules.
  save_profile(x, { profile } = {}) {
    signedIn(x);
    if (!x.db.open) fail("closed");
    const me = personOf(x, x.me);
    if (me && me.paused) fail("paused");
    countAct(x, "profile", 10, 60);
    const p = profile || {};
    const name = clean(p.name, 1, 20);
    const town = clean(p.town, 0, 30);
    const line = clean(p.line, 0, 90);
    const drawn = text(p.face) ?? (me ? me.face : "f01");
    if (/[0-9@#$%^&*()_+=[\]{}|\\/<>:;"!?~`,]/.test(name) || !/\p{L}/u.test(name)) fail("name");
    if (/[0-9@#$%^&*()_+=[\]{}|\\/<>:;"!?~`]/.test(town)) fail("town");
    if (!/^f(0[1-9]|1[0-2])$/.test(drawn)) fail("face");
    if (me) {
      Object.assign(me, { name, town, line, face: drawn });
      return calls.hello(x);
    }
    const user = x.db.users.find((u) => u.id === x.me);
    if (user && shutOut(x, user.email)) fail("barred");
    const born = realDay(p.born);
    if (!born || born < "1900-01-01" || born > new Date(x.now).toISOString().slice(0, 10)) fail("born");
    if (eighteen(born) > inLA(x.now).day) {
      dropUser(x, x.me); // under 18: nothing is kept, not even the email address
      return { young: true };
    }
    if (text(p.rules) !== "true") fail("rules");
    if (!user) fail("sign_in"); // the account is gone, only the old sign-in is left
    x.db.people.push({
      id: x.me, name, town, line, face: drawn, step: Math.min(5, Math.max(0, Math.round(number(p.step) ?? 0))),
      came: 0, paused: false, pause_why: "", rules: RULES, adult_at: x.now, made_at: x.now, seen_at: x.now,
    });
    return calls.hello(x);
  },

  // A photo of mine that was just uploaded. Three at most.
  add_photo(x, { path } = {}) {
    const me = need(x);
    countAct(x, "photo", 8, 20);
    if (typeof path !== "string" || path.split("/")[0] !== me.id || !x.db.files[path] || x.db.owners[path]) fail("no_file");
    if (x.db.badFiles.includes(x.db.files[path])) fail("not_this_photo");
    const mine = photosOf(x, me.id);
    if (mine.length >= 3) fail("three");
    if (!mine.some((f) => f.path === path)) {
      x.db.photos.push({
        id: uuid(), person: me.id, path, tag: x.db.files[path], pos: Math.max(0, ...mine.map((f) => f.pos)) + 1, state: "waiting", why: "",
        made_at: x.now, checked_at: null, checked_by: null,
      });
    }
    return myPhotos(x, me.id);
  },

  drop_photo(x, { photo } = {}) {
    signedIn(x);
    x.db.photos = x.db.photos.filter((f) => f.id !== photo || f.person !== x.me);
    return myPhotos(x, x.me);
  },

  // The one that goes in the circle.
  first_photo(x, { photo } = {}) {
    const me = need(x);
    const mine = photosOf(x, me.id);
    if (mine.some((f) => f.id === photo)) mine.forEach((f, i) => (f.pos = f.id === photo ? 0 : i + 1));
    return myPhotos(x, me.id);
  },

  // Somebody's profile, for people with a profile of their own.
  person(x, { who } = {}) {
    const me = need(x);
    const p = personOf(x, who);
    if (!p || (p.paused && p.id !== me.id) || x.db.blocks.some((b) => b.by === p.id && b.who === me.id)) fail("gone");
    return {
      id: p.id, name: p.name, town: p.town, line: p.line, face: p.face, step: p.step, came: p.came,
      since: inLA(p.made_at).day.slice(0, 7),
      photos: photosOf(x, p.id).filter((f) => f.state === "ok").map((f) => f.path),
      planned: x.db.meetups.filter((m) => m.planner === p.id && m.state === "on" && m.at > x.now).sort(by((m) => m.at)).map((m) => card(x, m, true)),
      reviews: x.db.reviews.filter((r) => r.person === p.id && !r.gone).sort(by((r) => -r.made_at)).slice(0, 5).map((r) => part.card(x, r, true)),
      reviewed: x.db.reviews.filter((r) => r.person === p.id && !r.gone).length,
      me: p.id === me.id,
      blocked: x.db.blocks.some((b) => b.by === me.id && b.who === p.id),
    };
  },

  // The meetups that are coming up. Anybody can see the plans; only people with a profile see who is in.
  meetups(x, { near } = {}) {
    tidy(x);
    if (!x.db.open) return { open: false, meetups: [] };
    const [lat, lon] = [number((near || {}).lat), number((near || {}).lon)];
    const list = x.db.meetups
      .filter((m) => m.state === "on" && m.at > x.now - 30 * MINUTE && !personOf(x, m.planner).paused && (!x.me || !apart(x, m.planner, x.me)))
      .map((m) => {
        const spot = x.db.places.find((s) => s.id === m.place);
        return { m, dist: lat == null || lon == null ? null : haversineMi(lat, lon, spot.lat, spot.lon) };
      })
      .sort(by(({ dist }) => (lat == null || (dist != null && dist <= 100) ? 0 : 1), ({ m }) => m.at))
      .slice(0, 80)
      .sort(by(({ m }) => m.at));
    return { open: true, meetups: list.map(({ m, dist }) => ({ ...card(x, m, isMember(x)), dist })) };
  },

  meetup(x, { id } = {}) {
    const m = meetupOf(x, id);
    if (!m || (x.me && apart(x, m.planner, x.me))) fail("gone");
    const mine = x.me ? (seatOf(x, m, x.me) || {}).state : "";
    if (m.state === "off" && !["in", "asked"].includes(mine)) fail("gone");
    if (personOf(x, m.planner).paused) fail("gone");
    const member = isMember(x);
    return {
      ...card(x, m, member),
      note: member ? m.note : "",
      planner: member ? m.planner : null,
      waiting: x.me !== m.planner ? [] : seatsOf(x, m, "asked")
        .sort(by((s) => s.made_at))
        .map((s) => personOf(x, s.person))
        .filter((p) => !p.paused && !apart(x, p.id, x.me))
        .map((p) => ({ ...face(x, p), line: p.line, town: p.town })),
      talk: mine === "in" && x.now < m.at + DAY,
    };
  },

  plan_meetup(x, { plan } = {}) {
    const me = need(x);
    const want = plan || {};
    const size = want.size == null ? 2 : number(want.size);
    const title = clean(want.title, 3, 60);
    const note = clean(want.note, 0, 240);
    const at = moment(want.at);
    if (at == null) fail("when");
    if (at < x.now + 30 * MINUTE) fail("too_soon");
    if (at > x.now + 45 * DAY) fail("too_far");
    const { hour } = inLA(at);
    if (hour < 6 || hour > 22) fail("hours");
    if (!Number.isInteger(size) || size < 2 || size > 8) fail("size");
    // The same plan twice is one plan: the answer got lost on the way and somebody tapped again.
    const twin = x.db.meetups.find((m) => m.planner === me.id && m.state === "on" && m.place === (want.place || {}).id && m.at === at && m.title === title && m.size === size);
    if (twin) return calls.meetup(x, { id: twin.id });
    if (x.db.meetups.filter((m) => m.planner === me.id && m.state === "on" && m.at > x.now).length >= 3) fail("three_plans");
    countAct(x, "plan", 3, 8);
    const spot = x.spot(want.place || {});
    const m = { id: uuid(), planner: me.id, place: spot.id, at, title, note, size, ask: size === 2 || text(want.ask) === "true", state: "on", made_at: x.now, off_at: null };
    x.db.meetups.push(m);
    x.db.seats.push({ meetup: m.id, person: me.id, state: "in", made_at: x.now, in_at: x.now, read_to: 0, told_at: null });
    return calls.meetup(x, { id: m.id });
  },

  call_off(x, { meetup } = {}) {
    signedIn(x);
    const m = meetupOf(x, meetup);
    if (!m || m.planner !== x.me) fail("not_yours");
    if (m.at < x.now) fail("over");
    callOff(x, m);
    return calls.hello(x);
  },

  // "I'm in", or "Can I come?" when the planner says yes to each person first.
  join_meetup(x, { meetup } = {}) {
    const me = need(x);
    const m = meetupOf(x, meetup);
    if (!m || m.state !== "on" || apart(x, m.planner, me.id) || personOf(x, m.planner).paused) fail("gone");
    if (m.at < x.now) fail("over");
    const seat = seatOf(x, m, me.id);
    const was = seat ? seat.state : "";
    if (["in", "asked"].includes(was)) return calls.meetup(x, { id: m.id });
    // Nobody ends up at a table with somebody they blocked. They are not told why.
    if (["no", "removed"].includes(was) || seatsOf(x, m, "in").some((s) => apart(x, s.person, me.id))) fail("not_this_one");
    if (seatsOf(x, m, "in").length >= m.size) fail("full");
    countAct(x, "join", 6, 25);
    const now = { state: m.ask ? "asked" : "in", in_at: m.ask ? null : x.now, made_at: x.now, read_to: Math.max(0, ...x.db.talk.filter((t) => t.meetup === m.id).map((t) => t.id)) };
    if (seat) Object.assign(seat, now);
    else x.db.seats.push({ meetup: m.id, person: me.id, told_at: null, ...now });
    tellOf(x, m.planner, m.ask ? "asked" : "joined", m, me.id);
    return calls.meetup(x, { id: m.id });
  },

  answer_ask(x, { meetup, who, yes } = {}) {
    const me = need(x);
    const m = meetupOf(x, meetup);
    if (!m || m.planner !== me.id) fail("not_yours");
    if (m.state !== "on") fail("gone");
    const seat = seatOf(x, m, who);
    if (!seat || seat.state !== "asked" || personOf(x, who).paused) fail("gone");
    if (yes) {
      if (m.at < x.now) fail("over");
      if (seatsOf(x, m, "in").length >= m.size) fail("full");
      if (seatsOf(x, m, "in").some((s) => apart(x, s.person, who))) fail("not_this_one");
      Object.assign(seat, { state: "in", in_at: x.now });
      tellOf(x, who, "yes", m, me.id);
    } else {
      seat.state = "no";
      tellOf(x, who, "no", m);
    }
    return calls.meetup(x, { id: m.id });
  },

  leave_meetup(x, { meetup } = {}) {
    signedIn(x);
    const m = meetupOf(x, meetup) || fail("gone");
    if (m.planner === x.me) fail("call_it_off");
    const seat = seatOf(x, m, x.me);
    const was = seat ? seat.state : "";
    if (!["in", "asked"].includes(was)) return calls.hello(x);
    if (m.at < x.now) fail("over");
    seat.state = "out";
    if (was === "in" && m.state === "on") tellOf(x, m.planner, "left", m, x.me);
    return calls.hello(x);
  },

  // The planner takes somebody out. They can't come back into this one.
  take_out(x, { meetup, who } = {}) {
    const me = need(x);
    const m = meetupOf(x, meetup);
    if (!m || m.planner !== me.id || who === me.id) fail("not_yours");
    const seat = seatOf(x, m, who);
    if (seat && ["in", "asked"].includes(seat.state)) {
      seat.state = "removed";
      if (m.state === "on" && m.at > x.now) tellOf(x, who, "removed", m);
    }
    return calls.meetup(x, { id: m.id });
  },

  // The talk of a meetup, only for the people who are in.
  talk(x, { meetup, after } = {}) {
    const me = need(x);
    const m = meetupOf(x, meetup);
    const seat = m && seatOf(x, m, me.id);
    if (!seat || seat.state !== "in") fail("not_in");
    const all = x.db.talk.filter((t) => t.meetup === m.id).sort(by((t) => t.id));
    const list = all.filter((t) => t.id > (number(after) ?? 0) && (t.person == null || !apart(x, t.person, me.id))).slice(-200);
    seat.read_to = Math.max(seat.read_to, ...all.map((t) => t.id));
    return {
      talk: list.map((t) => ({ id: t.id, at: iso(t.at), words: t.gone ? "" : t.words, gone: t.gone, careful: t.careful, who: faceOf(x, t.person) })),
      open: talkOpen(x, m),
    };
  },

  say(x, { meetup, words } = {}) {
    const me = need(x);
    const m = meetupOf(x, meetup);
    if (!m || (seatOf(x, m, me.id) || {}).state !== "in") fail("not_in");
    if (m.state !== "on" || x.now > m.at + DAY) fail("talk_closed");
    const said = clean(words, 1, 500, true);
    countAct(x, "say", 12, 300);
    // The same words again within a minute: the answer got lost on the way and somebody tapped again.
    const twin = x.db.talk.filter((t) => t.meetup === m.id && t.person === me.id && t.words === said && t.at > x.now - MINUTE).pop();
    if (twin) return calls.talk(x, { meetup: m.id, after: twin.id - 1 });
    const id = nextId(x);
    x.db.talk.push({ id, meetup: m.id, person: me.id, words: said, careful: hasWord(said, TEST_WORDS.careful), gone: false, down: false, at: x.now });
    return calls.talk(x, { meetup: m.id, after: id - 1 });
  },

  // After a meetup, everybody who was in can say who came. The first time somebody else says so, it counts.
  who_came(x, { meetup, people } = {}) {
    const me = need(x);
    const m = meetupOf(x, meetup);
    const mine = m && seatOf(x, m, me.id);
    if (!mine || mine.state !== "in" || m.state !== "on") fail("not_in");
    if (x.now < m.at) fail("not_yet");
    if (x.now > m.at + 7 * DAY) fail("over");
    for (const { person } of seatsOf(x, m, "in")) {
      if (person === me.id || !(people || []).includes(person)) continue;
      const said = x.db.came.filter((c) => c.meetup === m.id && c.about === person);
      if (!said.length) personOf(x, person).came += 1;
      if (!said.some((c) => c.by === me.id)) x.db.came.push({ meetup: m.id, about: person, by: me.id });
    }
    mine.told_at = x.now;
    return calls.hello(x);
  },

  news_read(x, { ids } = {}) {
    signedIn(x);
    for (const n of x.db.news) if (n.person === x.me && (!Array.isArray(ids) || ids.includes(n.id))) n.read = true;
    return null;
  },

  // After a block neither of the two sees the other. Answers with the plans they still share, to leave or not.
  block_person(x, { who } = {}) {
    if (!personOf(x, x.me)) fail("no_profile");
    if (who === x.me || !personOf(x, who)) fail("gone");
    if (!x.db.blocks.some((b) => b.by === x.me && b.who === who)) x.db.blocks.push({ by: x.me, who, at: x.now });
    part.partWays(x, x.me, who);
    const ahead = x.db.meetups.filter((m) => m.at > x.now);
    const step = (m, id, state) => {
      const seat = seatOf(x, m, id);
      if (!seat || !["in", "asked"].includes(seat.state)) return false;
      seat.state = state;
      return true;
    };
    // Out of my own plans, and out of the way in theirs. Of my own they still know when and where.
    const knew = [];
    for (const m of ahead) {
      if (m.planner === x.me && m.state === "on" && step(m, who, "removed")) knew.push(m);
      if (m.planner === who) step(m, x.me, "out");
    }
    const both = (m) => [x.me, who].every((id) => (seatOf(x, m, id) || {}).state === "in");
    const cards = (list) => list.sort(by((m) => m.at)).map((m) => card(x, m, true));
    return { shared: cards(ahead.filter((m) => m.state === "on" && both(m))), mine: cards(knew) };
  },

  unblock_person(x, { who } = {}) {
    signedIn(x);
    x.db.blocks = x.db.blocks.filter((b) => b.by !== x.me || b.who !== who);
    return null;
  },

  blocked_people(x) {
    signedIn(x);
    return x.db.blocks.filter((b) => b.by === x.me).sort(by((b) => -b.at)).map((b) => personOf(x, b.who)).map((p) => ({ id: p.id, name: p.name, face: p.face }));
  },

  // Tells the desk about a person, one of their photos, a meetup or something that was said.
  // The report keeps its own copy, so it can still be read when the original is gone.
  report(x, { about } = {}) {
    const { kind, id, why, meetup, words } = about || {};
    const { db } = x;
    if (!personOf(x, x.me)) fail("no_profile");
    if (![...DESK_FIRST, "rude", "sexual", "fake", "made_up", "money", "no_show", "other"].includes(why)) fail("why");
    const urgent = ["child", "young"].includes(why);
    if (!isMod(x)) {
      countAct(x, "report", 5, 20);
      if (urgent) countAct(x, "report_now", 2, 3);
    }
    if (String(id).length > 120) fail("gone");
    let [whom, copy, meet] = [null, {}, null];
    if (kind === "person") {
      const p = personOf(x, id);
      if (p) {
        const { rules, adult_at, ...rest } = p;
        [whom, copy] = [p.id, { ...record(rest), photos: myPhotos(x, p.id), ...(why === "child" ? { media: part.filesOf(x, p.id) } : {}) }];
      }
    } else if (kind === "photo") {
      const f = db.photos.find((f) => f.path === id && (f.state === "ok" || (f.state === "waiting" && isMod(x))));
      if (f) [whom, copy] = [f.person, record(f)];
    } else if (kind === "meetup") {
      const m = meetupOf(x, id);
      if (m) [whom, copy, meet] = [m.planner, { ...record(m), spot: db.places.find((s) => s.id === m.place).name }, m.id];
    } else if (kind === "talk") {
      // Only somebody who can read the talk can report from it. The lines around it come along.
      const t = db.talk.find((t) => String(t.id) === String(id));
      if (t && (seatOf(x, { id: t.meetup }, x.me) || {}).state === "in") {
        const around = db.talk.filter((a) => a.meetup === t.meetup && a.id >= t.id - 15 && a.id <= t.id + 5).sort(by((a) => a.id));
        [whom, copy, meet] = [t.person, { ...record(t), around: around.map((a) => ({ who: a.person, words: a.words, at: iso(a.at) })) }, t.meetup];
      }
    } else [whom, copy] = part.reported(x, kind, id) || [null, {}];
    if (!whom || whom === x.me) fail("gone");
    if (!meet && meetup && seatOf(x, { id: meetup }, x.me)) meet = meetup;
    db.reports.push({
      id: nextId(x), by: x.me, about: whom, kind, ref: String(id), meetup: meet, why, words: plainWords(words, 600), copy,
      state: "open", outcome: "", at: x.now, done_at: null, done_by: null,
    });
    // The worst things are out of sight at once, until somebody at the desk has looked.
    const known = answered(x, kind, id, why); // asked for this report too, but its outcome is still open
    if (hides(why) && !known) {
      if (kind === "photo") db.photos.find((f) => f.path === id).state = "waiting";
      if (kind === "talk") db.talk.find((t) => String(t.id) === String(id)).gone = true;
      part.hide(x, kind, id, why);
    }
    // A child in danger, somebody who may be under 18, or three different people in a month: paused for now.
    const lately = db.reports.filter((r) => r.about === whom && r.at > x.now - 30 * DAY && r.outcome !== "nothing");
    if (!db.moderators.includes(whom) && ((urgent && !known) || new Set(lately.map((r) => r.by)).size >= 3)) pause(x, whom, "report");
    return { thanks: true };
  },

  // A letter to the desk, from anybody. Answers with the case number.
  write_to_desk(x, { letter } = {}) {
    const { kind } = letter || {};
    const words = trim(plainWords(letter && letter.words, 2000));
    const reach = trim(cut(text(letter && letter.reach) || "", 120));
    const name = trim(cut(text(letter && letter.name) || "", 80));
    if (!["private", "child", "copyright", "shop", "appeal", "question"].includes(kind)) fail("what");
    if (letters(words) < 5) fail("empty");
    if (["private", "copyright", "shop"].includes(kind) && !name) fail("name");
    if (kind !== "child" && !reach && !x.me) fail("reach");
    // Everybody in the practice copy writes from the same phone.
    if (x.db.letters.filter((l) => l.at > x.now - DAY).length >= 6) fail("slow_down");
    const id = nextId(x);
    x.db.letters.push({ id, kind, name, reach, words, person: x.me, state: "open", at: x.now, done_at: null, done_by: null });
    return { case: id };
  },

  // Deletes me and everything about me. The app deletes the photo files first.
  delete_account(x) {
    signedIn(x);
    const me = personOf(x, x.me);
    const user = x.db.users.find((u) => u.id === x.me);
    // Somebody who is paused, or reported for something serious, can't start over by deleting and signing up again.
    if (user && ((me && me.paused) || x.db.reports.some((r) => r.about === x.me && r.state === "open" && ["child", "young", "private", "unsafe", "sexual"].includes(r.why)))) {
      x.db.barred.push({ mail: mailMark(user.email), who: x.me, until: x.now + 60 * DAY });
    }
    if (me) clearPlans(x, x.me);
    dropUser(x, x.me);
    return { deleted: true };
  },

  /* ---- the desk: whoever looks after HowLocal ---- */

  desk(x) {
    needMod(x);
    const { db } = x;
    const open = (list) => list.filter((r) => r.state === "open").sort(by((r) => r.at)).slice(0, 60);
    return {
      photos: newPhotos(x).sort(by((f) => f.made_at)).slice(0, 60)
        .map((f) => ({ id: f.id, path: f.path, at: iso(f.made_at), who: faceOf(x, f.person) })),
      reports: open(db.reports).sort(by((r) => (DESK_FIRST.includes(r.why) ? 0 : 1), (r) => r.at)).map((r) => {
        const p = personOf(x, r.about);
        return {
          id: r.id, kind: r.kind, why: r.why, words: r.words, at: iso(r.at), copy: r.copy, by: faceOf(x, r.by),
          about: p ? { ...face(x, p), paused: p.paused, since: iso(p.made_at), reports: db.reports.filter((o) => o.about === p.id).length } : null,
        };
      }),
      letters: open(db.letters).sort(by((l) => (["private", "child"].includes(l.kind) ? 0 : 1), (l) => l.at))
        .map((l) => ({ id: l.id, kind: l.kind, name: l.name, reach: l.reach, words: l.words, at: iso(l.at), who: faceOf(x, l.person) })),
      paused: db.people.filter((p) => p.paused).sort((a, b) => a.name.localeCompare(b.name)).map((p) => face(x, p)),
      // Photo files that can go: taken down, or left behind by somebody who is gone.
      files: Object.keys(db.files).filter((path) => !db.owners[path] && !kept(x, path) && (db.photos.some((f) => f.path === path && f.state === "no") || !personOf(x, path.split("/")[0]))).slice(0, 100),
      ...part.desk(x),
      open: db.open,
    };
  },

  desk_media(x, args) {
    part.deskMedia(x, args);
    return calls.desk(x);
  },

  desk_take_down(x, args) {
    part.deskTakeDown(x, args);
    return calls.desk(x);
  },

  desk_put_back(x, args) {
    part.deskPutBack(x, args);
    return calls.desk(x);
  },

  // People by their first name or by the email address they sign in with, with all their photos.
  desk_find(x, { name } = {}) {
    needMod(x);
    const want = trim(text(name) || "").toLowerCase();
    if (!want) return [];
    const mail = want.includes("@");
    if (mail && shutOut(x, want)) return [{ barred: true, mail: want }];
    const its = (p) => (x.db.users.find((u) => u.id === p.id) || { email: "" }).email.toLowerCase();
    return x.db.people.filter((p) => (mail ? its(p) === want : p.name.toLowerCase().startsWith(want))).sort(by((p) => p.name, (p) => p.made_at)).slice(0, 40).map((p) => ({
      ...face(x, p), town: p.town, line: p.line, paused: p.paused, since: iso(p.made_at), photos: myPhotos(x, p.id), reports: x.db.reports.filter((o) => o.about === p.id).length,
    }));
  },

  // Lets an email address back in.
  desk_letin(x, { mail } = {}) {
    needMod(x);
    const mark = mailMark(trim(text(mail) || ""));
    if (!x.db.barred.some((b) => b.mail === mark)) fail("gone");
    x.db.barred = x.db.barred.filter((b) => b.mail !== mark);
    return { done: true };
  },

  desk_letter(x, { letter } = {}) {
    needMod(x);
    const found = x.db.letters.find((l) => l.id === number(letter) && l.state === "open");
    if (found) Object.assign(found, { state: "done", done_at: x.now, done_by: x.me });
    return calls.desk(x);
  },

  // Closes or opens planning, joining and talking for everybody.
  desk_switch(x, { open } = {}) {
    needMod(x);
    x.db.open = !!open;
    return calls.desk(x);
  },

  desk_photo(x, { photo, ok, why, for_good } = {}) {
    needMod(x);
    const f = x.db.photos.find((f) => f.id === photo) || fail("gone");
    if (ok) Object.assign(f, { state: held(x, "photo", f.path) ? "waiting" : "ok", why: "", checked_at: x.now, checked_by: x.me });
    else dropFile(x, f.path, cut(text(why) || "", 120), !!for_good);
    return calls.desk(x);
  },

  desk_person(x, { who, what } = {}) {
    needMod(x);
    if (x.db.moderators.includes(who)) fail("not_yours");
    const p = personOf(x, who);
    if (!["pause", "unpause", "warn", "remove"].includes(what)) fail("what");
    if (p && what === "pause") pause(x, who, "desk");
    if (p && what === "unpause") Object.assign(p, { paused: false, pause_why: "" });
    if (what === "unpause") x.db.barred = x.db.barred.filter((b) => b.who !== who || !b.until);
    if (p && what === "warn") tell(x, who, "warning");
    if (p && what === "remove") {
      const user = x.db.users.find((u) => u.id === who);
      if (user) x.db.barred.push({ mail: mailMark(user.email), who, until: null });
      clearPlans(x, who);
      dropUser(x, who);
    } else if (what === "remove") for (const b of x.db.barred) if (b.who === who) b.until = null; // they had left already
    return calls.desk(x);
  },

  // Closes a report. what: "nothing", "take_down" (what was reported), "pictures" (only those of a review), "warn" and
  // "pause" (what was reported goes, and the person hears about it or is paused), or "remove" (the person). Everybody who
  // reported the same thing is answered, but a child in danger is always looked at by itself.
  desk_report(x, { report, what } = {}) {
    needMod(x);
    const { db } = x;
    const r = db.reports.find((r) => r.id === number(report) && r.state === "open") || fail("gone");
    if (!["nothing", "take_down", "pictures", "warn", "pause", "remove"].includes(what) || (what === "take_down" && r.kind === "person") || (what === "pictures" && r.kind !== "review")) fail("what");
    const bad = hides(r.why);
    const same = (o) => o.kind === r.kind && o.ref === r.ref;
    const picture = (o) => r.kind === "review" && part.isPictureOf(x, o, r.ref);
    let also = () => false;
    if (["take_down", "warn", "pause"].includes(what)) {
      if (r.kind === "photo") dropFile(x, r.ref, BROKE, bad);
      else if (r.kind === "meetup") {
        const m = meetupOf(x, r.ref);
        if (m) callOff(x, m, "desk");
      } else if (r.kind === "talk") {
        for (const t of db.talk) if (String(t.id) === r.ref) Object.assign(t, { gone: true, down: true });
      } else part.takeDown(x, r, bad);
      // Its owner may have deleted it by now. The fingerprints in the report still find every copy.
      if (bad && ["photo", "media"].includes(r.kind)) part.takeOff(x, [], part.neverAgain(x, [r.copy.tag, r.copy.poster_tag]), BROKE);
      if (r.kind !== "person") also = (o) => (o.why !== "child" || r.why === "child") && (same(o) || picture(o));
    } else if (what === "pictures") {
      part.dropPictures(x, r, bad);
      also = (o) => o.why !== "child" && ((same(o) && hides(o.why)) || picture(o));
    } else if (what === "remove") also = (o) => o.about === r.about;
    else {
      // It was fine after all: what was hidden at once comes back, unless another report still hides it or it was taken down.
      if (r.kind === "photo") for (const f of db.photos) if (f.path === r.ref && f.state === "waiting" && f.checked_at != null && !held(x, "photo", r.ref, r.id)) f.state = "ok";
      if (r.kind === "talk") for (const t of db.talk) if (String(t.id) === r.ref && !t.down && !held(x, "talk", r.ref, r.id)) t.gone = false;
      part.putBack(x, r);
      endPause(x, r);
    }
    const closed = [r.id, ...db.reports.filter((o) => o.state === "open" && also(o)).map((o) => o.id)];
    if (["warn", "pause", "remove"].includes(what)) calls.desk_person(x, { who: r.about, what });
    closeReports(x, closed, what);
    return calls.desk(x);
  },
};

function pause(x, id, why) {
  const p = personOf(x, id);
  if (!p || (p.paused && why === "report")) return;
  Object.assign(p, { paused: true, pause_why: why });
  clearPlans(x, id);
}

// No other report about them is open: a pause that came from a report ends.
function endPause(x, r) {
  if (x.db.reports.some((o) => o.about === r.about && o.state === "open" && o.id !== r.id)) return;
  const p = personOf(x, r.about);
  if (p && p.paused && p.pause_why === "report") Object.assign(p, { paused: false, pause_why: "" });
  x.db.barred = x.db.barred.filter((b) => b.who !== r.about || !b.until);
}

// This address can't be used: somebody was removed, or left while they were paused.
const shutOut = (x, mail) => x.db.barred.some((b) => b.mail === mailMark(mail) && (!b.until || b.until > x.now));

Object.assign(calls, part.calls);
export const CALLS = Object.keys(calls);

/* ---------- the class the screens talk to ---------- */

export class Practice {
  #room; // what every view of this practice copy shares
  #who = null;
  #main = true;
  #listeners = new Set();
  digits = PRACTICE_CODE.length;

  constructor({ storage = null, now = Date.now, places = null, lively = false } = {}, view = null) {
    this.practice = true;
    this.on = true;
    if (view) {
      this.#room = view.room;
      this.#who = view.id;
      this.#main = false;
      return;
    }
    const kept = storage && storage.get(KEEP.db);
    this.#room = { storage, now, places, lively, db: { ...empty(), ...kept }, pictures: new Map(), news: new Set(), timers: new Set() };
    const session = storage && storage.get(KEEP.who);
    if (session && this.db.users.some((u) => u.id === session.id)) this.#who = session.id;
    // Photos that were still waiting when the page was closed.
    if (lively) for (const f of [...this.db.photos, ...this.db.media]) if (f.state === "waiting" && !f.checked_at) this.#approveSoon(f.path);
    // A video is too big to keep on the phone: after the page was closed its still stands in, as a photo.
    for (const m of this.db.media) if (m.kind === "video" && !this.#room.pictures.has(m.path)) Object.assign(m, { kind: "photo", path: m.poster, poster: "", secs: 0 });
  }

  // The data itself, for the tests and for seed(). The screens never touch it.
  get db() {
    return this.#room.db;
  }

  now() {
    return this.#room.now();
  }

  /* ---- signing in ---- */

  get session() {
    if (!this.#who) return null;
    const user = this.db.users.find((u) => u.id === this.#who);
    return { id: this.#who, email: user ? user.email : "" };
  }

  onChange(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  // Called when one of the example people did something, or a photo was approved.
  onNews(fn) {
    this.#room.news.add(fn);
    return () => this.#room.news.delete(fn);
  }

  // For the tests: whoever wants to hear about news.
  newsFns() {
    return [...this.#room.news];
  }

  async sendCode(email) {
    this.#address(email);
  }

  async checkCode(email, code) {
    const mail = this.#address(email);
    if (String(code ?? "").replace(/\D/g, "") !== PRACTICE_CODE) fail("code");
    let user = this.db.users.find((u) => u.email === mail);
    if (!user) this.db.users.push((user = { id: uuid(), email: mail, made_at: this.now() }));
    this.#who = user.id;
    this.save();
    this.#signedChange();
    return this.session;
  }

  async signOut() {
    this.#who = null;
    this.#signedChange();
  }

  #address(email) {
    const mail = String(email ?? "").trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail) ? mail : fail("email");
  }

  #signedChange() {
    const { storage } = this.#room;
    if (this.#main && storage) {
      if (this.#who) storage.set(KEEP.who, this.session);
      else storage.remove(KEEP.who);
    }
    for (const fn of this.#listeners) fn(this.session);
  }

  /* ---- calling the backend ---- */

  async rpc(name, args) {
    if (!CALLS.includes(name)) fail("server");
    if (!this.#who && !OPEN_TO_ALL.includes(name)) fail("sign_in");
    const given = args || {};
    let spot = (want) => this.#knownSpot(want) || fail("not_in_app");
    if (name === "plan_meetup" || name === "save_review") {
      // Looking a spot up takes a moment. Everything else is checked first, without keeping anything.
      let want = null;
      this.#call(name, given, (place) => this.#knownSpot(place) || ((want = place), fail("look")), "look");
      if (want) {
        const row = await this.#lookUp(want);
        spot = () => this.#keepSpot(row);
      }
    }
    const answer = this.#call(name, given, spot);
    if (this.#main) this.#react(name, given, answer);
    return answer;
  }

  // Runs one call. When it refuses, everything it did is put back, as the database does.
  #call(name, args, spot, quiet = "") {
    const room = this.#room;
    const before = JSON.stringify(room.db);
    try {
      const answer = calls[name]({ db: room.db, me: this.#who, now: room.now(), spot }, args);
      if (quiet) room.db = JSON.parse(before);
      else if (JSON.stringify(room.db) !== before) this.save();
      return JSON.parse(JSON.stringify(answer));
    } catch (error) {
      room.db = JSON.parse(before);
      if (quiet && error.code === quiet) return null;
      throw error;
    }
  }

  // Remembers everything on this phone. Pictures are big: when there is no room left, they are the first to go
  // from the phone's storage, and stay only until the page is closed.
  save() {
    const { storage, db, pictures } = this.#room;
    if (!storage || storage.set(KEEP.db, db)) return;
    for (const path of Object.keys(db.files)) {
      const url = pictures.get(path) || storage.get(KEEP.file + path);
      if (url) pictures.set(path, url);
      storage.remove(KEEP.file + path);
    }
    storage.set(KEEP.db, db);
  }

  #knownSpot({ id }) {
    return this.db.places.find((s) => s.id === id && s.checked_at > this.now() - 14 * DAY) || null;
  }

  // The spot somebody wants to meet at. A place that isn't in the app can't be used: that keeps meetups out of homes.
  async #lookUp(want) {
    const { places } = this.#room;
    const id = text(want.id) || "";
    const [lat, lon] = [number(want.lat), number(want.lon)];
    if (!/^([nwre]\d{1,14}$|sample)/.test(id) || lat == null || lon == null || lat < 32 || lat > 43 || lon < -125 || lon > -114) fail("not_in_app");
    if (!places) return { ...want, id, lat, lon };
    let found;
    try {
      found = await places(id, lat, lon);
    } catch {
      fail("listing_check");
    }
    return found || fail("not_in_app");
  }

  #keepSpot({ id, name, lat, lon, group, label, addr, hours }) {
    const spot = { id, name: name || "", lat, lon, grp: group || "", label: label || "", addr: addr || "", hours: hours || "", checked_at: this.now() };
    const old = this.db.places.find((s) => s.id === id);
    if (old) return Object.assign(old, spot);
    this.db.places.push(spot);
    return spot;
  }

  /* ---- photos ---- */

  async upload(blob, where = "people", review = "") {
    const me = this.#who || fail("sign_in");
    const video = where === "reviews" && !!blob && blob.type === "video/mp4";
    if (!blob || (blob.type !== "image/jpeg" && !video) || !blob.size || blob.size > (where === "reviews" ? MAX_REVIEW_FILE : MAX_FILE)) fail("photo");
    // The real file store gives no reason for these: no profile, paused, or a folder that is full.
    const x = this.#look();
    const loose = where === "reviews" ? Object.keys(x.db.owners).filter((path) => x.db.owners[path] === me && !x.db.media.some((m) => m.path === path || m.poster === path)) : await this.myFiles();
    if (!isMember(x) || loose.length >= MAX_FILES) fail("server");
    if (where !== "reviews") return this.putPicture(me, await asDataUrl(blob));
    if (!x.db.reviews.some((r) => r.id === review && r.person === me && !r.gone)) fail("server");
    const path = `${review}/${uuid()}.${video ? "mp4" : "jpg"}`;
    x.db.owners[path] = me;
    if (!video) return this.putPicture(me, await asDataUrl(blob), path);
    this.#room.pictures.set(path, URL.createObjectURL(blob));
    x.db.files[path] = mark(`${blob.size} ${path}`);
    this.save();
    return path;
  }

  // Keeps a picture and answers with its path. The path is all the rest of the data knows about it.
  putPicture(owner, url, path = `${owner}/${uuid()}.jpg`) {
    const { storage, pictures, db } = this.#room;
    pictures.set(path, url);
    if (storage) storage.set(KEEP.file + path, url);
    db.files[path] = mark(url);
    this.save();
    return path;
  }

  async dropFiles(paths) {
    const { storage, pictures } = this.#room;
    const x = this.#look();
    for (const path of paths || []) {
      if (!x.db.files[path] || !mayDrop(x, path)) continue;
      delete x.db.files[path];
      delete x.db.owners[path];
      pictures.delete(path);
      if (storage) storage.remove(KEEP.file + path);
    }
    this.save();
  }

  // Every photo in this person's folder, for deleting an account completely. my_review_files() has the ones in reviews.
  async myFiles() {
    return Object.keys(this.db.files).filter((path) => this.#who && path.startsWith(`${this.#who}/`) && !this.db.owners[path]);
  }

  async photo(path, where = "people") {
    const { storage, pictures } = this.#room;
    const x = this.#look();
    if (!path || !x.db.files[path] || !(where === "reviews" ? part.maySee(x, path) : maySee(x, path))) return "";
    return pictures.get(path) || (storage && storage.get(KEEP.file + path)) || "";
  }

  #look() {
    return { db: this.db, me: this.#who, now: this.now() };
  }

  /* ---- other people ---- */

  // The same data through somebody else's eyes.
  as(id) {
    return new Practice({}, { room: this.#room, id });
  }

  // Lets somebody work at the desk. On the real backend only the database itself can do this.
  putAtDesk(id = this.#who) {
    if (id && !this.db.moderators.includes(id)) this.db.moderators.push(id);
    this.save();
  }

  // Stops everything the example people were about to do.
  stop() {
    for (const timer of this.#room.timers) clearTimeout(timer);
    this.#room.timers.clear();
  }

  #later(ms, act) {
    const { timers, news } = this.#room;
    const timer = setTimeout(async () => {
      timers.delete(timer);
      if (!(await act().catch(() => null))) return; // called off, blocked or full in the meantime: nothing happens
      for (const fn of news) fn();
    }, ms);
    timers.add(timer);
  }

  #approveSoon(path) {
    this.#later(5 * SECOND, async () => {
      const f = [...this.db.photos, ...this.db.media].find((f) => f.path === path && f.state === "waiting" && !f.checked_at);
      if (f) Object.assign(f, { state: "ok", checked_at: this.now() });
      this.save();
      return f;
    });
  }

  // The first example person who can do it, does it.
  async #someone(people, act) {
    for (const id of people) {
      const done = await act(this.as(id), id).catch(() => null);
      if (done) return done;
    }
    return null;
  }

  // The example people answer a little, so the screens can be tried alone.
  #react(name, args, answer) {
    const { lively } = this.#room;
    if (!lively) return;
    if (name === "add_photo") return this.#approveSoon(args.path);
    if (name === "add_media") return this.#approveSoon(args.what.path);
    if (name === "save_review" || name === "answer") return this.#reactReview(name, answer);
    const id = name === "plan_meetup" ? answer.id : args.meetup;
    const examples = this.db.examples;
    const say = (view, list) => view.rpc("say", { meetup: id, words: list[Math.floor(Math.random() * list.length)] });
    if (name === "plan_meetup") {
      const free = examples.slice().sort(() => Math.random() - 0.5);
      this.#later(2 * SECOND, () => this.#someone(free, (view) => view.rpc("join_meetup", { meetup: id })));
      if (!answer.ask) this.#later(4 * SECOND, () => this.#someone(this.#seatedExamples(id), (view) => say(view, HELLOS)));
    } else if (name === "say") {
      this.#later(2 * SECOND, () => this.#someone(this.#seatedExamples(id), (view) => say(view, ANSWERS)));
    } else if (name === "join_meetup" && examples.includes(answer.planner)) {
      const planner = this.as(answer.planner);
      const me = this.#who;
      if (answer.me === "asked") this.#later(2 * SECOND, () => planner.rpc("answer_ask", { meetup: id, who: me, yes: true }));
      this.#later(4 * SECOND, async () => (this.#seated(id).includes(me) ? say(planner, WELCOMES) : null));
    } else if (name === "answer_ask" && args.yes && examples.includes(args.who)) {
      this.#later(2 * SECOND, () => say(this.as(args.who), HELLOS));
    }
  }

  #reactReview(name, r) {
    const me = this.#who;
    const free = this.db.examples.slice().sort(() => Math.random() - 0.5);
    if (name === "save_review") {
      if (r.changed) return;
      this.#later(3 * SECOND, () => this.#someone(free, (view) => view.rpc("heart", { review: r.id, yes: true })));
      this.#later(6 * SECOND, () => this.#someone(free.slice().reverse(), (view) => view.rpc("answer", { review: r.id, words: any(ABOUT_YOURS) })));
    } else {
      // The writer of the review answers, or somebody else when it is my own.
      const writer = this.db.reviews.find((o) => o.id === r.id).person;
      this.#later(3 * SECOND, () => this.#someone(writer === me ? free : [writer], (view) => view.rpc("answer", { review: r.id, words: any(ABOUT_THEIRS) })));
    }
  }

  #seated(id) {
    return this.db.seats.filter((s) => s.meetup === id && s.state === "in").map((s) => s.person);
  }

  #seatedExamples(id) {
    return this.#seated(id).filter((p) => this.db.examples.includes(p)).sort(() => Math.random() - 0.5);
  }
}

const any = (list) => list[Math.floor(Math.random() * list.length)];
const ABOUT_YOURS = ["Good to know, thanks. It has been on my list.", "What would you get next time?", "Was it easy to find a seat?"];
const ABOUT_THEIRS = ["Early in the week is best, it is quiet then.", "Yes, worth the drive.", "I would start with what the people next to you are having."];
const HELLOS = ["Hi, thanks for planning this.", "Count me in. I have been meaning to try this spot.", "Looking forward to it. I will be there a few minutes early."];
const ANSWERS = ["Sounds good to me.", "Works for me. See you there.", "Good idea. I will look out for you.", "Yes, let's do that."];
const WELCOMES = ["Glad you are coming. See you there.", "Welcome. We will be near the front.", "Good to have you. Say hi when you walk in."];

/* ---------- the example people ---------- */

const LA = { lat: 34.0522, lon: -118.2437 };
const exampleId = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// `looks`: how many photos they have, and in front of what.
const PEOPLE = [
  { name: "Maya", town: "Highland Park", line: "Records first, tacos after.", face: "f07", step: 4, came: 6, looks: ["records", "lights", "park"] },
  { name: "Diego", town: "Boyle Heights", line: "I know which cart opens late.", face: "f05", step: 5, came: 9, looks: ["lights"] },
  { name: "Aisha", town: "Inglewood", line: "New here. Show me your favorite corner.", face: "f03", step: 1, came: 1, looks: ["park", "lights"] },
  { name: "Arman", town: "Glendale", line: "Slow walks, strong coffee.", face: "f02", step: 2, came: 2, looks: [] },
  { name: "Priya", town: "Culver City", line: "Here for bookshops and boba.", face: "f10", step: 3, came: 4, looks: ["park"] },
  { name: "Marcus", town: "Long Beach", line: "Always up for one more plate.", face: "f01", step: 3, came: 5, looks: [] },
  { name: "Linh", town: "Pasadena", line: "Quiet at first, then not.", face: "f04", step: 2, came: 3, looks: ["records", "park"] },
];

// Who is a number in the list above. The spots are sample cards that are open at that hour every day.
const PLANS = [
  { spot: "Example Records", group: "music", label: "Record store", days: 1, hour: 13, title: "Dig through the crates", note: "Meet by the front door. Bring a name to look for.", size: 4, who: [0, 5],
    talk: [[0, "I will be the one with the big headphones."], [5, "Ha, easy to spot. See you there."]] },
  { spot: "Sample Street Tacos", group: "eat", label: "Taco spot", days: 2, hour: 19, title: "Tacos after work", note: "We order at the window and grab the long table.", size: 3, who: [1, 2, 6],
    talk: [[1, "Get there hungry."], [2, "Is there something without meat?"], [1, "Yes, the mushroom one is good."], [6, "Saving you both a seat."]] },
  { spot: "Sample Boba Lab", group: "coffee", label: "Bubble tea shop", days: 3, hour: 12, title: "Boba and a book swap", note: "Bring one book you can give away.", size: 2, who: [4], asked: [3] },
  { spot: "Sample Korean BBQ", group: "eat", label: "Korean restaurant", days: 5, hour: 19, title: "One big grill, many hands", note: "We split the bill evenly at the end.", size: 6, who: [5, 0, 1],
    talk: [[5, "Table is under Marcus."]] },
  { spot: "Sample Ramen Bar", group: "eat", label: "Ramen restaurant", days: 7, hour: 12, title: "A quiet bowl of ramen", note: "No rush. Counter seats if they are free.", size: 2, who: [6] },
  { spot: "Demo Ice Cream Parlor", group: "sweets", label: "Ice cream shop", days: 9, hour: 18, title: "Try every flavor", note: "One scoop each, then we trade.", size: 5, ask: true, who: [2, 4] },
];

// The hour on a day in Los Angeles, also around the days when the clocks change.
function atHour(day, hour) {
  const guess = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`) + 8 * HOUR;
  return guess + (hour - inLA(guess).hour) * HOUR;
}

/**
 * Puts the example people, their reviews and their plans into a practice copy. Can be called every time the page opens: people
 * are made once, and plans are added again when the old ones are over.
 * `places`: the list in data/sample-places.json. `center`: where those cards are laid out around.
 */
export function seed(practice, places = [], center = LA) {
  const { db } = practice;
  const now = practice.now();
  const x = { db, me: null, now };
  PEOPLE.forEach((p, i) => {
    const id = exampleId(i + 1);
    if (personOf(x, id)) return;
    const made_at = now - (40 + i * 23) * DAY;
    db.users.push({ id, email: `${p.name.toLowerCase()}@example.test`, made_at });
    db.people.push({ id, name: p.name, town: p.town, line: p.line, face: p.face, step: p.step, came: p.came, paused: false, pause_why: "", rules: RULES, adult_at: made_at, made_at, seen_at: now });
    db.examples.push(id);
    p.looks.forEach((place, n) => {
      const path = `${id}/${exampleId(900 + n)}.jpg`;
      practice.putPicture(id, portrait(p, place), path);
      db.photos.push({ id: uuid(), person: id, path, tag: "", pos: n + 1, state: "ok", why: "", made_at, checked_at: made_at, checked_by: null });
    });
  });

  const keepSpot = (plan) => {
    const place = sampleSpot(plan, places, center);
    const { group, ...rest } = place;
    if (!db.places.some((s) => s.id === place.id)) db.places.push({ ...rest, grp: group, checked_at: now });
    return place;
  };
  seedReviews(practice, { person: (n) => (personOf(x, exampleId(n + 1)) ? exampleId(n + 1) : null), spot: keepSpot, picture: visit, uuid });

  for (const plan of PLANS) {
    const who = (n) => exampleId(n + 1);
    const people = [...plan.who, ...(plan.asked || [])].map(who);
    if (!people.every((id) => personOf(x, id))) continue; // somebody was removed at the desk
    if (db.meetups.some((m) => m.planner === people[0] && m.title === plan.title && m.at > now - 7 * DAY)) continue;
    const place = keepSpot(plan);
    const at = atHour(inLA(now + plan.days * DAY).day, plan.hour);
    const m = { id: uuid(), planner: people[0], place: place.id, at, title: plan.title, note: plan.note, size: plan.size, ask: plan.size === 2 || !!plan.ask, state: "on", made_at: now - 5 * HOUR, off_at: null };
    db.meetups.push(m);
    const asked = (plan.asked || []).map(who);
    people.forEach((person, i) => {
      const t = now - (5 - i) * HOUR;
      const seated = !asked.includes(person);
      db.seats.push({ meetup: m.id, person, state: seated ? "in" : "asked", made_at: t, in_at: seated ? t : null, read_to: 0, told_at: null });
    });
    (plan.talk || []).forEach(([n, words], i) =>
      db.talk.push({ id: nextId(x), meetup: m.id, person: who(n), words, careful: false, gone: false, down: false, at: now - (90 - i * 7) * MINUTE }));
  }
  practice.save();
  return practice;
}

// The sample card as the deck shows it, with the same id. Without the list, a spot of the same name stands in.
function sampleSpot(plan, places, center) {
  const i = places.findIndex((row) => row.name === plan.spot);
  const row = places[i];
  if (row) {
    const [lat, lon] = destination(center.lat, center.lon, row.bearing, row.miles);
    const p = normalizeElement({ type: "node", id: i, lat, lon, tags: { ...row.tags, name: row.name } });
    if (p) return { id: `sample-${i}`, name: p.name, lat: p.lat, lon: p.lon, group: p.group, label: p.label, addr: p.addr || "", hours: p.hours || "" };
  }
  const [lat, lon] = destination(center.lat, center.lon, plan.days * 40, plan.days / 3);
  return { id: `sample-x-${plan.spot.toLowerCase().replace(/[^a-z]+/g, "-")}`, name: plan.spot, lat, lon, group: plan.group, label: plan.label, addr: "", hours: "" };
}

/* ---- their photos: drawings, so nobody real is ever shown ---- */

const BEHIND = {
  lights() {
    const night = sky("#2B2F66", "#E58A5B");
    const bulbs = [[14, 62], [48, 78], [84, 84], [120, 82], [156, 72], [194, 56], [226, 36]];
    return night.def + R(0, 0, 240, 300, night.fill) + R(0, 190, 240, 110, "#3A2E4F") + R(18, 150, 60, 60, "#4B3B63", 4) + R(168, 138, 62, 72, "#4B3B63", 4) +
      L("M-4 52C60 92 150 96 244 24", "#1B1B33", 2) + bulbs.map(([x, y]) => C(x, y + 6, 10, "#FFD98A", ' opacity=".28"') + C(x, y + 6, 4.6, "#FFE7AE")).join("");
  },
  park() {
    const day = sky("#9ED8F5", "#E9F7E4");
    const tree = (x, y, s) => R(x - 4 * s, y, 8 * s, 40 * s, "#8A5A34", 2) + C(x, y - 12 * s, 26 * s, "#3E9B57") + C(x - 18 * s, y + 2 * s, 18 * s, "#358A4C") + C(x + 18 * s, y + 2 * s, 18 * s, "#4BAA64");
    return day.def + R(0, 0, 240, 300, day.fill) + C(200, 44, 18, "#FFE08A") + P("M0 180C60 150 170 160 240 176V300H0Z", "#8CCB7A") + P("M0 214C80 196 170 204 240 220V300H0Z", "#74B966") + tree(38, 138, 1.1) + tree(206, 146, 0.9);
  },
  records() {
    const covers = ["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB", "#F08FAE", "#0D98A6", "#FFF7E6"];
    const shelf = [0, 1, 2, 3].map((row) => [0, 1, 2, 3].map((col) => {
      const [x, y, fill] = [10 + col * 57, 14 + row * 66, covers[(row * 3 + col * 5) % covers.length]];
      return R(x, y, 49, 49, fill, 2) + C(x + 24.5, y + 24.5, 14, shade(fill, -0.22)) + C(x + 24.5, y + 24.5, 4, "#FFF7E6");
    }).join("") + R(0, 65 + row * 66, 240, 6, "#6B4530")).join("");
    return R(0, 0, 240, 300, "#A9744F") + shelf;
  },
};

// What somebody saw on their visit: the drawn moment of that kind of place, with other people in it than on the card.
function visit(place, n) {
  const { svg } = momentOf({ id: `${place.id} ${n}`, group: place.group, label: place.label, name: place.name });
  return `data:image/svg+xml,${encodeURIComponent(svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" '))}`;
}

// The person from their drawn face (faces.js), so a photo and a face are always the same somebody.
function portrait({ name, face }, place) {
  const roll = dice(`${name} ${place}`);
  const who = faceSvg(face, roll() < 0.5 ? "smile" : "laugh").replace(/^<svg[^>]*>|<\/svg>$/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" width="480" height="600">${BEHIND[place]()}${G(`translate(${Math.round(112 + roll() * 16)} 182) scale(1.65)`, who)}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
