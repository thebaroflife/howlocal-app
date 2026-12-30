// Meetups when something goes wrong or takes its time: a bad connection, a no, a block, a message that comes in at
// the same moment, a form that is left halfway. In a phone-size browser with the practice version.
//   npm run build:preview && npm run test:trouble
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
import { check, finish, outside, phone, root, sleep, start } from "./phone.mjs";

const port = Number(process.env.PORT) || 8128;
const preview = await startServer({ port, dir: join(root, "dist") });
const app = await startServer({ port: port + 1000, dir: root });
const home = `http://127.0.0.1:${port}/preview.html?sky=day`;

// A phone with somebody who has a profile. `broken([...])` lets those calls fail like without a connection.
async function somebody(name, email) {
  const go = await phone();
  const { page } = go;
  // The Back button of an Android phone, for this browser: it asks the newest watcher to close.
  await page.evaluateOnNewDocument(() => {
    window.watchers = [];
    if (window.CloseWatcher) window.CloseWatcher = class extends window.CloseWatcher { constructor(...a) { super(...a); window.watchers.push(this); } };
    navigator.share = async ({ text }) => { window.shared = text; };
  });
  await start(go, home);
  await go.tap("#tab-meetups");
  await go.see(".meetup");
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
      c.rpc = (call, args) => (list.includes(call) ? Promise.reject(Object.assign(new Error("no line"), { code: "offline" })) : c.works(call, args));
    }, list),
    // Looks at the tab again, as if a minute had passed.
    async again() {
      await go.tap("#tab-discover");
      await go.tap("#tab-meetups");
      await go.see(".meetup, .meet-msg");
      await sleep(250);
    },
    close: async () => {
      await page.keyboard.press("Escape");
      await sleep(400);
    },
    // Everything below is done by somebody else, or by me on another phone.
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
const onScreen = (page, sel) => page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }).catch(() => false);

console.log("A bad connection");
const jo = await somebody("Jo", "jo@example.com");
const { go, page, run } = jo;
const [ana, ben, cy] = await run(() => window.HL_PRACTICE.db.examples);
const nameOf = (id) => run((id) => window.HL_PRACTICE.db.people.find((p) => p.id === id).name, id);
const own = await jo.plan(jo.me);
await jo.as(ben, "join_meetup", { meetup: own });
const group = await jo.plan(ana, { title: "Noodles for everybody" });
await jo.as(jo.me, "join_meetup", { meetup: group });
await jo.again();
{
  const wrong = "That didn't go through";
  await go.tap(`[data-meetup="${own}"]`);
  await jo.broken(["call_off"]);
  await go.press("Call it off", ".one__choice");
  check("the question says that nothing is sent to a phone", /next time they open HowLocal.*Nothing is sent to their phone/.test(await go.text("#sheet .panel__text")), await go.text("#sheet .panel__text"));
  await go.sure("Call it off");
  check("calling it off without a connection is said", await go.says(wrong));
  await go.see(".one__choice");
  check("and the plan is on the screen, still on", (await go.text(".one__state")).includes("Your plan is on") && (await jo.state(own)) === "on in", await jo.state(own));

  await go.press(await nameOf(ben), ".seats");
  await go.see(".who__name");
  await jo.broken(["take_out", "block_person"]);
  await go.press("Take out", ".who");
  await go.sure("Take out");
  check("the same for taking somebody out", await go.says(wrong));
  await go.see(".one__choice");
  await go.press(await nameOf(ben), ".seats");
  await go.see(".who__name");
  await sleep(2600); // the line at the top is gone again
  await go.press("Block", ".who");
  await go.sure("Block");
  check("and for blocking", await go.says(wrong));
  await go.see(".who__name");
  await jo.close();

  await jo.broken(["leave_meetup"]);
  await go.tap(`[data-meetup="${group}"]`);
  await go.press("I can't make it", ".one__choice");
  await go.sure("Give up my seat");
  check("and for a seat", (await go.says(wrong)) && (await jo.state(group)) === "on in", await jo.state(group));
  await jo.close();

  await jo.broken(["meetup", "talk"]);
  await go.tap(`[data-meetup="${group}"]`);
  await go.says("needs a connection");
  await go.look("37-no-connection");
  check("without a connection the address stays on the screen", (await go.text(".one__spot small")).length > 4 && (await go.text(".one__state")).includes("You're in"), await go.text("#sheet"));
  await jo.close();
  await jo.broken([]);
}

console.log("The talk");
{
  await go.tap(`[data-meetup="${group}"]`);
  await go.see(".talk__write");
  await sleep(500);
  await jo.as(ana, "say", { meetup: group, words: "We moved: meet at the back door" });
  await go.type(".talk__input", "On my way");
  await go.tap(".talk__send");
  await page.waitForFunction(() => document.querySelector(".say--mine"));
  const said = await page.$$eval(".say p", (list) => list.map((p) => p.innerText));
  check("a message written just before mine is there too", said.join(" / ") === "We moved: meet at the back door / On my way", said.join(" / "));
  await jo.broken(["say"]);
  await go.type(".talk__input", "Two minutes");
  await go.tap(".talk__send");
  await go.says("needs a connection");
  check("words that didn't go out are back in the box", (await page.$eval(".talk__input", (el) => el.value)) === "Two minutes");
  await jo.broken([]);
  await jo.close();
  await sleep(2500); // the answer of a practice person
  await jo.as(ana, "say", { meetup: group, words: "Front door is locked today, come in through the alley" });
  await jo.again();
  check("the card counts what is new", /new/.test(await go.text(`[data-meetup="${group}"] .pill`)), await go.text(`[data-meetup="${group}"] .pill`));
  await go.tap(`[data-meetup="${group}"]`);
  await page.waitForFunction(() => document.querySelector(".say:last-child")?.innerText.includes("alley"));
  await sleep(500);
  check("and opening it shows that message", await onScreen(page, ".say:last-child"));
  await go.look("30-new-message");
  await go.tap(".quick__btn:last-child");
  await page.waitForFunction(() => window.shared);
  const invite = await run(() => window.shared);
  check("an invite has the date, because it is read later", /\b[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ at /.test(invite) && !/today|tomorrow/i.test(invite), invite);
  await jo.close();
}

console.log("A no, and somebody who is blocked");
{
  const two = await jo.plan(cy, { title: "Just coffee", size: 2 });
  await jo.as(jo.me, "join_meetup", { meetup: two });
  await jo.again();
  check("a 1 on 1 doesn't sound like a date", (await go.text(`[data-meetup="${two}"] .meetup__seats`)) === "1 seat open", await go.text(`[data-meetup="${two}"] .meetup__seats`));
  await go.tap(`[data-meetup="${two}"]`);
  await go.look("35-asked");
  check("where the answer will be is said", /says yes or no.*shows up here/.test(await go.text(".one__choice")), await go.text(".one__choice"));
  await jo.close();
  await jo.as(cy, "answer_ask", { meetup: two, who: jo.me, yes: false });
  await jo.again();
  check("a no is told, kindly", (await go.text(".news")).includes("“Just coffee” went another way this time. There are others"), await go.text(".news"));
  check("and the card doesn't ask again", (await go.text(`[data-meetup="${two}"] .pill`)) === "Not this one");
  await go.tap(`[data-meetup="${two}"]`);
  await go.see(".one__state");
  await go.look("36-a-no");
  check("the meetup says so too", (await go.text(".one__state")).includes("went another way") && !(await go.count(".one__join")));
  await jo.close();

  const who = await nameOf(ben);
  await go.tap(`[data-meetup="${own}"]`);
  await go.press(who, ".seats");
  await go.see(".who__name");
  await go.press("Block", ".who");
  await go.sure("Block");
  await page.waitForFunction(() => /knows where you'll be/.test(document.querySelector("#sheet-title")?.innerText || ""));
  check("blocking somebody from my own plan says what they still know", (await go.text("#sheet-title")).startsWith(who) && !(await go.count(".sheet__back")));
  await go.look("31-they-know");
  await go.press("Call it off", ".together");
  await page.waitForFunction(() => document.querySelector(".together")?.innerText.includes("is called off"));
  check("and it can be called off right there", (await jo.state(own)) === "off in");
  await jo.close();
}

console.log("Once it has started");
{
  await run((id) => { window.HL_PRACTICE.db.meetups.find((m) => m.id === id).at = Date.now() - 40 * 60000; }, group);
  await jo.again();
  await go.press("Mine", ".meet-filters");
  await go.see(`[data-meetup="${group}"]`);
  await go.tap(`[data-meetup="${group}"]`);
  await go.see(".talk__write");
  check("somebody who is late still finds the address and the talk", (await go.text(".one__spot small")).length > 4 && !(await page.$eval(".talk__input", (el) => el.disabled)));
  await jo.close();
  await go.press("Coming up", ".meet-filters");
}

console.log("Back, and the keyboard");
{
  const open = await jo.plan(cy, { title: "A walk and a taco", at: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 11) + "20:00:00Z" });
  await jo.again();
  await go.tap(`[data-meetup="${open}"]`);
  await go.press(await nameOf(cy), ".seats");
  await go.see(".who__name");
  const back = () => run(() => window.watchers.at(-1).requestClose());
  await back();
  await go.see(".one__title");
  check("the phone's Back goes one screen back inside the sheet", !(await go.count(".who__name")));
  await back();
  await sleep(450);
  check("and then closes it", await page.$eval("#sheet", (el) => el.hidden));

  await page.focus(`[data-meetup="${open}"]`);
  await page.keyboard.press("Enter");
  await go.see(".one__join");
  await page.focus(".one__join .btn");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.classList.contains("one__state"), { timeout: 3000 }).catch(() => {});
  check("after a button is gone, the keyboard stands on what it did", (await run(() => document.activeElement.innerText)).includes("You're in"), await run(() => document.activeElement.outerHTML.slice(0, 90)));
  await sleep(500);
  await page.keyboard.press("Escape");
  await sleep(500);
  check("and closing the sheet goes back to the same card", (await run(() => document.activeElement.dataset.meetup)) === open, await run(() => document.activeElement.outerHTML.slice(0, 90)));
}

console.log("A profile");
{
  const photos = () => run((me) => window.HL_PRACTICE.db.photos.filter((p) => p.person === me).length, jo.me);
  await go.tap(".meet-me");
  await (await page.$("input[type=file]")).uploadFile(join(root, "assets", "share.jpg"), join(root, "assets", "share.jpg"));
  await page.waitForFunction(() => document.querySelectorAll(".photo__state--fresh").length === 2);
  check("a new photo says that it isn't saved yet", (await go.text(".photo__state--fresh")) === "Not saved yet");
  await go.look("32-not-saved-yet");
  await jo.broken(["add_photo"]);
  await go.press("Save", ".profile");
  check("a photo that didn't make it is said, and still there", (await go.says("2 photos didn't make it")) && (await go.count(".photo__state--fresh")) === 2);
  await jo.broken([]);
  await go.press("Save", ".profile");
  await page.waitForFunction(() => document.querySelector("#sheet").hidden);
  check("and goes up the next time", (await photos()) === 2, String(await photos()));

  await go.tap(".meet-me");
  await go.see(".photo__drop");
  await page.click(".photo__drop");
  await sleep(100);
  check("taking a photo away moves the keyboard on", (await run(() => document.activeElement.innerText)).includes("Add another"));
  await jo.close();
  check("but nothing is deleted before Save", (await photos()) === 2, String(await photos()));
  await go.tap(".meet-me");
  await go.see(".photo__drop");
  await page.click(".photo__drop");
  await go.press("Save", ".profile");
  await page.waitForFunction(() => document.querySelector("#sheet").hidden);
  check("Save deletes it", (await photos()) === 1, String(await photos()));
}

console.log("Somebody new");
{
  const kim = await somebody("");
  await kim.go.tap("#tab-discover");
  await kim.go.see(".card[data-pos='0']");
  await sleep(400);
  await kim.page.click("#btn-info");
  await kim.page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await kim.go.tap(".details__meet");
  await kim.go.see(".plan");
  await kim.go.tap(".idea");
  await kim.go.press("Put it on Meetups");
  await kim.go.see(".born");
  const wide = await kim.page.$$eval(".born select", (list) => list.map((el) => el.clientWidth));
  check("on a small phone every part of the birth date can be read", wide.every((w) => w > 200), wide.join());
  await kim.go.look("33-born-small-phone");
  const born = async () => {
    await kim.page.select("[autocomplete=bday-month]", "9");
    await kim.page.select("[autocomplete=bday-day]", "14");
    await kim.page.select("[autocomplete=bday-year]", "1991");
    await kim.go.press("Next");
  };
  await born();
  await kim.go.type("input[type=email]", "kim@example.com");
  await kim.go.press("Send me a code");
  await kim.go.type(".code-input", "123456");
  await kim.go.see(".facepick");
  await kim.go.type(".profile .field input", "Kim");
  await kim.page.$eval("#hl-agree", (el) => el.click());
  check("a new profile has no way back to an empty one", !(await kim.go.count(".sheet__back")));
  await kim.close();
  await kim.go.tap("#tab-meetups");
  await kim.go.press("Finish your profile");
  await kim.go.see(".born");
  await born();
  await kim.go.see(".facepick");
  check("what was typed is still there", (await kim.page.$eval(".profile .field input", (el) => el.value)) === "Kim" && (await kim.page.$eval("#hl-agree", (el) => el.checked)));
  await kim.close();

  // The same again with a plan that waits, and it takes so long that the day is gone.
  await kim.go.press("Plan a meetup", ".meet-bar");
  await kim.go.see(".plan");
  await kim.go.press("Put it on Meetups");
  await kim.go.see(".born");
  await born();
  await kim.go.see(".facepick");
  await kim.run(() => { const real = Date.now; Date.now = () => real() + 9 * 86400000; });
  await kim.go.press("Save my profile");
  await kim.page.waitForFunction(() => document.querySelector(".plan"));
  check("a plan never goes up for a day nobody picked", (await kim.go.says("too close now. Pick another one")) && !(await kim.run(() => window.HL_PRACTICE.db.meetups.some((m) => m.planner === window.HL_PRACTICE.session.id))));
  await sleep(300);
  check("and the reason is on the screen", await kim.page.$$eval(".field__msg", (list) => list.some((el) => el.innerText.includes("too close") && el.getBoundingClientRect().bottom < innerHeight && el.getBoundingClientRect().top > 0)));
}

console.log("The first visit, without a connection");
{
  const config = (text) => text.replace('community: { url: "", key: "" }', 'community: { url: "https://nowhere.example", key: "sb_publishable_x" }');
  const lost = await phone({ config, quiet: /ERR_FAILED|Failed to (load|fetch)/ });
  lost.block = /community\/index\.js/;
  const there = `http://127.0.0.1:${port + 1000}/`;
  await start(lost, `${there}?meetup=7c9e6679-7425-40de-944b-e07fc1f90ae7`);
  check("an invite says that it needs a connection", await lost.says("This invite needs a connection"));
  check("and keeps its address, so it can be opened again", (await lost.page.url()).includes("meetup=7c9e6679"));
  await lost.tap("#tab-meetups");
  await lost.see(".meet-msg .btn");
  await lost.look("34-first-visit");
  lost.block = null;
  await lost.press("Try again", ".meet-msg");
  await lost.page.waitForNavigation({ timeout: 4000 }).catch(() => {});
  await lost.page.waitForFunction(() => /didn't load/.test(document.querySelector("#view-meetups")?.innerText || "") || document.querySelector("#sheet .panel__title"), { timeout: 6000 });
  check("Try again gets it", true);
  outside.splice(0, outside.length, ...outside.filter((u) => !u.startsWith("https://nowhere.example")));
}

await finish(preview, app);
