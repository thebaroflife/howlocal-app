// The rules for reviews on the practice copy, and the pieces of the Feed that can be tried without a screen.
import test from "node:test";
import assert from "node:assert/strict";
import { RULES } from "./review-rules.mjs";
import { joined } from "../js/community/feed.js";
import { SPOT, world } from "./practice-world.mjs";

function crew() {
  const { app, member, nobody } = world();
  let n = 0;
  const files = new Map();
  const same = (mark, type) => files.get(mark) || files.set(mark, new Blob([mark], { type })).get(mark);
  return {
    member, nobody, spot: SPOT,
    desk: async () => {
      const who = await member("Boss");
      app.putAtDesk(who.id);
      return who;
    },
    file: (mark = `photo ${++n}`) => same(mark, "image/jpeg"),
    film: (mark = `film ${++n}`) => same(mark, "video/mp4"),
    put: (who, file, review) => who.view.upload(file, "reviews", review).catch(() => null),
    profile: async (who, file) => {
      const path = await who.view.upload(file);
      return (await who.rpc("add_photo", { path })).error || path;
    },
    opens: async (who, path, where = "reviews") => {
      try {
        return !!(await (who || nobody).view.photo(path, where));
      } catch {
        return false;
      }
    },
    drop: (who, paths, where) => who.view.dropFiles(paths, where),
  };
}

for (const [name, rule] of Object.entries(RULES)) test(`reviews: ${name}`, () => rule(crew()));

test("a quiet look keeps the older ones somebody scrolled to", () => {
  const at = (n) => ({ id: `r${n}`, at: new Date(1e12 - n * 1000).toISOString() });
  assert.deepEqual(joined([at(1), at(2)], [at(2), at(3), at(4)], true).map((r) => r.id), ["r1", "r2", "r3", "r4"]);
  assert.deepEqual(joined([at(1)], [at(5)], true).map((r) => r.id), ["r1"], "too much is new: something would be missing in between");
  assert.deepEqual(joined([at(1)], [at(1), at(2)], false).map((r) => r.id), ["r1"]);
});
