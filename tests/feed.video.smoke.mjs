// A video in a review, from the phone's own picker to somebody watching it: made smaller on the phone, cut at 20
// seconds, without the place it was filmed at. In a phone-size browser, practice version. The clip is made up: a square
// that moves, 22 seconds, 1280x720, with a location written into the file.
//   npm run build:preview && npm run test:feed:video
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
import { check, finish, person, root, sleep } from "./phone.mjs";

const preview = await startServer({ port: 8120, dir: join(root, "dist") });
const clip = join(root, "tests", "fixtures", "clip.webm");
check("the clip knows where it was filmed", readFileSync(clip).includes("+34.0522-118.2437"));
// A video that is taken away halfway leaves one frame for the browser to clean up, and Mediabunny says so. One that is
// sent leaves none.
const quiet = /VideoSample was garbage collected/;
const jo = await person("Jo", "jo@example.com", { home: "http://127.0.0.1:8120/preview.html?sky=day", tab: "#tab-feed", first: ".feed .post", view: "#view-feed", name: "feed", quiet });
const { go, page, run } = jo;

console.log("Picking it");
await go.tap("#tab-discover");
await go.tap("#btn-been");
await go.tap(".toast__btn");
await go.see(".goback");
await go.press("Yes", ".goback");
const picker = () => page.$("#sheet input[type=file]");
await (await picker()).uploadFile(clip);
await go.see("#sheet .photo--busy");
check("it says what it is doing", /Making it smaller/.test(await go.text("#sheet .photo--busy")));
await go.look("39-video-busy");
await go.tap("#sheet .photo--busy .photo__drop");
await sleep(500);
check("the wrong one can be taken away before it is ready", !(await go.count("#sheet .photo--busy, #sheet .photo img")) && !(await page.$$eval("#sheet .field__msg", (l) => l.map((e) => e.innerText).join(""))));
await (await picker()).uploadFile(clip);
await go.see("#sheet .photo--busy");
await go.press("Post my review", "#sheet");
check("sending waits until the video is ready", await go.says("your video is still getting ready"));
await page.waitForFunction(() => document.querySelector("#sheet .photo__state--fresh img, #sheet .photo img") && !document.querySelector("#sheet .photo--busy"), { timeout: 40000 });
check("only the first 20 seconds, and it says so", await go.says("The first 20 seconds are used."));
await (await picker()).uploadFile(clip);
check("one video is the most", await go.says("One video is the most.") && (await go.count("#sheet .photo__state--fresh")) === 1);
await go.look("40-video-picked");

console.log("Sending it");
await go.press("Post my review", "#sheet");
await go.see(".said__list .post");
const m = await run(() => window.HL_PRACTICE.db.media.at(-1));
check("it is a video with its still", m.kind === "video" && /\.mp4$/.test(m.path) && /\.jpg$/.test(m.poster) && m.secs === 20, JSON.stringify(m));
check("960 pixels wide", m.w === 960 && m.h === 540, `${m.w}x${m.h}`);
const file = await run(async (path) => {
  const bytes = new Uint8Array(await (await fetch(await window.HL_PRACTICE.photo(path, "reviews"))).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 30000) text += String.fromCharCode(...bytes.subarray(i, i + 30000));
  return { size: bytes.length, mp4: text.slice(4, 8) === "ftyp", place: /34\.05|118\.24|\xa9xyz|Filmed at home|location/i.test(text), sound: text.includes("soun") };
}, m.path);
check("an MP4 with its sound", file.mp4 && file.sound, JSON.stringify(file));
check("small enough for the backend", file.size > 10000 && file.size < 5_000_000, String(file.size));
check("where it was filmed stayed on the phone", !file.place);
await go.look("41-video-sent");
await jo.close();

console.log("Watching it");
await run(() => { const { db } = window.HL_PRACTICE; for (const x of db.media) if (x.state === "waiting") x.state = "ok"; });
await jo.again();
const post = `[data-review="${m.review}"]`;
await go.see(`${post} .reel__play`);
await page.$eval(post, (el) => el.scrollIntoView({ block: "center" }));
check("the play button is in the middle", await page.$eval(`${post} .reel__one`, (el) => {
  const [box, btn] = [el, el.querySelector(".reel__play .icon")].map((e) => e.getBoundingClientRect());
  return Math.abs(box.left + box.width / 2 - btn.left - btn.width / 2) < 2 && Math.abs(box.top + box.height / 2 - btn.top - btn.height / 2) < 2;
}));
await go.look("42-video-in-the-feed");
await go.tap(`${post} .reel__play`);
await page.waitForFunction((sel) => { const v = document.querySelector(`${sel} video`); return v && v.currentTime > 0.3 && v.duration > 19 && v.duration < 21; }, { timeout: 12000 }, post);
check("it plays", true);
const posts = await go.count(".feed .post");
await run(async () => {
  const c = window.HL_PRACTICE;
  const who = c.db.examples[0];
  await c.as(who).rpc("heart", { review: c.db.media.at(-1).review, yes: true });
  const { id, lat, lon } = c.db.places.find((p) => !c.db.reviews.some((r) => r.person === who && r.place === p.id));
  await c.as(who).rpc("save_review", { what: { place: { id, lat, lon }, again: true, words: "Went right after.", feed: true } });
  for (const fn of c.newsFns()) fn();
});
await page.waitForFunction((n) => document.querySelectorAll(".feed .post").length === n + 1, {}, posts);
check("and keeps playing while another review comes in", await page.$eval(`${post} video`, (v) => !v.paused && v.currentTime > 0.3));

await finish(preview);
