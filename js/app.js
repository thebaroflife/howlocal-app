// Startup and screen logic: ties the store, the feed, the deck and the screens together.
import { CONFIG } from "./config.js";
import { Store } from "./store.js";
import { PlaceFeed, TileSource, SampleSource, FeedError } from "./places.js";
import { lookupZip, haversineMi, formatMiles } from "./geo.js";
import { Deck } from "./deck.js";
import { loadProfiles, nameOf } from "./profiles.js";
import { TagFeed, tagInfo, tagsNear } from "./tags.js";
import * as ui from "./ui.js";
import * as install from "./install.js";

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
};

const app = $("app");
const deck = new Deck($("deck"), {
  render: (place) => ui.renderCard(place, { tag: state.tag }),
  onSwipe,
  onTap: (place) => openDetails(place, "deck"),
});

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
      // Rounded to about a city block. It never leaves the device.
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
  return `Listings come from OpenStreetMap contributors${refreshed}.${region} Searches run on this device, and your saved and passed lists stay on it.`;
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
            ? "You haven't passed on any places yet. Places you pass on never come back."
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
    for (const id of ["btn-pass", "btn-save", "btn-info", "btn-undo"]) $(id).disabled = true;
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
  for (const id of ["btn-pass", "btn-save", "btn-info"]) $(id).disabled = !hasCards;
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

function onSwipe(place, dir) {
  if (dir === "save") store.save(place);
  else store.hide(place);
  if (state.feed) state.feed.swiped(place);
  if (tryLimit) tryLimit.count();
  state.last = { type: dir, place };
  $("btn-undo").disabled = false;
  updateCounts();
  ui.announce(dir === "save" ? `Saved ${nameOf(place)}` : `Passed on ${nameOf(place)}`);
  try {
    if (navigator.vibrate) navigator.vibrate(8);
  } catch {
    /* no haptics here */
  }
  renderDeckState();
  if (deck.length < 4) fill();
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

/* ---- details and saved ---- */

function openDetails(place, mode) {
  ui.openSheet(
    ui.renderDetails(place, {
      mode,
      onSave: () => {
        ui.closeSheet();
        if (deck.top() && deck.top().id === place.id) deck.swipe("save");
      },
      onPass: () => {
        ui.closeSheet();
        if (deck.top() && deck.top().id === place.id) deck.swipe("pass");
      },
      onRemove: () => {
        store.unsave(place.id);
        ui.closeSheet();
        ui.toast(`Removed ${nameOf(place)}`);
        updateCounts();
        renderSaved();
      },
    }),
    { tone: "paper" },
  );
}

function renderSaved() {
  const list = $("saved-list");
  const area = state.area;
  const places = store.savedList().map((p) => ({
    ...p,
    dist: area ? haversineMi(area.lat, area.lon, p.lat, p.lon) : NaN,
  }));
  $("saved-summary").textContent =
    places.length === 0 ? "" : `${places.length} ${places.length === 1 ? "place" : "places"} to try`;
  if (!places.length) {
    list.replaceChildren(
      ui.h(
        "div",
        { class: "saved-empty" },
        ui.h("p", { class: "saved-empty__title", text: "Nothing saved yet" }),
        ui.h("p", { class: "saved-empty__text", text: "Swipe right on a place you want to try and it lands here." }),
        ui.h("a", { class: "btn btn--yellow", href: "#discover", text: "Start swiping" }),
      ),
    );
    return;
  }
  list.replaceChildren(...places.map((p) => ui.renderSavedRow(p, (place) => openDetails(place, "saved"))));
}

function updateCounts() {
  const n = store.savedCount;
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
  const wantsSaved = location.hash === "#saved";
  const view = !state.area ? "start" : wantsSaved ? "saved" : "discover";
  app.dataset.view = view;
  $("view-start").hidden = view !== "start";
  $("view-swipe").hidden = view !== "discover";
  $("view-saved").hidden = view !== "saved";
  for (const [id, name] of [["tab-discover", "discover"], ["tab-saved", "saved"]]) {
    if (view === name) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
  if (view === "saved") renderSaved();
}

function init() {
  if (CONFIG.preview) {
    $("preview-note").hidden = false;
    $("start-credit").textContent = "This preview uses made-up sample listings. The live app shows real places.";
  }
  ui.bindSheetKeys();
  mountStartForm();
  updateCounts();
  if (!CONFIG.preview) install.watchInstallPrompt(window);

  $("area-chip").addEventListener("click", openSettings);
  $("btn-save").addEventListener("click", () => deck.swipe("save"));
  $("btn-pass").addEventListener("click", () => deck.swipe("pass"));
  $("btn-undo").addEventListener("click", undo);
  $("btn-info").addEventListener("click", () => deck.top() && openDetails(deck.top(), "deck"));
  window.addEventListener("hashchange", route);
  document.addEventListener("keydown", (e) => {
    if (ui.sheetIsOpen() || app.dataset.view !== "discover") return;
    if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight") deck.swipe("save");
    else if (e.key === "ArrowLeft") deck.swipe("pass");
  });

  const saved = store.settings;
  if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon) && Array.isArray(saved.kinds)) {
    setArea(saved, { persist: false });
  } else {
    route();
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
