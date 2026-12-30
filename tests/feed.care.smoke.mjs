// Reviews with ordinary fingers: an iPhone's way with buttons, a second review of the same spot, words that have to be
// there again, the way back, videos that stop, and finding a spot by its name. In a phone-size browser.
//   npm run build:preview && npm run test:care
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
import { check, finish, person, phone, root, sleep, start } from "./phone.mjs";

const port = Number(process.env.PORT) || 8121;
const preview = await startServer({ port, dir: join(root, "dist") });
const app = await startServer({ port: port + 1000, dir: root });
const home = `http://127.0.0.1:${port}/preview.html?sky=day`;
const somebody = (name, email, more = {}) => person(name, email, { home, tab: "#tab-feed", first: ".feed .post", view: "#view-feed", name: "care", ...more });
const pictures = ["share.jpg", "icon-512.png", "brand/howlocal-icon.png"].map((name) => join(root, "assets", name));
const clip = join(root, "tests", "fixtures", "clip.webm");
const title = (go) => go.text("#sheet .panel__title");
const open = (page) => page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet").classList.contains("is-open"));
const close = async (page) => {
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("#sheet").hidden);
};

// Safari takes the focus away from where it was when a button is tapped, and gives it to nobody.
const likeSafari = (page) => page.evaluate(() => {
  addEventListener("mousedown", (e) => {
    for (let el = e.target; el && el.nodeType === 1; el = el.parentElement) {
      if (el.hasAttribute("tabindex") || /^(TEXTAREA|SELECT|INPUT)$/.test(el.tagName)) return;
      if (el.tagName === "BUTTON" || el.tagName === "A") break;
    }
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  }, true);
});

// A review of mine, written somewhere else.
const wrote = (it, n, words, again = true) => it.run(async ([n, words, again]) => {
  const c = window.HL_PRACTICE;
  const { id, lat, lon } = c.db.places[n];
  return (await c.rpc("save_review", { what: { place: { id, lat, lon }, again, words, feed: true } })).id;
}, [n, words, again]);

async function menu() {
  const jo = await somebody("Jo", "jo@example.com");
  const { go, page } = jo;
  const mine = await wrote(jo, 1, "Mine.");
  await jo.again();
  await likeSafari(page);
  const other = await jo.run((me) => [...document.querySelectorAll(".feed .post")].map((el) => el.dataset.review).find((id) => window.HL_PRACTICE.db.reviews.find((r) => r.id === id).person !== me), jo.me);
  for (const [id, words, expected] of [[other, "Report", /Report this review/], [mine, "Change it", /Your review/], [mine, "Delete it", /Delete your review/]]) {
    await go.tap(`.feed [data-review="${id}"] .post__more`);
    await go.press(words, `.feed [data-review="${id}"] .post__menu`);
    await page.waitForFunction(() => !document.querySelector("#sheet").hidden).catch(() => {});
    await sleep(300);
    check(`on an iPhone: the dots, then “${words}”`, expected.test(await go.text("#sheet h2")), await go.text("#sheet h2"));
    await close(page);
  }
  await go.tap(`.feed [data-review="${other}"] .post__more`);
  await page.mouse.click(200, 700);
  check("a tap next to the menu closes it", !(await page.$$eval(".post__menu", (all) => all.filter((m) => !m.hidden).length)));
  await jo.close();

  // The Feed's own button starts a new one, also after a look at an old one.
  await go.tap(`.feed [data-review="${mine}"] .post__more`);
  await go.press("Change it", `.feed [data-review="${mine}"] .post__menu`);
  await go.see(".goback");
  await close(page);
  await go.tap("[data-keep=write]");
  await go.see("#sheet input[type=search]");
  check("after a look at an old one, the Feed's button starts a new one", (await title(go)) === "Where did you go?", await title(go));
}

async function twice() {
  const ana = await somebody("Ana", "ana@example.com");
  const { go, page, run } = ana;
  const id = await wrote(ana, 0, "Go for the plum tart. It's gone by ten.");
  const name = await run(() => window.HL_PRACTICE.db.places[0].name);
  await ana.again();
  // From the Feed, by its name.
  await go.tap("[data-keep=write]");
  await go.type("#sheet input[type=search]", name.slice(0, 6).toLowerCase());
  await page.waitForFunction((name) => [...document.querySelectorAll("#sheet .spots .spot b")].some((b) => b.innerText === name), {}, name);
  await go.look("01-find-by-name");
  await go.press(name, "#sheet .spots");
  await go.see(".goback");
  check("somebody who wrote about a spot before gets those words, and is told", (await page.$eval("#sheet textarea", (el) => el.value)).startsWith("Go for the plum tart") && /wrote about it before/.test(await go.text("#sheet .plan")), await go.text("#sheet .plan"));
  await close(page);

  // On a new phone nobody knows that yet: the words are typed first, and then they sign in.
  await run(() => window.HL_PRACTICE.signOut());
  await ana.again();
  const write = async (words) => {
    await go.tap("[data-keep=write]");
    await go.type("#sheet input[type=search]", name.slice(0, 6).toLowerCase());
    await go.press(name, "#sheet .spots");
    await go.press("Not really", ".goback");
    await go.type("#sheet textarea", words);
    await go.tap("#sheet [data-send]");
  };
  await write("ok");
  await go.see(".born");
  await go.press("Sign in", "#sheet");
  await go.type("input[type=email]", "ana@example.com");
  await go.press("Send me a code");
  await go.type(".code-input", "123456");
  await page.waitForFunction(() => /You wrote about this spot before/.test(document.querySelector("#sheet").innerText));
  const now = () => run((id) => { const r = window.HL_PRACTICE.db.reviews.find((r) => r.id === id); return `${r.again} ${r.words}`; }, id);
  check("an older review isn't replaced without a question", (await now()) === "true Go for the plum tart. It's gone by ten.", await now());
  await go.look("02-wrote-before");
  await go.press("Use the new one", "#sheet");
  await go.see(".goback");
  await go.press("Save my review", "#sheet");
  await page.waitForFunction((id) => window.HL_PRACTICE.db.reviews.find((r) => r.id === id).words === "ok", {}, id);
  check("the new one takes its place once they say so", (await now()) === "false ok", await now());
}

async function words() {
  const kai = await somebody("Kai", "kai@example.com");
  const { go, page } = kai;
  // What somebody typed is there after the page was closed, which phones do while somebody looks up a code.
  await go.tap("#tab-discover");
  const spot = await go.text(".card[data-pos='0'] .card__name");
  await go.tap(".card[data-pos='0'] .card__said");
  await go.press("Write a review", "#sheet");
  await go.press("Yes", ".goback");
  await go.type("#sheet textarea", "Half a sentence about the soup");
  await go.tap("#sheet .spot");
  await go.see("#sheet input[type=search]");
  await go.tap(".sheet__back");
  await go.see(".goback");
  check("“Change” and back: the spot and the words are still there", (await page.$eval("#sheet textarea", (el) => el.value)) === "Half a sentence about the soup" && (await go.text("#sheet .spot b")) === spot, await go.text("#sheet .spot"));
  await sleep(500);
  await page.reload();
  await go.see("#tab-feed");
  await go.tap("#tab-feed");
  await go.see(".feed .post");
  await go.tap("[data-keep=write]");
  await go.see(".goback");
  check("after the page was closed: the spot, the yes and the words are still there", (await page.$eval("#sheet textarea", (el) => el.value)) === "Half a sentence about the soup" && (await go.text("#sheet .spot b")) === spot && (await page.$eval(".goback__one--yes", (el) => el.getAttribute("aria-pressed"))) === "true");
  await close(page);

  // An answer that wasn't sent.
  const id = await page.$eval(".feed .post", (el) => el.dataset.review);
  await go.tap(`[data-review="${id}"] .post__act[data-keep^=talk]`);
  await go.type(".talk__input", "Is it loud on Sundays?");
  await go.tap(".read .post__who, .read .post__face, .read .post__top button");
  await sleep(600);
  await go.tap(".sheet__back");
  await go.see(".read .talk__input");
  check("an answer that wasn't sent is still there after a look at somebody's profile", (await page.$eval(".talk__input", (el) => el.value)) === "Is it loud on Sundays?");
  await close(page);
  await go.tap(`[data-review="${id}"] .post__act[data-keep^=talk]`);
  await go.see(".read .talk__input");
  check("and after the sheet was closed", (await page.$eval(".talk__input", (el) => el.value)) === "Is it loud on Sundays?");
  await close(page);

  // A sheet that was closed isn't one to go back to.
  await go.tap("#tab-discover");
  await page.keyboard.press("ArrowLeft");
  await sleep(700);
  await go.tap(".card[data-pos='0'] .card__said");
  await go.see("#sheet .said");
  check("from a card there is nothing to go back to", !(await go.count(".sheet__back")));
  check("a spot's reviews lead to the spot, with its address", /See this spot/.test(await go.text(".said__spot")) && (await go.text(".said__spot small")).length > 3, await go.text(".said__spot"));
  await go.look("03-a-spot");
  await go.press("Save", ".said__spot");
  await go.press("See this spot", ".said__spot");
  await go.see("#sheet .details");
  check("See this spot opens its details", await open(page));
  // An iPhone's swipe back leaves the tab: the sheet goes with it.
  await close(page);
  await go.tap("#tab-feed");
  await go.see(".feed .post");
  await go.tap(`[data-review="${id}"] .post__act[data-keep^=talk]`);
  await go.see(".read");
  await page.goBack();
  await sleep(700);
  check("the phone's own way back takes an open review along", !(await open(page)));
}

async function films() {
  const mo = await somebody("Mo", "mo@example.com");
  const { go, page, run } = mo;
  const b64 = readFileSync(clip).toString("base64");
  const film = await run(async (b64) => {
    const c = window.HL_PRACTICE;
    const r = c.db.reviews.find((x) => x.feed && x.person !== c.session.id && !c.db.media.some((m) => m.review === x.id));
    const who = c.as(r.person);
    const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
    canvas.getContext("2d").fillRect(0, 0, 640, 360);
    const still = await who.upload(await new Promise((done) => canvas.toBlob(done, "image/jpeg")), "reviews", r.id);
    const path = await who.upload(new Blob([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], { type: "video/mp4" }), "reviews", r.id);
    await who.rpc("add_media", { what: { review: r.id, path, poster: still, w: 640, h: 360, secs: 12 } });
    for (const m of c.db.media) if (m.path === path) m.state = "ok";
    r.made_at = Date.now();
    window.played = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...a) { window.played.push(this); return play.apply(this, a); };
    const photo = c.photo.bind(c);
    window.slow = 0;
    c.photo = async (p, w) => {
      if (p === path) await new Promise((r) => setTimeout(r, window.slow));
      return photo(p, w);
    };
    return { id: r.id, path };
  }, b64);
  await mo.again();
  const playing = () => run(() => window.played.filter((v) => !v.paused).length);
  const button = `[data-review="${film.id}"] .reel__play`;
  await run(() => { window.slow = 900; });
  await go.tap(button);
  await sleep(150);
  check("while a video is on its way, its button says so", /Loading/.test(await go.text(button)), await go.text(button));
  await go.tap("#tab-discover");
  await sleep(1300);
  check("somebody who went on hears nothing", (await playing()) === 0);
  await run(() => { window.slow = 0; });
  await go.tap("#tab-feed");
  await go.tap(button);
  await page.waitForFunction(() => window.played.some((v) => !v.paused));
  check("it plays", (await playing()) === 1);
  await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForFunction(() => window.played.every((v) => v.paused)).catch(() => {});
  check("it stops when it leaves the screen", (await playing()) === 0);
  await page.$eval(`[data-review="${film.id}"] video`, (v) => { v.scrollIntoView({ block: "center" }); });
  await sleep(200);
  await page.$eval(`[data-review="${film.id}"] video`, (v) => v.play());
  await go.tap("#tab-meetups");
  await page.waitForFunction(() => window.played.every((v) => v.paused)).catch(() => {});
  check("and when another tab opens", (await playing()) === 0);

  // Everything somebody picks is there at once, also while a video is still at work.
  await go.tap("#tab-discover");
  await go.tap(".card[data-pos='0'] .card__said");
  await go.press("Write a review", "#sheet");
  await go.see(".goback");
  await (await page.$("#sheet input[type=file]")).uploadFile(clip, ...pictures, pictures[0]);
  await sleep(120);
  const tiles = () => page.$$eval("#sheet .photos--four > .photo:not(.photo--empty):not(.photo--add)", (all) => all.length);
  check("four picked at once show at once, and a fifth is refused", (await tiles()) === 4 && !(await go.count("#sheet .photo--add")) && (await go.says("Four is the most")), String(await tiles()));
  // Closed and opened again: the form that is open now says when it is done.
  await close(page);
  await go.tap(".card[data-pos='0'] .card__said");
  await go.press("Write a review", "#sheet");
  await page.waitForFunction(() => !document.querySelector("#sheet .photo--busy") && document.querySelectorAll("#sheet .photo img").length === 4, { timeout: 45000 });
  check("closed and opened again, the form still says when they are ready", true);
}

async function weak() {
  const lee = await somebody("Lee", "lee@example.com");
  const { go, page, run } = lee;
  // The photos of the Feed after a moment without a connection.
  await lee.again();
  await run(() => {
    const c = window.HL_PRACTICE;
    const photo = c.photo.bind(c);
    window.down = true;
    c.photo = (p, w) => (window.down ? Promise.reject(Object.assign(new Error("no line"), { code: "offline" })) : photo(p, w));
  });
  await go.press("Everywhere", "#view-feed");
  await go.see(".feed .reel__one");
  await page.$eval("#view-feed .reel", (el) => el.scrollIntoView({ block: "center" }));
  await sleep(500);
  const empty = () => page.$$eval(".feed .reel__one", (all) => all.filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && !el.querySelector("img"); }).length);
  const was = await empty();
  await run(() => { window.down = false; window.dispatchEvent(new Event("online")); });
  await sleep(700);
  check("photos that didn't load come when the connection is back", was > 0 && (await empty()) === 0, `${was} ${await empty()}`);

  // Hours later the Feed has what is new.
  const post = (n, words) => run(async ([n, words]) => {
    const c = window.HL_PRACTICE;
    const place = c.db.places[n];
    const who = c.db.examples.find((id) => !c.db.reviews.some((r) => r.person === id && r.place === place.id));
    c.db.acts.length = 0;
    await c.as(who).rpc("save_review", { what: { place: { id: place.id, lat: place.lat, lon: place.lon }, again: true, words, feed: true } });
  }, [n, words]);
  const says = (words) => page.waitForFunction((w) => document.querySelector("#view-feed").innerText.includes(w), { timeout: 3000 }, words).then(() => true, () => false);
  await post(2, "Fresh from the oven at four.");
  await run(() => {
    const at = (hidden) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden }); document.dispatchEvent(new Event("visibilitychange")); };
    const now = Date.now;
    at(true);
    Date.now = () => now() + 3600000;
    at(false);
    Date.now = now;
  });
  check("back in the app after an hour, what is new is there", await says("Fresh from the oven at four."));
  await post(3, "They moved the piano outside.");
  await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = 900; });
  await go.tap("#tab-feed");
  check("a tap on the open tab goes to the top and gets what is new", (await says("They moved the piano outside.")) && (await page.$eval("#view-feed .meet-list", (el) => el.scrollTop)) < 5);

  // An open review isn't built again under somebody's fingers.
  const id = await run(() => window.HL_PRACTICE.db.reviews.find((r) => r.person !== window.HL_PRACTICE.session.id && window.HL_PRACTICE.db.media.filter((m) => m.review === r.id && m.state === "ok").length > 1).id);
  await go.press("Everywhere", "#view-feed");
  await go.see(`[data-review="${id}"]`);
  await go.tap(`[data-review="${id}"] .post__act[data-keep^=talk]`);
  await go.see(".read .reel");
  await sleep(500);
  const card = await page.$(".read .post");
  await page.$eval(".read .reel", (el) => el.scrollTo({ left: el.scrollWidth, behavior: "instant" }));
  await run((id) => window.HL_PRACTICE.rpc("review", { id }), id);
  await sleep(15600); // the next look
  check("an open review stays as it is when nothing changed", (await card.evaluate((el) => el.isConnected)) && (await page.$eval(".read .reel", (el) => el.scrollLeft)) > 100);
  const name = await go.text(".read .post__act--heart");
  await go.tap(".read .post__act--heart");
  await sleep(300);
  await close(page);
  const there = await go.text(`.feed [data-review="${id}"] .post__act--heart`);
  check("a heart given inside shows on the Feed", there !== name, `${name} ${there}`);
}

// The numbers on the cards, when the first try has no connection.
async function numbers() {
  const go = await phone({ view: "#view-discover", name: "care" });
  await go.page.evaluateOnNewDocument(() => {
    let it;
    window.down = true;
    Object.defineProperty(window, "HL_PRACTICE", { configurable: true, get: () => it, set: (c) => {
      it = c;
      const rpc = c.rpc.bind(c);
      c.rpc = (call, args) => (window.down ? Promise.reject(Object.assign(new Error("no line"), { code: "offline" })) : rpc(call, args));
    } });
  });
  await start(go, home);
  await sleep(1500);
  const bar = () => go.text(".card[data-pos='0'] .card__said");
  check("without the numbers a card doesn't say that there are no reviews", /See what people say/.test(await bar()), await bar());
  await go.page.evaluate(() => { window.down = false; window.dispatchEvent(new Event("online")); });
  await sleep(700);
  check("and has them once the connection is back", /would go back|Be the first/.test(await bar()), await bar());
}

// The real listings: every spot can be found by its name, and the bar leaves room for the words on small phones.
async function listings() {
  const config = (text) => text.replace('community: { url: "", key: "", digits: 0 }', "community: { practice: true }");
  const go = await phone({ view: "#view-feed", name: "care", config, quiet: /Failed to load|WebGL|ERR_/ });
  const { page } = go;
  await start(go, `http://127.0.0.1:${port + 1000}/?sky=day`);
  await page.waitForFunction(() => document.querySelector(".card[data-pos='0'] .card__said"));
  await go.tap("#tab-feed");
  await go.see(".feed .post");
  await go.tap("[data-keep=write]");
  await go.type("#sheet input[type=search]", "apple pan");
  await page.waitForFunction(() => /The Apple Pan/.test(document.querySelector("#sheet .spots").innerText));
  check("a listed spot is found by its name", /Burger spot · 1\d mi/.test(await go.text("#sheet .spots .spot")), await go.text("#sheet .spots .spot"));
  await go.look("04-a-listed-spot");
  await go.type("#sheet input[type=search]", "zzqx");
  await page.waitForFunction(() => /Nothing within 25 miles/.test(document.querySelector("#sheet .spots").innerText));
  check("and a name that isn't there says so", true);
  await go.type("#sheet input[type=search]", "apple pan");
  await go.press("The Apple Pan", "#sheet .spots");
  await go.see(".goback");
  check("and can be written about", (await go.text("#sheet .spot b")) === "The Apple Pan");
  await close(page);
  await go.tap("#tab-discover");

  for (const [width, height, most] of [[375, 553, 0], [320, 568, 1], [844, 340, 0], [320, 454, 2]]) {
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await sleep(500);
    const cut = [];
    for (let i = 0; i < 8; i++) {
      cut.push(await page.evaluate(() => {
        const card = document.querySelector(".card[data-pos='0']");
        const body = card.querySelector(".card__body").getBoundingClientRect();
        const bar = card.querySelector(".card__said").getBoundingClientRect();
        const off = (sel) => { const el = card.querySelector(sel); const r = el && el.getBoundingClientRect(); return r && r.height && r.bottom > body.bottom + 2; };
        return [off(".card__name") && "name", off(".card__dist") && "miles", (bar.height < 24 || bar.bottom > innerHeight) && "bar"].filter(Boolean).join("+");
      }));
      if (!i) await page.screenshot({ path: join(root, "tests", "screens", `care-card-${width}x${height}.png`) });
      await page.keyboard.press("ArrowLeft");
      await sleep(380);
    }
    check(`${width} by ${height}: the name and the miles stay on the card`, cut.filter(Boolean).length <= most, cut.filter(Boolean).join(", "));
  }
}

async function desk() {
  const bo = await somebody("Bo", "bo@example.com");
  const { go, page, run } = bo;
  const [who, id] = await run(() => {
    const c = window.HL_PRACTICE;
    c.putAtDesk(c.session.id);
    const r = c.db.reviews.find((r) => c.db.media.some((m) => m.review === r.id && m.state === "ok"));
    return [c.db.people.find((p) => p.id === r.person).name, r.id];
  });
  const ann = await run(async (id) => {
    const c = window.HL_PRACTICE;
    const r = c.db.reviews.find((r) => r.id === id);
    const ann = c.db.examples.find((x) => x !== r.person);
    await c.as(ann).rpc("report", { about: { kind: "review", id, why: "minor", words: "There are kids at the next table." } });
    await c.as(null).rpc("write_to_desk", { letter: { kind: "shop", name: "Pat, the owner", reach: "pat@example.com", words: "Which review: the first one. We were closed that day." } });
    return ann;
  }, id);
  await go.tap("#tab-meetups");
  await go.tap("#view-meetups .meet-in--desk");
  await go.see("#sheet .desk__case");
  check("a report about pictures can take down only those", /Take only the pictures down/.test(await go.text("#sheet .desk")) && /Take it down, and warn them/.test(await go.text("#sheet .desk")));
  check("a letter from a shop says how to find the review", /A shop about a review/.test(await go.text("#sheet .desk")) && /by the name of the spot/.test(await go.text("#sheet .desk")));
  await go.look("05-the-desk");
  await go.press("Take only the pictures down", "#sheet");
  await page.waitForFunction((id) => window.HL_PRACTICE.db.media.filter((m) => m.review === id).every((m) => m.state === "no"), {}, id);
  check("then the words stay", !(await run((id) => window.HL_PRACTICE.db.reviews.find((r) => r.id === id).gone, id)));
  await sleep(300);
  await go.type('#sheet input[placeholder^="Spot"]', who);
  await page.keyboard.press("Enter");
  await go.see(`#sheet [aria-label^="${who}'s review"]`);
  await go.look("06-find-a-review");
  const first = `#sheet [aria-label^="${who}'s review"]`;
  const which = await page.$eval(first, (el) => el.getAttribute("aria-label"));
  await go.press("Take the review down", first);
  await page.waitForFunction((l) => /Put it back/.test(document.querySelector(`#sheet [aria-label="${l}"]`)?.innerText), {}, which);
  check("a review can be taken down for a letter", await run((who) => window.HL_PRACTICE.db.shut.length === 1, who));
  await go.press("Put it back", `#sheet [aria-label="${which}"]`);
  await page.waitForFunction(() => window.HL_PRACTICE.db.shut.length === 0);
  check("and put back", true);
  void ann;
}

// Each on a phone of its own, a few at a time.
const only = process.argv.slice(2); // names of parts, to look at one of them
const parts = [[menu, twice, words], [films, weak, numbers], [listings, desk]].map((some) => some.filter((part) => !only.length || only.includes(part.name)));
for (const some of parts) await Promise.all(some.map((part) => part().catch((err) => check(`${part.name} went through`, false, String(err.stack || err).split("\n").slice(0, 4).join(" | ")))));
await finish(preview, app);
