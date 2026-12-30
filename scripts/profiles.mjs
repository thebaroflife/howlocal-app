// Checks the hand-checked profiles (data/profiles.json). Run it after editing that file:
//   npm run profiles
// It looks at the shape of every entry, that each photo is one the README's rules allow and is
// really in assets/places, that a spot is only on a list for a stated reason with a date and a source,
// and that each profile still has a listing to sit on.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { haversineMi } from "../js/geo.js";
import { decodePlace } from "../js/places.js";
import { TAGS, NEWS_DAYS, NEW_DAYS, dayRange, isFresh, tagsOf } from "../js/tags.js";
import { SCENE_NAMES } from "../js/moments.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// The same licenses scripts/photos.mjs keeps: free to reuse with a credit line.
export const LICENSE_OK = /^(CC0|Public domain|CC BY(-SA)? ([1-4]\.0|2\.5))$/i;
// The extra pictures of a spot (`photos`) keep to the strictest of these.
export const LICENSE_MORE = /^(CC0|Public domain|CC BY ([1-4]\.0|2\.5))$/i;
// Photos are only ever taken from places that state the license next to the photo: the link must
// be to one named file on Wikimedia Commons.
const PHOTO_PAGE = /^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s?#]+\.(jpe?g|png|webp|gif|tiff?)$/i;
// A credit names who took the photo. These name nobody.
const NO_CREDIT = /^(wikimedia( commons)?|commons|unknown( author)?|anonymous|n\/a|none|see (the )?(source|page))$/i;
const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
const DAYS = `${DAY}(?:-${DAY})?(?:,${DAY}(?:-${DAY})?)*`;
const TIMES = "\\d{2}:\\d{2}-\\d{2}:\\d{2}(?:,\\d{2}:\\d{2}-\\d{2}:\\d{2})*";
const HOURS = new RegExp(`^(?:24/7|${DAYS} (?:off|${TIMES})(?:; ${DAYS} (?:off|${TIMES}))*)$`);
// The map data has no ratings or popularity scores, so the app claims none. A profile must not sneak
// one in: no star or review-site scores, no places on a ranked list.
// Star counts. The one honest use is a Michelin star, so a line that names Michelin may count stars.
const STARS = [
  /\b\d(\.\d)?\s*(\/\s*5\b|out of (5|five)\b|[- ]?stars?\b)/i, // 4.8/5, 4 out of 5, 5 stars, 5-star
  /\b(one|two|three|four|five)[- ]stars?\b/i, // five-star reviews
];
const RATING = [
  /[\u2605\u2606\u2B50]/, // star symbols
  /\b\d+(\.\d+)?\s*\/\s*10\b/, // 9.5/10
  /\btop[- ]?(\d+|three|five|ten|twenty|fifty|hundred)\b/i, // top 10, top ten
  /\b(named|voted|picked|listed) (as )?one of\b/i, // "named one of the hottest": a place on somebody's list
  /\b(no\.|number)\s*(1|one)\b/i, // No. 1 burger ("Monument No. 255" is fine)
  /\bvoted\b/i,
  /\baward[- ]winning\b/i, // which award? name it instead
  /\bzagat\b/i,
  /\b(top|best|highest|highly|well)[- ]rated\b/i,
  /\brat(ed|ing|ings)\b/i,
  /\b(yelp|tripadvisor|google reviews?|google maps)\b/i,
  /(^|\s)#\s?1\b|(^|\s)#\s?\d+\s+(in|on|among)\b/i, // #1, #3 in the city (a menu number like "the #19" is fine)
  /\b(no\.|number)\s*\d+\s+(on|in|of|among)\b/i, // No. 103 on a list
  /\branked\b/i,
];
// Boasts nobody can check. The same words are fine inside quotation marks, when a line says what a
// shop's own sign reads.
const BOAST = /\b(best|finest|greatest|tastiest|world[- ]famous|famous|legendary|iconic|beloved|loved|renowned|acclaimed|celebrated|popular|well[- ]known|favou?rites?|must[- ](try|have|visit|see)|hidden gems?|locals['\u2019]? choice|(went|going|gone|goes) viral|viral|hottest|coolest|trendy|trendiest|buzzy|buzziest|hyped|it[- ]spot|talk of the town)\b/i;
// A month in the news line would give the date twice: the app adds it. ("Moved to Mar Vista" is fine.)
const MONTH = /\b(January|February|March|April|June|July|August|September|October|November|December)\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.? \d|\b(in|this|last) May\b/;
const unquoted = (line) => line.replace(/\u201C[^\u201D]*\u201D/g, " ");
// A named award is a fact, and some award names have "Best" in them ("James Beard Award, Best Chef: California").
const AWARD_NAME = /\bBest (New )?(Chef|Restaurant|Restaurateur|Bakery|Baker|Bar|Pastry Chef|Emerging Chef)(: [A-Z][A-Za-z ]+)?/g;
// What is wrong with one line a user will read: a rating or ranking, a boast, or nothing ("").
export function lineProblem(line) {
  const text = String(line);
  const stars = /\bmichelin\b/i.test(text) ? [] : STARS;
  if ([...stars, ...RATING].some((re) => re.test(text))) return "reads like a rating or a ranking, and the app claims none";
  const plain = unquoted(/\bjames beard\b/i.test(text) ? text.replace(AWARD_NAME, " ") : text);
  if (BOAST.test(plain)) return "is a boast nobody can check: say the plain fact, or quote the shop's own sign";
  return "";
}
// Hours may only be copied from the business's own website, never from a directory or review site.
const NOT_OWN_SITE = /(^|\.)(yelp|google|tripadvisor|mapquest|doordash|ubereats|grubhub|postmates|facebook|instagram|foursquare|opentable|resy|toasttab|wikipedia|wikimedia)\./i;
const FIELDS = new Set(["name", "title", "at", "known", "order", "facts", "since", "news", "opened", "hidden", "hours", "hoursFrom", "addr", "photo", "photos", "scene", "sources", "checked"]);
const NEWS_FIELDS = new Set(["what", "on", "from"]);
const PHOTO_FIELDS = new Set(["src", "credit", "license", "page", "changes", "pos", "own", "shows"]);
const MORE_PHOTOS = 3; // next to the first one

const isText = (v, max) => typeof v === "string" && v.trim() === v && v.length >= 2 && v.length <= max;
const isUrl = (v) => {
  try {
    return typeof v === "string" && /^https?:$/.test(new URL(v).protocol);
  } catch {
    return false;
  }
};
const hostOf = (v) => {
  try {
    return new URL(v).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
// A real day on the calendar, written YYYY-MM-DD ("2026-02-31" is not one).
const isDay = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || "")) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
// Every clock time in an hours line is a real one. "24:00" is allowed as a closing time.
const timesOk = (hours) => (hours.match(/\d{2}:\d{2}/g) || []).every((t) => {
  const [hh, mm] = t.split(":").map(Number);
  return mm < 60 && (hh < 24 || (hh === 24 && mm === 0));
});

// Returns what is wrong with the file, one plain sentence per problem. An empty list means it is fine.
// hasPhoto(src) says whether a photo file is in the repo.
export function checkProfiles(file, { hasPhoto = () => true, today = new Date().toISOString().slice(0, 10) } = {}) {
  const problems = [];
  const todayAt = dayRange(today)[0];
  // A day ("2026-12-11") or a month ("2026-11") that has come: the lists only take what happened.
  const happened = (stamp) => {
    const range = typeof stamp === "string" ? dayRange(stamp) : null;
    return !!range && range[0] <= todayAt;
  };
  if (!file || typeof file !== "object" || !file.places || typeof file.places !== "object") return ["the file has no \"places\" list"];
  for (const [id, p] of Object.entries(file.places)) {
    const bad = (what) => problems.push(`${(p && p.name) || id} (${id}): ${what}`);
    if (!/^[nwre]\d+$/.test(id)) bad("the id is not a listing id");
    if (!p || typeof p !== "object") {
      bad("is not a profile");
      continue;
    }
    for (const key of Object.keys(p)) if (!FIELDS.has(key)) bad(`has a field the app does not know: ${key}`);
    if (!isText(p.name, 120)) bad("has no listing name");
    if ("title" in p && (!isText(p.title, 80) || p.title === p.name)) bad("title must be a different, checked name");
    if (!Array.isArray(p.at) || p.at.length !== 2 || !(p.at[0] > 32.5 && p.at[0] < 42.01 && p.at[1] > -124.5 && p.at[1] < -114.1)) bad("\"at\" is not a spot in California");
    if ("known" in p && (!isText(p.known, 70) || /[.!]$/.test(p.known) || /^known for/i.test(p.known))) bad("the Known for line must be a short phrase with no full stop");
    for (const [key, maxItems, maxLen] of [["order", 5, 80], ["facts", 4, 110]]) {
      if (!(key in p)) continue;
      const list = p[key];
      if (!Array.isArray(list) || !list.length || list.length > maxItems || !list.every((line) => isText(line, maxLen))) bad(`"${key}" must be 1 to ${maxItems} short lines`);
      else if (new Set(list).size !== list.length) bad(`"${key}" says the same thing twice`);
    }
    for (const line of [p.title, p.known, p.hidden, p.news && p.news.what, ...(Array.isArray(p.order) ? p.order : []), ...(Array.isArray(p.facts) ? p.facts : [])]) {
      if (typeof line !== "string") continue;
      const wrong = lineProblem(line);
      if (wrong) bad(`"${line}" ${wrong}`);
    }
    if ("since" in p && !(Number.isInteger(p.since) && p.since >= 1800 && p.since <= Number(today.slice(0, 4)))) bad("\"since\" is not a year");
    // What puts a spot on Trending, New Spots and Hidden Gems (js/tags.js).
    if ("news" in p) {
      const news = p.news && typeof p.news === "object" ? p.news : {};
      for (const key of Object.keys(news)) if (!NEWS_FIELDS.has(key)) bad(`the news has a field the app does not know: ${key}`);
      if (!isText(news.what, 44) || /[.!]$/.test(news.what) || /\b(19|20)\d\d\b/.test(news.what) || MONTH.test(news.what)) bad("the news must be a short phrase with no date and no full stop: the app adds the date (\"Reopened\")");
      if (!happened(news.on)) bad("the news needs the day or month it happened (YYYY-MM-DD or YYYY-MM), not a future one");
      if (!isUrl(news.from) || !(Array.isArray(p.sources) && p.sources.includes(news.from))) bad("the news needs \"from\": the page that reported it, which must be one of the sources");
    }
    if ("opened" in p) {
      if (!happened(p.opened)) bad("\"opened\" must be the day or month it opened (YYYY-MM-DD or YYYY-MM), not a future one");
      else if ("since" in p && String(p.since) !== p.opened.slice(0, 4)) bad("\"opened\" and \"since\" name different years");
    }
    if ("hidden" in p && (!isText(p.hidden, 64) || /[.!]$/.test(p.hidden))) bad("the Hidden Gems reason must be a short phrase with no full stop: where it sits or how you get in");
    if ("hours" in p) {
      if (!(typeof p.hours === "string" && HOURS.test(p.hours) && timesOk(p.hours))) bad("hours are not written the way the map writes them (Mo-Fr 11:00-21:00; Sa off)");
      // Hours go out of date fast, so each set names the site it was read from: the business's own.
      const from = p.hoursFrom;
      if (typeof from !== "string" || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(from)) bad("hours need \"hoursFrom\": the business's own website they were read from (like \"thetalpa.com\")");
      else if (NOT_OWN_SITE.test(from)) bad(`hours must come from the business's own website, not ${from}`);
      else if (!(Array.isArray(p.sources) && p.sources.some((u) => hostOf(u) === from || hostOf(u).endsWith(`.${from}`)))) bad(`the sources do not include the page on ${from} the hours were read from`);
    } else if ("hoursFrom" in p) bad("\"hoursFrom\" is only for a profile with hours");
    if ("addr" in p && !isText(p.addr, 120)) bad("the address is empty");
    // Which drawing fits, when the listing's own kind would show the wrong thing (js/moments.js).
    if ("scene" in p && !SCENE_NAMES.includes(p.scene)) bad(`the scene is not one the app can draw: ${p.scene} (one of ${SCENE_NAMES.join(", ")})`);
    const photo = (ph, licenses = LICENSE_OK) => {
      for (const key of Object.keys(ph)) if (!PHOTO_FIELDS.has(key)) bad(`the photo has a field the app does not know: ${key}`);
      if (!/^assets\/places\/[a-z0-9-]+\.jpg$/.test(ph.src || "")) bad("the photo is not a .jpg in assets/places");
      else if (!hasPhoto(ph.src)) bad(`the photo file is missing: ${ph.src}`);
      if (!isText(ph.credit, 80)) bad("the photo has no credit");
      if (ph.own === true) {
        // HowLocal's own photo: there is no license to state, only whose it is.
        if ("license" in ph || "page" in ph) bad("a photo marked as HowLocal's own carries no license or source page");
        if (ph.credit !== "HowLocal") bad("a photo marked as HowLocal's own is credited to HowLocal");
      } else {
        if ("own" in ph) bad("\"own\" can only be true");
        if (typeof ph.credit === "string" && NO_CREDIT.test(ph.credit)) bad(`the photo credit names nobody: ${ph.credit}`);
        if (!licenses.test(ph.license || "")) bad(`the photo's license is not one the README allows: ${ph.license}`);
        if (!PHOTO_PAGE.test(ph.page || "")) bad("the photo does not link to its Wikimedia Commons page");
      }
      if ("changes" in ph && !isText(ph.changes, 80)) bad("the photo's list of changes is empty");
      if ("pos" in ph && !/^\d{1,3}% \d{1,3}%$/.test(ph.pos)) bad("the photo's position must look like \"50% 30%\"");
      // What the picture shows is read by everyone, so the same rules hold for it as for any other line.
      if ("shows" in ph && (!isText(ph.shows, 44) || /[.!]$/.test(ph.shows) || lineProblem(ph.shows))) bad(`what a photo shows must be a few plain words with no full stop: ${ph.shows}`);
    };
    if ("photo" in p) photo(p.photo || {});
    if ("photos" in p) {
      const more = Array.isArray(p.photos) ? p.photos : [];
      if (!more.length || more.length > MORE_PHOTOS) bad(`"photos" must be 1 to ${MORE_PHOTOS} more pictures`);
      if (!("photo" in p)) bad("has more photos but no first one (\"photo\")");
      for (const ph of more) {
        photo(ph || {}, LICENSE_MORE);
        if (!ph || !("shows" in ph)) bad("each of the \"photos\" says what it shows (\"The bar\")");
      }
      const files = [p.photo, ...more].map((ph) => ph && ph.src).filter(Boolean);
      if (new Set(files).size !== files.length) bad("has the same photo twice");
    }
    if (!Array.isArray(p.sources) || !p.sources.length || !p.sources.every(isUrl)) bad("needs at least one source link");
    else if (new Set(p.sources).size !== p.sources.length) bad("lists the same source twice");
    if (!isDay(p.checked) || p.checked > today) bad("needs the date it was checked (a real day, YYYY-MM-DD, not in the future)");
    if (!["title", "known", "order", "facts", "news", "opened", "hidden", "hours", "addr", "photo"].some((key) => key in p)) bad("adds nothing to the listing");
  }
  return problems;
}

// Every photo file a profile uses.
export function usedPhotos(file) {
  return new Set(Object.values((file && file.places) || {}).flatMap((p) => (p ? [p.photo, ...(Array.isArray(p.photos) ? p.photos : [])] : [])).map((ph) => ph && ph.src).filter(Boolean));
}

// id -> { name, lat, lon } for every listing in data/places.
function readListings() {
  const dir = join(root, "data/places");
  const out = new Map();
  for (const row of readdirSync(dir, { withFileTypes: true })) {
    if (!row.isDirectory()) continue;
    for (const col of readdirSync(join(dir, row.name))) {
      for (const packed of JSON.parse(readFileSync(join(dir, row.name, col), "utf8"))) {
        const place = decodePlace(packed);
        out.set(place.id, place);
      }
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = JSON.parse(readFileSync(join(root, "data/profiles.json"), "utf8"));
  const problems = checkProfiles(file, { hasPhoto: (src) => existsSync(join(root, src)) });
  const notes = [];
  const used = usedPhotos(file);
  for (const name of readdirSync(join(root, "assets/places"))) {
    if (!used.has(`assets/places/${name}`)) notes.push(`assets/places/${name} is not used by any profile`);
  }
  const listings = readListings();
  for (const [id, p] of Object.entries(file.places)) {
    const place = listings.get(id);
    if (!place) notes.push(`${p.name} (${id}) has no listing right now, so its profile is not shown`);
    else if (place.name !== p.name) notes.push(`${p.name} (${id}) is now listed as "${place.name}": check it is the same spot, then update "name"`);
    else if (haversineMi(place.lat, place.lon, p.at[0], p.at[1]) > 0.15) notes.push(`${p.name} (${id}) has moved on the map: check it, then update "at"`);
    if (p.news && dayRange(p.news.on) && !isFresh(p.news.on, NEWS_DAYS)) notes.push(`${p.name} (${id}): its news from ${p.news.on} is over ${NEWS_DAYS} days old, so it is off Trending: replace it or take it out`);
    if (p.opened && dayRange(p.opened) && !isFresh(p.opened, NEW_DAYS)) notes.push(`${p.name} (${id}) opened over a year ago, so it is off New Spots: turn "opened" into "since"`);
  }
  const all = Object.values(file.places);
  const count = (key) => all.filter((p) => key in p).length;
  console.log(`${all.length} profiles: ${count("known")} with a Known for line, ${count("order")} with what to order, ${count("photo")} with a photo, ${count("hours")} with checked hours.`);
  // Only spots that are listed right now, under the name they were checked for, can be on a list.
  const onList = new Map(TAGS.map((tag) => [tag.id, 0]));
  for (const [id, p] of Object.entries(file.places)) {
    if (!listings.has(id) || listings.get(id).name !== p.name) continue;
    for (const tag of tagsOf(p)) onList.set(tag.id, onList.get(tag.id) + 1);
  }
  console.log(`On the lists today: ${TAGS.map((tag) => `${onList.get(tag.id)} ${tag.label}`).join(", ")}.`);
  for (const line of notes) console.log(`note: ${line}`);
  for (const line of problems) console.log(`PROBLEM: ${line}`);
  console.log(problems.length ? `${problems.length} problem(s) to fix.` : "No problems.");
  process.exit(problems.length ? 1 : 0);
}
