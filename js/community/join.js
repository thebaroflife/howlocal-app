// Getting in: how old somebody is, a code by email instead of a password, and then a profile. Asked only when
// somebody wants to plan or join something. Looking around needs none of it.
import { h, icon } from "../ui.js";
import { button, field, linkButton, loading, notice, onPress, pageLink, textInput } from "./parts.js";
import { laClock } from "./when.js";
import { profileForm } from "./me.js";

const YOUNG = "hl.young"; // when somebody said they are under 18, on this phone
const YOUNG_MS = 24 * 3600 * 1000;
const AGAIN_S = 30; // before a new code can be asked for
const LONGEST = 10; // digits a code can have
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Makes sure there is a person with a profile, then calls `then`. `why` is said at the top, with `instead`, a page
 * for people who don't want one: [its name, its address]. `known` starts with
 * the email address, for somebody who says they have a profile already.
 */
export function needPerson(c, then, { why = "", instead = null, known = false } = {}) {
  const way = { why, instead, then, born: "", email: "" };
  if (c.person) return then();
  if (c.cloud.session) return whoIsIt(c, way);
  return known ? askEmail(c, way, true) : askBorn(c, way);
}

const title = (text) => h("h2", { class: "panel__title", id: "sheet-title", text });
const text = (words) => h("p", { class: "panel__text", text: words });
const panel = (...more) => h("form", { class: "panel join", novalidate: "" }, ...more);

// Return in a field presses the button of its screen.
function onEnter(form, btn) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    btn.click();
  });
}

/* ---- how old ---- */

export function adult(born, now = Date.now()) {
  const [y, m, d] = born.split("-").map(Number);
  const today = laClock(now);
  return today.year - y - (today.month < m || (today.month === m && today.num < d) ? 1 : 0) >= 18;
}

// A day that exists: no 31st of February.
export function realDay(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && date.getTime() <= Date.now();
}

function askBorn(c, way) {
  const said = c.host.storage.get(YOUNG);
  if (said && Date.now() - said < YOUNG_MS) return tooYoung(c);
  const pick = (label, name, items) => {
    const el = h("select", { class: "text-input", autocomplete: name, "aria-label": label }, h("option", { value: "", text: label }), items.map(([value, words]) => h("option", { value, text: words })));
    return el;
  };
  const year = laClock(Date.now()).year;
  const month = pick("Month", "bday-month", MONTHS.map((name, i) => [i + 1, name]));
  const day = pick("Day", "bday-day", Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]));
  const years = pick("Year", "bday-year", Array.from({ length: year - 1919 }, (_, i) => [year - i, String(year - i)]));
  const says = notice();
  const next = button("Next", () => {}, { big: true });
  onPress(next, async () => {
    const [y, m, d] = [years, month, day].map((el) => Number(el.value));
    if (!y || !m || !d) {
      says.textContent = "Pick the month, the day and the year.";
      return;
    }
    if (!realDay(y, m, d)) {
      says.textContent = "That birth date doesn't look right.";
      return;
    }
    const born = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (!adult(born)) {
      c.host.storage.set(YOUNG, Date.now());
      // They signed in before we asked: nothing of that stays.
      if (c.cloud.session) {
        await c.rpc("delete_account");
        await c.cloud.signOut({ gone: true });
      }
      tooYoung(c);
      return;
    }
    way.born = born;
    if (c.cloud.session) makeProfile(c, way);
    else askEmail(c, way);
  });
  const form = panel(
    title("When were you born?"),
    text(way.why || "You need a profile for this, and you have to be 18 or older."),
    way.instead ? h("p", { class: "panel__text" }, "No time for that? ", pageLink(...way.instead), " instead.") : null,
    h("fieldset", { class: "born" }, h("legend", { class: "sr-only", text: "Your birth date" }), month, day, years),
    h("p", { class: "one__small", text: "We check it once and don't keep it. Nobody sees it." }),
    says,
    next,
    c.cloud.session ? null : h("p", { class: "join__other" }, "Been here before? ", linkButton("Sign in", () => askEmail(c, way, true))),
  );
  onEnter(form, next);
  c.sheet(form, { key: "born", again: () => askBorn(c, way) });
}

function tooYoung(c) {
  c.sheet(h("div", { class: "panel join" }, title("A profile is for adults"), text("You have to be 18 or older to write a review or go to a meetup. Reading reviews, swiping and saving are for everybody."), button("Back to swiping", () => { c.close(); c.host.start(); }, {})), { key: "young", again: () => tooYoung(c) });
}

/* ---- the code ---- */

function askEmail(c, way, known = false) {
  const mail = field("Your email", h("input", { class: "text-input", type: "email", autocomplete: "email", inputmode: "email", autocapitalize: "none", spellcheck: "false", placeholder: "you@example.com", value: way.email }));
  const send = button("Send me a code", () => {}, { big: true });
  onPress(send, async () => {
    const email = mail.input.value.trim();
    await c.cloud.sendCode(email);
    way.email = email;
    askCode(c, way);
  }, (words) => mail.say(words));
  const form = panel(
    title(known ? "Welcome back" : "Where do we send your code?"),
    text("There's no password. We email you a code to let you in. Nobody else sees your address."),
    mail.node,
    send,
    known ? h("p", { class: "join__other" }, "New here? ", linkButton("Make a profile", () => askBorn(c, way))) : null,
    h("p", { class: "one__small" }, "By going on you agree to the ", pageLink("Terms", "terms.html"), ". Here's ", pageLink("what we keep", "privacy.html"), "."),
  );
  onEnter(form, send);
  c.sheet(form, { key: "email", again: () => askEmail(c, way, known) });
  mail.input.focus({ preventScroll: true });
}

function askCode(c, way) {
  const long = c.cloud.digits; // 0 when that isn't known: then nothing is sent before somebody presses the button
  const code = field("The code", h("input", { class: "text-input code-input", type: "text", autocomplete: "one-time-code", inputmode: "numeric", pattern: "[0-9]*", placeholder: "0".repeat(long || 6) }));
  const next = button("Let me in", () => {}, { big: true });
  onPress(next, async () => {
    await c.cloud.checkCode(way.email, code.input.value);
    await whoIsIt(c, way);
    return "stay";
  }, (words) => {
    code.say(words);
    if (words) code.input.select();
  });
  code.input.addEventListener("input", () => {
    const digits = code.input.value.replace(/\D/g, "").slice(0, LONGEST);
    if (digits !== code.input.value) code.input.value = digits;
    code.say("");
    if (long && digits.length === long) next.click();
  });
  const again = linkButton("Send a new one", () => {});
  let left = AGAIN_S;
  const tick = () => {
    again.disabled = left > 0;
    again.textContent = left > 0 ? `Send a new one in ${left}` : "Send a new one";
  };
  tick();
  const timer = setInterval(() => {
    left -= 1;
    tick();
    if (left <= 0) clearInterval(timer);
  }, 1000);
  again.addEventListener("click", async () => {
    again.disabled = true;
    try {
      await c.cloud.sendCode(way.email);
      askCode(c, way);
    } catch {
      code.say("We couldn't send a new code yet. Wait a minute.");
      again.disabled = false;
    }
  });
  const form = panel(
    title("Check your email"),
    text(c.cloud.practice ? "This is a practice run, so no email is sent. Your code is 123456." : `We sent a code to ${way.email}. It can take a minute. Not there? Look in spam.`),
    code.node,
    next,
    h("p", { class: "join__other" }, again, " or ", linkButton("use another email", () => askEmail(c, way))),
  );
  onEnter(form, next);
  c.sheet(form, { key: "code", again: () => askCode(c, way), onClose: () => clearInterval(timer) });
  code.input.focus({ preventScroll: true });
}

/* ---- who it is ---- */

// Signed in: somebody we know goes on, somebody new makes a profile.
async function whoIsIt(c, way) {
  c.sheet(h("div", { class: "panel join" }, h("h2", { class: "sr-only", id: "sheet-title", text: "One moment" }), loading()), { key: "who", again: () => whoIsIt(c, way) });
  try {
    await c.hello();
  } catch {
    c.sheet(h("div", { class: "panel join" }, title("That didn't load"), text("Check your connection and try again."), button("Try again", () => whoIsIt(c, way), {})), { key: "who", again: () => whoIsIt(c, way) });
    return;
  }
  c.load({ quiet: true });
  if (c.person) {
    c.stack = [];
    way.then();
    return;
  }
  c.stack = []; // the code was right: there is nothing to go back to
  if (way.born) makeProfile(c, way);
  else askBorn(c, { ...way, why: "You don't have a profile yet. First, one question." });
}

function makeProfile(c, way) {
  const form = profileForm(c, {
    born: way.born,
    onDone: (open) => {
      c.load({ quiet: true });
      if (!open) return; // the sheet was closed while the photos were on their way, so nothing is joined or planned
      c.stack = [];
      way.then();
    },
    onYoung: async () => {
      c.host.storage.set(YOUNG, Date.now());
      c.unsaved = null;
      await c.cloud.signOut({ gone: true }); // the backend deleted the account already
      tooYoung(c);
    },
  });
  c.sheet(h("div", { class: "panel join" }, title("Your profile"), text("Anybody can see your first name and drawn face next to a review. People with a profile can open the rest from your reviews and meetups. Nobody can browse profiles."), form), { key: "profile-new", again: () => makeProfile(c, way) });
}

export { icon };
