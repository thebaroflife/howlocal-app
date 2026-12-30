// A phone-size browser for the screen tests, and what every screen has to get right on it.
import puppeteer from "puppeteer-core";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shots = join(root, "tests", "screens");
mkdirSync(shots, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const score = { bad: 0, good: 0 };
export function check(name, ok, detail = "") {
  if (ok) score.good += 1;
  else score.bad += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `  (${detail})`}`);
}

export const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars"] });
export const problems = [];
export const outside = [];

/** `view`: the tab this test is about. `name`: how its pictures start. */
// The app with another backend in its settings: '{ url: "…", key: "…" }'.
export const backend = (to) => (text) => {
  const was = /community: \{[^}]*\}/;
  if (!was.test(text)) throw new Error("js/config.js looks different now");
  return text.replace(was, `community: ${to}`);
};

export async function phone({ config = null, quiet = null, view = "#view-meetups", name: kind = "meet" } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" });
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = req.url();
    if (config && url.endsWith("/js/config.js")) return req.respond({ contentType: "text/javascript", body: config(readFileSync(join(root, "js", "config.js"), "utf8")) });
    if (go.block && go.block.test(url)) return req.abort();
    if (/^(data|blob):/.test(url) || /^http:\/\/127\.0\.0\.1:[89]12\d\//.test(url)) return req.continue();
    outside.push(url);
    return req.abort();
  });
  page.on("pageerror", (err) => problems.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/status of 404/.test(msg.text()) && !(quiet && quiet.test(msg.text()))) problems.push(msg.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().endsWith("/favicon.ico")) problems.push(`${res.status()} ${res.url()}`);
  });
  page.setDefaultTimeout(6000);
  // A sheet slides in: what is on it can be tapped once it is there.
  const hit = async (el) => {
    for (let i = 0; ; i++) {
      try {
        await el.click();
        return;
      } catch (err) {
        if (i > 9) throw err;
        await sleep(80);
      }
    }
  };
  const go = {
    page,
    block: null, // addresses that can't be reached, like without a connection
    see: (sel) => page.waitForSelector(sel, { visible: true }),
    gone: (sel) => page.waitForFunction((s) => !document.querySelector(s), {}, sel),
    text: (sel) => page.$eval(sel, (el) => el.innerText.replace(/\s+/g, " ").trim()).catch(() => ""),
    count: (sel) => page.$$eval(sel, (list) => list.length),
    // Taps the way a finger does it: whatever is on top at that point gets it.
    async tap(sel) {
      const el = await go.see(sel);
      await el.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
      await sleep(60);
      await hit(el);
    },
    async press(words, inside = "body") {
      const el = await page.waitForFunction((w, i) => [...document.querySelectorAll(`${i} button, ${i} label`)].find((b) => b.innerText.trim().startsWith(w) && b.getClientRects().length), {}, words, inside);
      await el.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
      await sleep(60);
      await hit(el.asElement());
    },
    // Answers "Are you sure?": that question takes the place of the sheet that was open.
    async sure(words) {
      await page.waitForFunction((w) => [...document.querySelectorAll("#sheet .btn")].some((b) => b.innerText.trim() === w && b.closest("#sheet").querySelectorAll(".btn").length === 2), {}, words);
      await sleep(320);
      await page.evaluate((w) => [...document.querySelectorAll("#sheet .btn")].find((b) => b.innerText.trim() === w).click(), words);
    },
    async type(sel, words) {
      await go.see(sel);
      await page.$eval(sel, (el) => { el.value = ""; });
      await page.type(sel, words);
    },
    says: (words) => page.waitForFunction((w) => [...document.querySelectorAll(".field__msg, .toast, #toast, #sheet [role=alert], #sheet [role=status]")].some((m) => m.innerText.includes(w)), {}, words).then(() => true, () => false),
    // What every screen has to get right on a phone, and a picture of it.
    async look(name) {
      await sleep(300);
      const wrong = await page.evaluate((view) => {
        const out = [];
        const shown = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden";
        if (document.scrollingElement.scrollWidth > innerWidth + 1) out.push("the page scrolls sideways");
        const box = document.querySelector("#sheet .meet-sheet") || document.querySelector(view);
        const own = box.closest("#sheet") || box.querySelector(".meet-list") || box;
        if (own.scrollWidth > own.clientWidth + 1) out.push("this screen scrolls sideways");
        for (const el of box.querySelectorAll("button, select, input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea")) {
          if (!shown(el) || el.classList.contains("linkish")) continue;
          const r = el.getBoundingClientRect();
          const text = (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 30);
          if (r.height < 36 || r.width < 36) out.push(`small to tap: ${text} ${Math.round(r.width)}x${Math.round(r.height)}`);
          if (!text && !el.labels?.length && !el.getAttribute("aria-label")) out.push(`no name: ${el.className}`);
          if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`an iPhone zooms in on: ${text || el.className}`);
        }
        for (const el of box.querySelectorAll(".btn span, .pill, h1, h2, h3, .meetup__title, .one__title, .seat__name, .day__num")) {
          if (shown(el) && !el.classList.contains("sr-only") && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).textOverflow !== "ellipsis" && getComputedStyle(el).display !== "inline") out.push(`cut off: ${el.innerText.slice(0, 30)}`);
        }
        if (/\b(null|undefined|NaN|\[object)\b/.test(box.innerText)) out.push(`odd words: ${box.innerText.match(/.{0,20}\b(null|undefined|NaN|\[object)\b.{0,20}/)[0]}`);
        return [...new Set(out)];
      }, view);
      check(`${name}: fits a phone`, !wrong.length, wrong.slice(0, 5).join("; "));
      await page.screenshot({ path: join(shots, `${kind}-${name}.png`) });
    },
  };
  return go;
}

export async function start(go, url) {
  await go.page.goto(url);
  await go.see("#start-form button[type=submit]");
  if (!(await go.page.$eval("#start-form .zip-input", (el) => el.value))) await go.page.type("#start-form .zip-input", "90012");
  await go.page.click("#start-form button[type=submit]");
  await go.see(".card[data-pos='0']");
}

export const onScreen = (page, sel) => page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }).catch(() => false);

/**
 * A phone on the practice version, with somebody who has a profile (without a `name`: nobody yet). `tab` is the
 * button of the tab the test is about, `first` what has to be there. `broken([...])` lets those calls fail as they do
 * without a connection.
 */
export async function person(name, email, { home, tab, first, ...more }) {
  const go = await phone(more);
  const { page } = go;
  // The Back button of an Android phone, for this browser: it asks the newest watcher to close.
  await page.evaluateOnNewDocument(() => {
    window.watchers = [];
    if (window.CloseWatcher) window.CloseWatcher = class extends window.CloseWatcher { constructor(...a) { super(...a); window.watchers.push(this); } };
    navigator.share = async ({ text }) => { window.shared = text; };
  });
  await start(go, home);
  await go.tap(tab);
  await go.see(first);
  const run = (fn, arg) => page.evaluate(fn, arg);
  const me = name && await run(async ([name, email]) => {
    const c = window.HL_PRACTICE;
    const { id } = await c.checkCode(email, "123456");
    await c.as(id).rpc("save_profile", { profile: { name, town: "Los Angeles", face: "f03", born: "1991-05-14", rules: true } });
    return id;
  }, [name, email]);
  return {
    go, page, run, me,
    broken: (list) => run((list) => {
      const c = window.HL_PRACTICE;
      c.works ||= c.rpc;
      c.asked = 0;
      c.rpc = (call, args) => {
        if (!list.includes(call)) return c.works(call, args);
        c.asked += 1;
        return Promise.reject(Object.assign(new Error("no line"), { code: "offline" }));
      };
    }, list),
    // Looks at the tab again, as if a minute had passed.
    async again() {
      await go.tap("#tab-discover");
      await go.tap(tab);
      await go.see(`${first}, .meet-msg`);
      await sleep(250);
    },
    close: async () => {
      await page.keyboard.press("Escape");
      await sleep(400);
    },
    // Done by somebody else, or by me on another phone.
    as: (who, call, args) => run(([who, call, args]) => window.HL_PRACTICE.as(who).rpc(call, args), [who, call, args]),
    plan: (who, more = {}) => run(async ([who, more]) => {
      const c = window.HL_PRACTICE;
      const { id, lat, lon } = c.db.places[0];
      const at = new Date(Date.now() + 3 * 86400000);
      at.setUTCHours(20, 0, 0, 0); // about noon in Los Angeles
      return (await c.as(who).rpc("plan_meetup", { plan: { place: { id, lat, lon }, at: at.toISOString(), title: "Dumplings, then records", note: "Yellow jacket", size: 4, ...more } })).id;
    }, [who, more]),
    state: (id) => run(([id, me]) => {
      const { db } = window.HL_PRACTICE;
      return `${db.meetups.find((m) => m.id === id).state} ${(db.seats.find((s) => s.meetup === id && s.person === me) || {}).state}`;
    }, [id, me]),
  };
}

// The end of a test: what went wrong in the page, and the score.
export async function finish(...servers) {
  check("nothing went wrong in the page", !problems.length, [...new Set(problems)].slice(0, 4).join(" | "));
  check("the practice version asks nobody outside", !outside.filter((u) => !/openfreemap|mapillary|wikimedia/.test(u)).length, [...new Set(outside)].slice(0, 3).join(", "));
  console.log(`\n${score.good} of ${score.good + score.bad} checks passed`);
  await browser.close();
  for (const server of servers) server.close();
  process.exit(score.bad ? 1 : 0);
}
