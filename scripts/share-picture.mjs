// Draws the picture people see when somebody shares a HowLocal link (assets/share.jpg, 1200 x 630), from the
// app's own town, logo and scenes. It names no business. Run it again after changing the look:
//   CHROME_PATH=/path/to/chrome node scripts/share-picture.mjs
import puppeteer from "puppeteer-core";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";
import { momentOf } from "../js/moments.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CARDS = [
  { id: "share-records", group: "music", label: "Record store" },
  { id: "share-coffee-3", group: "coffee", label: "Coffee shop" },
  { id: "share-pizza-2", group: "eat", label: "Pizza place" },
];
const card = ({ id, group, label }, i) => `<div class="c c${i}"><div class="p">${momentOf({ id, group, label }).svg}</div><b>${label}</b></div>`;
const html = `<!DOCTYPE html><meta charset="utf-8"><base href="/"><link rel="stylesheet" href="css/app.css"><style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#6CC03C url(assets/town-day.svg) -40px -96px/560px auto}
.awn{position:absolute;inset:0 0 auto;height:58px;background:radial-gradient(circle at 50% 0,#fff 0 48px,transparent 49px) 0 0/200px 58px repeat-x,radial-gradient(circle at 50% 0,#FEC300 0 48px,transparent 49px) 100px 0/200px 58px repeat-x;filter:drop-shadow(0 4px 0 #001849)}
.l{position:absolute;left:62px;top:92px;width:520px;text-align:center}
.l img{width:236px;height:236px;box-sizing:border-box;border-radius:52px;border:7px solid #fff;background:#001849;box-shadow:0 0 0 5px #001849,0 12px 0 2px #001849;display:block;margin:0 auto}
.w{font:400 96px/1 "Lilita One";margin:34px 0 0;color:#fff;-webkit-text-stroke:20px #001849;paint-order:stroke fill;letter-spacing:.5px}.w i{font-style:normal;color:#FEC300}
.s{display:inline-block;margin-top:22px;background:#fff;color:#001849;border-radius:26px;padding:15px 26px 16px;font:600 27px/1.25 Poppins;box-shadow:0 0 0 5px #001849,0 8px 0 2px #001849}
.c{position:absolute;width:372px;background:#fff;border-radius:34px;padding:12px 12px 16px;box-shadow:0 0 0 5px #001849,0 12px 0 2px #001849}
.p{height:330px;border-radius:24px;overflow:hidden}.p svg{width:100%;height:100%;display:block}
.c b{display:block;font:400 38px/1 "Lilita One";color:#001849;padding:15px 8px 2px}
.c0{left:606px;top:116px;transform:rotate(-13deg)}.c1{left:796px;top:106px;transform:rotate(12deg)}.c2{left:702px;top:104px;transform:rotate(-1.5deg)}
.b{position:absolute;top:530px;width:84px;height:84px;border-radius:50%;border:6px solid #fff;box-shadow:0 0 0 5px #001849,0 8px 0 2px #001849;display:grid;place-items:center}
.b svg{width:44px;height:44px}.x{left:770px;background:#E8432E}.y{left:920px;background:#FEC300}
</style><div class="awn"></div>
<div class="l"><img src="assets/brand/howlocal-icon.png" alt=""><div class="w">How<i>Local</i></div><div class="s">Swipe the independent shops<br>and restaurants near you</div></div>
${CARDS.map(card).join("")}
<div class="b x"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg></div>
<div class="b y"><svg viewBox="0 0 24 24" fill="#001849"><path d="M12 1.5a8 8 0 0 0-8 8c0 6 8 13 8 13s8-7 8-13a8 8 0 0 0-8-8z"/><path fill="#FEC300" d="M12 5.2l1.4 2.8 3.1.5-2.2 2.2.5 3.1-2.8-1.5-2.8 1.5.5-3.1L7.5 8.5l3.1-.5z"/></svg></div>`;

const PORT = 8129;
const server = await startServer({ port: PORT, dir: root });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630 });
await page.goto(`http://127.0.0.1:${PORT}/manifest.webmanifest`);
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, "assets", "share.jpg"), type: "jpeg", quality: 88 });
await browser.close();
server.close();
console.log("assets/share.jpg");
