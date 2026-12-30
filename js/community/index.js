// People in HowLocal: the Feed with reviews of spots, and Meetups. This file keeps what is known about the person using
// the app, the plans and the reviews near them, and hands it to the screens in this folder.
import * as ui from "../ui.js";
import { haversineMi } from "../geo.js";
import { Pictures } from "./parts.js";
import { onFeed } from "./words.js";
import { drawTab, spotPlans } from "./tab.js";
import { openMeetup } from "./one.js";
import { openPlan } from "./plan.js";
import { drawFeed, loadFeed, quiet } from "./feed.js";
import { forgetDrafts, openReview, openReviews, openWrite } from "./review.js";
import { block } from "./person.js";

const LOOK_MS = 60000; // how often the open tab looks for changes
const NEWS_MS = 180000; // how often the number on the tab is brought up to date

export class Community {
  /**
   * `host` is the rest of the app: area(), step(), town(), city(), openSpot(place), link(query), cheer(), start().
   * `root` is the screen of the Meetups tab and `badge` the number on it; `feed` has the same two for the Feed.
   */
  constructor({ cloud, host, root, badge, feed }) {
    this.cloud = cloud;
    this.host = host;
    this.root = root;
    this.badge = badge;
    this.pictures = new Pictures(cloud);
    this.me = null; // the backend's answer to hello()
    this.plans = null; // the plans near here
    this.open = true; // false while Meetups are switched off
    this.trouble = null; // why the plans didn't load
    this.filter = "all";
    this.draft = null; // a plan that isn't finished
    this.unsaved = null; // a new profile that isn't finished
    this.stack = []; // the screens inside the sheet, for the Back button
    this.shown = ""; // the tab somebody is looking at: "meetups", "feed" or none of the two
    this.feed = { ...feed, filter: "near", list: null, more: false, busy: false, far: false, trouble: null };
    this.drafts = null; // the reviews that aren't finished (review.js)
    this.saying = new Map(); // what somebody typed below a review and didn't send yet
    this.looks = { plans: 0, spots: 0 }; // counts the questions sent: only the newest one's answer is used
    this.spots = null; // for the cards: { spots: { id: {n, again, faces, photos} }, miles, near }. null until they are here
    cloud.onChange(() => {
      if (!cloud.session) this.me = null;
      this.count();
      if (!cloud.session) this.feed.list = null; // what only they could see goes with them
      if (this.shown === "feed") loadFeed(this, { quiet: !!this.feed.list });
    });
    if (cloud.onNews) cloud.onNews(() => this.reload());
    setInterval(() => {
      if (document.hidden || !this.cloud.session) return;
      if (this.shown !== "meetups") this.hello().then(() => this.shown && this.draw()).catch(() => {});
    }, NEWS_MS);
    setInterval(() => {
      if (document.hidden) return;
      if (this.shown === "meetups") this.load({ quiet: true });
      this.#retry();
    }, LOOK_MS);
    // An app on the home screen stays open for days. Back in it, or back online, it looks again.
    let away = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) away = Date.now();
      else if (away && Date.now() - away > LOOK_MS) this.#fresh();
    });
    globalThis.addEventListener("online", () => this.#fresh());
  }

  // What didn't load is asked for again.
  #retry() {
    this.pictures.again();
    if (!this.spots) this.loadSpots();
  }

  #fresh() {
    this.#retry();
    if (this.shown) this.reload();
  }

  get person() {
    return this.me ? this.me.person : null;
  }

  /* ---- what is known ---- */

  // Calls the backend. A person who turns out to be signed out is forgotten here too.
  async rpc(name, args) {
    try {
      return await this.cloud.rpc(name, args);
    } catch (err) {
      if (err && err.code === "sign_in") this.me = null;
      throw err;
    }
  }

  // The functions that change something answer with hello(), so everything stays up to date.
  take(me) {
    if (me && "person" in me) {
      this.me = me;
      this.open = me.open !== false;
      this.count();
    }
    return me;
  }

  async hello() {
    if (!this.cloud.session) {
      this.me = null;
      return null;
    }
    return this.take(await this.rpc("hello", { step: this.host.step() }));
  }

  async load({ quiet = false } = {}) {
    if (!quiet) this.draw();
    const area = this.host.area();
    const turn = ++this.looks.plans;
    try {
      // About a mile is close enough to sort plans by distance.
      const near = area ? { lat: Math.round(area.lat * 50) / 50, lon: Math.round(area.lon * 50) / 50 } : {};
      const [, got] = await Promise.all([this.hello(), this.rpc("meetups", { near })]);
      if (turn !== this.looks.plans) return;
      this.plans = got.meetups;
      this.open = got.open;
      this.trouble = null;
    } catch (err) {
      if (turn !== this.looks.plans) return;
      this.trouble = err;
      if (!err || !err.code) console.error(err);
    }
    if (this.shown === "meetups") this.draw();
  }

  // Somebody signs out: what they had started writing isn't for whoever uses this phone next.
  forget() {
    this.draft = null;
    this.unsaved = null;
    this.saying.clear();
    forgetDrafts(this);
  }

  // The numbers on the tabs: news that wasn't read, and messages that weren't.
  count() {
    const news = this.me ? this.me.news.filter((n) => !n.read) : [];
    const talk = this.me ? this.me.mine.reduce((sum, m) => sum + m.unread, 0) : 0;
    const put = (badge, all) => {
      badge.hidden = !all;
      badge.textContent = all > 9 ? "9+" : String(all || "");
      badge.setAttribute("aria-label", all ? `${all} new` : "");
    };
    put(this.badge, news.filter((n) => !onFeed(n)).length + talk);
    put(this.feed.badge, news.filter(onFeed).length);
  }

  /* ---- the reviews on the cards ---- */

  async loadSpots() {
    const area = this.host.area();
    if (!area) return;
    const near = { lat: Math.round(area.lat * 50) / 50, lon: Math.round(area.lon * 50) / 50 };
    const turn = ++this.looks.spots;
    try {
      const got = await this.rpc("spots_reviewed", { near });
      if (turn !== this.looks.spots) return;
      this.spots = { ...got, near };
      this.host.spotsChanged();
    } catch {
      /* the cards do without */
    }
  }

  // What people say about a spot, for its card. `n` is null while that isn't known: the numbers aren't here yet, or
  // there are so many spots that this one is behind the last of them.
  said(place) {
    const { spots, miles, near } = this.spots || {};
    if (!spots) return { n: null };
    return spots[place.id] || { n: miles === null || haversineMi(near.lat, near.lon, place.lat, place.lon) < miles ? 0 : null };
  }

  // The search moved, or somebody was blocked. What was near is looked up again, also under somebody's eyes.
  moved() {
    this.feed.list = null;
    this.plans = null;
    this.spots = null;
    this.loadSpots();
    if (this.shown === "feed") loadFeed(this);
    else if (this.shown === "meetups") this.load();
  }

  // A review was written, changed, answered or deleted: everything that shows it follows.
  changed(r) {
    const { feed } = this;
    if (r.me && this.me && this.me.reviewed) {
      if (r.dropped) delete this.me.reviewed[r.place.id];
      else this.me.reviewed[r.place.id] = r.id;
    }
    if (feed.list) {
      const at = feed.list.findIndex((x) => x.id === r.id);
      if (r.dropped || !r.feed) feed.list = feed.list.filter((x) => x.id !== r.id);
      else if (at >= 0) feed.list[at] = { ...feed.list[at], ...r };
      else if (r.me && !r.changed && ["near", "all"].includes(feed.filter)) feed.list.unshift(r);
    }
    if (this.shown === "feed") this.draw();
    this.loadSpots();
  }

  // A heart that was given in one place shows in the others.
  hearted(r) {
    const same = (this.feed.list || []).find((x) => x.id === r.id);
    if (!same || same === r) return;
    Object.assign(same, { hearts: r.hearts, hearted: r.hearted });
    if (this.shown === "feed") this.draw();
  }

  block(who) {
    block(this, who);
  }

  // Looks again at what is on the screen, and at my news.
  reload() {
    if (this.shown !== "feed") return this.load({ quiet: true });
    return Promise.all([this.hello(), loadFeed(this, { quiet: true })]).then(() => this.draw()).catch(() => {});
  }

  /* ---- the tabs ---- */

  show(tab = "meetups") {
    if (this.shown === tab) return;
    this.shown = tab;
    quiet();
    this.#retry();
    if (tab === "feed") {
      if (this.feed.list) this.draw();
      loadFeed(this, { quiet: !!this.feed.list });
      this.hello().then(() => this.draw()).catch(() => {}); // the news
      return;
    }
    this.load({ quiet: !!this.plans });
    if (this.plans) this.draw();
  }

  hide() {
    this.shown = "";
    quiet();
  }

  // A tap on the tab that is open already: to the top, and what is new.
  top() {
    const list = (this.shown === "feed" ? this.feed.root : this.root).querySelector(".meet-list");
    if (list) list.scrollTop = 0;
    this.#fresh();
  }

  draw() {
    if (this.shown === "feed") drawFeed(this);
    else if (this.shown === "meetups") drawTab(this);
  }

  /* ---- the sheet: screens that go forward and back ---- */

  // Shows a screen. `key` names it, `again` draws it again when somebody comes back to it.
  sheet(content, { key, again, tone = "navy", onClose = null, label = "" } = {}) {
    if (!ui.sheetIsOpen()) this.stack = [];
    const last = this.stack.at(-1);
    if (last) last.top = this.#scroll();
    const at = this.stack.findIndex((s) => s.key === key);
    if (at >= 0) this.stack.length = at;
    this.stack.push({ key, again });
    const back = this.stack.length > 1 ? ui.h("button", { class: "sheet__back", type: "button", "aria-label": "Back", onclick: () => this.back() }, ui.icon("left")) : null;
    const box = ui.h("div", { class: "meet-sheet" }, back, content);
    ui.openSheet(box, { tone, onClose, label, onBack: () => this.back() });
  }

  // One screen back, or out of the sheet. The arrow and the phone's own Back button both end up here.
  back() {
    this.stack.pop();
    const last = this.stack.at(-1);
    if (!last || !last.again) return ui.closeSheet();
    const { top = 0 } = last;
    last.again();
    this.#scroll(top); // where they were on it
  }

  #scroll(to) {
    const sheet = document.getElementById("sheet");
    if (to !== undefined) sheet.scrollTop = to;
    return sheet.scrollTop;
  }

  close() {
    this.stack = [];
    ui.closeSheet();
  }

  /* ---- from other screens ----
     Whoever comes from another screen starts with nothing to go back to. */

  openMeetup(id) {
    this.stack = [];
    openMeetup(this, id);
  }

  openReview(id) {
    this.stack = [];
    openReview(this, id);
  }

  openReviews(place) {
    this.stack = [];
    openReviews(this, place);
  }

  openWrite(place) {
    this.stack = [];
    openWrite(this, { place });
  }

  // "Plan a meetup here", on a spot.
  planAt(place) {
    this.stack = [];
    openPlan(this, { place });
  }

  // What is planned at one spot, for its details. null when there is nothing.
  atSpot(placeId) {
    const here = (this.plans || []).filter((m) => m.place.id === placeId);
    return here.length ? spotPlans(this, here) : null;
  }
}
