// The drawn faces somebody can pick when they'd rather not show a photo (or while a photo is being checked).
// The same people as in the drawings of the spots.
import { dice } from "../draw.js";
import { bust, cast } from "../people.js";

const BACK = ["#CFE3FF", "#FFE2B8", "#D9F2C6", "#F7D3E3", "#E3DAFF", "#FFD9CF", "#CDEFEF", "#FFF0B3", "#DCE4F5", "#FFDCC2", "#D2F0DC", "#E9DDFB"];

// Two casts of six, so every skin tone is there twice and nobody has the same hair.
const first = cast(dice("howlocal faces 1"), 6);
const PEOPLE = [...first, ...cast(dice("howlocal faces 2"), 6, first.map((who) => who.look))];

export const FACES = PEOPLE.map((_, i) => `f${String(i + 1).padStart(2, "0")}`);

const indexOf = (id) => Math.max(0, FACES.indexOf(id));

export const faceBack = (id) => BACK[indexOf(id)];

export function faceSvg(id, mood = "smile") {
  return `<svg viewBox="-44 -84 88 88" aria-hidden="true" focusable="false">${bust(PEOPLE[indexOf(id)], { x: 0, y: 0, mood })}</svg>`;
}
