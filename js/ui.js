// Building blocks for the screen: cards, the details sheet, the area form, sheets and messages.
// Listing text comes from volunteers, so it is always inserted as text, never as HTML.
import { GROUPS, iconSvg } from "./categories.js";
import { formatMiles } from "./geo.js";
import { mapsOn, mapPicture, liveMap, MAP_CREDIT } from "./maps.js";
import { streetOn, streetPhotoFor } from "./street.js";
import { profileFor, nameOf, photoCredit, orderLabel, addressOf, hoursOf, hoursOnDay, hoursNote, sourceName, checkedDate } from "./profiles.js";
import { orDrawing, photosOf, picturesOf, stepAside } from "./pictures.js";
import { storefrontSvg } from "./storefront.js";
import { momentOf } from "./moments.js";
import { levelOf } from "./town.js";
import { tagsFor, repeatsTag, knownBeside } from "./tags.js";
import { faceBack, faceSvg } from "./community/faces.js";
import { CONFIG } from "./config.js";

const $ = (id) => document.getElementById(id);

/* ---- small DOM helpers ---- */

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) if (child != null && child !== false) el.append(child);
  return el;
}

const ICONS = {
  heart: "M12 21s-8-4.7-8-10.6A4.6 4.6 0 0 1 12 7.3a4.6 4.6 0 0 1 8 3.1C20 16.3 12 21 12 21z",
  close: "M6 6l12 12M18 6L6 18",
  pin: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
  phone: "M6.5 3h3l1.5 4.5-2 1.5a12 12 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3z",
  up: "M6 15l6-6 6 6",
  right: "M9 5l7 7-7 7",
  route: "M21 3L10 14M21 3l-7 18-4-7-7-4z",
  locate: "M12 2v3M12 19v3M2 12h3M19 12h3M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z",
  share: "M12 3v12M8 7l4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8",
  plus: "M12 5v14M5 12h14",
  dots: "M12 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  // the lists
  trending: "M12 21c-4 0-7-2.8-7-6.6 0-3 1.8-4.7 3.4-6.6.3 1.7 1 2.7 2.1 3.3C10.3 7.7 11.5 5 14.2 3c-.2 3.3 1.2 4.6 2.6 6.2 1.2 1.4 2.2 3 2.2 5.2 0 3.8-3 6.6-7 6.6z",
  new: "M12 3l1.9 5.4L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.6zM19 16.5v4M17 18.5h4",
  hidden: "M7 4h10l4 5.5L12 20.5 3 9.5zM3 9.5h18M9 9.5l3 11 3-11M7 4l2 5.5L12 4l3 5.5L17 4",
  known: "M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z",
  local: "M4 21V10l8-6 8 6v11M4 21h16M9.5 21v-6h5v6",
  flag: "M6 21V4M6 4h11l-2.5 4L17 12H6",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  // meetups
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4",
  shield: "M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6zM9 12l2 2 4-4",
  talk: "M4 5h16v11H11l-4 4v-4H4zM8.5 9.5h7M8.5 12.5h4",
  play: "M7 4.5v15l12.5-7.5z",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z",
  send: "M4 12L20 4l-5 16-3.5-6.5zM11.5 13.5L20 4",
  check: "M5 12.5l4.5 4.5L19 7.5",
  minus: "M5 12h14",
  left: "M15 5l-7 7 7 7",
};

export function icon(name, { filled = false } = {}) {
  const span = document.createElement("span");
  span.className = "icon";
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return span;
}

function tile(group) {
  const span = h("span", { class: "tile" });
  span.innerHTML = iconSvg(group);
  return span;
}

export function awning(stripes, extraClass = "") {
  return h(
    "div",
    { class: `awning ${extraClass}`.trim(), "aria-hidden": "true" },
    Array.from({ length: stripes }, () => h("span")),
  );
}

const hue = (place) => (GROUPS[place.group] || GROUPS.finds).color;

/* ---- hours ---- */

const DAYS = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun", PH: "Holidays" };

function clock(hour, minutes) {
  const suffix = hour % 24 < 12 ? "am" : "pm";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return minutes === "00" ? `${h12}${suffix}` : `${h12}:${minutes}${suffix}`;
}

// Rewrites the map's compact hours ("Mo-Fr 11:00-21:00; Sa 10:00-22:00") into readable lines.
// Anything unusual is shown as written rather than risk getting it wrong.
export function formatHours(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  if (s === "24/7") return ["Open 24 hours"];
  if (/[[\]"]|sunrise|sunset|week|easter|\|\||Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/i.test(s)) return [s];
  return s
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) =>
      part
        .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAYS[d])
        .replace(/(\d{1,2}):(\d{2})/g, (_, hh, mm) => clock(Number(hh), mm))
        .replace(/\s*-\s*/g, "–")
        .replace(/\boff\b/g, "closed")
        .replace(/\s*,\s*/g, ", "),
    );
}

// The one hours line a card has room for. When the hours differ by day it is today's
// ("Today 2pm–12am", "Closed today"); otherwise the first line that says when the spot is open.
export function hoursLine(raw, now = new Date()) {
  const today = hoursOnDay(raw, (now.getDay() + 6) % 7);
  if (today === "off") return "Closed today";
  if (today) return `Today ${formatHours(`Mo ${today}`)[0].replace(/^Mon /, "")}`;
  const lines = formatHours(raw);
  return lines.find((line) => /\d/.test(line)) || lines[0] || "Hours not listed";
}

/* ---- links ---- */

// Directions in Apple Maps and Google Maps, the phone's usual one first.
export function directionLinks(place, nav = navigator) {
  const dest = `${place.lat},${place.lon}`;
  const apple = {
    label: "Apple Maps",
    href: `https://maps.apple.com/?daddr=${dest}&q=${encodeURIComponent(nameOf(place))}&dirflg=d`,
  };
  const google = {
    label: "Google Maps",
    href: `https://www.google.com/maps/dir/?api=1&destination=${dest}`,
  };
  const onApple = /iPad|iPhone|iPod|Macintosh/.test(nav.userAgent || "");
  return onApple ? [apple, google] : [google, apple];
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function telHref(phone) {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 7 ? `tel:${digits}` : "";
}

function distanceText(place) {
  return Number.isFinite(place.dist) ? `${formatMiles(place.dist)} away` : "";
}

/* ---- the swipe card ---- */

function nameSize(name) {
  const n = [...name].length;
  return n <= 12 ? "s" : n <= 24 ? "m" : n <= 44 ? "l" : "xl";
}

// `quiet` leaves out "Local highlight" when the marks next to it already say more.
function kindRow(place, { quiet = false } = {}) {
  return h(
    "div",
    { class: "card__kind" },
    tile(place.group),
    h("span", { class: "card__label", text: place.label }),
    place.highlight && !quiet ? h("span", { class: "highlight-tag", text: "Local highlight" }) : null,
    place.sample ? h("span", { class: "sample-tag", text: "Sample" }) : null,
  );
}

const PIN_SVG =
  '<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 51s17-17.6 17-30.5A17 17 0 0 0 3 20.5C3 33.4 20 51 20 51z" fill="#FEC300" stroke="#001849" stroke-width="3"/><path d="M20 10.5l3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1z" fill="#fff" stroke="#001849" stroke-width="1.6" stroke-linejoin="round"/></svg>';

export const isNight = () => document.documentElement.dataset.sky === "night";

function drawing(place, options = {}) {
  const box = h("div", { class: "drawn" });
  // The name goes through the drawing's own escaping; everything else in it is ours.
  box.innerHTML = storefrontSvg({ id: place.id, group: place.group, name: nameOf(place) }, { night: isNight(), ...options });
  return box;
}

// The drawn moment of a spot: people having a good time at that kind of place, and a few words about it.
function moment(place) {
  const profile = profileFor(place);
  const { say, svg } = momentOf({ id: place.id, group: place.group, label: place.label, name: nameOf(place, profile), scene: (profile && profile.scene) || "", patio: (place.perks || []).includes("Outdoor seating") }, { night: isNight() });
  const box = h("div", { class: "drawn" });
  box.innerHTML = svg; // made of our own shapes only: nothing from the listing is written into it
  return { box, say };
}

// Puts the street map around the place into a picture, when the map service answers.
function fillMap(pic, place, onFail) {
  mapPicture(place.lat, place.lon)
    .then((url) => {
      const img = h("img", { class: "card__mapimg", src: url, alt: "", draggable: "false" });
      const pin = h("span", { class: "card__pin", "aria-hidden": "true" });
      pin.innerHTML = PIN_SVG;
      pic.replaceChildren(img, pin, h("span", { class: "card__credit", text: MAP_CREDIT }));
      pic.classList.add("is-ready");
    })
    .catch(onFail);
}

// One picture of the gallery on a card. `onFail` takes it out again (no connection, or a file that is gone).
function picture(pic, place, profile, onFail) {
  if (pic.kind === "photo") {
    const photo = pic.photo;
    const what = photo.shows ? `${nameOf(place, profile)}: ${photo.shows}` : `Photo of ${nameOf(place, profile)}`;
    const img = h("img", { class: "card__photo", src: photo.url, alt: what, draggable: "false", referrerpolicy: "no-referrer" });
    if (photo.pos) img.style.objectPosition = photo.pos;
    img.addEventListener("error", onFail);
    return h(
      "div",
      { class: "pic pic--photo" },
      img,
      photo.shows ? h("span", { class: "pic__shows", text: photo.shows }) : null,
      h("span", { class: "card__credit card__credit--photo", text: photoCredit(photo) }),
    );
  }
  if (pic.kind === "visit") {
    // From somebody's review. `link` gets the file, which only the app can open, and answers with an address for it.
    const img = h("img", { class: "card__photo", alt: "", draggable: "false" });
    img.addEventListener("error", onFail);
    pic.link(pic.path).then((url) => {
      if (!url) return onFail();
      img.alt = `${nameOf(place, profile)}, photo by ${pic.by}`; // not earlier: it would stand in the empty box
      img.src = url;
    });
    return h("div", { class: "pic pic--photo" }, img, h("span", { class: "card__credit card__credit--photo", text: `Photo by ${pic.by}` }));
  }
  if (pic.kind === "board") {
    return h(
      "div",
      { class: "pic pic--board" },
      h("div", { class: "board" }, h("p", { class: "board__title", text: pic.title }), h("ul", { class: "board__list" }, pic.items.slice(0, 4).map((item) => h("li", { text: item })))),
    );
  }
  if (pic.kind === "map") {
    const box = h("div", { class: "pic pic--map" }, h("span", { class: "pic__wait", text: "Drawing the map" }));
    fillMap(box, place, onFail);
    return box;
  }
  if (pic.kind === "moment") {
    const { box, say } = moment(place);
    return h("div", { class: "pic pic--moment" }, box, h("span", { class: "pic__shows", text: say }), h("span", { class: "card__credit card__credit--drawing", text: "Drawing" }));
  }
  return h("div", { class: "pic pic--drawing" }, drawing(place), h("span", { class: "card__credit card__credit--drawing", text: "Drawing" }));
}

/**
 * The pictures of a card: one at a time, with a tick for each. Returns { frame, ticks, flip, warm, count }.
 * `flip(1)` shows the next one and `flip(-1)` the one before, around and around. `warm()` gets the next one
 * ready; the deck calls it for the card on top only.
 */
function gallery(place, profile) {
  let list = picturesOf(place, profile);
  let at = 0;
  const frame = h("div", { class: "pics" });
  const ticks = h("div", { class: "ticks", "aria-hidden": "true" });

  const element = (pic) => (pic.el ||= picture(pic, place, profile, () => drop(pic)));
  const drop = (pic) => {
    if (!list.includes(pic)) return;
    const showing = list[at];
    list = orDrawing(list.filter((p) => p !== pic));
    // The picture somebody is looking at stays; only when that is the one that failed does the next one come up.
    at = list.includes(showing) ? list.indexOf(showing) : Math.min(at, list.length - 1);
    show();
  };
  const show = (dir = 0) => {
    const el = element(list[at]);
    el.classList.remove("from-right", "from-left");
    if (dir) el.classList.add(dir > 0 ? "from-right" : "from-left");
    if (frame.firstChild !== el) frame.replaceChildren(el);
    ticks.hidden = list.length < 2;
    ticks.replaceChildren(...list.map((_, i) => h("i", { class: i === at ? "is-on" : null })));
  };
  show();
  return {
    frame,
    ticks,
    count: () => list.length,
    flip(step) {
      if (list.length < 2) return false;
      at = (at + step + list.length) % list.length;
      show(step);
      const next = list[(at + step + list.length) % list.length];
      if (next.kind === "photo") element(next);
      return true;
    },
    warm() {
      if (list.length > 1 && list[1].kind === "photo") element(list[1]);
    },
    // Photos from reviews come before all others. When the card is already up they come next, so that nothing
    // changes under somebody's eyes.
    visits(photos, link, { first = false } = {}) {
      const fresh = photos.filter((p) => !list.some((x) => x.kind === "visit" && x.path === p.path)).map((p) => ({ kind: "visit", path: p.path, by: p.by, link }));
      if (!fresh.length) return;
      const showing = first ? null : list[at];
      list.splice(first ? 0 : at + 1, 0, ...fresh);
      list = stepAside(list, showing);
      at = Math.max(0, list.indexOf(showing));
      show();
    },
  };
}

// A labelled line on a card and in details: "Known for  Hot pastrami", "Trending  Reopened on ...".
function labelledLine(label, text, extraClass) {
  return h("p", { class: `known ${extraClass}` }, h("span", { class: "known__tag", text: label }), h("span", { class: "known__text", text }));
}

// Why a card is in front of you: the reason it is on the list that is open or, in the main deck, the
// news that put it on Trending or New Spots.
function reasonFor(tags, open) {
  if (open) return tags.find((tag) => tag.id === open) || null;
  return tags.find((tag) => tag.id === "trending" || tag.id === "new") || null;
}

const drawnFace = (id) => {
  const el = h("span", { class: "av av--s" });
  el.style.background = faceBack(id);
  el.innerHTML = faceSvg(id);
  return el;
};

// What people say about a spot, in one line: "9 reviews" and "8 of 9 would go back", with a few of their faces.
export function reviewsLine(said) {
  if (said.n === null) return ["Reviews", "See what people say"];
  return said.n ? [`${said.n} ${said.n === 1 ? "review" : "reviews"}`, `${said.again} of ${said.n} would go back`] : ["Reviews", "Be the first to say how it was"];
}

function saidBar(said) {
  const [title, line] = reviewsLine(said);
  return h(
    "div",
    { class: `card__said${said.n ? "" : " card__said--none"}` },
    said.n ? h("span", { class: "faces", "aria-hidden": "true" }, said.faces.map((face) => drawnFace(face))) : icon("talk"),
    h("span", {}, h("b", { text: title }), h("small", { text: line })),
    icon("right"),
  );
}

// `tag` is the list that is open, "" for the main deck.
// `hint` shows, once, that a tap on the picture brings the next one.
// `said` is what people wrote about it, null in an app without reviews.
export function renderCard(place, { tag = "", hint = false, said = null } = {}) {
  const profile = profileFor(place);
  const name = nameOf(place, profile);
  const addr = addressOf(place, profile);
  const tags = tagsFor(place);
  const reason = reasonFor(tags, tag);
  // On the Known For list that line is the reason itself, so it is not said twice.
  const known = !profile || !profile.known || (reason && reason.id === "known") ? "" : reason ? knownBeside(profile.known, [reason]) : profile.known;
  // The other lists it is on, two at most. Known For needs no mark: its line says it.
  const marks = tags.filter((t) => t.id !== "known" && t !== reason).slice(0, 2);
  const pictures = gallery(place, profile);
  const saidBox = h("div", { class: "card__saidbox" });
  const card = h(
    "article",
    {
      class: ["card", (known || reason) && "card--known", reason && "card--why", hint && pictures.count() > 1 && "card--hint"].filter(Boolean).join(" "),
      "aria-label": [name, place.label, distanceText(place), reason && `${reason.one}: ${reason.why}`, known && `known for ${known}`, ...marks.map((t) => t.one)].filter(Boolean).join(", "),
    },
    h(
      "div",
      { class: "card__media" },
      pictures.frame,
      pictures.ticks,
      h("span", { class: "card__hint", "aria-hidden": "true", text: "Tap the picture for more" }),
      // What kind of place it is, and the lists it is on.
      h(
        "div",
        { class: "card__top" },
        kindRow(place, { quiet: marks.length > 0 }),
        marks.map((tag) => h("span", { class: "tag-mark" }, icon(tag.id), h("span", { text: tag.one }))),
      ),
    ),
    h("div", { class: "stamp stamp--save", "aria-hidden": "true", text: "Save" }),
    h("div", { class: "stamp stamp--pass", "aria-hidden": "true", text: "Pass" }),
    h("div", { class: "stamp stamp--been", "aria-hidden": "true", text: "Been here" }),
    h(
      "div",
      { class: "card__body" },
      h("h2", { class: `card__name card__name--${nameSize(name)}`, text: name }),
      reason ? labelledLine(reason.one, reason.why, reason.id === "known" ? "card__why card__why--known" : "card__why") : null,
      known ? labelledLine("Known for", known, "card__known") : null,
      h(
        "div",
        { class: "card__where" },
        h("p", { class: "card__dist" }, icon("pin"), h("span", { text: distanceText(place) })),
        addr ? h("p", { class: "card__addr", text: addr }) : null,
      ),
      place.perks && place.perks.length
        ? h("ul", { class: "perks" }, place.perks.map((perk) => h("li", { text: perk })))
        : null,
    ),
    saidBox,
    h(
      "div",
      { class: "card__base" },
      // One line fits on a card: today's hours when they differ by day, else when it is open.
      h("span", { class: "card__hours" }, icon("clock"), h("span", { text: hoursLine(hoursOf(place, profile)) })),
      h("span", { class: "card__more" }, h("span", { text: "Details" }), icon("up")),
    ),
  );
  card.style.setProperty("--hue", hue(place));
  card.flip = pictures.flip;
  card.warm = pictures.warm;
  card.pictureCount = pictures.count;
  card.said = (now, first = false) => {
    saidBox.replaceChildren(...(now ? [saidBar(now)] : []));
    if (now && now.photos.length) pictures.visits(now.photos, now.link, { first });
  };
  card.said(said, true);
  return card;
}

/* ---- details ---- */

function fact(iconName, label, value) {
  return h("div", { class: "fact" }, h("dt", {}, icon(iconName), h("span", { text: label })), h("dd", {}, value));
}

// Link to the "Own this spot?" form with the business name and listing ID filled in.
export function ownerFormLink(place) {
  const f = CONFIG.ownerForm;
  if (!f || !f.url) return "";
  const u = new URL(f.url);
  u.searchParams.set("usp", "pp_url");
  if (f.name) u.searchParams.set(f.name, nameOf(place));
  if (f.id) u.searchParams.set(f.id, place.id);
  return u.href;
}

// Street view from Mapillary, filled in when one exists; stays hidden otherwise (or if it won't load).
function streetView(place, onShow = () => {}) {
  const box = h("figure", { class: "shot details__street", hidden: true });
  streetPhotoFor(place).then((pick) => {
    if (!pick) return;
    const img = h("img", { src: pick.url, alt: `Street view near ${nameOf(place)}`, referrerpolicy: "no-referrer" });
    img.addEventListener("load", () => {
      box.hidden = false;
      onShow();
    });
    img.addEventListener("error", () => box.remove());
    box.append(
      img,
      h(
        "figcaption",
        {},
        h("span", { text: `Street view${pick.year ? ` from ${pick.year}` : ""}. Photo: ` }),
        h("a", { href: pick.page, target: "_blank", rel: "noopener noreferrer", text: `${pick.credit} on Mapillary` }),
        h("span", { text: ", CC BY-SA 4.0" }),
      ),
    );
  });
  return box;
}

// mode "deck": Save and Pass buttons. mode "saved": Remove button.
let stopLiveMap = () => {};

// One photo of the details sheet. A hand-picked photo links its credit to the page it came from and says
// what was changed, as its license asks.
function detailsPhoto(place, photo, onGone) {
  const img = h("img", { src: photo.url, alt: photo.shows ? `${nameOf(place)}: ${photo.shows}` : `Photo of ${nameOf(place)}`, referrerpolicy: "no-referrer" });
  if (photo.pos) img.style.objectPosition = photo.pos;
  const shows = photo.shows ? h("strong", { text: `${photo.shows}. ` }) : null;
  const caption = photo.page
    ? h(
        "figcaption",
        {},
        shows,
        h("span", { text: "Photo: " }),
        h("a", { href: photo.page, target: "_blank", rel: "noopener noreferrer", text: photo.credit || "source" }),
        h("span", { text: `${photo.license ? `, ${photo.license}` : ""}${photo.changes ? ` (${photo.changes})` : ""}` }),
      )
    : h("figcaption", {}, shows, h("span", { text: photoCredit(photo, { full: true }) }));
  const box = h("figure", { class: photo.picked ? "shot details__photo details__photo--hero" : "shot details__photo" }, img, caption);
  img.addEventListener("error", () => {
    box.remove(); // no connection: no empty frame
    onGone();
  });
  return box;
}

// The pictures of the sheet, side by side: swipe through them. A spot without a photo has its drawing.
function detailsPictures(place, profile, said) {
  const row = h("div", { class: "shots", tabindex: "0", role: "group", "aria-label": `Pictures of ${nameOf(place, profile)}` });
  const drawn = () => h("figure", { class: "shot details__drawing" }, drawing(place), h("figcaption", { text: "A drawing, until there is a photo of this spot we may show." }));
  const count = () => row.classList.toggle("shots--one", [...row.children].filter((el) => !el.hidden).length < 2);
  const photos = photosOf(place, profile);
  const gone = () => {
    if (!row.querySelector(".details__photo, .details__drawing")) row.prepend(drawn());
    count();
  };
  const visits = ((said && said.photos) || []).map((p) => {
    const img = h("img", { alt: "" });
    const box = h("figure", { class: "shot details__photo" }, img, h("figcaption", { text: `Photo by ${p.by}, from their review` }));
    const off = () => {
      box.remove();
      gone();
    };
    img.addEventListener("error", off);
    said.link(p.path).then((url) => {
      if (!url) return off();
      img.alt = `${nameOf(place, profile)}, photo by ${p.by}`;
      img.src = url;
    });
    return box;
  });
  row.append(...visits, ...(photos.length ? photos.map((photo) => detailsPhoto(place, photo, gone)) : visits.length ? [] : [drawn()]));
  if (stepAside([...visits.map(() => ({ kind: "visit" })), ...picturesOf(place, profile)]).some((pic) => pic.kind === "moment")) {
    const { box, say } = moment(place);
    row.append(h("figure", { class: "shot details__moment" }, box, h("figcaption", {}, h("strong", { text: `${say}. `.replace(/([?!])\. $/, "$1 ") }), h("span", { text: "A drawing of the kind of place this is." }))));
  }
  if (!place.sample && streetOn()) row.append(streetView(place, count));
  count();
  return row;
}

// What a hand-checked profile adds to the sheet: known for, the lists it is on and why, what to
// order, good to know.
function profileBlocks(place, profile) {
  if (!profile) return [];
  const list = (items, cls) => h("ul", { class: cls }, items.map((item) => h("li", { text: item })));
  const tags = tagsFor(place);
  const reasons = tags.filter((tag) => tag.id !== "known"); // that one is the line above
  const facts = (profile.facts || []).filter((line) => !repeatsTag(line, tags));
  return [
    profile.known ? labelledLine("Known for", knownBeside(profile.known, tags), "details__known") : null,
    reasons.length
      ? h(
          "ul",
          { class: "reasons", "aria-label": "HowLocal lists this spot is on" },
          reasons.map((tag) => h("li", { class: "reasons__row" }, h("span", { class: "tag-mark" }, icon(tag.id), h("span", { text: tag.one })), h("span", { class: "reasons__why", text: tag.why }))),
        )
      : null,
    profile.order && profile.order.length
      ? h("section", { class: "order" }, h("h3", { class: "order__title", text: orderLabel(place) }), list(profile.order, "order__list"))
      : null,
    facts.length
      ? h("section", { class: "goodtoknow" }, h("h3", { class: "goodtoknow__title", text: "Good to know" }), list(facts, "goodtoknow__list"))
      : null,
  ];
}

// "Checked by HowLocal on Dec 29, 2026. Sources: ..." so anyone can see where a profile's facts came from.
function checkedLine(profile) {
  if (!profile) return null;
  const date = checkedDate(profile.checked);
  const sources = (profile.sources || []).filter((url) => /^https?:\/\//.test(url) && sourceName(url));
  if (!date && !sources.length) return null;
  const line = h("p", { class: "details__checked" }, h("span", { text: date ? `Checked by HowLocal on ${date}.` : "Checked by HowLocal." }));
  if (sources.length) {
    line.append(h("span", { text: " Sources: " }));
    sources.forEach((url, i) => {
      if (i) line.append(h("span", { text: ", " }));
      line.append(h("a", { href: url, target: "_blank", rel: "noopener noreferrer", text: sourceName(url) }));
    });
    line.append(h("span", { text: "." }));
  }
  return line;
}

// The round buttons under the name: the things somebody standing outside wants.
function quickActions(place, onShare) {
  const items = [];
  if (!place.sample) {
    const [first] = directionLinks(place);
    items.push(h("a", { class: "quick__btn", href: first.href, target: "_blank", rel: "noopener noreferrer" }, icon("route"), h("span", { text: "Go there" })));
    const tel = place.phone ? telHref(place.phone) : "";
    if (tel) items.push(h("a", { class: "quick__btn", href: tel }, icon("phone"), h("span", { text: "Call" })));
    if (place.web) items.push(h("a", { class: "quick__btn", href: place.web, target: "_blank", rel: "noopener noreferrer" }, icon("globe"), h("span", { text: "Website" })));
    if (onShare) items.push(h("button", { class: "quick__btn", type: "button", onclick: onShare }, icon("share"), h("span", { text: "Share" })));
  }
  return items.length ? h("div", { class: "quick" }, items) : null;
}

/**
 * The details sheet. mode "deck": Pass, Been here and Save. mode "saved": Been here and Remove.
 * `isBeen` says whether this person marked it as visited. `said` and `onReviews`: what people wrote about it.
 */
export function renderDetails(place, { mode, isBeen = false, onSave, onPass, onBeen, onRemove, onShare, onMeet = null, meetups = null, said = null, onReviews = null }) {
  const profile = profileFor(place);
  const addr = addressOf(place, profile);
  const hours = formatHours(hoursOf(place, profile));
  // One movable map at a time: the previous sheet's map is removed first.
  stopLiveMap();
  stopLiveMap = () => {};
  let mapBox = null;
  if (mapsOn() && !place.sample && Number.isFinite(place.lat)) {
    mapBox = h("div", { class: "details__map", role: "img", "aria-label": `Map around ${nameOf(place, profile)}` });
    stopLiveMap = liveMap(mapBox, place);
  }
  const facts = [];
  if (addr) facts.push(fact("pin", "Address", h("span", { text: addr })));
  if (hours.length) {
    facts.push(
      fact("clock", "Hours", [
        ...hours.map((line) => h("span", { class: "fact__line", text: line })),
        profile && profile.hours ? h("span", { class: "fact__note", text: hoursNote(profile) }) : null,
      ]),
    );
  }
  if (place.phone) {
    const href = telHref(place.phone);
    facts.push(fact("phone", "Phone", href ? h("a", { href, text: place.phone }) : h("span", { text: place.phone })));
  }
  if (place.web) {
    facts.push(
      fact("globe", "Website", h("a", { href: place.web, target: "_blank", rel: "noopener noreferrer", text: hostOf(place.web) })),
    );
  }

  const actions = [];
  if (!place.sample) {
    const [first, second] = directionLinks(place);
    actions.push(
      h("p", { class: "details__label", text: "Get directions" }),
      h(
        "div",
        { class: "btn-row details__maps" },
        h("a", { class: "btn btn--ink", href: first.href, target: "_blank", rel: "noopener noreferrer" }, icon("route"), h("span", { text: first.label })),
        h("a", { class: "btn btn--line", href: second.href, target: "_blank", rel: "noopener noreferrer" }, icon("route"), h("span", { text: second.label })),
      ),
    );
  }

  const source = place.sample
    ? h("p", { class: "details__source", text: "This is a made-up sample listing for the preview, not a real business." })
    : /^extra\//.test(place.osm || "") // data/extra-places.json
    ? h("p", { class: "details__source", text: "HowLocal checked this spot and added it by hand. It isn't on OpenStreetMap yet." })
    : h(
        "p",
        { class: "details__source" },
        h("span", { text: "Listing details come from OpenStreetMap. " }),
        h("a", {
          href: `https://www.openstreetmap.org/${place.osm}`,
          target: "_blank",
          rel: "noopener noreferrer",
          text: "View or fix this listing",
        }),
        h("span", { text: ". Closed or moved? " }),
        h("a", {
          href: `https://www.openstreetmap.org/note/new#map=19/${place.lat}/${place.lon}`,
          target: "_blank",
          rel: "noopener noreferrer",
          text: "Report it",
        }),
      );
  const owner = !place.sample && ownerFormLink(place);
  const factsBox = facts.length
    ? h("dl", { class: "facts" }, facts)
    : h("p", { class: "details__empty", text: "This listing has no address or hours yet." });

  // The choice stays at the bottom of the sheet, in reach of a thumb, however far down somebody reads.
  const choice =
    mode !== "saved"
      ? h(
          "div",
          { class: mode === "deck" ? "choice" : "choice choice--saved" },
          mode === "deck" ? h("button", { class: "btn btn--line choice__pass", type: "button", onclick: onPass, text: "Pass" }) : null,
          h("button", { class: "btn btn--line choice__been", type: "button", onclick: onBeen }, icon("flag"), h("span", { text: "Been here" })),
          h("button", { class: "btn btn--yellow choice__save", type: "button", onclick: onSave }, icon("pin", { filled: true }), h("span", { text: "Save" })),
        )
      : h(
          "div",
          { class: "choice choice--saved" },
          h("button", { class: "btn btn--line choice__remove", type: "button", onclick: onRemove, text: "Remove" }),
          h(
            "button",
            { class: `btn ${isBeen ? "btn--been" : "btn--yellow"} choice__been`, type: "button", "aria-pressed": String(isBeen), onclick: onBeen },
            icon("flag"),
            h("span", { text: isBeen ? "You've been here" : "I've been here" }),
          ),
        );

  const root = h(
    "div",
    { class: "details" },
    detailsPictures(place, profile, said),
    h(
      "div",
      { class: "details__body" },
      kindRow(place),
      h("h2", { class: "details__name", id: "sheet-title", text: nameOf(place, profile) }),
      distanceText(place) ? h("p", { class: "details__dist" }, icon("pin"), h("span", { text: distanceText(place) })) : null,
      quickActions(place, onShare),
      said && onReviews
        ? h("button", { class: `card__said details__said${said.n ? "" : " card__said--none"}`, type: "button", onclick: onReviews }, ...saidBar(said).childNodes)
        : null,
      // Meetups happen at spots in the app, so this is where one starts.
      onMeet ? h("button", { class: "btn btn--line details__meet", type: "button", onclick: onMeet }, icon("calendar"), h("span", { text: "Plan a meetup here" })) : null,
      meetups,
      // A profiled spot leads with what it's known for, then where and when; the map follows.
      ...(profile ? [...profileBlocks(place, profile), factsBox, mapBox] : [factsBox, mapBox]),
      place.perks && place.perks.length
        ? h("ul", { class: "perks" }, place.perks.map((perk) => h("li", { text: perk })))
        : null,
      actions.length ? h("div", { class: "details__actions" }, actions) : null,
      owner
        ? h(
            "p",
            { class: "details__owner" },
            h("span", { text: "Own this spot? " }),
            h("a", { href: owner, target: "_blank", rel: "noopener noreferrer", text: "Add your logo and photos" }),
          )
        : null,
      checkedLine(profile),
      source,
    ),
    choice,
  );
  root.style.setProperty("--hue", hue(place));
  return root;
}

/* ---- the lists above the deck ---- */

// Fills the row of lists ("All", "Trending", ...) and marks the open one. The buttons stay the same
// ones as long as the lists do, so keyboard focus is not lost when one is picked.
export function tagRow(row, tags, open, onPick) {
  row.hidden = !tags.length;
  const key = tags.map((tag) => tag.id).join(" ");
  if (row.dataset.lists !== key) {
    row.dataset.lists = key;
    const all = { id: "", label: "All", about: "Every spot in your search area." };
    row.replaceChildren(
      ...(tags.length ? [all, ...tags] : []).map((tag) =>
        h("button", { class: "tagbar__btn", type: "button", "data-tag": tag.id, title: tag.about, onclick: () => onPick(tag.id) }, tag.id ? icon(tag.id) : null, h("span", { text: tag.label })),
      ),
    );
  }
  for (const btn of row.children) btn.setAttribute("aria-pressed", String(btn.dataset.tag === open));
  const on = row.querySelector('[aria-pressed="true"]');
  if (!on || row.hidden) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" });
}

/* ---- my town: every saved spot and every spot somebody has been to ---- */

// "How local are you?" with how far it is to the next level.
export function renderScore(been, toTry) {
  const level = levelOf(been);
  const spots = (n) => `${n} ${n === 1 ? "spot" : "spots"}`;
  const bar = h(
    "div",
    { class: "score__bar", role: "img", "aria-label": level.next ? `${spots(level.toGo)} to go until ${level.next.name}` : "The top level" },
    h("span", { class: "score__fill" }),
  );
  bar.style.setProperty("--part", String(Math.max(0.04, level.part)));
  return h(
    "div",
    { class: "score" },
    h("p", { class: "score__q", text: "How local are you?" }),
    h("p", { class: "score__level", text: level.name }),
    bar,
    h(
      "div",
      { class: "score__foot" },
      h("span", { text: `Been to ${spots(been)}${toTry ? `, ${toTry} to try` : ""}` }),
      h("span", { text: level.next ? `${level.next.name} in ${level.toGo} more` : "You know this place" }),
    ),
  );
}

// One lot of the town: the spot's shop on the street. A flag stands on the ones somebody has been to.
export function renderLot(place, onOpen) {
  const name = nameOf(place);
  const lot = h(
    "button",
    {
      class: place.isBeen ? "lot lot--been" : "lot",
      type: "button",
      "data-spot": place.id,
      "aria-label": [name, place.label, place.isBeen ? "you've been here" : "still to try", distanceText(place)].filter(Boolean).join(", "),
      onclick: () => onOpen(place),
    },
    drawing(place, { street: true }),
    h("span", { class: "lot__mark", "aria-hidden": "true" }, icon(place.isBeen ? "flag" : "pin"), h("span", { text: place.isBeen ? "Been here" : Number.isFinite(place.dist) ? formatMiles(place.dist) : "To try" })),
  );
  lot.style.setProperty("--hue", hue(place));
  return lot;
}

// The lot that is still free.
export function renderFreeLot() {
  return h("a", { class: "lot lot--free", href: "#discover" }, h("span", { class: "lot__plus" }, icon("plus")), h("span", { text: "Your next spot" }));
}

export function renderSavedRow(place, onOpen) {
  const [photo] = photosOf(place);
  const thumb = h("span", { class: "saved-row__pic" });
  if (photo) {
    const img = h("img", { src: photo.url, alt: "", referrerpolicy: "no-referrer", loading: "lazy" });
    img.addEventListener("error", () => thumb.replaceChildren(drawing(place)));
    thumb.append(img);
  } else thumb.append(drawing(place));
  const row = h(
    "button",
    { class: "saved-row", type: "button", "data-spot": place.id, onclick: () => onOpen(place) },
    thumb,
    h(
      "span",
      { class: "saved-row__text" },
      h("span", { class: "saved-row__name", text: nameOf(place) }),
      h("span", { class: "saved-row__label", text: place.label }),
      place.isBeen ? h("span", { class: "saved-row__been" }, icon("flag"), h("span", { text: "Been here" })) : null,
    ),
    h("span", { class: "saved-row__dist", text: Number.isFinite(place.dist) ? formatMiles(place.dist) : "" }),
    icon("right"),
  );
  row.style.setProperty("--hue", hue(place));
  return row;
}

/* ---- the area form (start screen and search-area sheet) ---- */

const KIND_CHOICES = [
  ["all", "Everything"],
  ["food", "Food & drink"],
  ["shop", "Shops"],
];

const milesLabel = (n) => (Number(n) === 1 ? "1 mile" : `${n} miles`);

export function areaForm({ prefix, values, submitLabel, maxRadius, allowLocate, showKinds = true, onSubmit, onLocate }) {
  const kind = values.kinds.length === 2 ? "all" : values.kinds[0];
  const zip = h("input", {
    id: `${prefix}-zip`,
    class: "zip-input",
    name: "zip",
    type: "text",
    inputmode: "numeric",
    pattern: "[0-9]*",
    maxlength: "5",
    autocomplete: "postal-code",
    placeholder: "ZIP",
    value: values.zip || "",
    "aria-describedby": `${prefix}-zip-msg`,
  });
  const msg = h("p", { class: "field__msg", id: `${prefix}-zip-msg`, role: "alert" });
  const out = h("output", { id: `${prefix}-radius-out`, for: `${prefix}-radius`, text: milesLabel(values.radius) });
  const radius = h("input", {
    id: `${prefix}-radius`,
    name: "radius",
    type: "range",
    min: "1",
    max: String(maxRadius),
    step: "1",
    value: String(values.radius),
  });
  radius.addEventListener("input", () => {
    out.textContent = milesLabel(radius.value);
  });

  const submit = h("button", { class: "btn btn--yellow btn--big", type: "submit", text: submitLabel });
  const locate = allowLocate
    ? h("button", { class: "btn btn--ghost", type: "button", id: `${prefix}-locate` }, icon("locate"), h("span", { text: "Use my location instead" }))
    : null;

  const form = h(
    "form",
    { class: "area-form", novalidate: true },
    h("div", { class: "field" }, h("label", { for: `${prefix}-zip`, text: "ZIP code" }), zip, msg),
    h(
      "div",
      { class: "field" },
      h("div", { class: "field__head" }, h("label", { for: `${prefix}-radius`, text: "How far" }), out),
      radius,
      h("div", { class: "range-ends", "aria-hidden": "true" }, h("span", { text: "1 mi" }), h("span", { text: `${maxRadius} mi` })),
    ),
    showKinds &&
      h(
      "fieldset",
      { class: "field" },
      h("legend", { text: "Show me" }),
      h(
        "div",
        { class: "segmented" },
        KIND_CHOICES.map(([value, label]) => {
          const id = `${prefix}-kind-${value}`;
          return h(
            "span",
            { class: "segmented__item" },
            h("input", { type: "radio", name: `${prefix}-kind`, id, value, checked: value === kind }),
            h("label", { for: id, text: label }),
          );
        }),
      ),
    ),
    submit,
    locate,
  );

  const read = () => {
    const picked = form.querySelector(`input[name="${prefix}-kind"]:checked`);
    const kinds = !picked ? values.kinds : picked.value === "all" ? ["food", "shop"] : [picked.value];
    return { zip: zip.value.trim(), radius: Number(radius.value), kinds };
  };
  const setMessage = (text) => {
    msg.textContent = text || "";
    zip.toggleAttribute("aria-invalid", !!text);
  };
  const setBusy = (busy) => {
    submit.disabled = busy;
    if (locate) locate.disabled = busy;
  };

  zip.addEventListener("input", () => {
    zip.value = zip.value.replace(/\D/g, "").slice(0, 5);
    setMessage("");
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    onSubmit(read(), { setMessage, setBusy });
  });
  if (locate) locate.addEventListener("click", () => onLocate(read(), { setMessage, setBusy }));

  return form;
}

/* ---- a link to pass on ---- */

// Copies text. True when it worked: the newer way first, then the older one, which also works inside a page
// that may not use the newer one.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* not allowed here */
  }
  const sheet = $("sheet");
  const box = h("textarea", { class: "copybox", readonly: "", "aria-hidden": "true", tabindex: "-1" });
  box.value = text;
  const back = document.activeElement;
  (sheet && !sheet.hidden ? sheet : document.body).append(box);
  box.focus({ preventScroll: true });
  box.select();
  let done = false;
  try {
    done = document.execCommand("copy");
  } catch {
    /* not that way either */
  }
  box.remove();
  if (back && typeof back.focus === "function") back.focus({ preventScroll: true });
  return done;
}

// The link itself, ready to copy by hand, under the round buttons of an open details sheet.
export function showLink(url) {
  const quick = $("sheet").querySelector(".quick");
  if (!quick) return;
  let field = $("sheet").querySelector(".linkfield");
  if (!field) {
    field = h("label", { class: "linkfield" }, h("span", { text: "Copy this link to share it" }), h("input", { type: "text", readonly: "", value: url }));
    quick.after(field);
  }
  const input = field.querySelector("input");
  input.focus({ preventScroll: true });
  input.select();
}

/* ---- sheets ---- */

let sheetToken = 0;
let lastFocus = null;
let pendingConfirm = null;
let onGone = null; // what the open sheet has to stop when it goes away

function leaveSheet() {
  const stop = onGone;
  onGone = null;
  if (stop) stop();
}

export function sheetIsOpen() {
  const sheet = $("sheet");
  return !!sheet && !sheet.hidden;
}

// The Back button of an Android phone closes the sheet, or goes one screen back inside it (`onBack`). Without this
// it would leave the app, with everything somebody typed. Browsers that don't have such a button don't have this.
let backWatch = null;
function watchBack(onBack) {
  if (backWatch) backWatch.destroy();
  backWatch = null;
  if (!onBack || typeof CloseWatcher !== "function") return;
  try {
    backWatch = new CloseWatcher();
    backWatch.onclose = () => {
      backWatch = null;
      onBack();
    };
  } catch {
    /* then Back does what it always did */
  }
}

let openedAt = "";

/** The tab that was open below the sheet when it came up. */
export const sheetFrom = () => openedAt;

// `onClose` is called when this sheet is closed or another one takes its place.
export function openSheet(content, { onBack = closeSheet, tone = "navy", onClose = null } = {}) {
  const sheet = $("sheet");
  const scrim = $("scrim");
  sheetToken += 1;
  leaveSheet();
  onGone = onClose;
  watchBack(() => onBack());
  if (sheet.hidden) lastFocus = document.activeElement;
  openedAt = location.hash;
  const close = h("button", { class: "sheet__close", type: "button", "aria-label": "Close", onclick: () => closeSheet() }, icon("close"));
  sheet.className = `sheet sheet--${tone}`;
  sheet.replaceChildren(close, content);
  sheet.hidden = false;
  scrim.hidden = false;
  sheet.scrollTop = 0;
  requestAnimationFrame(() => {
    sheet.classList.add("is-open");
    scrim.classList.add("is-on");
  });
  sheet.focus({ preventScroll: true });
}

export function closeSheet() {
  const sheet = $("sheet");
  const scrim = $("scrim");
  if (sheet.hidden) return;
  const token = (sheetToken += 1);
  leaveSheet();
  watchBack(null);
  sheet.classList.remove("is-open");
  scrim.classList.remove("is-on");
  if (pendingConfirm) {
    const settle = pendingConfirm;
    pendingConfirm = null;
    settle(false);
  }
  setTimeout(() => {
    if (token !== sheetToken) return; // another sheet opened meanwhile
    sheet.hidden = true;
    scrim.hidden = true;
    sheet.replaceChildren();
  }, 260);
  // Back to the button that opened it. It may have been drawn again since: then to the new one, or else to the
  // name of the screen.
  let to = lastFocus;
  if (to && to.dataset && !to.isConnected) {
    to = (to.dataset.keep && document.querySelector(`[data-keep="${CSS.escape(to.dataset.keep)}"]`)) || document.querySelector("main section:not([hidden]) h1[tabindex]");
  }
  if (to && typeof to.focus === "function") to.focus({ preventScroll: true });
}

// An in-page confirmation (the browser's own confirm box isn't available everywhere the app runs).
export function confirmSheet({ title, body, confirmLabel, cancelLabel = "Cancel" }) {
  return new Promise((resolve) => {
    const finish = (answer) => {
      pendingConfirm = null;
      resolve(answer);
      closeSheet();
    };
    const content = h(
      "div",
      { class: "panel" },
      h("h2", { class: "panel__title", id: "sheet-title", text: title }),
      h("p", { class: "panel__text", text: body }),
      h(
        "div",
        { class: "btn-row" },
        h("button", { class: "btn btn--ghost", type: "button", onclick: () => finish(false), text: cancelLabel }),
        h("button", { class: "btn btn--yellow", type: "button", onclick: () => finish(true), text: confirmLabel }),
      ),
    );
    openSheet(content);
    pendingConfirm = resolve;
  });
}

// Keeps Tab inside an open sheet and lets Escape close it.
export function bindSheetKeys() {
  $("scrim").addEventListener("click", () => closeSheet());
  document.addEventListener("keydown", (e) => {
    if (!sheetIsOpen()) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeSheet();
      return;
    }
    if (e.key !== "Tab") return;
    const sheet = $("sheet");
    const items = [...sheet.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

/* ---- messages ---- */

let toastTimer = 0;

// `action`: { label, onTap } puts a button behind the words, and gives a little longer to press it.
export function toast(text, action = null) {
  const el = $("toast");
  const off = () => el.classList.remove("is-on", "toast--act");
  el.replaceChildren(h("span", { text }));
  if (action) {
    el.append(h("button", { class: "toast__btn", type: "button", onclick: () => { off(); action.onTap(); }, text: action.label }));
  }
  el.classList.toggle("toast--act", !!action);
  el.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(off, action ? 6000 : Math.max(2200, 900 + text.length * 45)); // long enough to read
}

export function announce(text) {
  $("announcer").textContent = text;
}

/* ---- getting the app ---- */

const STEPS = {
  ios: [
    ["share", "Tap the Share button in Safari's toolbar."],
    ["plus", "Scroll down and tap Add to Home Screen."],
    ["heart", "Tap Add. HowLocal is now on your home screen."],
  ],
  android: [
    ["dots", "Tap the menu button (three dots) in Chrome."],
    ["download", "Tap Install app or Add to Home screen."],
    ["heart", "Tap Install. HowLocal is now on your home screen."],
  ],
};

// The "Get the app" sheet: store buttons once the apps exist, the browser's install button when
// it offers one, and step-by-step home screen instructions otherwise.
export function getAppPanel({ platform, canPrompt = false, stores = {}, link, onInstall }) {
  const storeButtons = [
    stores.ios && platform !== "android" ? ["Download on the App Store", stores.ios] : null,
    stores.android && platform !== "ios" ? ["Get it on Google Play", stores.android] : null,
  ].filter(Boolean);
  const steps = STEPS[platform];
  return h(
    "div",
    { class: "panel getapp" },
    h("h2", { class: "panel__title", id: "sheet-title", text: "Get HowLocal" }),
    h("p", {
      class: "panel__text",
      text: storeButtons.length
        ? "It's free. Download it and keep swiping."
        : "It's free. Add it to your home screen and it opens like any other app.",
    }),
    storeButtons.length
      ? h(
          "div",
          { class: "getapp__stores" },
          storeButtons.map(([label, href]) =>
            h("a", { class: "btn btn--yellow", href, target: "_blank", rel: "noopener", text: label }),
          ),
        )
      : null,
    canPrompt && platform !== "ios"
      ? h("button", { class: "btn btn--yellow getapp__install", type: "button", onclick: onInstall }, icon("download"), h("span", { text: "Install HowLocal" }))
      : null,
    steps
      ? h(
          "ol",
          { class: "getapp__steps", "aria-label": canPrompt ? "Or add it by hand" : "How to add it" },
          steps.map(([name, text]) => h("li", { class: "getapp__step" }, icon(name), h("span", { text }))),
        )
      : h(
          "div",
          { class: "getapp__desk" },
          h("p", { class: "panel__text", text: "HowLocal is made for phones. Open this link on your phone, then come back to this screen:" }),
          h("p", { class: "getapp__link", text: link }),
        ),
    h(
      "p",
      { class: "panel__text panel__text--quiet" },
      "Built by ",
      h("a", { href: "https://oyom.ai/", target: "_blank", rel: "noopener", text: "OYO" }),
      ", on his own.",
    ),
  );
}

// The van that drives through the town as people swipe.
export function van() {
  const span = h("span", { class: "van", "aria-hidden": "true" });
  span.innerHTML =
    '<svg viewBox="0 0 100 60"><g stroke="#001849" stroke-width="3" stroke-linejoin="round"><rect x="15" y="4" width="52" height="6" rx="3" fill="#E5482D"/><path d="M26 10v5M56 10v5" fill="none"/><path d="M5 45V26c0-7 5-12 12-12h47c7 0 11 3 14 9l5 10c7 1 12 3 12 9v3c0 2-1 3-3 3H8c-2 0-3-1-3-3z" fill="#FEC300"/><path d="M5 31h78c7 1 12 3 12 8v2H5z" fill="#fff"/><rect x="13" y="19" width="16" height="12" rx="2.5" fill="#BDE6FA"/><rect x="34" y="19" width="16" height="12" rx="2.5" fill="#BDE6FA"/><path d="M56 19h8c5 0 7 2 9 6l3 6H56z" fill="#BDE6FA"/></g><circle cx="90" cy="40" r="2.6" fill="#FEC300"/><g class="van__wheel"><circle cx="26" cy="49" r="8.5" fill="#001849"/><circle cx="26" cy="49" r="4" fill="#fff"/><path d="M26 45v8M22 49h8" stroke="#001849" stroke-width="1.6"/></g><g class="van__wheel"><circle cx="72" cy="49" r="8.5" fill="#001849"/><circle cx="72" cy="49" r="4" fill="#fff"/><path d="M72 45v8M68 49h8" stroke="#001849" stroke-width="1.6"/></g></svg>';
  return span;
}

// The van on its road, for the messages: driving while the app looks, parked when there is nothing more.
function scenery(busy) {
  return h("div", { class: `scenery${busy ? " is-driving" : ""}`, "aria-hidden": "true" }, h("span", { class: "scenery__road" }), van());
}

// The block shown in place of the deck: loading, nothing left, or a problem.
export function deckMessage({ title, text, note = "", busy = false, actions = [] }) {
  return h(
    "div",
    { class: `deck-msg${busy ? " deck-msg--busy" : ""}` },
    scenery(busy),
    h("h2", { class: "deck-msg__title", text: title }),
    text ? h("p", { class: "deck-msg__text", text }) : null,
    actions.length
      ? h(
          "div",
          { class: "deck-msg__actions" },
          actions.map(([label, onclick, style]) =>
            h("button", { class: `btn btn--${style || "ghost"}`, type: "button", onclick, text: label }),
          ),
        )
      : null,
    note ? h("p", { class: "deck-msg__note", text: note }) : null,
  );
}
