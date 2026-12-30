// The five lists a spot can be on: Trending, New Spots, Hidden Gems, Known For and HowLocal Are You?
// A spot is on a list only for a reason somebody checked, kept in its profile (data/profiles.json)
// next to its sources. The app has no ratings and counts no visits, so no list is a popularity score:
//   Trending           in the news in the last 90 days, for something that happened there ("Reopened")
//   New Spots          opened in the last 12 months
//   Hidden Gems        easy to miss, for a plain reason ("A diner at a car dealership")
//   Known For          has a checked Known for line
//   HowLocal Are You?  a local classic: open 25 years or more, with a sourced year
// Trending and New Spots end by themselves when their date gets old. Nobody has to remember to take
// a spot off a list.
import { haversineMi } from "./geo.js";
import { profileFor, profileEntries } from "./profiles.js";

export const NEWS_DAYS = 90;
export const NEW_DAYS = 365;
export const CLASSIC_YEARS = 25;

// label: the list's name on the filter row. one: the same words for a single spot, on its card.
// plural: finishes "That's all the ... within 5 miles". about: what puts a spot on the list.
export const TAGS = [
  { id: "trending", label: "Trending", one: "Trending", plural: "Trending spots", about: "In the news in the last 90 days. Each card says what for." },
  { id: "new", label: "New Spots", one: "New Spot", plural: "New Spots", about: "Opened in the last 12 months." },
  { id: "hidden", label: "Hidden Gems", one: "Hidden Gem", plural: "Hidden Gems", about: "Easy to miss. Each card says why." },
  { id: "known", label: "Known For", one: "Known For", plural: "Known For spots", about: "Spots with a checked Known for line." },
  { id: "local", label: "HowLocal Are You?", one: "HowLocal Are You?", plural: "local classics", about: "Local classics, open 25 years or more. How many do you know?" },
];
const BY_ID = new Map(TAGS.map((tag) => [tag.id, tag]));

export const tagInfo = (id) => BY_ID.get(id) || null;

const DAY_MS = 86400000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "2026-12-11" or "2026-11" in parts, or null when it is not a real date.
function parts(stamp) {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(stamp || ""));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (m[3] === undefined) return { year, month, day: 0, last };
  const day = Number(m[3]);
  return day >= 1 && day <= last ? { year, month, day, last } : null;
}

/**
 * A date in a profile is a day ("2026-12-11") or, when the day is not known, a month ("2026-11").
 * Returns the first and the last day it can mean, counted in whole days, or null when it is not a
 * real date.
 */
export function dayRange(stamp) {
  const p = parts(stamp);
  if (!p) return null;
  const count = (day) => Math.round(Date.UTC(p.year, p.month - 1, day) / DAY_MS);
  return p.day ? [count(p.day), count(p.day)] : [count(1), count(p.last)];
}

// Today on the phone's own calendar, counted the same way.
const dayCount = (now) => Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);

// True while a dated thing is still fresh: it has happened, and no more than `days` days ago.
export function isFresh(stamp, days, now = new Date()) {
  const range = dayRange(stamp);
  if (!range) return false;
  const today = dayCount(now);
  return today >= range[0] && today - range[1] <= days;
}

// "on Dec 11, 2026" for a day, "in November 2026" for a month, "" for anything else.
export function whenText(stamp) {
  const p = parts(stamp);
  if (!p) return "";
  return p.day ? `on ${MONTHS[p.month - 1]} ${p.day}, ${p.year}` : `in ${MONTHS_LONG[p.month - 1]} ${p.year}`;
}

/**
 * The lists a profile puts its spot on today, each with the reason: [{ id, one, why }], in the order
 * the app shows them. A spot without a profile is on none.
 */
export function tagsOf(profile, now = new Date()) {
  if (!profile) return [];
  const out = [];
  const add = (id, why) => out.push({ id, one: BY_ID.get(id).one, why });
  const { news, opened, hidden, known, since } = profile;
  if (news && typeof news.what === "string" && news.what && isFresh(news.on, NEWS_DAYS, now)) add("trending", `${news.what} ${whenText(news.on)}`);
  if (isFresh(opened, NEW_DAYS, now)) add("new", `Opened ${whenText(opened)}`);
  if (typeof hidden === "string" && hidden) add("hidden", hidden);
  if (typeof known === "string" && known) add("known", known);
  if (Number.isInteger(since) && now.getFullYear() - since >= CLASSIC_YEARS) add("local", `Since ${since}`);
  return out;
}

// The lists for one listing: none unless its checked profile still belongs to it.
export function tagsFor(place, now = new Date()) {
  return tagsOf(profileFor(place), now);
}

// A "Good to know" line that says nothing a list's reason doesn't already say ("Open since 1947"
// under "HowLocal Are You? Since 1947"), so the details never say the same thing twice.
const plain = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function repeatsTag(line, tags) {
  const said = plain(line);
  return tags.some(({ id, why }) => {
    if (id === "local") return new RegExp(`^(open|opened|serving|founded|established|in business)( in| since) ${why.slice(-4)}$`).test(said);
    return said === plain(why);
  });
}

// "Burritos, since 1966" right next to "HowLocal Are You? Since 1966" would say the year twice: this
// is the Known for line without its year, for the places that show both.
export function knownBeside(known, tags) {
  const local = tags.find((tag) => tag.id === "local");
  if (!local || !known) return known;
  const year = local.why.slice(-4);
  return known.replace(new RegExp(`,? (?:(?:sold here|served|open|family-owned) )?since ${year}$`, "i"), "");
}

const hasSpot = (profile) => !!profile && Array.isArray(profile.at) && Number.isFinite(profile.at[0]) && Number.isFinite(profile.at[1]);

/**
 * The checked spots on one list within radiusMi of a point, nearest first: [{ id, lat, lon, dist }].
 * It goes by where each profile says its spot is, so nothing has to be loaded.
 */
export function spotsNear(tag, center, radiusMi, now = new Date(), entries = profileEntries()) {
  const out = [];
  for (const [id, profile] of entries) {
    if (!hasSpot(profile)) continue;
    const dist = haversineMi(center.lat, center.lon, profile.at[0], profile.at[1]);
    if (dist > radiusMi) continue;
    if (tagsOf(profile, now).some((t) => t.id === tag)) out.push({ id, lat: profile.at[0], lon: profile.at[1], dist });
  }
  return out.sort((a, b) => a.dist - b.dist);
}

// Which lists have at least one checked spot within radiusMi of a point, in the app's order.
export function tagsNear(center, radiusMi, now = new Date(), entries = profileEntries()) {
  const found = new Set();
  for (const [, profile] of entries) {
    if (found.size === TAGS.length) break;
    if (!hasSpot(profile) || haversineMi(center.lat, center.lon, profile.at[0], profile.at[1]) > radiusMi) continue;
    for (const t of tagsOf(profile, now)) found.add(t.id);
  }
  return TAGS.filter((tag) => found.has(tag.id));
}

// How far around a profile's spot to look for its listing. The map moves a point a little now and
// then; farther than this and scripts/profiles.mjs asks for the profile to be checked again.
const REACH_M = 250;
const LOOK_BEYOND = 60; // spots outside the circle to try, at most, when a list has run out
const LOOK_AT_ONCE = 6;

/**
 * Deals the spots on one list, nearest first. It answers like PlaceFeed (take, swiped, unswiped,
 * resume, bare), so the deck and the screens treat both the same. Every card is an ordinary listing:
 * saved and passed spots stay out, and so does anything "Show me" filters away.
 */
export class TagFeed {
  constructor({ source, store, center, radiusMi, kinds, tag, maxMi = radiusMi, now = () => new Date() }) {
    this.source = source;
    this.store = store;
    this.center = center;
    this.radiusMi = radiusMi;
    this.maxMi = maxMi;
    this.kinds = [...kinds];
    this.tag = tag;
    this.now = now;
    this.refs = null; // spots still to load, nearest first
    this.issued = new Set();
    this.done = false;
    this.dealt = 0; // places handed out in this session
    this.known = 0; // spots passed over because they were already swiped
    this.beyond = 0; // after findBeyond(): miles to the next spot on the list outside the circle, 0 = none
  }

  get stalled() {
    return false; // a list is short and fully known: it never has to search on and on
  }

  async take(n) {
    this.refs ||= spotsNear(this.tag, this.center, this.radiusMi, this.now());
    const places = [];
    const failed = [];
    let failure = null;
    while (places.length < n && this.refs.length) {
      const batch = this.refs.splice(0, n - places.length);
      const found = await Promise.allSettled(batch.map((ref) => this.#listing(ref)));
      found.forEach((result, i) => {
        if (result.status === "rejected") {
          failed.push(batch[i]);
          failure ||= result.reason;
          return;
        }
        const place = result.value;
        if (!place || this.issued.has(place.id)) return;
        this.issued.add(place.id);
        if (this.store.isSeen(place)) {
          this.known += 1;
          return;
        }
        places.push({ ...place, dist: haversineMi(this.center.lat, this.center.lon, place.lat, place.lon) });
      });
    }
    // One file that doesn't load never holds back the others. Its spots go back in line, so the next
    // call (or "Try again") picks them up.
    this.refs.unshift(...failed);
    if (failure && !places.length) throw failure;
    this.dealt += places.length;
    this.done = !this.refs.length;
    return { places, done: this.done, stalled: false };
  }

  // Looks, once a list has run out, for the nearest spot on it outside the search circle that could
  // still be dealt, and remembers how far that is. Only a hint for the end of the list: when nothing
  // loads, the message leaves the distance out.
  async findBeyond() {
    if (this.beyond || !(this.maxMi > this.radiusMi)) return this.beyond;
    const outside = spotsNear(this.tag, this.center, this.maxMi, this.now())
      .filter((ref) => ref.dist > this.radiusMi && !this.store.isSeen(ref)) // swiped ones need no loading
      .slice(0, LOOK_BEYOND);
    for (let i = 0; i < outside.length; i += LOOK_AT_ONCE) {
      const batch = outside.slice(i, i + LOOK_AT_ONCE);
      const found = await Promise.allSettled(batch.map((ref) => this.#listing(ref)));
      const at = found.findIndex((result) => result.value && !this.store.isSeen(result.value));
      if (at >= 0) return (this.beyond = batch[at].dist);
    }
    return 0;
  }

  // The listing behind a checked spot. Null when it is not listed any more, was taken over by another
  // business, or is not what "Show me" asks for.
  async #listing(ref) {
    const near = await this.source.fetchCell(ref.lat, ref.lon, REACH_M, this.kinds, this.center);
    const place = near.find((p) => p.id === ref.id);
    if (!place || !this.kinds.includes(place.kind)) return null;
    return tagsFor(place, this.now()).some((t) => t.id === this.tag) ? place : null;
  }

  resume() {}

  swiped() {}

  unswiped() {}

  // True when the list had nothing to show at all, as opposed to only spots already swiped.
  get bare() {
    return this.done && this.dealt === 0 && this.known === 0;
  }
}
