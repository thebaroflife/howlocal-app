// The Feed: what people say about the spots they went to, the newest first, and the talk below each review.
import { h, icon, toast } from "../ui.js";
import { formatMiles, haversineMi } from "../geo.js";
import { avatar, button, drawList, fill, linkButton, loading, pageLink, whole } from "./parts.js";
import { ago } from "./when.js";
import { sayError, wentLine } from "./words.js";
import { needPerson } from "./join.js";
import { openPerson, openReport } from "./person.js";
import { newsBox, tabHead } from "./tab.js";
import { openReview, openReviews, openWrite, dropReview, startWrite } from "./review.js";

const NEAR_MILES = 25;
const FOOD = ["eat", "coffee", "sweets", "bakery", "drinks", "market"];
const SHOPS = ["style", "books", "art", "music", "play", "active", "plant", "home", "pet", "finds"];

const FILTERS = [
  ["near", "Near me"],
  ["all", "Everywhere"],
  ["town", "My town"],
  ["food", "Food"],
  ["shops", "Shops"],
];

/* ---- what is known ---- */

// `far`: nothing near here fits, so ask all of California.
function want(c, filter, far = false) {
  const area = c.host.area();
  const near = area ? { lat: Math.round(area.lat * 50) / 50, lon: Math.round(area.lon * 50) / 50, miles: NEAR_MILES } : null;
  const about = { food: { groups: FOOD }, shops: { groups: SHOPS } }[filter] || {};
  if (["near", "food", "shops"].includes(filter)) return { ...(near && !far ? { near } : {}), ...about };
  if (filter === "town") return { places: c.host.town().map((p) => p.id).slice(0, 500) };
  return {};
}

// A quiet look brings the newest page up to date. What somebody scrolled to below it stays where it is, unless so much
// is new that something would be missing in between.
export function joined(now, had, more) {
  const when = (r) => Date.parse(r.at);
  const oldest = now.length ? when(now[now.length - 1]) : 0;
  if (!more || !had.length || oldest > when(had[0])) return now;
  return [...now, ...had.filter((r) => when(r) < oldest && !now.some((x) => x.id === r.id))];
}

export async function loadFeed(c, { more = false, quiet = false } = {}) {
  const f = c.feed;
  const filter = f.filter;
  if (f.busy && (more || quiet)) return;
  const turn = (f.turn = (f.turn || 0) + 1); // only the newest question's answer is used
  f.busy = true;
  f.stuck = false;
  if (!quiet && !more) {
    f.list = null;
    drawFeed(c);
  }
  try {
    const last = more && f.list.length ? f.list[f.list.length - 1].at : null;
    const asked = want(c, filter, more && f.far);
    // An empty town has no reviews: nothing to ask for.
    const none = filter === "town" && !c.host.town().length;
    let got = none ? { open: c.open, feed: [], more: false } : await c.rpc("feed", { want: asked, ...(last ? { before: last } : {}) });
    // Nothing near here yet: what people say in the rest of California is better than an empty page.
    let far = more && f.far;
    if (!more && asked.near && got.open && !got.feed.length) {
      got = await c.rpc("feed", { want: want(c, filter, true) });
      far = got.feed.length > 0;
    }
    if (turn !== f.turn) return;
    if (more) {
      f.list = [...f.list, ...got.feed.filter((r) => !f.list.some((x) => x.id === r.id))];
      f.more = got.more;
    } else {
      const list = f.list && f.far === far ? joined(got.feed, f.list, got.more) : got.feed;
      f.more = list.length > got.feed.length ? f.more : got.more;
      f.list = list;
    }
    f.far = far;
    f.trouble = null;
    c.open = got.open;
  } catch (err) {
    if (turn !== f.turn) return;
    if (!f.list) f.trouble = err;
    else if (more) f.stuck = true; // a button instead of trying again and again by itself
    if (!err || !err.code) console.error(err);
  }
  f.busy = false;
  drawFeed(c);
}

/* ---- the tab ---- */

export function drawFeed(c) {
  const { root } = c.feed;
  if (root.hidden) return;
  const list = drawList(root, "feed", [
    ["head", tabHead(c, "Feed", "feed-title")],
    ["chips", chips(c)],
    ["practice", c.cloud.practice || c.early ? h("p", { class: "meet-practice", text: c.early ? "Early look. Others don't see this tab yet." : "Practice run. People and reviews are made up." }) : null],
    ...body(c),
  ], c.open ? button("Write a review", () => startWrite(c), { big: true, pic: "camera", keep: "write" }) : null);
  watchEnd(c, list);
}

function chips(c) {
  const f = c.feed;
  return h(
    "div",
    { class: "meet-filters", role: "group", "aria-label": "Which reviews" },
    FILTERS.map(([id, label]) =>
      h("button", {
        class: "tagbar__btn",
        type: "button",
        "data-tag": "",
        "data-keep": `feed-${id}`,
        "aria-pressed": String(f.filter === id),
        onclick: () => {
          if (f.filter === id) return;
          f.filter = id;
          f.busy = false;
          loadFeed(c);
        },
        text: label,
      }),
    ),
  );
}

const card = (title, text, more = []) => h("div", { class: "sticker meet-msg" }, h("h2", { class: "meet-msg__title", text: title }), h("p", { text }), ...more);

// Everything below the filters: [[name, element], …].
function body(c) {
  const f = c.feed;
  if (f.trouble && !f.list) return [["say", card("The Feed didn't load", sayError(f.trouble), [button("Try again", () => loadFeed(c), {})])]];
  if (!f.list) return [["say", loading("Getting the reviews")]];
  if (!c.open) return [["say", card("The Feed is taking a break", "It'll be back. Swiping, saving and your town work as always.")]];
  const out = [["news", newsBox(c, "feed")]];
  if (f.far) out.push(["far", h("p", { class: "meet-practice", text: `Nothing near ${c.host.city() || "here"} yet. This is from the rest of California.` })]);
  if (!f.list.length) out.push(["say", nothing(c)]);
  out.push(...f.list.map((r) => [r.id, postCard(c, r)]));
  if (!f.more) out.push(["links", reviewLinks()]);
  if (f.more) out.push(["more", f.stuck ? card("The rest didn't load", "Check your connection and try again.", [button("Try again", () => loadFeed(c, { more: true }), { style: "ghost", keep: "rest" })]) : h("div", { class: "feed__more" }, loading("Getting more"))]);
  return out;
}

// The pages behind the reviews: what is allowed, what is kept, and who to write to.
export const reviewLinks = () => h("p", { class: "meet-links meet-links--reviews" }, pageLink("House rules", "rules.html#reviews"), pageLink("Privacy", "privacy.html"), pageLink("Terms", "terms.html"), pageLink("Is it your shop?", "write.html?kind=shop"), pageLink("Write to us", "write.html"));

function nothing(c) {
  if (c.feed.filter === "town") {
    return c.host.town().length
      ? card("Nobody wrote about your spots yet", "Been to one of them? You could be the first.")
      : card("Your town is empty", "Save a few spots, and reviews of them show up here.", [button("Start swiping", () => c.host.start(), { style: "ghost" })]);
  }
  return card("It's quiet here", "Went somewhere good? Tell people what it was like, with a photo or a short video.");
}

// The next page loads by itself when somebody gets near the end.
function watchEnd(c, list) {
  const f = c.feed;
  if (f.eye) f.eye.disconnect();
  const end = list.querySelector(".feed__more");
  if (!end) return;
  f.eye = new IntersectionObserver((seen) => {
    if (!seen.some((s) => s.isIntersecting)) return;
    f.eye.disconnect();
    loadFeed(c, { more: true });
  }, { root: list, rootMargin: "600px" });
  f.eye.observe(end);
}

/* ---- one review, the way it looks everywhere ---- */

/** `spot`: say which spot it is about. `full`: all of it, with nothing cut. */
export function postCard(c, r, { spot = true, full = false } = {}) {
  const who = r.who || {};
  const open = who.id ? () => openPerson(c, who.id) : null;
  const read = () => openReview(c, r.id, { first: r });
  const title = spot
    ? h("p", { class: "post__title" }, h("b", { text: r.me ? "You" : who.name }), " went to ", h("button", { class: "post__spot", type: "button", "data-keep": `spot-${r.id}`, onclick: () => openReviews(c, r.place), text: r.place.name }))
    : h("p", { class: "post__title" }, h("b", { text: r.me ? "You" : who.name }));
  const area = c.host.area(); // worked out on the phone: the backend only knows it to about a mile
  const facts = spot
    ? [r.place.label, area ? formatMiles(haversineMi(area.lat, area.lon, r.place.lat, r.place.lon)) : "", r.went ? wentLine(r.went) : ""]
    : [who.step >= 0 ? c.host.level(who.step) : "", r.went ? wentLine(r.went) : ""];
  const el = h(
    "article",
    { class: "sticker post", "data-review": r.id, "aria-label": `${r.me ? "Your review" : `${who.name}'s review`} of ${r.place.name}` },
    h(
      "div",
      { class: "post__top" },
      h(open ? "button" : "span", { class: "post__who", ...(open ? { type: "button", "data-keep": `who-${r.id}`, onclick: open, "aria-label": `${who.name}'s profile` } : { "aria-hidden": "true" }) }, avatar(c, who, "m")),
      h("div", { class: "post__what" }, title, h("p", { class: "post__facts" }, facts.filter(Boolean).map((fact) => `${fact} · `).join(""), h("time", { datetime: r.at, text: ago(r.at) }))),
      more(c, r),
    ),
    standing(r),
    mediaRow(c, r, { whole: full }),
    words(r, full, read),
    h(
      "div",
      { class: "post__foot" },
      h("span", { class: `again again--${r.again ? "yes" : "no"}` }, icon(r.again ? "flag" : "close"), h("span", { text: r.again ? "Would go back" : "Wouldn't go back" })),
      heartButton(c, r),
      h("button", { class: "post__act", type: "button", "data-keep": `talk-${r.id}`, "aria-label": `${r.answers} ${r.answers === 1 ? "answer" : "answers"}`, onclick: read }, icon("talk"), h("span", { text: String(r.answers || "") })),
      spot ? saveButton(c, r.place) : null,
    ),
    !full && r.last && r.last.length ? h("button", { class: "post__last", type: "button", "data-keep": `last-${r.id}`, onclick: read, "aria-label": "Read the answers" }, r.last.map((a) => h("span", { class: "post__said" }, avatar(c, a.who, "s"), h("span", {}, h("b", { text: a.me ? "You" : a.who.name }), " ", a.words)))) : null,
  );
  return el;
}

// What only its writer sees: that nobody else can see it right now, and why.
function standing(r) {
  if (!r.me || !r.gone) return null;
  return h("p", { class: "sticker sticker--warn post__note" }, icon("shield"), r.down
    ? h("span", {}, "Only you can see this. It was taken down. ", pageLink("Ask for another look", "write.html?kind=appeal"), ".")
    : h("span", { text: "Only you can see this. Somebody reported it, and we're looking at it." }));
}

function words(r, full, read) {
  if (!r.words) return null;
  const p = h("p", { class: `post__words${full ? "" : " post__words--short"}`, text: r.words });
  if (full) return p;
  const box = h("div", {}, p, linkButton("Read all of it", read));
  if (globalThis.ResizeObserver) new ResizeObserver(() => whole(box)).observe(p);
  return box;
}

function heartButton(c, r) {
  const btn = h("button", { class: "post__act post__act--heart", type: "button", "data-keep": `heart-${r.id}` });
  let busy = false;
  const show = () => {
    btn.setAttribute("aria-pressed", String(!!r.hearted));
    btn.setAttribute("aria-label", `Like, ${r.hearts} so far`);
    fill(btn, icon("heart"), h("span", { text: String(r.hearts || "") }));
  };
  show();
  btn.addEventListener("click", async () => {
    if (busy) return;
    if (!c.person) {
      // Their heart is given as soon as there is a profile.
      needPerson(c, async () => {
        c.close();
        try {
          const now = await c.rpc("heart", { review: r.id, yes: true });
          c.changed({ ...r, ...now });
        } catch (err) {
          toast(sayError(err));
        }
      }, { why: "To like a review, you need a profile. It takes a minute." });
      return;
    }
    busy = true;
    const was = [r.hearted, r.hearts];
    r.hearted = !r.hearted; // right away, and back again if it didn't work
    r.hearts += r.hearted ? 1 : -1;
    show();
    try {
      Object.assign(r, await c.rpc("heart", { review: r.id, yes: r.hearted }));
      c.hearted(r);
    } catch (err) {
      [r.hearted, r.hearts] = was;
      toast(sayError(err));
    }
    busy = false;
    show();
  });
  return btn;
}

export function saveButton(c, place) {
  const btn = h("button", { class: "post__save", type: "button", "data-keep": `save-${place.id}` });
  const show = () => {
    const has = c.host.has(place.id);
    btn.disabled = !!has;
    fill(btn, icon(has === "been" ? "flag" : "pin"), h("span", { text: has === "been" ? "Been here" : has ? "Saved" : "Save" }));
    btn.setAttribute("aria-label", has === "been" ? `You've been to ${place.name}` : has ? `${place.name} is in your town` : `Save ${place.name}`);
  };
  show();
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    if (await c.host.save(place)) toast(`${place.name} is in your town`);
    show();
  });
  return btn;
}

// The three dots: report and block for somebody else's, change and delete for my own.
function more(c, r) {
  const btn = h("button", { class: "post__more", type: "button", "data-keep": `more-${r.id}`, "aria-label": "More", "aria-expanded": "false" }, icon("dots"));
  const menu = h("div", { class: "post__menu", hidden: true });
  const close = () => {
    menu.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", away, true);
  };
  const away = (e) => {
    if (!box.contains(e.target)) close();
  };
  const item = (label, act) => h("button", { type: "button", onclick: () => { close(); act(); }, text: label });
  fill(menu, ...(r.me
    ? [item("Change it", () => openWrite(c, { place: r.place, review: r })), item("Delete it", () => dropReview(c, r))]
    : [item("Report", () => (c.person ? openReport(c, { kind: "review", id: r.id, who: r.who.id ? r.who : null, media: r.media }) : needPerson(c, () => openReport(c, { kind: "review", id: r.id, who: null, media: r.media }), { why: "To report a review, you need a profile.", instead: ["Write to us", "write.html"] }))), r.who.id ? item(`Block ${r.who.name}`, () => c.block(r.who)) : null]));
  btn.addEventListener("click", () => {
    if (!menu.hidden) return close();
    menu.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", away, true);
    menu.querySelector("button").focus({ preventScroll: true });
  });
  const box = h("div", { class: "post__menubox" }, btn, menu);
  // Safari takes the focus away from a button that is tapped and gives it to nothing: that is not a reason to close.
  box.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !box.contains(e.relatedTarget)) close();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) {
      e.stopPropagation();
      close();
      btn.focus();
    }
  });
  return box;
}

/* ---- photos and videos ---- */

const STATE = { waiting: "Being checked", no: "Not shown" };

export function mediaRow(c, r, { small = false, whole = false } = {}) {
  if (!r.media.length) return null;
  const one = r.media.length === 1;
  return h("div", { class: `reel${one ? " reel--one" : ""}${small ? " reel--small" : ""}${whole ? " reel--whole" : ""}`, role: "group", "aria-label": `${r.media.length} ${one ? "picture" : "pictures"}`, ...(one ? {} : { tabindex: "0" }) }, r.media.map((m, i) => tile(c, r, m, i, whole)));
}

function tile(c, r, m, i, whole) {
  const box = h("div", { class: "reel__one" });
  if (m.w && m.h) box.style.setProperty("--shape", String(whole ? Math.min(2.2, Math.max(0.45, m.w / m.h)) : Math.min(1.5, Math.max(0.8, m.w / m.h))));
  const alt = `${m.kind === "video" ? "Video" : "Photo"} ${i + 1} from ${r.me ? "you" : r.who.name}, at ${r.place.name}`;
  if (m.state !== "no") c.pictures.show(box, m.kind === "video" ? m.poster : m.path, alt, "reviews");
  if (m.kind === "video") box.append(player(c, m, alt));
  if (STATE[m.state]) box.append(h("span", { class: `photo__state photo__state--${m.state}`, text: STATE[m.state] }));
  return box;
}

// A video starts when somebody taps it, with its sound, and stops when it leaves the screen.
function player(c, m, alt) {
  const says = h("span", { text: `0:${String(m.secs).padStart(2, "0")}` });
  const play = h("button", { class: "reel__play", type: "button", "aria-label": `Play the video, ${m.secs} seconds` }, icon("play"), says);
  play.addEventListener("click", async () => {
    if (play.getAttribute("aria-busy")) return;
    const was = says.textContent;
    play.setAttribute("aria-busy", "true");
    says.textContent = "Loading";
    // Made during the tap: an iPhone lets a video start with its sound only when it was touched first.
    const video = h("video", { controls: true, playsinline: true, preload: "auto", "aria-label": alt });
    video.load();
    const url = await c.pictures.link(m.path, "reviews");
    play.removeAttribute("aria-busy");
    says.textContent = was;
    if (!play.isConnected || !play.getClientRects().length) return; // they went on to something else meanwhile
    if (!url) {
      toast("The video didn't load. Try again.");
      return;
    }
    quiet(); // one at a time
    video.src = url;
    play.replaceWith(video);
    if (globalThis.IntersectionObserver) new IntersectionObserver((seen) => seen.at(-1).isIntersecting || video.pause()).observe(video);
    video.play().catch(() => {});
  });
  return play;
}

/** Stops every video: another one starts, or another tab opens. */
export function quiet() {
  for (const v of document.querySelectorAll(".reel video")) v.pause();
}
