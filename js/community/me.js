// My own profile: up to three photos or a drawn face, a first name, a town and one line. Also signing out,
// the people I blocked, and deleting everything.
import { h, icon, toast, confirmSheet } from "../ui.js";
import { avatar, button, field, fill, linkButton, loading, notice, onPress, pageLink, textInput } from "./parts.js";
import { FACES, faceBack, faceSvg } from "./faces.js";
import { MAX_PHOTOS, shrink } from "./photos.js";
import { cameLine, LINES, sayError } from "./words.js";
import { levelName, reviewRow } from "./person.js";

const STATE = { waiting: "Being checked", no: "Not shown", fresh: "Not saved yet" };

/**
 * The form for a new profile (with `born`) or an existing one (`person`). Nothing about the photos counts before
 * Save: new ones wait here, and one that was taken away or put first is only marked. A new profile is kept in
 * `c.unsaved` while somebody goes back or closes the sheet, the way a plan is kept in `c.draft`.
 */
export function profileForm(c, { person = null, born = "", onDone, onYoung = null }) {
  const kept = person || (c.unsaved ||= { fresh: [], face: FACES[Math.floor(Math.random() * FACES.length)], name: "", town: c.host.city(), line: "", agreed: false });
  const has = { photos: person ? [...person.photos] : [], gone: [], fresh: person ? [] : kept.fresh, face: kept.face };
  const first = has.photos[0] ? has.photos[0].id : "";
  const says = notice();
  const photoSays = notice();
  const say = (words) => {
    says.textContent = words;
  };

  /* the photos */
  const slots = h("div", { class: "photos" });
  const file = h("input", { type: "file", accept: "image/*", multiple: true, class: "sr-only", tabindex: "-1", "aria-hidden": "true" });
  const room = () => MAX_PHOTOS - has.photos.length - has.fresh.length;
  file.addEventListener("change", async () => {
    const picked = [...file.files];
    file.value = "";
    photoSays.textContent = picked.length > room() ? "Three photos is the most." : "";
    for (const one of picked.slice(0, room())) {
      try {
        const blob = await shrink(one);
        has.fresh.push({ blob, url: URL.createObjectURL(blob) });
        drawPhotos();
      } catch (err) {
        photoSays.textContent = sayError(err);
      }
    }
  });
  const slot = (inside, { state = "", first = false, label, onDrop, onFirst = null }) =>
    h("div", { class: `photo${first ? " photo--first" : ""}` }, inside, STATE[state] ? h("span", { class: `photo__state photo__state--${state}`, text: STATE[state] }) : first ? h("span", { class: "photo__state", text: "Your circle" }) : null, h("button", { class: "photo__drop", type: "button", "aria-label": `Take away ${label}`, onclick: onDrop }, icon("close")), onFirst ? h("button", { class: "photo__first", type: "button", onclick: onFirst, text: "Make it first" }) : null);
  // After a photo is taken away or put first, its button is gone. The next thing to do gets the focus.
  const redrawPhotos = () => {
    drawPhotos();
    (slots.querySelector(".photo--add") || slots.querySelector(".photo__drop")).focus({ preventScroll: true });
  };
  const drawPhotos = () => {
    const old = has.photos.map((p, i) => {
      const box = h("span", { class: "photo__pic" });
      c.pictures.show(box, p.path, `Your photo ${i + 1}`);
      const drop = () => {
        has.gone.push(p);
        has.photos.splice(has.photos.indexOf(p), 1);
        photoSays.textContent = "";
        redrawPhotos();
      };
      const makeFirst = () => {
        has.photos = [p, ...has.photos.filter((x) => x !== p)];
        redrawPhotos();
      };
      return slot(box, { state: p.state === "ok" ? "" : p.state, first: i === 0, label: `photo ${i + 1}`, onDrop: drop, onFirst: i > 0 && p.state !== "no" ? makeFirst : null });
    });
    const fresh = has.fresh.map((p, i) =>
      slot(h("span", { class: "photo__pic" }, h("img", { src: p.url, alt: `New photo ${i + 1}` })), {
        state: "fresh",
        first: !has.photos.length && i === 0,
        label: `new photo ${i + 1}`,
        onDrop: () => {
          URL.revokeObjectURL(p.url);
          has.fresh.splice(has.fresh.indexOf(p), 1);
          redrawPhotos();
        },
      }),
    );
    const open = room();
    fill(slots, ...old, ...fresh, ...(open ? [h("button", { class: "photo photo--add", type: "button", onclick: () => file.click() }, icon("camera"), h("span", { text: old.length + fresh.length ? "Add another" : "Add a photo" }))] : []), ...Array.from({ length: Math.max(0, open - 1) }, () => h("span", { class: "photo photo--empty", "aria-hidden": "true" })));
  };
  drawPhotos();

  /* the drawn face */
  const faces = h("div", { class: "facepick", role: "radiogroup", "aria-label": "Your drawn face" });
  const drawFaces = () => {
    fill(faces, 
      ...FACES.map((id, i) => {
        const btn = h("button", { class: "facepick__one", type: "button", role: "radio", "aria-checked": String(id === has.face), "aria-label": `Face ${i + 1}`, tabindex: id === has.face ? "0" : "-1" });
        btn.style.background = faceBack(id);
        btn.innerHTML = faceSvg(id);
        const choose = (next) => {
          has.face = next;
          if (!person) kept.face = next;
          drawFaces();
          faces.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
        };
        btn.addEventListener("click", () => choose(id));
        btn.addEventListener("keydown", (e) => {
          const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!by) return;
          e.preventDefault();
          choose(FACES[(i + by + FACES.length) % FACES.length]);
        });
        return btn;
      }),
    );
  };
  drawFaces();

  /* the words */
  const name = field("First name", textInput({ value: kept.name, autocomplete: "given-name", autocapitalize: "words" }), { most: 20 });
  const town = field("Your town", textInput({ value: kept.town, autocapitalize: "words", placeholder: "Los Angeles" }), { most: 30 });
  const line = field("One line about you (optional)", textInput({ value: kept.line, placeholder: LINES[Math.floor(Math.random() * LINES.length)] }), { most: 90 });

  const agree = born ? h("input", { type: "checkbox", id: "hl-agree", checked: kept.agreed }) : null;
  if (!person) {
    for (const [key, { input }] of Object.entries({ name, town, line })) input.addEventListener("input", () => { kept[key] = input.value; });
    if (agree) agree.addEventListener("change", () => { kept.agreed = agree.checked; });
  }
  const save = button(born ? "Save my profile" : "Save", () => {}, { big: true });
  onPress(save, async () => {
    name.say("");
    if (!name.input.value.trim()) {
      name.say("What do people call you?");
      name.input.focus();
      return;
    }
    if (agree && !agree.checked) {
      say("Tick the box to agree to the house rules.");
      agree.focus();
      return;
    }
    const profile = { name: name.input.value, town: town.input.value, line: line.input.value, face: has.face, ...(born ? { born, rules: true, step: c.host.step() } : {}) };
    const answer = await c.rpc("save_profile", { profile });
    if (answer.young) {
      if (onYoung) await onYoung();
      return "stay";
    }
    c.take(answer);
    c.unsaved = null;
    // The photos: first the ones that go, which makes room, then the order, and then the new ones one by one.
    const drop = async () => {
      while (has.gone.length) {
        const [p] = has.gone;
        c.person.photos = await c.rpc("drop_photo", { photo: p.id });
        has.gone.shift();
        c.cloud.dropFiles([p.path]).catch(() => {});
      }
    };
    await drop();
    if (has.photos.length && has.photos[0].id !== first) c.person.photos = await c.rpc("first_photo", { photo: has.photos[0].id });
    let lost = 0;
    let added = 0;
    const list = [...has.fresh];
    for (const [i, one] of list.entries()) {
      if (!has.fresh.includes(one)) continue; // taken away while the others were on their way
      say(`Adding photo ${i + 1} of ${list.length}`);
      try {
        const path = await c.cloud.upload(one.blob);
        if (!has.fresh.includes(one)) {
          c.cloud.dropFiles([path]).catch(() => {});
          continue;
        }
        c.person.photos = await c.rpc("add_photo", { path });
        added += 1;
        has.fresh.splice(has.fresh.indexOf(one), 1);
        URL.revokeObjectURL(one.url);
      } catch (err) {
        lost += 1;
        if (!err || !err.code) console.error(err);
      }
    }
    await drop();
    say("");
    if (lost && person && form.isConnected) {
      // The ones that didn't make it are still here.
      has.photos = [...c.person.photos];
      drawPhotos();
      c.draw();
      photoSays.textContent = `Everything else is saved. ${lost === 1 ? "One photo" : `${lost} photos`} didn't make it. Press Save to try again.`;
      photoSays.scrollIntoView({ block: "center" });
      return null;
    }
    toast(lost ? "Saved, but not every photo made it. Add it again from your profile." : added ? "Saved. We check photos before others see them." : "Saved");
    onDone(form.isConnected);
    return "stay";
  }, say);

  const form = h(
    "div",
    { class: "profile" },
    h("div", { class: "profile__photos" }, h("p", { class: "field__title", text: "Photos of you, up to 3" }), slots, file, photoSays, h("p", { class: "field__hint", text: "Only you in them, no kids, nothing private. A person looks at each one before anybody else can see it." })),
    h("div", {}, h("p", { class: "field__title", text: "Or be one of these" }), faces, h("p", { class: "field__hint", text: "People see this face until your first photo is checked." })),
    name.node,
    town.node,
    line.node,
    agree ? h("label", { class: "tick tick--box", for: "hl-agree" }, agree, h("span", {}, "I'm 18 or older. I'll be kind, meet in public, and stick to the ", pageLink("house rules", "rules.html"), " and the ", pageLink("terms", "terms.html"), ".")) : null,
    agree ? h("p", { class: "one__small one__small--icon" }, icon("shield"), h("span", { text: "HowLocal does not check backgrounds or confirm who people are. Meet in public and trust your gut." })) : null,
    says,
    save,
  );
  return form;
}

/* ---- my profile ---- */

export function openMe(c) {
  const me = c.person;
  if (!me) return;
  const form = profileForm(c, {
    person: me,
    onDone: (open) => {
      if (open) c.close(); // somebody may be somewhere else by now
      c.draw();
    },
  });
  const out = button("Sign out", async () => {
    c.close();
    c.forget();
    await c.cloud.signOut();
    c.filter = "all";
    c.load();
  }, { style: "ghost" });
  const mine = h("div");
  if (Object.keys(c.me.reviewed || {}).length) {
    c.rpc("person", { who: me.id }).then((p) => {
      if (p.reviews.length) fill(mine, h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: p.reviewed === 1 ? "Your review" : p.reviewed > p.reviews.length ? `Your newest reviews, of ${p.reviewed}` : `Your ${p.reviewed} reviews` }), h("div", { class: "who__plans" }, p.reviews.map((r) => reviewRow(c, r)))));
    }).catch(() => {});
  }
  c.sheet(
    h(
      "div",
      { class: "panel" },
      h("h2", { class: "panel__title", id: "sheet-title", text: "Your profile" }),
      h("p", { class: "me__facts" }, h("span", { class: "chip", text: `${levelName(me.step)}` }), h("span", { class: "chip", text: cameLine(me.came) })),
      form,
      mine,
      h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: "Your account" }), h("p", { class: "panel__text", text: `Signed in as ${c.cloud.session ? c.cloud.session.email : ""}. Other people never see it.` }), h("div", { class: "me__more" }, out, button("People you blocked", () => openBlocked(c), { style: "ghost" }))),
      h("div", { class: "panel__section" }, h("h3", { class: "panel__sub", text: "Delete your account" }), h("p", { class: "panel__text", text: "This deletes your profile, photos, reviews, plans and messages for good. Your saved spots stay on this phone." }), button("Delete my account", () => dropAccount(c), { style: "danger" })),
    ),
    { key: "me", again: () => openMe(c) },
  );
}

async function openBlocked(c) {
  const list = h("div", { class: "panel" }, h("h2", { class: "panel__title", id: "sheet-title", text: "People you blocked" }), loading());
  c.sheet(list, { key: "blocked", again: () => openBlocked(c) });
  try {
    const people = await c.rpc("blocked_people");
    list.lastChild.replaceWith(
      people.length
        ? h("ul", { class: "blocked" }, people.map((p) => {
            const undo = button("Unblock", () => {}, { style: "ghost" });
            const li = h("li", {}, avatar(c, p, "s"), h("b", { text: p.name }), undo);
            onPress(undo, async () => {
              await c.rpc("unblock_person", { who: p.id });
              li.remove();
              c.load({ quiet: true });
            });
            return li;
          }))
        : h("p", { class: "panel__text", text: "Nobody. When you block somebody, you two no longer see each other." }),
    );
  } catch (err) {
    list.lastChild.replaceWith(h("p", { class: "panel__text", text: sayError(err) }));
  }
}

async function dropAccount(c) {
  const yes = await confirmSheet({ title: "Delete your account?", body: "Your profile, photos, reviews, plans and messages are gone for good. People in your plans see that they're off the next time they open HowLocal.", confirmLabel: "Delete it", cancelLabel: "Keep it" });
  if (!yes) {
    openMe(c);
    return;
  }
  try {
    // A folder is listed a hundred files at a time.
    for (let i = 0; i < 20; i++) {
      const files = await c.cloud.myFiles();
      if (files.length) await c.cloud.dropFiles(files);
      if (files.length < 100) break;
    }
    const files = await c.rpc("my_review_files");
    for (let i = 0; i < files.length; i += 100) await c.cloud.dropFiles(files.slice(i, i + 100), "reviews");
    await c.rpc("delete_account");
    await c.cloud.signOut({ gone: true });
    c.forget();
    c.me = null;
    c.filter = "all";
    toast("Your account is deleted");
    c.load();
  } catch (err) {
    toast(`Your account is still here. ${sayError(err)}`);
  }
}

export { linkButton };
