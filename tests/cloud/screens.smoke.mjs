// Two phones and the desk, on the real screens, against the test copy of the backend: the code comes by email,
// the photo goes through the file storage, and everything is said and done by tapping.
// Needs the test copy (see docs/community.md): supabase start, then npm run test:cloud:ui.
import puppeteer from "puppeteer-core";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../../scripts/serve.mjs";
import { KEY, URL_, call, mod, serveListings, sql, wipe, wipeFiles } from "./stack.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const shots = join(root, "tests", "screens");
mkdirSync(shots, { recursive: true });
const MAIL = "http://127.0.0.1:15424/api/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
let good = 0;
function check(name, ok, detail = "") {
  if (ok) good += 1;
  else bad += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `  (${detail})`}`);
}

wipe();
await wipeFiles();
await fetch(`${MAIL}/messages`, { method: "DELETE" });
const listings = await serveListings();
const site = await startServer({ port: 8127, dir: root });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars"] });
const problems = [];

async function mailedCode(email) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAIL}/messages`)).json();
    const found = messages.find((m) => m.To[0].Address === email && !m.seen);
    if (found) {
      const mail = await (await fetch(`${MAIL}/message/${found.ID}`)).json();
      await fetch(`${MAIL}/messages`, { method: "DELETE", body: JSON.stringify({ IDs: [found.ID] }) });
      return { subject: mail.Subject, code: mail.HTML.match(/>(\d{6})</)[1] };
    }
    await sleep(150);
  }
  throw new Error(`no email for ${email}`);
}

async function phone(name) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" });
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = req.url();
    // This browser can't make H.264, the format phones send. The test copy also takes the free one it can make.
    if (url.endsWith("/js/community/review.js")) return req.respond({ contentType: "text/javascript", body: readFileSync(join(root, "js", "community", "review.js"), "utf8").replace(': ["avc"] })', ': ["avc", "vp9"] })') });
    if (url.endsWith("/js/config.js")) return req.respond({ contentType: "text/javascript", body: readFileSync(join(root, "js", "config.js"), "utf8").replace(/community: \{ url: "[^"]*", key: "[^"]*"[^}]*\}/, `community: { url: "${URL_}", key: "${KEY}" }`) });
    if (/^(data|blob):/.test(url) || url.startsWith("http://127.0.0.1:")) return req.continue();
    return req.abort();
  });
  page.on("pageerror", (err) => problems.push(`${name}: ${err.message}`));
  page.on("response", (res) => {
    if (res.status() >= 400 && !/favicon|street/.test(res.url())) problems.push(`${name}: ${res.status()} ${res.request().method()} ${new URL(res.url()).pathname}`);
  });
  page.setDefaultTimeout(8000);
  // Finds it and taps it. A sheet slides in and the list is drawn again when news arrives, so this may take a
  // second try.
  const hit = async (find) => {
    for (let i = 0; ; i++) {
      try {
        const el = await find();
        await el.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
        await sleep(60);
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
    see: (sel) => page.waitForSelector(sel, { visible: true }),
    tap: (sel) => hit(() => go.see(sel)),
    press: (words, inside = "body") => hit(async () => (await page.waitForFunction((w, i) => [...document.querySelectorAll(`${i} button`)].find((b) => b.innerText.trim().startsWith(w) && b.getClientRects().length), {}, words, inside)).asElement()),
    text: (sel) => page.$eval(sel, (el) => el.innerText.replace(/\s+/g, " ").trim()).catch(() => ""),
    until: (words, sel = "body") => page.waitForFunction((w, s) => [...document.querySelectorAll(s)].some((el) => el.innerText.includes(w)), {}, words, sel).then(() => true, () => false),
    sure: async (words) => {
      await page.waitForFunction((w) => { const all = [...document.querySelectorAll("#sheet .btn")]; return all.length === 2 && all.some((b) => b.innerText.trim() === w); }, {}, words);
      await sleep(320);
      await page.evaluate((w) => [...document.querySelectorAll("#sheet .btn")].find((b) => b.innerText.trim() === w).click(), words);
    },
    shut: async () => {
      await page.keyboard.press("Escape");
      await sleep(420);
    },
    tab: async () => {
      await go.tap("#tab-discover");
      await go.tap("#tab-meetups");
    },
    shot: async (file) => {
      await sleep(350);
      await page.screenshot({ path: join(shots, `cloud-${file}.png`) });
    },
    async profile(first, photo = null) {
      await go.see(".born");
      const [month, day, year] = await page.$$(".born select");
      await month.select("5");
      await day.select("14");
      await year.select("1991");
      await go.press("Next");
      await go.see("input[type=email]");
      const email = `${first.toLowerCase()}@example.test`;
      await page.type("input[type=email]", email);
      await go.press("Send me a code");
      await go.see(".code-input");
      const { code, subject } = await mailedCode(email);
      go.subject = subject;
      await page.type(".code-input", code);
      await go.press("Let me in"); // how long a code is isn't in the settings here, so nothing goes off by itself
      await go.see(".facepick");
      if (photo) {
        await (await page.$("input[type=file]")).uploadFile(photo);
        await go.see(".photo__pic img");
      }
      await page.type(".profile .field input", first);
      await page.$eval("#hl-agree", (el) => el.click());
      await go.press("Save my profile");
    },
  };
  await page.goto("http://127.0.0.1:8127/");
  await page.waitForSelector("#start-form .zip-input", { visible: true });
  await page.type("#start-form .zip-input", "90012");
  await page.click("#start-form button[type=submit]");
  await go.see(".card[data-pos='0']");
  return go;
}

try {
  console.log("Ana plans one");
  const ana = await phone("Ana");
  await ana.page.click("#btn-info");
  await ana.tap(".details__meet");
  await ana.see(".plan .withs");
  const spot = await ana.text(".plan .spot b");
  await ana.tap(".idea");
  const title = await ana.page.$eval(".plan .field input", (el) => el.value);
  await ana.press("Put it on Meetups");
  await ana.profile("Ana", join(root, "assets", "share.jpg"));
  check("the code came by email", /^\d{6} is your HowLocal code$/.test(ana.subject), ana.subject);
  check("the plan went up by itself after the profile", await ana.until("Your plan is up", ".one__state"));
  await ana.shot("01-planned");
  const row = JSON.parse(sql("select json_build_object('id', m.id, 'title', m.title, 'spot', p.name, 'size', m.size) from hl.meetups m join hl.places p on p.id = m.place"));
  check("the backend took the spot from the app's own listings", row.title === title && spot.startsWith(row.spot.slice(0, 6)), JSON.stringify(row));
  check("the photo waits for somebody to look", sql("select state from hl.photos") === "waiting");
  const stored = Number(sql("select (metadata->>'size')::int from storage.objects where bucket_id='people'"));
  check("the photo was made smaller on the phone", stored > 5000 && stored < 700000, String(stored));

  console.log("Ben finds it through the link");
  const ben = await phone("Ben");
  await ben.page.goto(`http://127.0.0.1:8127/?meetup=${row.id}`);
  await ben.see(".one__join");
  check("a stranger sees the plan, not who", (await ben.text(".one__title")) === title && !(await ben.text("#sheet")).includes("Ana"));
  await ben.press("I'm in", ".one__join");
  await ben.profile("Ben");
  check("and is in after making a profile", await ben.until("You're in", ".one__state"));
  await ben.see(".talk__write");
  await ben.page.type(".talk__input", "Hi Ana, I'll bring the good mood.");
  await ben.tap(".talk__send");
  check("Ben's words show up for Ben", await ben.until("good mood", ".say--mine"));
  await ben.shot("02-joined");

  console.log("Ana hears about it");
  check("Ben turns up in the open meetup by himself", await ana.page.waitForFunction(() => document.querySelector(".seats")?.innerText.includes("Ben"), { timeout: 26000 }).then(() => true, () => false));
  check("so do his words", await ana.until("good mood", ".say"));
  await ana.page.type(".talk__input", "See you at the door!");
  await ana.tap(".talk__send");
  check("and Ben reads the answer", await ben.page.waitForFunction(() => document.querySelector(".talk")?.innerText.includes("See you at the door"), { timeout: 9000 }).then(() => true, () => false));
  await ana.shut();
  await ana.tap("#tab-meetups");
  check("the news says so too", await ana.until("Ben is in for", ".news"));
  await ana.shot("03-news");

  console.log("The desk looks at the photo");
  const desk = await phone("Desk");
  await desk.tap("#tab-meetups");
  await desk.press("Sign in", ".meet-head");
  await desk.press("Make a profile");
  await desk.profile("Dee");
  await sleep(500);
  mod({ id: sql("select id from hl.people where name='Dee'") });
  await desk.tab();
  await desk.tap("#view-meetups .meet-in--desk");
  await desk.see(".desk__photo .desk__pic img");
  await desk.shot("04-desk");
  await desk.press("OK", ".desk__photo");
  check("the desk is empty again", await desk.until("Nothing is waiting", ".desk"));
  await ben.shut();
  await ben.tab();
  await ben.tap(`[data-meetup="${row.id}"]`);
  await ben.see(".seats .seat .av img");
  check("now Ben sees Ana's photo", await ben.page.$eval(".seats .seat .av img", (el) => el.naturalWidth > 100 || new Promise((r) => { el.onload = () => r(el.naturalWidth > 100); })));
  await ben.tap(".seats .seat");
  await ben.see(".who__photo img");
  await ben.shot("05-person");

  console.log("Ana writes about it, with a photo and a video");
  await ana.tap("#tab-discover");
  await ana.tap("#btn-been");
  await ana.tap(".toast__btn");
  await ana.see(".goback");
  await ana.press("Yes", ".goback");
  await ana.page.type("#sheet textarea", "The window table is the one to get.");
  await (await ana.page.$("#sheet input[type=file]")).uploadFile(join(root, "assets", "share.jpg"), join(root, "tests", "fixtures", "clip.webm"));
  await ana.page.waitForFunction(() => document.querySelectorAll("#sheet .photo__state--fresh").length === 2, { timeout: 40000 });
  await ana.press("Post my review", "#sheet");
  check("the review is up", await ana.until("The window table", ".said__list"));
  await ana.shot("06-review");
  check("with its photo and its video, waiting for the desk", sql("select string_agg(kind || ' ' || state || ' ' || w || 'x' || h || ' ' || secs, ', ' order by kind) from hl.media") === "photo waiting 1080x567 0, video waiting 960x540 20", sql("select string_agg(kind || ' ' || state || ' ' || w || 'x' || h || ' ' || secs, ', ' order by kind) from hl.media"));
  check("three files, none of them big", sql("select count(*) || ' ' || (max((metadata->>'size')::int) < 5000000) from storage.objects where bucket_id='reviews'") === "3 true");
  await ana.shut();

  console.log("The desk, then somebody without an account");
  await desk.shut();
  await desk.tab();
  await desk.tap("#view-meetups .meet-in--desk");
  await desk.see(".desk__photo");
  await desk.shot("07-desk-reviews");
  await desk.press("OK", ".desk__photo");
  await desk.page.waitForFunction(() => document.querySelectorAll(".desk__photo").length === 1);
  await desk.press("OK", ".desk__photo");
  check("both are looked at", await desk.until("Nothing is waiting", ".desk"));
  const guest = await phone("Guest");
  await guest.tap("#tab-feed");
  await guest.see(".feed .post .reel__one img");
  check("a stranger sees the review and its photo", (await guest.text(".feed .post")).includes("Ana went to") && (await guest.page.$eval(".feed .post .reel__one img", (el) => el.naturalWidth)) > 100);
  await guest.shot("08-feed");
  await guest.tap(".feed .post .reel__play");
  check("and can play the video", await guest.page.waitForFunction(() => document.querySelector(".feed .post video")?.currentTime > 0.3, { timeout: 12000 }).then(() => true, () => false));
  await ben.shut();
  await ben.tap("#tab-feed");
  await ben.tap(".feed .post__act--heart");
  await ben.page.waitForFunction(() => document.querySelector(".feed .post__act--heart").getAttribute("aria-pressed") === "true");
  await ben.tap(".feed .post__act[data-keep^=talk]");
  await ben.see(".read .talk__input");
  await ben.page.type(".talk__input", "Is it loud on Fridays?");
  await ben.tap(".talk__send");
  check("Ben likes it and asks something", await ben.until("loud on Fridays", ".read .say--mine"));
  await ana.tap("#tab-discover");
  await ana.tap("#tab-feed");
  check("Ana hears about it", (await ana.until("Ben", "#view-feed .news")) && (await ana.until("loud on Fridays", ".feed .post__last")));
  await ana.shot("09-feed-news");

  console.log("Ben leaves for good");
  await ben.shut();
  await ben.tab();
  await ben.tap("#view-meetups .meet-me");
  await ben.press("Delete my account");
  await ben.sure("Delete it");
  check("he is signed out", await ben.until("Sign in", "#view-meetups .meet-head"));
  check("and nothing of his is left", sql("select (select count(*) from auth.users where email='ben@example.test') + (select count(*) from hl.people where name='Ben') + (select count(*) from hl.talk where words like '%good mood%')") === "0");

  console.log("Ana calls it off and leaves too");
  await ana.tab();
  await ana.tap(`[data-meetup="${row.id}"]`);
  await ana.press("Call it off", ".one__choice");
  await ana.sure("Call it off");
  await sleep(600);
  check("nobody sees the plan any more", (await call("/rest/v1/rpc/meetups", { body: {} })).data.meetups.length === 0);
  await ana.tab();
  await ana.tap("#view-meetups .meet-me");
  await ana.see(".photo__pic img");
  await ana.press("Delete my account");
  await ana.sure("Delete it");
  check("Ana is signed out", await ana.until("Sign in", "#view-meetups .meet-head"));
  check("her photo file is gone", sql("select count(*) from storage.objects where bucket_id='people'") === "0");
  check("and so is what she wrote, with its files", sql("select (select count(*) from hl.reviews) + (select count(*) from hl.media) + (select count(*) from hl.answers) + (select count(*) from storage.objects where bucket_id='reviews')") === "0", sql("select (select count(*) from hl.reviews) || ' ' || (select count(*) from hl.media) || ' ' || (select count(*) from storage.objects where bucket_id='reviews')"));
} catch (err) {
  bad += 1;
  console.log(` FAIL  stopped: ${err.stack.split("\n").slice(0, 6).join("\n")}`);
  for (const [i, page] of (await browser.pages()).entries()) await page.screenshot({ path: join(shots, `cloud-stopped-${i}.png`) }).catch(() => {});
}
check("nothing went wrong in the pages", !problems.length, [...new Set(problems)].slice(0, 6).join(" | "));
console.log(`\n${good} of ${good + bad} checks passed`);
await browser.close();
site.close();
listings.close();
process.exit(bad ? 1 : 0);
