// Days and times of meetups. HowLocal is in California, so every meetup is on Los Angeles time, whatever the
// phone's own clock says.
import { openOnDay } from "../profiles.js";

const ZONE = "America/Los_Angeles";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MINUTE = 60000;

export const DAYS_AHEAD = 21; // the app offers three weeks; the backend takes up to 45 days
const FIRST = 6 * 60; // no meetup starts before 6 am or after 10 pm
const LAST = 22 * 60;
const STAY = 45; // somewhere that closes sooner than this isn't worth the trip
const NOTICE = 45; // and people need this long to get there

const two = (n) => String(n).padStart(2, "0");
const reader = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

// The Los Angeles calendar and clock at a moment.
export function laClock(ms) {
  const got = Object.fromEntries(reader.formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]));
  const key = `${got.year}-${two(got.month)}-${two(got.day)}`;
  return { key, ...dayOf(key), min: got.hour * 60 + got.minute };
}

// "2027-01-09" as { year, month, num, dow }. Monday is 0.
function dayOf(key) {
  const [year, month, num] = key.split("-").map(Number);
  return { year, month, num, dow: (new Date(Date.UTC(year, month - 1, num)).getUTCDay() + 6) % 7 };
}

export function addDays(key, n) {
  const { year, month, num } = dayOf(key);
  return new Date(Date.UTC(year, month - 1, num + n)).toISOString().slice(0, 10);
}

// The moment it is `min` minutes after midnight in Los Angeles on a day. Asked twice, because the first guess
// can sit on the other side of the night the clocks change.
export function momentAt(key, min) {
  const { year, month, num } = dayOf(key);
  const wall = Date.UTC(year, month - 1, num, 0, min);
  const behind = (ms) => {
    const la = laClock(ms);
    return Date.UTC(la.year, la.month - 1, la.num, 0, la.min) - Math.floor(ms / MINUTE) * MINUTE;
  };
  const guess = wall - behind(wall);
  return wall - behind(guess);
}

// 750 -> "12:30 pm", 1080 -> "6 pm"
export function clock(min) {
  const hour = Math.floor(min / 60) % 24;
  const rest = min % 60;
  return `${hour % 12 || 12}${rest ? `:${two(rest)}` : ""} ${hour < 12 ? "am" : "pm"}`;
}

// How a day is written: the two parts of its tile, and one line.
export function dayParts(key, now = Date.now()) {
  const { year, month, num, dow } = dayOf(key);
  const today = laClock(now).key;
  const line = `${WEEKDAYS[dow]}, ${MONTHS[month - 1]} ${num}${year === dayOf(today).year || dayOf(today).month >= 11 ? "" : `, ${year}`}`;
  return { key, dow, num, month: MONTHS[month - 1], weekday: WEEKDAYS[dow], line, word: key === today ? "Today" : key === addDays(today, 1) ? "Tomorrow" : "" };
}

// "Sat, Jan 9 at 12:30 pm", or "Today at 6 pm".
export function whenLine(at, now = Date.now()) {
  const la = laClock(new Date(at).getTime());
  const day = dayParts(la.key, now);
  return `${day.word || day.line} at ${clock(la.min)}`;
}

export const timeOf = (at) => clock(laClock(new Date(at).getTime()).min);

/**
 * The times to offer on a day, every half hour while the spot is open: { times: [minutes], known, closed }.
 * `known` is false when the listing has no hours this can read. Then any normal time is offered, and the
 * screen says to check first.
 */
export function startTimes(hours, key, now = Date.now()) {
  const spans = openOnDay(hours, dayOf(key).dow);
  const today = laClock(now);
  const soonest = key === today.key ? today.min + NOTICE : 0;
  const times = [];
  for (let t = FIRST; t <= LAST; t += 30) {
    if (t < soonest) continue;
    if (spans ? spans.some(([from, to]) => t >= from && t + STAY <= to) : t >= 8 * 60 && t <= 21 * 60) times.push(t);
  }
  return { times, known: !!spans, closed: !!spans && !spans.length };
}

// The days to choose from, each with its times.
export function daysFor(hours, now = Date.now(), count = DAYS_AHEAD) {
  const today = laClock(now).key;
  return Array.from({ length: count }, (_, i) => {
    const key = addDays(today, i);
    return { ...dayParts(key, now), ...startTimes(hours, key, now) };
  });
}

// A good first pick: the coming weekend when the spot is open then, at a usual hour for that kind of place.
const USUAL = { coffee: 10 * 60, bakery: 10 * 60, drinks: 19 * 60, eat: 18 * 60 + 30 };
export function firstPick(days, group) {
  const open = days.filter((d) => d.times.length);
  const later = open.filter((d) => d !== days[0]); // today is short notice
  const day = later.find((d) => d.dow >= 5) || later[0] || open[0];
  if (!day) return null;
  const want = USUAL[group] || 14 * 60;
  return { day: day.key, min: day.times.reduce((best, t) => (Math.abs(t - want) < Math.abs(best - want) ? t : best)) };
}

// "just now", "12 min ago", "3 h ago", "Yesterday", "Dec 12"
export function ago(at, now = Date.now()) {
  const ms = new Date(at).getTime();
  const min = Math.floor((now - ms) / MINUTE);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const then = laClock(ms);
  const today = laClock(now).key;
  if (then.key === today || min < 180) return `${Math.floor(min / 60)} h ago`;
  if (then.key === addDays(today, -1)) return "Yesterday";
  return `${MONTHS[then.month - 1]} ${then.num}`;
}

/* ---- to take along ---- */

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
const plain = (text) => String(text).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
// A calendar file may not have lines over 75 bytes: the rest goes on the next line, after a space.
const fold = (line) => {
  const out = [];
  let part = "";
  for (const ch of line) {
    if (new TextEncoder().encode(part + ch).length > 73) {
      out.push(part);
      part = "";
    }
    part += ch;
  }
  return [...out, part].join("\r\n ");
};

// The meetup as a calendar file, an hour and a half long.
export function calendarFile(meetup, { link = "", now = Date.now() } = {}) {
  const at = new Date(meetup.at).getTime();
  const { place } = meetup;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HowLocal//Meetups//EN",
    "BEGIN:VEVENT",
    `UID:${meetup.id}@howlocal`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(at)}`,
    `DTEND:${stamp(at + 90 * MINUTE)}`,
    `SUMMARY:${plain(meetup.title)}`,
    `LOCATION:${plain([place.name, place.addr].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${plain(`A HowLocal meetup. Plans can change, so look in the app before you leave.${link ? ` ${link}` : ""}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}

// What an invite says. It is read later, so it has the date and never "tomorrow".
export function inviteText(meetup, link, now = Date.now()) {
  const la = laClock(new Date(meetup.at).getTime());
  return `${meetup.title}. ${dayParts(la.key, now).line} at ${clock(la.min)}, ${meetup.place.name}. Come along on HowLocal: ${link}`;
}

// What "Tell a friend my plan" says. Nobody else's name goes in it.
export function friendText(meetup, now = Date.now()) {
  const { place } = meetup;
  const where = [place.name, place.addr].filter(Boolean).join(", ");
  const la = laClock(new Date(meetup.at).getTime());
  const others = meetup.size === 2 ? "somebody" : "a few people";
  return `Where I'll be: meeting ${others} from HowLocal at ${where}, ${dayParts(la.key, now).line} at ${clock(la.min)}. I'll text you when I'm on my way home. Map: https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`;
}
