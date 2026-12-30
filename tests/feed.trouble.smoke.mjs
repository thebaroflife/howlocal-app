// Reviews and the Feed when something goes wrong or takes its time: a bad connection while reading, answering and
// sending pictures, a sheet that is closed halfway, a tap too early. In a phone-size browser, practice version.
//   npm run build:preview && npm run test:trouble:feed
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
import { check, finish, onScreen, person, root, sleep } from "./phone.mjs";

const port = Number(process.env.PORT) || 8122;
const preview = await startServer({ port, dir: join(root, "dist") });
const home = `http://127.0.0.1:${port}/preview.html?sky=day`;
const somebody = (name, email) => person(name, email, { home, tab: "#tab-feed", first: ".feed .post", view: "#view-feed", name: "feed" });
const picture = join(root, "assets", "share.jpg");

const jo = await somebody("Jo", "jo@example.com");
const { go, page, run } = jo;
const db = (fn, arg) => run(fn, arg);

console.log("The end of the list, without a connection");
{
  // More than one page: everybody wrote about everything.
  await run(async () => {
    const c = window.HL_PRACTICE;
    const spots = c.db.places.map(({ id, lat, lon }) => ({ id, lat, lon }));
    for (const who of c.db.examples) for (const place of spots) await c.as(who).rpc("save_review", { what: { place, again: true, words: "Good, and quiet in the morning.", feed: true } }).catch(() => {});
  });
  await jo.again();
  const before = await go.count(".feed .post");
  await jo.broken(["feed"]);
  await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForFunction(() => /The rest didn't load/.test(document.querySelector("#view-feed").innerText));
  await sleep(1200);
  const asked = await run(() => window.HL_PRACTICE.asked);
  check("it asks once, and not again and again", asked >= 1 && asked <= 2, String(asked));
  await page.$eval("#view-feed .meet-msg:last-of-type", (el) => el.scrollIntoView({ block: "center" }));
  await go.look("30-the-rest");
  await jo.broken([]);
  await go.press("Try again", "#view-feed");
  await page.waitForFunction((n) => document.querySelectorAll(".feed .post").length > n, {}, before);
  check("and Try again gets the rest", true);
  await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = 0; });
}

console.log("While somebody reads");
{
  // The second picture of a review stays in view when the app looks for news and there is none, and what was loaded
  // further down stays too.
  // Down to the very end: every page is loaded.
  for (let i = 0; i < 12 && (await go.count(".feed__more")); i++) {
    await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = el.scrollHeight; });
    await sleep(250);
  }
  check("scrolling down brings everything", !(await go.count(".feed__more")) && (await go.count(".feed .post")) > 30, String(await go.count(".feed .post")));
  const reel = await page.$(".feed .reel:not(.reel--one)");
  await reel.evaluate((el) => { el.scrollIntoView({ block: "center" }); el.scrollTo({ left: 200, behavior: "instant" }); });
  await sleep(300);
  const [left, posts] = [await reel.evaluate((el) => el.scrollLeft), await go.count(".feed .post")];
  await run(() => { for (const fn of window.HL_PRACTICE.newsFns()) fn(); });
  await sleep(500);
  check("looking for news doesn't move anything", left > 50 && (await reel.evaluate((el) => el.isConnected && el.scrollLeft)) === left && (await go.count(".feed .post")) === posts, `${left} ${await reel.evaluate((el) => `${el.isConnected} ${el.scrollLeft}`)} ${posts}`);
  // Something new comes in at the top: what was loaded below stays.
  const who = await run(() => window.HL_PRACTICE.db.examples[1]);
  await run((id) => {
    const { reviews } = window.HL_PRACTICE.db;
    const first = [...document.querySelectorAll(".feed .post")].map((el) => reviews.find((r) => r.id === el.dataset.review));
    first.find((r) => r.person !== window.HL_PRACTICE.session.id && r.person !== id).words = "Changed since.";
  }, who);
  await run(() => { for (const fn of window.HL_PRACTICE.newsFns()) fn(); });
  await page.waitForFunction(() => /Changed since/.test(document.querySelector("#view-feed").innerText));
  check("news on the first page leaves the pages below", (await go.count(".feed .post")) === posts, `${await go.count(".feed .post")} of ${posts}`);
  // A new review comes in above what somebody is looking at.
  const y = await reel.evaluate((el) => Math.round(el.getBoundingClientRect().top));
  await run(async (id) => {
    const c = window.HL_PRACTICE;
    c.db.reviews.splice(c.db.reviews.findIndex((r) => r.person === id), 1);
    c.db.acts.length = 0; // as if some time had passed
    const { id: spot, lat, lon } = c.db.places.find((p) => !c.db.reviews.some((r) => r.person === id && r.place === p.id));
    await c.as(id).rpc("save_review", { what: { place: { id: spot, lat, lon }, again: true, words: "Brand new.", feed: true } });
    for (const fn of c.newsFns()) fn();
  }, who);
  await page.waitForFunction(() => /Brand new\./.test(document.querySelector("#view-feed").innerText));
  check("a new one above doesn't push away what somebody reads", Math.abs((await reel.evaluate((el) => (el.isConnected ? el.getBoundingClientRect().top : -999))) - y) < 3, `${await reel.evaluate((el) => `${el.isConnected} ${el.getBoundingClientRect().top}`)} instead of ${y}`);
  await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = 0; });

  // Another ZIP while the Feed is open: its list follows.
  const zip = async (code) => {
    await go.tap("#area-chip");
    await go.type("#sheet .zip-input", code);
    await page.$eval("#sheet .zip-input", (el) => el.form.requestSubmit());
    await page.waitForFunction(() => document.querySelector("#sheet").hidden);
  };
  await zip("94103");
  check("another ZIP brings another list, also with the Feed open", await page.waitForFunction(() => /Nothing near/.test(document.querySelector("#view-feed").innerText), { timeout: 5000 }).then(() => true, () => false), (await go.text("#view-feed")).slice(0, 160));
  await zip("90012");
  await page.waitForFunction(() => document.querySelector(".feed .post") && !/Nothing near/.test(document.querySelector("#view-feed").innerText));
  // A jump to something in a list moves the list, and never the app around it.
  await page.$$eval("#view-feed .post", (all) => all[Math.min(9, all.length - 1)].scrollIntoView({ block: "center" }));
  check("the app itself can't be moved", await run(() => {
    const app = document.querySelector(".app");
    app.scrollTop = 50;
    return app.scrollTop === 0 && document.scrollingElement.scrollTop === 0 && app.getBoundingClientRect().top === 0;
  }));
  await page.$eval("#view-feed .meet-list", (el) => { el.scrollTop = 0; });
}

console.log("One review, and answering it");
{
  const id = await page.$eval(".feed .post", (el) => el.dataset.review);
  await jo.broken(["review"]);
  await go.tap(`[data-review="${id}"] .post__act[data-keep^=talk]`);
  await go.says("needs a connection");
  check("without a connection the review stays on the screen", (await go.count(".read .post")) === 1);
  await jo.broken(["answer"]);
  await go.type(".talk__input", "Is it loud in there?");
  await go.tap(".talk__send");
  await go.says("needs a connection");
  check("an answer that didn't go out is back in the box", (await page.$eval(".talk__input", (el) => el.value)) === "Is it loud in there?");
  await jo.broken([]);
  await go.tap(".talk__send");
  await page.waitForFunction(() => /Is it loud in there/.test(document.querySelector(".read .talk").innerText));
  await jo.close();
  await sleep(200);
  check("closing it goes back to the same button, also when the Feed was drawn again", (await run(() => document.activeElement.dataset.keep)) === `talk-${id}`, await run(() => document.activeElement.outerHTML.slice(0, 90)));
}

console.log("Writing, with pictures");
{
  const spot = await run(async () => {
    const c = window.HL_PRACTICE;
    const { id, lat, lon, name } = c.db.places[1];
    return { id, lat, lon, name };
  });
  await jo.as(jo.me, "save_review", { what: { place: { id: spot.id, lat: spot.lat, lon: spot.lon }, again: true, words: "Sat outside.", feed: true } });
  await jo.again();
  const mine = await db(() => window.HL_PRACTICE.db.reviews.find((r) => r.person === window.HL_PRACTICE.session.id).id);
  const kept = () => db((id) => window.HL_PRACTICE.db.media.filter((m) => m.review === id).length, mine);
  const change = async () => {
    await go.tap(`[data-review="${mine}"] .post__more`);
    await go.press("Change it", ".post__menu");
    await go.see(".goback");
  };
  await change();
  await (await page.$("#sheet input[type=file]")).uploadFile(picture, picture);
  await page.waitForFunction(() => document.querySelectorAll("#sheet .photo__state--fresh").length === 2);
  await jo.broken(["add_media"]);
  await go.press("Save my review", "#sheet");
  check("a picture that didn't make it is said, and still there", (await go.says("2 pictures didn't make it")) && (await go.count("#sheet .photo__state--fresh")) === 2 && (await kept()) === 0);
  check("where it can be seen", await page.$$eval("#sheet .field__msg", (list) => list.some((el) => /didn't make it/.test(el.innerText) && el.getBoundingClientRect().bottom <= innerHeight)));
  await go.look("31-pictures-again");
  await jo.broken([]);
  await go.press("Save my review", "#sheet");
  await go.see(".said__list .post");
  check("and it goes up the next time", (await kept()) === 2, String(await kept()));
  await jo.close();

  await change();
  await go.see("#sheet .photo__drop");
  await go.tap("#sheet .photo__drop");
  await sleep(100);
  await jo.close();
  check("taking a picture away deletes nothing before Save", (await kept()) === 2, String(await kept()));
  await change();
  check("and it is still marked when the form is opened again", (await go.count("#sheet .photo__drop")) === 1, String(await go.count("#sheet .photo__drop")));
  await go.press("Save my review", "#sheet");
  await go.see(".said__list .post");
  check("Save deletes it", (await kept()) === 1, String(await kept()));
  await jo.close();

  // The sheet is closed while a picture is on its way.
  await change();
  await (await page.$("#sheet input[type=file]")).uploadFile(picture);
  await page.waitForFunction(() => document.querySelectorAll("#sheet .photo__state--fresh").length === 1);
  await run(() => { const c = window.HL_PRACTICE; const up = c.upload.bind(c); c.upload = async (...a) => { await new Promise((r) => setTimeout(r, 1300)); return up(...a); }; });
  await go.press("Save my review", "#sheet");
  await go.says("Sending picture");
  await jo.close();
  await page.waitForFunction((id) => window.HL_PRACTICE.db.media.filter((m) => m.review === id).length === 2, {}, mine);
  await sleep(500);
  check("closing the sheet meanwhile is fine: nothing opens by itself", await page.$eval("#sheet", (el) => el.hidden));

  // Something is started and left. The next person on this phone doesn't find it.
  await go.tap("#tab-discover");
  await go.tap("#btn-been");
  await go.tap(".toast__btn");
  await go.see(".goback");
  await go.type("#sheet textarea", "Not finished yet");
  await jo.close();
  await go.tap("#tab-feed");
  await go.press("Write a review", "#view-feed");
  await go.see(".goback");
  check("a review that was left halfway is still there", (await page.$eval("#sheet textarea", (el) => el.value)) === "Not finished yet");
  await jo.close();
  await go.tap("#view-feed .meet-me");
  await go.press("Sign out", "#sheet");
  await page.waitForFunction(() => !window.HL_PRACTICE.session);
  await jo.again();
  await go.press("Write a review", "#view-feed");
  await go.see("#sheet .spots, #sheet .panel__title");
  check("but not after signing out", !(await go.count("#sheet textarea")), (await go.text("#sheet")).slice(0, 120));
  await jo.close();
  await run(async () => { await window.HL_PRACTICE.checkCode("jo@example.com", "123456"); });
  await jo.again();

  await jo.broken(["drop_review"]);
  await go.tap(`[data-review="${mine}"] .post__more`);
  await go.press("Delete it", ".post__menu");
  await go.sure("Delete it");
  check("deleting without a connection is said", await go.says("That didn't go through"));
  await jo.broken([]);
}

console.log("Somebody new");
{
  const kim = await somebody("");
  const id = await kim.page.$eval(".feed .post", (el) => el.dataset.review);
  const hearts = () => kim.run((id) => window.HL_PRACTICE.db.hearts.filter((h) => h.review === id).length, id);
  const was = await hearts();
  const signUp = async () => {
    await kim.go.see(".born");
    await kim.page.select("[autocomplete=bday-month]", "9");
    await kim.page.select("[autocomplete=bday-day]", "14");
    await kim.page.select("[autocomplete=bday-year]", "1991");
    await kim.go.press("Next");
    await kim.go.type("input[type=email]", `kim${Math.random()}@example.com`);
    await kim.go.press("Send me a code");
    await kim.go.type(".code-input", "123456");
    await kim.go.see(".facepick");
    await kim.go.type(".profile .field input", "Kim");
    await kim.page.$eval("#hl-agree", (el) => el.click());
    await kim.go.press("Save my profile");
  };
  await kim.go.tap(`[data-review="${id}"] .post__act--heart`);
  await signUp();
  await kim.page.waitForFunction(([id, n]) => window.HL_PRACTICE.db.hearts.filter((h) => h.review === id).length === n, {}, [id, was + 1]);
  check("the heart they came for is given", (await hearts()) === was + 1);
  await kim.run(() => window.HL_PRACTICE.signOut());
  await kim.again();
  await kim.go.tap(`[data-review="${id}"] .post__act[data-keep^=talk]`);
  await kim.go.type(".talk__input", "Text me at 310 555 0142 before you go");
  await kim.go.tap(".talk__send");
  await signUp();
  await kim.go.see(".read .talk__input");
  check("what they wrote before signing up is refused with its reason, and isn't lost", (await kim.go.says("phone number")) && (await kim.page.$eval(".talk__input", (el) => el.value)).startsWith("Text me at"));
  await sleep(400);
  check("and the reason is on the screen", await onScreen(kim.page, ".read .field__msg"));
}

await finish(preview);
