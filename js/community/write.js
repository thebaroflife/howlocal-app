// The letter box on write.html: anybody can write to the people who look after HowLocal, with or without
// an account. The fields change with what the letter is about.
import { CONFIG } from "../config.js";
import { EARLY, isOn } from "./open.js";
import { patience } from "./cloud.js";

export const TICKS = {
  mine: "This shows me, or somebody I speak for",
  no_yes: "I did not agree to it being shared",
};

// `where`, `words`, `name` and `reach` are [question, hint]. A letter without `where` doesn't ask for it.
// `must` lists what can't be left out. The server checks the name and the way to reach somebody once more.
export const KINDS = {
  private: {
    note: [
      "We take private photos down within 48 hours, with exact copies of them in HowLocal.",
      "You can write for yourself or for somebody you speak for. Please don't send us the photo.",
    ],
    where: ["Where did you see it?", "The first name on the profile, or the spot of the review, and which photo it is."],
    words: ["What does the photo show?", "A few words, so that we find the right one."],
    ticks: true,
    name: ["Your full name", "Typing it here counts as your signature."],
    reach: ["How can we reach you?", "An email address or a phone number."],
    must: ["where", "words", "ticks", "name", "reach"],
    done: "We look at this first, and take the photo down within 48 hours.",
  },
  child: {
    urgent: true,
    note: [
      "If it is happening now, call 911 first.",
      "You can also report it to the CyberTipline, report.cybertip.org. Please don't send pictures of a child to anybody.",
    ],
    where: ["Where did you see it?", "A first name, a meetup, or a spot. Leave it empty if you don't know."],
    words: ["What is going on?", "What you saw, and when."],
    name: ["Your name", "Only if you want to."],
    reach: ["How can we reach you?", "Only if you want to. It helps when we have a question."],
    must: ["words"],
    done: "We look at this first. If the child is in danger now, please call 911.",
  },
  copyright: {
    note: ["For your own photo, drawing or text that somebody put into HowLocal without your permission."],
    where: ["Where did you see it?", "The spot, the profile or the meetup it is in."],
    words: ["What was copied?", "Tell us what your work is, where the original can be found, and that it is yours or that you speak for the owner."],
    name: ["Your full name", "Typing it here counts as your signature, and says that what you wrote is true."],
    reach: ["How can we reach you?", "An email address or a phone number."],
    must: ["where", "words", "name", "reach"],
    done: "A person looks at it and answers you.",
  },
  shop: {
    note: [
      "For shop owners. A review comes down when it breaks the house rules or isn't about a real visit. It doesn't come down because it is bad news.",
      "You can also answer below the review yourself: make a profile, and say who you are.",
    ],
    where: ["Which review is it?", "Your shop, the first name on the review, and about when it was posted."],
    words: ["What is wrong with it?", "What isn't true, or which rule it breaks."],
    name: ["Your name", "And what you do at the shop."],
    reach: ["How can we reach you?", "An email address or a phone number."],
    must: ["where", "words", "name", "reach"],
    asks: { where: "Please tell us which review it is.", name: "Please tell us your name and what you do at the shop." },
    done: "A person looks at it and answers you.",
  },
  appeal: {
    note: ["For when we took something down, or paused or removed you, and you think that was wrong."],
    words: ["What should we look at again?", "What happened, and why you see it differently."],
    name: ["Your first name in the app", ""],
    reach: ["Your email address", "The one you sign in with, so that we find your account."],
    must: ["words", "reach"],
    done: "A person looks at it again and answers you.",
  },
  question: {
    note: ["Also for a copy of what we keep about you, or to have something corrected or deleted."],
    words: ["What would you like to know?", ""],
    name: ["Your name", "Only if you want to."],
    reach: ["How can we reach you?", "An email address, so that we can answer."],
    must: ["words", "reach"],
    done: "A person reads it and answers you.",
  },
};

const trim = (s) => String(s || "").trim();

// "?kind=private" picks what the letter is about. Anything else picks nothing.
export function kindFrom(search) {
  const kind = new URLSearchParams(search).get("kind");
  return Object.hasOwn(KINDS, kind) ? kind : "";
}

// The first thing that is missing: { field, say }, or null when the letter can go.
export function missing(kind, values) {
  if (!Object.hasOwn(KINDS, kind)) return { field: "kind", say: SAY.what };
  const { must, asks = {} } = KINDS[kind];
  if (must.includes("where") && !trim(values.where)) return { field: "where", say: asks.where || "Please tell us where you saw it." };
  if (trim(values.words).length < 5) return { field: "words", say: SAY.empty };
  if (must.includes("ticks") && !(values.mine && values.no_yes)) return { field: "ticks", say: "Please tick both lines. We need them to take a private photo down." };
  if (must.includes("name") && !trim(values.name)) return { field: "name", say: asks.name || SAY.name };
  if (must.includes("reach") && !trim(values.reach)) return { field: "reach", say: SAY.reach };
  return null;
}

// The letter as the desk gets it. The ticks and the place are written into the words. They go first, because
// the server cuts a letter after 2,000 characters.
export function buildLetter(kind, values) {
  const about = KINDS[kind];
  const ticked = about.ticks ? Object.keys(TICKS).filter((tick) => values[tick]).map((tick) => `Ticked: ${TICKS[tick]}.`) : [];
  const where = about.where && trim(values.where) ? [`Where: ${trim(values.where)}`] : [];
  return {
    kind,
    name: trim(values.name),
    reach: trim(values.reach),
    words: [...ticked, ...where, trim(values.words)].join("\n"),
  };
}

const SAY = {
  what: "Please pick what your letter is about.",
  empty: "Please write a few words, so that we know what to look at.",
  name: "Please type your full name. It counts as your signature.",
  reach: "Please tell us how to reach you, so that we can answer.",
  slow_down: "A lot of letters came in just now, so this one was not sent. Please try again later. If somebody is in danger, call 911.",
  lost: "We couldn't tell if your letter arrived. Check your connection and send it again. Twice is fine.",
  other: "Something went wrong on our side and your letter was not sent. Please try again in a few minutes.",
};

// A code from the server as a sentence.
export const sentence = (code) => (Object.hasOwn(SAY, code) ? SAY[code] : SAY.other);

// The letter box opens together with the Feed and Meetups. A phone with an early look can try it before.
function isOpen() {
  let early = false;
  try {
    early = localStorage.getItem(EARLY) === "true";
  } catch {
    // a browser that keeps nothing
  }
  return isOn(CONFIG.community, early);
}

// Sends the letter and answers with its case number. Throws an Error with a code for `sentence`.
export async function send(letter, { community = CONFIG.community, post = globalThis.fetch } = {}) {
  let res;
  let body;
  try {
    res = await post(`${community.url}/rest/v1/rpc/write_to_desk`, {
      method: "POST",
      headers: { apikey: community.key, "Content-Type": "application/json" },
      body: JSON.stringify({ letter }),
      signal: patience(20000),
    });
    body = await res.json();
  } catch {
    throw new Error(res && !res.ok ? "other" : "lost");
  }
  if (!res.ok) throw new Error((body && body.message) || "other");
  if (!body || !body.case) throw new Error("lost");
  return body.case;
}

/* ---------- the page ---------- */

function start() {
  const $ = (id) => document.getElementById(id);
  const form = $("letter");
  if (!isOpen()) {
    // Another way in, for as long as there is no backend. A person reads that form too.
    const form = document.createElement("a");
    Object.assign(form, { href: CONFIG.ownerForm.url, target: "_blank", rel: "noopener noreferrer", textContent: "the form for shop owners" });
    $("letter-off").replaceChildren("The letter box opens together with the Feed and Meetups. Until then, use ", form, ". A person reads what comes in there too.");
    return;
  }
  $("letter-off").hidden = true;
  form.hidden = false;

  const kindNow = () => form.elements.kind.value;

  // Asks the questions that go with this kind of letter. What was typed already stays.
  function show(kind) {
    const about = KINDS[kind];
    $("letter-fields").hidden = false;
    $("letter-note").className = about.urgent ? "letter__note is-urgent" : "letter__note";
    $("letter-note").replaceChildren(...about.note.map((text) => paragraph(text)));
    for (const field of ["where", "words", "name", "reach"]) {
      $(`line-${field}`).hidden = !about[field];
      if (!about[field]) continue;
      document.querySelector(`label[for="${field}"]`).textContent = about[field][0];
      $(`${field}-hint`).textContent = about[field][1];
      $(field).required = about.must.includes(field);
    }
    $("ticks").hidden = !about.ticks;
    complain(null);
  }

  // Says what is wrong and goes to the field it is about.
  function complain(problem) {
    $("letter-error").textContent = problem ? problem.say : "";
    $("ticks").classList.toggle("is-wrong", !!problem && problem.field === "ticks");
    for (const field of ["where", "words", "name", "reach"]) {
      if (problem && problem.field === field) $(field).setAttribute("aria-invalid", "true");
      else $(field).removeAttribute("aria-invalid");
    }
    if (!problem || !problem.field) return;
    const target = problem.field === "ticks" ? form.querySelector("#ticks input:not(:checked)") : $(problem.field);
    if (target) target.focus();
  }

  function finish(kind, number) {
    const done = $("letter-done");
    const title = document.createElement("h2");
    title.textContent = "Your letter is in";
    const line = paragraph(`Case number ${number}`);
    line.className = "letter-done__case";
    done.replaceChildren(title, line, paragraph("Write this number down, or take a screenshot. Mention it if you write again."), paragraph(KINDS[kind].done));
    form.hidden = true;
    done.hidden = false;
    done.focus();
  }

  form.addEventListener("change", (event) => {
    if (event.target.name === "kind") show(event.target.value);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const kind = kindNow();
    const values = Object.fromEntries(new FormData(form));
    const problem = missing(kind, values);
    complain(problem);
    const button = $("letter-send");
    if (problem || button.disabled) return;
    button.disabled = true;
    button.textContent = "Sending";
    try {
      finish(kind, await send(buildLetter(kind, values)));
    } catch (err) {
      const field = ["name", "reach"].includes(err.message) ? err.message : err.message === "empty" ? "words" : "";
      complain({ field, say: sentence(err.message) });
    } finally {
      button.disabled = false;
      button.textContent = "Send it";
    }
  });

  const asked = kindFrom(location.search);
  if (asked) form.elements.kind.value = asked;
  // A browser that comes back to this page may have kept the choice.
  if (kindNow()) show(kindNow());
}

function paragraph(text) {
  const p = document.createElement("p");
  p.textContent = text;
  return p;
}

if (typeof document !== "undefined") start();
