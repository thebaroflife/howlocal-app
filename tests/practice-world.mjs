// A small world for the tests of the practice copy: a clock that can be moved, people who sign up, and one listed spot.
import assert from "node:assert/strict";
import { Practice } from "../js/community/practice.js";
import { CloudError } from "../js/community/errors.js";

export const MINUTE = 60000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const SPOT = { id: "n10013747446", lat: 37.777593, lon: -122.423282 };
export const LISTED = { ...SPOT, name: "A Listed Spot", group: "eat", label: "Sandwich shop", addr: "1 Listed Street", hours: "Mo-Su 10:00-20:00" };
export const HERE = { lat: 37.77, lon: -122.42 };
const places = async (id) => (id === SPOT.id ? LISTED : null);

// A copy with a clock that the test can move.
export function world(more = {}) {
  const clock = { t: Date.now() };
  const app = new Practice({ now: () => clock.t, places, ...more });
  let count = 0;
  // rpc answers with the data, or with { error } when it was refused.
  const wrap = (view, id) => ({
    id, view,
    rpc: (name, args) => view.rpc(name, args).catch((e) => { if (!(e instanceof CloudError)) throw e; return { error: e.code }; }),
  });
  const signUp = async (email = `someone${++count}@example.test`) => {
    const { id } = await app.checkCode(email, "123456");
    await app.signOut();
    return wrap(app.as(id), id);
  };
  const member = async (name, { email, ...profile } = {}) => {
    const who = await signUp(email);
    const made = await who.rpc("save_profile", { profile: { name, town: "Los Angeles", face: "f02", born: "1990-05-05", rules: true, ...profile } });
    assert.equal(made.error, undefined, name);
    return who;
  };
  const soon = (days = 2, hour = 12) => {
    const day = new Date(clock.t + days * DAY).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
    const off = new Date(`${day}T12:00:00Z`).toLocaleString("en-US", { timeZone: "America/Los_Angeles", timeZoneName: "longOffset" }).match(/GMT([+-]\d\d:\d\d)/)[1];
    return `${day}T${String(hour).padStart(2, "0")}:00:00${off}`;
  };
  const plan = (more = {}) => ({ plan: { place: SPOT, at: soon(2), title: "Coffee, then shops", note: "Look for the yellow jacket", size: 4, ...more } });
  return { app, clock, signUp, member, soon, plan, nobody: wrap(app, null), db: () => app.db };
}
export const jpg = (words = "a photo") => new Blob([words], { type: "image/jpeg" });
export const put = async (who, words) => {
  const path = await who.view.upload(jpg(words));
  const answer = await who.rpc("add_photo", { path });
  assert.equal(answer.error, undefined);
  return path;
};
export const refused = (promise, code) => assert.rejects(promise, (e) => e instanceof CloudError && e.code === code, code);
