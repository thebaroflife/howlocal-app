// The few shapes every drawing in the app is made of. Everything is put together as text, on the phone:
// no picture files, no connection, no cost.

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Small repeatable random numbers from a text: the same business always gets the same drawing.
export function dice(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// Darker (t < 0) or lighter (t > 0) version of a #rrggbb color.
export function shade(hex, t) {
  const long = hex.length === 4 ? [...hex.slice(1)].map((d) => d + d).join("") : hex.slice(1);
  const n = parseInt(long, 16);
  const mix = (v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, "0")).join("")}`;
}

export const R = (x, y, w, h, fill, r = 0, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${r ? ` rx="${r}"` : ""}${more}/>`;
export const C = (x, y, r, fill, more = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more}/>`;
export const E = (x, y, rx, ry, fill, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
export const P = (d, fill, more = "") => `<path d="${d}" fill="${fill}"${more}/>`;
export const L = (d, stroke, w = 2, more = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
export const G = (at, inner) => `<g transform="${at}">${inner}</g>`;

// A gradient needs a name that is used once on the page. Two drawings must not share one: a browser
// looks for the first one there is, and that may sit in a screen that is hidden.
let used = 0;
export function sky(from, to) {
  const id = `sky${++used}`;
  return { fill: `url(#${id})`, def: `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` };
}
