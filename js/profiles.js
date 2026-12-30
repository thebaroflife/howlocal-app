// Hand-checked profiles for some spots (data/profiles.json): what each one is known for, what to
// order, a photo, why it is on a list (see tags.js) and where the facts came from. Everything else
// still comes from the listing.
// A spot without a profile simply shows its plain listing: nothing is ever made up to fill a gap.
import { loadData } from "./geo.js";
import { CONFIG } from "./config.js";

let byId = new Map();
let pending = null;

/** Reads a profiles file into the lookup table. Returns how many spots have one. */
export function setProfiles(file) {
  byId = new Map(Object.entries((file && file.places) || {}));
  return byId.size;
}

// Loads the profiles once. Never fails: without the file the app shows plain listings.
export function loadProfiles(load = loadData) {
  if (!CONFIG.profilesPath) return Promise.resolve(byId.size);
  pending ||= Promise.resolve()
    .then(() => load(CONFIG.profilesPath))
    .then(setProfiles)
    .catch(() => {
      pending = null; // try again with the next search
      return byId.size;
    });
  return pending;
}

// Every checked profile with its listing id, for the lists in tags.js.
export function profileEntries() {
  return byId;
}

// A profile belongs to one business. The monthly refresh can hand a map id to a new tenant, so a
// profile only applies while the listing still carries the name it was checked for.
export function profileFor(place) {
  const profile = place && byId.get(place.id);
  return profile && profile.name === place.name ? profile : null;
}

// The name to show. The map listing misspells a few names; a profile can carry the checked one.
export function nameOf(place, profile = profileFor(place)) {
  return (profile && profile.title) || (place && place.name) || "";
}

// The picture to lead with: the profile's hand-picked photo, else the one the listing came with.
export function heroPhoto(place, profile = profileFor(place)) {
  const own = profile && profile.photo;
  if (own && own.src) {
    return {
      url: own.src,
      credit: own.credit || "",
      license: own.license || "",
      page: /^https:\/\//.test(own.page || "") ? own.page : "", // only ever a link to a web page
      changes: own.changes || "",
      pos: own.pos || "",
      shows: own.shows || "",
      picked: true, // hand-picked for the profile
    };
  }
  const listed = place && place.photo;
  return listed && listed.url
    ? { url: listed.url, credit: listed.credit || "", license: listed.license || "", page: "", changes: "", pos: "", picked: false }
    : null;
}

// "Photo: Name, CC BY 4.0". With { full: true } it also says what was changed, as the licenses ask.
export function photoCredit(photo, { full = false } = {}) {
  if (!photo) return "";
  const who = [photo.credit, photo.license].filter(Boolean).join(", ");
  if (!who) return "";
  return `Photo: ${who}${full && photo.changes ? ` (${photo.changes})` : ""}`;
}

// A shop has things to look for; a place to eat has things to order.
export function orderLabel(place) {
  return place && place.kind === "shop" ? "What to look for" : "What to order";
}

// A hand-checked address or hours line replaces the listing's, which is often missing or out of date.
export function addressOf(place, profile = profileFor(place)) {
  return (profile && profile.addr) || (place && place.addr) || "";
}

export function hoursOf(place, profile = profileFor(place)) {
  return (profile && profile.hours) || (place && place.hours) || "";
}

const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const ONE_DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
const SPAN = "\\d{1,2}:\\d{2} ?- ?\\d{1,2}:\\d{2}";
const DAY_RULE = new RegExp(`^(${ONE_DAY}(?:-${ONE_DAY})?(?:, ?${ONE_DAY}(?:-${ONE_DAY})?)*) (off|closed|${SPAN}(?:, ?${SPAN})*)$`);

/**
 * When a spot keeps different hours on different days, a card has room for one line: this picks
 * the part that applies on one day. Returns the times as the map writes them ("14:00-24:00"),
 * "off" when that day is marked closed, or "" when there is only one rule, no rule names the day,
 * or the hours are written in a way this cannot be sure of (the card then shows the first line).
 * `day` counts from Monday = 0.
 *
 * Two rules can name the same day. When their times overlap, the later one is a correction and
 * wins, as on the map ("Mo-Su 11:00-21:00; Fr 11:00-22:00"). When they do not overlap, they are
 * most likely lunch and dinner written as two rules ("Mo-Fr 11:00-15:00; Mo-Th 17:00-21:00"), and
 * showing either one alone would be wrong: that is a "not sure".
 */
export function hoursOnDay(raw, day) {
  const parts = String(raw || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2 || !(day >= 0 && day <= 6)) return "";
  let found = "";
  for (const part of parts) {
    const m = DAY_RULE.exec(part);
    if (!m) return "";
    if (!namesDay(m[1], day)) continue;
    const times = m[2] === "closed" ? "off" : m[2];
    if (found && found !== "off" && times !== "off" && !spansOverlap(found, times)) return "";
    found = times;
  }
  return found;
}

// Is a day in "Mo-Th, Sa"?
function namesDay(list, day) {
  return list.split(",").some((item) => {
    const [from, to = from] = item.trim().split("-").map((name) => WEEK.indexOf(name));
    // "Sa-We" runs over the end of the week: Saturday through Wednesday.
    for (let d = from, steps = 0; steps < 7; d = (d + 1) % 7, steps += 1) {
      if (d === day) return true;
      if (d === to) return false;
    }
    return false;
  });
}

/**
 * When a spot is open on one day (Monday = 0), as [start, end] pairs in minutes after midnight: [] when it is
 * closed that day, null when the hours are missing or written in a way this cannot be sure of. A pair can run
 * past midnight. Used to offer times for a meetup, so rules about holidays are left out.
 */
export function openOnDay(raw, day) {
  const text = String(raw || "").trim();
  if (text === "24/7") return [[0, 1440]];
  const rules = text
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !/^PH\b/.test(part))
    .map((part) => DAY_RULE.exec(/^\d/.test(part) ? `Mo-Su ${part}` : part));
  if (!rules.length || rules.some((rule) => !rule)) return null;
  let open = [];
  for (const [, days, times] of rules) {
    if (!namesDay(days, day)) continue;
    const more = times === "off" || times === "closed" ? [] : spans(times);
    // A later rule corrects an earlier one. When the two don't touch they are lunch and dinner: both count.
    open = more.length && open.length && !open.some(([a, b]) => more.some(([c, d]) => a < d && c < b)) ? [...open, ...more] : more;
  }
  return open;
}

// "11:00-15:00, 17:00-21:00" as [start, end] pairs in minutes; a span that ends at or before its
// start runs past midnight.
function spans(times) {
  return times.split(",").map((span) => {
    const [a, b] = span.trim().split("-").map((clock) => {
      const [hh, mm] = clock.trim().split(":").map(Number);
      return hh * 60 + mm;
    });
    return [a, b <= a ? b + 1440 : b];
  });
}

function spansOverlap(one, other) {
  return spans(one).some(([a, b]) => spans(other).some(([c, d]) => a < d && c < b));
}

// Says where hand-checked hours were read, so nobody takes them for more than they are.
export function hoursNote(profile) {
  if (!profile || !profile.hours) return "";
  const from = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(profile.hoursFrom || "") ? profile.hoursFrom : "its own website";
  return `From ${from}. Hours change, so call ahead.`;
}

// The name of the site a fact came from, for the list of sources.
export function sourceName(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === "commons.wikimedia.org" ? "its sign, in the photo" : host;
  } catch {
    return "";
  }
}

// "Dec 29, 2026" from "2026-12-29"; "" when the date is missing or odd.
export function checkedDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(m[2]) - 1];
  return month ? `${month} ${Number(m[3])}, ${m[1]}` : "";
}
