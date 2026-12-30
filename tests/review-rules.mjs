// What has to hold for reviews, wherever they are kept. The same scenarios run on the practice copy
// (tests/community.reviews.test.mjs) and on the real backend (tests/cloud/reviews.cloud.mjs).
//
// `crew` is how to reach one of the two:
//   member(name), desk(), nobody        people; each has rpc(name, args), which answers with the data or { error }
//   file(mark), film(mark)              a photo and a video; the same mark makes the same file
//   put(who, file, review)              uploads one for a review: its path, or null when that is refused
//   profile(who, file)                  uploads one and puts it on their profile: its path
//   opens(who, path, where)             whether they can open a file. `who` is null for somebody without an account
//   drop(who, paths, where)             deletes files
//   spot                                { id, lat, lon } of a listed spot
import assert from "node:assert/strict";

const post = (crew, more = {}) => ({ what: { place: crew.spot, again: true, words: "Great room for a slow afternoon.", ...more } });
const fine = (answer) => {
  assert.equal(answer.error, undefined);
  return answer;
};
const about = (who, kind, id, why) => who.rpc("report", { about: { kind, id: String(id), why, words: "" } });
const open = async (desk, kind, why) => (await desk.rpc("desk")).reports.find((r) => r.kind === kind && r.why === why);
const news = async (who) => (await who.rpc("hello")).news.map((n) => [n.kind, n.why]);
const decide = async (desk, kind, why, what) => fine(await desk.rpc("desk_report", { report: (await open(desk, kind, why)).id, what }));
const words = async (crew, id) => (await crew.nobody.rpc("review", { id })).words;

async function picture(crew, who, review, file = crew.file()) {
  const path = await crew.put(who, file, review);
  const got = fine(await who.rpc("add_media", { what: { review, path, w: 800, h: 600 } }));
  return got.media.find((m) => m.path === path);
}
async function shown(crew, desk, who, review, file) {
  const m = await picture(crew, who, review, file);
  fine(await desk.rpc("desk_media", { media: m.id, ok: true }));
  assert.ok(await crew.opens(null, m.path));
  return m;
}
async function people(crew, ...names) {
  const out = [];
  for (const name of names) out.push(await crew.member(name));
  return out;
}

export const RULES = {
  async "an older review is only replaced by somebody who knows about it"(crew) {
    const [maya, diego] = await people(crew, "Maya", "Diego");
    const first = fine(await maya.rpc("save_review", post(crew)));
    assert.equal((await maya.rpc("save_review", post(crew, { words: "ok" }))).error, "have_one");
    const his = fine(await diego.rpc("save_review", post(crew, { words: "Loud." })));
    assert.equal((await maya.rpc("save_review", post(crew, { words: "ok", id: his.id }))).error, "have_one");
    assert.equal(await words(crew, first.id), "Great room for a slow afternoon.");
    const now = fine(await maya.rpc("save_review", post(crew, { words: "Went again.", id: first.id })));
    assert.deepEqual([now.id, now.words, now.changed], [first.id, "Went again.", true]);
  },

  async "a review that was taken down stays down, also after it was deleted, until the desk puts it back"(crew) {
    const [maya, diego, noor, ann] = await people(crew, "Maya", "Diego", "Noor", "Ann");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew, { words: "Tina at the till is a thief." })));
    fine(await about(diego, "review", r.id, "private"));
    fine(await about(noor, "review", r.id, "made_up"));
    assert.equal(await words(crew, r.id), "Tina at the till is a thief.", "the words stay until the desk has looked");
    await decide(desk, "review", "private", "take_down");
    assert.equal((await crew.nobody.rpc("review", { id: r.id })).error, "gone");
    // Both reports are closed and both people hear about it.
    assert.equal(await open(desk, "review", "made_up"), undefined);
    for (const who of [diego, noor]) assert.deepEqual(await news(who), [["report_done", "action"]]);
    assert.equal((await about(ann, "review", r.id, "rude")).error, "gone");
    const mine = await maya.rpc("review", { id: r.id });
    assert.deepEqual([mine.gone, mine.down], [true, true]);
    assert.equal((await maya.rpc("save_review", post(crew, { id: r.id }))).error, "taken_down");
    // Deleting it and writing it again doesn't bring it back.
    fine(await maya.rpc("drop_review", { review: r.id }));
    assert.equal((await maya.rpc("save_review", post(crew))).error, "taken_down");
    // Another look: the desk finds it by the name of the spot, and lets them write again.
    const row = (await desk.rpc("desk_reviews", { name: "Maya" })).find((x) => x.who.id === maya.id);
    assert.deepEqual([row.id, row.down, row.place.id], [null, true, crew.spot.id]);
    fine(await desk.rpc("desk_put_back", { who: maya.id, place: crew.spot.id }));
    assert.ok((await news(maya)).some(([kind]) => kind === "review_back"));
    fine(await maya.rpc("save_review", post(crew)));
  },

  async "the desk takes a review down for a letter, and puts it back"(crew) {
    const maya = await crew.member("Maya");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id);
    assert.equal((await crew.nobody.rpc("write_to_desk", { letter: { kind: "shop", words: "That never happened.", reach: "owner@example.test" } })).error, "name");
    fine(await crew.nobody.rpc("write_to_desk", { letter: { kind: "shop", name: "Pat, the owner", words: "That never happened.", reach: "owner@example.test" } }));
    assert.ok((await desk.rpc("desk")).letters.some((l) => l.kind === "shop"));
    for (const name of [r.place.name.slice(2, 9), "may", maya.email].filter(Boolean)) {
      const found = (await desk.rpc("desk_reviews", { name })).find((x) => x.id === r.id);
      assert.deepEqual([found.words, found.media.map((x) => x.path)], [r.words, [m.path]], name);
    }
    assert.equal((await maya.rpc("desk_reviews", { name: "may" })).error, "not_yours");
    assert.equal((await maya.rpc("desk_take_down", { review: r.id })).error, "not_yours");
    fine(await desk.rpc("desk_take_down", { review: r.id }));
    assert.equal((await crew.nobody.rpc("review", { id: r.id })).error, "gone");
    assert.equal(await crew.opens(null, m.path), false);
    fine(await desk.rpc("desk_put_back", { who: maya.id, place: crew.spot.id }));
    const back = fine(await crew.nobody.rpc("review", { id: r.id }));
    assert.deepEqual([back.words, back.media], [r.words, []], "the words are back, the pictures stay down");
  },

  async "a picture stays hidden for as long as one report hides it"(crew) {
    const [maya, diego, noor] = await people(crew, "Maya", "Diego", "Noor");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id);
    fine(await about(noor, "media", m.path, "rude"));
    assert.equal(await crew.opens(null, m.path), true);
    fine(await about(diego, "media", m.path, "private"));
    assert.equal(await crew.opens(null, m.path), false);
    assert.equal((await about(noor, "media", m.path, "sexual")).error, "gone", "nobody reports what they can't see");
    assert.equal(await crew.opens(maya, m.path), true, "the writer still sees it");
    assert.ok(!(await desk.rpc("desk")).media.some((x) => x.id === m.id), "it is in the reports, not among the new ones");
    await decide(desk, "media", "rude", "nothing");
    assert.equal(await crew.opens(null, m.path), false, "it came back although a report was still open");
    fine(await desk.rpc("desk_media", { media: m.id, ok: true }));
    assert.equal(await crew.opens(null, m.path), false);
    await decide(desk, "media", "private", "nothing");
    assert.equal(await crew.opens(null, m.path), true);
    // The desk's answer counts: the same person can't hide it again.
    fine(await about(diego, "media", m.path, "private"));
    assert.equal(await crew.opens(null, m.path), true, "one person kept it hidden");
    assert.ok(await open(desk, "media", "private"), "but the desk hears about it");
  },

  async "down for good means every copy, on profiles and in reviews, and no way back in"(crew) {
    const [maya, diego, noor] = await people(crew, "Maya", "Diego", "Noor");
    const desk = await crew.desk();
    const same = crew.file("one and the same picture");
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id, same);
    const face = await crew.profile(maya, same);
    const his = fine(await diego.rpc("save_review", post(crew)));
    const film = await crew.put(diego, crew.film("a film"), his.id);
    const still = await crew.put(diego, same, his.id);
    fine(await diego.rpc("add_media", { what: { review: his.id, path: film, poster: still, w: 540, h: 960, secs: 9 } }));
    const photo = (await desk.rpc("desk")).photos.find((p) => p.path === face);
    fine(await desk.rpc("desk_photo", { photo: photo.id, ok: true }));
    const video = (await desk.rpc("desk")).media.find((x) => x.path === film);
    fine(await desk.rpc("desk_media", { media: video.id, ok: true }));
    assert.deepEqual([await crew.opens(noor, face, "people"), await crew.opens(null, film), await crew.opens(null, still)], [true, true, true]);
    fine(await about(noor, "media", m.path, "private"));
    await decide(desk, "media", "private", "take_down");
    assert.deepEqual([await crew.opens(null, m.path), await crew.opens(noor, face, "people"), await crew.opens(null, film), await crew.opens(null, still)], [false, false, false, false]);
    // Not as a photo, not as the still of a video, not on a profile.
    const mine = fine(await noor.rpc("save_review", post(crew)));
    const again = await crew.put(noor, same, mine.id);
    assert.equal((await noor.rpc("add_media", { what: { review: mine.id, path: again } })).error, "not_this_photo");
    const other = await crew.put(noor, crew.film("another film"), mine.id);
    assert.equal((await noor.rpc("add_media", { what: { review: mine.id, path: other, poster: again, secs: 5 } })).error, "not_this_photo");
    assert.equal(await crew.profile(noor, same), "not_this_photo");
  },

  async "deleting a picture before the desk has looked doesn't save its copies"(crew) {
    const [maya, diego, noor] = await people(crew, "Maya", "Diego", "Noor");
    const desk = await crew.desk();
    const same = crew.file("a picture that is deleted in time");
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id, same);
    const his = fine(await diego.rpc("save_review", post(crew)));
    const copy = await shown(crew, desk, diego, his.id, same);
    fine(await about(noor, "media", m.path, "private"));
    await crew.drop(maya, fine(await maya.rpc("drop_media", { media: m.id })).files, "reviews");
    await decide(desk, "media", "private", "take_down");
    assert.equal(await crew.opens(null, copy.path), false);
    const again = await crew.put(maya, same, r.id);
    assert.equal((await maya.rpc("add_media", { what: { review: r.id, path: again } })).error, "not_this_photo");
  },

  async "only the pictures of a review can go, and its words stay"(crew) {
    const [maya, noor] = await people(crew, "Maya", "Noor");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const [one, two] = [await shown(crew, desk, maya, r.id), await shown(crew, desk, maya, r.id)];
    fine(await about(noor, "review", r.id, "minor"));
    assert.deepEqual([await crew.opens(null, one.path), await crew.opens(null, two.path), await words(crew, r.id)], [false, false, r.words]);
    await decide(desk, "review", "minor", "pictures");
    const now = await crew.nobody.rpc("review", { id: r.id });
    assert.deepEqual([now.words, now.media], [r.words, []]);
    assert.ok((await news(maya)).some(([kind]) => kind === "media_no"));
    assert.deepEqual(await news(noor), [["report_done", "action"]]);
    fine(await maya.rpc("save_review", post(crew, { words: "Still my review.", id: r.id })));
  },

  async "a warning or a pause takes the review down as well"(crew) {
    const [maya, diego, noor] = await people(crew, "Maya", "Diego", "Noor");
    const desk = await crew.desk();
    const [hers, his] = [fine(await maya.rpc("save_review", post(crew))), fine(await diego.rpc("save_review", post(crew)))];
    fine(await about(noor, "review", hers.id, "rude"));
    await decide(desk, "review", "rude", "warn");
    assert.equal((await crew.nobody.rpc("review", { id: hers.id })).error, "gone");
    assert.ok((await news(maya)).some(([kind]) => kind === "warning"));
    fine(await about(noor, "review", his.id, "rude"));
    await decide(desk, "review", "rude", "pause");
    fine(await desk.rpc("desk_person", { who: diego.id, what: "unpause" }));
    assert.equal((await crew.nobody.rpc("review", { id: his.id })).error, "gone", "it came back with the pause");
  },

  async "a child in danger hides the whole review at once, and that report is always looked at by itself"(crew) {
    const [maya, diego, noor] = await people(crew, "Maya", "Diego", "Noor");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id);
    fine(await about(noor, "review", r.id, "rude"));
    fine(await about(diego, "review", r.id, "child"));
    assert.equal((await crew.nobody.rpc("review", { id: r.id })).error, "gone");
    assert.equal(await crew.opens(null, m.path), false);
    await decide(desk, "review", "rude", "take_down");
    assert.ok(await open(desk, "review", "child"), "somebody else's report closed it");
  },

  async "two people who are apart don't stay below each other's reviews"(crew) {
    const [maya, diego, noor] = await people(crew, "Maya", "Diego", "Noor");
    const [hers, his, third] = [fine(await maya.rpc("save_review", post(crew))), fine(await diego.rpc("save_review", post(crew))), fine(await noor.rpc("save_review", post(crew)))];
    fine(await diego.rpc("answer", { review: hers.id, words: "Not true." }));
    fine(await maya.rpc("answer", { review: his.id, words: "Is too." }));
    fine(await diego.rpc("answer", { review: third.id, words: "Nice one." }));
    fine(await maya.rpc("block_person", { who: diego.id }));
    const talk = async (id) => (await crew.nobody.rpc("review", { id })).talk.map((a) => a.words);
    assert.deepEqual([await talk(hers.id), await talk(his.id), await talk(third.id)], [[], [], ["Nice one."]]);
  },

  async "an answer can be taken back when its review is out of sight"(crew) {
    const [maya, diego] = await people(crew, "Maya", "Diego");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const [a] = fine(await diego.rpc("answer", { review: r.id, words: "I live at 5 Elm." })).talk;
    fine(await desk.rpc("desk_person", { who: maya.id, what: "pause" }));
    assert.deepEqual(await diego.rpc("drop_answer", { answer: a.id }), { id: r.id, shut: true });
    fine(await desk.rpc("desk_person", { who: maya.id, what: "unpause" }));
    assert.deepEqual((await crew.nobody.rpc("review", { id: r.id })).talk, []);
  },

  async "nothing in a picture says whose it is, and only its writer adds to a review"(crew) {
    const [maya, diego] = await people(crew, "Maya", "Diego");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id);
    assert.ok(m.path.startsWith(`${r.id}/`));
    for (const [name, args] of [["feed", { want: {} }], ["review", { id: r.id }], ["reviews", { place: crew.spot.id }], ["spots_reviewed", { near: crew.spot }]]) {
      const text = JSON.stringify(await crew.nobody.rpc(name, args));
      assert.ok(text.includes(m.path) && !text.includes(maya.id), name);
    }
    assert.equal(await crew.put(diego, crew.file(), r.id), null, "wrote into somebody else's review");
    const his = fine(await diego.rpc("save_review", post(crew)));
    assert.equal((await diego.rpc("add_media", { what: { review: his.id, path: m.path } })).error, "no_file");
    // Asked twice, because the first answer got lost: the picture is in once.
    const twice = fine(await maya.rpc("add_media", { what: { review: r.id, path: m.path } }));
    assert.equal(twice.media.length, 1);
  },

  async "closed means closed: no review, and no pictures of other people"(crew) {
    const [maya, diego] = await people(crew, "Maya", "Diego");
    const desk = await crew.desk();
    const r = fine(await maya.rpc("save_review", post(crew)));
    const m = await shown(crew, desk, maya, r.id);
    fine(await desk.rpc("desk_switch", { open: false }));
    try {
      for (const who of [crew.nobody, diego]) assert.equal((await who.rpc("review", { id: r.id })).error, "closed");
      assert.deepEqual([await crew.opens(null, m.path), await crew.opens(diego, m.path), await crew.opens(maya, m.path)], [false, false, true]);
    } finally {
      fine(await desk.rpc("desk_switch", { open: true }));
    }
    assert.equal(await crew.opens(null, m.path), true);
  },
};
