// Planning a meetup: a spot from the app, a day, a time while it's open, what the plan is, and who with.
import { h, icon, toast } from "../ui.js";
import { formatMiles, haversineMi } from "../geo.js";
import { momentOf } from "../moments.js";
import { photosOf } from "../pictures.js";
import { hoursOf, nameOf } from "../profiles.js";
import { avatar, button, clock, field, fill, notice, onPress, textArea, textInput } from "./parts.js";
import { FACES } from "./faces.js";
import { daysFor, firstPick, momentAt } from "./when.js";
import { ideasFor } from "./words.js";
import { needPerson } from "./join.js";
import { openMeetup } from "./one.js";

const usable = (place) => /^[nwre]\d{1,14}$/.test(place.id) || place.sample;

// `send` is the day and the time of a plan that waited for a profile: it goes up by itself if they still fit.
export function openPlan(c, { place = null, send = null } = {}) {
  // A plan somebody started and left is still there, unless they come from another spot.
  if (!c.draft || (place && (!c.draft.place || c.draft.place.id !== place.id))) {
    c.draft = { title: "", note: "", many: true, size: 4, ask: false, day: "", min: 0, ...(c.draft || {}), place: place || (c.draft && c.draft.place) || null, picked: false };
  }
  const d = c.draft;
  if (!d.place) {
    pickSpot(c);
    return;
  }
  const hours = hoursOf(d.place);
  const days = daysFor(hours);
  if (!d.picked || !days.some((x) => x.key === d.day && x.times.includes(d.min))) {
    const first = firstPick(days, d.place.group);
    d.day = first ? first.day : "";
    d.min = first ? first.min : 0;
    d.picked = true;
  }

  const says = notice();
  const daySpot = h("div");
  const timeSpot = h("div");
  const withSpot = h("div");
  const title = field("What's the plan?", textInput({ value: d.title, placeholder: ideasFor(d.place.group)[0], enterkeyhint: "done" }), { most: 60 });
  const note = field("Anything they should know? (optional)", textArea({ rows: "2", placeholder: "I'll be by the door in a yellow jacket." }), { most: 240 });
  note.input.value = d.note;
  title.input.addEventListener("input", () => { d.title = title.input.value; title.say(""); });
  note.input.addEventListener("input", () => { d.note = note.input.value; note.say(""); });

  const drawTimes = () => {
    const day = days.find((x) => x.key === d.day);
    fill(timeSpot, 
      h("p", { class: "field__title", id: "plan-time", text: "What time?" }),
      day && day.times.length
        ? row("plan-time", day.times.map((min) => pick(clock(min), d.min === min, () => { d.min = min; drawTimes(); }, `time-${min}`)))
        : h("p", { class: "field__hint", text: "Pick another day." }),
      day && !day.known ? h("p", { class: "field__hint", text: "This listing has no opening hours, so check before you go." }) : null,
    );
    showPicked(timeSpot);
  };
  const drawDays = () => {
    fill(daySpot, 
      h("p", { class: "field__title", id: "plan-day", text: "Which day?" }),
      row("plan-day", days.map((x) => {
        const off = !x.times.length;
        const btn = h("button", { class: "day day--pick", type: "button", disabled: off, "aria-pressed": String(d.day === x.key), "aria-label": `${x.word ? `${x.word}, ` : ""}${x.line}${off ? ", closed" : ""}` }, h("span", { class: "day__top", text: x.word === "Today" ? "Today" : x.weekday }), h("span", { class: "day__num", text: String(x.num) }), h("span", { class: "day__month", text: off ? "Closed" : x.month }));
        btn.addEventListener("click", () => {
          d.day = x.key;
          if (!x.times.includes(d.min)) d.min = firstPick([x], d.place.group).min;
          drawDays();
          drawTimes();
          daySpot.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
        });
        return btn;
      })),
    );
    showPicked(daySpot);
  };
  const drawWith = () => {
    const face = (i) => avatar(c, { face: FACES[i] }, "s");
    const option = (many, name, sub, faces) => {
      const btn = h("button", { class: "with", type: "button", "aria-pressed": String(d.many === many) }, h("span", { class: "faces" }, faces.map(face)), h("b", { text: name }), h("small", { text: sub }));
      btn.addEventListener("click", () => { d.many = many; drawWith(); withSpot.querySelector('.with[aria-pressed="true"]').focus({ preventScroll: true }); });
      return btn;
    };
    const step = (by, label) => {
      const btn = h("button", { class: "stepper__btn", type: "button", "aria-label": label, disabled: by < 0 ? d.size <= 3 : d.size >= 8 }, icon(by < 0 ? "minus" : "plus"));
      btn.addEventListener("click", () => {
        d.size += by;
        drawWith();
        (withSpot.querySelector(`[aria-label="${label}"]:not(:disabled)`) || withSpot.querySelector(".stepper__btn:not(:disabled)")).focus({ preventScroll: true });
      });
      return btn;
    };
    const tick = h("input", { type: "checkbox", id: "plan-ask", checked: d.ask });
    tick.addEventListener("change", () => { d.ask = tick.checked; });
    fill(withSpot, 
      h("p", { class: "field__title", text: "Who with?" }),
      h("div", { class: "withs" }, option(false, "1 on 1", "They ask, you say yes", [6, 3]), option(true, "A group", "3 to 8 people", [1, 4, 8])),
      d.many
        ? h("div", { class: "group" }, h("div", { class: "stepper" }, step(-1, "One person fewer"), h("output", { class: "stepper__num", text: String(d.size) }), step(1, "One person more"), h("span", { class: "stepper__say", text: `people: you and up to ${d.size - 1} others` })), h("label", { class: "tick", for: "plan-ask" }, tick, h("span", { text: "I say yes to each person first" })))
        : null,
    );
  };

  const ideas = h("div", { class: "ideas", role: "group", "aria-label": "Ideas" }, ideasFor(d.place.group).map((text) => h("button", { class: "idea", type: "button", onclick: () => { title.input.value = d.title = text; title.input.dispatchEvent(new Event("input")); }, text })));

  const go = button("Put it on Meetups", () => {}, { big: true });
  onPress(go, async () => {
    title.say("");
    note.say("");
    const words = title.input.value.trim();
    if (words.length < 3) {
      title.say("Say in a few words what the plan is.");
      title.input.focus();
      return;
    }
    if (!d.day) {
      says.textContent = "Pick a day and a time.";
      return;
    }
    if (!c.person) {
      // The plan waits while they make a profile, and then it goes up by itself.
      const { day, min } = d;
      needPerson(c, () => openPlan(c, { send: { day, min } }), { why: "Your plan is ready. To put it up, you need a profile. It takes a minute." });
      return;
    }
    const { id, lat, lon } = d.place;
    const plan = { place: { id, lat, lon }, at: new Date(momentAt(d.day, d.min)).toISOString(), title: words, note: d.note.trim(), size: d.many ? d.size : 2, ask: d.many ? d.ask : true };
    const m = await c.rpc("plan_meetup", { plan });
    c.draft = null;
    c.filter = "all";
    c.host.cheer();
    toast("Your plan is up");
    c.close();
    openMeetup(c, m.id, { first: m });
    c.load({ quiet: true });
    return "stay";
  }, (text) => {
    says.textContent = text;
    if (text) says.scrollIntoView({ block: "center" });
  });

  drawDays();
  drawTimes();
  drawWith();
  c.sheet(
    h(
      "div",
      { class: "panel plan" },
      h("h2", { class: "panel__title", id: "sheet-title", text: "Plan a meetup" }),
      spotButton(d.place, () => pickSpot(c)),
      daySpot,
      timeSpot,
      h("div", {}, title.node, ideas),
      withSpot,
      note.node,
      h("p", { class: "one__small one__small--icon" }, icon("shield"), h("span", { text: "Anybody can see the spot, the day and the plan. Your name, photo and note are for people with a profile. Other people never see your email address." })),
      says,
      go,
    ),
    { key: "plan", again: () => openPlan(c, {}) },
  );
  showPicked(daySpot);
  showPicked(timeSpot);
  if (!send) return;
  if (send.day === d.day && send.min === d.min) go.click();
  else {
    // Making the profile took a while. Nothing goes up for a day somebody didn't pick.
    says.textContent = "The time you picked is too close now. Pick another one.";
    says.scrollIntoView({ block: "center" });
  }
}

const row = (label, items) => h("div", { class: "scrollrow", role: "group", "aria-labelledby": label }, items);

function pick(text, on, onclick, key) {
  const btn = h("button", { class: "pick", type: "button", "aria-pressed": String(on), "data-pick": key, text });
  btn.addEventListener("click", () => {
    const box = btn.closest(".scrollrow").parentElement;
    onclick();
    box.querySelector(`[data-pick="${key}"]`)?.focus({ preventScroll: true });
  });
  return btn;
}

// Brings the picked day or time into view, in the middle of its row.
function showPicked(box) {
  const line = box.querySelector(".scrollrow");
  const on = box.querySelector('[aria-pressed="true"]');
  if (line && on && line.clientWidth) line.scrollLeft = on.offsetLeft - line.offsetLeft - (line.clientWidth - on.clientWidth) / 2;
}

function spotButton(place, onclick) {
  return h("button", { class: "spot", type: "button", onclick }, small(place), h("span", {}, h("small", { text: "Where" }), h("b", { text: nameOf(place) }), h("small", { text: place.label })), h("span", { class: "spot__change", text: "Change" }));
}

// A small picture of a spot: a real photo when the app has one, else a drawing.
function small(place) {
  const el = h("span", { class: "spot__pic", "aria-hidden": "true" });
  const draw = () => {
    el.innerHTML = momentOf({ id: place.id, group: place.group, label: place.label, name: place.name }).svg;
  };
  const [photo] = photosOf(place);
  if (!photo) draw();
  else {
    const img = h("img", { src: photo.url, alt: "", loading: "lazy", decoding: "async" });
    img.addEventListener("error", draw);
    el.append(img);
  }
  return el;
}

/* ---- where ---- */

// The spots somebody saved or has been to. Anything else can be picked from its card.
export function pickSpot(c) {
  const area = c.host.area();
  const spots = c.host.town().filter(usable).map((p) => ({ ...p, dist: area ? haversineMi(area.lat, area.lon, p.lat, p.lon) : NaN }));
  const list = h("div", { class: "spots" });
  const draw = (find = "") => {
    const want = find.trim().toLowerCase();
    const hits = want ? spots.filter((p) => `${nameOf(p)} ${p.label}`.toLowerCase().includes(want)) : spots;
    fill(list, 
      ...hits.slice(0, 60).map((p) =>
        h("button", { class: "spot", type: "button", onclick: () => openPlan(c, { place: p }) }, small(p), h("span", {}, h("b", { text: nameOf(p) }), h("small", { text: [p.label, Number.isFinite(p.dist) ? formatMiles(p.dist) : ""].filter(Boolean).join(" · ") })), icon("right")),
      ),
      ...(hits.length ? [] : [h("p", { class: "panel__text", text: "Nothing in your town has that name." })]),
    );
  };
  draw();
  const search = spots.length > 8 ? h("input", { class: "text-input", type: "search", placeholder: "Find a spot in your town", "aria-label": "Find a spot in your town" }) : null;
  if (search) search.addEventListener("input", () => draw(search.value));
  c.sheet(
    h(
      "div",
      { class: "panel plan" },
      h("h2", { class: "panel__title", id: "sheet-title", text: spots.length ? "Where to?" : "Find a spot first" }),
      h("p", { class: "panel__text", text: spots.length ? "These are the spots in your town. Want another one? Open its card and tap “Plan a meetup here”." : "Swipe a little. Save a spot you'd like to meet at, or open its card and tap “Plan a meetup here”." }),
      search,
      spots.length ? list : button("Start swiping", () => { c.close(); c.host.start(); }, { big: true }),
    ),
    { key: "where", again: () => pickSpot(c) },
  );
}
