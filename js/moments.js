// What a spot feels like: a drawn moment for every kind of place. Friends around a table of tacos, a first
// sip, digging through a crate of records. It stands in until people's own photos do that job, and the app
// always says it is a drawing. It shows the kind of place, never a claim about this one.
import { C, E, G, L, P, R, dice, shade } from "./draw.js";
import { arm, bust, cast, kid } from "./people.js";

const WOOD = "#C98A4B";
const WOOD_DARK = "#9A6233";
const INK = "#2A2430";

/* ---- bits and pieces ---- */

const steam = (x, y, s = 1) => G(`translate(${x} ${y}) scale(${s})`, L("M-9 0c-5-7 5-11 0-19M3 0c-5-7 5-11 0-19M14 0c-5-7 5-11 0-19", "#fff", 3, ' opacity=".75"'));
const plate = (x, y, rx = 34) => E(x, y + 3, rx, rx * 0.4, "#B9C1D1", ' opacity=".5"') + E(x, y, rx, rx * 0.4, "#fff") + E(x, y, rx * 0.72, rx * 0.27, "#EDF1F8");
const glass = (x, y, c = "#F7A23B") => P(`M${x - 9} ${y - 26}h18l-2.500 28h-13z`, "#fff", ' opacity=".55"') + P(`M${x - 8} ${y - 17}h16l-1.700 18h-12.600z`, c) + L(`M${x + 3} ${y - 6}L${x + 9} ${y - 36}`, "#E5482D", 2.4);
const mug = (x, y, c = "#fff", drink = "#6B4226") => L(`M${x + 12} ${y - 14}h4a6 6 0 0 1 0 12h-5`, c, 4) + P(`M${x - 13} ${y - 19}h26v14a9 9 0 0 1-9 9h-8a9 9 0 0 1-9-9z`, c) + E(x, y - 19, 13, 4, shade(c, -0.12)) + E(x, y - 19, 10.5, 2.9, drink);
const wine = (x, y, c = "#9B2743") => P(`M${x - 10} ${y - 34}h20c1 12-3 19-10 19s-11-7-10-19z`, "#fff", ' opacity=".6"') + P(`M${x - 10} ${y - 27}h20c0 8-4 12-10 12s-10-4-10-12z`, c) + R(x - 1.2, y - 16, 2.4, 13, "#fff", 0, ' opacity=".85"') + E(x, y - 2, 8, 2.4, "#fff", ' opacity=".85"');
const beer = (x, y) => L(`M${x + 11} ${y - 20}h5a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-5`, "#fff", 4) + R(x - 12, y - 28, 24, 30, "#F4B63F", 4) + L(`M${x - 5} ${y - 18}v13M${x + 3} ${y - 18}v13`, "#FFE08A", 2.6) + C(x - 8, y - 28, 6, "#fff") + C(x, y - 31, 7, "#fff") + C(x + 8, y - 28, 6, "#fff");
const cocktail = (x, y, c = "#EE6C8A") => P(`M${x - 15} ${y - 32}h30l-15 17z`, "#fff", ' opacity=".7"') + P(`M${x - 11} ${y - 29}h22l-11 12z`, c) + R(x - 1.2, y - 16, 2.4, 13, "#fff") + E(x, y - 2, 8, 2.4, "#fff") + C(x + 10, y - 33, 4.6, "#A6D65B");
const leafy = (x, y, s, c = "#4E9A3B") => [-52, -26, 0, 26, 52].map((t, i) => `<ellipse cx="${x}" cy="${y - s}" rx="${s * 0.34}" ry="${s}" fill="${i % 2 ? shade(c, 0.16) : c}" transform="rotate(${t} ${x} ${y})"/>`).join("");
const flower = (x, y, r, c, eye = "#F4B63F") => [0, 72, 144, 216, 288].map((a) => C((x + r * Math.cos((a * Math.PI) / 180)).toFixed(1), (y + r * Math.sin((a * Math.PI) / 180)).toFixed(1), (r * 0.78).toFixed(1), c)).join("") + C(x, y, (r * 0.6).toFixed(1), eye);

// A string of lights across the room.
function lights(y = 20) {
  let bulbs = "";
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const yy = y + Math.sin(t * Math.PI * 2) * 9 + 4;
    bulbs += C((t * 400).toFixed(0), (yy + 6).toFixed(1), 8.5, "#FFE08A", ' opacity=".3"') + C((t * 400).toFixed(0), (yy + 6).toFixed(1), 4.2, "#FFE9A8");
  }
  return L(`M-5 ${y + 4}C70 ${y + 20} 130 ${y + 20} 200 ${y + 4}S330 ${y - 12} 405 ${y + 4}`, "#5B4A3A", 1.8) + bulbs;
}

// A window on the street outside, by day or after dark.
function window_(x, y, w, h, night, palmAt = 0) {
  const inside = night
    ? R(0, 0, 160, 110, "#17225A") + C(128, 22, 9, "#FFF1C2") + [[20, 16], [52, 30], [88, 12], [104, 38]].map(([a, b]) => C(a, b, 1.4, "#fff")).join("") + R(-4, 58, 52, 60, "#2B3870") + R(100, 48, 64, 70, "#2B3870") + [[6, 66], [24, 66], [6, 84], [110, 58], [130, 58], [110, 78], [130, 78]].map(([a, b]) => R(a, b, 10, 10, "#FFD66B", 1)).join("")
    : R(0, 0, 160, 110, "#BFE6FB") + C(126, 24, 12, "#FFD84D") + E(40, 26, 20, 7, "#fff") + C(36, 21, 8, "#fff") + R(-4, 62, 50, 60, "#F2A98A") + R(104, 54, 60, 60, "#A9D2EC") + [[6, 70], [24, 70], [6, 88], [112, 62], [132, 62], [112, 82], [132, 82]].map(([a, b]) => R(a, b, 10, 11, "#fff", 1)).join("");
  const palm = palmAt === null ? "" : G(`translate(${palmAt} 0)`, L("M78 112C76 90 80 70 77 52", night ? "#4A3A34" : "#A9713A", 5) + [[-26, 6], [-20, -8], [0, -14], [20, -8], [26, 6]].map(([a, b]) => P(`M77 52q${a * 0.5} ${b - 10} ${a} ${b + 5}q${-a * 0.42}-5 ${-a} ${-b - 5}z`, night ? "#1F5A3A" : "#3E9A48")).join(""));
  return R(x - 6, y - 6, w + 12, h + 12, "#fff", 7) + `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 160 110" preserveAspectRatio="xMidYMax slice">${inside}${palm}</svg>` + R(x + w / 2 - 2.5, y, 5, h, "#fff") + R(x - 11, y + h + 4, w + 22, 7, "#E3D5C2", 3);
}

const room = (wall, floor = "") => R(0, 0, 400, 300, wall) + (floor ? R(0, 236, 400, 64, floor) : "");
const table = (c = WOOD) => P("M-14 300L26 214H374L414 300Z", c) + P("M26 214H374L377 221H23Z", shade(c, 0.22)) + L("M70 236h52M196 288h70M300 246h34M40 276h38", shade(c, -0.14), 2, ' opacity=".6"');

/* ---- what is on the table ---- */

const taco = (x, y, s = 1) => G(`translate(${x} ${y}) scale(${s})`, [[-13, "#6BAF45"], [-6, "#E5482D"], [1, "#fff"], [8, "#6BAF45"], [14, "#E5482D"]].map(([a, c]) => C(a, -11 - (a % 2 ? 2 : 0), 5, c)).join("") + P("M-20 0a20 19 0 0 1 40 0z", "#F2B84B") + C(-8, -6, 1.6, "#D9913F") + C(4, -10, 1.6, "#D9913F") + C(10, -4, 1.6, "#D9913F"));
const burger = (x, y, s = 1) => G(`translate(${x} ${y}) scale(${s})`, P("M-20 0h40a5 5 0 0 1-5 6h-30a5 5 0 0 1-5-6z", "#D9913F") + R(-21, -7, 42, 8, "#6E3B22", 4) + P("M-22-8h44l-7 6-7-5-8 5-8-5-7 5z", "#F7C83B") + P("M-23-10q5-6 10-1 6-6 12 0 6-6 12 0 6-5 12 1l-2 4h-42z", "#6BAF45") + P("M-21-12a21 16 0 0 1 42 0z", "#E3A24C") + [[-9, -18], [0, -22], [9, -18], [3, -15]].map(([a, b]) => E(a, b, 1.9, 1.2, "#FFF1C9")).join(""));
const fries = (x, y) => [-9, -5, -1, 3, 7].map((a, i) => R(x + a, y - 34 + (i % 2) * 5, 3.6, 24, "#F7C83B", 1)).join("") + P(`M${x - 13} ${y - 18}h26l-3 20h-20z`, "#E5482D") + L(`M${x - 9} ${y - 9}h18`, "#fff", 2.6);
const slice = (x, y, turn = 0, s = 1) => G(`translate(${x} ${y}) rotate(${turn}) scale(${s})`, P("M-16-15h32L0 26z", "#F7C95C") + R(-19, -20, 38, 9, "#D9913F", 4.5) + C(-5, -3, 4.4, "#C8402E") + C(6, -6, 4, "#C8402E") + C(1, 9, 3.6, "#C8402E"));
const sticks = (x, y, turn = 0) => G(`translate(${x} ${y}) rotate(${turn})`, L("M0 0L-6-46M3 0L5-47", "#8A3B2E", 3));
const bowl = (x, y, c, inside, s = 1) => G(`translate(${x} ${y}) scale(${s})`, P("M-44-8h88c0 20-16 34-30 36h-28c-14-2-30-16-30-36z", c) + L("M-40 4c18 8 62 8 80 0", shade(c, 0.35), 3) + E(0, -8, 44, 14, shade(c, -0.2)) + inside);
const sauce = (x, y, c) => E(x, y, 13, 6, "#fff") + E(x, y - 1, 10, 4.2, c);
const nigiri = (x, y) => R(x - 13, y - 5, 26, 11, "#fff", 5) + P(`M${x - 15} ${y - 4}c2-10 28-10 30 0-8 4-22 4-30 0z`, "#F58A4B") + L(`M${x - 6} ${y - 9}l3 5M${x + 2} ${y - 10}l3 5`, "#FFC49B", 1.6);
const roll_ = (x, y, c) => E(x, y, 10.5, 9, "#22312A") + E(x, y - 1, 8.2, 6.8, "#fff") + E(x, y - 1, 3.6, 3, c);

const DISHES = {
  tacos: { say: ["One more taco", "Extra lime, please"], on: plate(200, 258, 72) + taco(160, 258) + taco(200, 254) + taco(240, 258) + sauce(112, 262, "#D8433B") + sauce(292, 262, "#8DBB3D"), hand: (x, y) => taco(x, y, 0.95) },
  pizza: {
    say: ["Save me a slice", "Pull it apart"],
    on: E(200, 262, 96, 30, "#8A5A34") + E(200, 257, 90, 27, "#D9913F") + E(200, 256, 79, 22, "#F7C95C") + [[150, 256], [178, 247], [180, 266], [212, 262], [238, 268], [262, 254]].map(([x, y]) => E(x, y, 8, 4.4, "#C8402E")).join("") + [[164, 262], [198, 254], [244, 258], [226, 252]].map(([x, y]) => E(x, y, 4.5, 2.2, "#4E9A3B")).join("") + P("M200 256L226 233C240 235 254 239 264 244Z", "#8A5A34"),
    hand: (x, y) => L(`M${x + 2} ${y + 20}q8 22 42 48`, "#F9DD93", 3) + slice(x, y, 14, 1.05),
  },
  burgers: { say: ["Two hands needed", "Don't forget the fries"], on: plate(168, 262, 48) + burger(160, 258, 1.15) + fries(202, 264) + plate(262, 264, 34) + burger(262, 260, 0.95), hand: (x, y) => burger(x, y, 1) },
  noodles: {
    say: ["Slurp it loud", "Down to the last drop"],
    on: bowl(200, 254, "#C8402E", E(0, -8, 38, 10.5, "#E9B567") + L("M-26-8c8-6 14 5 22 0s14 5 22 0M-20-3c8-5 14 4 20 0", "#FFF0C4", 3) + E(14, -12, 9, 5, "#fff") + E(14, -12, 4.5, 2.8, "#F4A73B") + E(-16, -12, 8, 3.4, "#4E9A3B"), 1.25) + sauce(302, 260, "#D8433B") + sauce(100, 262, "#4E9A3B"),
    hand: (x, y) => sticks(x, y, 8) + L(`M${x - 1} ${y - 42}c4 12-4 18 0 32M${x + 5} ${y - 43}c4 12-4 16 0 30`, "#FFE3A3", 3),
  },
  dumplings: {
    say: ["Pass the dumplings", "Order one more basket"],
    on: [[152, 262], [248, 262]].map(([x, y]) => R(x - 40, y - 8, 80, 18, "#B9803F", 5) + L(`M${x - 40} ${y + 1}h80`, "#8A5A2C", 2) + E(x, y - 8, 40, 12, "#D9A864") + E(x, y - 8, 34, 9, "#F4E2BE") + [[-17, 0], [0, -3], [17, 0]].map(([a, b]) => P(`M${x + a - 11} ${y - 7 + b}c0-13 22-13 22 0z`, "#fff") + L(`M${x + a - 4} ${y - 15 + b}l4 4 4-4`, "#DADFE9", 1.6)).join("")).join("") + sauce(200, 280, "#5A3315"),
    hand: (x, y) => sticks(x, y, 8) + P(`M${x - 12} ${y - 40}c0-14 24-14 24 0z`, "#fff"),
  },
  sushi: {
    say: ["Just one more roll", "Close your eyes for this one"],
    on: R(110, 246, 180, 14, WOOD_DARK, 4) + R(118, 259, 10, 8, "#6E4526") + R(272, 259, 10, 8, "#6E4526") + nigiri(136, 242) + nigiri(168, 242) + roll_(204, 239, "#F58A4B") + roll_(228, 239, "#6BAF45") + roll_(252, 239, "#F58A4B") + roll_(275, 239, "#E5482D") + sauce(318, 262, "#3A231A") + C(96, 262, 6, "#8DBB3D"),
    hand: (x, y) => sticks(x, y, 8) + nigiri(x, y - 44),
  },
  grill: {
    say: ["Get messy", "Napkins required"],
    on: R(108, 244, 184, 34, "#8A5A34", 8) + R(114, 248, 172, 26, "#F2E3C8", 5) + [0, 1, 2, 3].map((i) => R(126 + i * 17, 250, 14, 21, "#8E3F22", 5) + L(`M${133 + i * 17} 253v15`, "#C8703E", 2)).join("") + [0, 1].map((i) => R(206 + i * 5, 252 + i * 9, 36, 8, "#F7C83B", 4) + L(`M${212 + i * 5} ${254 + i * 9}v4M${220 + i * 5} ${254 + i * 9}v4M${228 + i * 5} ${254 + i * 9}v4`, "#D9A21E", 1.4)).join("") + sauce(268, 262, "#7A2A1C") + steam(196, 240),
    hand: (x, y) => R(x - 6, y - 30, 13, 34, "#8E3F22", 5) + L(`M${x} ${y - 26}v24`, "#C8703E", 2.4) + R(x - 2, y - 40, 5, 12, "#FFF1DC", 2),
  },
  breakfast: {
    say: ["Slow morning", "Breakfast for lunch"],
    night: ["Breakfast for dinner"],
    on: plate(176, 264, 54) + [0, 1, 2, 3].map((i) => E(176, 260 - i * 6, 33, 9.5, i % 2 ? "#D9913F" : "#E9B061")).join("") + R(169, 233, 14, 7, "#FFF1A8", 2) + P("M150 243c8 5 14 2 20 5s22 4 32-3c2 8-3 12-6 18-2-6-5-8-9-7-8 3-22 3-30-2-3 6-7-4-7-11z", "#A5561E", ' opacity=".85"') + plate(272, 264, 38) + E(262, 262, 13, 6.5, "#fff") + C(262, 260, 4.4, "#F7B32B") + E(283, 266, 13, 6.5, "#fff") + C(283, 264, 4.4, "#F7B32B") + mug(112, 270, "#2C6FE3"),
    hand: (x, y) => L(`M${x} ${y + 4}L${x + 3} ${y - 24}`, "#AEB7C8", 3.4) + E(x + 4, y - 30, 11, 6.5, "#E9B061") + E(x + 4, y - 32, 11, 5, "#A5561E", ' opacity=".6"'),
  },
  pasta: {
    say: ["Twirl it", "Mop up the sauce"],
    on: plate(200, 260, 66) + E(200, 254, 44, 15, "#F4C869") + L("M164 252c12-10 20 8 32-2s22 8 38-2M168 260c12-7 22 5 34 0s18 4 30-2M176 245c10-5 18 4 26 0s14 3 22 0", "#FFE7A8", 3) + E(200, 245, 21, 8, "#C8402E") + C(192, 243, 4.6, "#8E3F22") + C(206, 242, 4.6, "#8E3F22") + E(200, 238, 6, 3, "#4E9A3B") + R(286, 254, 36, 12, "#D9913F", 6) + glass(110, 268, "#CFEAF7"),
    hand: (x, y) => L(`M${x} ${y + 4}L${x + 2} ${y - 24}`, "#AEB7C8", 3.4) + E(x + 2, y - 30, 8, 10, "#F4C869") + L(`M${x - 4} ${y - 26}c6 5 8 5 12 0M${x - 4} ${y - 32}c6 5 8 5 12 0`, "#FFE7A8", 2.2),
  },
  curry: {
    say: ["Tear, dip, repeat", "Turn up the spice"],
    on: E(200, 264, 98, 26, "#C9D0DB") + E(200, 261, 94, 24, "#EDF1F8") + [[136, 258, "#D9731F"], [176, 251, "#4E8A3A"], [218, 251, "#C8402E"]].map(([x, y, c]) => E(x, y + 3, 22, 10, "#8E97A8") + E(x, y, 20, 8.5, c) + E(x - 4, y - 2, 6, 2.4, "#fff", ' opacity=".6"')).join("") + P("M232 262c4-16 40-20 48-8s-6 20-22 20-28-4-26-12z", "#F0C98A") + [[246, 262], [260, 256], [268, 266]].map(([x, y]) => C(x, y, 2.6, "#C98A4B")).join("") + E(170, 273, 26, 6.5, "#fff"),
    hand: (x, y) => P(`M${x - 10} ${y - 4}c0-14 24-16 26-2s-22 14-26 2z`, "#F0C98A") + C(x + 4, y - 8, 2.4, "#C98A4B") + E(x + 9, y - 10, 6, 3.4, "#D9731F"),
  },
  kebab: {
    say: ["Pass the pita", "A little of everything"],
    on: plate(200, 262, 82) + E(196, 258, 46, 12, "#FFF1C9") + [0, 1].map((i) => L(`M134 ${252 + i * 11}h118`, "#AEB7C8", 2.4) + [0, 1, 2, 3].map((k) => R(146 + k * 23, 246 + i * 11, 17, 11, k % 2 ? "#D8433B" : "#8E4A26", 4)).join("")).join("") + E(108, 264, 21, 8.5, "#fff") + E(108, 262, 17, 6, "#EBD2A0") + C(108, 261, 2.4, "#C8402E") + E(298, 262, 26, 9, "#F0C98A") + E(300, 256, 24, 8, "#F7DBA9"),
    hand: (x, y) => E(x, y - 6, 15, 9, "#F0C98A") + C(x - 5, y - 10, 4.5, "#8E4A26") + C(x + 4, y - 11, 4.5, "#6BAF45") + C(x, y - 13, 3.6, "#D8433B"),
  },
  chicken: {
    say: ["Extra crispy", "Fingers count as forks"],
    on: P("M156 236h68l-8 40h-52z", "#fff") + [0, 1, 2, 3].map((i) => P(`M${159 + i * 17} 236h8.500l-1 40h-6.500z`, "#E5482D")).join("") + [[166, 232], [184, 226], [202, 227], [216, 233], [192, 236]].map(([x, y]) => E(x, y, 13, 10, "#D98A34") + E(x - 3, y - 3, 4, 2.4, "#F0B463")).join("") + plate(272, 266, 34) + E(264, 262, 14, 8, "#D98A34") + E(284, 264, 12, 7, "#C97B2A") + sauce(118, 266, "#F4B63F"),
    hand: (x, y) => R(x - 2, y - 12, 5, 16, "#FFF1DC", 2) + E(x, y - 22, 11, 13, "#D98A34") + E(x - 3, y - 26, 3.4, 3, "#F0B463"),
  },
  seafood: {
    say: ["Crack it open", "Squeeze the lemon"],
    on: E(200, 264, 92, 25, "#C9D0DB") + E(200, 261, 87, 22, "#E9F4FB") + G("translate(200 254)", E(0, 0, 30, 15, "#E5482D") + L("M-28-4C-44-12-48-22-40-30M28-4C44-12 48-22 40-30", "#E5482D", 6) + P("M-46-26c-6-10 4-18 10-14-2 4-2 6 2 8-4 6-8 8-12 6z", "#E5482D") + P("M46-26c6-10-4-18-10-14 2 4 2 6-2 8 4 6 8 8 12 6z", "#E5482D") + L("M-26 6l-12 8M-20 11l-8 9M26 6l12 8M20 11l8 9", "#E5482D", 4) + C(-8, -12, 2.4, INK) + C(8, -12, 2.4, INK) + L("M-6 3q6 4 12 0", "#8E2A1C", 2)) + P("M128 262a14 14 0 0 1 28 0z", "#F7DE5A") + P("M248 264a14 14 0 0 1 28 0z", "#F7DE5A") + sauce(316, 264, "#F4B63F"),
    hand: (x, y) => L(`M${x - 6} ${y - 6}c-10-10-4-26 8-26 10 0 13 9 8 14`, "#F58A6B", 9) + L(`M${x - 8} ${y - 16}l7 2M${x - 4} ${y - 25}l5 5`, "#FFC9B5", 2),
  },
  bowls: {
    say: ["Something fresh", "All the colors"],
    on: bowl(200, 254, "#F5F1E8", E(0, -8, 38, 10.5, "#fff") + E(-20, -11, 13, 6.5, "#F58A6B") + E(2, -15, 13, 6, "#6BAF45") + E(22, -10, 12, 6, "#F7C83B") + E(4, -5, 14, 5, "#7A4DDB") + C(-24, -14, 2, "#fff") + C(-14, -13, 2, "#fff"), 1.25) + glass(302, 268, "#F28BA8") + sauce(104, 264, "#5A3315"),
    hand: (x, y) => sticks(x, y, 8) + E(x, y - 46, 10, 6, "#F58A6B") + E(x + 5, y - 50, 6, 3, "#6BAF45"),
  },
  sandwich: {
    say: ["Half now, half later", "Extra pickles"],
    on: plate(200, 262, 78) + [[172, -8], [226, 8]].map(([x, t]) => G(`translate(${x} 252) rotate(${t})`, P("M-26 10L-26-4C-26-16 26-16 26-4V10z", "#E3A24C") + R(-27, 6, 54, 5, "#6BAF45", 2) + R(-26, 10, 52, 8, "#D77A78", 3) + R(-26, 17, 52, 4, "#F7C83B", 1) + R(-26, 20, 52, 8, "#E3A24C", 4))).join("") + E(270, 266, 12, 5.5, "#7BA33A") + E(130, 268, 12, 5.5, "#7BA33A") + glass(318, 268, "#F7DE5A"),
    hand: (x, y) => G(`translate(${x} ${y - 12}) rotate(-6) scale(.8)`, P("M-22 6L-22-4C-22-14 22-14 22-4V6z", "#E3A24C") + R(-23, 3, 46, 5, "#6BAF45", 2) + R(-22, 7, 44, 7, "#D77A78", 3) + R(-22, 13, 44, 8, "#E3A24C", 4)),
  },
  hotdogs: {
    say: ["All the toppings", "Mustard on everything"],
    on: R(112, 248, 176, 24, "#F2E3C8", 6) + [150, 200, 250].map((x) => R(x - 21, 246, 42, 15, "#E3A24C", 7) + R(x - 24, 243, 48, 10, "#B5432C", 5) + L(`M${x - 18} 247q5-5 9 0t9 0 9 0 9 0`, "#F7C83B", 2.6)).join("") + fries(320, 266) + sauce(92, 266, "#D8433B"),
    hand: (x, y) => G(`translate(${x} ${y - 10}) rotate(-10)`, R(-20, -2, 40, 14, "#E3A24C", 7) + R(-23, -6, 46, 10, "#B5432C", 5) + L("M-17-2q5-5 9 0t9 0 9 0 7 0", "#F7C83B", 2.6)),
  },
  pupusas: {
    say: ["Eat with your hands", "Pile on the curtido"],
    on: plate(196, 262, 74) + [[166, 260], [204, 262], [186, 250]].map(([x, y]) => E(x, y, 29, 10, "#D9A24C") + E(x, y - 2, 29, 9.500, "#F0C473") + E(x - 8, y - 3, 7, 2.6, "#C98A3A") + E(x + 9, y - 1, 6, 2.2, "#C98A3A")).join("") + E(252, 258, 19, 8, "#F6D9E6") + L("M240 257q6-6 12 0t12-1M242 262q6-5 12 0t9-1", "#E98FB2", 2.4) + sauce(304, 264, "#C8402E"),
    hand: (x, y) => P(`M${x - 17} ${y - 2}a17 13 0 0 1 34 0z`, "#F0C473") + L(`M${x - 8} ${y - 1}q3 12 0 16M${x + 3} ${y - 1}q3 9 0 13`, "#FFF1C9", 3),
  },
  steak: {
    say: ["Medium rare, please", "Save room for the sides"],
    on: plate(196, 261, 78) + P("M132 257c-1-15 22-23 45-19 25-4 49 4 49 18 0 13-21 18-44 17-27 2-49-2-50-16z", "#6E331D") + P("M137 252c6-11 24-15 41-12 20-3 39 3 43 12-10-5-20-5-30-4-19 1-38-3-54 4z", "#96502F") + L("M152 263l13-15M168 267l16-20M186 268l16-20M205 265l11-13", "#431C10", 3) + R(176, 239, 15, 8, "#FFF1A8", 2) + L("M236 247l34 11M233 253l36 12M230 260l30 9", "#5E9F2F", 5) + glass(302, 270, "#CFEAF7") + sauce(98, 264, "#8E3F22"),
    hand: (x, y) => L(`M${x} ${y + 4}L${x + 2} ${y - 24}M${x - 3} ${y - 32}l4 8M${x + 7} ${y - 32}l-4 8`, "#AEB7C8", 3) + R(x - 8, y - 43, 20, 14, "#6E331D", 4) + R(x - 6, y - 39, 16, 6, "#C8705A", 2),
  },
  fishchips: {
    say: ["Extra vinegar", "Pass the tartar sauce"],
    on: R(108, 246, 184, 32, "#8A5A34", 8) + R(114, 242, 172, 33, "#F4F1E8", 5) + L("M122 248h156M122 256h156M122 264h156", "#DAD4C4", 1.6) + [[216, 249, -18], [232, 246, 12], [246, 250, -8], [260, 247, 20], [226, 260, 8], [244, 262, -14], [262, 261, 6]].map(([x, y, r]) => G(`translate(${x} ${y}) rotate(${r})`, R(-12, -3.5, 24, 7, "#F7C83B", 2))).join("") + [[158, 251], [174, 261]].map(([x, y]) => P(`M${x - 36} ${y + 4}c4-14 30-18 50-10 8 2 16 0 22 4-4 8-12 10-22 10-22 6-46 6-50-4z`, "#D9983C") + P(`M${x - 26} ${y - 2}c10-6 26-7 38-3`, "#F0C274")).join("") + P("M196 274a13 11 0 0 1 25-4z", "#F7D84B") + sauce(318, 264, "#FFFDF2"),
    hand: (x, y) => G(`translate(${x} ${y - 14}) rotate(76)`, R(-15, -4, 30, 8, "#F7C83B", 2)),
  },
  shared: {
    say: ["Share a table", "That first bite", "Pass the plates"],
    on: plate(140, 262, 46) + E(140, 258, 24, 9, "#6BAF45") + C(132, 255, 4.4, "#E5482D") + C(146, 254, 4.4, "#E5482D") + C(140, 260, 4.4, "#F7C83B") + plate(212, 254, 42) + E(204, 251, 15, 7.5, "#D98A34") + E(222, 251, 13, 7, "#C97B2A") + E(213, 246, 11, 6, "#E3A24C") + plate(282, 264, 42) + E(282, 259, 25, 8.5, "#F7DE9A") + E(276, 256, 6, 3, "#E5482D") + E(290, 257, 6, 3, "#4E9A3B") + sauce(212, 282, "#D8433B"),
    hand: (x, y) => L(`M${x} ${y + 4}L${x + 2} ${y - 24}M${x - 3} ${y - 32}l4 8M${x + 7} ${y - 32}l-4 8`, "#AEB7C8", 3) + E(x + 2, y - 32, 8, 6.5, "#D98A34"),
  },
  supper: {
    say: ["Stay for one more course", "Tell me everything", "Save me a bite"],
    on: plate(138, 262, 44) + E(132, 257, 17, 7.500, "#F0C987") + [[150, 254], [158, 258], [148, 261]].map(([x, y]) => C(x, y, 5, "#5E9F2F")).join("") + plate(276, 262, 44) + E(270, 257, 18, 8, "#B5532F") + L("M288 253l12 5M286 258l12 4", "#F08A1D", 4.4) + R(203, 236, 8, 26, "#FFF6E2", 2) + P("M207 220c7 8 4 14 0 14s-7-6 0-14z", "#FFB23E") + C(207, 229, 13, "#FFE08A", ' opacity=".28"') + E(207, 263, 13, 5, "#C9A24A") + glass(186, 286, "#CFEAF7") + glass(232, 284, "#CFEAF7"),
    hand: (x, y) => L(`M${x} ${y + 4}L${x + 2} ${y - 24}M${x - 3} ${y - 32}l4 8M${x + 7} ${y - 32}l-4 8`, "#AEB7C8", 3) + E(x + 2, y - 32, 8, 6.5, "#F0C987"),
  },
  family: {
    say: ["Pass the big bowl", "Save some for me", "Family style"],
    on: G("translate(200 256) scale(1.25)", P("M-44-8h88c0 20-16 34-30 36h-28c-14-2-30-16-30-36z", "#2C6FE3") + L("M-40 4c18 8 62 8 80 0", "#7FA8F0", 3) + E(0, -8, 44, 14, "#1F55B4") + E(0, -11, 38, 13, "#7DBB42") + [[-20, -15, "#E5482D"], [2, -20, "#F7C83B"], [20, -13, "#E5482D"], [-6, -10, "#fff"], [12, -8, "#fff"]].map(([a, b, c]) => C(a, b, 4.6, c)).join("")) + plate(104, 268, 30) + E(104, 265, 15, 6, "#E3A24C") + plate(300, 268, 30) + E(300, 265, 15, 6, "#E3A24C"),
    hand: (x, y) => L(`M${x} ${y + 4}L${x + 2} ${y - 22}`, "#AEB7C8", 3.4) + E(x + 2, y - 28, 9, 7, "#AEB7C8") + E(x + 2, y - 31, 7.5, 5, "#7DBB42"),
  },
};

// Which of them fits the kind of place. The first line that fits decides. A kitchen with no line of its own
// gets the shared table: a drawing may never put the wrong food in front of somebody.
const MENU = [
  [/latin|colombia|guatemal|korean|ethiop/i, ["shared"]],
  [/taco|mexic|burrito|tex-mex/i, ["tacos"]],
  [/pizza/i, ["pizza"]],
  [/burger|diner/i, ["burgers"]],
  [/ramen|noodle|\bpho\b|vietnam|udon|thai|asian|malay|indones/i, ["noodles"]],
  [/dumpling|chinese/i, ["dumplings", "noodles"]],
  [/sushi/i, ["sushi"]],
  [/japan/i, ["sushi", "noodles"]],
  [/steak|argentin|brazil/i, ["steak"]],
  [/bbq/i, ["grill"]],
  [/breakfast|brunch|pancake|cr[eê]p/i, ["breakfast"]],
  [/ital|pasta/i, ["pasta"]],
  [/india/i, ["curry"]],
  [/kebab|falafel|medit|greek|persian|leban|turk|armen|middle east/i, ["kebab"]],
  [/chicken|wing|southern/i, ["chicken"]],
  [/fish and chips/i, ["fishchips"]],
  [/seafood|cajun/i, ["seafood"]],
  [/poke|hawai|salad|californian/i, ["bowls"]],
  [/sandwich|deli|bagel/i, ["sandwich"]],
  [/hot dog/i, ["hotdogs"]],
  [/salvador/i, ["pupusas"]],
];

const ANY = ["shared", "supper", "family"]; // good at any table

// "Restaurant" and "Quick eats" say nothing about the food, but the name on the sign often does.
const VAGUE = /^(restaurant|quick eats|american restaurant|american food|fusion restaurant)$/i;
const BY_NAME = [
  [/\bkorean?\b|mongolian|shabu|hot ?pot/i, ["shared"]],
  [/\bfish ?(and|&|n|'n'?|\+) ?chips\b/i, ["fishchips"]],
  [/cheese ?steak|philly|hoagie|french dip|sandwich|\bdeli\b|delicatessen|\bsubs\b/i, ["sandwich"]],
  [/\bmariscos?\b|seafood|\bcrabs?\b|oyster|lobster|shrimp|\bfish\b/i, ["seafood"]],
  [/\btacos?\b|taquer|burrito|\bmexican|birria|\btortas?\b|\bcocina\b|\bcantina\b/i, ["tacos"]],
  [/pizz/i, ["pizza"]],
  [/burger|\bdiner\b|drive-? ?in\b/i, ["burgers"]],
  [/sushi/i, ["sushi"]],
  [/teriyaki|\bpok[eé]\b|hawaiian|\bvegan\b|vegetarian|\bsalads?\b/i, ["bowls"]],
  [/ramen|noodle|\bpho\b|udon|\bthai\b/i, ["noodles"]],
  [/dumpling|dim sum|\bbaos?\b|\bwok\b|sz?echuan|hunan|mandarin|\bchin(a|ese)\b|\bmomos?\b/i, ["dumplings"]],
  [/japan/i, ["sushi", "noodles"]],
  [/\bsteak|chop ?house/i, ["steak"]],
  [/\bbbq\b|bar-?b-?q|barbe[cq]ue|smokehouse|\bribs?\b/i, ["grill"]],
  [/chicken|\bwings\b|soul food|southern/i, ["chicken"]],
  [/pancake|waffle|breakfast|\bbrunch\b/i, ["breakfast"]],
  [/trattoria|ristorante|osteria|\bpasta\b|\bitalian/i, ["pasta"]],
  [/curry|tandoor|masala|biryani|himalaya|nepal|\bindia\b|\bindian (cuisine|food|restaurant|kitchen|street|eatery|grill|bistro)\b/i, ["curry"]],
  [/k[aeo]b[ao]b|\bgyros?\b|shawarma|falafel|mediterranean|\bgreek\b/i, ["kebab"]],
  [/hot ?dog|corn ?dog|wiener/i, ["hotdogs"]],
  [/pupus/i, ["pupusas"]],
];

// The plates that would fit a spot, by the names in DISHES. Also used by the tests.
export function platesFor(label, name = "") {
  const said = VAGUE.test(label) ? BY_NAME.find(([re]) => re.test(name)) : null;
  return (said || MENU.find(([re]) => re.test(label)) || [0, ANY])[1];
}

// Some places the map calls a restaurant are something else by their name.
const NOT_A_TABLE = [
  [/donut|doughnut/i, "donuts"],
  [/ice cream|gelato|creamery|paleter|frozen yogurt|\bfroyo\b/i, "sweets"],
  [/bakery|panader|patisserie|\bbakeshop\b/i, "bakery"],
  [/brewing|brewery|\btap ?(room|house)\b|\bpub\b|\bsaloon\b|\btavern\b/i, "drinks"],
];

/* ---- the scenes: each gives back the picture and what to say about it ---- */

const choose = (list, roll) => list[Math.floor(roll() * list.length)];

// A table outside: a big umbrella, a hedge and the sky.
function outside(tone, night) {
  const wedge = (x0, x1, fill) => P(`M200-6L${x0} 66Q${(x0 + x1) / 2} 80 ${x1} 66Z`, fill);
  return (
    R(0, 0, 400, 300, night ? "#1D2767" : "#BFE6FB") + (night ? C(352, 40, 13, "#FFF1C2") + [[28, 30], [62, 96], [318, 92], [376, 106], [20, 118]].map(([x, y]) => C(x, y, 1.5, "#fff")).join("") : C(356, 38, 18, "#FFD84D") + E(38, 104, 30, 9, "#fff") + C(30, 96, 11, "#fff") + C(46, 95, 9, "#fff")) +
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => C(i * 40, 152 - (i % 2) * 7, 27, night ? "#1F5A3A" : i % 2 ? "#4E9A3B" : "#5DAB49")).join("") + R(-6, 158, 412, 150, night ? "#174A30" : "#458B36") + [[52, 140], [116, 150], [286, 148], [348, 138]].map(([x, y], i) => flower(x, y, 5, i % 2 ? "#F9B4CB" : "#fff")).join("") +
    R(197, 0, 6, 230, "#8A5A34") + wedge(40, 104, tone) + wedge(104, 168, "#fff") + wedge(168, 232, tone) + wedge(232, 296, "#fff") + wedge(296, 360, tone) +
    (night ? lights(74) : "")
  );
}

function eat({ roll, who, label, name, plate: own, patio, night }) {
  const kind = choose(own ? [own] : platesFor(label, name), roll);
  const dish = DISHES[kind];
  const wall = choose(["#FFE6C9", "#FBD9C4", "#DDEFD9", "#D9EAF7", "#FDE7A9"], roll);
  const [a, b, c] = who;
  const shadeOf = choose(["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62"].filter((tone) => tone !== a.top && tone !== b.top), roll);
  return {
    say: choose((night && dish.night) || dish.say, roll),
    art:
      (patio ? outside(shadeOf, night) : room(wall) + window_(142, 54, 116, 84, night, null) + lights(16) + R(-6, 158, 412, 8, shade(wall, -0.1)) + R(-6, 166, 412, 140, shade(wall, -0.05))) +
      bust(c, { x: 200, y: 156, s: 1.05, mood: "laugh", tilt: -4 }) +
      bust(a, { x: 88, y: 164, s: 1.24, turn: 1, mood: "bliss" }) +
      bust(b, { x: 312, y: 164, s: 1.24, turn: -1, mood: "laugh", tilt: 5 }) +
      table() + dish.on +
      arm(b, [272, 190], [262, 236], [238, 244]) +
      dish.hand(146, 186) + arm(a, [126, 192], [160, 226], [146, 190]),
  };
}

function coffee({ roll, who, label, night }) {
  const boba = /boba/i.test(label), tea = /tea/i.test(label), juice = /juice|smoothie/i.test(label), bagel = /bagel/i.test(label);
  const wall = choose(["#EAD9C4", "#D7E7DF", "#F5DDC2", "#D9E3F2"], roll);
  const [a, b] = who;
  const cupBoba = (x, y, c) => P(`M${x - 13} ${y - 36}h26l-4 40h-18z`, "#fff", ' opacity=".7"') + P(`M${x - 12} ${y - 28}h24l-3.200 31h-17.600z`, c) + [[-5, -3], [1, -5], [6, -2], [-2, -9], [4, -10]].map(([q, r]) => C(x + q, y + r, 2.7, "#2A1A16")).join("") + R(x - 15, y - 39, 30, 5, "#fff", 2.5) + L(`M${x + 2} ${y - 38}L${x + 7} ${y - 58}`, "#E5482D", 4);
  const cup = (x, y, i) => (boba ? cupBoba(x, y, i ? "#C9A3E8" : "#DDB07F") : juice ? glass(x, y, i ? "#8DBB3D" : "#F7A23B") : mug(x, y, i ? "#2C6FE3" : "#fff", tea ? "#B5702A" : "#6B4226") + steam(x - 2, y - 26, 0.9));
  return {
    say: choose(boba ? ["Shake, poke, sip", "Chewy to the last sip"] : juice ? [night ? "Something fresh to sip" : "Sip some sunshine"] : tea ? ["Let it steep", "Pour another cup"] : ["That first sip", "Stay a while", "A seat by the window"], roll),
    art:
      R(0, 0, 400, 300, wall) + window_(38, 34, 324, 142, night) +
      [[70, 0], [330, 0]].map(([x]) => L(`M${x} 0v26`, INK, 2) + P(`M${x - 20} 46a20 21 0 0 1 40 0z`, "#1E9E62") + C(x, 47, 5, "#FFE9A8")).join("") +
      bust(a, { x: 132, y: 164, s: 1.26, turn: 0, mood: "bliss", tilt: -4 }) +
      bust(b, { x: 274, y: 164, s: 1.26, turn: -1, mood: "smile" }) +
      R(-6, 236, 412, 12, "#B9743F") + R(-6, 246, 412, 60, "#8E5730") +
      // A holds the cup with both hands; B has a book and a cup of their own
      cup(132, 212, 0) + arm(a, [94, 196], [88, 240], [117, 206]) + arm(a, [170, 196], [178, 240], [148, 206]) +
      G("translate(272 224) rotate(-3)", P("M-34-12C-22-18-8-16 0-9 8-16 22-18 34-12V12C22 6 8 8 0 14-8 8-22 6-34 12Z", "#fff") + L("M0-9v22", "#C9D0DB", 2) + L("M-26-6q9-3 18 1M-26 0q9-3 18 1M8-5q9-4 18-1M8 1q9-4 18-1", "#C9D0DB", 1.8)) + arm(b, [236, 196], [226, 238], [240, 226]) + arm(b, [312, 196], [322, 238], [304, 224]) +
      cup(352, 240, 1) + plate(54, 238, 28) + (bagel ? E(54, 232, 17, 8, "#D9913F") + E(54, 230, 5, 2.4, "#FFF6E2") : P("M36 233c2-14 34-16 38-2-6-4-9-3-12 0-5-4-10-4-14 0-4-3-8-2-12 2z", "#D9913F") + L("M48 224l4 7M58 223l1 7", "#F6D09A", 2)),
  };
}

function sweets({ roll, who, label, night }) {
  const donut = /donut/i.test(label), candy = /candy|chocolate/i.test(label), froyo = /yogurt/i.test(label);
  const a = who[0], b = kid(who[1]);
  const cone = (x, y, n, s = 1) => G(`translate(${x} ${y}) scale(${s})`, P("M-12-24h24L0 14z", "#E7A95C") + L("M-7-20l10 14M7-20l-10 14", "#C9843A", 1.6) + ["#F9B4CB", "#FFF6DF", "#B5E3C9", "#8A5A34"].slice(0, n).map((c, i) => C(i % 2 ? 3 : -1, -32 - i * 15, 14 - i * 1.3, c) + C((i % 2 ? 3 : -1) - 5, -37 - i * 15, 2.6, "#fff", ' opacity=".7"')).join("") + C(1, -34 - n * 15, 4.6, "#D8433B"));
  const ring = (x, y, c, s = 1) => G(`translate(${x} ${y}) scale(${s})`, C(0, 0, 19, "#D9913F") + C(0, -1.5, 16.5, c) + C(0, 0, 5.6, "#FFF1DC") + [[-10, -5, "#fff"], [-4, -12, "#2C6FE3"], [7, -11, "#F4D03F"], [11, 0, "#fff"], [5, 10, "#1E9E62"], [-8, 7, "#F4D03F"]].map(([p, q, k]) => R(p, q, 5, 2, k, 1)).join(""));
  const pop = (x, y, c, s = 1) => G(`translate(${x} ${y}) scale(${s})`, R(-1.8, -14, 3.6, 34, "#fff", 1.8) + C(0, -28, 17, c) + L("M0-28c3-5 8-1 5 4s-13 3-13-5 10-13 17-6", "#fff", 3));
  const cupY = (x, y, c, s = 1) => G(`translate(${x} ${y}) scale(${s})`, P("M-15-14h30l-4 26h-22z", "#fff") + P("M-12-2h24l-1.300 7h-21.400z", "#E64E91") + E(0, -15, 15, 6, c) + E(-1, -22, 11, 6, c) + E(1, -29, 7, 5, c) + C(9, -20, 3.4, "#D8433B") + C(-8, -19, 3, "#2C6FE3"));
  const thing = (x, y, i, s) => (donut ? ring(x, y - 16, i ? "#F28BA8" : "#7A4A2A", s) : candy ? pop(x, y, i ? "#E64E91" : "#0D98A6", s) : froyo ? cupY(x, y, i ? "#FFF6DF" : "#F9B4CB", s) : cone(x, y, i ? 3 : 2, s));
  const skyC = night ? "#1B2460" : "#BFE6FB";
  let stripes = "";
  for (let i = 0; i < 10; i++) stripes += P(`M${i * 42 - 10} -4h42v44a21 18 0 0 1-42 0z`, i % 2 ? "#fff" : "#E64E91");
  return {
    say: choose(donut ? ["Pick the pink one", "One for the road"] : candy ? ["Kid in a candy store"] : ["Get the extra scoop", "Lick it before it drips"], roll),
    art:
      R(0, 0, 400, 300, skyC) + (night ? C(330, 84, 14, "#FFF1C2") : C(336, 86, 20, "#FFD84D") + E(74, 92, 32, 10, "#fff") + C(66, 84, 13, "#fff") + C(84, 82, 11, "#fff")) +
      R(-10, 150, 130, 160, night ? "#3A2F6B" : "#F9C9A7") + R(292, 136, 130, 170, night ? "#2B3870" : "#A9D2EC") + [[14, 168], [54, 168], [312, 156], [352, 156]].map(([x, y]) => R(x, y, 24, 30, night ? "#FFD66B" : "#fff", 3)).join("") +
      R(0, 262, 400, 40, night ? "#5E6580" : "#E6E9F0") + stripes +
      bust(a, { x: 140, y: 172, s: 1.34, turn: 1, mood: "laugh", tilt: 4 }) + bust(b, { x: 272, y: 206, s: 1.12, turn: -1, mood: "laugh", tilt: -5 }) +
      thing(196, 190, 0, 1.05) + arm(a, [180, 204], [208, 240], [197, 192]) +
      thing(222, 212, 1, 1.05) + arm(b, [240, 230], [226, 262], [222, 216]),
  };
}

function bakery({ roll, who }) {
  const [a, b] = who;
  const loaf = (x, y, s = 1) => G(`translate(${x} ${y}) scale(${s})`, P("M-26 8c-6-24 58-24 52 0z", "#D8923F") + L("M-12-6l6 10M0-9l6 11M12-7l5 9", "#F6D09A", 3));
  return {
    say: choose(["Follow the smell", "One for now, one for later"], roll),
    art:
      R(0, 0, 400, 300, "#FCE6CF") + [54, 112].map((y) => R(20, y, 360, 7, WOOD_DARK, 2)).join("") +
      [48, 104, 160, 216, 272, 330].map((x) => loaf(x + 4, 46, 0.9)).join("") + [36, 60, 84].map((x) => R(x, 72, 12, 40, "#C27A2C", 6)).join("") + [146, 182, 218].map((x) => C(x, 101, 13, "#E9A94F") + C(x, 101, 4.6, "#FCE6CF")).join("") + [272, 312, 350].map((x) => P(`M${x - 15} 111c-4-22 34-22 30 0z`, "#E9A94F")).join("") +
      bust(a, { x: 118, y: 172, s: 1.28, turn: 1, mood: "smile", apron: "#FFFFFF", hat: "baker" }) + bust(b, { x: 288, y: 172, s: 1.28, turn: -1, mood: "bliss" }) +
      R(-6, 244, 412, 12, "#E64E91") + R(-6, 254, 412, 50, "#fff") + R(14, 262, 372, 30, "#FDE3EE", 5) + [40, 92, 144, 196, 248, 300, 352].map((x, i) => (i % 2 ? P(`M${x - 15} 288c0-20 30-20 30 0z`, "#E9A94F") + C(x, 270, 3.4, "#D8433B") : C(x, 279, 11, "#F9B4CB") + C(x, 279, 4, "#FDE3EE"))).join("") +
      // the bag changes hands
      G("translate(204 206)", [-9, 1, 10].map((x, i) => R(x - 5, -50 + i * 5, 11, 46, "#D8923F", 5.5) + L(`M${x - 2} ${-40 + i * 5}l5 5M${x - 2} ${-30 + i * 5}l5 5`, "#F6D09A", 2)).join("") + P("M-21-26h44l-3 56h-38z", "#E9D3AE") + P("M-21-26l6-5 6 5 6-5 6 5 6-5 6 5 6-5 5 5v6h-47z", "#F4E3C6") + C(1, 4, 8, "#E64E91")) + steam(204, 152, 1) +
      arm(a, [156, 204], [160, 242], [186, 222]) + arm(b, [250, 204], [250, 242], [226, 218]),
  };
}

// A wine shop is for taking a bottle home, not a bar to sit at.
function bottleShop({ roll, who }) {
  const [a, b] = who;
  const tones = ["#7A1F35", "#2F5D3A", "#D9B24C", "#5A2A4E", "#3E6B4A", "#B5566E"];
  const bottle = (x, y, c, s = 1) => G(`translate(${x} ${y}) scale(${s})`, R(-4, -53, 8, 20, c, 2) + R(-5, -56, 10, 9, shade(c, -0.3), 2) + P("M-4-36C-5-30-11-28-11-20V-2q0 2 2 2H9q2 0 2-2V-20C11-28 5-30 4-36Z", c) + R(-8, -19, 16, 12, "#FFF6E2", 1.5) + L("M-7-30v24", shade(c, 0.4), 2));
  const row = (y, k) => R(0, y, 400, 8, WOOD_DARK) + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => bottle(18 + i * 33, y, tones[(i * k + 1) % 6], 0.92)).join("");
  return {
    say: choose(["Something for tonight", "Ask what to open first"], roll),
    art:
      R(0, 0, 400, 300, "#F3E2CC") + row(78, 1) + row(148, 5) + R(0, 250, 400, 50, "#B98A5A") + R(0, 250, 400, 7, "#D2A673") +
      bust(b, { x: 304, y: 178, s: 1.24, turn: -1, mood: "smile", tilt: -3, apron: "#7A1F35" }) + bust(a, { x: 112, y: 174, s: 1.32, turn: 1, mood: "laugh", tilt: 3 }) +
      bottle(208, 232, "#7A1F35", 1.5) + arm(a, [152, 204], [170, 244], [194, 212]) + arm(b, [268, 206], [254, 246], [222, 222]),
  };
}

function drinks({ roll, who, label }) {
  if (/wine shop/i.test(label)) return bottleShop({ roll, who });
  const [a, b, c] = who;
  const kind = /wine/i.test(label) ? "wine" : /beer|pub/i.test(label) ? "beer" : /cocktail/i.test(label) ? "cocktail" : "mixed";
  const cup = (x, y, i) => (kind === "wine" ? wine(x, y, i % 2 ? "#F2C75C" : "#9B2743") : kind === "beer" ? beer(x, y) : kind === "cocktail" ? cocktail(x, y, ["#EE6C8A", "#F08A1D", "#6BD3A6"][i]) : [beer(x, y), cocktail(x, y), wine(x, y)][i]);
  const bottles = [["#6BD3A6", 34], ["#F4B63F", 28], ["#EE6C8A", 38], ["#7EC8F2", 30], ["#F08A1D", 36], ["#B79CF2", 28], ["#6BD3A6", 34], ["#EE6C8A", 30], ["#F4B63F", 38], ["#7EC8F2", 32], ["#F08A1D", 28], ["#B79CF2", 36]];
  return {
    say: choose(["Cheers", "Stay for one more", "Clink", "Tell me everything"], roll),
    art:
      R(0, 0, 400, 300, "#241B4B") + R(0, 0, 400, 140, "#2F2460") + [78, 134].map((y) => R(0, y, 400, 6, "#4A3A8A")).join("") +
      bottles.map(([k, h], i) => R(14 + i * 33, 78 - h, 14, h, k, 3, ' opacity=".9"') + R(18 + i * 33, 70 - h, 6, 10, k, 2, ' opacity=".9"')).join("") + bottles.map(([k, h], i) => (i % 3 ? R(22 + i * 33, 134 - h * 0.8, 13, h * 0.8, k, 3, ' opacity=".55"') : "")).join("") +
      lights(10) + E(200, 150, 190, 90, "#7A4DDB", ' opacity=".28"') +
      bust(c, { x: 200, y: 150, s: 1.06, mood: "laugh" }) + bust(a, { x: 86, y: 170, s: 1.3, turn: 1, mood: "laugh", tilt: 4 }) + bust(b, { x: 314, y: 170, s: 1.3, turn: -1, mood: "smile", tilt: -4 }) +
      R(-6, 250, 412, 12, "#A9743F") + R(-6, 261, 412, 45, "#6E4526") +
      cup(166, 218, 0) + cup(236, 216, 1) + cup(201, 206, 2) +
      L("M182 172l-8-9M201 164v-11M220 172l8-9", "#FFE08A", 3.4) +
      arm(a, [124, 202], [148, 244], [164, 218]) + arm(b, [276, 202], [254, 244], [238, 216]) + arm(c, [226, 178], [226, 212], [205, 206]),
  };
}

function market({ roll, who, label }) {
  const [a, b] = who;
  const counter = /cheese|butcher|deli|fish/i.test(label);
  const crate = (x, y, cs) => [0, 1, 2, 3, 4].map((i) => C(x + 11 + i * 16, y - 4 - (i % 2) * 5, 10.5, cs[i % cs.length]) + C(x + 8 + i * 16, y - 8 - (i % 2) * 5, 2.4, "#fff", ' opacity=".6"')).join("") + R(x, y, 86, 32, "#C98F4E", 4) + L(`M${x} ${y + 11}h86M${x} ${y + 22}h86`, "#A9713A", 2);
  const wheels = [["#F4C64A", 60], ["#F7E3A0", 48], ["#E8A33B", 54], ["#fff4d8", 46]].map(([c, w], i) => R(20 + i * 94, 262, w, 24, c, 6) + E(20 + i * 94 + w / 2, 262, w / 2, 8, shade(c, 0.35))).join("");
  const goods = /butcher/i.test(label) ? [30, 120, 210, 300].map((x, i) => (i % 2 ? L(`M${x} 274q16-14 32 0t32 0`, "#B5432C", 13) : E(x + 26, 274, 30, 13, "#D8635A") + E(x + 26, 274, 12, 5, "#F7C9C2"))).join("") : /fish/i.test(label) ? [40, 130, 220, 310].map((x, i) => E(x + 24, 274, 30, 11, i % 2 ? "#7EC8F2" : "#F58A6B") + P(`M${x + 50} 274l16-10v20z`, i % 2 ? "#7EC8F2" : "#F58A6B") + C(x + 6, 272, 2.4, INK)).join("") : wheels;
  return {
    say: choose(counter ? ["Dinner starts here", "Take the good stuff home"] : ["Fill the basket", "Pick the ripe one"], roll),
    art:
      R(0, 0, 400, 300, "#E3F3E4") + R(0, 0, 400, 46, "#1E9E62") + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => P(`M${i * 42 - 8} 40h42v10a21 16 0 0 1-42 0z`, i % 2 ? "#fff" : "#1E9E62")).join("") +
      [[52, "#F4B63F"], [348, "#F4B63F"]].map(([x]) => L(`M${x} 56v18`, "#5B4A3A", 2) + C(x, 82, 9, "#FFE9A8")).join("") +
      bust(b, { x: 118, y: 168, s: 1.26, turn: 1, mood: "smile", apron: "#1E9E62" }) + bust(a, { x: 286, y: 168, s: 1.26, turn: -1, mood: "bliss", tilt: -3 }) +
      (counter ? R(-6, 238, 412, 12, "#A9743F") + R(-6, 248, 412, 60, "#DDF0FA") + goods : crate(4, 252, ["#F08A1D", "#F4A33F"]) + crate(104, 252, ["#D8433B", "#E9675C"]) + crate(204, 252, ["#7DBB42", "#9ACB5E"]) + crate(306, 252, ["#7A4DDB", "#9A78E6"])) +
      (counter
        ? (/butcher|fish/i.test(label)
            ? G("translate(204 200) rotate(-5)", R(-25, -16, 50, 34, "#E9D3AE", 6) + P("M-25-8L0 4L25-8V-10a6 6 0 0 0-6-6H-19a6 6 0 0 0-6 6Z", "#F4E3C6") + L("M-25 6H25M0-16V18", "#C8402E", 2.6) + L("M0 6q-10-10-12-2t12 2q10-10 12-2t-12 2", "#C8402E", 2.4))
            : P("M182 206l34-20 6 22z", "#F4C64A") + C(200, 201, 2.6, "#D99F2A") + C(212, 197, 2, "#D99F2A")) +
          arm(b, [156, 200], [160, 240], [184, 212]) + arm(a, [248, 200], [246, 240], [225, 212])
        : arm(b, [156, 200], [178, 236], [200, 214]) + G("translate(208 200)", P("M-17-10h34l-4 38h-26z", "#E9D3AE") + leafy(-2, -8, 13) + C(8, -12, 7, "#E5482D")) + arm(a, [250, 200], [240, 238], [254, 174]) + C(252, 158, 12, "#F4A33F") + C(248, 154, 3, "#fff", ' opacity=".7"') + E(258, 146, 6, 3, "#4E9A3B")),
  };
}

function style({ roll, who, label }) {
  const [a, b] = who;
  const wall = choose(["#D8F0EF", "#FBE3EA", "#EDE6F9"], roll);
  const jacket = (x, y, c) => G(`translate(${x} ${y})`, L("M0-44c0-7 9-7 8 0-1 4-8 4-8 9", "#7B8496", 3) + P("M-20-34H20L46-14L36 10L24 0V62H-24V0L-36 10L-46-14Z", c) + P("M-8-34L0-14L8-34Z", shade(c, -0.24)) + L("M0-14V62", shade(c, -0.24), 2.6) + R(-18, 26, 12, 3, shade(c, -0.24), 1.5) + R(7, 26, 12, 3, shade(c, -0.24), 1.5) + [6, 20, 38, 52].map((q) => C(5, q, 1.8, "#F4D03F")).join(""));
  const shoe = (x, y, c, f = 1) => G(`translate(${x} ${y}) scale(${f} 1)`, P("M-22-12h16c6 8 16 10 26 12 5 1 5 10 0 10h-42z", c) + R(-23, 6, 48, 6, "#fff", 3) + L("M-4-8l5-4M2-4l5-4", "#fff", 2.4));
  const gem = /jewel|watch|access/i.test(label), shoes = /shoe/i.test(label), scent = /perfum|beauty/i.test(label), yarn = /yarn|fabric|sew/i.test(label);
  const shelf = (things) => [96, 162].map((y, r) => R(4, y, 112, 7, WOOD_DARK, 2) + [24, 60, 96].map((x, i) => things(x, y, r * 3 + i)).join("")).join("");
  const some = ["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB", "#F08FAE"];
  const rack = shoes
    ? shelf((x, y, i) => G(`translate(${x} ${y - 9}) scale(.68)`, shoe(0, -2, some[i])))
    : gem
      ? shelf((x, y, i) => (i % 2 ? R(x - 12, y - 15, 24, 15, some[i], 3) + C(x, y - 19, 5, "#7EC8F2") : P(`M${x - 13} ${y}c0-20 4-26 13-30 9 4 13 10 13 30z`, "#F5F1E8") + L(`M${x - 6} ${y - 20}q6 12 12 0`, "#F4B63F", 2.4)))
      : scent
        ? shelf((x, y, i) => R(x - 9, y - 22, 18, 22, some[i], i % 2 ? 9 : 4) + R(x - 4, y - 30, 8, 9, "#F4B63F", 2))
        : yarn
          ? shelf((x, y, i) => C(x, y - 14, 14, some[i]) + L(`M${x - 11} ${y - 18}q11-6 22 2M${x - 12} ${y - 11}q12-6 23 3`, "#fff", 2, ' opacity=".6"'))
          : L("M4 66h112M12 66v190M108 66v190", "#7B8496", 4) + [[26, "#E5482D"], [58, "#F4B63F"], [90, "#2C6FE3"]].map(([x, c]) => L(`M${x} 66v8`, "#7B8496", 2.4) + P(`M${x - 13} 76h26l4 70h-34z`, c)).join("");
  let hold;
  if (shoes) hold = G("translate(212 176) rotate(-8) scale(1.35)", shoe(0, 0, a.top === "#E5482D" ? "#2C6FE3" : "#E5482D")) + L("M196 140l-6-12M216 136v-13M236 142l7-11", "#F4B63F", 3.4) + arm(a, [178, 206], [204, 246], [208, 194]);
  else if (gem) hold = L("M116 182C122 210 162 210 168 182", "#F4B63F", 3.4) + C(142, 206, 7, "#7EC8F2") + C(139.5, 203.5, 2, "#fff") + arm(a, [178, 206], [206, 236], [166, 192]);
  else if (scent) hold = G("translate(206 190)", R(-13, -10, 26, 34, "#F9B4CB", 6) + R(-6, -20, 12, 11, "#F4B63F", 2) + C(0, 8, 6, "#fff", ' opacity=".6"')) + L("M190 164l-8-5M190 172h-10M191 180l-8 4", "#F28BA8", 3) + arm(a, [178, 206], [210, 246], [206, 212]);
  else if (yarn) hold = G("translate(204 196)", C(0, 0, 22, "#E64E91") + L("M-18-8c12-8 26-6 36 2M-20 4c14-8 30-4 38 6M-10-18c-6 12-2 30 8 38", "#F9B4CB", 3)) + L("M190 172l-16-26M220 174l18-28", "#C98F4E", 4) + arm(a, [178, 206], [210, 246], [204, 214]);
  else hold = jacket(150, 200, choose(["#2C6FE3", "#1E9E62", "#7A4A2A", "#E5482D"].filter((c) => c !== a.top), roll)) + arm(a, [106, 200], [86, 232], [116, 184]) + arm(a, [184, 200], [208, 232], [182, 184]);
  return {
    say: choose(shoes ? ["Take them for a walk"] : gem ? ["Wear it out the door"] : scent ? ["Find your scent"] : yarn ? ["Make it yourself"] : ["Try it on", "See how it fits"], roll),
    art:
      R(0, 0, 400, 300, wall) + R(0, 250, 400, 50, shade(wall, -0.1)) + rack +
      R(300, 40, 84, 214, "#C98F4E", 10) + R(308, 48, 68, 198, "#EAF6FD", 6) + P("M316 236L366 60h8v40L336 244h-20z", "#fff", ' opacity=".6"') +
      bust(b, { x: 292, y: 176, s: 1.22, turn: -1, mood: "laugh", tilt: 4 }) + bust(a, { x: 145, y: 172, s: 1.32, turn: 0, mood: "smile" }) + hold +
      (shoes ? "" : arm(b, [256, 206], [240, 244], [238, 200]) + L("M238 196v-14", b.skin, 7)),
  };
}

function books({ roll, who, label }) {
  const [a] = who;
  const cs = ["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB", "#F08FAE", "#0D98A6", "#8A5A34", "#F5F1E8"];
  let shelves = "";
  [[14, 8], [76, 70], [138, 132], [200, 194]].forEach(([, top], row) => {
    let x = 6;
    for (let i = 0; x < 396; i++) {
      const w = 11 + ((i * 7 + row * 3) % 8), h = 36 + ((i * 11 + row * 5) % 15);
      shelves += R(x, top + 54 - h, w, h, cs[(i * 5 + row * 2) % cs.length], 2) + R(x + 2.5, top + 54 - h + 7, w - 5, 3, "#fff", 0, ' opacity=".6"');
      x += w + 2;
    }
    shelves += R(0, top + 54, 400, 7, "#7A4B2A");
  });
  const paper = /stationery/i.test(label);
  return {
    say: choose(paper ? ["Write it by hand"] : ["Lose an hour in here", "Just one more chapter", "Find the next one"], roll),
    art:
      R(0, 0, 400, 300, "#A46B40") + shelves + R(0, 256, 400, 44, "#7A3F35") +
      L("M340 256V96", INK, 5) + P("M306 100h68l-16-44h-36z", "#FFE9A8") + E(340, 150, 90, 70, "#FFE9A8", ' opacity=".2"') + R(318, 252, 44, 7, INK, 3) +
      // the armchair, the reader, the book
      R(78, 116, 190, 150, "#B23A2E", 36) + R(92, 130, 162, 120, "#C8503F", 28) +
      bust(a, { x: 173, y: 170, s: 1.3, turn: 0, mood: "bliss", tilt: 4 }) + R(56, 188, 44, 88, "#B23A2E", 20) + R(246, 188, 44, 88, "#B23A2E", 20) + R(92, 254, 162, 24, "#A23327", 8) +
      G("translate(173 224)", P("M-50-18C-32-26-12-24 0-13 12-24 32-26 50-18V20C32 13 12 15 0 24-12 15-32 13-50 20Z", choose(["#2C6FE3", "#F4B63F", "#1E9E62"], roll)) + P("M-44-21C-29-28-12-26 0-16 12-26 29-28 44-21V13C29 7 12 9 0 18-12 9-29 7-44 13Z", "#fff") + L("M0-16v33", "#C9D0DB", 2.4) + L("M-35-13q13-4 26 2M-35-4q13-4 26 2M-35 4q13-4 26 2M9-12q13-6 26-1M9-3q13-6 26-1M9 5q13-6 26-1", "#C9D0DB", 2)) +
      (paper ? L("M214 232L232 188", "#F4B63F", 6) + L("M212.500 236L214 232", INK, 3) : "") + arm(a, [132, 204], [112, 246], [126, 228]) + arm(a, [214, 204], [234, 246], [220, 228]) +
      [["#F4B63F", 70], ["#2C6FE3", 62], ["#1E9E62", 74]].map(([c, w], i) => R(20 + (74 - w) / 2, 282 - i * 13, w, 12, c, 3)).join("") + mug(57, 254, "#fff"),
  };
}

function art({ roll, who, label, name }) {
  const [a, b] = who;
  const camera = /camera|photo/i.test(label);
  if (/art shop/i.test(label) && /galler|galer|fine art|museum/i.test(name)) {
    const frame = (x, y, w, h, inside) => R(x - 7, y - 7, w + 14, h + 14, "#C98F4E", 3) + `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside}</svg>`;
    return {
      say: choose(["Slow down and look", "What do you see in it?"], roll),
      art:
        R(0, 0, 400, 300, "#F4EFE6") + R(0, 252, 400, 48, "#D9C3A0") + R(0, 246, 400, 7, "#fff") +
        frame(136, 26, 128, 92, R(0, 0, 128, 92, "#FDE7A9") + C(88, 34, 20, "#E5482D") + P("M0 92V64C24 48 46 74 72 58S112 52 128 66V92Z", "#2C6FE3") + P("M0 92V80C30 68 60 88 128 76V92Z", "#1E9E62")) +
        frame(26, 40, 62, 78, R(0, 0, 62, 78, "#BFE3F5") + C(31, 34, 19, "#fff") + C(31, 34, 10, "#7A4DDB") + R(28, 52, 6, 26, "#1E9E62")) +
        frame(312, 40, 62, 78, R(0, 0, 62, 78, "#F9B4CB") + R(8, 10, 22, 26, "#F4B63F") + R(34, 30, 20, 38, "#2B3350") + C(20, 56, 10, "#fff")) +
        [57, 200, 343].map((x) => P(`M${x - 6} 0h12l5 9h-22z`, "#8E97A8")).join("") +
        bust(a, { x: 112, y: 188, s: 1.34, turn: 1, mood: "smile", tilt: -4 }) + bust(b, { x: 292, y: 190, s: 1.28, turn: -1, mood: "bliss", tilt: 4 }) +
        arm(a, [152, 218], [188, 214], [194, 150]) + L("M194 146l1-13", a.skin, 7),
    };
  }
  if (camera) {
    return {
      say: choose(["Slow down and look", "Wait for the light"], roll),
      art:
        R(0, 0, 400, 300, "#DDE6F5") + [[24, 34, "#F9C9A7"], [112, 22, "#BFE3F5"], [230, 26, "#DCEBC9"], [318, 40, "#F6CBD5"]].map(([x, y, c]) => R(x, y, 64, 78, "#fff", 3) + R(x + 6, y + 6, 52, 52, c, 2) + C(x + 42, y + 20, 6, "#FFD84D") + P(`M${x + 6} ${y + 58}l16-22 12 13 9-8 15 17z`, "#5E9F2F")).join("") + L("M0 24C100 40 300 40 400 24", "#5B4A3A", 2) +
        bust(a, { x: 200, y: 186, s: 1.5, turn: 0, mood: "smile" }) +
        G("translate(200 132)", R(-34, -22, 68, 44, "#2B3040", 8) + R(-34, -22, 68, 12, "#C9D0DB", 6) + C(0, 2, 17, "#11152A") + C(0, 2, 11, "#3A5BA8") + C(-4, -2, 3.6, "#fff", ' opacity=".8"') + R(-24, -29, 14, 8, "#2B3040", 2) + C(24, -16, 3, "#E5482D")) +
        arm(a, [150, 224], [122, 214], [162, 144]) + arm(a, [250, 224], [278, 214], [238, 144]) + L("M160 222C150 190 158 160 168 146M240 222C250 190 242 160 232 146", "#7A4A2A", 3),
    };
  }
  return {
    say: choose(["Make something today", "Get paint on your hands"], roll),
    art:
      R(0, 0, 400, 300, "#FFF1D6") + [[20, 26, "#E5482D"], [84, 40, "#2C6FE3"]].map(([x, y, c]) => R(x, y, 50, 60, "#8A5A34", 3) + R(x + 5, y + 5, 40, 50, "#fff") + C(x + 25, y + 30, 13, c)).join("") + R(0, 254, 400, 46, "#E3C79A") +
      L("M330 268L298 60M250 268L282 60M290 262V60", "#A46B40", 7) + R(216, 60, 150, 118, "#fff", 3) + R(222, 66, 138, 106, "#BFE3F5") + C(328, 92, 13, "#FFD84D") + P("M222 172l38-52 26 30 20-18 54 40z", "#5E9F2F") + P("M222 172l24-26 22 26z", "#3E8A3A") + L("M236 96c10-10 22 8 34-3", "#E64E91", 8) + R(222, 178, 138, 7, "#A46B40", 2) +
      bust(a, { x: 118, y: 178, s: 1.36, turn: 1, mood: "smile", tilt: 3, apron: "#F5F1E8" }) + C(104, 236, 4, "#E5482D") + C(126, 246, 3.4, "#2C6FE3") + C(112, 256, 3, "#F4B63F") +
      L("M206 176L262 104", "#C98F4E", 4.6) + L("M256 112l8-12", "#E64E91", 8) + arm(a, [158, 210], [192, 234], [208, 176]) +
      G("translate(62 262)", E(0, 0, 40, 17, "#C98F4E") + C(16, 3, 5, "#FFF1D6") + C(-20, -4, 6, "#E5482D") + C(-4, -8, 6, "#F4B63F") + C(10, -7, 5.4, "#2C6FE3") + C(-16, 7, 5.4, "#1E9E62")),
  };
}

function music({ roll, who, label, name }) {
  const [a, b] = who;
  const notes = L("M320 74v-26l18-5v26", INK, 4) + C(315, 75, 6, INK) + C(333, 70, 6, INK) + L("M74 60v-20", INK, 4) + C(69, 61, 6, INK);
  if (/music shop/i.test(label) || /guitar|piano|\bdrums?\b|violin|fret house|ukulele|woodwind|\bhorn\b/i.test(name)) {
    return {
      say: choose(["Play it loud", "Tune up and go"], roll),
      art:
        R(0, 0, 400, 300, "#D9E6FA") + [[40, "#D8792B"], [352, "#7A4A2A"]].map(([x, c]) => G(`translate(${x} 40)`, R(-3, -10, 6, 70, "#5A3315") + C(0, 74, 18, c) + C(0, 98, 24, c) + C(0, 90, 7, "#3B2A20"))).join("") + notes +
        bust(a, { x: 200, y: 172, s: 1.4, turn: 0, mood: "bliss", tilt: 6 }) +
        G("translate(190 232) rotate(-16)", E(-34, 6, 44, 36, "#D8792B") + E(20, 2, 30, 27, "#D8792B") + C(-4, 2, 13, "#3B2A20") + R(14, -5, 118, 12, "#5A3315", 3) + R(128, -9, 24, 20, "#3B2A20", 4) + L("M-44 0H128M-44 5H128", "#F6E3C0", 1.4) + R(-54, -6, 8, 22, "#3B2A20", 2)) +
        arm(a, [152, 206], [128, 252], [184, 236]) + arm(a, [248, 206], [300, 236], [288, 204]) + arm(b, [0, 400], [0, 400], [0, 400], { w: 1 }),
    };
  }
  const cover = (x, y, c, k) => R(x, y, 58, 58, c, 3) + (k ? C(x + 29, y + 29, 17, "#1B1D2A") + C(x + 29, y + 29, 6, "#F4B63F") : P(`M${x} ${y + 58}L${x + 29} ${y + 14}L${x + 58} ${y + 58}z`, shade(c, 0.35)) + C(x + 42, y + 16, 7, "#fff"));
  return {
    say: choose(["Dig through the crates", "Flip to side B"], roll),
    art:
      R(0, 0, 400, 300, "#DDE3F8") + cover(16, 20, "#E5482D", 1) + cover(88, 20, "#F4B63F", 0) + cover(256, 20, "#1E9E62", 0) + cover(328, 20, "#7A4DDB", 1) +
      bust(b, { x: 296, y: 170, s: 1.24, turn: -1, mood: "smile", tilt: -4 }) + bust(a, { x: 134, y: 168, s: 1.32, turn: 1, mood: "bliss", tilt: 6 }) +
      G("rotate(6 134 150)", L("M108 118C106 78 162 78 160 118", INK, 6) + R(100, 110, 15, 25, "#E5482D", 7) + R(153, 110, 15, 25, "#E5482D", 7)) +
      R(-6, 236, 412, 70, "#B57B3C") + R(-6, 236, 412, 8, "#D9A864") +
      Array.from({ length: 30 }, (_, i) => R(12 + i * 12.8, 206 + (i % 4) * 3, 10, 40, ["#E5482D", "#fff", "#2C6FE3", "#F4B63F", "#1E9E62", "#F08FAE", "#7A4DDB"][(i * 3) % 7], 1.5)).join("") + R(-6, 244, 412, 62, "#A9713A") + L("M0 262h400M0 282h400", "#8A5A2C", 2.4) +
      C(214, 198, 33, "#1B1D2A") + C(214, 198, 24, "none", ' stroke="#3A3E52" stroke-width="1.6"') + C(214, 198, 11, "#E5482D") + C(214, 198, 2.6, "#fff") + R(196, 200, 64, 52, "#F4B63F", 3) + C(228, 226, 13, "#E5482D") +
      arm(a, [172, 200], [178, 246], [200, 228]) + arm(b, [258, 202], [238, 250], [286, 226]),
  };
}

function play({ roll, who, label }) {
  const [first, b] = who;
  const a = /toy/i.test(label) ? kid(first) : first;
  if (/party/i.test(label)) {
    const balloon = (x, y, c) => L(`M${x} ${y + 26}Q${x + (206 - x) * 0.2} ${y + 74} 206 206`, "#8E97A8", 1.8) + P(`M${x - 5} ${y + 31}l5-7 5 7z`, c) + E(x, y, 23, 27, c) + E(x - 8, y - 9, 5, 8, "#fff", ' opacity=".55"');
    return {
      say: choose(["Grab the balloons", "What are we celebrating?"], roll),
      art:
        R(0, 0, 400, 300, "#FDE8D6") + L("M0 18Q100 52 200 26T400 20", "#8E97A8", 2) + [[24, 27], [66, 36], [108, 40], [292, 27], [334, 28], [376, 25]].map(([x, y], i) => P(`M${x - 13} ${y}h26l-13 24z`, ["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB", "#E64E91"][i])).join("") + R(0, 250, 400, 50, "#E3C79A") +
        balloon(166, 84, "#E5482D") + balloon(248, 82, "#2C6FE3") + balloon(207, 62, "#F4B63F") +
        bust(b, { x: 306, y: 178, s: 1.22, turn: -1, mood: "laugh", tilt: 5 }) + bust(a, { x: 112, y: 174, s: 1.32, turn: 1, mood: "laugh", tilt: 3 }) +
        arm(a, [152, 204], [174, 244], [204, 212]) + arm(b, [270, 208], [246, 240], [212, 222]),
    };
  }
  if (/toy|collectib|anime|hobby/i.test(label)) {
    return {
      say: choose(["Be a kid again", "Pick just one"], roll),
      art:
        R(0, 0, 400, 300, "#FFE9B8") + [70, 140].map((y) => R(0, y, 400, 7, WOOD_DARK)).join("") + [[24, "#E5482D"], [66, "#2C6FE3"], [330, "#1E9E62"]].map(([x, c]) => R(x, 40, 30, 30, c, 4) + C(x + 15, 55, 7, "#fff")).join("") + G("translate(280 46)", C(0, 0, 13, "#F4B63F") + R(-14, 12, 28, 12, "#E5482D", 3)) + [[36, "#7A4DDB"], [364, "#E64E91"]].map(([x, c]) => C(x, 122, 17, c) + L(`M${x - 16} 122q16-9 32 0`, "#fff", 3)).join("") + R(0, 254, 400, 46, "#E3C79A") +
        bust(b, { x: 276, y: 160, s: 1.28, turn: -1, mood: "smile" }) + bust(a, { x: 142, y: 196, s: 1.14, turn: 0, mood: "bliss", tilt: -6 }) +
        G("translate(172 232)", C(0, 26, 42, "#B7784C") + C(0, -22, 28, "#B7784C") + C(-22, -44, 11, "#B7784C") + C(22, -44, 11, "#B7784C") + C(-22, -44, 5.5, "#F0C79C") + C(22, -44, 5.5, "#F0C79C") + E(0, -13, 13, 10, "#F0C79C") + E(0, -18, 5, 3.6, INK) + L("M0-14v4q-4 4-7 1M0-10q4 4 7 1", INK, 2) + C(-10, -27, 3, INK) + C(10, -27, 3, INK) + E(0, 30, 24, 26, "#F0C79C") + P("M-16 2l16 6 16-6v13l-16-6-16 6z", "#E5482D")) +
        arm(a, [112, 222], [104, 262], [150, 252]) + arm(b, [240, 190], [232, 240], [208, 230]),
    };
  }
  const video = /video/i.test(label);
  return {
    say: choose(["One more game", "Winner picks next"], roll),
    art:
      R(0, 0, 400, 300, "#2A2358") + E(200, 120, 200, 110, "#7A4DDB", ' opacity=".4"') + [[14, "#7A4DDB"], [322, "#E64E91"]].map(([x, c]) => R(x, 44, 64, 170, c, 8) + R(x + 9, 58, 46, 44, "#10142E", 4) + [[8, 10], [24, 18], [14, 28], [32, 8]].map(([p, q], i) => R(x + 10 + p, 60 + q, 7, 7, ["#6BD3A6", "#F4B63F", "#EE6C8A", "#7EC8F2"][i])).join("") + P(`M${x} 118h64l8 16h-80z`, shade(c, -0.2)) + C(x + 20, 126, 4.6, "#E5482D") + C(x + 40, 126, 4.6, "#F4D03F")).join("") + lights(12) +
      bust(a, { x: 128, y: 170, s: 1.3, turn: 1, mood: "laugh", tilt: 4 }) + bust(b, { x: 276, y: 170, s: 1.3, turn: -1, mood: "smile", tilt: -4 }) +
      (video
        ? R(-6, 248, 412, 60, "#4A3A8A") + [[134, a], [270, b]].map(([x]) => G(`translate(${x} 226)`, P("M-26-10C-20-18 20-18 26-10C36 4 36 24 26 22 18 20 14 8 8 8H-8C-14 8-18 20-26 22-36 24-36 4-26-10Z", "#F5F1E8") + L("M-16-6v10M-21-1h10", "#8E97A8", 4) + C(12, -5, 3, "#E5482D") + C(19, 1, 3, "#2C6FE3"))).join("")
        : table("#3F8A5B") + P("M130 262L156 232H250L276 262Z", "#F2E3C8") + [0, 1, 2, 3].map((i) => P(`M${149 + i * 25} ${240}h12l2 9h-15z`, i % 2 ? "#E5482D" : "#2C6FE3") + P(`M${157 + i * 25} 250h13l3 10h-17z`, i % 2 ? "#F4B63F" : "#1E9E62")).join("") + G("translate(210 284) rotate(12)", R(-10, -10, 20, 20, "#fff", 4) + C(-4, -4, 2.2, INK) + C(4, 4, 2.2, INK) + C(0, 0, 2.2, INK)) + [0, 1, 2].map((i) => R(92 + i * 9, 218 - i * 3, 17, 25, ["#fff", "#E5482D", "#F4B63F"][i], 2)).join("")) +
      arm(a, [166, 202], [178, 240], video ? [156, 228] : [184, 244]) + (video ? arm(a, [90, 202], [84, 240], [112, 228]) : "") + arm(b, [238, 202], [234, 236], video ? [248, 228] : [246, 226]) + (video ? arm(b, [314, 202], [320, 240], [292, 228]) : ""),
  };
}

function active({ roll, who, label, name, night }) {
  const [a, b] = who;
  const top = night ? "#22306E" : "#A9DDF7";
  const palmTree = (x, h) => L(`M${x} 250C${x - 6} 210 ${x + 6} 170 ${x} ${250 - h}`, "#8A5A34", 8) + [[-44, 10], [-34, -14], [0, -24], [34, -14], [44, 10]].map(([p, q]) => P(`M${x} ${250 - h}q${p * 0.5} ${q - 16} ${p} ${q + 8}q${-p * 0.42}-8 ${-p} ${-q - 8}z`, night ? "#1F5A3A" : "#3E9A48")).join("");
  if (/bike/i.test(label)) {
    const bike = (x, y, c) => C(x - 40, y, 29, "none", ' stroke="#2B3040" stroke-width="5"') + C(x + 44, y, 29, "none", ' stroke="#2B3040" stroke-width="5"') + C(x - 40, y, 4, "#2B3040") + C(x + 44, y, 4, "#2B3040") + L(`M${x - 40} ${y}L${x - 16} ${y - 44}H${x + 30}L${x + 44} ${y}M${x - 20} ${y - 52}L${x + 2} ${y}H${x - 40}M${x + 2} ${y}L${x + 30} ${y - 44}M${x + 30} ${y - 44}L${x + 26} ${y - 60}H${x + 40}`, c, 6) + R(x - 34, y - 58, 28, 7, "#2B3040", 3.5);
    return {
      say: choose(["Take the long way", "Get out there"], roll),
      art:
        R(0, 0, 400, 300, top) + (night ? C(330, 50, 16, "#FFF1C2") : C(330, 52, 24, "#FFD84D")) + R(0, 168, 400, 40, night ? "#1B4A78" : "#3FA9D9") + L("M20 182h40M120 190h46M250 180h50M330 192h40", "#fff", 3, ' opacity=".7"') + R(0, 204, 400, 100, "#F2D9A6") + R(0, 246, 400, 60, "#8E97A8") + L("M0 276h400", "#fff", 4, ' stroke-dasharray="26 22"') + palmTree(30, 150) + palmTree(372, 120) +
        G("translate(110 0)", bike(20, 244, "#2C6FE3") + L("M0 178L24 214L4 246M0 178L30 216L22 240", "#2B3350", 13)) + bust(a, { x: 128, y: 124, s: 0.98, turn: 1, mood: "laugh", tilt: 4, tall: 74 }) + arm(a, [148, 142], [156, 176], [164, 186]) +
        G("translate(250 0)", bike(20, 252, "#E5482D") + L("M0 188L24 222L4 254M0 188L30 224L22 248", "#4A4038", 13)) + bust(b, { x: 268, y: 134, s: 0.98, turn: 1, mood: "smile", tall: 74 }) + arm(b, [288, 152], [296, 184], [304, 194]),
    };
  }
  // "Sporting goods" can be anything: the name on the sign says which sport.
  const what = /sporting/i.test(label) ? name : label;
  const roller = /roller|inline/i.test(what), skate = !roller && /skate|boardshop/i.test(what), surf = /surf/i.test(what), fish = /tackle|fishing|\bbait\b/i.test(what), golf = /golf/i.test(what);
  const sport = roller || skate ? "" : /soccer|f[uú]tbol/i.test(what) ? "soccer" : /tennis|racquet|racket|pickleball/i.test(what) ? "tennis" : /boxing|\bfight\b|\bmma\b/i.test(what) ? "boxing" : /\bskis?\b|snowboard/i.test(what) ? "ski" : /sporting/i.test(label) && !surf && !fish && !golf ? "ball" : "";
  const snow = sport === "ski";
  const scene = surf || fish
    ? R(0, 150, 400, 80, night ? "#1B4A78" : "#3FA9D9") + L("M10 170h60M120 184h70M250 166h60M320 190h60M60 206h50M210 208h60", "#fff", 3.4, ' opacity=".7"') + R(0, 226, 400, 80, "#F2D9A6") + palmTree(366, 170)
    : P("M-10 230L70 90L130 170L200 70L290 190L340 130L420 230Z", night ? "#33508A" : "#7FB2A0") + P("M200 70l22 30-22-7-20 8z", "#fff") + P("M70 90l15 22-16-5-14 6z", "#fff") + P("M-10 206C80 180 160 224 250 200S370 190 420 206V310H-10Z", snow ? (night ? "#B9C8E8" : "#F4F8FF") : night ? "#1F5A3A" : "#6DB33F") +
      (golf ? E(44, 218, 26, 6, night ? "#2A7049" : "#86C95A") + L("M44 217V128", "#fff", 3.4) + P("M45 128l30 11-30 11z", "#E5482D") + C(66, 224, 5, "#fff") : "");
  const prop = surf
    ? G("translate(268 156) rotate(10)", E(0, 0, 25, 116, "#F4B63F") + L("M0-112V112", "#fff", 5) + L("M-22-34q22 12 44 0", "#E5482D", 7))
    : golf
      ? L("M232 240L262 60", "#7B8496", 5) + P("M262 60l12-2 2 12-14 2z", "#2B3040")
      : fish
        ? L("M214 206Q222 96 252 34", "#8A5A34", 5) + L("M252 34Q336 52 392 176", "#fff", 1.8)
        : skate
          ? G("translate(252 160) rotate(12)", R(-16, -84, 32, 168, "#2B3350", 16) + R(-11, -78, 22, 156, "#E5482D", 11) + L("M-7-46L7-22M-7 0L7 24", "#F4B63F", 6) + [-54, 54].map((y) => R(-21, y - 5, 42, 10, "#8E97A8", 3) + C(-19, y, 8, "#FFF6E2") + C(19, y, 8, "#FFF6E2")).join(""))
        : roller
          ? G("translate(246 158) rotate(-8) scale(1.25)", P("M-20-34h22v24c10 4 22 6 24 16v6h-46z", "#fff") + R(-20, -34, 22, 7, "#E64E91", 2) + L("M-8-22h9M-7-14h9", "#7EC8F2", 2.6) + R(-22, 11, 50, 5, "#2B3040", 2) + [-14, -2, 12, 24].map((x) => C(x, 21, 6, x % 4 ? "#F4B63F" : "#E5482D")).join(""))
          : { ball: C(246, 150, 27, "#F08A1D") + L("M219 150h54M246 123v54M227 131c10 12 10 26 0 38M265 131c-10 12-10 26 0 38", "#7A3A12", 2.6),
              soccer: C(246, 150, 27, "#fff") + P("M246 138l11 8-4 13h-14l-4-13z", "#2B3040") + L("M246 138v-14M257 146l14-5M253 159l8 12M239 159l-8 12M235 146l-14-5", "#2B3040", 2.8),
              tennis: L("M240 176L252 138", "#2B3040", 7) + G("translate(262 108) rotate(18)", E(0, 0, 25, 32, "none", ' stroke="#E5482D" stroke-width="6"') + L("M-16-20v40M-8-26v52M0-29v58M8-26v52M16-20v40M-21-12h42M-23 0h46M-21 12h42", "#fff", 1.4)) + C(214, 96, 10, "#D7F03C") + L("M207 89q8 7 1 15", "#fff", 2),
              boxing: "",
              ski: [[250, "#E5482D"], [264, "#2C6FE3"]].map(([x, c]) => R(x - 5, 66, 10, 190, c, 5) + P(`M${x - 5} 72c0-14 3-20 8-24 4 6 3 16 2 24z`, c)).join("") }[sport] || "";
  return {
    say: choose(surf ? ["Catch the next one"] : roller ? ["Lace up"] : skate ? ["Drop in", "One more run"] : fish ? ["One more cast"] : golf ? ["Straight down the middle"] : snow ? ["Fresh snow", "One more run"] : sport === "boxing" ? ["Gloves up"] : sport ? ["Next one's on you"] : ["Get out there", night ? "See you at the trailhead" : "Top by noon"], roll),
    art:
      R(0, 0, 400, 300, top) + (night ? C(60, 50, 16, "#FFF1C2") : C(56, 52, 24, "#FFD84D")) + scene + (surf ? prop : "") +
      (surf || fish || golf || skate || roller || sport ? "" : R(108, 172, 88, 110, "#E5482D", 22) + R(258, 178, 84, 104, "#F4B63F", 22)) +
      bust(b, { x: sport === "boxing" ? 300 : skate || roller || sport ? 318 : 300, y: 178, s: 1.2, turn: -1, mood: "smile" }) + bust(a, { x: 152, y: 172, s: 1.34, turn: 1, mood: "laugh", tilt: 3 }) + (surf ? "" : prop) +
      (surf ? arm(a, [192, 202], [220, 236], [246, 214]) : golf ? arm(a, [192, 202], [212, 240], [232, 234]) : fish ? arm(a, [192, 202], [204, 238], [216, 208]) : skate || snow ? arm(a, [192, 202], [212, 240], [244, 204]) : roller ? arm(a, [192, 202], [222, 226], [236, 186]) : sport === "boxing" ? arm(b, [262, 208], [240, 214], [234, 168], { hand: false }) + C(232, 158, 17, "#2C6FE3") + R(222, 172, 22, 9, "#fff", 3) + arm(a, [192, 202], [212, 214], [198, 166], { hand: false }) + C(196, 156, 18, "#E5482D") + R(185, 171, 23, 9, "#fff", 3) : sport ? arm(a, [192, 202], [224, 216], [236, 178]) : L("M124 190v66M180 190v66", "#A8402E", 9) + L("M276 194v60M324 194v60", "#C98F1D", 8) + arm(a, [192, 202], [228, 190], [246, 142]) + L("M246 138l10-14", a.skin, 7)),
  };
}

function plant({ roll, who, label, night }) {
  const [a] = who;
  const garden = /garden/i.test(label);
  const bouquet = L("M200 268L176 206M200 268L200 200M200 268L226 206", "#3E8A3A", 5) + leafy(172, 226, 20) + leafy(230, 226, 20) + flower(172, 190, 13, "#E64E91") + flower(204, 176, 14, "#F4B63F", "#8A4A1E") + flower(236, 190, 13, "#7A4DDB") + flower(188, 210, 12, "#fff") + flower(222, 212, 12, "#E5482D") + P("M160 226H242L212 292H190Z", "#FFF1DC") + P("M160 226L201 246L242 226L212 292H190Z", "#F9D7E4") + L("M186 262h30", "#E64E91", 6);
  const potted = leafy(200, 222, 42, "#3F8F3A") + leafy(182, 230, 32, "#5FAF45") + leafy(220, 230, 32, "#4E9A3B") + P("M160 230H242L232 296H170Z", "#D8693A") + R(154, 222, 94, 15, "#E57F4F", 5);
  return {
    say: choose(garden ? ["Take one home", "Room for one more"] : ["Stop and smell them", "For no reason at all"], roll),
    art:
      R(0, 0, 400, 300, "#E6F4DC") + window_(136, 26, 128, 84, night, null) + [[16, 116], [288, 116]].map(([x, y]) => R(x, y, 100, 8, WOOD_DARK, 2)).join("") + [[40, "#E5482D"], [92, "#2C6FE3"], [312, "#F4B63F"], [364, "#E64E91"]].map(([x, c], i) => (i % 2 ? leafy(x, 92, 21) : L(`M${x - 8} 92v-24M${x + 6} 92v-30`, "#3E8A3A", 3.4) + flower(x - 8, 66, 8, "#F08FAE") + flower(x + 7, 58, 8, "#F4B63F", "#8A4A1E")) + P(`M${x - 15} 92h30l-4 24h-22z`, c)).join("") +
      [[34, "#F4B63F"], [366, "#7A4DDB"]].map(([x, c]) => leafy(x, 232, 36, "#4E9A3B") + P(`M${x - 24} 230h48l-7 44h-34z`, c)).join("") + R(0, 268, 400, 34, "#C9A97B") +
      bust(a, { x: 200, y: 158, s: 1.34, turn: 0, mood: "bliss", tilt: -5 }) + (garden ? potted : bouquet) +
      arm(a, [160, 188], [132, 238], garden ? [172, 250] : [188, 254]) + arm(a, [240, 188], [270, 238], garden ? [230, 250] : [214, 254]),
  };
}

function home({ roll, who, night }) {
  const [a, b] = who;
  const c = choose(["#0D98A6", "#7A4DDB", "#E5774D", "#1E9E62"].filter((tone) => tone !== a.top && tone !== b.top), roll);
  return {
    say: choose(["Sit down, stay a while", "Picture it at your place"], roll),
    art:
      R(0, 0, 400, 300, "#F7E6D2") + window_(28, 34, 104, 82, night) + R(176, 34, 92, 66, "#8A5A34", 3) + R(182, 40, 80, 54, "#F9D7C0") + C(208, 62, 13, "#E5482D") + P("M182 94l26-24 20 14 34-28v38z", "#2C6FE3") +       L("M352 250V96", INK, 5) + P("M322 100h60l-13-40h-34z", "#FFE9A8") + E(352, 140, 66, 60, "#FFE9A8", ' opacity=".28"') +
      R(38, 134, 300, 110, c, 26) + bust(a, { x: 128, y: 172, s: 1.24, turn: 1, mood: "bliss", tilt: -7 }) + bust(b, { x: 252, y: 172, s: 1.24, turn: -1, mood: "laugh", tilt: 5 }) +
      R(0, 246, 400, 54, "#D9A864") + E(200, 284, 190, 15, "#E5482D", ' opacity=".85"') + E(200, 284, 160, 10, "#F7C9A7") + R(350, 246, 5, 18, INK) + R(336, 262, 32, 6, INK, 3) +
      R(50, 238, 276, 30, shade(c, -0.08), 8) + R(56, 224, 132, 32, shade(c, 0.14), 12) + R(188, 224, 132, 32, shade(c, 0.14), 12) + R(18, 180, 46, 88, shade(c, -0.12), 20) + R(312, 180, 46, 88, shade(c, -0.12), 20) +
      G("translate(190 214) rotate(10)", R(-25, -25, 50, 50, "#F4B63F", 10) + L("M-14-14L14 14M14-14L-14 14", "#fff", 3.4)) + arm(b, [214, 202], [206, 236], [202, 214]) + arm(a, [90, 202], [56, 206], [40, 178]) + arm(a, [166, 202], [172, 238], [180, 226]),
  };
}

function pet({ roll, who, night }) {
  const [a] = who;
  const fur = choose(["#C98F4E", "#F2E3C8", "#5A4636", "#D9843A"], roll);
  const ear = shade(fur, -0.28);
  return {
    say: choose(["Somebody gets a treat", "Who's a good dog?"], roll),
    art:
      R(0, 0, 400, 300, "#E4F1FA") + window_(258, 28, 112, 80, night) + [66, 126].map((y) => R(16, y, 196, 7, WOOD_DARK, 2)).join("") + [[28, "#E5482D"], [70, "#F4B63F"], [112, "#1E9E62"], [154, "#7A4DDB"]].map(([x, c]) => R(x, 30, 32, 36, c, 5) + C(x + 16, 48, 7, "#fff")).join("") + [[44, "#2C6FE3"], [96, "#E64E91"], [150, "#F08A1D"]].map(([x, c]) => C(x, 112, 14, c) + L(`M${x - 12} 107q12 7 24 0`, "#fff", 3)).join("") + R(0, 250, 400, 50, "#C9DCE8") +
      bust(a, { x: 134, y: 176, s: 1.34, turn: 1, mood: "laugh", tilt: 5 }) +
      G("translate(266 226)", L("M52 38C78 34 84 8 72-8", fur, 13) + P("M-34 74C-40 24-28 0 4 0S58 28 56 74Z", fur) + E(8, 46, 20, 27, shade(fur, 0.3)) + C(-4, -34, 38, fur) + P("M-36-54C-54-50-58-12-44-4C-34-8-30-30-26-48Z", ear) + P("M28-54C48-50 50-12 36-4C26-8 24-30 20-48Z", ear) + E(-8, -20, 20, 15, shade(fur, 0.4)) + E(-9, -28, 8, 5.6, INK) + L("M-9-22v6q-6 6-12 1M-9-16q6 6 12 1", INK, 2.6) + P("M-13-11h9v9a4.500 4.500 0 0 1-9 0z", "#EE7D74") + C(-20, -40, 4.2, INK) + C(8, -40, 4.2, INK) + C(-18.6, -41.6, 1.4, "#fff") + C(9.4, -41.6, 1.4, "#fff") + P("M-26 2C-8 12 14 12 32 0L28 14L4 30L-22 14Z", "#E5482D") + C(4, 14, 3, "#fff")) +
      G("translate(206 184) rotate(-18)", R(-11, -3.5, 22, 7, "#F0C98A", 3) + C(-11, -4, 5, "#F0C98A") + C(-11, 4, 5, "#F0C98A") + C(11, -4, 5, "#F0C98A") + C(11, 4, 5, "#F0C98A")) + arm(a, [174, 206], [186, 240], [202, 196]),
  };
}

function finds({ roll, who, label }) {
  const [a, b] = who;
  const gift = /gift|variety/i.test(label);
  const shelf = [74, 146].map((y) => R(0, y, 400, 8, WOOD_DARK)).join("") + G("translate(38 74)", P("M-16 0c-10-10-3-20 2-26v-8h12v8c5 6 14 16 4 26z", "#2C6FE3")) + G("translate(92 52)", C(0, 0, 21, "#fff") + C(0, 0, 21, "none", ' stroke="#D99A00" stroke-width="5"') + L("M0-11v11l8 5", INK, 3)) + G("translate(326 74)", R(-22, -34, 44, 34, "#7A4A2A", 5) + R(-16, -28, 24, 22, "#BFE3F5", 3) + C(15, -22, 3, "#F4B63F") + C(15, -12, 3, "#F4B63F") + L("M-6-34L-18-50M2-34L12-50", INK, 2.6)) + G("translate(376 74)", R(-9, -30, 18, 30, "#E5482D", 3) + R(-5, -38, 10, 9, "#E5482D", 2)) + G("translate(40 146)", C(-8, -13, 13, "#F4B63F") + C(12, -10, 10, "#1E9E62")) + G("translate(362 146)", P("M-20 0v-22c0-14 40-14 40 0v22z", "#0D98A6") + L("M-12-26c0-20 24-20 24 0", "#0D98A6", 4));
  const lamp = G("translate(212 150)", P("M-32-20H32L18-62H-18Z", "#FFE9A8") + E(0, -20, 32, 7, "#F4D27A") + R(-3.5, -14, 7, 30, "#D99A00") + P("M-16 52C-20 26-10 16 0 16S20 26 16 52Z", "#D99A00") + R(-19, 50, 38, 8, "#A87400", 3) + L("M-44-44l-13-7M-48-28h-14M44-44l13-7M48-28h14", "#FFD84D", 4));
  const box = G("translate(212 176)", R(-34, -26, 68, 52, "#2C6FE3", 6) + R(-6, -26, 12, 52, "#F4B63F") + R(-38, -36, 76, 16, "#3F82F5", 5) + R(-6, -36, 12, 16, "#F4B63F") + P("M0-36C-22-62-34-40 0-36C34-40 22-62 0-36Z", "#F4B63F"));
  return {
    say: choose(gift ? ["Find the perfect one", "They'll love this"] : ["You never know what turns up", "What's the story here?"], roll),
    art:
      R(0, 0, 400, 300, "#FBEFCF") + shelf + R(0, 250, 400, 50, "#D9BE8A") +
      bust(b, { x: 308, y: 178, s: 1.2, turn: -1, mood: "laugh", tilt: 5 }) + bust(a, { x: 118, y: 172, s: 1.34, turn: 1, mood: "laugh", tilt: 3 }) + (gift ? box : lamp) +
      arm(a, [158, 202], [178, 240], gift ? [180, 200] : [200, 196]) + arm(b, [272, 206], [256, 244], gift ? [246, 200] : [226, 202]),
  };
}

const SCENES = { eat, coffee, sweets, bakery, drinks, market, style, books, art, music, play, active, plant, home, pet, finds };

// A corner of one of them, by the word that picks it.
const CORNERS = {
  donuts: ["sweets", "donut"],
  skate: ["active", "skate"],
  roller: ["active", "roller"],
  surf: ["active", "surf"],
};

// What a profile may ask for ("scene" in data/profiles.json) when the listing's own kind would show the
// wrong thing: the map calls a place famous for its noodles a coffee shop, a boxing shop sells no basketballs.
export const SCENE_NAMES = [...Object.keys(SCENES), ...Object.keys(CORNERS), ...Object.keys(DISHES)];

const own = (box, key) => Object.prototype.hasOwnProperty.call(box, key);

/**
 * The moment for a listing: { say, svg }. `say` is a few words to go with it. The same listing always gets
 * the same people and the same table. `name` helps when the kind says too little ("Restaurant") and is never
 * written into the picture. `patio` puts the table outside. `night` draws the sky after dark.
 */
export function momentOf({ id, group, label = "", name = "", scene = "", patio = false }, { night = false } = {}) {
  const roll = dice(`moment ${id}`);
  const vague = !scene && group === "eat" && VAGUE.test(label) && !BY_NAME.some(([re]) => re.test(name)) ? NOT_A_TABLE.find(([re]) => re.test(name)) : null;
  const ask = scene || (vague ? vague[1] : "");
  const [where, word] = own(DISHES, ask) ? ["eat", ""] : own(CORNERS, ask) ? CORNERS[ask] : own(SCENES, ask) ? [ask, ask === group ? label : ""] : [own(SCENES, group) ? group : "finds", label];
  const who = cast(roll, 3, where === "drinks" ? ["scarf"] : []);
  const { say, art } = SCENES[where]({ roll, who, label: String(word), name: String(name), plate: own(DISHES, ask) ? ask : "", patio, night });
  return { say, svg: `<svg class="moment" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${art}</svg>` };
}
