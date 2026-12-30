// The people in the drawings: everyone who might live down the street. Put together from the same shapes
// as the shops. Nobody in particular: skin, hair and clothes come from the dice of the listing.
import { C, E, G, L, P, R, shade } from "./draw.js";

const SKIN = ["#F7D3B5", "#EDBB91", "#D79C70", "#B7784C", "#8F5838", "#68402B"];
const HAIR = ["#231D22", "#3E291D", "#6D4427", "#B2733B", "#DDAE55", "#A8402E"];
const TOPS = ["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB", "#F08FAE", "#0D98A6", "#FFF7E6", "#2B3350", "#F08A1D"];
const LOOKS = ["short", "long", "bun", "curls", "afro", "side", "bald", "scarf", "cap", "bob", "pony", "locs", "silver", "beanie"];
const INK = "#2A2430";

const pick = (list, roll) => list[Math.floor(roll() * list.length)];

// `count` people who don't look alike. `without` leaves some looks out.
export function cast(roll, count, without = []) {
  const out = [];
  const looks = LOOKS.filter((look) => !without.includes(look));
  const tops = [...TOPS];
  const skins = [...SKIN];
  for (let i = 0; i < count; i++) {
    const look = looks.splice(Math.floor(roll() * looks.length), 1)[0];
    const top = tops.splice(Math.floor(roll() * tops.length), 1)[0];
    const skin = skins.splice(Math.floor(roll() * skins.length), 1)[0];
    const dark = SKIN.indexOf(skin) >= 3;
    out.push({
      look,
      top,
      skin,
      hair: look === "silver" ? "#B9BEC9" : dark || look === "afro" || look === "locs" ? HAIR[Math.floor(roll() * 2)] : pick(HAIR, roll),
      accent: pick(["#E5482D", "#2C6FE3", "#F4B63F", "#1E9E62", "#7A4DDB"].filter((c) => c !== top), roll),
      glasses: look === "silver" || roll() < 0.2,
      beard: look === "bald" || (["short", "cap", "beanie", "side"].includes(look) && roll() < 0.4),
      earrings: ["long", "bun", "curls", "afro", "bob", "pony"].includes(look) && roll() < 0.7,
      long: roll() < 0.45,
    });
  }
  return out;
}

// The same person as a child.
export const kid = (who) => ({ ...who, beard: false, glasses: false, earrings: false, look: ["bald", "silver", "scarf"].includes(who.look) ? "curls" : who.look, hair: who.look === "silver" ? HAIR[1] : who.hair });

const behind = {
  long: (h) => P("M-21-46C-22-75 22-75 21-46C22-30 29-14 26 7C14 14-14 14-26 7C-29-14-22-30-21-46Z", h),
  bob: (h) => P("M-22-46C-22-74 22-74 22-46C25-34 25-24 22-15L-22-15C-25-24-25-34-22-46Z", h),
  pony: (h) => P("M8-62C38-66 38-32 26-12C20-22 24-40 12-48Z", h),
  bun: (h) => C(0, -67, 10.5, h),
  afro: (h) => C(0, -50, 30, h) + C(-19, -41, 14, h) + C(19, -41, 14, h),
  curls: (h) => [[-21, -45, 9], [-18, -57, 10], [-8, -66, 10], [4, -68, 10], [15, -62, 10], [21, -51, 10], [22, -38, 9], [-23, -34, 9], [-22, -23, 8], [23, -26, 8]].map(([x, y, r]) => C(x, y, r, h)).join(""),
  locs: (h) => [-22, -16, -9, 9, 16, 22].map((x) => L(`M${x * 0.8}-52C${x * 1.1}-34 ${x * 1.2}-18 ${x * 1.18} 2`, h, 6)).join(""),
};
const front = {
  short: (h) => P("M-19-36C-27-68-6-73 3-69C22-71 25-50 19-36C18-44 15-50 10-53C2-48-10-49-15-53C-17-48-18-43-19-36Z", h),
  silver: (h) => P("M-19-36C-26-66-6-71 3-68C22-70 24-50 19-36C18-44 16-50 12-54C4-52-8-52-14-55C-17-49-18-43-19-36Z", h),
  side: (h) => P("M-19-33C-25-62-9-71 4-70C21-69 25-52 19-33C18-42 17-49 13-53C6-50-4-51-8-57C-11-50-17-46-19-33Z", h),
  long: (h) => P("M-19-34C-22-68 22-68 19-34C17-48 8-53-2-57C-6-50-16-48-19-34Z", h),
  bob: (h) => P("M-19-40C-20-67 20-67 19-40C12-47-12-47-19-40Z", h),
  bun: (h) => P("M-19-37C-23-69 23-69 19-37C17-48 10-55 0-55S-17-48-19-37Z", h),
  pony: (h) => P("M-19-37C-23-69 23-69 19-37C17-48 10-55 0-55S-17-48-19-37Z", h),
  locs: (h) => P("M-19-37C-23-70 23-70 19-37C16-50 8-55 0-55S-16-50-19-37Z", h),
  afro: (h) => P("M-19-39C-21-70 21-70 19-39C12-51-12-51-19-39Z", h),
  curls: (h) => [[-13, -54, 7], [-3, -58, 7.5], [8, -56, 7]].map(([x, y, r]) => C(x, y, r, h)).join(""),
  cap: (h, who) => P("M-19-34C-20-42-19-45-19-46H19C19-44 20-42 19-34L16-44H-16Z", h) + P("M-20-45C-20-70 20-70 20-45Z", who.accent) + P(who.turn < 0 ? "M20-48H-31C-34-48-34-42-30-42H20Z" : "M-20-48H31C34-48 34-42 30-42H-20Z", shade(who.accent, -0.2)) + C(0, -64, 2.2, shade(who.accent, -0.2)),
  beanie: (h, who) => P("M-19-33L-19-45H19L19-33L15-44H-15Z", h) + P("M-20-46C-22-76 22-76 20-46Z", who.accent) + R(-21.5, -51, 43, 10, shade(who.accent, -0.16), 5),
};

/**
 * Somebody from the waist up. The place of the neck is x, y; the head is above it.
 * `turn` is where they look, from -1 (left) to 1 (right). `mood`: "smile", "laugh" or "bliss" (eyes shut).
 */
export function bust(who, { x, y, s = 1, turn = 0, mood = "smile", tilt = 0, apron = "", hat = "", tall = 170 }) {
  const { skin, hair, look } = who;
  const w = { ...who, turn };
  const dx = turn * 5;
  const lid = shade(skin, -0.3);
  const scarf = look === "scarf" && !hat;
  const eyes = mood === "bliss" || mood === "laugh"
    ? L(`M${dx - 10.5}-37q3.4-4.4 6.8 0M${dx + 3.7}-37q3.4-4.4 6.8 0`, INK, 2.1)
    : C(dx - 7, -38, 2.35, INK) + C(dx + 7, -38, 2.35, INK);
  const mouth = mood === "laugh"
    ? P(`M${dx - 7.5}-28.5h15a7.5 8 0 0 1-15 0z`, "#7C2A2A") + P(`M${dx - 4}-22.6q4-3.4 8 0a7.5 8 0 0 1-8 0z`, "#EE7D74")
    : L(`M${dx - 6}-27.5q6 ${mood === "bliss" ? 5 : 6.5} 12 0`, who.beard ? "#F3C9B4" : "#8E3C34", 2.2);
  const head =
    (scarf ? P("M-24-42C-25-73 25-73 24-42C24-24 35-6 31 11C16 20-16 20-31 11C-35-6-24-24-24-42Z", who.accent) : behind[look] && !hat ? behind[look](hair) : "") +
    (scarf ? "" : C(-18.5, -36, 4.4, shade(skin, -0.08)) + C(18.5, -36, 4.4, shade(skin, -0.08))) +
    (scarf ? E(dx * 0.3, -38, 15.5, 19.5, skin) : P("M-18-44C-19-64 19-64 18-44V-34C18-21 9-13 0-13S-18-21-18-34Z", skin)) +
    (who.beard && !scarf ? P("M-18-37C-18-11 18-11 18-37C14-30 9-31.5 0-31.5S-14-30-18-37Z", hair) : "") +
    C(dx * 0.5 - 11.5, -30.5, 3.2, "#F2837A", ' opacity=".42"') + C(dx * 0.5 + 11.5, -30.5, 3.2, "#F2837A", ' opacity=".42"') +
    eyes + mouth +
    L(`M${dx - 10}-45.5q3-2.4 6-.6M${dx + 4}-46.1q3-1.8 6 .6`, shade(hair, -0.1), 1.8) +
    L(`M${dx + turn * 1.5}-36.5q${turn < 0 ? -2.6 : 2.6} 4 ${turn < 0 ? 0.6 : -0.6} 5`, lid, 1.7) +
    (who.glasses ? `<g fill="none" stroke="${INK}" stroke-width="1.7">${C(dx - 7, -37.6, 6.2, "none")}${C(dx + 7, -37.6, 6.2, "none")}<path d="M${dx - 0.9}-38h1.8"/></g>` : "") +
    (who.earrings && !scarf ? C(-19, -30, 2.2, "#F4B63F") + C(19, -30, 2.2, "#F4B63F") : "") +
    (scarf ? L("M-15-52C-8-61 8-61 15-52", shade(who.accent, -0.14), 2.4) : hat === "baker" ? R(-17, -62, 34, 13, "#fff", 4) + C(-12, -66, 9.5, "#fff") + C(1, -70, 11, "#fff") + C(13, -66, 9.5, "#fff") + L("M-15-51h30", "#DCE2EE", 2) : front[look] ? front[look](hair, w) : "");
  const body =
    P(`M-37 ${tall}V70C-38 28-35 8-13 1L13 1C35 8 38 28 37 70V${tall}Z`, who.top) +
    P("M-13 1C-9 10 9 10 13 1L9-3H-9Z", shade(skin, -0.14)) +
    (scarf ? "" : R(-7.5, -20, 15, 24, shade(skin, -0.1), 6)) +
    (apron ? P(`M-17 24H17L25 70V${tall}H-25V70Z`, apron) + L("M-17 25L-12 3M17 25L12 3", apron, 3.4) : "");
  return G(`translate(${x} ${y}) scale(${s})`, body + G(`rotate(${tilt} 0 -14)`, head));
}

// An arm in three points: shoulder, elbow, hand. Drawn on its own, so it can go in front of a table.
export function arm(who, a, b, c, { w = 14, long = who.long, hand = true } = {}) {
  const at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t].map((v) => v.toFixed(1)).join(" ");
  const sleeve = shade(who.top, -0.1);
  return (
    L(`M${a.join(" ")}L${b.join(" ")}L${c.join(" ")}`, who.skin, w) +
    (long ? L(`M${a.join(" ")}L${b.join(" ")}L${at(b, c, 0.82)}`, sleeve, w + 2) : L(`M${a.join(" ")}L${at(a, b, 0.6)}`, sleeve, w + 3)) +
    (hand ? C(c[0], c[1], (w * 0.6).toFixed(1), who.skin) : "")
  );
}

/**
 * Somebody on the sidewalk, head to toe, about 84 high. x, y is where they stand; `dir` is 1 to the right.
 * `carry`: "bag", "cup", "phone" or "". `sit` puts them on a bench.
 */
export function walker(who, { x, y, s = 1, dir = 1, carry = "", sit = false, wave = false }) {
  const { skin, hair, look } = who;
  const pants = who.top === "#2B3350" ? "#C9A36B" : ["#2B3350", "#3B5C94", "#4A4038"][(who.top.charCodeAt(2) + who.skin.charCodeAt(3)) % 3];
  const shoe = "#F5F5F5";
  const legs = sit
    ? L("M0-34H15V-4", pants, 9) + L("M-2-34H9V-4", shade(pants, -0.18), 9) + L("M15-2h6M9-2h6", shoe, 5)
    : L("M-1-36L-9-4", shade(pants, -0.18), 9) + L("M1-36L9-4", pants, 9) + L("M-9-2h6M9-2h6", shoe, 5);
  const hairBack = { long: P("M-12-73C-13-88 10-88 9-73L7-52H-13Z", hair), bob: P("M-12-73C-13-88 11-88 10-73L9-62H-12Z", hair), pony: P("M-8-80C-22-80-20-64-15-58C-13-64-13-70-7-72Z", hair), bun: C(-7, -86, 5, hair), afro: C(-1, -76, 15, hair), curls: C(-7, -76, 9, hair) + C(1, -83, 9, hair) + C(-9, -68, 7, hair), locs: P("M-12-74C-13-88 10-88 9-74L-4-54H-14Z", hair), scarf: P("M-13-72C-14-90 12-90 12-72L10-54H-14Z", who.accent) }[look] || "";
  const hairTop = look === "scarf" ? L("M-8-80C-2-85 6-84 10-78", who.accent, 4) : look === "bald" ? "" : look === "cap" || look === "beanie" ? P("M-11-77C-11-90 11-90 11-77Z", who.accent) + (look === "cap" ? L("M6-78h11", shade(who.accent, -0.2), 3.2) : R(-12, -81, 24, 5, shade(who.accent, -0.16), 2.5)) : P("M-11-70C-14-89 11-90 11-75C5-80-2-79-5-78C-8-76-10-74-11-70Z", hair);
  const goods = carry === "bag" ? L("M-9-31v-5h7v5", "#8A5A34", 1.8) + R(-13, -32, 15, 18, "#F4B63F", 2) + R(-13, -26, 15, 3, "#fff", 0, ' opacity=".6"') : "";
  const armBack = wave ? L("M2-54L17-60L20-74", who.skin, 6) + L("M2-54L12-58", shade(who.top, -0.12), 7.5) : carry === "cup" || carry === "phone" ? "" : L("M3-54L12-42L14-34", who.skin, 6) + L("M3-54L10-45", shade(who.top, -0.12), 7.5);
  const armFront = carry === "cup"
    ? L("M-2-54L4-42L15-48", who.skin, 6) + L("M-2-54L3-43", shade(who.top, -0.16), 7.5) + P("M12-58h8l-1.4 11h-5.2z", "#fff") + R(11.4, -60, 9.200, 3, "#A5622E", 1.4)
    : carry === "phone"
      ? L("M-2-54L5-43L14-50", who.skin, 6) + L("M-2-54L4-44", shade(who.top, -0.16), 7.5) + R(12, -58, 5, 10, INK, 1.4)
      : L("M-3-54L-8-44L-6-35", who.skin, 6) + L("M-3-54L-7-46", shade(who.top, -0.16), 7.5);
  return G(
    `translate(${x} ${y + (sit ? 6 : 0)}) scale(${(s * dir).toFixed(2)} ${s})`,
    armBack + legs + R(-9, -60, 19, 28, who.top, 8) + hairBack + R(-3.5, -65, 7, 8, shade(skin, -0.12), 2) + C(0, -73, 10.5, skin) + (who.beard ? P("M-4-68C-2-60 10-60 10.500-72C6-68 0-69-4-68Z", hair) : "") + C(4.6, -74, 1.4, INK) + L("M4-68.500q2.500 2 5 0", who.beard ? "#F3C9B4" : "#8E3C34", 1.4) + hairTop + goods + armFront,
  );
}

export function dog(x, y, dir = 1, color = "#C98F4E") {
  return G(`translate(${x} ${y}) scale(${dir} 1)`, L("M-14-14C-20-18-21-26-17-29", color, 4) + R(-15, -21, 27, 12, color, 6) + L("M-11-11V-2M-5-11V-2M5-11V-2M10-11V-2", color, 4) + C(15, -26, 7.5, color) + R(17, -27, 9, 6, color, 3) + P("M11-32C6-32 6-22 10-21C13-22 14-28 14-31Z", shade(color, -0.3)) + C(17, -28, 1.3, INK) + C(25.5, -25.5, 1.7, INK) + L("M9-19q5 3 9 0", "#E5482D", 2.6));
}
