// The desk: whoever looks after HowLocal checks new photos here and answers reports. Only shown to them, and
// the backend refuses everybody else.
import { h, icon, toast, confirmSheet } from "../ui.js";
import { avatar, button, fill, loading, notice, onPress } from "./parts.js";
import { ago } from "./when.js";
import { reasonName, sayError } from "./words.js";
import { mediaRow } from "./feed.js";

const HOUR = 3600000;
const HURT = "It shows a child being hurt or used"; // not a "no" like the others: the file has to be kept
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const LETTERS = { private: "Take down a private photo", child: "A child is in danger", copyright: "Copied from somebody", shop: "A shop about a review", appeal: "Wants another look", question: "Question" };
const RUSH = ["child", "young", "minor", "private", "unsafe"];
const NO_REVIEW = ["People in it who may not know", "There's a child in it", "Too revealing", "Not from this spot", "A logo, a flyer or an ad", "Copied from somebody", "Too blurry", HURT];
const NO = ["Not a photo of one person", "There's a child in it", "Too revealing", "Somebody famous or a stock photo", "Words, links or a logo in it", "Too blurry to see you", HURT];

export async function openDesk(c) {
  const root = h("div", { class: "panel desk" }, h("h2", { class: "panel__title", id: "sheet-title", text: "The desk" }), loading());
  c.sheet(root, { key: "desk", again: () => openDesk(c), onClose: () => c.reload() });
  try {
    draw(c, root, await c.rpc("desk"));
  } catch (err) {
    root.lastChild.replaceWith(h("p", { class: "panel__text", text: sayError(err) }));
  }
}

function draw(c, root, d) {
  // Photo files that were taken down, or left behind by somebody who is gone. Nobody has to press anything.
  if (d.files.length) c.cloud.dropFiles(d.files).catch(() => {});
  if (d.review_files.length) c.cloud.dropFiles(d.review_files, "reviews").catch(() => {});
  const says = notice();
  const say = (text) => {
    says.textContent = text;
  };
  // Every button here answers with the desk as it is now.
  const press = (btn, work) => onPress(btn, async () => {
    const next = await work();
    if (next) draw(c, root, next);
    c.hello().then(() => c.draw()).catch(() => {});
  }, say);
  const todo = d.photos.length + d.media.length + d.reports.length + d.letters.length;
  fill(root, 
    h("h2", { class: "panel__title", id: "sheet-title", text: "The desk" }),
    h("p", { class: "panel__text", text: todo ? `Waiting: ${count(d.photos.length + d.media.length, "picture")}, ${count(d.reports.length, "report")}, ${count(d.letters.length, "letter")}.` : "Nothing is waiting. Thank you for looking." }),
    d.full >= 0.7 ? h("p", { class: "sticker sticker--warn" }, icon("camera"), h("span", { text: `The free room for photos and videos is ${Math.round(d.full * 100)}% full. At 85% new videos are refused, at 95% new photos.${d.biggest.length ? ` The most is from ${d.biggest.map((p) => `${p.name} (${p.mb} MB)`).join(", ")}.` : ""}` })) : null,
    says,
    d.reports.length ? h("p", { class: "one__small", text: "“It's fine” brings back what a report hid. Warn: they get a message about it. Pause: they can't write or join, and nobody sees their profile, reviews or plans until you let them back in. Remove: for good." }) : null,
    ...d.reports.map((r) => report(c, r, press)),
    ...d.letters.map((l) => letter(l, press, c)),
    d.photos.length ? h("h3", { class: "panel__sub", text: "New photos of people" }) : null,
    h("div", { class: "desk__photos" }, d.photos.map((p) => photo(c, p, press))),
    d.media.length ? h("h3", { class: "panel__sub", text: "New pictures in reviews" }) : null,
    h("div", { class: "desk__photos" }, d.media.map((m) => media(c, m, press))),
    d.paused.length ? h("h3", { class: "panel__sub", text: "Paused profiles" }) : null,
    h("ul", { class: "blocked" }, d.paused.map((p) => {
      const on = button("Let them back in", () => {}, { style: "ghost" });
      press(on, () => c.rpc("desk_person", { who: p.id, what: "unpause" }));
      return h("li", {}, avatar(c, p, "s"), h("b", { text: p.name }), on);
    })),
    finder(c),
    reviewFinder(c),
    lock(c, d, press),
  );
}

/* ---- finding somebody, or a review ---- */

// A letter says "the second photo on Diego's profile", or which address somebody signs in with. Nobody else can search
// for people.
const finder = (c) => search({
  title: "Find somebody",
  text: "For a letter about a photo or a person.",
  hint: "First name or email",
  label: "Find somebody by first name or email address",
  look: async (name, again) => {
    const people = await c.rpc("desk_find", { name });
    return people.length ? people.map((p) => (p.barred ? shutOut(c, p, again) : found(c, p, again))) : h("p", { class: "panel__text", text: name.includes("@") ? "Nobody signs in with that address." : "Nobody has that name." });
  },
});

const reviewFinder = (c) => search({
  title: "Find a review",
  text: "For a letter from a shop, or about a picture in a review.",
  hint: "Spot, first name or email",
  label: "Find reviews by the name of the spot, or by the first name or email address of who wrote them",
  look: async (name, again) => {
    const list = await c.rpc("desk_reviews", { name });
    return list.length ? list.map((r) => foundReview(c, r, again)) : h("p", { class: "panel__text", text: "No reviews for that." });
  },
});

function search({ title, text, hint, label, look: ask }) {
  const input = h("input", { class: "text-input", type: "search", placeholder: hint, "aria-label": label, autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
  const list = h("div", { class: "desk__found" });
  const says = notice();
  const find = button("Find", () => {}, { style: "ink" });
  const look = async () => {
    const name = input.value.trim();
    if (name) fill(list, await ask(name, look));
  };
  onPress(find, look, (text) => {
    says.textContent = text;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      find.click();
    }
  });
  return h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: title }), h("p", { class: "panel__text", text }), h("div", { class: "desk__find" }, input, find), says, list);
}

// Somebody who was removed, or who left while they were paused.
function shutOut(c, p, again) {
  const says = notice();
  const back = button("Let them sign up again", () => {}, { style: "ghost" });
  onPress(back, async () => {
    await c.rpc("desk_letin", { mail: p.mail });
    toast("They can sign up again");
    await again();
  }, (text) => {
    says.textContent = text;
  });
  return h("section", { class: "sticker desk__case", "aria-label": p.mail }, h("p", { class: "desk__copy" }, h("b", { text: p.mail }), h("br"), "This address was removed and can't be used."), back, says);
}

function found(c, p, again) {
  const says = notice();
  const say = (text) => {
    says.textContent = text;
  };
  const pause = button(p.paused ? "Let them back in" : "Pause", () => {}, { style: "ghost" });
  onPress(pause, async () => {
    await c.rpc("desk_person", { who: p.id, what: p.paused ? "unpause" : "pause" });
    await again();
  }, say);
  const away = button("Remove them", () => {}, { style: "danger" });
  onPress(away, async () => {
    const yes = await sureToRemove(p.name);
    await thenDesk(c, () => yes && c.rpc("desk_person", { who: p.id, what: "remove" }));
  }, say);
  return h(
    "section",
    { class: "sticker desk__case", "aria-label": p.name },
    h("div", { class: "desk__head" }, h("b", { text: `${p.name}${p.paused ? ", paused" : ""}` }), h("span", { class: "chip", text: count(p.reports, "report") })),
    h("p", { class: "desk__copy", text: [p.town, p.line].filter(Boolean).join(". ") }),
    h("div", { class: "desk__photos" }, p.photos.map((f, i) => {
      const box = h("span", { class: "desk__pic" });
      if (f.state !== "no") c.pictures.show(box, f.path, `${p.name}, photo ${i + 1}`);
      return foundPicture(c, { ...f, kind: "photo", name: `Photo ${i + 1}` }, box, "desk_photo", { photo: f.id }, again, say);
    })),
    h("div", { class: "desk__do" }, pause, away),
    says,
  );
}

// One of somebody's pictures, on their profile or in a review, with what a letter can ask for.
function foundPicture(c, m, box, call, which, again, say) {
  const off = button("Take down for good", () => {}, { style: "danger" });
  onPress(off, async () => {
    const d = await c.rpc(call, { ...which, ok: false, why: "Somebody in it didn't agree to it.", for_good: true });
    await dropAll(c, d);
    toast("Taken down, with every exact copy");
    await again();
  }, say);
  const child = button("A child is in danger", () => {}, { style: "ghost" });
  onPress(child, () => childInDanger(c, m.from || "photo", m.path), say);
  return h("div", { class: "desk__photo" }, box, h("p", { text: `${m.name}${m.state === "no" ? ", taken down" : m.state === "waiting" ? ", not checked yet" : ""}` }), m.state === "no" ? null : [off, child]);
}

function foundReview(c, r, again) {
  const says = notice();
  const say = (text) => {
    says.textContent = text;
  };
  const act = (label, style, call, args, done) => {
    const btn = button(label, () => {}, { style });
    onPress(btn, async () => {
      const d = await c.rpc(call, args);
      await dropAll(c, d);
      toast(done);
      await again();
    }, say);
    return btn;
  };
  const back = { who: r.who.id, place: r.place.id };
  return h(
    "section",
    { class: "sticker desk__case", "aria-label": `${r.who.name}'s review of ${r.place.name}` },
    h("div", { class: "desk__head" }, h("b", { text: `${r.who.name}, ${r.place.name}` }), h("span", { class: `chip${r.down ? " chip--red" : ""}`, text: !r.id ? "Deleted" : r.down ? "Taken down" : r.gone ? "Hidden, reported" : ago(r.at) })),
    h("p", { class: "desk__copy", text: r.id ? `${r.again ? "Would go back." : "Wouldn't go back."} ${r.words}`.trim() : "It was taken down, and they deleted it after that. They can't write about this spot again." }),
    r.media.length ? h("div", { class: "desk__photos" }, r.media.map((m, i) => {
      const box = m.state === "no" ? h("span", { class: "desk__pic" }) : mediaRow(c, { media: [{ ...m, state: "ok" }], who: r.who, place: r.place });
      return foundPicture(c, { ...m, from: "media", name: `${m.kind === "video" ? "Video" : "Photo"} ${i + 1}` }, box, "desk_media", { media: m.id }, again, say);
    })) : null,
    h("div", { class: "desk__do" }, r.down
      ? act(r.id ? "Put it back" : "Let them write about it again", "ghost", "desk_put_back", back, r.id ? "It's back, without its pictures" : "They can write about it again")
      : act("Take the review down", "danger", "desk_take_down", { review: r.id }, "Taken down")),
    says,
  );
}

// The files of what was taken down.
async function dropAll(c, d) {
  if (d.files && d.files.length) await c.cloud.dropFiles(d.files).catch(() => {});
  if (d.review_files && d.review_files.length) await c.cloud.dropFiles(d.review_files, "reviews").catch(() => {});
}

// A question takes the place of the desk. Whether it went through or not, the desk comes back as it is now.
async function thenDesk(c, work) {
  try {
    await work();
  } finally {
    openDesk(c);
  }
}

const sureToRemove = (name) => confirmSheet({ title: `Remove ${name} for good?`, body: "Their email address can't be used on HowLocal again.", confirmLabel: "Remove them", cancelLabel: "No, go back" });

// Makes a report of it: then it is hidden at once, and the file is kept as the law asks.
async function childInDanger(c, kind, id) {
  await c.rpc("report", { about: { kind, id, why: "child", words: "Seen at the desk" } });
  openDesk(c);
}

function photo(c, p, press) {
  const box = h("span", { class: "desk__pic" });
  c.pictures.show(box, p.path, `New photo from ${p.who.name}`);
  const yes = button("OK", () => {}, {});
  press(yes, () => c.rpc("desk_photo", { photo: p.id, ok: true }));
  const why = h("select", { class: "text-input", "aria-label": "Why not?" }, h("option", { value: "", text: "No, because" }), NO.map((text) => h("option", { value: text, text })));
  why.addEventListener("change", async () => {
    if (!why.value) return;
    why.disabled = true;
    try {
      if (why.value === HURT) return void (await childInDanger(c, "photo", p.path));
      await c.rpc("desk_photo", { photo: p.id, ok: false, why: `${why.value}.` });
      openDesk(c);
    } catch (err) {
      toast(sayError(err));
      why.disabled = false;
    }
  });
  return h("div", { class: "desk__photo" }, box, h("p", {}, h("b", { text: p.who.name }), ` · ${ago(p.at)}`), yes, why);
}

// A photo or video from a review, with what it is about.
function media(c, m, press) {
  const yes = button("OK", () => {}, {});
  press(yes, () => c.rpc("desk_media", { media: m.id, ok: true }));
  const why = h("select", { class: "text-input", "aria-label": "Why not?" }, h("option", { value: "", text: "No, because" }), NO_REVIEW.map((text) => h("option", { value: text, text })));
  why.addEventListener("change", async () => {
    if (!why.value) return;
    why.disabled = true;
    try {
      if (why.value === HURT) return void (await childInDanger(c, "media", m.path));
      await c.rpc("desk_media", { media: m.id, ok: false, why: `${why.value}.` });
      openDesk(c);
    } catch (err) {
      toast(sayError(err));
      why.disabled = false;
    }
  });
  return h("div", { class: "desk__photo" }, mediaRow(c, { media: [{ ...m, state: "ok" }], who: m.who, place: { name: m.spot } }), h("p", {}, h("b", { text: m.who.name }), ` · ${m.spot} · ${ago(m.at)}`), m.words ? h("p", { class: "desk__copy", text: `“${m.words}”` }) : null, yes, why);
}

// How long something has been waiting, in red when it should have been done.
function clock(at, rush) {
  const hours = Math.floor((Date.now() - new Date(at).getTime()) / HOUR);
  return h("span", { class: `chip${rush || hours >= 24 ? " chip--red" : ""}`, text: hours < 1 ? "New" : `Waiting ${hours} h` });
}

const WHAT_TO_DO = {
  child: "If this may be real: don't copy or forward anything. Report it at report.cybertip.org, then remove the profile. The photo is kept here, hidden, as the law asks.",
  minor: "The pictures are hidden. If somebody in them looks under 18, take the pictures down. If a child may be in danger, find it below and press “A child is in danger” instead.",
  young: "They are paused. If they may be under 18, remove them: then their profile, photos and email address are deleted. If they are 18 or older, press “It's fine” and the pause ends.",
};

function report(c, r, press) {
  const does = (label, what, style = "ghost", ask = false) => {
    const btn = button(label, () => {}, { style });
    press(btn, async () => {
      if (ask && !(await sureToRemove(r.about.name))) {
        openDesk(c);
        return null;
      }
      if (!ask) return c.rpc("desk_report", { report: r.id, what });
      await thenDesk(c, () => c.rpc("desk_report", { report: r.id, what }));
      return null;
    });
    return btn;
  };
  // For a thing, a warning or a pause takes it down as well.
  const off = r.kind === "person" ? "" : r.kind === "meetup" ? "Call it off" : "Take it down";
  const and = (what) => (off ? `${off}, and ${what.toLowerCase()} them` : what);
  const pictures = r.kind === "review" && r.why !== "child" && Array.isArray((r.copy || {}).media) && r.copy.media.length > 0;
  const kinds = { person: "Profile", photo: "Photo", meetup: "Meetup", talk: "Message", review: "Review", media: "Picture in a review", answer: "Answer below a review" };
  return h(
    "section",
    { class: "sticker desk__case", "aria-label": `Report: ${reasonName(r.why)}` },
    h("div", { class: "desk__head" }, h("b", { text: reasonName(r.why) }), clock(r.at, RUSH.includes(r.why))),
    h("p", { class: "desk__meta", text: `${kinds[r.kind]}${r.about ? ` of ${r.about.name}${r.about.paused ? ", paused" : ""}, ${r.about.reports} ${r.about.reports === 1 ? "report" : "reports"} in all` : ", account gone"}. Sent by ${r.by ? r.by.name : "somebody who left"}.` }),
    r.words ? h("blockquote", { class: "one__note", text: r.words }) : null,
    evidence(c, r),
    WHAT_TO_DO[r.why] ? h("p", { class: "sticker sticker--warn" }, icon("shield"), h("span", { text: WHAT_TO_DO[r.why] })) : null,
    h("div", { class: "desk__do" },
      does("It's fine", "nothing"),
      pictures ? does("Take only the pictures down", "pictures", "yellow") : null,
      off ? does(off, "take_down", "yellow") : null,
      r.about ? does(and("Warn"), "warn") : null,
      r.about && !r.about.paused ? does(and("Pause"), "pause") : null,
      r.about ? does("Remove them", "remove", "danger", true) : null),
  );
}

// What was reported, as it was at that moment.
function evidence(c, r) {
  const x = r.copy || {};
  if (r.kind === "talk" || r.kind === "answer") {
    const around = Array.isArray(x.around) ? x.around : [];
    const above = r.kind === "answer" ? h("p", { class: "desk__copy" }, h("b", { text: x.spot || "" }), h("br"), x.below ? `The review says: “${x.below}”` : "The review has no words.") : null;
    return h("div", {}, above, h("ol", { class: "desk__talk" }, (around.length ? around : [{ words: x.words, who: x.person }]).map((t) => h("li", { class: t.words === x.words && t.who === x.person ? "is-it" : "" }, t.words))));
  }
  if (r.kind === "photo") {
    const box = h("span", { class: "desk__pic" });
    c.pictures.show(box, x.path || "", "The photo that was reported");
    return box;
  }
  if (r.kind === "review" || r.kind === "media") {
    const all = r.kind === "media" ? [x] : Array.isArray(x.media) ? x.media : [];
    return h("div", {}, h("p", { class: "desk__copy" }, h("b", { text: x.spot || "" }), x.words ? [h("br"), x.words] : null), mediaRow(c, { media: all.map((m) => ({ secs: 0, ...m, state: "ok" })), who: r.about || { name: "somebody who left" }, place: { name: x.spot || "" } }));
  }
  if (r.kind === "meetup") return h("p", { class: "desk__copy" }, h("b", { text: x.title || "" }), h("br"), [x.spot, x.note].filter(Boolean).join(". "));
  const photos = (Array.isArray(x.photos) ? x.photos : []).filter((p) => p && p.path);
  return h("div", {}, h("p", { class: "desk__copy" }, h("b", { text: x.name || "" }), h("br"), [x.town, x.line].filter(Boolean).join(". ")), photos.length ? h("div", { class: "desk__photos" }, photos.map((p) => {
    const box = h("span", { class: "desk__pic" });
    c.pictures.show(box, p.path, `A photo of ${x.name}`);
    return box;
  })) : null, Array.isArray(x.media) && x.media.length ? [h("p", { class: "desk__copy", text: "Pictures in their reviews:" }), mediaRow(c, { media: x.media.map((m) => ({ secs: 0, ...m, state: "ok" })), who: r.about || { name: "somebody who left" }, place: { name: "a spot" } })] : null);
}

// What the desk can do about a letter, further down on this page.
const HOW = {
  private: "Find the person or the review below, and press “Take down for good” under the photo.",
  child: "Find the person or the review below. If a photo shows it, press “A child is in danger” under that photo: it is hidden at once and kept, as the law asks. Then report it at report.cybertip.org.",
  copyright: "Find the person or the review below, and press “Take down for good” under the picture.",
  shop: "Find the review below by the name of the spot. It comes down when it breaks the house rules or isn't about a real visit, and not for being bad news. Then write back to them.",
  appeal: "Find them below. “Put it back” brings a review back, and “Let them back in” ends a pause. Then write back to them.",
};

function letter(l, press, c) {
  const done = button("Done", () => {}, {});
  press(done, () => c.rpc("desk_letter", { letter: l.id }));
  return h(
    "section",
    { class: "sticker desk__case", "aria-label": `Letter ${l.id}` },
    h("div", { class: "desk__head" }, h("b", { text: `${LETTERS[l.kind] || l.kind}, case ${l.id}` }), clock(l.at, RUSH.includes(l.kind))),
    h("p", { class: "desk__meta", text: [l.name, l.reach].filter(Boolean).join(", ") || (l.who ? l.who.name : "No name") }),
    h("blockquote", { class: "one__note", text: l.words }),
    l.kind === "child" ? h("p", { class: "sticker sticker--warn" }, icon("shield"), h("span", { text: HOW.child })) : HOW[l.kind] ? h("p", { class: "one__small", text: HOW[l.kind] }) : null,
    done,
  );
}

function lock(c, d, press) {
  const flip = button(d.open ? "Close the Feed and Meetups for everybody" : "Open the Feed and Meetups again", () => {}, { style: d.open ? "danger" : "yellow" });
  press(flip, async () => {
    if (d.open && !(await confirmSheet({ title: "Close the Feed and Meetups?", body: "Nobody can read reviews, write, plan or join until you open them again. Reports and letters still work.", confirmLabel: "Close them", cancelLabel: "No, go back" }))) {
      openDesk(c);
      return null;
    }
    if (!d.open) return c.rpc("desk_switch", { open: true });
    await thenDesk(c, () => c.rpc("desk_switch", { open: false }));
    return null;
  });
  return h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: "In an emergency" }), h("p", { class: "panel__text", text: d.open ? "The Feed and Meetups are open." : "The Feed and Meetups are closed for everybody." }), flip);
}
