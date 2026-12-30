// Draws the road-rug town behind the app (assets/town-day.svg and assets/town-night.svg): the same kind of
// little town as in the HL logo, drawn from shapes. One square tile that repeats without a seam, so it can
// slide by while people swipe. Run it again after changing it: node scripts/town.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const S = 420; // the tile
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const R = (x, y, w, h, fill, r = 0, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${r ? ` rx="${r}"` : ""}${more}/>`;

function town(night) {
  const rug = night ? "#123A3A" : "#6CC03C";
  const rug2 = night ? "#0F3233" : "#62B534";
  const road = night ? "#1A2140" : "#3C3F4A";
  const edge = night ? "#2F6A5C" : "#A7DE84";
  const dash = night ? "#8D97BE" : "#FFFFFF";
  const wall = (c) => (night ? { "#F4C63F": "#5E5230", "#E9553F": "#5B2D33", "#4AA3DF": "#264A73", "#F28C38": "#5F4030", "#FFFFFF": "#4B5678", "#F7DDB9": "#58505A" }[c] || c : c);
  const pane = night ? "#FFD66B" : "#EAF6FD";
  const roofs = night ? ["#3E2230", "#22304F", "#43341F"] : ["#C8402C", "#2C5FA8", "#8A5A34"];
  const out = [R(0, 0, S, S, rug)];
  // Two tones of grass, in soft patches.
  for (const [x, y, w, h] of [[18, 20, 120, 130], [250, 96, 92, 86], [262, 268, 130, 116], [40, 250, 90, 128]]) out.push(R(x, y, w, h, rug2, 26));

  // Roads: one each way, right across the tile, and a lane.
  const V = 176, H = 196, W = 46;
  out.push(R(V - 4, 0, W + 8, S, edge) + R(0, H - 4, S, W + 8, edge) + R(V + W, 344, S - V - W, 34, edge, 0) + R(V - 4, 0, W + 8, 0, edge));
  out.push(R(V, 0, W, S, road) + R(0, H, S, W, road) + R(V + W - 1, 347, S - V - W + 1, 28, road) + R(0, 347, V + 1, 28, road) + R(0, 343, V - 3, 4, edge) + R(0, 375, V - 3, 4, edge) + R(0, 347, V + 1, 28, road));
  for (let y = 10; y < S; y += 30) if ((y < H - 26 || y > H + W + 12) && (y < 330 || y > 380)) out.push(R(V + W / 2 - 1.5, y, 3, 15, dash, 1));
  for (let x = 12; x < S; x += 30) if (x < V - 26 || x > V + W + 12) out.push(R(x, H + W / 2 - 1.5, 15, 3, dash, 1));
  for (let x = 10; x < S; x += 26) if (x < V - 16 || x > V + W + 6) out.push(R(x, 360, 12, 2.4, dash, 1));
  // Crosswalks where they meet
  for (let i = 0; i < 5; i++) {
    out.push(R(V + 5 + i * 8, H - 19, 4.6, 12, dash) + R(V + 5 + i * 8, H + W + 7, 4.6, 12, dash) + R(V - 19, H + 5 + i * 8, 12, 4.6, dash) + R(V + W + 7, H + 5 + i * 8, 12, 4.6, dash));
  }

  const tree = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${R(-1.6, -9, 3.2, 10, night ? "#33302F" : "#8A5A34")}<circle cx="0" cy="-16" r="9" fill="${night ? "#1C5547" : "#3F9A35"}"/><circle cx="-4" cy="-12" r="5.6" fill="${night ? "#226152" : "#55B045"}"/></g>`;
  const windows = (x, y, w, rows, cols) => {
    let s = "";
    const gap = w / cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s += R((x + gap * c + gap / 2 - 3).toFixed(1), y + r * 12, 6, 7, pane, 1, night && (r + c) % 3 === 1 ? ' opacity=".28"' : "");
    return s;
  };
  // House: pitched roof. Block: flat roof. Shop: striped awning.
  const house = (x, y, w, c, roof) => R(x, y - 24, w, 24, wall(c)) + `<path d="M${x - 4} ${y - 23}L${x + w / 2} ${y - 41}L${x + w + 4} ${y - 23}z" fill="${roofs[roof]}"/>` + windows(x, y - 19, w, 1, Math.max(2, Math.round(w / 15))) + R(x + w / 2 - 3.6, y - 10, 7.2, 10, night ? "#1A2140" : "#6E4526", 1);
  const block = (x, y, w, h, c) => R(x, y - h, w, h, wall(c)) + R(x - 2, y - h - 4, w + 4, 6, night ? "#2B355C" : "#FFFFFF", 1) + windows(x, y - h + 7, w, Math.floor((h - 12) / 12), Math.max(2, Math.round(w / 13)));
  const shop = (x, y, w, c, a) => {
    const n = Math.round(w / 7);
    let s = R(x, y - 30, w, 30, wall(c)) + R(x + 4, y - 14, w * 0.5, 10, pane, 1) + R(x + w * 0.68, y - 15, w * 0.2, 15, night ? "#1A2140" : "#6E4526", 1);
    for (let i = 0; i < n; i++) s += `<path d="M${(x - 2 + (i * (w + 4)) / n).toFixed(1)} ${y - 25}h${((w + 4) / n).toFixed(1)}v7a${((w + 4) / n / 2).toFixed(1)} 3 0 0 1-${((w + 4) / n).toFixed(1)} 0z" fill="${i % 2 ? (night ? "#8C94B0" : "#fff") : a}"/>`;
    return s;
  };
  const Y = "#F4C63F", RD = "#E9553F", B = "#4AA3DF", O = "#F28C38", WH = "#FFFFFF", T = "#F7DDB9";
  const night2 = (c) => (night ? "#6B5A2A" : c);
  out.push(
    // top left
    house(14, 74, 34, Y, 0), house(58, 74, 30, WH, 1), tree(104, 76), tree(124, 66, 0.9), shop(18, 150, 46, T, night2("#E9553F")), block(82, 152, 34, 56, B), tree(140, 154, 1.1), tree(8, 154, 0.8),
    // top right
    block(244, 72, 32, 52, RD), house(288, 72, 34, WH, 0), tree(336, 74), house(356, 72, 40, O, 2), tree(410, 60, 0.9), tree(238, 118, 0.9), shop(262, 152, 50, WH, night2("#1E9E62")), house(330, 152, 32, Y, 0), tree(376, 154, 1.15), tree(396, 146, 0.8),
    // middle left
    tree(16, 286), house(34, 322, 36, B, 0), shop(86, 322, 44, Y, night2("#2C6FE3")), tree(146, 322, 1.05), tree(64, 276, 0.8), tree(150, 274, 0.85),
    // middle right
    house(248, 318, 38, O, 1), tree(304, 320), block(322, 320, 30, 46, WH), house(366, 320, 34, RD, 2), tree(410, 318, 0.9), tree(276, 268, 0.85), tree(392, 270, 0.9),
    // bottom
    tree(26, 408, 0.9), tree(60, 414, 0.75), tree(120, 410, 0.95), tree(250, 410, 0.9), tree(330, 412, 1), tree(384, 408, 0.8),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${out.join("")}</svg>\n`;
}

for (const [name, night] of [["town-day", false], ["town-night", true]]) {
  const svg = town(night);
  writeFileSync(join(root, "assets", `${name}.svg`), svg);
  console.log(`assets/${name}.svg ${(svg.length / 1024).toFixed(1)} KB`);
}
