// Draws the two pictures in the sign-in email (supabase/templates/code.html): the shop sign with its awning on top
// (assets/email/sign.png) and the street with the van at the bottom (assets/email/street.gif, and street.png for
// people who asked their phone for less movement). Both 480 wide in the email, drawn at 2.5 times that so they are
// sharp on a phone. Below the awning and above the roofs they are see-through: the email's own color shows.
// Run it again after changing the look (needs ffmpeg for the moving one):
//   CHROME_PATH=/path/to/chrome node scripts/email-art.mjs
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "assets", "email");
const W = 480;
const SCALE = 2.5;
const GIF_SCALE = 2; // the moving one: a little smaller, so it loads fast
const REST = 56; // where the van waits
const NAVY = "#001849", YELLOW = "#FEC300";
const data = (file, type) => `data:${type};base64,${readFileSync(join(root, file)).toString("base64")}`;
const FONT = `@font-face{font-family:"Lilita One";src:url(${data("assets/fonts/lilita-one-latin-400-normal.woff2", "font/woff2")})}`;

/* ---- the sign ---- */

const SIGN = 92; // the navy board
const EAVE = 32; // the awning under it
const N = 13; // scallops: yellow at both ends
const scallops = () => {
  const w = W / N;
  let s = "";
  for (let i = 0; i < N; i++) {
    const x = i * w;
    s += `<path d="M${x.toFixed(2)} ${SIGN - 4}h${w.toFixed(2)}v${EAVE - 14}a${(w / 2).toFixed(2)} 12.5 0 0 1-${w.toFixed(2)} 0z" fill="${i % 2 ? "#fff" : YELLOW}" stroke="${NAVY}" stroke-width="2.6"/>`;
  }
  return s;
};
const sign = `<style>${FONT}</style><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${SIGN + EAVE}" viewBox="0 0 ${W} ${SIGN + EAVE}" style="display:block">
<g transform="translate(0 3.5)" opacity=".18">${scallops().replace(/fill="[^"]+" stroke="[^"]+"/g, `fill="${NAVY}" stroke="${NAVY}"`)}</g>
${scallops()}
<rect width="${W}" height="${SIGN}" fill="${NAVY}"/>
<image href="${data("assets/brand/howlocal-icon.png", "image/png")}" x="91" y="13" width="67" height="67"/>
<text x="167" y="61.5" font-family="Lilita One" font-size="42" letter-spacing=".6" fill="#fff">HOW<tspan fill="${YELLOW}">LOCAL</tspan></text>
</svg>`;

/* ---- the street ---- */

const R = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${r ? ` rx="${r}"` : ""}/>`;
const PANE = "#EAF6FD", DOOR = "#6E4526", ROOFS = ["#C8402C", "#2C5FA8", "#8A5A34"];
const tree = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${R(-1.6, -9, 3.2, 10, "#8A5A34")}<circle cx="0" cy="-16" r="9" fill="#3F9A35"/><circle cx="-4" cy="-12" r="5.6" fill="#55B045"/></g>`;
const windows = (x, y, w, rows, cols) => {
  let s = "";
  const gap = w / cols;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s += R((x + gap * c + gap / 2 - 3).toFixed(1), y + r * 12, 6, 7, PANE, 1);
  return s;
};
const house = (x, y, w, c, roof) => R(x, y - 24, w, 24, c) + `<path d="M${x - 4} ${y - 23}L${x + w / 2} ${y - 41}L${x + w + 4} ${y - 23}z" fill="${ROOFS[roof]}"/>` + windows(x, y - 19, w, 1, Math.max(2, Math.round(w / 15))) + R(x + w / 2 - 3.6, y - 10, 7.2, 10, DOOR, 1);
const block = (x, y, w, h, c) => R(x, y - h, w, h, c) + R(x - 2, y - h - 3, w + 4, 5, "#2C5FA8", 1) + windows(x, y - h + 7, w, Math.floor((h - 12) / 12), Math.max(2, Math.round(w / 13)));
const shop = (x, y, w, c, a) => {
  const n = Math.round(w / 7);
  let s = R(x, y - 30, w, 30, c) + R(x + 4, y - 14, w * 0.5, 10, PANE, 1) + R(x + w * 0.68, y - 15, w * 0.2, 15, DOOR, 1);
  for (let i = 0; i < n; i++) s += `<path d="M${(x - 2 + (i * (w + 4)) / n).toFixed(1)} ${y - 25}h${((w + 4) / n).toFixed(1)}v7a${((w + 4) / n / 2).toFixed(1)} 3 0 0 1-${((w + 4) / n).toFixed(1)} 0z" fill="${i % 2 ? "#fff" : a}"/>`;
  return s;
};
const Y = "#F4C63F", RD = "#E9553F", B = "#4AA3DF", O = "#F28C38", T = "#F7DDB9", G = "#1E9E62";
const VAN = '<g stroke="#001849" stroke-width="3" stroke-linejoin="round"><rect x="15" y="4" width="52" height="6" rx="3" fill="#E5482D"/><path d="M26 10v5M56 10v5" fill="none"/><path d="M5 45V26c0-7 5-12 12-12h47c7 0 11 3 14 9l5 10c7 1 12 3 12 9v3c0 2-1 3-3 3H8c-2 0-3-1-3-3z" fill="#FEC300"/><path d="M5 31h78c7 1 12 3 12 8v2H5z" fill="#fff"/><rect x="13" y="19" width="16" height="12" rx="2.5" fill="#BDE6FA"/><rect x="34" y="19" width="16" height="12" rx="2.5" fill="#BDE6FA"/><path d="M56 19h8c5 0 7 2 9 6l3 6H56z" fill="#BDE6FA"/></g><circle cx="90" cy="40" r="2.6" fill="#FEC300"/>';
const wheel = (cx, turn) => `<g transform="rotate(${turn} ${cx} 49)"><circle cx="${cx}" cy="49" r="8.5" fill="#001849"/><circle cx="${cx}" cy="49" r="4" fill="#fff"/><path d="M${cx} 45v8M${cx - 4} 49h8" stroke="#001849" stroke-width="1.6"/></g>`;

const H = 122;
const LAWN = 62; // where the grass starts
const ROAD = 80;
const K = 1.36; // how much bigger than in the app's town
const g = LAWN / K + 5;
const town = `<g transform="scale(${K})">
${tree(8, g, 0.95)}${house(20, g, 34, Y, 0)}${tree(64, g + 1, 1.05)}${shop(76, g, 48, T, RD)}${tree(133, g + 1, 0.9)}${block(144, g, 32, 40, B)}${tree(186, g + 1, 1)}
${house(198, g, 34, "#BFE2F8", 1)}${tree(243, g + 1, 0.9)}${shop(254, g, 46, "#FFE3A0", G)}${tree(310, g + 1, 1.05)}${house(330, g, 30, O, 2)}</g>`;
const street = (x, turn = 0, up = 0) => {
  let dashes = "";
  for (let i = 0; i < W; i += 34) dashes += R(i + 7, 112, 20, 3.4, "#fff", 1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block">
<rect y="${LAWN}" width="${W}" height="${H - LAWN}" fill="#6CC03C"/>${town}
<rect y="${ROAD - 5}" width="${W}" height="5" fill="#C9D0DE"/><rect y="${ROAD}" width="${W}" height="${H - ROAD}" fill="#3C3F4A"/><rect y="${ROAD}" width="${W}" height="2.6" fill="#2E313A"/>${dashes}
<g transform="translate(${x} ${71 - up}) scale(.66)">${VAN}${wheel(26, turn)}${wheel(72, turn)}</g></svg>`;
};

/* ---- to files ---- */

mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
const shoot = async (html, height, path, scale = SCALE) => {
  await page.setViewport({ width: W, height, deviceScaleFactor: scale });
  await page.setContent(`<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style>${html}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path, type: "png", omitBackground: true });
};
await shoot(sign, SIGN + EAVE, join(out, "sign.png"));
await shoot(street(REST), H, join(out, "street.png"));

// The van waits, drives off to the right, comes back in from the left and waits again. It does that twice and then
// stays parked, so nothing moves while somebody copies the code. The first picture is the waiting one: programs that
// don't play it (Outlook) show that.
const FPS = 20;
const frames = [];
const span = W - REST + 20, back = REST + 80;
const LEAVE = 34, ENTER = 24, WAIT = 44;
for (let i = 0; i < WAIT; i++) frames.push([REST, 0]);
for (let i = 1; i <= LEAVE; i++) frames.push([REST + span * (i / LEAVE) ** 2, i % 4 < 2 ? 0.7 : 0]);
for (let i = 1; i <= ENTER; i++) frames.push([-80 + back * (1 - (1 - i / ENTER) ** 2), i % 4 < 2 && i < ENTER - 3 ? 0.7 : 0]);
const tmp = mkdtempSync(join(tmpdir(), "email-art-"));
const shot = (i) => join(tmp, `f${String(i).padStart(3, "0")}.png`);
let before = null;
for (const [i, [x, up]] of frames.entries()) {
  if (before && before.x === x && before.up === up) copyFileSync(shot(i - 1), shot(i));
  else await shoot(`<div style="background:#fff">${street(x, Math.round((x - REST) * 9), up)}</div>`, H, shot(i), GIF_SCALE);
  before = { x, up };
}
await browser.close();
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(tmp, "f%03d.png"), "-filter_complex", "split[a][b];[a]palettegen=max_colors=64:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", "-loop", "1", join(out, "street.gif")]);
rmSync(tmp, { recursive: true, force: true });
for (const f of ["sign.png", "street.png", "street.gif"]) console.log(`assets/email/${f}`, statSync(join(out, f)).size);
