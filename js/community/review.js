// Reviews: the ones of a spot, one with the talk below it, and writing one.
import { h, icon, toast, confirmSheet } from "../ui.js";
import { addressOf, nameOf } from "../profiles.js";
import { avatar, button, field, fill, freshen, linkButton, loading, notice, onPress, textArea, twice } from "./parts.js";
import { addDays, ago, dayParts, laClock } from "./when.js";
import { sayError, starters } from "./words.js";
import { shrink } from "./photos.js";
import { MAX_SECS, shrinkVideo } from "./video.js";
import { needPerson } from "./join.js";
import { openPerson, openReport } from "./person.js";
import { pickSpot, spotButton } from "./plan.js";
import { mediaRow, postCard, reviewLinks, saveButton } from "./feed.js";

const MAX_MEDIA = 4;
const FRESH_MS = 15000;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ---- all the reviews of a spot ---- */

/** `had`: what was on this screen when somebody opened a review from it. */
export async function openReviews(c, place, { had = null } = {}) {
  const list = h("div", { class: "said__list" }, loading("Getting the reviews"));
  const sum = h("div", { class: "said__sum" });
  const strip = h("div");
  const bar = h("div", { class: "said__bar" });
  // From a review to the spot itself: where it is, and into the town with it.
  const spot = h("div", { class: "said__spot" }, h("button", { class: "one__spot", type: "button", onclick: () => c.host.openSpot(place) }, icon("pin"), h("span", {}, h("b", { text: "See this spot" }), h("small", { text: addressOf(place) || place.label })), icon("right")), saveButton(c, place));
  const root = h("div", { class: "said" }, h("div", { class: "panel said__head" }, h("h2", { class: "panel__title", id: "sheet-title", text: nameOf(place) }), sum, spot, strip), list, reviewLinks(), bar);
  let all = had ? had.all : [];
  let last = had ? had.last : null;
  c.sheet(root, { key: `reviews ${place.id}`, again: () => openReviews(c, place, last ? { had: { all, last } } : {}) });
  const draw = (got) => {
    last = got;
    fill(
      sum,
      h("p", { class: "panel__text", text: got.n ? `${count(got.n, "review")} from people who say they went` : "No reviews yet." }),
      got.n ? h("p", { class: `again again--big again--${got.again * 2 >= got.n ? "yes" : "no"}` }, icon("flag"), h("span", { text: `${got.again} of ${got.n} would go back` })) : null,
    );
    const shown = all.filter((r) => !r.gone || r.me);
    const pics = shown.flatMap((r) => r.media.filter((m) => m.state === "ok").map((m) => ({ ...m, r }))).slice(0, 8);
    fill(strip, pics.length > 1 ? h("div", { class: "said__pics" }, pics.map((m) => {
      const btn = h("button", { class: "said__pic", type: "button", "aria-label": `${m.kind === "video" ? "Video" : "Photo"} from ${m.r.who.name}`, onclick: () => openReview(c, m.r.id, { first: m.r }) });
      c.pictures.show(btn, m.kind === "video" ? m.poster : m.path, "", "reviews");
      if (m.kind === "video") btn.append(icon("play"));
      return btn;
    })) : null);
    fill(
      list,
      shown.length ? shown.map((r) => postCard(c, r, { spot: false })) : h("div", { class: "sticker meet-msg" }, h("p", { text: got.open === false ? "Reviews are taking a break right now." : "Been here? Say what it was like. You'd be the first." })),
      got.more ? button("Older ones", async (e) => {
        e.currentTarget.disabled = true;
        await load(all[all.length - 1].at);
      }, { style: "ghost" }) : null,
    );
    const mine = all.find((r) => r.me);
    fill(bar, got.open === false ? null : button(mine ? "Change my review" : "Write a review", () => openWrite(c, { place, review: mine || null }), { big: true, pic: "camera" }));
  };
  const load = async (before = null) => {
    try {
      const got = await c.rpc("reviews", { place: place.id, ...(before ? { before } : {}) });
      // The older ones somebody had opened stay below the newest.
      const older = before ? all : [];
      const rest = !before && last && got.more ? all.filter((r) => !r.me && r.at < got.reviews.at(-1).at) : [];
      all = [...older, ...got.reviews, ...rest];
      draw(rest.length ? { ...got, more: last.more } : got);
    } catch (err) {
      if (all.length) {
        toast(sayError(err));
        draw(last); // "Older ones" can be pressed again
      } else fill(list, h("div", { class: "sticker meet-msg" }, h("p", { text: sayError(err) }), button("Try again", () => load(), {})));
    }
  };
  if (last) draw(last);
  await load();
}

/* ---- one review and the talk below it ---- */

/** `words`: what somebody wrote before they had a profile. It goes up as soon as the review is here. */
export async function openReview(c, id, { first = null, words: waiting = "" } = {}) {
  const top = h("div", { class: "read__post" });
  const log = h("ol", { class: "talk", role: "log", "aria-label": "Answers" });
  const says = notice();
  const input = h("textarea", { class: "text-input talk__input", rows: "1", maxlength: "400", placeholder: "Say something about it", "aria-label": "Your answer", enterkeyhint: "send" });
  const send = h("button", { class: "talk__send", type: "button", "aria-label": "Send" }, icon("send"));
  const root = h("div", { class: "read" }, h("h2", { class: "sr-only", id: "sheet-title", text: "Review" }), top, h("div", { class: "read__talk" }, h("h3", { class: "talk__title", text: "The talk" }), log, h("div", { class: "talk__write" }, input, send), says, h("p", { class: "one__small", text: "Anybody can read this, so leave out phone numbers and addresses." })));
  let r = first;
  let closed = false;
  let timer = 0;
  let shown = "";
  let turn = 0; // a look that was asked for before the newest change doesn't count any more
  const draw = (now) => {
    turn += 1;
    if (now.shut) {
      // I took back what I said below a review that I can't read any more.
      toast("It's gone.");
      c.close();
      return;
    }
    r = now;
    freshen(top, [["post", postCard(c, r, { full: true })]]);
    if (!r.talk) return;
    const next = JSON.stringify(r.talk.map((a) => a.id));
    if (next === shown) return;
    shown = next;
    fill(log, r.talk.length ? r.talk.map((a) => said(c, r, a, draw)) : h("li", { class: "talk__empty", text: "Nobody has said anything yet. Ask what to order, or when it's quiet." }));
  };
  c.sheet(root, {
    key: `review ${id}`,
    again: () => openReview(c, id, { first: r }),
    onClose: () => {
      closed = true;
      clearInterval(timer);
    },
  });
  if (r) draw(r);
  else fill(top, loading("Opening the review"));
  const look = async ({ say = false } = {}) => {
    turn += 1;
    const mine = turn;
    try {
      const now = await c.rpc("review", { id });
      if (!closed && mine === turn) draw(now);
    } catch (err) {
      if (closed || mine !== turn) return;
      const off = err.code === "gone";
      if (r && !off) {
        // What is on the screen stays there, and the next look tries again.
        if (say) toast(sayError(err));
        return;
      }
      clearInterval(timer);
      fill(root, h("div", { class: "panel" },
        h("h2", { class: "panel__title", id: "sheet-title", text: off ? "This review isn't here any more" : "This review didn't load" }),
        off ? null : h("p", { class: "panel__text", text: sayError(err) }),
        off ? null : button("Try again", () => openReview(c, id), {}),
        button("Close", () => c.close(), { style: "ghost" }),
      ));
    }
  };
  timer = setInterval(() => {
    if (!document.hidden) look();
  }, FRESH_MS);
  const grow = () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(140, input.scrollHeight + 5)}px`;
  };
  // What somebody typed is still there when they come back to this review.
  const type = (words) => {
    input.value = words;
    c.saying.set(id, words);
    grow();
  };
  input.addEventListener("input", () => {
    c.saying.set(id, input.value);
    grow();
  });
  if (c.saying.get(id)) type(c.saying.get(id));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send.click();
    }
  });
  const put = async (words) => {
    // The box is empty at once, so nobody's next words are lost. They come back when it didn't work.
    type("");
    turn += 1;
    try {
      draw(await c.rpc("answer", { review: id, words }));
    } catch (err) {
      type([words, input.value].filter(Boolean).join("\n"));
      throw err;
    }
    log.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    c.changed(r);
  };
  onPress(send, async () => {
    const words = input.value.trim();
    if (!words) return;
    if (c.person) {
      await put(words);
      return;
    }
    // Somebody without a profile makes one first, and what they wrote goes up right after.
    needPerson(c, () => openReview(c, id, { first: r, words }), { why: "To say something here, you need a profile. It takes a minute." });
  }, (text) => {
    says.textContent = text;
    if (text) says.scrollIntoView({ block: "center" });
  });
  await look({ say: true });
  if (waiting && !closed && r) {
    type(waiting);
    send.click();
  }
}

function said(c, r, a, draw) {
  const name = a.me ? "You" : a.who.name;
  const drop = a.me || r.me ? twice(a.me ? "Take back" : "Take down", "Sure? Tap again", async () => {
    try {
      draw(await c.rpc("drop_answer", { answer: a.id }));
    } catch (err) {
      toast(sayError(err));
    }
  }) : null;
  const report = !a.me && c.person ? linkButton("Report", () => openReport(c, { kind: "answer", id: String(a.id), who: a.who.id ? a.who : null })) : null;
  const pic = avatar(c, a.who, "s");
  return h(
    "li",
    { class: `say${a.me ? " say--mine" : ""}` },
    a.me ? null : a.who.id ? h("button", { class: "say__who", type: "button", "aria-label": `${name}'s profile`, onclick: () => openPerson(c, a.who.id) }, pic) : h("span", { class: "say__who" }, pic),
    h("div", { class: "say__box" }, h("small", { class: "say__name" }, h("span", { text: `${name} · ${ago(a.at)}` }), h("span", { class: "say__acts" }, drop, report)), h("p", { text: a.words }), a.careful && !a.me ? h("small", { class: "say__care", text: "Careful: never send money to somebody from here." }) : null),
  );
}

/* ---- writing one ---- */

const DRAFTS = "hl.write"; // the words of reviews that aren't posted yet, on this phone
const DRAFT_MS = 14 * 86400000;
const DRAFT_PLACE = ["id", "name", "lat", "lon", "label", "group", "kind", "addr", "sample"];

const blank = (place, review = null) => ({ place, id: review ? review.id : null, again: review ? review.again : null, words: review ? review.words : "", went: review ? review.went : null, feed: review ? review.feed : true, kept: [], gone: [], fresh: [], at: Date.now() });
const started = (d) => !d.id && (d.again !== null || !!d.words.trim() || d.fresh.length > 0);

// What somebody started and left is still there, for each spot, also after the page was closed: many phones close it when
// somebody looks up the code in their email. The pictures aren't kept that long.
function drafts(c) {
  if (c.drafts) return c.drafts;
  c.drafts = new Map();
  for (const d of c.host.storage.get(DRAFTS) || []) {
    if (d && d.place && Date.now() - d.at < DRAFT_MS) c.drafts.set(d.place.id, { ...blank(d.place), again: d.again, words: d.words, went: d.went, feed: d.feed, at: d.at });
  }
  return c.drafts;
}

function keep(c) {
  const all = [...drafts(c).values()].filter((d) => started(d) && (d.again !== null || d.words.trim())).sort((a, b) => a.at - b.at).slice(-5);
  if (!all.length) return c.host.storage.remove(DRAFTS);
  const place = (p) => Object.fromEntries(DRAFT_PLACE.filter((key) => p[key] !== undefined).map((key) => [key, p[key]]));
  c.host.storage.set(DRAFTS, all.map((d) => ({ place: place(d.place), again: d.again, words: d.words, went: d.went, feed: d.feed, at: d.at })));
}

/** Somebody signs out: what they had started isn't for whoever uses this phone next. */
export function forgetDrafts(c) {
  for (const d of drafts(c).values()) {
    clearTimeout(d.soon);
    for (const m of d.fresh) if (m.stop) m.stop.abort();
    d.fresh = [];
  }
  c.drafts = new Map();
  c.host.storage.remove(DRAFTS);
}

/** The Feed's button: what somebody started last, or else first the question where they went. */
export function startWrite(c) {
  const last = [...drafts(c).values()].filter((d) => started(d) || d.fresh.length).sort((a, b) => a.at - b.at).pop();
  if (last) openWrite(c, { draft: last });
  else pickSpot(c, { title: "Where did you go?", been: true, then: (place) => openWrite(c, { place }) });
}

/** `place`: a new one. `review`: one that is up already, to change it. `draft`: one that was started. */
export async function openWrite(c, { place = null, review = null, draft = null } = {}) {
  const all = drafts(c);
  let before = false;
  if (!draft && !review) {
    // There is one review for each spot. Somebody who wrote about it before changes that one.
    const had = !all.has(place.id) && c.me && c.me.reviewed && c.me.reviewed[place.id];
    if (had) {
      c.sheet(h("div", { class: "panel" }, h("h2", { class: "sr-only", id: "sheet-title", text: "Your review" }), loading("Getting what you wrote")), { key: "write", again: () => openWrite(c, { place }) });
      const top = c.stack.at(-1);
      review = await c.rpc("review", { id: had }).catch(() => null);
      if (c.stack.at(-1) !== top || !document.querySelector("#sheet .meet-wait")) return; // they closed it meanwhile
      before = !!review;
    }
  }
  const key = review ? review.id : draft ? "" : place.id;
  let d = draft || all.get(key) || (review && [...all.values()].find((x) => x.id === review.id));
  if (review && d && !d.touched && !d.fresh.length) d = null; // only looked at the last time: what is up now counts
  if (!d) all.set(key, (d = blank(place || review.place, review)));
  // The pictures that are up. One that was taken away here is only marked: it goes when the review is saved.
  if (review) d.kept = review.media.filter((m) => m.state !== "no" && !d.gone.some((g) => g.id === m.id));
  if (before) d.before = true;
  form(c, d);
}

// Another spot for the same words.
function move(c, d, place) {
  const all = drafts(c);
  if (all.get(d.place.id) === d) all.delete(d.place.id);
  if (!started(d)) return openWrite(c, { place });
  d.place = place;
  all.set(place.id, d);
  keep(c);
  openWrite(c, { draft: d });
}

// Makes one picked file small enough to send. One after the other: a phone has little room for big pictures.
async function ready(c, d, slot, file) {
  if (!d.fresh.includes(slot)) return; // taken away before its turn
  try {
    if (slot.kind === "video") {
      const v = await shrinkVideo(file, { stop: slot.stop.signal, onProgress: (p) => { slot.done = p; if (slot.bar) slot.bar.style.width = `${Math.round(p * 100)}%`; }, codecs: c.cloud.practice ? ["avc", "vp9"] : ["avc"] });
      Object.assign(slot, v, { url: URL.createObjectURL(v.poster), busy: false });
      if (v.cut) d.note(`The first ${MAX_SECS} seconds are used.`);
    } else {
      const blob = await shrink(file);
      const size = await createImageBitmap(blob);
      Object.assign(slot, { blob, w: size.width, h: size.height, secs: 0, url: URL.createObjectURL(blob), busy: false });
      size.close();
    }
  } catch (err) {
    if (!d.fresh.includes(slot)) return;
    d.fresh = d.fresh.filter((x) => x !== slot);
    d.note(sayError(err));
  }
  if (slot.url && !d.fresh.includes(slot)) URL.revokeObjectURL(slot.url);
  d.draw(); // the form that is open now, which may be a newer one
}

function form(c, d) {
  const says = notice();
  const mediaSays = notice();
  const say = (text) => {
    says.textContent = text;
    if (text) says.scrollIntoView({ block: "nearest" });
  };
  const touched = () => {
    d.touched = true;
    d.at = Date.now();
    clearTimeout(d.soon);
    d.soon = setTimeout(() => keep(c), 300);
  };

  /* would you go back? */
  const again = h("div", { class: "goback", role: "group", "aria-labelledby": "write-again" });
  const drawAgain = () => fill(again, ...[[true, "Yes", "flag"], [false, "Not really", "close"]].map(([value, label, pic]) => {
    const btn = h("button", { class: `goback__one goback__one--${value ? "yes" : "no"}`, type: "button", "aria-pressed": String(d.again === value) }, icon(pic), h("b", { text: label }));
    btn.addEventListener("click", () => {
      d.again = value;
      touched();
      say("");
      drawAgain();
      again.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    return btn;
  }));
  drawAgain();

  /* the words */
  const words = field("What was it like?", textArea({ rows: "4", placeholder: starters(d.place.group) }), { most: 1000 });
  words.input.value = d.words;
  words.input.dispatchEvent(new Event("input"));
  words.input.addEventListener("input", () => {
    d.words = words.input.value;
    touched();
    words.say("");
  });

  /* photos and a video */
  const slots = h("div", { class: "photos photos--four" });
  const file = h("input", { type: "file", accept: "image/*,video/*", multiple: true, class: "sr-only", tabindex: "-1", "aria-hidden": "true" });
  const room = () => MAX_MEDIA - d.kept.length - d.fresh.length;
  const hasVideo = () => d.kept.some((m) => m.kind === "video") || d.fresh.some((m) => m.kind === "video");
  d.note = (text) => { mediaSays.textContent = text; };
  file.addEventListener("change", () => {
    const picked = [...file.files];
    file.value = "";
    d.note("");
    // All of them get their place at once, so nobody picks one twice while a video is still at work.
    const mine = [];
    for (const one of picked) {
      const video = /^video\//.test(one.type) || /\.(mov|mp4|m4v|webm)$/i.test(one.name);
      if (room() < 1) {
        d.note("Four is the most.");
        break;
      }
      if (video && hasVideo()) {
        d.note("One video is the most.");
        continue;
      }
      const slot = { kind: video ? "video" : "photo", busy: true, done: 0, stop: new AbortController() };
      d.fresh.push(slot);
      mine.push([slot, one]);
    }
    touched();
    drawSlots();
    mine.sort(([a], [b]) => (a.kind === "video") - (b.kind === "video")); // photos are ready in a moment
    for (const [slot, one] of mine) d.work = (d.work || Promise.resolve()).then(() => ready(c, d, slot, one));
  });
  const dropButton = (label, onDrop) => h("button", { class: "photo__drop", type: "button", "aria-label": `Take away ${label}`, onclick: onDrop }, icon("close"));
  const slotEl = (inside, label, onDrop, state = "") => h("div", { class: "photo" }, inside, state ? h("span", { class: `photo__state photo__state--${state}`, text: { waiting: "Being checked", fresh: "Not sent yet" }[state] || "Not shown" }) : null, onDrop ? dropButton(label, onDrop) : null);
  const drawSlots = () => {
    const kept = d.kept.map((m, i) => {
      const box = h("span", { class: "photo__pic" });
      c.pictures.show(box, m.kind === "video" ? m.poster : m.path, `Your ${m.kind} ${i + 1}`, "reviews");
      if (m.kind === "video") box.append(icon("play"));
      return slotEl(box, `${m.kind} ${i + 1}`, () => {
        d.gone.push(m);
        d.kept = d.kept.filter((x) => x !== m);
        redrawSlots();
      }, m.state === "ok" ? "" : m.state);
    });
    const fresh = d.fresh.map((m, i) => {
      if (m.busy) {
        m.bar = h("i");
        m.bar.style.width = `${Math.round(m.done * 100)}%`;
        return h("div", { class: "photo photo--busy" }, h("span", { role: "status", text: m.kind === "video" ? "Making it smaller" : "One moment" }), h("span", { class: "photo__bar", "aria-hidden": "true" }, m.bar), dropButton(`the ${m.kind} that is getting ready`, () => {
          m.stop.abort();
          d.fresh = d.fresh.filter((x) => x !== m);
          redrawSlots();
        }));
      }
      return slotEl(h("span", { class: "photo__pic" }, h("img", { src: m.url, alt: `New ${m.kind} ${i + 1}` }), m.kind === "video" ? icon("play") : null), `new ${m.kind} ${i + 1}`, () => {
        URL.revokeObjectURL(m.url);
        d.fresh = d.fresh.filter((x) => x !== m);
        redrawSlots();
      }, "fresh");
    });
    const open = room();
    fill(slots, ...kept, ...fresh, open > 0 ? h("button", { class: "photo photo--add", type: "button", onclick: () => file.click() }, icon("camera"), h("span", { text: kept.length + fresh.length ? "Add another" : "Photo or video" })) : null, ...Array.from({ length: Math.max(0, open - 1) }, () => h("span", { class: "photo photo--empty", "aria-hidden": "true" })));
  };
  // After a picture is taken away its button is gone. The next thing to do gets the focus.
  const redrawSlots = () => {
    touched();
    drawSlots();
    (slots.querySelector(".photo--add") || slots.querySelector(".photo__drop") || words.input).focus({ preventScroll: true });
  };
  d.draw = drawSlots;
  drawSlots();

  /* when */
  const when = h("div", { class: "scrollrow", role: "group", "aria-labelledby": "write-when" });
  const today = laClock(Date.now()).key;
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, -i));
  const drawWhen = () => fill(when, ...days.map((key, i) => pickDay(i === 0 ? "Today" : i === 1 ? "Yesterday" : dayParts(key).weekday, key)), pickDay("Before that", ""));
  const pickDay = (label, key) => {
    const on = key ? d.went === key : d.went === "" || (!!d.went && !days.includes(d.went));
    const btn = h("button", { class: "pick", type: "button", "aria-pressed": String(on), text: label });
    btn.addEventListener("click", () => {
      d.went = on ? null : key;
      touched();
      drawWhen();
    });
    return btn;
  };
  drawWhen();

  const feed = h("input", { type: "checkbox", id: "write-feed", checked: d.feed });
  feed.addEventListener("change", () => {
    d.feed = feed.checked;
    touched();
  });

  const go = button(d.id ? "Save my review" : "Post my review", () => {}, { big: true });
  onPress(go, async () => {
    words.say("");
    if (d.again === null) {
      say("First: would you go back?");
      again.querySelector("button").focus();
      return;
    }
    if (d.fresh.some((m) => m.busy)) {
      say(`One moment, your ${d.fresh.find((m) => m.busy).kind} is still getting ready.`);
      return;
    }
    if (!c.person) {
      needPerson(c, () => {
        openWrite(c, { draft: d });
        document.querySelector("#sheet [data-send]")?.click();
      }, { why: "Your review is ready. To put it up, you need a profile. It takes a minute." });
      return;
    }
    const { r, lost, added, why } = await post(c, d, say);
    if (!r) return "stay"; // there was one already, and the question is on the screen
    say("");
    c.changed(r);
    if (lost && content.isConnected) {
      // The ones that didn't make it are still here.
      d.kept = r.media.filter((m) => m.state !== "no");
      drawSlots();
      go.lastChild.textContent = "Save my review";
      say(`Your review is up. ${lost === 1 ? "One picture" : `${lost} pictures`} didn't make it. Press the button to try again.`);
      return null;
    }
    const all = drafts(c);
    for (const [key, other] of all) if (other === d) all.delete(key);
    clearTimeout(d.soon);
    keep(c);
    c.host.cheer();
    toast(`Your review is up. ${lost ? "Not every picture made it. You can add it again." : why ? why : added ? "We check pictures before others see them." : d.feed && !r.words && !r.media.length ? "It counts at the spot. Add a few words and it goes on the Feed too." : ""}`.trim());
    if (!content.isConnected) return "stay"; // somebody may be somewhere else by now
    c.stack = c.stack.filter((s) => s.key !== "write" && s.key !== "where");
    openReviews(c, r.place);
    return "stay";
  }, say);
  go.dataset.send = "";

  const content = h(
    "div",
    { class: "panel plan" },
    h("h2", { class: "panel__title", id: "sheet-title", text: d.id ? "Your review" : "Write a review" }),
    d.id ? h("p", { class: "panel__text" }, h("b", { text: nameOf(d.place) }), d.before ? ". You wrote about it before, so change what you like." : "") : spotButton(d.place, () => pickSpot(c, { title: "Where did you go?", been: true, then: (place) => move(c, d, place) })),
    h("div", {}, h("p", { class: "field__title", id: "write-again", text: "Would you go back?" }), again),
    words.node,
    h("div", {}, h("p", { class: "field__title", text: "Photos or a video, up to 4" }), slots, file, mediaSays, h("p", { class: "field__hint", text: `A video can be ${MAX_SECS} seconds. Show what it's like there. Ask people before you film them, and leave kids out. A person looks at each one before others see it, and a good photo can show up on the spot's card.` })),
    h("div", {}, h("p", { class: "field__title", id: "write-when", text: "When did you go? (optional)" }), when),
    h("label", { class: "tick tick--box", for: "write-feed" }, feed, h("span", {}, h("b", { text: "Put it on the Feed too. " }), "Off: it shows at the spot and on your profile.")),
    h("p", { class: "one__small", text: "Only places you've been to, and not your own business. Anybody can read it, with your first name." }),
    says,
    go,
  );
  c.sheet(content, { key: "write", again: () => openWrite(c, { draft: d }) });
}

const WORTH_ANOTHER_TRY = ["offline", "server", "no_file", "slow_down"];

// Sends the words, takes down the pictures that go, which makes room, and sends the new ones one by one. Answers with the
// review as it is now, how many pictures are `added` and how many can be tried again (`lost`), and `why` one never will be.
async function post(c, d, say) {
  const { id, lat, lon } = d.place;
  const what = { place: { id, lat, lon }, again: d.again, words: d.words, went: d.went || null, feed: d.feed };
  let r;
  try {
    r = await c.rpc("save_review", { what: { ...what, ...(d.id ? { id: d.id } : {}) } });
  } catch (err) {
    if (err.code !== "have_one") throw err;
    await c.hello();
    const old = await c.rpc("review", { id: c.me.reviewed[id] });
    if (old.again !== d.again || old.words !== d.words.trim()) {
      hadOne(c, d, old);
      return {};
    }
    // It is this one: it went up, and only the answer got lost on the way.
    r = await c.rpc("save_review", { what: { ...what, id: old.id } });
  }
  d.id = r.id;
  const { room, room_video: roomVideo } = r;
  const dropGone = async () => {
    while (d.gone.length) {
      try {
        const { files, ...now } = await c.rpc("drop_media", { media: d.gone[0].id });
        c.cloud.dropFiles(files, "reviews").catch(() => {});
        r = now;
      } catch (err) {
        if (err.code !== "gone") throw err; // it is gone already
      }
      d.gone.shift();
    }
  };
  await dropGone();
  let added = 0;
  let why = "";
  const out = (m) => {
    d.fresh = d.fresh.filter((x) => x !== m);
    URL.revokeObjectURL(m.url);
  };
  let lost = 0;
  const tried = new Set();
  const left = () => d.fresh.filter((m) => !tried.has(m)); // somebody may add one while the others are on their way
  for (let m; (m = left()[0]); ) {
    tried.add(m);
    if (m.busy) await d.work;
    if (m.busy || !d.fresh.includes(m)) continue; // it can't be read, or was taken away
    const video = m.kind === "video";
    if (video ? roomVideo === false : room === false) {
      why = sayError({ code: video ? "no_room_video" : "no_room" });
      out(m);
      continue;
    }
    say(`Sending ${video ? "the video" : tried.size + left().length > 1 ? `picture ${tried.size} of ${tried.size + left().length}` : "the picture"}`);
    const sent = [];
    try {
      if (!m.sent) {
        if (video) sent.push(await c.cloud.upload(m.poster, "reviews", r.id));
        sent.push(await c.cloud.upload(m.blob, "reviews", r.id));
        m.sent = sent;
      }
      if (!d.fresh.includes(m)) {
        c.cloud.dropFiles(m.sent, "reviews").catch(() => {});
        continue;
      }
      // Asked again with the same files, this answers that they are in.
      r = await c.rpc("add_media", { what: { review: r.id, path: m.sent.at(-1), poster: video ? m.sent[0] : "", w: m.w, h: m.h, secs: m.secs } });
      added += 1;
      out(m);
    } catch (err) {
      if (!err || !err.code) console.error(err);
      const code = (err && err.code) || "server";
      const unsure = m.sent && ["offline", "server"].includes(code); // they may be in: the next try finds out
      if (!unsure) {
        const files = m.sent || sent;
        if (files.length) c.cloud.dropFiles(files, "reviews").catch(() => {});
        m.sent = null;
      }
      if (WORTH_ANOTHER_TRY.includes(code)) lost += 1;
      else {
        why = sayError(err);
        out(m);
      }
    }
  }
  await dropGone();
  return { r, added, lost, why };
}

// Somebody wrote about this spot before, and didn't know it any more or wasn't signed in when they started.
function hadOne(c, d, old) {
  c.sheet(
    h(
      "div",
      { class: "panel plan" },
      h("h2", { class: "panel__title", id: "sheet-title", text: "You wrote about this spot before" }),
      h("p", { class: "panel__text", text: `Everybody has one review for each spot. This is yours of ${old.place.name}:` }),
      h("blockquote", { class: "one__note" }, h("b", { text: old.again ? "I'd go back." : "I wouldn't go back." }), old.words ? ` ${old.words}` : ""),
      button("Use the new one", () => {
        // The pictures of the old one stay, and can go one by one.
        d.id = old.id;
        d.kept = old.media.filter((m) => m.state !== "no");
        openWrite(c, { draft: d });
        d.note(d.kept.length + d.fresh.length > MAX_MEDIA ? "Four is the most, so take some away." : "");
      }, { big: true }),
      button("Keep the old one", () => {
        const all = drafts(c);
        for (const [key, other] of all) if (other === d) all.delete(key);
        keep(c);
        c.stack = [];
        openReviews(c, old.place);
      }, { style: "ghost" }),
    ),
    { key: "write", again: () => hadOne(c, d, old) },
  );
}

export async function dropReview(c, r) {
  const yes = await confirmSheet({ title: "Delete your review?", body: `What you wrote about ${r.place.name}, its pictures and the answers are gone for good.`, confirmLabel: "Delete it", cancelLabel: "Keep it" });
  if (!yes) return;
  try {
    const { files } = await c.rpc("drop_review", { review: r.id });
    if (files.length) c.cloud.dropFiles(files, "reviews").catch(() => {});
    toast("Your review is deleted");
    c.changed({ ...r, dropped: true });
  } catch (err) {
    toast(`That didn't go through. ${sayError(err)}`);
  }
}

export { mediaRow };
