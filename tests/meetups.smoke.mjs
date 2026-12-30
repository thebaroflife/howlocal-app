// Meetups in a phone-size browser. First without a backend (the tab stays away) and with one that doesn't answer,
// then all the way through in the practice version, with made-up people: getting in, joining, talking, planning,
// blocking, reporting, the desk, and leaving. Saves screenshots.
//   npm run build:preview && npm run test:meet
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
import { backend, check, finish, outside, phone, root, sleep, start } from "./phone.mjs";

const live = await startServer({ port: 8125, dir: root });
const preview = await startServer({ port: 8126, dir: join(root, "dist") });

/* ---- without a backend ---- */

for (const [when, to] of [["Without a backend", '{ url: "", key: "" }'], ["Before it opens", '{ url: "https://nowhere.example", key: "sb_publishable_x", open: false }']]) {
  console.log(when);
  const go = await phone({ quiet: /ERR_FAILED/, config: backend(to) });
  const loaded = [];
  go.page.on("request", (req) => loaded.push(new URL(req.url()).pathname));
  await start(go, "http://127.0.0.1:8125/?meetup=7c9e6679-7425-40de-944b-e07fc1f90ae7");
  await sleep(1800);
  check("there is no Meetups tab and no Feed", !(await go.page.$$eval("#tab-meetups, #tab-feed", (list) => list.some((el) => el.getClientRects().length))));
  check("nothing of Meetups is loaded", !loaded.some((p) => p.includes("/community/") && !/\/(open|faces)\.js$/.test(p)), loaded.filter((p) => p.includes("/community/")).join(", "));
  await go.page.click("#btn-info");
  await go.see(".details");
  check("a spot offers no meetup and no reviews", !(await go.count(".details__meet, .card__said")));
}

console.log("An early look");
{
  const go = await phone({ quiet: /ERR_FAILED|Failed to load/, config: backend('{ url: "https://nowhere.example", key: "sb_publishable_x", open: false }') });
  const tabs = () => go.page.$$eval("#tab-meetups, #tab-feed", (list) => list.filter((el) => el.getClientRects().length).length);
  await start(go, "http://127.0.0.1:8125/?early=1");
  check("the link shows both tabs on this phone", (await tabs()) === 2);
  check("and says so", await go.says("You're in early"));
  check("the address doesn't let anybody else in", !go.page.url().includes("early"), go.page.url());
  await go.page.goto("http://127.0.0.1:8125/");
  await go.see(".card[data-pos='0']");
  check("they are still there the next time", (await tabs()) === 2);
  await go.page.goto("http://127.0.0.1:8125/write.html?kind=question");
  check("the letter box can be tried too", await go.page.waitForFunction(() => !document.querySelector("#letter").hidden).then(() => true, () => false));
  await go.page.goto("http://127.0.0.1:8125/?early=0");
  await go.see(".card[data-pos='0']");
  check("and it can be ended", (await tabs()) === 0);
  await go.page.goto("http://127.0.0.1:8125/write.html?kind=question");
  check("then the letter box points to the form", /form for shop owners/.test(await go.page.$eval("#letter-off", (el) => el.innerText)));
  outside.splice(0, outside.length, ...outside.filter((u) => !u.startsWith("https://nowhere.example")));
}

console.log("With a backend that doesn't answer");
{
  const go = await phone({ quiet: /ERR_FAILED|Failed to load/, config: backend('{ url: "https://nowhere.example", key: "sb_publishable_x" }') });
  await start(go, "http://127.0.0.1:8125/");
  await go.tap("#tab-meetups");
  await go.see(".meet-msg");
  check("the tab says so in plain words", /didn't load.*connection/i.test(await go.text(".meet-msg")), await go.text(".meet-msg"));
  await go.look("00-no-connection");
  await go.tap("#tab-discover");
  await go.tap("#btn-save");
  check("swiping works on", await go.page.waitForFunction(() => document.querySelector("#saved-count")?.textContent.includes("1") || document.querySelector(".card[data-pos='0']"), {}).then(() => true));
  outside.splice(0, outside.length, ...outside.filter((u) => !u.startsWith("https://nowhere.example")));
}

/* ---- the practice version ---- */

console.log("Looking around without an account");
const go = await phone();
const { page } = go;
const practice = (fn, arg) => page.evaluate(fn, arg);
await start(go, "http://127.0.0.1:8126/preview.html?sky=day");
for (let i = 0; i < 3; i++) {
  await page.click("#btn-save");
  await sleep(420);
}
await go.tap("#tab-meetups");
await go.see(".meetup");
await go.look("01-tab");
const names = await practice(() => window.HL_PRACTICE.db.people.map((p) => p.name));
const seen = await go.text("#view-meetups");
check("nobody's name is shown to a stranger", !names.some((n) => new RegExp(`\\b${n}\\b`).test(seen)), names.filter((n) => new RegExp(`\\b${n}\\b`).test(seen)).join(", "));
const all = await go.count(".meetup");
await go.press("1 on 1", ".meet-filters");
const pairs = await page.$$eval(".meetup", (list) => list.map((el) => el.innerText));
check("the 1 on 1 filter works", pairs.length > 0 && pairs.length < all && pairs.every((t) => t.includes("1 on 1")));
await go.press("Coming up", ".meet-filters");
// A group somebody can still join, with somebody else in it besides the person who planned it.
const group = await practice(() => {
  const { db } = window.HL_PRACTICE;
  const seats = (m) => db.seats.filter((s) => s.meetup === m.id && s.state === "in").length;
  return db.meetups.find((m) => m.size > 2 && !m.ask && m.at > Date.now() + 86400000 && seats(m) > 1 && seats(m) < m.size).id;
});
await go.tap(`[data-meetup="${group}"]`);
await go.see(".one__join");
await go.look("02-meetup");
check("the talk is closed to strangers", !(await go.count(".talk")));
const strange = await go.text("#sheet");
check("the note and the names are kept back", !(await go.count(".one__note")) && !names.some((n) => new RegExp(`\\b${n}\\b`).test(strange)));

console.log("Getting in");
await go.press("I'm in", ".one__join");
await go.see(".born");
await go.look("03-birth-date");
await go.press("Next");
check("a birth date is needed", await go.says("Pick the month"));
const born = async (m, d, y) => {
  const [month, day, year] = await page.$$(".born select");
  await month.select(String(m));
  await day.select(String(d));
  await year.select(String(y));
  await go.press("Next");
};
await born(2, 31, 1990);
check("a day that doesn't exist is refused", await go.says("doesn't look right"));
await born(12, 31, new Date().getFullYear() - 18);
check("somebody of 17 is turned away", await page.waitForFunction(() => document.querySelector("#sheet-title").innerText.includes("for adults")).then(() => true, () => false));
await go.look("04-too-young");
await page.keyboard.press("Escape");
await sleep(400);
await go.tap(`[data-meetup="${group}"]`);
await go.press("I'm in", ".one__join");
await sleep(300);
check("and can't simply try another date", (await go.text("#sheet-title")).includes("for adults"));
await practice(() => Object.keys(localStorage).filter((k) => k.includes("hl.young")).forEach((k) => localStorage.removeItem(k)));
await page.keyboard.press("Escape");
await sleep(400);
await go.tap(`[data-meetup="${group}"]`);
await go.press("I'm in", ".one__join");
await go.see(".born");
await born(5, 14, 1991);
await go.see("input[type=email]");
await go.look("05-email");
await go.type("input[type=email]", "not an address");
await go.press("Send me a code");
check("an address that isn't one is refused", await go.says("doesn't look like an email"));
await go.type("input[type=email]", "jo@example.com");
await go.press("Send me a code");
await go.see(".code-input");
await go.look("06-code");
await page.type(".code-input", "999999");
check("a wrong code is refused", await go.says("isn't right"));
await go.type(".code-input", "123456");
await go.see(".facepick");
await go.look("07-profile");

const pics = mkdtempSync(join(tmpdir(), "hl-meet-"));
const small = join(pics, "small.png");
writeFileSync(small, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const file = await page.$("input[type=file]");
await file.uploadFile(small);
check("a tiny photo is refused", await go.says("too small"));
await file.uploadFile(join(root, "assets", "share.jpg"));
await page.waitForFunction(() => document.querySelectorAll(".photo__pic img").length === 1);
await file.uploadFile(join(root, "assets", "share.jpg"), join(root, "assets", "share.jpg"), join(root, "assets", "share.jpg"));
await page.waitForFunction(() => document.querySelectorAll(".photo__pic img").length === 3);
check("three photos is the most", (await go.says("Three photos is the most")) && !(await go.count(".photo--add")));
await go.look("08-profile-photos");
await page.$$eval(".photo__drop", (list) => list[2].click());
await page.$$eval(".photo__drop", (list) => list[1].click());
await go.press("Save my profile");
check("a name is needed", await go.says("What do people call you?"));
await page.type(".profile .field input", "Jo 555 123 4567");
await go.press("Save my profile");
check("the house rules have to be agreed to", await go.says("agree to the house rules"));
await page.$eval("#hl-agree", (el) => el.click());
await go.press("Save my profile");
check("a phone number as a name is refused", await go.says("Leave out phone numbers"));
await go.type(".profile .field input", "Jo");
await go.press("Save my profile");
await go.see(".talk__write");
check("and the seat they came for is theirs", (await go.text(".one__state")).includes("You're in"));
await go.look("09-joined");

console.log("The talk");
await go.type(".talk__input", "Look at www.example.com for the menu");
await go.tap(".talk__send");
check("a link is refused", await go.says("Links aren't allowed"));
await go.type(".talk__input", "Hi! I'm the one in the green hat.");
await page.keyboard.press("Enter");
check("a message shows up", await page.waitForFunction(() => document.querySelector(".say--mine")?.innerText.includes("green hat")).then(() => true, () => false));
const planner = await practice((id) => window.HL_PRACTICE.db.meetups.find((m) => m.id === id).planner, group);
await practice(([id, who]) => window.HL_PRACTICE.as(who).rpc("say", { meetup: id, words: "See you there, Jo." }), [group, planner]);
check("an answer comes in by itself", await page.waitForFunction(() => [...document.querySelectorAll(".say:not(.say--mine)")].some((el) => el.innerText.includes("See you there")), { timeout: 9000 }).then(() => true, () => false));
await go.look("10-talk");

console.log("Somebody else's profile");
await go.tap(".seats .seat");
await go.see(".who__name");
await go.look("11-person");
await go.press("Report", ".who");
await go.see(".reasons");
await go.press("Send the report");
check("a report needs a reason", await go.says("Pick what's wrong"));
await go.press("Threats, or I felt unsafe", ".reasons");
check("911 comes first when it's urgent", await page.waitForFunction(() => document.querySelector(".sticker--warn:not([hidden])")?.innerText.includes("911")).then(() => true, () => false));
await go.look("12-report");
await go.press("Send the report");
await page.waitForFunction(() => document.querySelector("#sheet-title").innerText.includes("Thanks"));
check("the report is at the desk", (await practice(() => window.HL_PRACTICE.db.reports.length)) === 1);
await page.keyboard.press("Escape");
await sleep(400);

console.log("Planning");
await go.tap("#tab-discover");
await go.see(".card[data-pos='0']");
await page.click("#btn-info");
await go.see(".details__meet");
await go.look("13-spot");
await go.tap(".details__meet");
await go.see(".plan .withs");
await go.look("14-plan");
await go.press("Put it on Meetups");
check("a plan needs a name", await go.says("Say in a few words"));
await go.tap(".idea");
await go.press("1 on 1", ".withs");
await go.press("Put it on Meetups");
await page.waitForFunction(() => document.querySelector(".one__state")?.innerText.includes("Your plan is up"));
check("the way to it is clear: tell a friend, the calendar, an invite", (await go.text(".quick")).replace(/\s/g, "") === "TellafriendCalendarInvite", await go.text(".quick"));
await sleep(900);
await go.look("15-planned");
await page.keyboard.press("Escape");
await sleep(400);
await go.tap("#tab-meetups");
await go.see(".meetup");
// The practice people answer a new plan by themselves after a moment.
check("somebody asks to join, and the tab says so", await page.waitForFunction(() => document.querySelector(".news")?.innerText.includes("asks to join") && !document.querySelector("#meetups-count").hidden, { timeout: 15000 }).then(() => true, () => false));
await go.look("16-news");
await go.tap(".news__row");
await go.see(".asking");
await go.look("17-asking");
await go.press("Yes", ".asking");
await page.waitForFunction(() => document.querySelectorAll(".seats .seat:not(.seat--plain)").length === 2);
check("a yes fills the seat", (await go.text(".one__state")).includes("Your plan is on"));
await go.press("Call it off", ".one__choice");
await go.sure("No, go back");
await go.see(".one__title");
await go.press("Call it off", ".one__choice");
await go.sure("Call it off");
await page.waitForFunction(() => !document.querySelector("#sheet .one__title"));
check("a plan can be called off", (await practice(() => window.HL_PRACTICE.db.meetups.filter((m) => m.planner === window.HL_PRACTICE.session.id && m.state === "off").length)) === 1);

console.log("Blocking");
await sleep(400);
await go.tap(`[data-meetup="${group}"]`);
const other = await practice(([id, planner]) => window.HL_PRACTICE.db.people.find((p) => p.id === window.HL_PRACTICE.db.seats.find((s) => s.meetup === id && s.state === "in" && ![planner, window.HL_PRACTICE.session.id].includes(s.person)).person).name, [group, planner]);
await go.press(other, ".seats");
await go.see(".who__name");
await go.press("Block", ".who");
await go.sure("Block");
await page.waitForFunction(() => /both in this one/.test(document.querySelector("#sheet-title")?.innerText || ""));
await go.look("18-blocked");
await go.press("Give up my seat");
await page.waitForFunction(() => document.querySelector(".together")?.innerText.includes("You're out of"));
await go.press("Done");
await sleep(500);
await practice((id) => window.HL_PRACTICE.rpc("block_person", { who: id }), planner);
await go.tap("#tab-discover");
await go.tap("#tab-meetups");
await go.gone(`[data-meetup="${group}"]`);
check("the plans of somebody who is blocked are gone from the list", true);

console.log("The desk");
await practice(() => {
  const c = window.HL_PRACTICE;
  c.putAtDesk(c.session.id);
  return c.as(null).rpc("write_to_desk", { letter: { kind: "private", name: "Ana Example", reach: "ana@example.com", words: "A photo of me is on somebody's profile. I never said yes to that." } });
});
await go.tap("#tab-discover");
await go.tap("#tab-meetups");
await go.tap(".meet-in--desk");
await go.see(".desk__case");
await go.look("19-desk");
await go.type(".desk__find input", names.find((n) => n.length > 2).slice(0, 3));
await go.press("Find", ".desk__find");
await go.see(".desk__found .desk__case");
await page.$eval(".desk__found", (el) => el.scrollIntoView({ block: "center" }));
await go.look("20-desk-found");
const mine = await practice(() => window.HL_PRACTICE.db.photos.find((p) => p.person === window.HL_PRACTICE.session.id).id);
await practice((id) => window.HL_PRACTICE.rpc("desk_photo", { photo: id, ok: true }), mine);
await page.keyboard.press("Escape");
await sleep(400);

console.log("My profile, and leaving");
await go.tap("#tab-discover");
await go.tap("#tab-meetups");
await go.tap(".meet-me");
await go.see(".photo__pic img");
await go.look("21-me");
await go.type(".profile .field input", "Joey");
await page.$$eval("#sheet .btn", (list) => list.find((b) => b.innerText.trim() === "Save").click());
await page.waitForFunction(() => window.HL_PRACTICE.db.people.some((p) => p.name === "Joey"));
check("a profile can be changed", true);
await sleep(700);
await go.tap(".meet-me");
await go.press("Delete my account");
await go.sure("Delete it");
await page.waitForFunction(() => document.querySelector("#view-meetups .meet-in")?.innerText === "Sign in");
const left = await practice(() => {
  const { db } = window.HL_PRACTICE;
  return [db.people.some((p) => p.name === "Joey"), db.photos.length, db.talk.some((t) => /green hat/.test(t.words)), Object.keys(db.files).length];
});
check("an account can be deleted, with its photo and its words", !left[0] && !left[2], JSON.stringify(left));
await go.see(".meetup");
await go.look("22-signed-out");

/* ---- other sizes ---- */

console.log("Other screens");
await page.setViewport({ width: 320, height: 568, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await sleep(400);
await go.look("23-small-phone");
await go.tap(".meetup");
await go.see(".one__title");
await go.look("24-small-phone-meetup");
await page.keyboard.press("Escape");
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await sleep(500);
await go.look("25-computer");

await finish(live, preview);
