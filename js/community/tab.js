// The Meetups tab: what is coming up near here, and a button to plan something.
import { h, icon } from "../ui.js";
import { formatMiles, haversineMi } from "../geo.js";
import { avatar, button, dayTile, drawList, linkButton, loading, pageLink, seatRow } from "./parts.js";
import { ago, timeOf, whenLine } from "./when.js";
import { kindOf, newsLine, sayError, seatsLine } from "./words.js";
import { openMeetup, whoCame } from "./one.js";
import { openPlan } from "./plan.js";
import { needPerson } from "./join.js";
import { openMe } from "./me.js";
import { openDesk } from "./desk.js";
import { openReview } from "./review.js";

const WEEK_MS = 7 * 86400000;
const HOUR_MS = 3600000;

const FILTERS = [
  ["all", "Coming up", () => true],
  ["week", "This week", (m) => new Date(m.at).getTime() < Date.now() + WEEK_MS],
  ["one", "1 on 1", (m) => m.size === 2],
  ["group", "Groups", (m) => m.size > 2],
  ["mine", "Mine", null],
];

const over = (m) => new Date(m.at).getTime() < Date.now();

export function drawTab(c) {
  drawList(c.root, "", [
    ["head", tabHead(c, "Meetups", "meetups-title")],
    ["filters", filters(c)],
    ["practice", c.cloud.practice || c.early ? h("p", { class: "meet-practice", text: c.early ? "Early look. Others don't see this tab yet." : "Practice run. These people and plans are made up." }) : null],
    ...body(c),
    ["safety", safety()],
  ], c.open ? button("Plan a meetup", () => openPlan(c, {}), { big: true, pic: "calendar", keep: "plan" }) : null);
}

// The title of a tab, and who is signed in.
export function tabHead(c, title, id) {
  const me = c.person;
  let who;
  if (me) {
    who = h("button", { class: "meet-me", type: "button", "data-keep": "me", "aria-label": "Your profile", onclick: () => openMe(c) }, avatar(c, { ...me, photo: firstOk(me) }));
  } else if (c.cloud.session && c.me) {
    who = h("button", { class: "meet-in", type: "button", "data-keep": "me", onclick: () => needPerson(c, () => c.close()), text: "Finish your profile" });
  } else {
    who = c.cloud.session ? null : h("button", { class: "meet-in", type: "button", "data-keep": "me", onclick: () => needPerson(c, () => c.close(), { known: true }), text: "Sign in" });
  }
  const desk = c.me && c.me.desk;
  return h(
    "div",
    { class: "saved-head meet-head" },
    h("h1", { id, tabindex: "-1", text: title }),
    h(
      "div",
      { class: "meet-head__right" },
      desk ? h("button", { class: "meet-in meet-in--desk", type: "button", "data-keep": "desk", onclick: () => openDesk(c) }, icon("shield"), h("span", { text: `Desk${desk.photos + desk.reports ? ` ${desk.photos + desk.reports}` : ""}` })) : null,
      who,
    ),
  );
}

const firstOk = (me) => (me.photos.find((p) => p.state === "ok") || {}).path || null;

function filters(c) {
  const mine = c.me ? c.me.mine.length : 0;
  return h(
    "div",
    { class: "meet-filters", role: "group", "aria-label": "Which meetups" },
    FILTERS.map(([id, label]) =>
      h("button", {
        class: "tagbar__btn",
        type: "button",
        "data-tag": "",
        "data-keep": `filter-${id}`,
        "aria-pressed": String(c.filter === id),
        onclick: () => {
          c.filter = id;
          c.draw();
        },
        text: id === "mine" && mine ? `${label} ${mine}` : label,
      }),
    ),
  );
}

// Everything between the filters and the foot: [[name, element], …].
function body(c) {
  if (c.trouble && !c.plans) {
    return [["say", message("Meetups didn't load", sayError(c.trouble), [button("Try again", () => c.load(), {})])]];
  }
  if (!c.plans) return [["say", loading("Looking for meetups")]];
  if (!c.open) return [["say", message("Meetups are taking a break", "They'll be back. Swiping, saving and your town work as always.")]];
  const out = [];
  if (c.person && c.person.paused) {
    out.push([
      "paused",
      h("div", { class: "sticker sticker--warn" }, icon("shield"), h("p", {}, h("b", { text: "Your profile is paused " }), "while somebody looks at a report. Think that's a mistake? ", pageLink("Write to us", "write.html?kind=appeal"), ".")),
    ]);
  }
  out.push(["news", newsBox(c, "meetups")], ...asks(c));
  const [, , fits] = FILTERS.find(([id]) => id === c.filter);
  const list = c.filter === "mine" ? (c.me ? c.me.mine : []) : c.plans.filter(fits);
  if (list.length) out.push(...list.map((m) => [m.id, meetupCard(c, m)]));
  else out.push(["say", nothing(c)]);
  return out;
}

function message(title, text, more = []) {
  return h("div", { class: "sticker meet-msg" }, h("h2", { class: "meet-msg__title", text: title }), h("p", { text }), ...more);
}

function nothing(c) {
  if (c.filter === "mine") {
    return c.person
      ? message("Nothing planned yet", "Join a meetup, or pick a spot you like and plan one.")
      : message("Your meetups go here", "Join one, or plan your own. You need a profile first, and it takes a minute.");
  }
  if (c.filter !== "all" && c.plans.length) return message("None of those right now", "Look at everything that's coming up, or plan one yourself.", [button("Show all", () => { c.filter = "all"; c.draw(); }, { style: "ghost" })]);
  return message("Be the first one here", "Nobody has planned a meetup yet. Pick a spot you like, a day and a time. Somebody who likes it too can join.");
}

/* ---- news and what needs an answer ---- */

export function newsBox(c, tab) {
  const fresh = c.me ? c.me.news.filter((n) => !n.read).map((n) => ({ ...n, line: newsLine(n) })).filter((n) => n.line && n.line.tab === tab) : [];
  if (!fresh.length) return null;
  const read = async () => {
    for (const n of fresh) c.me.news.find((x) => x.id === n.id).read = true;
    c.count();
    c.draw();
    try {
      await c.rpc("news_read", { ids: fresh.map((n) => n.id) });
    } catch {
      /* they show up again next time */
    }
  };
  return h(
    "section",
    { class: "sticker news", "aria-label": "New for you" },
    h("ul", { class: "news__list" }, fresh.slice(0, 5).map((n) => {
      const text = [n.who ? avatar(c, n.who, "s") : h("span", { class: "news__icon" }, icon(n.line.icon)), h("span", { class: "news__text" }, n.line.text, h("small", {}, h("time", { datetime: n.at, text: ago(n.at) })))];
      const go = n.review ? () => openReview(c, n.review) : n.meetup && !["off", "removed"].includes(n.kind) ? () => openMeetup(c, n.meetup) : null;
      return h("li", {}, go ? h("button", { class: "news__row", type: "button", onclick: go }, text, icon("right")) : h("div", { class: "news__row" }, text));
    })),
    h("button", { class: "linkish", type: "button", "data-keep": "news", onclick: read, text: fresh.length > 5 ? `Got it, clear all ${fresh.length}` : "Got it" }),
  );
}

// A meetup of the last week that somebody still has to say something about: who was there?
function asks(c) {
  if (!c.me) return [];
  return c.me.mine
    .filter((m) => m.state === "on" && !m.told && (m.me === "in" || m.me === "planner") && m.in > 1 && new Date(m.at).getTime() + HOUR_MS < Date.now())
    .map((m) => [`came ${m.id}`, whoCame(c, m)]);
}

/* ---- one meetup in the list ---- */

// The yellow or green word on a card: what this meetup is to the person looking.
export function standing(m) {
  if (m.state === "off") return ["Called off", "red"];
  if (m.me === "planner") return [m.asks ? `${m.asks} ${m.asks === 1 ? "asks" : "ask"} to join` : "Your plan", m.asks ? "red" : "navy"];
  if (m.me === "in") return [m.unread ? `${m.unread} new` : "You're in", "green"];
  if (m.me === "asked") return ["You asked", "quiet"];
  if (m.me === "no" || m.me === "removed") return ["Not this one", "quiet"];
  if (over(m)) return ["Started", "quiet"];
  if (m.in >= m.size) return ["Full", "quiet"];
  return [m.ask ? "Ask to join" : "Join", "yellow"];
}

export function meetupCard(c, m) {
  const [word, tone] = standing(m);
  // Worked out here: the backend only hears about where this phone is.
  const area = c.host.area();
  const far = area ? ` · ${formatMiles(haversineMi(area.lat, area.lon, m.place.lat, m.place.lon))}` : "";
  return h(
    "button",
    {
      class: `sticker meetup${m.state === "off" ? " meetup--off" : ""}`,
      type: "button",
      "data-meetup": m.id,
      "data-keep": m.id,
      "aria-label": `${m.title}. ${whenLine(m.at)}, ${m.place.name}. ${kindOf(m)}, ${seatsLine(m)}. ${word}`,
      onclick: () => openMeetup(c, m.id, { first: m }),
    },
    h("span", { class: "meetup__top" }, dayTile(m.at), h("span", { class: "meetup__what" }, h("span", { class: "meetup__title", text: m.title }), h("span", { class: "meetup__sub", text: `${timeOf(m.at)} · ${m.place.name}` }), h("span", { class: "meetup__sub", text: `${kindOf(m)} · ${m.place.label}${far}` }))),
    h("span", { class: "meetup__foot" }, seatRow(c, m), h("span", { class: "meetup__seats", text: seatsLine(m) }), h("span", { class: `pill pill--${tone}`, text: word })),
  );
}

// The plans at a spot, in its details.
export function spotPlans(c, plans) {
  return h(
    "div",
    { class: "spot-plans" },
    h("h3", { class: "panel__sub", text: plans.length === 1 ? "A meetup is planned here" : "Meetups planned here" }),
    plans.slice(0, 3).map((m) => h("button", { class: "one__spot", type: "button", onclick: () => openMeetup(c, m.id, { first: m }) }, dayTile(m.at), h("span", {}, h("b", { text: m.title }), h("small", { text: `${timeOf(m.at)} · ${seatsLine(m)}` })), icon("right"))),
  );
}

/* ---- the foot of the list ---- */

export function safety() {
  return h(
    "div",
    { class: "sticker sticker--note" },
    icon("shield"),
    h(
      "div",
      {},
      h("p", {}, h("b", { text: "Always at a spot in the app, never at a home. " }), "Adults only, and it isn't a dating app. HowLocal doesn't check who people are, so meet in public and tell a friend where you'll be."),
      h("p", { class: "meet-links" }, pageLink("House rules", "rules.html"), pageLink("Meet safely", "rules.html#safely"), pageLink("Privacy", "privacy.html"), pageLink("Terms", "terms.html"), pageLink("Write to us", "write.html")),
    ),
  );
}

export { linkButton };
