// Somebody else's profile, and the two things that keep people safe: block and report.
import { h, icon, toast, confirmSheet } from "../ui.js";
import { LEVELS } from "../town.js";
import { button, fill, loading, notice, onPress, pageLink, textArea } from "./parts.js";
import { faceBack, faceSvg } from "./faces.js";
import { cameLine, REASONS, sayError } from "./words.js";
import { dayParts, whenLine } from "./when.js";
import { openMeetup } from "./one.js";
import { openMe } from "./me.js";

export const levelName = (step) => (LEVELS[step] || LEVELS[0]).name;

const URGENT = ["child", "unsafe", "young"];

/** `meetup` is the one they were found in: its planner can take them out of it. */
export async function openPerson(c, id, { meetup = null } = {}) {
  if (c.person && c.person.id === id) {
    openMe(c);
    return;
  }
  const root = h("div", { class: "panel who" }, h("h2", { class: "sr-only", id: "sheet-title", text: "Profile" }), loading());
  c.sheet(root, { key: `person ${id}`, tone: "paper", again: () => openPerson(c, id, { meetup }) });
  let p;
  try {
    p = await c.rpc("person", { who: id });
  } catch (err) {
    fill(root, h("h2", { class: "panel__title", id: "sheet-title", text: err.code === "gone" ? "This profile isn't here any more" : "This profile didn't load" }), h("p", { class: "panel__text", text: err.code === "gone" ? "" : sayError(err) }));
    return;
  }
  const says = notice();
  const say = (words) => {
    says.textContent = words;
  };
  const inMine = meetup && meetup.me === "planner" && meetup.state === "on" && new Date(meetup.at).getTime() > Date.now() && meetup.people.some((x) => x.id === id);
  const take = inMine ? button("Take out of this meetup", () => {}, { style: "ghost" }) : null;
  if (take) {
    onPress(take, async () => {
      const yes = await confirmSheet({ title: `Take ${p.name} out?`, body: "They see that they're out the next time they open HowLocal. Nothing is sent to their phone. They can't join this one again.", confirmLabel: "Take out", cancelLabel: "No, go back" });
      try {
        if (yes) {
          await c.rpc("take_out", { meetup: meetup.id, who: id });
          toast(`${p.name} is out`);
          c.load({ quiet: true });
        }
      } finally {
        openMeetup(c, meetup.id);
      }
    }, say);
  }
  const since = dayParts(`${p.since}-15`);
  const others = p.planned.filter((m) => !meetup || m.id !== meetup.id);
  fill(root, 
    pictures(c, p),
    h("h2", { class: "who__name", id: "sheet-title", text: p.name }),
    p.town ? h("p", { class: "who__town" }, icon("pin"), h("span", { text: p.town })) : null,
    p.line ? h("p", { class: "who__line", text: p.line }) : null,
    h("p", { class: "me__facts" }, h("span", { class: "chip", text: levelName(p.step) }), h("span", { class: "chip", text: cameLine(p.came) }), h("span", { class: "chip", text: `Here since ${since.month} ${p.since.slice(0, 4)}` })),
    p.reviews.length ? h("div", { class: "who__plans" }, h("h3", { class: "panel__sub", text: `${p.reviewed} ${p.reviewed === 1 ? "review" : "reviews"}` }), p.reviews.map((r) => reviewRow(c, r))) : null,
    others.length ? h("div", { class: "who__plans" }, h("h3", { class: "panel__sub", text: `${p.name}'s plans` }), others.map((m) => h("button", { class: "one__spot", type: "button", onclick: () => openMeetup(c, m.id, { first: m }) }, icon("calendar"), h("span", {}, h("b", { text: m.title }), h("small", { text: `${whenLine(m.at)}, ${m.place.name}` })), icon("right")))) : null,
    says,
    take,
    h("div", { class: "btn-row" }, button("Block", () => block(c, p), { style: "ghost" }), button("Report", () => openReport(c, { kind: "person", id: p.id, who: p, photos: p.photos, meetup: meetup ? meetup.id : null }), { style: "ghost" })),
  );
}

// One line for a review, on a profile.
export function reviewRow(c, r) {
  return h("button", { class: "one__spot", type: "button", onclick: () => c.openReview(r.id) }, icon(r.again ? "flag" : "close"), h("span", {}, h("b", { text: r.place.name }), h("small", { text: r.gone ? "Taken down" : r.words || (r.again ? "Would go back" : "Wouldn't go back") })), icon("right"));
}

// Their photos side by side, or their drawn face, large.
function pictures(c, p) {
  if (!p.photos.length) {
    const el = h("div", { class: "who__face", "aria-hidden": "true" });
    el.style.background = faceBack(p.face);
    el.innerHTML = faceSvg(p.face);
    return el;
  }
  return h("div", { class: `who__photos${p.photos.length === 1 ? " who__photos--one" : ""}`, role: "group", tabindex: "0", "aria-label": `${p.photos.length} ${p.photos.length === 1 ? "photo" : "photos"} of ${p.name}` }, p.photos.map((path, i) => {
    const box = h("span", { class: "who__photo" });
    c.pictures.show(box, path, `${p.name}, photo ${i + 1}`);
    return box;
  }));
}

/* ---- block ---- */

export async function block(c, who) {
  const yes = await confirmSheet({ title: `Block ${who.name}?`, body: "You two no longer see each other's profile, reviews, plans or messages, and can't join the same meetup. They don't get told.", confirmLabel: "Block", cancelLabel: "No, go back" });
  if (!yes) {
    openPerson(c, who.id);
    return;
  }
  try {
    const { shared, mine } = await c.rpc("block_person", { who: who.id });
    toast(`${who.name} is blocked`);
    c.moved();
    c.hello().catch(() => {});
    if (shared.length || mine.length) stillKnown(c, who, shared, mine);
    else c.close();
  } catch (err) {
    openPerson(c, who.id);
    toast(`That didn't go through. ${sayError(err)}`);
  }
}

// Blocking somebody doesn't take away what they know: when and where my own plan is, and that I'm in a group with
// them. So both are shown right away, each with the way out.
function stillKnown(c, who, shared, mine) {
  const row = (m, label, call, done) => {
    const says = notice();
    const out = button(label, () => {}, {});
    const el = h("div", { class: "together" }, h("p", {}, h("b", { text: m.title }), h("br"), `${whenLine(m.at)}, ${m.place.name}`), out, says);
    onPress(out, async () => {
      c.take(await c.rpc(call, { meetup: m.id }));
      c.load({ quiet: true });
      fill(el, h("p", { text: done }));
    }, (words) => {
      says.textContent = words;
    });
    return el;
  };
  c.stack = []; // no way back to the profile of somebody who was just blocked
  c.sheet(
    h(
      "div",
      { class: "panel" },
      h("h2", { class: "panel__title", id: "sheet-title", text: mine.length ? `${who.name} knows where you'll be` : "You're both in this one" }),
      mine.length ? h("p", { class: "panel__text", text: `They were in, or asked to join, and aren't told that they're out. They still know when and where ${mine.length === 1 ? "your plan is" : "your plans are"}. Not sure? Call it off, or plan another one somewhere else.` }) : null,
      mine.map((m) => row(m, "Call it off", "call_off", `“${m.title}” is called off.`)),
      shared.length ? h("p", { class: "panel__text", text: `${who.name} is also going to ${shared.length === 1 ? "this meetup" : "these meetups"}. You won't see each other in the app, but you would there. Want to leave?` }) : null,
      shared.map((m) => row(m, "Give up my seat", "leave_meetup", `You're out of “${m.title}”.`)),
      button(mine.length ? "Keep the rest as it is" : "Done", () => c.close(), { style: "ghost" }),
    ),
    { key: "together", again: null },
  );
}

/* ---- report ---- */

/** about: { kind: "person" | "meetup" | "talk" | "review" | "answer", id, meetup, who, photos, media } */
export function openReport(c, about) {
  let why = "";
  let what = about.kind;
  let id = about.id;
  const says = notice();
  const words = textArea({ rows: "3", maxlength: "600", placeholder: "What happened? (optional)", "aria-label": "What happened? (optional)" });
  const urgent = h("p", { class: "sticker sticker--warn", hidden: true }, icon("shield"), h("span", { text: "If somebody is in danger right now, call 911 first. Then tell us." }));
  const list = h("div", { class: "reasons", role: "radiogroup", "aria-labelledby": "sheet-title" });
  const shown = (about.media || []).filter((m) => m.state === "ok");
  // A review without pictures can't show anybody.
  const fits = ([key, , only]) => (!only || only.includes(what)) && !(what === "review" && !shown.length && ["minor", "private"].includes(key));
  const draw = () => {
    if (!REASONS.some((r) => r[0] === why && fits(r))) why = "";
    fill(list,
      ...REASONS.filter(fits).map(([key, label]) => {
        const input = h("input", { type: "radio", name: "why", value: key, checked: why === key });
        input.addEventListener("change", () => {
          why = key;
          says.textContent = "";
          urgent.hidden = !URGENT.includes(key);
        });
        return h("label", { class: "tick" }, input, h("span", { text: label }));
      }),
    );
  };
  draw();

  // A profile with photos: the report can be about one of them.
  let which = null;
  if (about.kind === "person" && about.photos && about.photos.length) {
    const pick = h("select", { class: "text-input", "aria-label": "What is it about?" }, h("option", { value: "", text: `${about.who.name}'s profile` }), about.photos.map((path, i) => h("option", { value: path, text: `Photo ${i + 1}` })));
    pick.addEventListener("change", () => {
      what = pick.value ? "photo" : "person";
      id = pick.value || about.id;
      draw();
    });
    which = pick;
  }
  // A review with pictures: the same.
  if (about.kind === "review" && shown.length) {
    const pick = h("select", { class: "text-input", "aria-label": "What is it about?" }, h("option", { value: "", text: "What it says" }), shown.map((m, i) => h("option", { value: m.path, text: `${m.kind === "video" ? "The video" : `Photo ${i + 1}`}` })));
    pick.addEventListener("change", () => {
      what = pick.value ? "media" : "review";
      id = pick.value || about.id;
      draw();
    });
    which = pick;
  }

  const send = button("Send the report", () => {}, { big: true });
  onPress(send, async () => {
    if (!why) {
      says.textContent = "Pick what's wrong first.";
      return;
    }
    await c.rpc("report", { about: { kind: what, id, why, words: words.value, ...(about.meetup ? { meetup: about.meetup } : {}) } });
    thanks(c, about.who);
    return "stay";
  }, (text) => {
    says.textContent = text;
  });

  const title = { person: `Report ${about.who ? about.who.name : "this profile"}`, meetup: "Report this meetup", talk: "Report this message", review: "Report this review", answer: "Report this answer" }[about.kind];
  c.sheet(
    h("div", { class: "panel" }, h("h2", { class: "panel__title", id: "sheet-title", text: title }), h("p", { class: "panel__text", text: "A person reads every report. We never tell anybody who sent it." }), which, list, urgent, words, says, send),
    { key: "report", again: () => openReport(c, about) },
  );
}

function thanks(c, who) {
  c.stack = [];
  c.sheet(
    h(
      "div",
      { class: "panel" },
      h("h2", { class: "panel__title", id: "sheet-title", text: "Thanks for telling us" }),
      h("p", { class: "panel__text", text: "We look at it as soon as we can, usually within a day. The answer shows up at the top of Meetups." }),
      h("p", { class: "panel__text" }, "Something urgent we should know? ", pageLink("Write to us", "write.html"), "."),
      who ? button(`Block ${who.name} too`, () => block(c, who), { style: "ghost" }) : null,
      button("Done", () => c.close(), {}),
    ),
    { key: "thanks", again: null },
  );
}
