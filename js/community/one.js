// One meetup: where and when, who is in, the talk, and everything somebody can do about it.
import { h, icon, toast, copyText, confirmSheet, directionLinks } from "../ui.js";
import { momentOf } from "../moments.js";
import { photosOf } from "../pictures.js";
import { photoCredit, profileFor } from "../profiles.js";
import { avatar, button, dayTile, fill, linkButton, loading, notice, onPress, pageLink } from "./parts.js";
import { ago, calendarFile, friendText, inviteText, whenLine } from "./when.js";
import { cameLine, kindOf, sayError } from "./words.js";
import { needPerson } from "./join.js";
import { openPerson, openReport } from "./person.js";

const FRESH_MS = 20000; // how often an open meetup looks whether somebody joined or asked
const TALK_MS = 5000; // how often an open talk looks for new messages
const SLOW_MS = 15000; // and when nothing was said for a while

const started = (m) => new Date(m.at).getTime() < Date.now();
const over = (m) => new Date(m.at).getTime() + 3 * 3600000 < Date.now();
const isIn = (m) => m.me === "in" || m.me === "planner";

export async function openMeetup(c, id, { first = null } = {}) {
  const top = h("div", { class: "one__top" });
  const talkSpot = h("div", { class: "one__talk" });
  const foot = h("div", { class: "one__foot" });
  const root = h("div", { class: "one" }, top, talkSpot, foot);
  let m = first;
  let stopTalk = () => {};
  let tellTalk = () => {};
  let gone = false;
  let fresh = 0;
  // What is on the screen: nothing is drawn again under somebody's finger when nothing changed. The day is part of
  // it, because "Tomorrow" becomes "Today" while the sheet is open.
  const face = (x) => JSON.stringify({ ...x, unread: 0, words: [whenLine(x.at), started(x), over(x)] });
  let drawn = "";

  const redraw = (next) => {
    if (gone) return;
    if (next && next.id === id) m = next;
    fill(top, ...topPart(c, m, act));
    fill(foot, ...footPart(c, m));
    const wants = m.talk ? "talk" : "";
    if (talkSpot.dataset.is !== wants) {
      stopTalk();
      stopTalk = tellTalk = () => {};
      talkSpot.dataset.is = wants;
      if (m.talk) [stopTalk, tellTalk] = talkPart(c, m, talkSpot);
      else fill(talkSpot);
    } else tellTalk(m);
    drawn = face(m);
  };
  // Something changed: this sheet, the tab behind it and the number on the tab.
  const act = {
    async done(answer, said = "") {
      if (said) toast(said);
      c.take(answer);
      redraw(answer && "place" in answer ? answer : null);
      const now = document.activeElement;
      if (!gone && (!now || now === document.body || !now.isConnected)) (top.querySelector(".one__state") || document.getElementById("sheet")).focus({ preventScroll: true });
      c.load({ quiet: true });
    },
    redraw,
  };

  c.sheet(root, {
    key: `meetup ${id}`,
    label: "Meetup",
    tone: "paper",
    again: () => openMeetup(c, id, { first: m }),
    onClose: () => {
      gone = true;
      stopTalk();
      clearInterval(fresh);
    },
  });
  if (m) redraw(null);
  else top.append(loading("Opening the meetup"));
  // It is gone, or it never loaded.
  const lost = (err) => {
    const off = err.code === "gone";
    clearInterval(fresh);
    stopTalk();
    talkSpot.dataset.is = "";
    fill(top, h("div", { class: "panel" },
      h("h2", { class: "panel__title", id: "sheet-title", text: off ? "This meetup isn't here any more" : "This meetup didn't load" }),
      h("p", { class: "panel__text", text: off ? "It was called off, or it's over." : sayError(err) }),
      off ? null : button("Try again", () => openMeetup(c, id), {}),
      button("Close", () => c.close(), { style: "ghost" }),
    ));
    fill(talkSpot);
    fill(foot);
  };
  const look = async ({ say = false } = {}) => {
    try {
      const now = await c.rpc("meetup", { id });
      if (face(now) !== drawn) redraw(now);
    } catch (err) {
      if (gone) return;
      if (!m || err.code === "gone") {
        lost(err);
        return;
      }
      // The address and the time stay where they are, and the next look tries again.
      if (say) toast(sayError(err));
      if (face(m) !== drawn) redraw(null);
    }
  };
  fresh = setInterval(() => {
    if (!document.hidden) look();
  }, FRESH_MS);
  await look({ say: true });
}

/* ---- where, when and who ---- */

function topPart(c, m, act) {
  const { place } = m;
  const says = notice();
  return [
    picture(m),
    h(
      "div",
      { class: "one__body" },
      h(
        "div",
        { class: "one__head" },
        dayTile(m.at),
        h("div", { class: "one__what" }, h("h2", { class: "one__title", id: "sheet-title", text: m.title }), h("p", { class: "one__when", text: whenLine(m.at) }), h("p", { class: "one__kind", text: `${kindOf(m)} · ${place.label}` })),
      ),
      h("button", { class: "one__spot", type: "button", onclick: () => c.host.openSpot(place) }, icon("pin"), h("span", {}, h("b", { text: place.name }), place.addr ? h("small", { text: place.addr }) : null), icon("right")),
      m.note ? h("blockquote", { class: "one__note", text: m.note }) : null,
      m.waiting && m.waiting.length ? asking(c, m, act) : null,
      who(c, m),
      choice(c, m, act, says),
      says,
      quick(c, m),
    ),
  ];
}

// A real photo of the spot when the app has one, else a drawn moment of people there.
function picture(m) {
  const { place } = m;
  const [photo] = photosOf(place, profileFor(place));
  const box = h("figure", { class: "one__pic" });
  const draw = () => {
    box.innerHTML = momentOf({ id: place.id, group: place.group, label: place.label, name: place.name }).svg;
  };
  if (!photo) {
    draw();
    return box;
  }
  const img = h("img", { src: photo.url, alt: "", decoding: "async" });
  if (photo.pos) img.style.objectPosition = photo.pos;
  img.addEventListener("error", draw);
  const credit = photoCredit(photo);
  box.append(img);
  if (credit) box.append(h("figcaption", { text: credit }));
  return box;
}

// Everybody who is in, by name, and the seats that are still open.
function who(c, m) {
  const seats = m.people.map((p, i) =>
    h(
      "button",
      { class: "seat", type: "button", onclick: () => openPerson(c, p.id, { meetup: m }) },
      avatar(c, p, "m"),
      h("span", { class: "seat__name", text: c.person && p.id === c.person.id ? "You" : p.name }),
      i === 0 && p.id === m.planner ? h("small", { text: "Planned it" }) : null,
    ),
  );
  const hidden = m.in - m.people.length;
  if (hidden > 0) seats.push(h("span", { class: "seat seat--plain" }, h("span", { class: "av av--m av--count", text: String(hidden) }), h("span", { class: "seat__name", text: c.person ? "Others" : hidden === 1 ? "Person" : "People" })));
  for (let i = m.in; i < m.size; i++) seats.push(h("span", { class: "seat seat--plain", "aria-hidden": "true" }, h("span", { class: "av av--m av--open" }), h("span", { class: "seat__name", text: "Open" })));
  return h("div", { class: "seats", role: "group", "aria-label": `${m.in} of ${m.size} seats taken` }, seats);
}

/* ---- what somebody can do ---- */

const PROMISE = "It's a promise: only tap it if you'll be there. HowLocal doesn't check who people are, so meet in public and trust your gut.";

// Where somebody stands. It takes the focus when the button that was pressed is gone.
const state = (text, tone = "") => h("p", { class: `one__state${tone ? ` one__state--${tone}` : ""}`, tabindex: "-1", text });

// Nothing is sent to anybody's phone, so the app says where to look.
const NEXT_TIME = "the next time they open HowLocal. Nothing is sent to their phone.";
const again = (text = "Look here before you leave. Plans can change, and nothing is sent to your phone.") => h("p", { class: "one__small", text });

function choice(c, m, act, says) {
  const say = (text) => {
    says.textContent = text;
  };
  if (m.state === "off") return state("This meetup was called off.", "red");
  if (m.me === "planner") {
    if (started(m)) return state(over(m) ? "This one is over. Hope it was a good one." : "Your plan. Have a good time.", "green");
    const off = button("Call it off", () => {}, { style: "ghost" });
    onPress(off, async () => {
      const others = m.in > 1 || m.asks;
      if (!(await sure(c, m, "Call this meetup off?", others ? `Everybody who is in or asked to join sees it ${NEXT_TIME} Is it soon? Write it in the talk first, and say why.` : "Nobody has joined yet.", "Call it off"))) return;
      await act.done(await orBack(c, m, c.rpc("call_off", { meetup: m.id })), "Called off");
      c.close();
    }, say);
    return h("div", { class: "one__choice" }, state(m.in > 1 ? "Your plan is on." : "Your plan is up. Now somebody has to find it.", "green"), m.in > 1 || m.asks ? again() : null, off);
  }
  if (m.me === "in") {
    if (started(m)) return state(over(m) ? "This one is over. Hope it was a good one." : "You're in. Have a good time.", "green");
    const out = button("I can't make it", () => {}, { style: "ghost" });
    onPress(out, async () => {
      if (!(await sure(c, m, "Can't make it?", `Your seat opens up for somebody else. The person who planned it sees that ${NEXT_TIME} Is it soon? Write it in the talk first.`, "Give up my seat"))) return;
      const me = await orBack(c, m, c.rpc("leave_meetup", { meetup: m.id }));
      await act.done(me, "Your seat is open again");
      openMeetup(c, m.id);
    }, say);
    return h("div", { class: "one__choice" }, h("p", { class: "one__state one__state--green", tabindex: "-1" }, icon("check"), h("span", { text: "You're in" })), again(), out);
  }
  const planner = m.people[0] ? m.people[0].name : "The person who planned it";
  if (m.me === "asked") {
    if (started(m)) return state("This one has started, and your question wasn't answered in time. There are others.");
    const back = button("Take it back", () => {}, { style: "ghost" });
    onPress(back, async () => {
      await act.done(await c.rpc("leave_meetup", { meetup: m.id }));
      openMeetup(c, m.id);
    }, say);
    const full = m.in >= m.size;
    return h("div", { class: "one__choice" }, state(full ? `${m.size === 2 ? "Both seats are" : "Every seat is"} taken now. If one opens up, ${planner} can still say yes.` : `You asked to join. ${planner} says yes or no.`), again("The answer shows up here. Nothing is sent to your phone, so look again before that day."), back);
  }
  if (m.me === "no" && !started(m)) return state("The seat went another way this time. There are others.");
  if (m.me === "removed" && !started(m)) return state("You're not in this one any more. There are others.");
  if (started(m)) return state("This one has already started.");
  if (m.in >= m.size) return state("Every seat is taken. One opens up when somebody can't make it.");
  const join = button(m.ask ? "Ask to join" : "I'm in", () => {}, { big: true });
  onPress(join, async () => {
    // Somebody without a profile makes one first, and then lands here again with the seat taken.
    if (!c.person) {
      needPerson(c, async () => {
        openMeetup(c, m.id, { first: m });
        try {
          const now = await c.rpc("join_meetup", { meetup: m.id });
          joined(c, now);
          openMeetup(c, m.id, { first: now });
          c.load({ quiet: true });
        } catch (err) {
          toast(sayError(err));
        }
      }, { why: m.ask ? "To ask, you need a profile. It takes a minute." : "To join, you need a profile. It takes a minute." });
      return;
    }
    const now = await c.rpc("join_meetup", { meetup: m.id });
    joined(c, now);
    await act.done(now);
  }, say);
  return h("div", { class: "one__join" }, join, h("p", { class: "one__small", text: m.ask ? `They see your profile and say yes or no. ${PROMISE}` : PROMISE }));
}

function joined(c, m) {
  if (m.me === "in") {
    c.host.cheer();
    toast("You're in");
  } else if (m.me === "asked") toast("You asked to join");
}

// A question before something that can't be taken back. It takes the place of the sheet, so the meetup is
// opened again when the answer is no.
async function sure(c, m, title, body, confirmLabel) {
  const yes = await confirmSheet({ title, body, confirmLabel, cancelLabel: "No, go back" });
  if (!yes) openMeetup(c, m.id, { first: m });
  return yes;
}

// After such a question the sheet is gone. When the backend says no, the meetup comes back as it still is.
async function orBack(c, m, answer) {
  try {
    return await answer;
  } catch (err) {
    openMeetup(c, m.id, { first: m });
    throw err;
  }
}

// People who asked to join: only the one who planned it sees them.
function asking(c, m, act) {
  return h(
    "section",
    { class: "asking", "aria-label": "People who ask to join" },
    h("h3", { class: "asking__title", text: m.waiting.length === 1 ? "Somebody asks to join" : `${m.waiting.length} people ask to join` }),
    m.waiting.map((p) => {
      const says = notice();
      const say = (text) => {
        says.textContent = text;
      };
      const yes = button("Yes", () => {}, {});
      const no = button("Not this time", () => {}, { style: "ghost" });
      onPress(yes, async () => {
        const now = await c.rpc("answer_ask", { meetup: m.id, who: p.id, yes: true });
        c.host.cheer();
        await act.done(now, `${p.name} is in`);
      }, say);
      onPress(no, async () => act.done(await c.rpc("answer_ask", { meetup: m.id, who: p.id, yes: false })), say);
      return h(
        "div",
        { class: "asking__one" },
        h("button", { class: "asking__who", type: "button", onclick: () => openPerson(c, p.id, { meetup: m }) }, avatar(c, p, "m"), h("span", {}, h("b", { text: p.name }), h("small", { text: [p.town, cameLine(p.came)].filter(Boolean).join(" · ") }), p.line ? h("span", { class: "asking__line", text: p.line }) : null), icon("right")),
        h("div", { class: "btn-row" }, no, yes),
        says,
      );
    }),
  );
}

/* ---- things to take along ---- */

function quick(c, m) {
  if (m.state === "off") return null;
  const { place } = m;
  if (!isIn(m)) return null; // the way there and the hours are a tap away, on the spot itself
  const items = [];
  const link = c.host.link({ meetup: m.id });
  if (!c.cloud.practice) {
    const [first] = directionLinks({ ...place, id: place.id });
    items.push(h("a", { class: "quick__btn", href: first.href, target: "_blank", rel: "noopener noreferrer" }, icon("route"), h("span", { text: "Go there" })));
  }
  if (!started(m)) {
    items.push(h("button", { class: "quick__btn", type: "button", onclick: () => pass(friendText(m), "Copied. Send it to somebody you trust.") }, icon("shield"), h("span", { text: "Tell a friend" })));
    items.push(h("button", { class: "quick__btn", type: "button", onclick: () => saveDate(m, link) }, icon("calendar"), h("span", { text: "Calendar" })));
  }
  if (!started(m) && m.in < m.size) {
    items.push(h("button", { class: "quick__btn", type: "button", onclick: () => pass(inviteText(m, link), "Invite copied") }, icon("share"), h("span", { text: "Invite" })));
  }
  return items.length ? h("div", { class: "quick" }, items) : null;
}

// Hands a text to another app, or copies it when the phone has no share menu here.
async function pass(text, said) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  toast((await copyText(text)) ? said : "Your phone didn't let us copy it");
}

function saveDate(m, link) {
  const url = URL.createObjectURL(new Blob([calendarFile(m, { link })], { type: "text/calendar;charset=utf-8" }));
  const a = h("a", { href: url, download: "howlocal-meetup.ics" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/* ---- the talk ---- */

// Fills `box` with the talk and keeps it fresh. Answers with two functions: one that stops it, and one that tells
// it the meetup changed.
function talkPart(c, m, box) {
  const log = h("ol", { class: "talk", role: "log", "aria-label": "Messages" });
  const empty = h("p", { class: "talk__empty" });
  const greet = (now) => {
    empty.textContent = now.in > 1 ? "Say hi, and how they'll know you when they get there." : "Nobody else is in yet. The talk starts when somebody joins.";
  };
  greet(m);
  const says = notice();
  const input = h("textarea", { class: "text-input talk__input", rows: "1", maxlength: "500", placeholder: "Write a message", "aria-label": "Your message", enterkeyhint: "send" });
  const send = h("button", { class: "talk__send", type: "button", "aria-label": "Send" }, icon("send"));
  fill(box, h("h3", { class: "talk__title", text: "The talk" }), empty, log, h("div", { class: "talk__write" }, input, send), says, h("p", { class: "one__small", text: "Only the people who are in can read this, and we can when somebody reports a message. It closes a day after the meetup and is deleted a month later." }));
  let last = 0;
  let timer = 0;
  let stopped = false;
  let quietSince = Date.now();

  const add = (list, { mine = false, unread = false } = {}) => {
    const fresh = list.filter((t) => t.id > last);
    if (!fresh.length) return;
    const sheet = document.getElementById("sheet");
    const near = sheet.scrollHeight - sheet.scrollTop - sheet.clientHeight < 260;
    const start = !last;
    last = fresh[fresh.length - 1].id;
    quietSince = Date.now();
    empty.hidden = true;
    for (const t of fresh) log.append(bubble(c, m, t));
    // My own words, a message nobody has seen yet, or a new one while the end is on the screen.
    if (mine || unread || (!start && near)) box.scrollIntoView({ block: "end", behavior: start ? "auto" : "smooth" });
  };
  const look = async ({ mine = false } = {}) => {
    clearTimeout(timer);
    if (stopped) return;
    if (!document.hidden) {
      try {
        const got = await c.rpc("talk", { meetup: m.id, after: last });
        if (stopped) return;
        const kept = c.me && c.me.mine.find((x) => x.id === m.id);
        add(got.talk, { mine, unread: !!(kept && kept.unread) });
        if (kept && kept.unread) {
          kept.unread = 0;
          c.count();
        }
        if (!got.open) {
          input.disabled = send.disabled = true;
          input.placeholder = "The talk is closed";
          return;
        }
      } catch (err) {
        if (err.code === "not_in" || err.code === "sign_in") return;
      }
    }
    timer = setTimeout(look, Date.now() - quietSince > 120000 ? SLOW_MS : TALK_MS);
  };
  const grow = () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(140, input.scrollHeight + 5)}px`;
  };
  input.addEventListener("input", grow);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send.click();
    }
  });
  onPress(send, async () => {
    const words = input.value.trim();
    if (!words) return;
    // The box is empty at once, so nobody's next words are lost. They come back when it didn't work.
    input.value = "";
    grow();
    try {
      await c.rpc("say", { meetup: m.id, words });
    } catch (err) {
      input.value = [words, input.value].filter(Boolean).join("\n");
      grow();
      throw err;
    }
    await look({ mine: true }); // everything since the last message on the screen, not only mine
  }, (text) => {
    says.textContent = text;
  });
  look();
  return [() => {
    stopped = true;
    clearTimeout(timer);
  }, greet];
}

function bubble(c, m, t) {
  const mine = c.person && t.who && t.who.id === c.person.id;
  const name = mine ? "You" : t.who ? t.who.name : "Somebody who left";
  return h(
    "li",
    { class: `say${mine ? " say--mine" : ""}` },
    t.who && !mine ? h("button", { class: "say__who", type: "button", "aria-label": `${t.who.name}'s profile`, onclick: () => openPerson(c, t.who.id, { meetup: m }) }, avatar(c, t.who, "s")) : null,
    h(
      "div",
      { class: "say__box" },
      h("small", { class: "say__name" }, h("span", { text: `${name} · ${ago(t.at)}` }), !mine && !t.gone && t.who ? h("button", { class: "linkish say__report", type: "button", "aria-label": `Report this message from ${t.who.name}`, onclick: () => openReport(c, { kind: "talk", id: String(t.id), meetup: m.id, who: t.who }), text: "Report" }) : null),
      h("p", { class: t.gone ? "say__gone" : "", text: t.gone ? "This was taken down." : t.words }),
      t.careful && !t.gone && !mine ? h("small", { class: "say__care", text: "Careful: never send money, and keep the talk here." }) : null,
    ),
  );
}

/* ---- afterwards ---- */

// "Who came?" For the tab, and at the foot of a meetup that has started.
export function whoCame(c, m) {
  const me = c.person;
  const others = m.people.filter((p) => !me || p.id !== me.id);
  if (!others.length) return null;
  // The list behind this is drawn again now and then: what was tapped is kept.
  c.missed ||= new Map();
  if (!c.missed.has(m.id)) c.missed.set(m.id, new Set());
  const missed = c.missed.get(m.id);
  const word = (p) => (missed.has(p.id) ? "Didn't" : "Came");
  const says = notice();
  const done = button("Done", () => {}, {});
  onPress(done, async () => {
    c.take(await c.rpc("who_came", { meetup: m.id, people: others.filter((p) => !missed.has(p.id)).map((p) => p.id) }));
    toast("Thanks. That's how people know who shows up.");
    c.draw();
    return "stay";
  }, (text) => {
    says.textContent = text;
  });
  return h(
    "section",
    { class: "sticker came", "aria-label": `Who came to ${m.title}?` },
    h("h2", { class: "came__title", text: "Who came?" }),
    h("p", { text: `${m.title}, ${m.place.name}. Tap anybody who didn't show up.` }),
    h("div", { class: "seats" }, others.map((p) => {
      const seat = h("button", { class: "seat", type: "button", "data-keep": `came-${m.id}-${p.id}`, "aria-pressed": String(!missed.has(p.id)) }, avatar(c, p, "m"), h("span", { class: "seat__name", text: p.name }), h("small", { text: word(p) }));
      seat.addEventListener("click", () => {
        if (missed.has(p.id)) missed.delete(p.id);
        else missed.add(p.id);
        seat.setAttribute("aria-pressed", String(!missed.has(p.id)));
        seat.lastChild.textContent = word(p);
      });
      return seat;
    })),
    says,
    done,
  );
}

function footPart(c, m) {
  const mine = m.me === "planner";
  return [
    h(
      "p",
      { class: "meet-links" },
      pageLink("Meet safely", "rules.html#safely"),
      c.person && !mine ? linkButton("Report this meetup", () => openReport(c, { kind: "meetup", id: m.id, meetup: m.id, who: m.people[0] && m.people[0].id === m.planner ? m.people[0] : null })) : null,
    ),
  ];
}
