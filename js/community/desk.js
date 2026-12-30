// The desk: whoever looks after HowLocal checks new photos here and answers reports. Only shown to them, and
// the backend refuses everybody else.
import { h, icon, toast, confirmSheet } from "../ui.js";
import { avatar, button, fill, loading, notice, onPress } from "./parts.js";
import { ago } from "./when.js";
import { reasonName, sayError } from "./words.js";

const HOUR = 3600000;
const HURT = "It shows a child being hurt or used"; // not a "no" like the others: the file has to be kept
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const LETTERS = { private: "Take down a private photo", child: "A child is in danger", copyright: "Copied from somebody", appeal: "Wants another look", question: "Question" };
const RUSH = ["child", "young", "private", "unsafe"];
const NO = ["Not a photo of one person", "There's a child in it", "Too revealing", "Somebody famous or a stock photo", "Words, links or a logo in it", "Too blurry to see you", HURT];

export async function openDesk(c) {
  const root = h("div", { class: "panel desk" }, h("h2", { class: "panel__title", id: "sheet-title", text: "The desk" }), loading());
  c.sheet(root, { key: "desk", again: () => openDesk(c), onClose: () => c.load({ quiet: true }) });
  try {
    draw(c, root, await c.rpc("desk"));
  } catch (err) {
    root.lastChild.replaceWith(h("p", { class: "panel__text", text: sayError(err) }));
  }
}

function draw(c, root, d) {
  // Photo files that were taken down, or left behind by somebody who is gone. Nobody has to press anything.
  if (d.files.length) c.cloud.dropFiles(d.files).catch(() => {});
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
  const todo = d.photos.length + d.reports.length + d.letters.length;
  fill(root, 
    h("h2", { class: "panel__title", id: "sheet-title", text: "The desk" }),
    h("p", { class: "panel__text", text: todo ? `Waiting: ${count(d.photos.length, "photo")}, ${count(d.reports.length, "report")}, ${count(d.letters.length, "letter")}.` : "Nothing is waiting. Thank you for looking." }),
    says,
    ...d.reports.map((r) => report(c, r, press)),
    ...d.letters.map((l) => letter(l, press, c)),
    d.photos.length ? h("h3", { class: "panel__sub", text: "New photos" }) : null,
    h("div", { class: "desk__photos" }, d.photos.map((p) => photo(c, p, press))),
    d.paused.length ? h("h3", { class: "panel__sub", text: "Paused profiles" }) : null,
    h("ul", { class: "blocked" }, d.paused.map((p) => {
      const on = button("Let them back in", () => {}, { style: "ghost" });
      press(on, () => c.rpc("desk_person", { who: p.id, what: "unpause" }));
      return h("li", {}, avatar(c, p, "s"), h("b", { text: p.name }), on);
    })),
    finder(c),
    lock(c, d, press),
  );
}

/* ---- finding somebody ---- */

// A letter says "the second photo on Diego's profile", or which address somebody signs in with. Nobody else can search
// for people.
function finder(c) {
  const input = h("input", { class: "text-input", type: "search", placeholder: "First name or email", "aria-label": "Find somebody by first name or email address", autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
  const list = h("div", { class: "desk__found" });
  const says = notice();
  const find = button("Find", () => {}, { style: "ink" });
  const look = async () => {
    const name = input.value.trim();
    if (!name) return;
    const people = await c.rpc("desk_find", { name });
    fill(list, people.length ? people.map((p) => (p.barred ? shutOut(c, p, look) : found(c, p, look))) : h("p", { class: "panel__text", text: name.includes("@") ? "Nobody signs in with that address." : "Nobody has that name." }));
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
  return h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: "Find somebody" }), h("p", { class: "panel__text", text: "For a letter about a photo or a person." }), h("div", { class: "desk__find" }, input, find), says, list);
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
      const off = button("Take down for good", () => {}, { style: "danger" });
      onPress(off, async () => {
        const d = await c.rpc("desk_photo", { photo: f.id, ok: false, why: "Somebody in it didn't agree to it.", for_good: true });
        if (d.files.length) await c.cloud.dropFiles(d.files).catch(() => {});
        toast("Taken down, with every exact copy");
        await again();
      }, say);
      const child = button("A child is in danger", () => {}, { style: "ghost" });
      onPress(child, () => childInDanger(c, "photo", f.path), say);
      return h("div", { class: "desk__photo" }, box, h("p", { text: `Photo ${i + 1}${f.state === "no" ? ", taken down" : f.state === "waiting" ? ", not checked yet" : ""}` }), f.state === "no" ? null : [off, child]);
    })),
    h("div", { class: "desk__do" }, pause, away),
    says,
  );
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

// How long something has been waiting, in red when it should have been done.
function clock(at, rush) {
  const hours = Math.floor((Date.now() - new Date(at).getTime()) / HOUR);
  return h("span", { class: `chip${rush || hours >= 24 ? " chip--red" : ""}`, text: hours < 1 ? "New" : `Waiting ${hours} h` });
}

const WHAT_TO_DO = {
  child: "If this may be real: don't copy or forward anything. Report it at report.cybertip.org, then remove the profile. The photo is kept here, hidden, as the law asks.",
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
  const kinds = { person: "Profile", photo: "Photo", meetup: "Meetup", talk: "Message" };
  return h(
    "section",
    { class: "sticker desk__case", "aria-label": `Report: ${reasonName(r.why)}` },
    h("div", { class: "desk__head" }, h("b", { text: reasonName(r.why) }), clock(r.at, RUSH.includes(r.why))),
    h("p", { class: "desk__meta", text: `${kinds[r.kind]}${r.about ? ` of ${r.about.name}${r.about.paused ? ", paused" : ""}, ${r.about.reports} ${r.about.reports === 1 ? "report" : "reports"} in all` : ", account gone"}. Sent by ${r.by ? r.by.name : "somebody who left"}.` }),
    r.words ? h("blockquote", { class: "one__note", text: r.words }) : null,
    evidence(c, r),
    WHAT_TO_DO[r.why] ? h("p", { class: "sticker sticker--warn" }, icon("shield"), h("span", { text: WHAT_TO_DO[r.why] })) : null,
    h("div", { class: "desk__do" }, does("It's fine", "nothing"), r.kind !== "person" ? does(r.kind === "meetup" ? "Call it off" : "Take it down", "take_down", "yellow") : null, r.about ? does("Warn", "warn") : null, r.about && !r.about.paused ? does("Pause", "pause") : null, r.about ? does("Remove them", "remove", "danger", true) : null),
  );
}

// What was reported, as it was at that moment.
function evidence(c, r) {
  const x = r.copy || {};
  if (r.kind === "talk") {
    const around = Array.isArray(x.around) ? x.around : [];
    return h("ol", { class: "desk__talk" }, (around.length ? around : [{ words: x.words, who: x.person }]).map((t) => h("li", { class: t.words === x.words && t.who === x.person ? "is-it" : "" }, t.words)));
  }
  if (r.kind === "photo") {
    const box = h("span", { class: "desk__pic" });
    c.pictures.show(box, x.path || "", "The photo that was reported");
    return box;
  }
  if (r.kind === "meetup") return h("p", { class: "desk__copy" }, h("b", { text: x.title || "" }), h("br"), [x.spot, x.note].filter(Boolean).join(". "));
  const photos = (Array.isArray(x.photos) ? x.photos : []).filter((p) => p && p.path);
  return h("div", {}, h("p", { class: "desk__copy" }, h("b", { text: x.name || "" }), h("br"), [x.town, x.line].filter(Boolean).join(". ")), photos.length ? h("div", { class: "desk__photos" }, photos.map((p) => {
    const box = h("span", { class: "desk__pic" });
    c.pictures.show(box, p.path, `A photo of ${x.name}`);
    return box;
  })) : null);
}

function letter(l, press, c) {
  const done = button("Done", () => {}, {});
  press(done, () => c.rpc("desk_letter", { letter: l.id }));
  return h(
    "section",
    { class: "sticker desk__case", "aria-label": `Letter ${l.id}` },
    h("div", { class: "desk__head" }, h("b", { text: `${LETTERS[l.kind] || l.kind}, case ${l.id}` }), clock(l.at, RUSH.includes(l.kind))),
    h("p", { class: "desk__meta", text: [l.name, l.reach].filter(Boolean).join(", ") || (l.who ? l.who.name : "No name") }),
    h("blockquote", { class: "one__note", text: l.words }),
    l.kind === "child" ? h("p", { class: "sticker sticker--warn" }, icon("shield"), h("span", { text: "Find the person below. If a photo shows it, press “A child is in danger” under that photo: it is hidden at once and kept, as the law asks. Then report it at report.cybertip.org." })) : null,
    done,
  );
}

function lock(c, d, press) {
  const flip = button(d.open ? "Close Meetups for everybody" : "Open Meetups again", () => {}, { style: d.open ? "danger" : "yellow" });
  press(flip, async () => {
    if (d.open && !(await confirmSheet({ title: "Close Meetups?", body: "Nobody can plan, join or write until you open them again. Reports and letters still work.", confirmLabel: "Close them", cancelLabel: "No, go back" }))) {
      openDesk(c);
      return null;
    }
    if (!d.open) return c.rpc("desk_switch", { open: true });
    await thenDesk(c, () => c.rpc("desk_switch", { open: false }));
    return null;
  });
  return h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: "In an emergency" }), h("p", { class: "panel__text", text: d.open ? "Meetups are open." : "Meetups are closed for everybody." }), flip);
}
