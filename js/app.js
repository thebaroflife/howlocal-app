// Startup and screen logic: ties the store, the feed, the deck and the screens together.
import { CONFIG } from "./config.js";
import { Store } from "./store.js";
import { PlaceFeed, TileSource, SampleSource, FeedError } from "./places.js";
import { lookupZip, haversineMi, formatMiles, loadData } from "./geo.js";
import { Deck } from "./deck.js";
import { loadProfiles, nameOf, profileFor } from "./profiles.js";
import { TagFeed, tagInfo, tagsNear } from "./tags.js";
import * as scene from "./scene.js";
import * as ui from "./ui.js";
import * as install from "./install.js";
import { LEVELS, levelOf, reached } from "./town.js";
import { EARLY, openCommunity } from "./community/open.js";

const $ = (id) => document.getElementById(id);
const REMEMBER_MS = 24 * 3600 * 1000; // turns on the feed's memory of areas already swiped through

const store = new Store();
const params = new URLSearchParams(location.search);
// ?try=1 is how other sites (oyom.ai) show the app: a few free swipes, then "Get the app".
const tryLimit = !CONFIG.preview && params.has("try") ? new install.TryLimit(store.storage, CONFIG.tryLimit) : null;
const source = CONFIG.dataSource === "sample" ? new SampleSource() : new TileSource({ base: CONFIG.placesPath });

const state = {
  area: null, // { zip, lat, lon, city, state, radius, kinds }
  tag: "", // the list that is open (tags.js), "" for the main deck
  feed: null,
  aside: null, // the main deck while a list is open: { feed, places }
  last: null, // the most recent swipe, for undo
  town: store.storage.get("hl.townView") === "list" ? "list" : "street", // how the Saved screen shows it
};

const app = $("app");
const deck = new Deck($("deck"), {
  render: (place) => ui.renderCard(place, { tag: state.tag, hint: store.storage.get("hl.flipped") !== 1, said: saidAbout(place) }),
  onSwipe,
  onTap: tapCard,
  onLift: (place) => openDetails(place, "deck"),
  onChange: () => deck.warm(),
});

// A tap on the picture shows the next one (on its left side, the one before). A tap anywhere else on the
// card opens the details.
function tapCard(place, { event, node }) {
  // A mouse stays tied to the card while it is pressed, so its click names the card: look up what is under it.
  const point = document.elementFromPoint(event.clientX, event.clientY);
  const under = point && node.contains(point) ? point : event.target;
  if (under.closest(".card__said")) {
    community.load().then((c) => c && c.openReviews(place));
    return;
  }
  const media = under.closest(".card__media");
  if (media && node.contains(media) && node.flip) {
    const box = media.getBoundingClientRect();
    if (node.flip(event.clientX - box.left < box.width * 0.38 ? -1 : 1)) {
      if (store.storage.get("hl.flipped") !== 1) store.storage.set("hl.flipped", 1);
      for (const card of deck.root.querySelectorAll(".card--hint")) card.classList.remove("card--hint"); // said once
      return;
    }
  }
  openDetails(place, "deck");
}

/* ---- search area ---- */

function areaName(area) {
  return area.zip || "Near me";
}

function setArea(area, { persist = true } = {}) {
  state.area = area;
  state.last = null;
  if (persist) store.setSettings(area);
  $("area-chip").hidden = false;
  $("area-chip-zip").textContent = areaName(area);
  $("area-chip-radius").textContent = `${area.radius} mi`;
  $("area-chip").setAttribute("aria-label", `Search area: ${areaName(area)}, within ${area.radius} miles. Change`);
  $("btn-undo").disabled = true;
  // A list stays open when the search changes, as long as it has a spot within reach of the new one.
  if (state.tag && !listsInReach().some((tag) => tag.id === state.tag)) state.tag = "";
  state.aside = null;
  state.feed = newFeed();
  deck.clear();
  community.moved();
  showLists();
  route();
  fill();
}

function newFeed() {
  const { area, tag } = state;
  const search = {
    source,
    store,
    center: { lat: area.lat, lon: area.lon, city: area.city || "" },
    radiusMi: area.radius,
    kinds: area.kinds,
  };
  return tag ? new TagFeed({ ...search, tag, maxMi: CONFIG.maxRadiusMi }) : new PlaceFeed({ ...search, cacheMs: REMEMBER_MS });
}

/* ---- the lists above the deck: Trending, New Spots, Hidden Gems, Known For, HowLocal Are You? ---- */

// The lists with a checked spot no farther away than the widest search goes. The others are left off
// the row: they could only lead to an empty deck.
function listsInReach() {
  return state.area ? tagsNear(state.area, CONFIG.maxRadiusMi) : [];
}

function showLists() {
  ui.tagRow($("tags"), listsInReach(), state.tag, openList);
}

// Opens a list, or the main deck again ("").
function openList(tag) {
  if (!state.area || tag === state.tag) return;
  // The main deck is put aside, not thrown away: "All" brings back the very cards that were there.
  if (!state.tag) state.aside = { feed: state.feed, places: [...deck.items] };
  state.tag = tag;
  state.last = null;
  $("btn-undo").disabled = true;
  deck.clear();
  if (!tag && state.aside) {
    const { feed, places } = state.aside;
    state.aside = null;
    state.feed = feed;
    deal(feed, places);
  } else {
    state.feed = newFeed();
  }
  showLists();
  ui.announce(tag ? `${tagInfo(tag).label}. ${tagInfo(tag).about}` : "All spots");
  renderDeckState();
  if (deck.length < 4) fill();
}

// Adds cards to the deck, except any that were swiped on a list after this feed picked them.
function deal(feed, places) {
  const fresh = [];
  for (const place of places) {
    if (store.isSeen(place)) feed.swiped(place);
    else fresh.push(place);
  }
  if (fresh.length) deck.append(fresh);
}

// The listings only cover part of the map. Returns a message if nothing is listed near a point, else "".
// `zip` is the ZIP that was typed, or "" when the point came from the device's location.
async function outsideCoverage(lat, lon, radius, zip) {
  if (typeof source.covers !== "function") return "";
  try {
    if (await source.covers(lat, lon, radius)) return "";
  } catch {
    return "The listings didn't load. Check your connection and try again.";
  }
  if (!source.inRegion(lat, lon)) {
    const region = (source.index && source.index.region) || "a limited area";
    return `HowLocal covers ${region} for now, and ${zip ? "that ZIP is" : "you're"} outside it.`;
  }
  const span = `${radius} ${radius === 1 ? "mile" : "miles"}`;
  return `Nothing is listed within ${span} of ${zip ? "that ZIP" : "you"} yet. Try a wider distance.`;
}

// Checks the form, looks the ZIP up, and switches to the new area.
async function submitArea(values, form, { close = false } = {}) {
  if (!/^\d{5}$/.test(values.zip)) {
    form.setMessage("Enter a 5-digit ZIP code.");
    return;
  }
  form.setBusy(true);
  try {
    const hit = await lookupZip(values.zip);
    if (!hit) {
      form.setMessage("That ZIP code isn't in our list. Check the number and try again.");
      return;
    }
    const outside = await outsideCoverage(hit.lat, hit.lon, values.radius, values.zip);
    if (outside) {
      form.setMessage(outside);
      return;
    }
    if (close) ui.closeSheet();
    setArea({ ...hit, radius: values.radius, kinds: values.kinds });
    if (location.hash === "#saved") location.hash = "#discover";
  } catch (err) {
    form.setMessage(
      err && err.code === "not-bundled"
        ? "This preview only knows ZIP codes that start with 9. The live app covers every US ZIP."
        : "The ZIP list didn't load. Check your connection and try again.",
    );
  } finally {
    form.setBusy(false);
  }
}

function locateArea(values, form, { close = false } = {}) {
  if (!navigator.geolocation) {
    form.setMessage("This browser can't share a location. Enter a ZIP code instead.");
    return;
  }
  form.setBusy(true);
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      // Rounded to about a city block, and kept on this phone. Meetups get it rounded to about a mile, to sort by distance.
      const lat = Math.round(pos.coords.latitude * 1000) / 1000;
      const lon = Math.round(pos.coords.longitude * 1000) / 1000;
      const outside = await outsideCoverage(lat, lon, values.radius, "");
      form.setBusy(false);
      if (outside) {
        form.setMessage(outside);
        return;
      }
      if (close) ui.closeSheet();
      setArea({ zip: "", lat, lon, city: "", state: "", radius: values.radius, kinds: values.kinds });
      if (location.hash === "#saved") location.hash = "#discover";
    },
    () => {
      form.setBusy(false);
      form.setMessage("Location is off or blocked for this site. Enter a ZIP code instead.");
    },
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
  );
}

function formValues() {
  const a = state.area;
  return {
    zip: a ? a.zip : CONFIG.exampleZip || "",
    radius: a ? a.radius : CONFIG.defaultRadiusMi,
    kinds: a ? a.kinds : ["food", "shop"],
  };
}

function mountStartForm() {
  $("start-form").replaceChildren(
    ui.areaForm({
      prefix: "start",
      values: formValues(),
      submitLabel: "Start swiping",
      maxRadius: CONFIG.maxRadiusMi,
      allowLocate: CONFIG.allowGeolocation,
      showKinds: false, // first run stays short; the food and shops filter lives in the search sheet
      onSubmit: (values, form) => submitArea(values, form),
      onLocate: (values, form) => locateArea(values, form),
    }),
  );
}

function aboutText() {
  if (CONFIG.preview) {
    return "This is a preview with made-up sample listings. The live app shows real independent shops and restaurants.";
  }
  const info = source.index;
  let refreshed = "";
  if (info && info.generated) {
    const day = new Date(`${info.generated}T12:00:00`);
    if (!Number.isNaN(day.getTime())) {
      refreshed = `, last refreshed ${day.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
    }
  }
  const region = info && info.region ? ` HowLocal covers ${info.region} for now.` : "";
  return `Listings come from OpenStreetMap contributors${refreshed}.${region} Searches run on this device, and your saved and passed lists stay on it.${community.on ? " Reviews and meetups are looked up with your area, rounded to about a mile." : ""}`;
}

function openSettings() {
  const hiddenCount = store.hiddenCount;
  const content = ui.h(
    "div",
    { class: "panel" },
    ui.h("h2", { class: "panel__title", id: "sheet-title", text: "Search area" }),
    ui.areaForm({
      prefix: "area",
      values: formValues(),
      submitLabel: "Update search",
      maxRadius: CONFIG.maxRadiusMi,
      allowLocate: CONFIG.allowGeolocation,
      onSubmit: (values, form) => submitArea(values, form, { close: true }),
      onLocate: (values, form) => locateArea(values, form, { close: true }),
    }),
    ui.h(
      "div",
      { class: "panel__section" },
      ui.h("h3", { class: "panel__sub", text: "Passed places" }),
      ui.h("p", {
        class: "panel__text",
        text:
          hiddenCount === 0
            ? "You haven't passed on any places yet. The ones you do stay hidden until you bring them back here."
            : `You've passed on ${hiddenCount} ${hiddenCount === 1 ? "place" : "places"}. They stay hidden unless you bring them back.`,
      }),
      hiddenCount
        ? ui.h("button", { class: "btn btn--ghost", type: "button", onclick: resetHidden, text: "Bring back passed places" })
        : null,
    ),
    !CONFIG.preview && !install.isInstalled()
      ? ui.h(
          "div",
          { class: "panel__section" },
          ui.h("h3", { class: "panel__sub", text: "Get the app" }),
          ui.h("p", { class: "panel__text", text: "Put HowLocal on your home screen. It's free and opens like any other app." }),
          ui.h("button", { class: "btn btn--ghost", type: "button", onclick: openGetApp, text: "Get HowLocal on your phone" }),
        )
      : null,
    CONFIG.support && CONFIG.support.url
      ? ui.h(
          "div",
          { class: "panel__section" },
          ui.h("h3", { class: "panel__sub", text: "Support HowLocal" }),
          ui.h("p", {
            class: "panel__text",
            text: "HowLocal is free, with no ads. If it helped you find a spot, a small tip keeps it running and keeps local businesses in the spotlight.",
          }),
          ui.h("a", {
            class: "btn btn--yellow",
            href: CONFIG.support.url,
            target: "_blank",
            rel: "noopener noreferrer",
            text: CONFIG.support.label || "Leave a tip",
          }),
        )
      : null,
    ui.h(
      "div",
      { class: "panel__section" },
      ui.h("h3", { class: "panel__sub", text: "About" }),
      ui.h("p", { class: "panel__text", text: aboutText() }),
      ui.h(
        "p",
        { class: "panel__text" },
        "Built by ",
        ui.h("a", { href: "https://oyom.ai/", target: "_blank", rel: "noopener", text: "OYO" }),
        ", on his own.",
      ),
      ui.h("p", { class: "panel__text panel__text--quiet", text: `HowLocal ${CONFIG.version}` }),
    ),
  );
  ui.openSheet(content);
}

async function resetHidden() {
  const count = store.hiddenCount;
  const yes = await ui.confirmSheet({
    title: "Bring back passed places?",
    body: `${count} ${count === 1 ? "place" : "places"} you passed on will show up in your deck again.`,
    confirmLabel: "Bring them back",
  });
  if (!yes) return;
  store.resetHidden();
  store.clearCache();
  ui.toast("Passed places are back in the deck");
  if (state.area) setArea(state.area, { persist: false });
}

/* ---- the deck ---- */

async function fill() {
  const feed = state.feed;
  if (!feed || feed.filling) return;
  if (tryLimit && tryLimit.reached) {
    renderDeckState();
    return;
  }
  feed.filling = true;
  feed.error = null;
  renderDeckState();
  try {
    // Cards show what a spot is known for, so the checked profiles come first. This never fails,
    // and a slow connection can't hold the deck for long: cards dealt without them are plain listings.
    await Promise.race([loadProfiles(), new Promise((done) => setTimeout(done, 2500))]);
    if (feed !== state.feed) return;
    showLists();
    for (let round = 0; round < 8; round++) {
      const { places, done, stalled } = await feed.take(10);
      feed.finished = done;
      feed.paused = stalled;
      if (feed !== state.feed) {
        // The search changed while this was loading. If only a list was opened, the main deck comes
        // back later, and these cards with it.
        if (state.aside && state.aside.feed === feed) state.aside.places.push(...places);
        return;
      }
      deal(feed, places);
      if (done && feed.findBeyond) {
        // The end of a list says how far the next spot is. The cards can be swiped meanwhile.
        if (deck.length) renderDeckState();
        await feed.findBeyond();
        if (feed !== state.feed) return;
      }
      if (deck.length >= 4 || done || stalled) break;
    }
  } catch (err) {
    feed.error = err instanceof FeedError ? err.kind : "network";
    feed.errorDetail = err instanceof FeedError ? err.detail : String((err && err.message) || "");
  } finally {
    feed.filling = false;
    if (feed === state.feed) renderDeckState();
  }
}

function renderDeckState() {
  const feed = state.feed;
  const box = $("deck-state");
  showTryCount();
  if (tryLimit && tryLimit.reached && feed) {
    if (deck.length) deck.clear();
    for (const id of ["btn-pass", "btn-been", "btn-save", "btn-info", "btn-undo"]) $(id).disabled = true;
    box.replaceChildren(
      ui.deckMessage({
        title: "Keep swiping in the app",
        text: `That was your ${CONFIG.tryLimit} free swipes. Get HowLocal on your phone to keep going. It's free.`,
        note: "Built by OYO, on his own.",
        actions: [["Get the app", openGetApp, "yellow"]],
      }),
    );
    box.hidden = false;
    return;
  }
  const hasCards = deck.length > 0;
  for (const id of ["btn-pass", "btn-been", "btn-save", "btn-info"]) $(id).disabled = !hasCards;
  if (hasCards || !feed) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  const area = state.area;
  const span = `${area.radius} ${area.radius === 1 ? "mile" : "miles"}`;
  let message;
  if (feed.filling) {
    message = { title: "Finding local spots", text: `Looking within ${span} of ${area.zip || "you"}.`, busy: true };
  } else if (feed.error) {
    message = {
      title: "Places didn't load",
      text: "Check your connection and try again.",
      note: feed.errorDetail ? `Details: ${feed.errorDetail}` : "",
      actions: [["Try again", () => fill(), "yellow"]],
    };
  } else if (feed.finished && state.tag) {
    message = listEnd(feed, area, span);
  } else if (feed.finished) {
    const wider = Math.min(CONFIG.maxRadiusMi, Math.max(area.radius + 1, area.radius * 2));
    const canWiden = area.radius < CONFIG.maxRadiusMi;
    const next = canWiden ? "Widen your search to see more." : "Try a different ZIP code.";
    message = {
      // A search that found nothing at all reads differently from a deck that was swiped to the end.
      title: feed.bare ? `No spots listed within ${span} yet` : `That's everything within ${span}`,
      text: feed.bare
        ? `The map has no independent shops or restaurants listed this close. ${next}`
        : `You've swiped through every spot we found. ${next}`,
      actions: [
        canWiden ? [`Widen to ${wider} miles`, () => setArea({ ...area, radius: wider }), "yellow"] : null,
        ["Change search", openSettings],
      ].filter(Boolean),
    };
  } else {
    // Several searches in a row turned up nothing new.
    message = {
      title: "Nothing new close by",
      text: "Everything nearby is already saved or passed. Keep looking farther out, or change your search.",
      actions: [
        ["Keep looking", () => { feed.resume(); feed.paused = false; fill(); }, "yellow"],
        ["Change search", openSettings],
      ],
    };
  }
  box.replaceChildren(ui.deckMessage(message));
  box.hidden = false;
}

// What to say when a list has nothing (more) to show within the search radius.
function listEnd(feed, area, span) {
  const { plural } = tagInfo(state.tag);
  const next = feed.beyond;
  const wider = next ? Math.min(CONFIG.maxRadiusMi, Math.max(area.radius + 1, Math.ceil(next))) : 0;
  const only = area.kinds.length === 1 ? ` Your search shows only ${area.kinds[0] === "shop" ? "shops" : "food & drink"} right now.` : "";
  return {
    title: feed.bare ? `No ${plural} within ${span}` : `That's all the ${plural} within ${span}`,
    text: `${next ? `The next one is ${formatMiles(next)} away.` : "New ones are added as we check them."}${only}`,
    actions: [
      next ? [`Widen to ${wider} miles`, () => setArea({ ...area, radius: wider }), "yellow"] : null,
      ["Show all spots", () => openList(""), next ? "ghost" : "yellow"],
    ].filter(Boolean),
  };
}

const SAID = { save: "Saved", been: "Been to", pass: "Passed on" };

function onSwipe(place, dir) {
  const before = store.beenCount;
  if (dir === "save") store.save(place);
  else if (dir === "been") store.markBeen(place);
  else store.hide(place);
  if (state.feed) state.feed.swiped(place);
  if (tryLimit) tryLimit.count();
  state.last = { type: dir, place };
  $("btn-undo").disabled = false;
  updateCounts();
  ui.announce(`${SAID[dir]} ${nameOf(place)}`);
  scene.drive();
  if (dir !== "pass") scene.fly(dir);
  if (dir === "been") {
    if (!cheer(before)) askHow(place);
  }
  try {
    if (navigator.vibrate) navigator.vibrate(dir === "pass" ? 8 : 14);
  } catch {
    /* no haptics here */
  }
  renderDeckState();
  if (deck.length < 4) fill();
}

// A new level on "How local are you?". Says whether there was one.
function cheer(before) {
  const level = reached(before, store.beenCount);
  if (!level) return false;
  scene.confetti();
  ui.toast(`How local are you? ${level}`);
  ui.announce(`New level: ${level}`);
  return true;
}

// Somebody has been to a spot: a good moment to say how it was. Not when a new level was reached: then that is what the app says.
function askHow(place) {
  const c = community.current;
  if (!c || !isListed(place) || (c.me && c.me.reviewed && c.me.reviewed[place.id])) return;
  ui.toast(`You've been to ${nameOf(place)}`, { label: "Say how it was", onTap: () => c.openWrite(place) });
}

function undo() {
  const action = state.last;
  if (!action) return;
  store.undo(action);
  if (state.feed) state.feed.unswiped(action.place);
  state.last = null;
  $("btn-undo").disabled = true;
  deck.unshift(action.place);
  updateCounts();
  renderDeckState();
  ui.announce(`Brought back ${nameOf(action.place)}`);
}

// A spot that was changed somewhere else (its details, My town) has moved on: Undo may not bring back the
// swipe from before that.
function forgetUndo(id) {
  if (!state.last || state.last.place.id !== id) return;
  state.last = null;
  $("btn-undo").disabled = true;
}

/* ---- details and saved ---- */

function openDetails(place, mode) {
  const isTop = () => deck.top() && deck.top().id === place.id;
  const canMeet = community.current && isListed(place);
  ui.openSheet(
    ui.renderDetails(place, {
      mode,
      isBeen: store.been.has(place.id),
      onShare: () => share(place),
      onMeet: canMeet ? () => community.current.planAt(place) : null,
      meetups: canMeet ? community.current.atSpot(place.id) : null,
      said: saidAbout(place),
      onReviews: canMeet ? () => community.current.openReviews(place) : null,
      onSave: () => {
        ui.closeSheet();
        if (isTop()) deck.swipe("save");
        else keep(place, "save");
      },
      onPass: () => {
        ui.closeSheet();
        if (isTop()) deck.swipe("pass");
      },
      onBeen: () => {
        ui.closeSheet();
        if (mode === "deck" && isTop()) deck.swipe("been");
        else if (store.been.has(place.id)) {
          store.unmarkBeen(place.id);
          forgetUndo(place.id);
          ui.toast(`${nameOf(place)} is back on your list to try`);
          updateCounts();
          renderSaved();
          focusSpot(place.id);
        } else keep(place, "been");
      },
      onRemove: () => {
        store.unsave(place.id);
        forgetUndo(place.id);
        ui.closeSheet();
        ui.toast(`Removed ${nameOf(place)}`);
        updateCounts();
        renderSaved();
        focusSpot(place.id);
      },
    }),
    { tone: "paper" },
  );
}

// Reviews and meetups are for spots that come from the listings: the backend looks each one up there.
const isListed = (place) => !!place.sample || /^[nwre]\d+$/.test(place.id);

// What people say about a spot: { n, again, faces, photos }. Null when there are no reviews in this app.
function saidAbout(place) {
  if (!community.on || !isListed(place)) return null;
  const c = community.current;
  return { n: null, again: 0, faces: [], photos: [], ...(c && c.said(place)), link: (path) => c.pictures.link(path, "reviews") };
}

// Saves a spot, or marks it as visited, from somewhere other than the top of the deck.
function keep(place, how, { quiet = false } = {}) {
  const before = store.beenCount;
  if (how === "been") store.markBeen(place);
  else store.save(place);
  forgetUndo(place.id);
  if (state.feed) state.feed.swiped(place);
  deck.drop(place.id);
  updateCounts();
  if (how === "been") {
    if (!cheer(before)) askHow(place);
  } else if (!quiet) ui.toast(`${nameOf(place)} is in your town`);
  if (app.dataset.view === "saved") {
    renderSaved();
    focusSpot(place.id);
  }
  if (state.feed) {
    renderDeckState();
    if (deck.length < 4) fill();
  }
}

// Sends a friend a link that opens this spot in the app.
async function share(place) {
  const profile = profileFor(place);
  const name = nameOf(place, profile);
  const url = appLink(new URLSearchParams({ spot: place.id, at: `${place.lat.toFixed(5)},${place.lon.toFixed(5)}` }).toString());
  // The line is quoted as it stands: "nancy Silverton's pizza" would be wrong.
  const text = `${name}. ${profile && profile.known ? `Known for: ${profile.known}. ` : ""}Found on HowLocal.`;
  // Shown inside another site's page the app may not share or copy. Then the link itself is there to take.
  if (navigator.share) {
    try {
      await navigator.share({ title: name, text, url });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return; // they changed their mind
    }
  }
  if (await ui.copyText(`${text} ${url}`)) ui.toast("Link copied");
  else ui.showLink(url);
}

// ?spot=<listing id>&at=<lat,lon> opens one spot: a friend shared it.
async function openShared() {
  const id = params.get("spot");
  const [lat, lon] = (params.get("at") || "").split(",").map(Number);
  if (!id || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return; // not a place on this planet
  history.replaceState(null, "", appLink() + location.hash);
  await openSpot({ id, lat, lon });
}

function renderSaved() {
  const list = $("saved-list");
  const area = state.area;
  const places = store.townList().map((p) => ({
    ...p,
    dist: area ? haversineMi(area.lat, area.lon, p.lat, p.lon) : NaN,
  }));
  const street = state.town === "street";
  $("saved-summary").textContent = places.length === 0 ? "" : `${places.length} ${places.length === 1 ? "spot" : "spots"}`;
  $("town-score").replaceChildren(ui.renderScore(store.beenCount, store.savedCount));
  $("town-view").hidden = !places.length;
  for (const btn of $("town-view").children) btn.setAttribute("aria-pressed", String(btn.dataset.town === state.town));
  list.className = street && places.length ? "streets" : "";
  if (!places.length) {
    list.replaceChildren(
      ui.h(
        "div",
        { class: "saved-empty" },
        ui.renderFreeLot(),
        ui.h("p", { class: "saved-empty__title", text: "Your town is empty" }),
        ui.h("p", { class: "saved-empty__text", text: "Swipe right on a spot you want to try and it opens its doors here. Been there already? Tap the flag." }),
        ui.h("a", { class: "btn btn--yellow", href: "#discover", text: "Start swiping" }),
      ),
    );
    return;
  }
  const open = (place) => openDetails(place, "saved");
  list.replaceChildren(...(street ? [...places.map((p) => ui.renderLot(p, open)), ui.renderFreeLot()] : places.map((p) => ui.renderSavedRow(p, open))));
}

// My town was drawn again: puts the keyboard back on the spot it was on, or on the heading when that one is gone.
function focusSpot(id) {
  const spot = [...$("saved-list").querySelectorAll("[data-spot]")].find((el) => el.dataset.spot === id);
  (spot || $("saved-title")).focus({ preventScroll: true });
}

function showTown(how) {
  state.town = how;
  store.storage.set("hl.townView", how);
  renderSaved();
}

function updateCounts() {
  const n = store.townCount;
  const badge = $("saved-count");
  badge.textContent = n ? String(n) : "";
  badge.hidden = !n;
}

/* ---- getting the app ---- */

// The app's own address, outside any other site, with an optional query.
function appLink(query = "") {
  const url = new URL("./", location.href);
  url.search = query;
  return url.href;
}

function openGetApp() {
  // Inside another site's page the phone can't install the app, so open it on its own first.
  if (tryLimit && install.isFramed()) {
    window.open(appLink("get=1"), "_blank", "noopener");
    return;
  }
  ui.openSheet(
    ui.getAppPanel({
      platform: install.platformOf(navigator),
      canPrompt: install.canPromptInstall(),
      stores: CONFIG.stores || {},
      link: appLink(),
      onInstall: async () => {
        if (await install.promptInstall()) ui.closeSheet();
      },
    }),
  );
}

// In try mode, a line above the deck counts the free swipes left.
function showTryCount() {
  if (!tryLimit) return;
  const note = $("preview-note");
  const left = tryLimit.left;
  note.hidden = left === 0;
  note.classList.add("preview-note--try");
  note.textContent = `${left} free ${left === 1 ? "swipe" : "swipes"} left`;
}

/* ---- screens ---- */

function route() {
  const wants = { "#saved": "saved", "#meetups": community.on ? "meetups" : "discover", "#feed": community.on ? "feed" : "discover" }[location.hash] || "discover";
  const view = state.area ? wants : "start";
  app.dataset.view = view;
  $("view-start").hidden = view !== "start";
  $("view-swipe").hidden = view !== "discover";
  $("view-saved").hidden = view !== "saved";
  // An older page can still be in the phone's memory right after an update: it has no such parts yet.
  if ($("view-meetups")) $("view-meetups").hidden = view !== "meetups";
  if ($("view-feed")) $("view-feed").hidden = view !== "feed";
  for (const [id, name] of [["tab-discover", "discover"], ["tab-feed", "feed"], ["tab-meetups", "meetups"], ["tab-saved", "saved"]]) {
    if (!$(id)) continue;
    if (view === name) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
  if (view === "saved") renderSaved();
  if (view === "meetups" || view === "feed") community.show(view);
  else community.hide();
}

/* ---- the Feed and meetups ---- */

// Everything about people lives in js/community. It is loaded the first time it is needed, so swiping starts as
// fast as before, and an app without a backend never loads it.
// ?early=1 shows the Feed and Meetups on this phone before they open to everybody, ?early=0 hides them here again.
if (params.has("early") && !CONFIG.preview) {
  if (params.get("early") === "0") store.storage.remove(EARLY);
  else store.storage.set(EARLY, true);
  history.replaceState(null, "", appLink() + location.hash);
}

const community = openCommunity({
  config: tryLimit ? null : CONFIG.community,
  storage: store.storage,
  meetups: { root: $("view-meetups"), tab: $("tab-meetups"), badge: $("meetups-count") },
  feed: { root: $("view-feed"), tab: $("tab-feed"), badge: $("feed-count") },
  host: {
    storage: store.storage,
    area: () => state.area,
    city: () => (state.area && state.area.city) || "",
    step: () => levelOf(store.beenCount).step,
    level: (step) => (LEVELS[step] || LEVELS[0]).name,
    has: (id) => (store.been.has(id) ? "been" : store.saved.has(id) ? "saved" : ""),
    save: saveFrom,
    spotsChanged: () => deck.each((place, card) => card.said(saidAbout(place))),
    town: () => store.townList(),
    link: (query) => appLink(new URLSearchParams(query).toString()),
    cheer: () => scene.confetti(),
    start: () => {
      location.hash = "#discover";
    },
    findSpot,
    find: findByName,
    openSpot,
  },
});

// The listing of a spot that is known only by its id and where it is.
async function findSpot({ id, lat, lon }) {
  const near = await source.fetchCell(lat, lon, 300, ["food", "shop"], state.area || { lat, lon });
  return near.find((p) => p.id === id) || null;
}

// Spots with a name, for a review or a plan: the best fit first, then the nearest.
async function findByName(words) {
  const { area } = state;
  if (!area) return [];
  const [{ findNamed, pickNamed }] = await Promise.all([import("./find.js"), loadProfiles()]);
  if (CONFIG.dataSource === "sample") return pickNamed(await source.fetchCell(area.lat, area.lon, 0, [], area), words, area, { miles: Infinity, nameOf });
  return findNamed(words, area, { load: (file) => loadData(`${CONFIG.namesPath}/${file}`), nameOf });
}

// Saves a spot somebody read about on the Feed. True when it is in the town now.
async function saveFrom({ id, lat, lon }) {
  const place = await findSpot({ id, lat, lon }).catch(() => null);
  if (!place) {
    ui.toast("That spot didn't load. Check your connection.");
    return false;
  }
  keep(place, "save", { quiet: true });
  return true;
}

async function openSpot({ id, lat, lon }) {
  try {
    const [place] = await Promise.all([findSpot({ id, lat, lon }), loadProfiles()]);
    if (!place) {
      ui.toast("That spot isn't listed any more");
      return;
    }
    if (state.area) place.dist = haversineMi(state.area.lat, state.area.lon, place.lat, place.lon);
    openDetails(place, store.saved.has(id) || store.been.has(id) ? "saved" : "shared");
  } catch {
    ui.toast("That spot didn't load. Check your connection.");
  }
}

function init() {
  if (CONFIG.preview) {
    $("preview-note").hidden = false;
    $("start-credit").textContent = "This preview uses made-up sample listings. The live app shows real places.";
  }
  scene.start(params.get("sky"));
  ui.bindSheetKeys();
  mountStartForm();
  updateCounts();
  if (!CONFIG.preview) install.watchInstallPrompt(window);

  $("area-chip").addEventListener("click", openSettings);
  $("btn-save").addEventListener("click", () => deck.swipe("save"));
  $("btn-pass").addEventListener("click", () => deck.swipe("pass"));
  $("btn-been").addEventListener("click", () => deck.swipe("been"));
  for (const btn of $("town-view").children) btn.addEventListener("click", () => showTown(btn.dataset.town));
  $("btn-undo").addEventListener("click", undo);
  $("btn-info").addEventListener("click", () => deck.top() && openDetails(deck.top(), "deck"));
  window.addEventListener("hashchange", () => {
    // The phone's own way back leads to another tab: what was open above this one goes with it.
    if (ui.sheetIsOpen() && ui.sheetFrom() !== location.hash) ui.closeSheet();
    route();
  });
  for (const id of ["tab-feed", "tab-meetups"]) $(id)?.addEventListener("click", () => $(id).getAttribute("aria-current") && community.current?.top());
  document.addEventListener("keydown", (e) => {
    if (ui.sheetIsOpen() || app.dataset.view !== "discover") return;
    if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight") deck.swipe("save");
    else if (e.key === "ArrowLeft") deck.swipe("pass");
    else if (e.key === "ArrowUp" && deck.top()) openDetails(deck.top(), "deck");
  });

  const saved = store.settings;
  if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon) && Array.isArray(saved.kinds)) {
    setArea(saved, { persist: false });
  } else {
    route();
  }

  if (params.has("early") && !CONFIG.preview) ui.toast(params.get("early") === "0" ? "The Feed and Meetups are hidden on this phone again" : community.on ? "You're in early: the Feed and Meetups are at the bottom" : "The Feed and Meetups aren't connected yet");

  if (params.has("spot") && !CONFIG.preview) openShared();

  // ?meetup=<id>: somebody was invited to one.
  if (params.has("meetup") && community.on) {
    const id = params.get("meetup");
    const opened = () => history.replaceState(null, "", appLink() + location.hash);
    if (!/^[0-9a-f-]{36}$/.test(id)) opened();
    else {
      community.load().then((c) => {
        opened();
        if (c) c.openMeetup(id);
      }).catch(() => ui.toast("This invite needs a connection. Check yours and open it again.")); // its address stays
    }
  }

  if (!store.persistent) ui.toast("This browser won't keep your lists after you close the tab");

  // ?get=1 opens the "Get the app" steps (oyom.ai and the try screen link here).
  if (params.has("get") && !CONFIG.preview) {
    history.replaceState(null, "", appLink() + location.hash);
    openGetApp();
  }

  // Lets the app open without a connection once it's on the home screen.
  if (CONFIG.offline && !tryLimit && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* the app works the same without it, just not offline */
    });
  }

  // Fetch the hand-checked profiles early, so the first cards can say what a spot is known for and
  // the lists above the deck are there from the start.
  loadProfiles().then(() => {
    showLists();
    if (app.dataset.view === "saved") renderSaved();
  });

  // Say on the start screen what area the listings cover (this also warms up the listings index).
  if (!CONFIG.preview && typeof source.ready === "function") {
    source
      .ready()
      .then((info) => {
        if (info.region) $("start-credit").textContent = `Covers ${info.region} for now. Listings come from OpenStreetMap contributors.`;
      })
      .catch(() => {
        /* the deck reports loading problems when a search starts */
      });
  }
}

init();
