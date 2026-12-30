// "How local are you?" The more places somebody has been to, the more local they are. Counted only on this
// phone, from the spots they mark "Been here" themselves. Nothing is compared with anybody else.

export const LEVELS = [
  { at: 0, name: "New in town" },
  { at: 3, name: "Getting around" },
  { at: 8, name: "Regular" },
  { at: 15, name: "Local" },
  { at: 30, name: "True local" },
  { at: 60, name: "Local legend" },
];

/**
 * Where a number of visited spots puts somebody.
 * Returns { name, step, been, next, toGo, part }: `next` is the next level (or null at the top), `toGo` the
 * spots until then, and `part` how far along they are, from 0 to 1.
 */
export function levelOf(been) {
  const n = Math.max(0, Math.floor(Number(been) || 0));
  let step = 0;
  while (step + 1 < LEVELS.length && n >= LEVELS[step + 1].at) step += 1;
  const here = LEVELS[step];
  const next = LEVELS[step + 1] || null;
  return {
    name: here.name,
    step,
    been: n,
    next,
    toGo: next ? next.at - n : 0,
    part: next ? (n - here.at) / (next.at - here.at) : 1,
  };
}

// The new level's name when one more visited spot reached it, else "".
export function reached(before, after) {
  const was = levelOf(before);
  const is = levelOf(after);
  return is.step > was.step ? is.name : "";
}
