// The small pieces the Meetups screens are built from: faces, day tiles, fields and buttons.
import { h, icon, toast } from "../ui.js";
import { faceBack, faceSvg } from "./faces.js";
import { clock, dayParts, laClock } from "./when.js";
import { sayError } from "./words.js";

// Puts new things in place of the old ones. Leaves out the ones that aren't there: replaceChildren() alone would
// write "null".
export const fill = (el, ...things) => el.replaceChildren(...things.flat().filter((x) => x != null && x !== false));

/* ---- people ---- */

// Somebody's circle: their first checked photo, or their drawn face until there is one.
export function avatar(c, person, size = "") {
  const el = h("span", { class: `av${size ? ` av--${size}` : ""}`, "aria-hidden": "true" });
  el.style.background = faceBack(person.face);
  el.innerHTML = faceSvg(person.face);
  if (person.photo) c.pictures.show(el, person.photo);
  return el;
}

const SOMEBODY = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="16" r="7" fill="#7F90B5"/><path d="M6 40c0-10 6-15 14-15s14 5 14 15z" fill="#7F90B5"/></svg>';

function shadow() {
  const el = h("span", { class: "av av--some", "aria-hidden": "true" });
  el.innerHTML = SOMEBODY;
  return el;
}

// The seats of a meetup in one row: who is in, then the empty ones.
export function seatRow(c, m, most = 5) {
  const known = m.people || [];
  const filled = Math.min(m.in, most);
  const row = [];
  for (let i = 0; i < filled; i++) row.push(known[i] ? avatar(c, known[i], "s") : shadow());
  for (let i = m.in; i < m.size && row.length < most; i++) row.push(h("span", { class: "av av--s av--open", "aria-hidden": "true" }));
  return h("span", { class: "faces" }, row);
}

/* ---- days ---- */

export function dayTile(at) {
  const la = laClock(new Date(at).getTime());
  const day = dayParts(la.key);
  return h("span", { class: "day", "aria-hidden": "true" }, h("span", { class: "day__top", text: day.word === "Today" ? "Today" : day.weekday }), h("span", { class: "day__num", text: String(day.num) }), h("span", { class: "day__month", text: day.month }));
}

export { clock };

/* ---- fields and buttons ---- */

let fields = 0;

// A labelled input with room for a hint and a refusal: { node, input, say }.
export function field(label, input, { hint = "", most = 0 } = {}) {
  const id = `hl-f${++fields}`;
  input.id = id;
  const msg = h("p", { class: "field__msg", id: `${id}-m`, role: "alert" });
  const left = most ? h("span", { class: "field__left", "aria-hidden": "true" }) : null;
  if (most) {
    input.setAttribute("maxlength", String(most));
    const count = () => {
      left.textContent = input.value.length > most * 0.6 ? String(most - input.value.length) : "";
    };
    input.addEventListener("input", count);
    count();
  }
  if (hint) input.setAttribute("aria-describedby", `${id}-h`);
  const node = h("div", { class: "field" }, h("div", { class: "field__head" }, h("label", { for: id, text: label }), left), input, hint ? h("p", { class: "field__hint", id: `${id}-h`, text: hint }) : null, msg);
  return {
    node,
    input,
    say(text) {
      msg.textContent = text;
      if (text) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    },
  };
}

export const textInput = (attrs) => h("input", { class: "text-input", type: "text", autocomplete: "off", ...attrs });
export const textArea = (attrs) => h("textarea", { class: "text-input", ...attrs });

export function button(label, onclick, { style = "yellow", big = false, pic = "", type = "button", keep = null } = {}) {
  return h("button", { class: `btn btn--${style}${big ? " btn--big" : ""}`, type, onclick, "data-keep": keep }, pic ? icon(pic) : null, h("span", { text: label }));
}

export const linkButton = (label, onclick) => h("button", { class: "linkish", type: "button", onclick, text: label });

// A page of its own (the rules, privacy), next to the app.
export const pageLink = (label, href) => h("a", { href, target: "_blank", rel: "noopener", "data-keep": `page-${href}`, text: label });

export const notice = () => h("p", { class: "field__msg", role: "alert" });

/**
 * Makes a button do something that takes a moment: it can't be pressed twice, and a refusal is said in `say`
 * (a function) in plain words. `work` may return "stay" to keep the button off, because its screen is going away.
 * When the screen is gone already (a question took its place), the refusal is said in the short line at the top.
 */
export function onPress(btn, work, say = () => {}) {
  btn.addEventListener("click", async (event) => {
    event.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    say("");
    let stay = false;
    try {
      stay = (await work()) === "stay";
    } catch (err) {
      if (!err || !err.code) console.error(err);
      if (btn.isConnected) say(sayError(err), err);
      else toast(`That didn't go through. ${sayError(err)}`);
    } finally {
      btn.removeAttribute("aria-busy");
      if (!stay) btn.disabled = false;
    }
  });
  return btn;
}

// For something that is gone for good and has no question in between: the first tap asks, the second one does it.
export function twice(label, sure, act) {
  const btn = linkButton(label, () => {
    if (btn.dataset.sure) {
      act();
      return;
    }
    btn.dataset.sure = "yes";
    btn.textContent = sure;
    setTimeout(() => {
      delete btn.dataset.sure;
      btn.textContent = label;
    }, 4000);
  });
  return btn;
}

// Draws something again without losing the place of somebody who goes through it with a keyboard: the button with
// the same name in `data-keep` gets the focus back.
export function redraw(root, draw) {
  const now = document.activeElement;
  const held = now && root.contains(now) ? now.dataset.keep : "";
  draw();
  if (held) root.querySelector(`[data-keep="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}

const rows = (el) => [el, ...el.querySelectorAll(".reel")]; // what somebody may have moved sideways
const looks = (el) => el.outerHTML.replace(/(<time[^>]*>)[^<]*/g, "$1"); // "5 min ago" moves on without a new card
const plays = (el) => [...el.querySelectorAll("video")].some((v) => !v.paused) || !!el.querySelector('[aria-busy="true"]');

/**
 * Brings a list up to date and touches only what changed. What stays is never taken out, so a video keeps playing, a
 * row of pictures keeps its place and no photo blinks. `parts`: [[name, element], …] in order; without an element there
 * is no such part.
 */
export function freshen(list, parts) {
  const had = list.parts || new Map();
  const now = new Map();
  const moved = [];
  for (const [name, el] of parts) {
    if (!el) continue;
    const old = had.get(name);
    const key = looks(el);
    if (old && old.key === key) {
      const times = el.querySelectorAll("time");
      old.el.querySelectorAll("time").forEach((t, i) => (t.textContent = times[i].textContent));
      now.set(name, old);
    } else if (old && plays(old.el)) now.set(name, old); // not while somebody watches it
    else {
      now.set(name, { key, el });
      if (old) moved.push([el, rows(old.el).map((row) => row.scrollLeft)]);
    }
  }
  // The first part somebody sees stays where it is, also when something comes in above it.
  const top = list.getBoundingClientRect().top;
  const seen = list.scrollTop > 0 ? [...had].find(([, part]) => part.el.getBoundingClientRect().bottom > top) : null;
  const was = seen && seen[1].el.getBoundingClientRect().top;
  const nodes = [...now.values()].map((part) => part.el);
  for (const el of [...list.children]) if (!nodes.includes(el)) el.remove();
  nodes.forEach((el, i) => {
    if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null);
  });
  for (const part of now.values()) if (![...had.values()].includes(part)) whole(part.el);
  for (const [el, left] of moved) rows(el).forEach((row, i) => left[i] && (row.scrollLeft = left[i]));
  if (seen && now.has(seen[0])) list.scrollTop += now.get(seen[0]).el.getBoundingClientRect().top - was;
  list.parts = now;
}

// "Read all of it" stands only below words that were cut. How much fits depends on the screen and on how large somebody reads.
export function whole(el) {
  for (const p of el.querySelectorAll(".post__words--short")) p.nextElementSibling?.classList.toggle("is-off", p.scrollHeight <= p.clientHeight + 2);
}

// A tab: its list, and the one big button below it.
export function drawList(root, kind, parts, bar) {
  let list = root.querySelector(".meet-list");
  if (!list || !list.parts) {
    list = h("div", { class: `meet-list ${kind}`.trim() });
    fill(root, list, h("div", { class: "meet-bar" }));
  }
  const below = root.querySelector(".meet-bar");
  redraw(root, () => {
    freshen(list, parts);
    freshen(below, [["bar", bar]]);
    below.hidden = !bar;
  });
  return list;
}

export function loading(text = "One moment") {
  return h("p", { class: "meet-wait", role: "status" }, h("span", { class: "meet-wait__dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), h("span", { class: "sr-only", text }));
}

/* ---- photos ---- */

// Photos of people are private files: each one is fetched with this person's own sign-in, and only when it is about to
// be on the screen. `where` is "people" for photos on profiles and "reviews" for what is in reviews.
export class Pictures {
  #cloud;
  #waiting = new WeakMap(); // element -> what to do when it comes near the screen
  #later = new Map(); // element -> asks once more, for what didn't load
  #watch = null;

  constructor(cloud) {
    this.#cloud = cloud;
  }

  // Puts the photo into `el`, over whatever is there. When there is none, the drawn face simply stays.
  show(el, path, alt = "", where = "people") {
    if (!path) return;
    el.dataset.pic = path; // another photo makes another card
    this.#near(el, async () => {
      const url = await this.link(path, where);
      if (!url) {
        this.#later.set(el, () => this.show(el, path, alt, where));
        return;
      }
      const img = h("img", { alt, src: url, decoding: "async", draggable: "false" });
      img.addEventListener("error", () => img.remove());
      el.append(img);
    });
  }

  /** Asks again for what didn't load, and is still on the screen: the connection may be back. */
  again() {
    const all = [...this.#later];
    this.#later.clear();
    for (const [el, ask] of all) if (el.isConnected) ask();
  }

  // The address of the file on this phone, for a video or a picture somewhere else. "" when there is none.
  link(path, where = "people") {
    return path ? this.#cloud.photo(path, where).catch(() => "") : Promise.resolve("");
  }

  #near(el, go) {
    if (!globalThis.IntersectionObserver) return void go();
    this.#watch ||= new IntersectionObserver((seen) => {
      for (const { isIntersecting, target } of seen) {
        if (!isIntersecting) continue;
        this.#watch.unobserve(target);
        const todo = this.#waiting.get(target);
        this.#waiting.delete(target);
        if (todo) todo();
      }
    }, { rootMargin: "300px" });
    this.#waiting.set(el, go);
    this.#watch.observe(el);
  }
}
