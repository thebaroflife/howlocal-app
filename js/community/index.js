// Meetups: plan one at a spot in the app, or join one. This file keeps what is known about the person using the
// app and the plans near them, and hands it to the screens in this folder.
import * as ui from "../ui.js";
import { Pictures } from "./parts.js";
import { drawTab, spotPlans } from "./tab.js";
import { openMeetup } from "./one.js";
import { openPlan } from "./plan.js";

const LOOK_MS = 60000; // how often the open tab looks for changes
const NEWS_MS = 180000; // how often the number on the tab is brought up to date

export class Community {
  /**
   * `host` is the rest of the app: area(), step(), town(), city(), openSpot(place), link(query), cheer(), start().
   * `root` is the screen of the tab, `badge` the number on it.
   */
  constructor({ cloud, host, root, badge }) {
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
    this.shown = false;
    cloud.onChange(() => {
      if (!cloud.session) this.me = null;
      this.count();
    });
    if (cloud.onNews) cloud.onNews(() => this.load({ quiet: true }));
    setInterval(() => {
      if (document.hidden || !this.cloud.session) return;
      if (!this.shown) this.hello().catch(() => {});
    }, NEWS_MS);
    setInterval(() => {
      if (this.shown && !document.hidden) this.load({ quiet: true });
    }, LOOK_MS);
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
    try {
      // About a mile is close enough to sort plans by distance.
      const near = area ? { lat: Math.round(area.lat * 50) / 50, lon: Math.round(area.lon * 50) / 50 } : {};
      const [, got] = await Promise.all([this.hello(), this.rpc("meetups", { near })]);
      this.plans = got.meetups;
      this.open = got.open;
      this.trouble = null;
    } catch (err) {
      this.trouble = err;
      if (!err || !err.code) console.error(err);
    }
    if (this.shown) this.draw();
  }

  // The number on the tab: news that wasn't read, and messages that weren't.
  count() {
    const news = this.me ? this.me.news.filter((n) => !n.read).length : 0;
    const talk = this.me ? this.me.mine.reduce((sum, m) => sum + m.unread, 0) : 0;
    const all = news + talk;
    this.badge.hidden = !all;
    this.badge.textContent = all > 9 ? "9+" : String(all || "");
    this.badge.setAttribute("aria-label", all ? `${all} new` : "");
  }

  /* ---- the tab ---- */

  show() {
    if (this.shown) return;
    this.shown = true;
    this.load({ quiet: !!this.plans });
    if (this.plans) this.draw();
  }

  hide() {
    this.shown = false;
  }

  draw() {
    drawTab(this);
  }

  /* ---- the sheet: screens that go forward and back ---- */

  // Shows a screen. `key` names it, `again` draws it again when somebody comes back to it.
  sheet(content, { key, again, tone = "navy", onClose = null, label = "" } = {}) {
    if (!ui.sheetIsOpen()) this.stack = [];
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
    const last = this.stack[this.stack.length - 1];
    if (last && last.again) last.again();
    else ui.closeSheet();
  }

  close() {
    this.stack = [];
    ui.closeSheet();
  }

  /* ---- from other screens ---- */

  openMeetup(id) {
    openMeetup(this, id);
  }

  // "Plan a meetup here", on a spot.
  planAt(place) {
    openPlan(this, { place });
  }

  // What is planned at one spot, for its details. null when there is nothing.
  atSpot(placeId) {
    const here = (this.plans || []).filter((m) => m.place.id === placeId);
    return here.length ? spotPlans(this, here) : null;
  }
}
