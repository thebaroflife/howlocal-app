// The part of the practice copy (practice.js) that knows reviews and the Feed. The same functions, the same refusals
// and the same answers as supabase/migrations/20261230120000_reviews.sql.
import { haversineMi } from "../geo.js";

const MINUTE = 60000;
const DAY = 86400000;

// `base` are the helpers of practice.js.
export function reviewPart(base) {
  const { BROKE, TEST_WORDS, apart, by, clean, closeReports, countAct, cut, face, faceOf, fail, hasWord, held, hides, inLA, isMember, isMod, iso, kept, need, needMod, nextId, number, ownerOf, personOf, record, signedIn, tell, text, uuid } = base;

  const reviewOf = (x, id) => x.db.reviews.find((r) => r.id === id) || null;
  const mediaOf = (x, r) => x.db.media.filter((m) => m.review === r.id).sort(by((m) => m.made_at, (m) => m.n));
  const spotOf = (x, r) => x.db.places.find((s) => s.id === r.place);
  const seenBy = (x, id) => !(x.me && apart(x, id, x.me)) && !(personOf(x, id) || { paused: true }).paused;
  const mayRead = (x, r) => r.person === x.me || (!r.gone && seenBy(x, r.person));
  const faceFor = (x, id, member) => {
    const p = personOf(x, id);
    return member ? face(x, p) : { id: null, name: p.name, face: p.face, step: p.step, came: 0, photo: null };
  };

  const talkOf = (x, r) => x.db.answers.filter((a) => a.review === r.id && !a.gone && seenBy(x, a.person)).sort(by((a) => a.id));
  const answersOf = (x, r, member, most) => talkOf(x, r).slice(-most).map((a) => ({ id: a.id, at: iso(a.at), words: a.words, careful: a.careful, who: faceFor(x, a.person, member), me: a.person === x.me }));

  function card(x, r, member) {
    const spot = spotOf(x, r);
    const own = r.person === x.me;
    return {
      id: r.id, at: iso(r.made_at), changed: r.changed_at != null, again: r.again, words: r.words, went: r.went, feed: r.feed, gone: r.gone, down: !!r.down, me: own, who: faceFor(x, r.person, member),
      place: { id: spot.id, name: spot.name, lat: spot.lat, lon: spot.lon, group: spot.grp, label: spot.label, addr: spot.addr, hours: spot.hours },
      media: mediaOf(x, r).filter((m) => m.state === "ok" || own).map((m) => ({ id: m.id, kind: m.kind, path: m.path, poster: m.poster, w: m.w, h: m.h, secs: m.secs, state: m.state, why: own ? m.why : "" })),
      hearts: x.db.hearts.filter((h) => h.review === r.id).length,
      hearted: x.db.hearts.some((h) => h.review === r.id && h.person === x.me),
      answers: talkOf(x, r).length,
      last: answersOf(x, r, member, 2),
    };
  }

  // While somebody hasn't read the last news about a review, it is brought up to date instead of adding another line.
  function tellReview(x, whom, kind, r, about, why = "") {
    if (whom === about || apart(x, whom, about) || !personOf(x, whom)) return;
    const old = x.db.news.find((n) => n.person === whom && n.kind === kind && n.review === r.id && !n.read);
    if (old) Object.assign(old, { who: about, at: x.now, why });
    else tell(x, whom, kind, { review: r.id, title: spotOf(x, r).name, who: about, why });
  }

  /* ---- taking pictures down ---- */

  // Remembers fingerprints that must not come back, and answers with them.
  function neverAgain(x, tags) {
    const real = [...new Set(tags.filter(Boolean))];
    for (const tag of real) if (!x.db.badFiles.includes(tag)) x.db.badFiles.push(tag);
    return real;
  }

  // Takes down these files and every exact copy of them (`tags`), on profiles and in reviews. The still of a video counts
  // too. Whoever put one up hears about it, unless their whole review was taken down: then they heard about that.
  function takeOff(x, files, tags, why) {
    const no = { state: "no", why, checked_at: x.now, checked_by: x.me };
    for (const f of x.db.photos) {
      if (f.state === "no" || !(files.includes(f.path) || tags.includes(f.tag))) continue;
      Object.assign(f, no);
      tell(x, f.person, "photo_no", { why });
    }
    for (const m of x.db.media) {
      if (m.state === "no" || !(files.includes(m.path) || tags.includes(m.tag) || tags.includes(m.poster_tag))) continue;
      Object.assign(m, no);
      const r = reviewOf(x, m.review);
      if (!r.down) tell(x, m.person, "media_no", { review: r.id, title: spotOf(x, r).name, why });
    }
  }

  function dropMedia(x, path, why, forGood) {
    const m = x.db.media.find((m) => m.path === path) || {};
    takeOff(x, [path], forGood ? neverAgain(x, [x.db.files[path], m.tag, m.poster_tag]) : [], why);
  }

  // Takes a whole review down. Its pictures go with it, and it can't be written again. Its writer still sees it.
  function takeDownReview(x, id, forGood) {
    const r = reviewOf(x, id);
    if (!r) return;
    const was = !!r.down;
    Object.assign(r, { gone: true, down: true });
    if (!x.db.shut.some((s) => s.person === r.person && s.place === r.place)) x.db.shut.push({ person: r.person, place: r.place, at: x.now });
    for (const m of mediaOf(x, r)) if (m.state !== "no") dropMedia(x, m.path, BROKE, forGood);
    if (!was) tell(x, r.person, "review_no", { review: r.id, title: spotOf(x, r).name });
  }

  // New pictures for the desk. One that a report has put out of sight waits with that report.
  const newMedia = (x) => x.db.media.filter((m) => m.state === "waiting" && !held(x, "media", m.path) && !held(x, "review", m.review));
  const childIn = (x, r) => x.db.reports.some((o) => o.state === "open" && o.id !== r.id && o.kind === "review" && o.ref === r.ref && o.why === "child");

  const newest = (list) => list.sort(by((r) => -r.made_at));
  const miles = (near, spot) => haversineMi(number(near.lat), number(near.lon), spot.lat, spot.lon);
  const hasPoint = (near) => !!near && number(near.lat) != null && number(near.lon) != null;
  const names = (list) => (Array.isArray(list) && list.length ? list.map(String) : null);

  const calls = {
    // For the cards: every spot near here with a review.
    spots_reviewed(x, { near } = {}) {
      const out = {};
      if (!x.db.open) return { spots: out, miles: null };
      const far = {};
      for (const r of newest(x.db.reviews.filter((r) => !r.gone && seenBy(x, r.person)))) {
        far[r.place] = hasPoint(near) ? miles(near, spotOf(x, r)) : 0;
        if (far[r.place] > 110) continue;
        const at = (out[r.place] ||= { n: 0, again: 0, faces: [], photos: [] });
        at.n += 1;
        at.again += r.again ? 1 : 0;
        if (at.faces.length < 3) at.faces.push(personOf(x, r.person).face);
        for (const m of mediaOf(x, r)) if (m.state === "ok") at.photos.push({ path: m.kind === "video" ? m.poster : m.path, by: personOf(x, m.person).name, at: m.made_at });
      }
      for (const at of Object.values(out)) at.photos = at.photos.sort(by((p) => -p.at)).slice(0, 3).map(({ path, by: name }) => ({ path, by: name }));
      const ids = Object.keys(out).sort(by((id) => far[id]));
      const page = ids.slice(0, 500);
      return { spots: Object.fromEntries(page.map((id) => [id, out[id]])), miles: ids.length > 500 ? far[page.at(-1)] : null };
    },

    // The reviews of one spot, the newest first.
    reviews(x, { place, before } = {}) {
      if (!x.db.open) return { open: false, n: 0, again: 0, mine: null, reviews: [], more: false };
      const all = newest(x.db.reviews.filter((r) => r.place === place && mayRead(x, r)));
      const page = before ? all.filter((r) => r.made_at < Date.parse(before)) : all;
      const up = all.filter((r) => !r.gone);
      return {
        open: true, n: up.length, again: up.filter((r) => r.again).length, mine: (all.find((r) => r.person === x.me && x.me) || { id: null }).id,
        reviews: page.slice(0, 20).map((r) => card(x, r, isMember(x))), more: page.length > 20,
      };
    },

    // The Feed: what people wrote lately, the newest first.
    feed(x, { want, before } = {}) {
      if (!x.db.open) return { open: false, feed: [], more: false };
      const { near, groups, places } = want || {};
      const reach = near && number(near.miles) != null ? Math.min(500, Math.max(1, number(near.miles))) : 25;
      const [kinds, ids] = [names(groups), names(places)];
      const page = newest(x.db.reviews.filter((r) => {
        const spot = spotOf(x, r);
        return r.feed && !r.gone && mayRead(x, r) && (!before || r.made_at < Date.parse(before))
          && (!hasPoint(near) || miles(near, spot) <= reach) && (!kinds || kinds.includes(spot.grp)) && (!ids || ids.includes(r.place))
          && (r.words || mediaOf(x, r).some((m) => m.state === "ok"));
      }));
      return { open: true, feed: page.slice(0, 15).map((r) => ({ ...card(x, r, isMember(x)), dist: hasPoint(near) ? miles(near, spotOf(x, r)) : null })), more: page.length > 15 };
    },

    review(x, { id } = {}) {
      if (!x.db.open) fail("closed");
      const r = reviewOf(x, id);
      if (!r || !mayRead(x, r)) fail("gone");
      return { ...card(x, r, isMember(x)), talk: answersOf(x, r, isMember(x), 300) };
    },

    // Writes my review of a spot, or changes it.
    save_review(x, { what } = {}) {
      const me = need(x);
      const { place, again, words, went, feed } = what || {};
      // Changing one is counted apart: sending a picture again on a bad connection saves the review again too.
      if (x.db.reviews.some((r) => r.person === me.id && r.place === (place || {}).id)) countAct(x, "change", 10, 60);
      else countAct(x, "review", 4, 20);
      if (typeof again !== "boolean") fail("again");
      const said = clean(words, 0, 1000);
      const today = inLA(x.now).day;
      const day = /^\d{4}-\d{2}-\d{2}$/.test(went || "") && !Number.isNaN(Date.parse(went)) && went <= today && Date.parse(went) > x.now - 3660 * DAY ? went : null;
      const spot = x.spot(place || {});
      let r = x.db.reviews.find((r) => r.person === me.id && r.place === spot.id);
      if ((r && r.down) || x.db.shut.some((s) => s.person === me.id && s.place === spot.id)) fail("taken_down");
      if (r && r.gone) fail("looking");
      if (r && r.id !== what.id) fail("have_one");
      const kept = { again, words: said, went: day, feed: feed === undefined || feed === null ? true : !!feed };
      if (r) Object.assign(r, kept, { changed_at: x.now });
      else x.db.reviews.push((r = { id: uuid(), person: me.id, place: spot.id, ...kept, gone: false, down: false, made_at: x.now, changed_at: null }));
      return { ...card(x, r, true), room: true, room_video: true };
    },

    // A photo or video that was just uploaded. Four at most, one of them a video.
    add_media(x, { what } = {}) {
      const me = need(x);
      const { path, w, h, secs } = what || {};
      const poster = text(what && what.poster) || "";
      const r = reviewOf(x, what && what.review);
      if (!r || r.person !== me.id || r.gone) fail("gone");
      // It is in already: the answer got lost on the way and the app asks again.
      if (mediaOf(x, r).some((m) => m.path === path)) return card(x, r, true);
      countAct(x, "media", 12, 60);
      const video = /\.mp4$/.test(path || "");
      const mine = (file) => typeof file === "string" && file.startsWith(`${r.id}/`) && x.db.files[file] && x.db.owners[file] === me.id;
      if (!mine(path) || (video && !(mine(poster) && /\.jpg$/.test(poster)))) fail("no_file");
      if ([path, poster].some((file) => file && x.db.badFiles.includes(x.db.files[file]))) fail("not_this_photo");
      const up = mediaOf(x, r).filter((m) => m.state !== "no");
      if (up.length >= 4) fail("four");
      if (video && up.some((m) => m.kind === "video")) fail("one_video");
      const size = (value, most) => Math.min(most, Math.max(0, Math.round(number(value) || 0)));
      x.db.media.push({ id: uuid(), n: nextId(x), review: r.id, person: me.id, kind: video ? "video" : "photo", path, tag: x.db.files[path], poster: video ? poster : "", poster_tag: video ? x.db.files[poster] : "", w: size(w, 9999), h: size(h, 9999), secs: size(secs, 60), state: "waiting", why: "", made_at: x.now, checked_at: null, checked_by: null });
      return card(x, r, true);
    },

    // The app deletes the files this answers with.
    drop_media(x, { media } = {}) {
      signedIn(x);
      const m = x.db.media.find((m) => m.id === media && m.person === x.me) || fail("gone");
      x.db.media = x.db.media.filter((o) => o !== m);
      return { ...card(x, reviewOf(x, m.review), true), files: [m.path, m.poster].filter(Boolean) };
    },

    drop_review(x, { review } = {}) {
      signedIn(x);
      const r = reviewOf(x, review);
      if (!r || r.person !== x.me) fail("gone");
      const files = mediaOf(x, r).flatMap((m) => [m.path, m.poster]).filter(Boolean);
      forget(x, (o) => o.id === r.id);
      return { files };
    },

    heart(x, { review, yes } = {}) {
      const me = need(x);
      const r = reviewOf(x, review);
      if (!r || r.gone || !mayRead(x, r)) fail("gone");
      const has = x.db.hearts.some((h) => h.review === r.id && h.person === me.id);
      if (yes) {
        countAct(x, "heart", 40, 600);
        if (!has) {
          x.db.hearts.push({ review: r.id, person: me.id, at: x.now });
          tellReview(x, r.person, "heart", r, me.id, String(x.db.hearts.filter((h) => h.review === r.id).length));
        }
      } else x.db.hearts = x.db.hearts.filter((h) => !(h.review === r.id && h.person === me.id));
      return { hearts: x.db.hearts.filter((h) => h.review === r.id).length, hearted: !!yes };
    },

    // Says something below a review. Everybody can read it, so contact details are refused.
    answer(x, { review, words } = {}) {
      const me = need(x);
      const r = reviewOf(x, review);
      if (!r || r.gone || !mayRead(x, r)) fail("gone");
      countAct(x, "answer", 8, 150);
      const said = clean(words, 1, 400);
      // The same words again within a minute: the answer got lost on the way and somebody tapped again.
      if (x.db.answers.some((a) => a.review === r.id && a.person === me.id && a.words === said && a.at > x.now - MINUTE)) return calls.review(x, { id: r.id });
      x.db.answers.push({ id: nextId(x), review: r.id, person: me.id, words: said, careful: hasWord(said, TEST_WORDS.careful), gone: false, down: false, at: x.now });
      tellReview(x, r.person, "answer", r, me.id);
      const others = x.db.answers.filter((a) => a.review === r.id && ![me.id, r.person].includes(a.person) && !a.gone && a.at > x.now - 14 * DAY).map((a) => a.person);
      for (const id of new Set(others)) tellReview(x, id, "answer_too", r, me.id);
      return calls.review(x, { id: r.id });
    },

    // Takes back something I wrote, or something below my own review.
    drop_answer(x, { answer } = {}) {
      signedIn(x);
      const a = x.db.answers.find((a) => String(a.id) === String(answer)) || fail("gone");
      const r = reviewOf(x, a.review);
      if (![a.person, r.person].includes(x.me)) fail("gone");
      x.db.answers = x.db.answers.filter((o) => o !== a);
      if (!x.db.open || !mayRead(x, r)) return { id: r.id, shut: true }; // nothing to show, but the words are gone
      return calls.review(x, { id: r.id });
    },

    // The names of all my files in reviews, for deleting an account completely.
    my_review_files(x) {
      signedIn(x);
      return Object.keys(x.db.files).filter((path) => x.db.owners[path] === x.me);
    },

    // Reviews for a letter that says "the second photo in Diego's review of the taco spot": by the name of the spot, the
    // first name of the writer or their email address. A row without an id was taken down and then deleted.
    desk_reviews(x, { name } = {}) {
      needMod(x);
      const plain = (words) => words.toLowerCase().replaceAll("’", "'");
      const want = plain((text(name) || "").trim());
      if (want.length < 2) return [];
      const mail = want.includes("@") ? (x.db.users.find((u) => u.email.toLowerCase() === want) || { id: null }).id : "";
      const every = [
        ...x.db.reviews.map((r) => ({ ...r, at: r.made_at })),
        ...x.db.shut.filter((s) => !x.db.reviews.some((r) => r.person === s.person && r.place === s.place)).map((s) => ({ id: null, person: s.person, place: s.place, again: null, words: "", gone: true, down: true, at: s.at })),
      ];
      const fits = (r) => (want.includes("@") ? r.person === mail : plain(personOf(x, r.person).name).startsWith(want) || plain(spotOf(x, r).name).includes(want));
      return every.filter(fits).sort(by((r) => -r.at)).slice(0, 40).map((r) => ({
        id: r.id, at: iso(r.at), again: r.again, words: r.words, gone: r.gone, down: !!r.down, who: face(x, personOf(x, r.person)), place: { id: r.place, name: spotOf(x, r).name },
        media: r.id ? mediaOf(x, r).map((m) => ({ id: m.id, kind: m.kind, path: m.path, poster: m.poster, w: m.w, h: m.h, secs: m.secs, state: m.state })) : [],
      }));
    },
  };

  // Reviews that go, and everything below them.
  function forget(x, goes) {
    const ids = new Set(x.db.reviews.filter(goes).map((r) => r.id));
    x.db.reviews = x.db.reviews.filter((r) => !ids.has(r.id));
    for (const list of ["media", "hearts", "answers", "news"]) x.db[list] = x.db[list].filter((row) => !ids.has(row.review));
  }

  return {
    calls,
    openToAll: ["spots_reviewed", "reviews", "feed", "review"],
    card,
    neverAgain,
    takeOff,
    newMedia,
    filesOf: (x, id) => x.db.media.filter((m) => m.person === id).sort(by((m) => -m.made_at)).map((m) => ({ path: m.path, poster: m.poster, kind: m.kind })),

    // Two people who are apart don't stay in each other's talk: whoever blocks could no longer see what the other one wrote
    // below their review, or take it down, while everybody else goes on reading it.
    partWays(x, one, other) {
      const pair = (a) => [reviewOf(x, a.review).person, a.person];
      x.db.answers = x.db.answers.filter((a) => ![[one, other], [other, one]].some(([p, q]) => pair(a)[0] === p && pair(a)[1] === q));
    },

    // Somebody is gone.
    dropUser(x, id) {
      forget(x, (r) => r.person === id);
      for (const list of ["hearts", "answers", "shut"]) x.db[list] = x.db[list].filter((row) => row.person !== id);
    },

    maySee(x, path) {
      if (x.me && (ownerOf(x, path) === x.me || isMod(x))) return true;
      if (!x.db.open) return false;
      const m = x.db.media.find((m) => (m.path === path || m.poster === path) && m.state === "ok");
      return !!m && !reviewOf(x, m.review).gone && seenBy(x, m.person);
    },

    // What a report is about: [whom, copy], or null for a kind from the first file.
    reported(x, kind, id) {
      if (kind === "review") {
        const r = reviewOf(x, id);
        return r && !r.gone ? [r.person, { ...record(r), spot: spotOf(x, r).name, media: mediaOf(x, r).map((m) => ({ path: m.path, poster: m.poster, kind: m.kind })) }] : [null, {}];
      }
      if (kind === "media") {
        const m = x.db.media.find((m) => m.path === id && (m.state === "ok" || (m.state === "waiting" && isMod(x))));
        return m ? [m.person, { ...record(m), spot: spotOf(x, reviewOf(x, m.review)).name }] : [null, {}];
      }
      if (kind === "answer") {
        const a = x.db.answers.find((a) => String(a.id) === String(id) && !a.gone);
        if (!a) return [null, {}];
        const around = x.db.answers.filter((b) => b.review === a.review && b.id >= a.id - 15 && b.id <= a.id + 5).sort(by((b) => b.id));
        const r = reviewOf(x, a.review);
        // The spot and the review come along: an answer makes no sense without them.
        return [a.person, { ...record(a), spot: spotOf(x, r).name, below: r.words, around: around.map((b) => ({ who: b.person, words: b.words, at: iso(b.at) })) }];
      }
      return null;
    },

    // The worst things are out of sight at once. Of a review that is only its pictures: the words stay, or one reader could
    // make any honest review disappear. With a child in danger all of it goes.
    hide(x, kind, id, why) {
      if (kind === "media") x.db.media.find((m) => m.path === id).state = "waiting";
      if (kind === "answer") x.db.answers.find((a) => String(a.id) === String(id)).gone = true;
      if (kind === "review" && why === "child") reviewOf(x, id).gone = true;
      else if (kind === "review") for (const m of mediaOf(x, reviewOf(x, id))) if (m.state === "ok") m.state = "waiting";
    },

    // True for a report about one of the pictures in this review.
    isPictureOf: (x, report, review) => report.kind === "media" && x.db.media.some((m) => m.review === review && m.path === report.ref),

    // Closing a report: takes down what was reported.
    takeDown(x, r, bad) {
      if (r.kind === "media") dropMedia(x, r.ref, BROKE, bad);
      if (r.kind === "answer") for (const a of x.db.answers) if (String(a.id) === r.ref) Object.assign(a, { gone: true, down: true });
      if (r.kind !== "review") return;
      // Deleted, or deleted and written again, before the desk looked: it is about the same person and the same spot.
      const its = (row) => row.person === r.about && row.place === r.copy.place;
      if (personOf(x, r.about) && !x.db.shut.some(its)) x.db.shut.push({ person: r.about, place: r.copy.place, at: x.now });
      takeDownReview(x, (x.db.reviews.find(its) || {}).id, bad);
    },

    // Only the pictures go, and the words stay.
    dropPictures(x, r, bad) {
      const o = reviewOf(x, r.ref);
      if (!o) return;
      for (const m of mediaOf(x, o)) if (m.state !== "no") dropMedia(x, m.path, BROKE, bad);
      if (!o.down && !childIn(x, r)) o.gone = false;
    },

    // It was fine after all.
    putBack(x, r) {
      if (r.kind === "answer") for (const a of x.db.answers) if (String(a.id) === r.ref && !a.down && !held(x, "answer", r.ref, r.id)) a.gone = false;
      if (r.kind === "review") for (const o of x.db.reviews) if (o.id === r.ref && !o.down && !childIn(x, r)) o.gone = false;
      if (r.kind !== "review" && r.kind !== "media") return;
      for (const m of x.db.media) {
        if ((m.path === r.ref || m.review === r.ref) && m.state === "waiting" && m.checked_at != null && !held(x, "media", m.path, r.id) && !held(x, "review", m.review, r.id)) m.state = "ok";
      }
    },

    // What the desk has to look at.
    desk(x) {
      const used = (path) => x.db.media.find((m) => m.path === path || m.poster === path) || {};
      return {
        media: newMedia(x).sort(by((m) => m.made_at)).slice(0, 60).map((m) => {
          const r = reviewOf(x, m.review);
          return { id: m.id, kind: m.kind, path: m.path, poster: m.poster, secs: m.secs, at: iso(m.made_at), who: faceOf(x, m.person), spot: spotOf(x, r).name, words: r.words };
        }),
        review_files: Object.keys(x.db.files).filter((path) => x.db.owners[path] && !kept(x, path) && (used(path).state === "no" || !reviewOf(x, path.split("/")[0]))).slice(0, 100),
        full: 0,
        biggest: [],
      };
    },

    deskMedia(x, { media, ok, why, for_good } = {}) {
      needMod(x);
      const m = x.db.media.find((m) => m.id === media) || fail("gone");
      if (ok) Object.assign(m, { state: held(x, "media", m.path) || held(x, "review", m.review) ? "waiting" : "ok", why: "", checked_at: x.now, checked_by: x.me });
      else dropMedia(x, m.path, cut(text(why) || "", 120), !!for_good);
    },

    // Takes down a review that a letter is about.
    deskTakeDown(x, { review } = {}) {
      needMod(x);
      const r = reviewOf(x, review) || fail("gone");
      const about = (o) => (o.kind === "review" && o.ref === r.id) || (o.kind === "media" && x.db.media.some((m) => m.review === r.id && m.path === o.ref));
      takeDownReview(x, r.id, false);
      closeReports(x, x.db.reports.filter((o) => o.why !== "child" && about(o)).map((o) => o.id), "take_down");
    },

    // Another look: a review that was taken down comes back without its pictures, or can be written again.
    deskPutBack(x, { who, place } = {}) {
      needMod(x);
      const its = (row) => row.person === who && row.place === place;
      if (!x.db.shut.some(its)) fail("gone");
      x.db.shut = x.db.shut.filter((s) => !its(s));
      const r = x.db.reviews.find(its);
      if (r) Object.assign(r, { gone: false, down: false });
      tell(x, who, "review_back", { review: r ? r.id : null, title: x.db.places.find((s) => s.id === place).name });
    },
  };
}

/* ---------- the example reviews ---------- */

// `who`, `hearts` and the first of each answer are numbers in the list of example people (practice.js). `days` ago.
const REVIEWS = [
  { spot: "Sample Street Tacos", group: "eat", label: "Taco spot", who: 0, days: 0.3, again: true, words: "Ate standing up next to strangers and left with two new friends. Get the mushroom one with everything on it.", pics: 3, hearts: [1, 4, 5, 6],
    answers: [[1, "Was there a line?"], [0, "Twenty minutes at eight. It goes fast."]] },
  { spot: "Example Records", group: "music", label: "Record store", who: 5, days: 1.2, again: true, words: "Dug around for two hours. The dollar bins by the window are where it's at, and you can listen before you buy.", pics: 1, hearts: [0, 3],
    answers: [[6, "Do they take trades?"]] },
  { spot: "Demo Ice Cream Parlor", group: "sweets", label: "Ice cream shop", who: 2, days: 2.1, again: false, words: "Cute room, long line, small scoop. The purple one is lovely, but I'd go somewhere else on a hot day.", pics: 0, hearts: [6], answers: [] },
  { spot: "Sample Boba Lab", group: "coffee", label: "Bubble tea shop", who: 4, days: 3.4, again: true, words: "Big tables, good light, and nobody rushes you. I read half a book in here.", pics: 2, hearts: [2, 3, 6], answers: [[3, "Is it quiet in the morning?"], [4, "Before eleven you have it to yourself."]] },
  { spot: "Sample Korean BBQ", group: "eat", label: "Korean restaurant", who: 6, days: 4.6, again: true, words: "Came with six people and one big grill. Loud in the best way. Bring a jacket you don't mind smelling like dinner.", pics: 1, hearts: [0, 1, 5], answers: [] },
  { spot: "Example Books & Zines", group: "books", label: "Bookstore", who: 3, days: 6, again: true, words: "They have a chair by the back window. That's the review.", pics: 1, hearts: [4], answers: [] },
  { spot: "Sample Street Tacos", group: "eat", label: "Taco spot", who: 5, days: 8, again: true, words: "One more plate, then one more after that.", pics: 0, hearts: [], answers: [] },
  { spot: "Sample Street Tacos", group: "eat", label: "Taco spot", who: 3, days: 12, again: false, words: "Good food, nowhere to sit. I'm a sitter.", pics: 0, hearts: [1], answers: [] },
];

/**
 * Puts the example reviews in, once. `person(n)`: the id of an example person, or null when they are gone.
 * `spot(row)`: keeps the sample spot and answers with it. `picture(spot, n)`: a drawn picture of a visit.
 */
export function seedReviews(practice, { person, spot, picture, uuid }) {
  const { db } = practice;
  const now = practice.now();
  if (db.reviews.length) return;
  for (const row of REVIEWS) {
    const id = person(row.who);
    if (!id) continue;
    const place = spot(row);
    const made_at = now - row.days * DAY;
    const r = { id: uuid(), person: id, place: place.id, again: row.again, words: row.words, went: null, feed: true, gone: false, down: false, made_at, changed_at: null };
    db.reviews.push(r);
    for (let i = 0; i < row.pics; i++) {
      const path = `${r.id}/${uuid()}.jpg`;
      practice.putPicture(id, picture(place, `${r.words}${i}`), path);
      db.owners[path] = id;
      db.media.push({ id: uuid(), n: (db.last += 1), review: r.id, person: id, kind: "photo", path, tag: db.files[path], poster: "", poster_tag: "", w: 800, h: 600, secs: 0, state: "ok", why: "", made_at: made_at + i, checked_at: made_at, checked_by: null });
    }
    for (const n of row.hearts) if (person(n)) db.hearts.push({ review: r.id, person: person(n), at: made_at });
    row.answers.forEach(([n, words], i) => {
      if (person(n)) db.answers.push({ id: (db.last += 1), review: r.id, person: person(n), words, careful: false, gone: false, down: false, at: made_at + (i + 1) * 1800000 });
    });
  }
}
