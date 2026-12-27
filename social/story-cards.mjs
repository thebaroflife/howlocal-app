// HowLocal daily story cards (from Dec 23, 2026): four 1080x1920 PNGs, one per profile highlight, in the
// storefront look of the weekly videos (the business's name as a shop sign, our awning in its colors).
// Photos are frames cut from our own weekly videos, so nothing new has to be licensed or fact-checked.
//
//   node social/story-cards.mjs frames <video.mp4> <out folder>
//       saves sheet.jpg (8 stills), end.jpg (the end card), crop-1.jpg … crop-8.jpg (the clean part of the
//       photo, no words on it) and frames.json (the look, and the sign's colors read off the end card)
//   node social/story-cards.mjs render <spec.json> <out folder>
//       writes <date>-story-pickone.png, -story-youlocal.png, -story-ab.png, -story-toppicks.png
//
// The spec (photo paths are relative to the spec file):
// { "date": "2026-12-23",
//   "businesses": { "iliad": { "name": "The Iliad Bookshop", "info": "5400 Cahuenga Blvd, North Hollywood",
//                              "board": "#FFFFFF", "ink": "#E03E3C", "a": "#E64946", "key": "#D63836" } },
//   "pickone":  { "sub": "Books or pie?", "question": "Which one first?",
//                 "sides": [ { "biz": "iliad", "photo": "iliad/crop-3.jpg", "line": "150,000 used books and two cats" }, { … } ] },
//   "youlocal": { "biz": "iliad", "photo": "iliad/crop-5.jpg", "where": "North Hollywood", "fact": "…", "credit": "" },
//   "ab":       { "biz": "pan", "question": "A or B?", "ask": "Comment A or B",
//                 "a": { "label": "Apple pie", "photo": "pan/crop-2.jpg" }, "b": { "label": "Pecan pie", "photo": "pan/crop-6.jpg" } },
//   "toppicks": { "sub": "3 spots this week", "question": "Which one first?",
//                 "rows": [ { "biz": "iliad", "photo": "iliad/crop-1.jpg", "line": "Used books, couches and two cats" }, … 3 rows ] } }
// "key" is the color for words on white (dark enough to read); "focus": "50% 40%" on any photo moves its crop.
// A card left out of the spec is not made. "credit" on a card prints a small photo credit.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, statSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const NAVY = "#101A2E", YELLOW = "#FEC300", CREAM = "#FFFAF0", INK = "#10141E";
const [mode, input, outArg] = process.argv.slice(2);
if (!["frames", "render"].includes(mode) || !input || !outArg) {
  console.error("usage: node social/story-cards.mjs frames <video.mp4> <out folder>  |  render <spec.json> <out folder>");
  process.exit(1);
}
const out = resolve(outArg);
mkdirSync(out, { recursive: true });
const ff = (args, opts = {}) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { maxBuffer: 1 << 28, ...opts });

// ---------- frames ----------
function pixels(video, t, [x, y, w, h]) {
  const raw = ff(["-ss", String(t), "-i", video, "-frames:v", "1", "-vf", `crop=${w}:${h}:${x}:${y}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]);
  const px = [];
  for (let i = 0; i + 2 < raw.length; i += 3) px.push([raw[i], raw[i + 1], raw[i + 2]]);
  return px;
}
const median = (px) => [0, 1, 2].map((c) => px.map((p) => p[c]).sort((a, b) => a - b)[px.length >> 1]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function frames(video) {
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]).toString().trim());
  ff(["-i", video, "-vf", `fps=8/${dur},scale=270:480,tile=8x1`, "-frames:v", "1", join(out, "sheet.jpg")]);
  ff(["-sseof", "-1.0", "-i", video, "-frames:v", "1", "-vf", "scale=540:960", join(out, "end.jpg")]);
  // "sign" look: a plain sign board fills the top 396 px. "full" look: the photo runs to the top edge.
  const top = pixels(video, dur * 0.45, [600, 100, 460, 60]);
  const m = median(top);
  const spread = top.reduce((s, p) => s + dist(p, m), 0) / top.length;
  const look = spread < 14 ? "sign" : "full";
  const [y0, y1] = look === "sign" ? [520, 1280] : [620, 1280]; // between the awning and the caption strips
  const last = Math.max(dur * 0.5, dur - 8.5); // the end card takes the last 6 to 8 seconds
  for (let i = 0; i < 8; i++) {
    const t = 0.6 + ((last - 0.6) * i) / 7;
    ff(["-ss", t.toFixed(2), "-i", video, "-frames:v", "1", "-vf", `crop=1080:${y1 - y0}:0:${y0}`, "-q:v", "2", join(out, `crop-${i + 1}.jpg`)]);
  }
  // The end card always carries the business's sign, so its colors are read there.
  const tEnd = dur - 0.8;
  const board = median(pixels(video, tEnd, [880, 20, 180, 60]));
  const far = (px, min) => px.filter((p) => dist(p, board) > min).sort((a, b) => dist(b, board) - dist(a, board));
  const name = far(pixels(video, tEnd, [40, 180, 1000, 110]), 90);
  const ink = name.length ? median(name.slice(0, Math.max(20, name.length >> 2))) : [16, 20, 30];
  const a = median(pixels(video, tEnd, [100, 1700, 880, 160])); // the card's background is the awning color
  const key = lum(a) < 0.55 ? a : lum(ink) < 0.55 ? ink : rgb(NAVY);
  const info = { video, duration: Number(dur.toFixed(2)), look, colors: { board: hex(board), ink: hex(ink), a: hex(a), key: hex(key) } };
  writeFileSync(join(out, "frames.json"), JSON.stringify(info, null, 2) + "\n");
  console.log(JSON.stringify(info, null, 2));
  console.log(`saved sheet.jpg, end.jpg, crop-1.jpg … crop-8.jpg in ${out}. Look at them before using any.`);
}

// ---------- render ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const b64 = (file, type) => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const on = (bg) => (lum(rgb(bg)) > 0.62 ? INK : "#FFFFFF");

function awning(a, b, { n = 13, drop = 58, width = 1080 } = {}) {
  const sw = width / n, r = sw / 2;
  let s = "";
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? a : b, x = i * sw;
    s += `<rect x="${x}" y="0" width="${sw + 0.5}" height="${drop}" fill="${c}"/><circle cx="${x + r}" cy="${drop}" r="${r}" fill="${c}"/>`;
  }
  return `<svg class="awning" width="${width}" height="${drop + r + 24}" viewBox="0 0 ${width} ${drop + r + 24}" style="filter:drop-shadow(0 8px 10px rgba(0,0,0,.28))">${s}</svg>`;
}
const pill = `<span class="pill"><b>HOW</b><i>LOCAL</i></span>`;
function board(b, tag) {
  return `<div class="board" style="background:${b.board};color:${b.ink}">
    <div class="tags">${pill}<span class="tag">${esc(tag)}</span></div>
    <h1 class="fit" data-max="124" data-min="56">${esc(b.name)}</h1>
    <p class="info" style="color:${b.infoInk || on(b.board)}">${esc(b.info)}</p>
    <div class="bar" style="background:${b.bar || on(b.board)}"></div>
  </div><div class="aw" style="top:500px">${awning(b.a, b.b || "#FFFFFF")}</div>`;
}
const photo = (p, style) => `<div class="photo" style="${style};background-image:url('${p.src}');background-position:${p.focus || "50% 50%"}"></div>`;
const master = (bg) => `<p class="master" style="color:${on(bg)}">Posted by: MASTER.</p>`;
const credit = (c, style = "") => (c ? `<p class="credit"${style ? ` style="${style}"` : ""}>${esc(c)}</p>` : "");

function youlocal(c, B) {
  const b = B[c.biz];
  return `<div class="card" style="background:${b.a}">${photo(c.photo, "top:500px;height:660px")}${board(b, "YOU LOCAL?")}
    <div class="panel" style="top:1096px">
      <h2 class="fit" data-max="78" data-min="48" style="color:${b.key}">${esc(c.question || "How Local Are You To This?!")}</h2>
      <p class="where"><svg viewBox="0 0 24 24" width="40" height="40"><path fill="${b.key}" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>${esc(c.where)}</p>
      <p class="fact shrink" data-max="46" data-min="34" data-h="170">${esc(c.fact)}</p>${credit(c.credit)}
    </div>${master(b.a)}</div>`;
}
function ab(c, B) {
  const b = B[c.biz];
  const box = (s, letter, left) => `<div class="half" style="left:${left}px">${photo(s.photo, "inset:0")}
      <span class="letter" style="background:${b.key}">${letter}</span><span class="chip fit" data-max="44" data-min="28">${esc(s.label)}</span></div>`;
  return `<div class="card" style="background:${b.a}"><div class="pair" style="top:500px;height:590px;background:#fff">${box(c.a, "A", 0)}${box(c.b, "B", 546)}</div>${board(b, "A / B")}
    <div class="panel" style="top:1116px">
      <h2 class="fit" data-max="112" data-min="60" style="color:${b.key}">${esc(c.question || "A or B?")}</h2>
      <p class="fact fit" data-max="50" data-min="30" style="white-space:nowrap">${esc(c.ask || "Comment A or B")}</p>${credit(c.credit)}
    </div>${master(b.a)}</div>`;
}
const home = { name: "", info: "", board: NAVY, ink: YELLOW, infoInk: "#FFFFFF", bar: YELLOW, a: YELLOW, b: "#FFFFFF", key: NAVY };
function pickone(c, B) {
  const side = (s, left) => {
    const b = B[s.biz];
    return `<div class="col" style="left:${left}px">${photo(s.photo, "top:118px;height:490px;border-radius:0 0 26px 26px")}
      <div class="mini" style="background:${b.board};color:${b.ink}"><span class="fit" data-max="50" data-min="26">${esc(b.name)}</span></div>
      <div class="aw" style="top:118px">${awning(b.a, b.b || "#FFFFFF", { n: 7, drop: 26, width: 500 })}</div></div>`;
  };
  const line = (s) => `<p class="row2 shrink" data-max="40" data-min="28" data-h="112"><b style="color:${B[s.biz].key}">${esc(B[s.biz].name)}:</b> ${esc(s.line)}</p>`;
  return `<div class="card" style="background:${CREAM}">${board({ ...home, name: "Pick one!", info: c.sub || "Which one first?" }, "PICK ONE!")}
    <div class="cols" style="top:590px">${side(c.sides[0], 30)}${side(c.sides[1], 550)}<span class="vs">VS</span></div>
    <div class="panel flat" style="top:1226px">
      <h2 class="fit" data-max="76" data-min="48" style="color:${NAVY}">${esc(c.question || "Which one first?")}</h2>${c.sides.map(line).join("")}${credit(c.credit)}
    </div>${master(CREAM)}</div>`;
}
function toppicks(c, B) {
  const row = (s, i) => {
    const b = B[s.biz];
    return `<div class="pick" style="top:${606 + i * 286}px">${photo(s.photo, "left:0;top:0;width:340px;height:264px;border-radius:26px 0 0 26px")}
      <span class="num" style="background:${b.key}">${i + 1}</span>
      <div class="txt"><h3 class="fit" data-max="56" data-min="30" style="color:${b.key}">${esc(b.name)}</h3>
      <p class="shrink" data-max="40" data-min="28" data-h="104">${esc(s.line)}</p><p class="small">${esc(s.where || b.info)}</p></div></div>`;
  };
  // The credit sits just under the third row: at the card's foot it would fall in the bottom 250 px that must stay empty.
  return `<div class="card" style="background:${CREAM}">${board({ ...home, name: "Top picks", info: c.sub || "3 spots this week" }, "TOP PICKS")}
    ${c.rows.slice(0, 3).map(row).join("")}
    <p class="ask" style="top:1470px;color:${NAVY}">${esc(c.question || "Which one first?")}</p>${credit(c.credit, "top:1448px;bottom:auto;left:48px;right:auto")}${master(CREAM)}</div>`;
}

const css = (f6, f8) => `
@font-face{font-family:P;font-weight:600;src:url(${f6}) format("woff2")}
@font-face{font-family:P;font-weight:800;src:url(${f8}) format("woff2")}
*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;font-family:P,sans-serif;font-weight:600}
.card{position:relative;width:1080px;height:1920px;overflow:hidden}
.photo{position:absolute;left:0;width:100%;background-size:cover;background-repeat:no-repeat}
.board{position:absolute;left:0;top:0;width:1080px;height:500px;padding:240px 50px 0}
.tags{display:flex;gap:16px;align-items:center;height:56px}
.pill{background:${NAVY};border-radius:14px;padding:6px 16px;font-size:30px;font-weight:800;letter-spacing:.02em;border:2px solid rgba(255,255,255,.25)}
.pill b{color:#fff}.pill i{color:${YELLOW};font-style:normal}
.tag{background:${YELLOW};color:${NAVY};border-radius:14px;padding:6px 16px;font-size:30px;font-weight:800}
h1{font-weight:800;line-height:1.08;letter-spacing:-.02em;white-space:nowrap;height:118px;display:flex;align-items:center;margin-top:8px}
.info{font-size:38px;line-height:1.2;margin-top:14px;white-space:nowrap}
.bar{position:absolute;left:0;bottom:0;width:100%;height:8px}
.aw{position:absolute;left:0;line-height:0}
.panel{position:absolute;left:44px;width:992px;background:#fff;border-radius:36px;padding:34px 44px 40px;box-shadow:0 14px 34px rgba(0,0,0,.25);color:${INK}}
.panel.flat{box-shadow:0 8px 22px rgba(16,26,46,.12)}
h2{font-weight:800;line-height:1.1;letter-spacing:-.02em;white-space:nowrap}
.where{display:flex;align-items:center;gap:10px;font-size:44px;font-weight:800;margin-top:14px}
.fact{line-height:1.25;margin-top:12px;text-wrap:balance}
.row2{line-height:1.3;margin-top:12px;text-wrap:balance}.row2 b{font-weight:800}
.credit{position:absolute;right:30px;bottom:12px;font-size:20px;color:#6A7080}
.master{position:absolute;left:0;width:100%;top:1612px;text-align:center;font-size:30px;opacity:.82}
.pair{position:absolute;left:0;width:1080px}
.half{position:absolute;top:0;width:534px;height:100%;overflow:hidden}
.letter{position:absolute;left:24px;bottom:24px;width:104px;height:104px;border-radius:52px;color:#fff;font-weight:800;font-size:66px;display:flex;align-items:center;justify-content:center;border:6px solid #fff}
.chip{position:absolute;left:146px;right:20px;bottom:42px;background:#fff;color:${INK};border-radius:18px;padding:8px 18px;font-weight:800;white-space:nowrap;text-align:center;overflow:hidden}
.cols{position:absolute;left:0;width:1080px;height:608px}
.col{position:absolute;top:0;width:500px;height:608px}
.mini{position:absolute;left:0;top:0;width:500px;height:118px;border-radius:26px 26px 0 0;display:flex;align-items:center;justify-content:center;padding:0 18px;font-weight:800}
.mini span{white-space:nowrap}
.vs{position:absolute;left:480px;top:300px;width:120px;height:120px;border-radius:60px;background:${YELLOW};color:${NAVY};font-weight:800;font-size:48px;display:flex;align-items:center;justify-content:center;border:8px solid ${CREAM}}
.pick{position:absolute;left:44px;width:992px;height:264px;background:#fff;border-radius:26px;box-shadow:0 8px 22px rgba(16,26,46,.14)}
.num{position:absolute;left:296px;top:20px;width:72px;height:72px;border-radius:36px;color:#fff;font-weight:800;font-size:42px;display:flex;align-items:center;justify-content:center;border:5px solid #fff}
.txt{position:absolute;left:392px;right:28px;top:30px;color:${INK}}
h3{font-weight:800;white-space:nowrap;line-height:1.15}
.txt p{line-height:1.25;margin-top:6px;text-wrap:balance}.small{font-size:26px;color:#646A76;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ask{position:absolute;left:0;width:100%;text-align:center;font-weight:800;font-size:66px;letter-spacing:-.02em}
`;
const fitScript = `
for (const el of document.querySelectorAll(".fit")) { // one line: shrink until it fits its box
  let z = +el.dataset.max; const min = +el.dataset.min; el.style.fontSize = z + "px";
  const box = el.classList.contains("chip") || el.tagName === "SPAN" ? el.parentElement : el;
  const room = () => (el.tagName === "SPAN" && !el.classList.contains("chip") ? box.clientWidth - 36 : el.clientWidth);
  while (z > min && el.scrollWidth > room()) { z -= 2; el.style.fontSize = z + "px"; }
}
for (const el of document.querySelectorAll(".shrink")) { // a few lines: shrink until it fits its height
  let z = +el.dataset.max; const min = +el.dataset.min, h = +el.dataset.h; el.style.fontSize = z + "px";
  while (z > min && el.scrollHeight > h) { z -= 2; el.style.fontSize = z + "px"; }
}
document.title = [...document.querySelectorAll(".fit,.shrink")].filter((el) => el.classList.contains("fit") ? el.scrollWidth > (el.tagName === "SPAN" && !el.classList.contains("chip") ? el.parentElement.clientWidth - 36 : el.clientWidth) + 1 : el.scrollHeight > +el.dataset.h + 2).map((el) => el.textContent.trim()).join(" | ");
`;

async function browser() {
  const require = createRequire(import.meta.url);
  try {
    const { chromium } = require("playwright");
    const b = await chromium.launch();
    const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    return { page, close: () => b.close(), shot: (path) => page.screenshot({ path, type: "png" }) };
  } catch {
    const puppeteer = require("puppeteer-core"); // the repo's own dependency (npm install)
    const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--use-gl=swiftshader"] });
    const page = await b.newPage();
    await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    return { page, close: () => b.close(), shot: (path) => page.screenshot({ path, type: "png" }) };
  }
}

// Jeremy's limit is 1 MB a card. First the same pixels packed tighter; if that is not enough, fewer colors.
// sharp's palette (libimagequant) keeps photos clean; ffmpeg's palettegen posterized them, so it is only the fallback.
async function shrink(file) {
  const tmp = file.replace(/\.png$/, "-small.png");
  const keep = (why) => { renameSync(tmp, file); return why; };
  let sharp = null;
  try { sharp = createRequire(import.meta.url)("sharp"); } catch {}
  if (sharp) {
    await sharp(file).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(tmp);
    if (statSync(tmp).size <= 1_000_000) return keep(" (packed tighter to fit under 1 MB, colors kept)");
    await sharp(file).png({ palette: true, quality: 100, colors: 256, dither: 1, effort: 10, compressionLevel: 9 }).toFile(tmp);
  } else {
    ff(["-i", file, "-vf", "split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a", tmp]);
  }
  if (statSync(tmp).size < statSync(file).size) return keep(" (colors reduced to fit under 1 MB)");
  rmSync(tmp, { force: true });
  return "";
}

async function render(specFile) {
  const spec = JSON.parse(readFileSync(specFile, "utf8"));
  const base = dirname(resolve(specFile));
  const B = spec.businesses || {};
  const load = (p) => {
    if (!p) throw new Error("a card is missing its photo");
    const o = typeof p === "string" ? { file: p } : p;
    return { ...o, src: b64(resolve(base, o.file), "image/jpeg") };
  };
  const need = (k) => { if (!B[k]) throw new Error(`"${k}" is not in "businesses"`); for (const f of ["name", "info", "board", "ink", "a", "key"]) if (!B[k][f]) throw new Error(`business "${k}" needs "${f}"`); };
  const made = [];
  const fonts = (w) => b64(join(here, "..", "assets", "fonts", `poppins-latin-${w}-normal.woff2`), "font/woff2");
  const style = css(fonts(600), fonts(800));
  const br = await browser();
  const build = {
    pickone: (c) => { c.sides.forEach((s) => { need(s.biz); s.photo = load(s.photo); }); return pickone(c, B); },
    youlocal: (c) => { need(c.biz); c.photo = load(c.photo); return youlocal(c, B); },
    ab: (c) => { need(c.biz); c.a.photo = load(c.a.photo); c.b.photo = load(c.b.photo); return ab(c, B); },
    toppicks: (c) => { c.rows.forEach((s) => { need(s.biz); s.photo = load(s.photo); }); return toppicks(c, B); },
  };
  for (const kind of ["pickone", "youlocal", "ab", "toppicks"]) {
    if (!spec[kind]) { console.log(`${kind}: not in the spec, skipped`); continue; }
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${style}</style></head><body>${build[kind](spec[kind])}<script>${fitScript}</script></body></html>`;
    await br.page.setContent(html, { waitUntil: "load" });
    await br.page.evaluate(() => document.fonts.ready);
    await br.page.evaluate(fitScript);
    const tight = await br.page.title();
    const file = join(out, `${spec.date}-story-${kind}.png`);
    await br.shot(file);
    let size = statSync(file).size, note = "";
    if (size > 1_000_000) { note = await shrink(file); size = statSync(file).size; }
    made.push(file);
    console.log(`${file}  ${Math.round(size / 1024)} KB${note}${size > 1_000_000 ? "  STILL OVER 1 MB: use a smaller or plainer photo" : ""}${tight ? `  TOO LONG, SHORTEN: ${tight}` : ""}`);
  }
  await br.close();
  console.log(`${made.length} card(s) made. Look at each one before it goes to Drive.`);
}

if (mode === "frames") frames(resolve(input));
else await render(resolve(input));
