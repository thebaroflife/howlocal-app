// The town behind the app: day or night by the phone's own clock, and moving a block with every swipe.
// Everything here is for show. With "reduce motion" on, nothing moves.
import { van } from "./ui.js";

const $ = (id) => document.getElementById(id);
const TILE_STEPS = 5; // swipes until the town picture repeats (see .town in app.css)
const DRIVE_MS = 560;
let blocks = 0;
let parked = 0;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function skyAt(hour) {
  return hour >= 19 || hour < 6 ? "night" : "day";
}

// `wanted` ("day" or "night", from ?sky=) is for pictures of the app.
export function start(wanted) {
  const set = () => {
    document.documentElement.dataset.sky = wanted === "day" || wanted === "night" ? wanted : skyAt(new Date().getHours());
  };
  set();
  setInterval(set, 5 * 60000);
  const car = $("car");
  if (car) car.append(van());
}

// One block further: the town and the road slide by, and the van drives.
export function drive() {
  const app = $("app");
  if (!app || calm()) return;
  blocks += 1;
  app.style.setProperty("--blocks", String(blocks));
  app.classList.add("is-driving");
  clearTimeout(parked);
  parked = setTimeout(() => {
    app.classList.remove("is-driving");
    if (blocks < TILE_STEPS) return;
    // Back to the start of the picture, which looks exactly the same, without anybody seeing it.
    blocks %= TILE_STEPS;
    app.classList.add("no-slide");
    app.style.setProperty("--blocks", String(blocks));
    void app.offsetWidth;
    app.classList.remove("no-slide");
  }, DRIVE_MS);
}

const MARK = {
  save: '<svg viewBox="0 0 40 52"><path d="M20 51s17-17.6 17-30.5A17 17 0 0 0 3 20.5C3 33.4 20 51 20 51z" fill="#FEC300" stroke="#001849" stroke-width="3"/><path d="M20 10.5l3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1z" fill="#fff" stroke="#001849" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  been: '<svg viewBox="0 0 40 52"><path d="M10 50V6" stroke="#001849" stroke-width="5" stroke-linecap="round"/><path d="M10 6h26l-7 9 7 9H10z" fill="#17914B" stroke="#001849" stroke-width="3" stroke-linejoin="round"/></svg>',
};

// A pin (or a flag) hops from its button into the town tab.
export function fly(kind) {
  const from = $(kind === "been" ? "btn-been" : "btn-save");
  const to = $("tab-saved");
  if (!from || !to || calm() || !from.animate) return;
  const a = from.getBoundingClientRect();
  const b = to.querySelector("svg").getBoundingClientRect();
  if (!a.width || !b.width) return;
  const mark = document.createElement("span");
  mark.className = "flying";
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = MARK[kind] || MARK.save;
  mark.style.left = `${a.left + a.width / 2 - 17}px`;
  mark.style.top = `${a.top + a.height / 2 - 22}px`;
  document.body.append(mark);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const move = mark.animate(
    [
      { transform: "translate(0, 0) scale(0.6)", opacity: 0 },
      { transform: `translate(${dx * 0.25}px, -86px) scale(1.25) rotate(-8deg)`, opacity: 1, offset: 0.38, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)" },
      { transform: `translate(${dx}px, ${dy}px) scale(0.62) rotate(4deg)`, opacity: 1, offset: 0.92 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0 },
    ],
    { duration: 720, easing: "cubic-bezier(0.2, 0.8, 0.4, 1)" },
  );
  move.onfinish = () => {
    mark.remove();
    to.classList.remove("is-bumped");
    void to.offsetWidth;
    to.classList.add("is-bumped");
  };
  move.oncancel = () => mark.remove();
}

// Paper in the town's colors, for a new level.
export function confetti() {
  if (calm() || !document.body.animate) return;
  const box = document.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  const colors = ["#FEC300", "#FFFFFF", "#6CC03C", "#E5482D", "#2C6FE3", "#E64E91"];
  for (let i = 0; i < 36; i++) {
    const bit = document.createElement("i");
    bit.style.cssText = `left:${50 + (Math.random() - 0.5) * 30}%;background:${colors[i % colors.length]}`;
    box.append(bit);
    const x = (Math.random() - 0.5) * 340;
    bit.animate(
      [
        { transform: "translate(0, 0) rotate(0)", opacity: 1 },
        { transform: `translate(${x * 0.7}px, ${-150 - Math.random() * 190}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.35, easing: "ease-in" },
        { transform: `translate(${x}px, 340px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
      ],
      { duration: 1500 + Math.random() * 700, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)", fill: "forwards" },
    );
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2400);
}
