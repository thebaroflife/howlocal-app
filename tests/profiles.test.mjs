// Hand-checked profiles (data/profiles.json): what the app shows from them, and that the file
// that ships is sound.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import {
  setProfiles,
  loadProfiles,
  profileFor,
  nameOf,
  heroPhoto,
  photoCredit,
  orderLabel,
  addressOf,
  hoursOf,
  hoursOnDay,
  hoursNote,
  sourceName,
  checkedDate,
} from "../js/profiles.js";
import { checkProfiles, lineProblem, usedPhotos, LICENSE_MORE, LICENSE_OK } from "../scripts/profiles.mjs";

const at = (path) => new URL(`../${path}`, import.meta.url);
const shipped = JSON.parse(readFileSync(at("data/profiles.json"), "utf8"));

const noodles = {
  name: "Paper Moon Noodels",
  title: "Paper Moon Noodles",
  at: [34.05, -118.25],
  known: "Hand-pulled noodles",
  order: ["Beef noodle soup", "Cucumber salad"],
  facts: ["Open since 1988", "Cash only"],
  since: 1988,
  hours: "Mo-Su 11:00-21:00",
  hoursFrom: "papermoon.example",
  addr: "12 Moon Street, Los Angeles",
  photo: {
    src: "assets/places/paper-moon.jpg",
    credit: "A. Photographer",
    license: "CC BY 4.0",
    page: "https://commons.wikimedia.org/wiki/File:Paper_Moon.jpg",
    changes: "cropped, resized",
    pos: "50% 30%",
  },
  sources: ["https://www.papermoon.example/menu", "https://commons.wikimedia.org/wiki/File:Paper_Moon.jpg"],
  checked: "2026-12-29",
};
const fixture = { v: 1, places: { n7: noodles, n8: { name: "Plain Books", at: [34.06, -118.24], known: "Used paperbacks", sources: ["https://plainbooks.example/"], checked: "2026-12-01" } } };

test("a profile's checked details win over the listing's, and a plain listing is left alone", () => {
  setProfiles(fixture);
  const listed = { id: "n7", name: "Paper Moon Noodels", kind: "food", addr: "Moon St", hours: "Mo-Fr 10:00-20:00", photo: { url: "https://upload.example/a.jpg", credit: "Someone", license: "CC0" } };
  const profile = profileFor(listed);
  assert.equal(profile.known, "Hand-pulled noodles");
  assert.equal(nameOf(listed), "Paper Moon Noodles", "the checked spelling is shown");
  assert.equal(addressOf(listed), "12 Moon Street, Los Angeles");
  assert.equal(hoursOf(listed), "Mo-Su 11:00-21:00");
  assert.deepEqual(heroPhoto(listed), {
    url: "assets/places/paper-moon.jpg",
    credit: "A. Photographer",
    license: "CC BY 4.0",
    page: "https://commons.wikimedia.org/wiki/File:Paper_Moon.jpg",
    changes: "cropped, resized",
    pos: "50% 30%",
    shows: "",
    picked: true,
  });

  const books = { id: "n8", name: "Plain Books", kind: "shop", addr: "5 Page Ave", hours: "", photo: { url: "https://upload.example/b.jpg", credit: "Reader", license: "CC BY-SA 4.0" } };
  assert.equal(nameOf(books), "Plain Books");
  assert.equal(addressOf(books), "5 Page Ave", "no checked address: the listing's is shown");
  assert.equal(hoursOf(books), "");
  assert.equal(heroPhoto(books).url, "https://upload.example/b.jpg", "no checked photo: the listing's is shown");
  assert.equal(heroPhoto(books).page, "");

  const plain = { id: "n9", name: "No Profile Cafe", kind: "food", addr: "1 Main St", hours: "24/7" };
  assert.equal(profileFor(plain), null);
  assert.equal(nameOf(plain), "No Profile Cafe");
  assert.equal(addressOf(plain), "1 Main St");
  assert.equal(hoursOf(plain), "24/7");
  assert.equal(heroPhoto(plain), null);
  assert.equal(profileFor(null), null);
  assert.equal(nameOf(null), "");
});

test("a profile stays with the business it was checked for, not with the map id", () => {
  setProfiles(fixture);
  // The monthly refresh can hand the same map id to a new tenant. Its listing gets none of the old facts.
  const tenant = { id: "n7", name: "New Tenant Tacos", kind: "food", addr: "12 Moon St", hours: "Mo-Su 09:00-17:00", photo: { url: "https://upload.example/t.jpg", credit: "Walker", license: "CC0" } };
  assert.equal(profileFor(tenant), null);
  assert.equal(nameOf(tenant), "New Tenant Tacos");
  assert.equal(addressOf(tenant), "12 Moon St");
  assert.equal(hoursOf(tenant), "Mo-Su 09:00-17:00");
  assert.equal(heroPhoto(tenant).url, "https://upload.example/t.jpg");
  assert.equal(profileFor({ id: "n7" }), null, "a listing with no name matches nothing");
});

test("a card can tell which hours apply today", () => {
  const MON = 0, TUE = 1, WED = 2, FRI = 4, SAT = 5, SUN = 6;
  const chez = "Mo 17:30-24:00; Tu-Th 14:00-24:00; Fr-Sa 14:00-02:00; Su 14:00-24:00";
  assert.equal(hoursOnDay(chez, MON), "17:30-24:00");
  assert.equal(hoursOnDay(chez, WED), "14:00-24:00");
  assert.equal(hoursOnDay(chez, SAT), "14:00-02:00");
  assert.equal(hoursOnDay(chez, SUN), "14:00-24:00");
  const pub = "Mo 16:00-01:00; Tu-We off; Th-Sa 16:00-01:00; Su 13:00-01:00";
  assert.equal(hoursOnDay(pub, TUE), "off", "a day marked closed");
  assert.equal(hoursOnDay(pub, FRI), "16:00-01:00");
  assert.equal(hoursOnDay("Th-Fr 11:00-02:00; Sa-We 18:00-02:00", MON), "18:00-02:00", "a range can run over the end of the week");
  assert.equal(hoursOnDay("Th-Fr 11:00-02:00; Sa-We 18:00-02:00", FRI), "11:00-02:00");
  assert.equal(hoursOnDay("Mo,We,Fr 09:00-12:00, 13:00-17:00; Sa closed", WED), "09:00-12:00, 13:00-17:00", "day lists and split days");
  assert.equal(hoursOnDay("Mo,We,Fr 09:00-12:00, 13:00-17:00; Sa closed", SAT), "off");
  assert.equal(hoursOnDay("Mo-Su 09:00-17:00; Su off", SUN), "off", "a later rule for the same day wins");
  assert.equal(hoursOnDay("Mo-Su 11:00-21:00; Fr 11:00-22:00", FRI), "11:00-22:00", "a later rule that overlaps is a correction");
  assert.equal(hoursOnDay("Mo-Su off; Fr 10:00-12:00", FRI), "10:00-12:00");
  // Lunch and dinner written as two rules: showing either one alone would be wrong.
  const koon = "Mo-Fr 11:00-15:00; Mo-Th 16:30-21:00; Fr 16:30-22:00; Sa 12:00-22:00; Su 12:00-21:00";
  assert.equal(hoursOnDay(koon, MON), "", "two sittings as two rules: not sure, so nothing is claimed");
  assert.equal(hoursOnDay(koon, FRI), "");
  assert.equal(hoursOnDay(koon, SAT), "12:00-22:00", "a day with one rule is still clear");
  const scopa = "Mo-Su 17:00-01:00; Sa-Su 11:00-15:00";
  assert.equal(hoursOnDay(scopa, SAT), "", "brunch added as a second rule");
  assert.equal(hoursOnDay(scopa, TUE), "17:00-01:00");
  assert.equal(hoursOnDay("Mo-Su 18:00-02:00; Sa 20:00-03:00", SAT), "20:00-03:00", "times past midnight are compared as they run");
  assert.equal(hoursOnDay("Mo-Su 18:00-02:00; Sa 08:00-11:00", SAT), "", "a morning sitting beside a late one: not sure");
  // Nothing is claimed when the hours do not clearly say.
  assert.equal(hoursOnDay("Mo-Fr 09:00-17:00; Sa 10:00-14:00", SUN), "", "a day no rule names is not called closed");
  assert.equal(hoursOnDay("Mo-Su 11:00-20:00", TUE), "", "one rule for the week is shown as it is");
  assert.equal(hoursOnDay("24/7", TUE), "");
  assert.equal(hoursOnDay("Mo-Fr 09:00-17:00; PH off", TUE), "", "anything unusual is left alone");
  assert.equal(hoursOnDay("Mo-Fr 09:00-17:00; Sa sunrise-sunset", TUE), "");
  assert.equal(hoursOnDay("", TUE), "");
  assert.equal(hoursOnDay(null, TUE), "");
  assert.equal(hoursOnDay(chez, 7), "");
  assert.equal(hoursOnDay(chez, undefined), "");
});

test("credits, labels, source names and dates read the way the app shows them", () => {
  setProfiles(fixture);
  const photo = heroPhoto({ id: "n7", name: "Paper Moon Noodels" });
  assert.equal(photoCredit(photo), "Photo: A. Photographer, CC BY 4.0");
  assert.equal(photoCredit(photo, { full: true }), "Photo: A. Photographer, CC BY 4.0 (cropped, resized)");
  assert.equal(photoCredit({ url: "u", credit: "Reader", license: "CC0" }, { full: true }), "Photo: Reader, CC0");
  assert.equal(photoCredit({ url: "u", credit: "HowLocal", license: "" }), "Photo: HowLocal", "HowLocal's own photo");
  assert.equal(orderLabel({ kind: "food" }), "What to order");
  assert.equal(orderLabel({ kind: "shop" }), "What to look for");
  assert.equal(sourceName("https://www.papermoon.example/menu?x=1"), "papermoon.example");
  assert.equal(sourceName("https://commons.wikimedia.org/wiki/File:Paper_Moon.jpg"), "its sign, in the photo");
  assert.equal(sourceName("not a link"), "");
  assert.equal(checkedDate("2026-12-29"), "Dec 29, 2026");
  assert.equal(checkedDate("2026-01-05"), "Jan 5, 2026");
  assert.equal(checkedDate("soon"), "");
  assert.equal(hoursNote(noodles), "From papermoon.example. Hours change, so call ahead.", "checked hours say where they were read");
  assert.equal(hoursNote({ hours: "24/7" }), "From its own website. Hours change, so call ahead.");
  assert.equal(hoursNote({ hours: "24/7", hoursFrom: "<b>x</b>" }), "From its own website. Hours change, so call ahead.", "only a site name is ever shown");
  assert.equal(hoursNote({ known: "Books" }), "", "no checked hours, no note");
  assert.equal(hoursNote(null), "");
});

test("profiles load once, and a failed load leaves plain listings until it works", async () => {
  setProfiles({ places: {} });
  let calls = 0;
  const down = async () => {
    calls += 1;
    throw new Error("offline");
  };
  assert.equal(await loadProfiles(down), 0, "a failed load is not an error for the app");
  assert.equal(profileFor({ id: "n7", name: "Paper Moon Noodels" }), null);
  const up = async (path) => {
    calls += 1;
    assert.equal(path, "data/profiles.json");
    return fixture;
  };
  assert.equal(await loadProfiles(up), 2, "the next try loads them");
  assert.equal(profileFor({ id: "n7", name: "Paper Moon Noodels" }).title, "Paper Moon Noodles");
  assert.equal(await loadProfiles(down), 2, "once loaded they are not asked for again");
  assert.equal(calls, 2);
});

test("the profile file that ships is sound", () => {
  const problems = checkProfiles(shipped, { hasPhoto: (src) => existsSync(at(src)) });
  assert.deepEqual(problems, []);
  const places = Object.values(shipped.places);
  assert.ok(places.length >= 200, "the profiles are there");
  assert.ok(places.every((p) => p.sources.length && p.checked), "every profile says where its facts came from and when");
  assert.ok(places.filter((p) => p.hours).every((p) => p.hoursFrom), "checked hours name the business's own site they were read from");
});

test("every photo in assets/places is used, credited and openly licensed", () => {
  const used = usedPhotos(shipped);
  const files = readdirSync(at("assets/places")).map((name) => `assets/places/${name}`);
  assert.deepEqual(files.filter((file) => !used.has(file)), [], "no photo ships without a profile and a credit");
  for (const p of Object.values(shipped.places)) {
    for (const [i, photo] of [p.photo, ...(p.photos || [])].entries()) {
      if (!photo || photo.own) continue;
      assert.match(photo.license, i ? LICENSE_MORE : LICENSE_OK, `${p.name}: ${photo.license}`);
      assert.match(photo.page, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, `${p.name} links to where the photo came from`);
      assert.ok(photo.credit, `${p.name} names the photographer`);
      assert.doesNotMatch(photo.credit, /^(wikimedia|commons|unknown)/i, `${p.name}: a credit names a person`);
      if (i) assert.ok(photo.shows, `${p.name}: an extra photo says what it shows`);
    }
  }
});

test("the checker catches a profile that breaks the rules", () => {
  const broken = (change) => checkProfiles({ places: { n7: { ...noodles, ...change } } }, { hasPhoto: () => true, today: "2026-12-30" });
  assert.deepEqual(broken({}), [], "the good one passes");
  assert.match(broken({ photo: { ...noodles.photo, license: "All rights reserved" } })[0], /license is not one the README allows/);
  assert.match(broken({ photo: { ...noodles.photo, page: "https://www.yelp.com/biz_photos/x" } })[0], /Wikimedia Commons page/);
  assert.match(broken({ photo: { ...noodles.photo, src: "https://example.com/x.jpg" } })[0], /not a \.jpg in assets\/places/);
  const mine = { src: "assets/places/paper-moon.jpg", credit: "HowLocal", own: true };
  assert.deepEqual(broken({ photo: mine }), [], "HowLocal's own photo needs no license, only a credit");
  assert.match(broken({ photo: { ...mine, license: "CC BY 4.0" } })[0], /carries no license or source page/);
  assert.match(broken({ photo: { ...mine, credit: "A friend" } })[0], /credited to HowLocal/);
  assert.match(broken({ photo: { ...noodles.photo, credit: "Wikimedia Commons" } })[0], /credit names nobody/);
  assert.match(broken({ photo: { ...noodles.photo, page: "https://commons.wikimedia.org/wiki/File:" } })[0], /Wikimedia Commons page/, "the link names one file");
  // Ratings, rankings and boasts: the app claims none.
  const RATINGS = ["Rated 4.8 stars by diners", "Rated 4.8/5 on Yelp", "\u2605\u2605\u2605\u2605\u2605 on Google", "Five-star reviews", "The top-rated noodle shop in town", "No. 103 on a Cheap Eats list", "#1 in the city", "Voted No. 1 taco", "No. 1 burger", "Number one burger", "Top 10 burger list", "A top-10 pizza", "9.5/10 on Infatuation", "Zagat 26 points", "Award-winning pies"];
  for (const line of RATINGS) {
    assert.match(broken({ facts: [line] })[0], /reads like a rating or a ranking/, line);
  }
  const BOASTS = ["The best noodles in town", "World-famous noodles", "A popular order", "Its well-known red salsa", "A local favorite", "Locals\u2019 choice", "Loved by locals", "Renowned pie", "Acclaimed ramen", "A hidden gem"];
  for (const line of BOASTS) {
    assert.match(broken({ facts: [line] })[0], /boast nobody can check/, line);
  }
  const HONEST = ["Its awning reads \u201CHollywood's oldest Italian restaurant\u201D", "Its sign says \u201CFamous birthday cakes\u201D", "One Michelin star", "One star in the Michelin Guide", "Home of the #19", "L.A. Historic-Cultural Monument No. 255", "A 2026 James Beard Award semifinalist", "2020 James Beard Award, Best Chef: California", "A James Beard Best New Restaurant finalist in 2023", "21 and over only", "Open since 1947", "Texas donuts under a giant rooftop donut"];
  for (const line of HONEST) {
    assert.deepEqual(broken({ facts: [line] }), [], `a plain, checkable line passes: ${line}`);
    assert.equal(lineProblem(line), "");
  }
  // The name shown is read the same way as every other line.
  assert.match(broken({ title: "Best Tacos #1" })[0], /boast nobody can check|rating or a ranking/);
  assert.match(broken({ known: "Voted the best pie" })[0], /rating or a ranking/);
  assert.ok(broken({ sources: [] }).some((line) => /at least one source link/.test(line)));
  assert.match(broken({ checked: "2027-01-15" })[0], /date it was checked/);
  assert.match(broken({ checked: "2026-02-31" })[0], /date it was checked/, "not a real day");
  assert.match(broken({ hours: "every day, late" })[0], /hours are not written/);
  assert.match(broken({ hours: "Mo-Su 25:99-88:00" })[0], /hours are not written/, "not real clock times");
  assert.deepEqual(broken({ hours: "Fr-Sa 14:00-24:00; Su 14:00-02:00" }), [], "closing at midnight or after is fine");
  // Hours only ever come from the business's own website, and say so.
  const { hoursFrom, ...noSite } = noodles;
  assert.match(checkProfiles({ places: { n7: noSite } }, { today: "2026-12-30" })[0], /hours need "hoursFrom"/);
  assert.match(broken({ hoursFrom: "yelp.com" })[0], /own website, not yelp\.com/);
  assert.match(broken({ hoursFrom: "othersite.example" })[0], /sources do not include the page on othersite\.example/);
  const { hours, ...noHours } = noodles;
  assert.match(checkProfiles({ places: { n7: noHours } }, { today: "2026-12-30" })[0], /only for a profile with hours/);
  assert.match(broken({ at: [40.7, -74] })[0], /not a spot in California/);
  assert.match(broken({ rating: 4.8 })[0], /field the app does not know: rating/);
  assert.match(checkProfiles({ places: { n7: noodles } }, { hasPhoto: () => false })[0], /photo file is missing/);
  assert.deepEqual(checkProfiles({ places: { n9: { name: "Empty", at: [34, -118], sources: ["https://x.example/"], checked: "2026-12-01" } } }, { today: "2026-12-30" }), ["Empty (n9): adds nothing to the listing"]);
});

test("extra photos keep to the strictest licenses, and each says what it shows", () => {
  const one = { src: "assets/places/one.jpg", credit: "A. Photographer", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:One.jpg", changes: "resized" };
  const more = (n, change = {}) => ({ src: `assets/places/more-${n}.jpg`, credit: "A. Photographer", license: "CC BY 2.0", page: `https://commons.wikimedia.org/wiki/File:More_${n}.jpg`, changes: "cropped, resized", shows: "A seat at the bar", ...change });
  const check = (profile) => checkProfiles({ v: 1, places: { n7: { name: "Paper Moon", at: [34, -118], sources: ["https://news.example/"], checked: "2026-12-01", ...profile } } }, { today: "2026-12-29" }).join(" | ");
  assert.equal(check({ photo: one, photos: [more(1), more(2), more(3)] }), "");
  assert.match(check({ photo: one, photos: [more(1, { license: "CC BY-SA 4.0" })] }), /license is not one the README allows/, "share-alike is for the first photo only");
  assert.match(check({ photo: one, photos: [more(1, { shows: undefined })] }), /says what it shows|few plain words/);
  assert.match(check({ photo: one, photos: [more(1, { shows: "The best burger in town" })] }), /few plain words/, "no boasts under a photo either");
  assert.match(check({ photo: one, photos: [1, 2, 3, 4].map((n) => more(n)) }), /1 to 3 more pictures/);
  assert.match(check({ photo: one, photos: [] }), /1 to 3 more pictures/);
  assert.match(check({ photos: [more(1)] }), /no first one/);
  assert.match(check({ photo: one, photos: [more(1), more(1)] }), /same photo twice/);
});
