// A drawn storefront for a business: the logo's little town, one shop at a time. Used where there is no
// photo of the place, and for the town on the Saved screen. Everything is drawn here from shapes, so it
// works offline and costs nothing. The same business always gets the same building: what varies (wall,
// roof, door side, what stands outside) comes from its id. It is a drawing, and the app says so.
import { GROUPS } from "./categories.js";
import { C, L, P, R, dice, esc, shade, sky } from "./draw.js";
import { cast, dog, kid, walker } from "./people.js";

const WALLS = ["#F7DDB9", "#F9C9A7", "#F2A98A", "#D9EAF5", "#A9D2EC", "#DCEBC9", "#FFF4DF", "#F6D26B", "#BFE0D2", "#F6CBD5", "#D5C8F0", "#EFE3D3"];

/* ---- what is in the window, for each kind of business (drawn in a 150 x 92 box) ---- */

const cup = (x, y, c) => P(`M${x} ${y}h16v8a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z`, c) + L(`M${x + 16} ${y + 3}h3a3.5 3.5 0 0 1 0 7h-3`, c, 2.4);
const leaf = (x, y, s, c, tilt) => `<ellipse cx="${x}" cy="${y}" rx="${s * 0.42}" ry="${s}" fill="${c}" transform="rotate(${tilt} ${x} ${y + s})"/>`;
const pot = (x, y, w, c) => P(`M${x - w / 2} ${y}h${w}l${-w * 0.14} ${w * 0.8}h${-w * 0.72}z`, c) + R(x - w / 2 - 2, y - 4, w + 4, 6, shade(c, -0.12), 2);

const WINDOW = {
  eat: (c) =>
    [38, 112].map((x) => L(`M${x} 0v14`, "#5B4A3A", 2) + P(`M${x - 13} 28a13 14 0 0 1 26 0z`, c) + C(x, 29, 3.6, "#FFE9A8")).join("") +
    R(14, 66, 122, 6, "#8A5A34", 3) + R(34, 72, 5, 22, "#6E4526") + R(111, 72, 5, 22, "#6E4526") +
    `<ellipse cx="50" cy="65" rx="19" ry="4.5" fill="#fff"/><ellipse cx="100" cy="65" rx="19" ry="4.5" fill="#fff"/>` +
    P("M36 63a14 11 0 0 1 28 0z", "#F0A63B") + P("M86 63a14 11 0 0 1 28 0z", "#6BAF45") + C(94, 57, 3, "#E5482D") + C(105, 58, 3, "#E5482D") + C(45, 57, 2, "#B5651D") + C(54, 55, 2, "#B5651D") +
    R(72, 52, 6, 14, "#D8433B", 2) + R(73.5, 47, 3, 6, "#fff", 1),
  coffee: (c) =>
    R(0, 24, 150, 5, "#8A5A34") + cup(12, 10, "#fff") + cup(40, 10, c) + cup(68, 10, "#fff") + cup(96, 10, c) + cup(122, 10, "#fff") +
    R(8, 60, 134, 34, "#7A4B2A", 3) + R(8, 57, 134, 6, "#A46B40", 3) + R(20, 34, 48, 24, "#C9D0DB", 4) + R(20, 34, 48, 8, "#E5482D", 4) + R(30, 44, 6, 7, "#4A5160") + R(50, 44, 6, 7, "#4A5160") + cup(28, 51, "#fff") +
    R(92, 38, 16, 20, "#fff", 4, ' opacity=".55"') + R(92, 46, 16, 12, "#6B4226", 3) + R(114, 40, 16, 18, "#fff", 4, ' opacity=".55"') + R(114, 50, 16, 8, "#A5622E", 3),
  sweets: (c) =>
    [[26, "#F9B4CB", "#FFF1C9"], [62, "#FFF6DF", "#B5E3C9"], [98, "#8A5A34", "#F9B4CB"], [130, "#B5E3C9", "#fff"]]
      .map(([x, a, b], i) => P(`M${x - 11} 52h22l-11 32z`, "#E7A95C") + L(`M${x - 7} 58l10 12M${x + 7} 58l-10 12`, "#C9843A", 1.4) + C(x, 44, 12.5, a) + C(x, 28, i % 2 ? 0.01 : 10, b) + (i % 2 ? C(x, 30, 3, "#D8433B") : C(x + 2, 17, 3, "#D8433B"))).join("") +
    R(0, 86, 150, 8, c),
  bakery: (c) =>
    R(0, 38, 150, 5, "#8A5A34") + R(0, 84, 150, 10, "#8A5A34") +
    [16, 50, 84].map((x) => P(`M${x - 6} 37c-6-14 34-14 28 0z`, "#D8923F") + L(`M${x + 1} 29l4 6M${x + 9} 28l4 7`, "#F6D09A", 2)).join("") + R(114, 14, 7, 24, "#D8923F", 3) + R(124, 10, 7, 28, "#C27A2C", 3) + R(134, 15, 7, 23, "#D8923F", 3) +
    R(22, 62, 44, 20, "#fff", 4) + R(22, 62, 44, 8, c, 4) + C(44, 58, 4, "#D8433B") + R(18, 81, 52, 4, "#C9D0DB", 2) +
    [92, 116, 138].map((x) => C(x, 73, 9.5, "#E9A94F") + C(x, 73, 3.4, "#FFF3D6") + L(`M${x - 6} 69a8 8 0 0 1 12 0`, c, 3.4)).join(""),
  drinks: (c) =>
    R(0, 40, 150, 4, "#3A2A5E") + R(0, 84, 150, 10, "#3A2A5E") +
    [[12, "#6BD3A6"], [28, "#F4B63F"], [44, "#EE6C8A"], [60, "#7EC8F2"], [76, "#F08A1D"], [92, "#B79CF2"], [108, "#6BD3A6"], [124, "#EE6C8A"]].map(([x, b], i) => R(x, 18 + (i % 3) * 3, 10, 22 - (i % 3) * 3, b, 3) + R(x + 3, 9 + (i % 3) * 3, 4, 10, b, 1.4)).join("") +
    P("M56 52h38l-19 20z", "#fff", ' opacity=".9"') + P("M62 57h26l-13 13z", c) + R(73.5, 70, 3, 12, "#fff") + R(65, 81, 20, 3, "#fff", 1.5) + C(83, 55, 3.4, "#6BAF45") + L("M77 61l12-14", "#F6D09A", 1.8) +
    R(18, 62, 14, 22, "#F4B63F", 3) + R(18, 58, 14, 7, "#fff", 3) + R(116, 62, 14, 22, "#F4B63F", 3) + R(116, 58, 14, 7, "#fff", 3),
  market: (c) =>
    [[6, 34, ["#F08A1D", "#F4A33F"]], [54, 34, ["#D8433B", "#E9675C"]], [102, 34, ["#7DBB42", "#5E9F2F"]]].map(([x, y, cs]) => [0, 1, 2, 3].map((i) => C(x + 8 + i * 9, y + (i % 2 ? 0 : 3), 6.4, cs[i % 2])).join("") + R(x, y + 5, 42, 14, "#C98F4E", 2) + L(`M${x} ${y + 12}h42`, "#A9713A", 1.6)).join("") +
    [[6, 72, ["#F4D03F", "#F7DE7A"]], [54, 72, ["#7A4DDB", "#9A78E6"]], [102, 72, ["#F2A0B5", "#EE7C98"]]].map(([x, y, cs]) => [0, 1, 2, 3].map((i) => C(x + 8 + i * 9, y + (i % 2 ? 0 : 3), 6.4, cs[i % 2])).join("") + R(x, y + 5, 42, 16, "#C98F4E", 2) + L(`M${x} ${y + 13}h42`, "#A9713A", 1.6)).join("") + R(0, 0, 150, 8, c, 0, ' opacity=".25"'),
  style: (c) =>
    L("M8 14h134", "#7B8496", 3) +
    [[30, c, 1], [64, "#F4B63F", 0], [96, "#E5482D", 1], [124, "#2C6FE3", 0]].map(([x, a, dress]) => L(`M${x} 14v4`, "#7B8496", 2) + (dress ? P(`M${x - 6} 20h12l3 14 10 34h-38l10-34z`, a) : P(`M${x - 8} 20h16l12 9-6 9-5-3v26h-18v-26l-5 3-6-9z`, a))).join("") +
    R(14, 80, 26, 10, "#8A5A34", 2) + P("M18 80c0-8 6-10 9-10h4v10z", "#3B2A20") + P("M76 82c0-8 24-8 24 0z", "#D9A441") + R(68, 81, 40, 4, "#D9A441", 2),
  books: () => {
    const cs = ["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB", "#F2A0B5", "#0D98A6", "#8A5A34"];
    let out = R(0, 42, 150, 5, "#8A5A34") + R(0, 88, 150, 6, "#8A5A34");
    let x = 6;
    for (let i = 0; x < 140; i++) { const w = 7 + ((i * 5) % 5); const h = 22 + ((i * 7) % 14); out += R(x, 42 - h, w, h, cs[i % 8], 1.4) + R(x + 1.5, 42 - h + 5, w - 3, 2, "#fff", 0, ' opacity=".7"'); x += w + 1.6; }
    x = 8;
    for (let i = 0; x < 84; i++) { const w = 8 + ((i * 3) % 4); const h = 20 + ((i * 5) % 14); out += R(x, 88 - h, w, h, cs[(i + 3) % 8], 1.4) + R(x + 1.5, 88 - h + 5, w - 3, 2, "#fff", 0, ' opacity=".7"'); x += w + 1.6; }
    return out + R(98, 80, 42, 8, "#2C6FE3", 1.6) + R(102, 72, 36, 8, "#E5482D", 1.6) + R(99, 64, 38, 8, "#F4B63F", 1.6);
  },
  art: (c) =>
    R(10, 12, 40, 34, "#fff", 2) + R(14, 16, 32, 26, "#BFE3F5") + P("M14 42l10-14 8 9 6-6 8 11z", "#5E9F2F") + C(38, 22, 3.6, "#F4B63F") +
    R(60, 8, 30, 40, "#8A5A34", 2) + R(64, 12, 22, 32, "#F9D7C0") + C(75, 24, 6, c) + P("M66 44c0-12 18-12 18 0z", c) +
    R(100, 14, 40, 30, "#fff", 2) + R(104, 18, 14, 11, "#E5482D") + R(118, 18, 18, 11, "#F4B63F") + R(104, 29, 20, 11, "#2C6FE3") + R(124, 29, 12, 11, "#1E9E62") +
    L("M58 94l12-36 12 36M62 80h16", "#8A5A34", 3) + R(56, 58, 28, 20, "#fff", 1) + C(66, 67, 4, "#E5482D") + C(75, 69, 4, "#F4B63F"),
  music: (c) =>
    [[26, 28, "#E5482D"], [72, 28, "#F4B63F"], [118, 28, c]].map(([x, y, a]) => C(x, y, 19, "#1B1D2A") + C(x, y, 13, "none", ' stroke="#3A3E52" stroke-width="1.4"') + C(x, y, 7, a) + C(x, y, 1.8, "#fff")).join("") +
    R(8, 62, 78, 30, "#C98F4E", 2) + Array.from({ length: 11 }, (_, i) => R(12 + i * 6.6, 56, 5, 24, ["#E5482D", "#fff", "#2C6FE3", "#F4B63F", "#1E9E62"][i % 5], 0.8)).join("") + R(8, 72, 78, 20, "#B57B3C", 2) +
    `<g transform="rotate(14 120 74)">${C(118, 82, 11, "#D8792B") + C(118, 68, 8, "#D8792B") + C(118, 78, 4, "#5A3315") + R(116, 40, 4, 34, "#5A3315") + R(114, 34, 8, 9, "#3B2A20", 2)}</g>`,
  play: (c) =>
    [[24, c], [112, "#7A4DDB"]].map(([x, a]) => R(x - 15, 18, 32, 74, a, 4) + R(x - 11, 24, 24, 20, "#10142E", 2) + R(x - 7, 28, 4, 4, "#6BD3A6") + R(x + 1, 33, 4, 4, "#F4B63F") + R(x + 6, 27, 3, 3, "#EE6C8A") + P(`M${x - 15} 50h32l5 9h-42z`, shade(a, -0.2)) + C(x - 6, 54, 2.4, "#E5482D") + C(x + 5, 54, 2.4, "#F4D03F")).join("") +
    L("M66 60c-2-10 4-14 1-24", "#7B8496", 1.4) + `<ellipse cx="68" cy="24" rx="10" ry="12" fill="#E5482D"/>` + R(56, 70, 20, 20, "#fff", 4) + C(61, 75, 1.8, "#1B1D2A") + C(66, 80, 1.8, "#1B1D2A") + C(71, 85, 1.8, "#1B1D2A"),
  active: (c) =>
    C(40, 68, 19, "none", ' stroke="#2B3040" stroke-width="4"') + C(96, 68, 19, "none", ' stroke="#2B3040" stroke-width="4"') + L("M40 68l16-28h28l12 28M56 40l12 28h-28M68 68l16-28M52 34h10M84 40l-3-9h9", c, 4) + C(68, 68, 4, "#2B3040") +
    `<g transform="rotate(8 132 48)"><ellipse cx="132" cy="48" rx="9" ry="40" fill="#F4B63F"/><path d="M132 10v76" stroke="#fff" stroke-width="3"/></g>`,
  plant: () =>
    [[22, 60, "#E5482D"], [58, 62, "#fff"], [96, 60, "#2C6FE3"], [130, 62, "#F4B63F"]].map(([x, y, p], i) => pot(x, y + 6, 24, p) +
      (i % 2 ? [-46, -18, 12, 42].map((t) => leaf(x, y - 22, 13, i === 1 ? "#4E9A3B" : "#6DB33F", t)).join("") : [-60, -30, 0, 30, 60].map((t) => leaf(x, y - 26, 15, t % 60 ? "#3F8F3A" : "#5FAF45", t)).join(""))).join("") + L("M20 0c4 12-6 16 0 28M116 0c-5 12 6 14 0 24", "#5FAF45", 3) + C(20, 28, 4, "#5FAF45") + C(116, 24, 4, "#5FAF45"),
  home: (c) =>
    R(20, 52, 62, 26, c, 8) + R(14, 58, 12, 24, shade(c, -0.15), 6) + R(76, 58, 12, 24, shade(c, -0.15), 6) + R(24, 38, 54, 24, shade(c, 0.18), 8) + R(22, 82, 5, 8, "#6E4526") + R(75, 82, 5, 8, "#6E4526") + R(36, 46, 16, 14, "#F4B63F", 3) +
    L("M118 90V36", "#6E4526", 3) + P("M102 38h32l-7-22h-18z", "#FFE9A8") + R(106, 88, 24, 4, "#6E4526", 2) + R(98, 70, 4, 20, "#8A5A34"),
  pet: (c) =>
    P("M28 88V62c0-8 6-12 12-12h18c10 0 14 6 14 14v24h-8V72H38v16z", "#C98F4E") + C(30, 46, 13, "#C98F4E") + P("M20 40c-6 2-7 12-3 16 5-1 7-8 6-14z", "#8A5A34") + C(26, 45, 1.8, "#1B1D2A") + C(19, 49, 2.6, "#1B1D2A") + L("M72 60c8-2 10-10 8-14", "#C98F4E", 5) + R(30, 57, 14, 4, c, 2) +
    C(112, 58, 23, "#CFEAF7") + P("M90 54a23 23 0 1 0 44 0z", "#7EC8F2") + P("M104 62c6-6 13-6 17 0-4 6-11 6-17 0zM104 62l-6-5v10z", "#F08A1D") + R(100, 80, 24, 6, "#A9C9DA", 2) + R(88, 86, 48, 6, "#8A5A34", 2),
  finds: (c) =>
    R(0, 40, 150, 5, "#8A5A34") + R(0, 86, 150, 8, "#8A5A34") +
    P("M14 40c-8-8-2-16 2-20v-6h10v6c4 4 10 12 2 20z", "#2C6FE3") + C(56, 26, 14, "#fff") + C(56, 26, 14, "none", ` stroke="${c}" stroke-width="3.4"`) + L("M56 18v8l6 4", "#2B3040", 2.2) + R(84, 20, 26, 20, "#2B3040", 3) + C(97, 30, 7, "#C9D0DB") + C(97, 30, 3.6, "#2B3040") + R(88, 16, 8, 5, "#2B3040", 1) + R(124, 14, 14, 26, "#E5482D", 2) +
    P("M20 86V66h34v20z", "#E5482D") + P("M18 60h38v8H18z", "#C23A22") + R(35, 60, 5, 26, "#F4B63F") + P("M37 60c-12-2-12-12-4-11 4 1 5 7 4 11 0-4 2-10 6-11 7-1 7 9-6 11z", "#F4B63F") + P("M78 86V72c0-10 24-10 24 0v14z", "#0D98A6") + L("M82 70c0-14 16-14 16 0", "#0D98A6", 3) + L("M120 86V66", "#6E4526", 3) + P("M108 68h24l-6-14h-12z", "#FFE9A8"),
};

/* ---- pieces of the street ---- */

function palm(x, y, h, night) {
  const g = night ? "#1F5A3A" : "#3E9A48";
  const top = y - h;
  return (
    L(`M${x} ${y}c-3-${h * 0.4} 4-${h * 0.7} 2-${h}`, night ? "#4A3A34" : "#A9713A", 6) +
    [[-30, 6], [-24, -9], [0, -16], [24, -9], [30, 6]].map(([dx, dy]) => P(`M${x + 2} ${top}q${dx * 0.5} ${dy - 12} ${dx} ${dy + 6}q${-dx * 0.42} ${-6} ${-dx} ${-dy - 6}z`, g)).join("")
  );
}
const tree = (x, y, s, night) => R(x - 2.5, y - s * 0.7, 5, s * 0.7, night ? "#4A3A34" : "#8A5A34") + C(x, y - s, s * 0.5, night ? "#1F5A3A" : "#4DA63C") + C(x - s * 0.3, y - s * 0.78, s * 0.36, night ? "#24683F" : "#5DB848") + C(x + s * 0.3, y - s * 0.8, s * 0.36, night ? "#1B5236" : "#449A36");
const lamp = (x, y, night) => R(x - 2, y - 96, 4, 96, "#3C4358", 2) + L(`M${x} ${y - 94}h12`, "#3C4358", 4) + P(`M${x + 6} ${y - 92}h14l-3 8h-8z`, "#3C4358") + (night ? C(x + 13, y - 80, 9, "#FFE08A", ' opacity=".45"') : "") + C(x + 13, y - 83, 3.4, "#FFE9A8");

function outside(kind, x, y, hue, group) {
  if (kind === 0) return pot(x, y - 15, 20, hue) + [-44, -16, 14, 42].map((t) => leaf(x, y - 38, 12, "#4E9A3B", t)).join("");
  if (kind === 1) {
    const g = GROUPS[group] || GROUPS.finds;
    return P(`M${x - 13} ${y}l5-38h16l5 38h-5l-1-6h-14l-1 6z`, "#6E4526") + R(x - 8, y - 35, 16, 25, "#20283C", 1) + `<g transform="translate(${x - 7} ${y - 31}) scale(.58)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${g.icon}"/></g>`;
  }
  if (kind === 2) return R(x - 22, y - 16, 44, 5, "#A46B40", 2) + R(x - 22, y - 27, 44, 5, "#A46B40", 2) + R(x - 18, y - 27, 4, 27, "#3C4358") + R(x + 14, y - 27, 4, 27, "#3C4358");
  return C(x - 11, y - 10, 9.5, "none", ' stroke="#2B3040" stroke-width="2.6"') + C(x + 13, y - 10, 9.5, "none", ' stroke="#2B3040" stroke-width="2.6"') + L(`M${x - 11} ${y - 10}l7-14h12l5 14M${x - 4} ${y - 24}l5 14h-12M${x + 1} ${y - 10}l7-14M${x - 6} ${y - 27}h6M${x + 8} ${y - 24}l-1-5h5`, hue, 2.6);
}

// Who is out front: somebody on the way in or out, and whoever happens to walk by. `door` is 1 when the
// door is on the left. They keep to the ends, so the window and the name stay in view.
function passersBy(roll, { door, street, group }) {
  const who = cast(roll, 3, group === "drinks" ? ["scarf"] : []);
  const at = (x) => (door > 0 ? x : 400 - x);
  const carry = group === "coffee" ? "cup" : ["eat", "drinks"].includes(group) ? "phone" : "bag";
  const leaving = roll() < 0.5;
  let out = walker(who[0], { x: at(72), y: 279, s: 1.02, dir: leaving ? -door : door, carry: leaving ? carry : "", wave: !leaving && roll() < 0.35 });
  if (street) return out;
  let kind = Math.floor(roll() * 4);
  if (kind === 1 && group === "drinks") kind = 2; // two friends: no child outside a bar at night
  if (kind === 0) out += dog(at(330), 283, door, ["#C98F4E", "#5A4636", "#F2E3C8"][Math.floor(roll() * 3)]) + L(`M${at(338)} 262Q${at(350)} 268 ${at(357)} 247`, "#8E3C34", 1.8) + walker(who[1], { x: at(370), y: 283, s: 1.06, dir: door * -1 });
  else if (kind === 1) out += walker(who[1], { x: at(352), y: 282, s: 1.05, dir: -door }) + walker(kid(who[2]), { x: at(328), y: 283, s: 0.72, dir: -door });
  else if (kind === 2) out += walker(who[1], { x: at(362), y: 281, s: 1.05, dir: -door, carry: "phone" }) + walker(who[2], { x: at(334), y: 283, s: 1.02, dir: -door });
  else out += walker(who[1], { x: at(350), y: 283, s: 1.06, dir: -door, carry });
  return out;
}

/* ---- the name on the sign ---- */

// One line, or two when the name is long. Every line is told how wide it may be, so it can't leave the sign.
function signText(name, x, y, w, h, fill, more = "") {
  const words = String(name).trim().split(/\s+/);
  let lines = [words.join(" ")];
  if (lines[0].length > 13 && words.length > 1) {
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const wide = Math.max(pair[0].length, pair[1].length);
      if (!best || wide < best.wide) best = { wide, pair };
    }
    lines = best.pair;
  }
  const longest = Math.max(...lines.map((l) => [...l].length));
  const size = Math.min(lines.length > 1 ? h * 0.45 : h * 0.72, (w - 14) / (longest * 0.5));
  const step = size * 1.02;
  const y0 = y + h / 2 + size * 0.35 - ((lines.length - 1) * step) / 2;
  return lines
    .map((line, i) => {
      const guess = [...line].length * size * 0.5;
      const fit = guess > w - 16 ? ` textLength="${(w - 16).toFixed(1)}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${x + w / 2}" y="${(y0 + i * step).toFixed(1)}" text-anchor="middle" font-size="${size.toFixed(1)}" fill="${fill}"${fit}${more}>${esc(line)}</text>`;
    })
    .join("");
}

/* ---- the whole picture ---- */

// `name` is what the sign says. `night` draws it after dark (a bar is always drawn that way). `street`
// leaves out the sky and the neighbors: shops drawn like that stand side by side on one road.
export function storefrontSvg({ id, group, name }, { night = false, street = false } = {}) {
  const g = GROUPS[group] ? group : "finds";
  const hue = GROUPS[g].color;
  const roll = dice(id);
  const dark = night || g === "drinks";
  let wall = WALLS[Math.floor(roll() * WALLS.length)];
  if (dark) wall = shade(wall, -0.52);
  const trim = shade(wall, dark ? 0.2 : -0.22);
  const flip = roll() < 0.5;
  const roof = Math.floor(roll() * 4);
  const signKind = dark ? 3 : Math.floor(roll() * 3);
  const out = [];

  // Sky
  const above = street ? null : dark ? sky("#0B1446", "#4B3F8F") : sky("#8FD3FF", "#E9F8FF");
  if (above) out.push(R(0, 0, 400, 300, above.fill));
  if (street) {
    /* nothing behind the shop */
  } else if (dark) {
    for (let i = 0; i < 26; i++) out.push(C((roll() * 400).toFixed(0), (roll() * 130).toFixed(0), (0.7 + roll() * 1.2).toFixed(1), "#fff", ` opacity="${(0.4 + roll() * 0.6).toFixed(2)}"`));
    out.push(C(338, 44, 17, "#FFF1C2") + C(331, 39, 15, "#1E2A66"));
  } else {
    out.push(C(344, 42, 20, "#FFD84D"));
    const cx = 40 + roll() * 60;
    out.push(`<g fill="#fff" opacity=".92"><ellipse cx="${cx.toFixed(0)}" cy="44" rx="30" ry="10"/><circle cx="${(cx - 9).toFixed(0)}" cy="37" r="12"/><circle cx="${(cx + 9).toFixed(0)}" cy="35" r="14"/></g>`);
  }

  // Neighbors
  const near = (x, w, top, c) => {
    const col = dark ? shade(c, -0.6) : c;
    const pane = dark ? "#FFD66B" : "#E9F5FC";
    let s = R(x, top, w, 262 - top, col) + R(x - 4, top - 6, w + 8, 10, shade(col, -0.16), 2);
    for (let yy = top + 18; yy < 210; yy += 38) for (let xx = x + 12; xx < x + w - 18; xx += 30) s += R(xx, yy, 17, 22, pane, 2, dark && roll() < 0.4 ? ' opacity=".25"' : "");
    return s;
  };
  if (!street) out.push(near(-24, 82, 96 + roll() * 34, WALLS[Math.floor(roll() * 12)]), near(342, 90, 84 + roll() * 40, WALLS[Math.floor(roll() * 12)]));
  const p = roll();
  if (p < 0.55 && !street) out.push(palm(flip ? 352 : 46, 264, 150 + roll() * 26, dark));

  // The building
  const top = 72;
  if (roof === 0) out.push(R(62, top - 12, 276, 16, trim, 3));
  else if (roof === 1) out.push(P(`M66 ${top + 2}v-14h50v-14h42v-12h84v12h42v14h50v14z`, wall) + L(`M66 ${top - 12}h50v-14h42v-12h84v12h42v14h50`, trim, 7));
  else if (roof === 2) out.push(P(`M66 ${top + 2}v-12c30 0 34-4 44-16s26-16 40-10c10-14 34-20 50-20s40 6 50 20c14-6 30-2 40 10s14 16 44 16v12z`, wall) + L(`M66 ${top - 10}c30 0 34-4 44-16s26-16 40-10c10-14 34-20 50-20s40 6 50 20c14-6 30-2 40 10s14 16 44 16`, trim, 6) + C(200, top - 24, 8, trim));
  else out.push(P(`M50 ${top + 4}l26-40h248l26 40z`, dark ? "#5B2A2A" : "#C8553D") + L(`M62 ${top - 10}h276M70 ${top - 24}h260`, dark ? "#6E3636" : "#DB6B51", 3));
  out.push(R(66, top, 268, 192, wall));
  if (roof !== 3) out.push(R(66, top, 268, 4, trim, 0, ' opacity=".6"'));

  // The sign
  const long = String(name).trim().length > 13 && /\s/.test(String(name).trim());
  const sx = 78, sw = 244, sh = long ? 52 : 44, sy = 124 - sh;
  const board = [["#001849", "#FEC300"], ["#FFFFFF", "#001849"], [shade(hue, -0.18), "#FFFFFF"], ["#0C1030", shade(hue, 0.55)]][signKind];
  out.push(R(sx, sy, sw, sh, board[0], 9) + R(sx + 3, sy + 3, sw - 6, sh - 6, "none", 7, ` stroke="${signKind === 1 ? hue : board[1]}" stroke-width="1.8" opacity="${signKind === 3 ? 0.9 : 0.75}"`));
  if (signKind === 3) out.push(signText(name, sx, sy, sw, sh, "none", ` stroke="${hue}" stroke-width="6" opacity=".45" stroke-linejoin="round"`));
  out.push(signText(name, sx, sy, sw, sh, signKind === 3 ? "#FFFFFF" : board[1]));

  // Door and window
  const wx = flip ? 154 : 84, dx = flip ? 88 : 258;
  out.push(R(dx - 5, 150, 60, 114, shade(hue, -0.38), 4) + R(dx, 155, 50, 109, shade(hue, -0.16), 3) + R(dx + 7, 162, 36, 56, dark ? "#FFD66B" : "#DDF0FA", 3) + C(flip ? dx + 42 : dx + 8, 230, 3.2, "#FFE08A"));
  out.push(`<g transform="translate(${dx + 13} ${178}) scale(1)" fill="none" stroke="${shade(hue, -0.3)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><path d="${GROUPS[g].icon}"/></g>`);
  out.push(R(wx - 5, 149, 170, 104, shade(hue, -0.38), 5) + `<svg x="${wx}" y="154" width="160" height="94" viewBox="-5 0 160 94" preserveAspectRatio="none">` + R(-5, 0, 160, 94, dark ? "#FFD98A" : "#FFF6E2") + WINDOW[g](hue) + P("M-5 94L48 0h20L15 94z", "#fff", ' opacity=".22"') + P("M28 94L81 0h9L37 94z", "#fff", ' opacity=".16"') + "</svg>");
  out.push(R(66, 253, 268, 11, trim));

  // The awning: stripes in the color of its kind, scalloped like the logo's
  const n = 9, aw = 252 / n;
  let stripes = "";
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? "#FFFFFF" : hue;
    const x = 74 + i * aw;
    stripes += P(`M${(x + (i - 4.5) * -0.9).toFixed(1)} 128h${(aw - 0.9).toFixed(1)}L${(x + aw).toFixed(1)} 156a${(aw / 2).toFixed(1)} ${(aw / 2.1).toFixed(1)} 0 0 1-${aw.toFixed(1)} 0z`, dark ? shade(c, -0.12) : c);
  }
  out.push(`<g>${P("M76 158h248v14c-80-7-168-7-248 0z", "#001849", ' opacity=".2"')}${stripes}${R(76, 124, 248, 6, shade(hue, -0.3), 2)}</g>`);

  // Sidewalk, road, and what stands outside
  out.push(R(0, 262, 400, 24, dark ? "#5E6580" : "#E6E9F0") + R(0, 284, 400, 5, dark ? "#464C66" : "#C2C8D6") + R(0, 289, 400, 31, "#3C3F4A"));
  for (let x = 14; x < 400; x += 48) out.push(R(x, 303, 26, 4, "#fff", 1));
  for (let x = 30; x < 400; x += 62) out.push(R(x, 262, 1.6, 22, dark ? "#50577A" : "#CDD3DF"));
  const a = Math.floor(roll() * 4), b = (a + 1 + Math.floor(roll() * 3)) % 4;
  out.push(outside(a, flip ? 318 : 82, 276, hue, g), outside(b, flip ? 168 : 232, 278, hue, g));
  if (p >= 0.55 || street) out.push(tree(flip ? 366 : 34, 270, 62, dark));
  out.push(lamp(flip ? 34 : 362, 272, dark));
  out.push(passersBy(dice(`street ${id}`), { door: flip ? 1 : -1, street, group: g }));

  return (
    `<svg class="storefront" viewBox="${street ? "8 14 384 306" : "0 0 400 320"}" preserveAspectRatio="xMidYMax ${street ? "meet" : "slice"}" aria-hidden="true" focusable="false">` +
    `${above ? above.def : ""}${out.join("")}</svg>`
  );
}
