// The four pages next to the app (privacy, house rules, terms, the letter box) and what the letter box sends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isOn } from "../js/community/open.js";
import { KINDS, TICKS, buildLetter, kindFrom, missing, send, sentence } from "../js/community/write.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = ["privacy.html", "rules.html", "terms.html", "write.html"];
const read = (file) => readFileSync(join(root, file), "utf8");
const count = (text, what) => (text.match(what) || []).length;
const words = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

for (const page of PAGES) {
  test(`${page}: title, viewport, one h1, the date`, () => {
    const html = read(page);
    assert.match(html, /<title>[^<]+ \| HowLocal<\/title>/);
    assert.match(html, /<meta name="viewport" content="width=device-width/);
    assert.equal(count(html, /<h1[\s>]/g), 1);
    assert.match(words(html), /In short/);
    assert.match(words(html), /December 30, 2026/);
  });

  test(`${page}: plain words, no em dash, no exclamation mark`, () => {
    const text = words(read(page));
    assert.doesNotMatch(text, /\u2014|&mdash;|&#8212;/);
    assert.doesNotMatch(text, /!/);
  });

  test(`${page}: every local link, file and jump mark exists`, () => {
    const html = read(page);
    const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]).filter((to) => !/^https:/.test(to));
    assert.ok(links.length > 8);
    for (const link of links) {
      const [path, mark] = link.split("#");
      const file = path.split("?")[0] || page;
      assert.ok(existsSync(join(root, file)), `${link} is missing`);
      // #meetups is a screen inside the app, not a place on a page.
      if (mark && file !== "index.html") assert.match(read(file), new RegExp(`id="${mark}"`), `${link} goes nowhere`);
      const kind = /\?kind=(\w+)/.exec(path);
      if (kind) assert.ok(KINDS[kind[1]], `${link} asks for a letter that isn't there`);
    }
    for (const other of PAGES) assert.ok(links.includes(other), `no link to ${other}`);
    assert.ok(links.includes("index.html#meetups"));
  });

  test(`${page}: a script only where it is needed`, () => {
    const scripts = [...read(page).matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(scripts, page === "write.html" ? ["js/community/write.js"] : []);
    assert.equal(count(read(page), /<script/g), scripts.length);
  });
}

test("the stylesheet has no em dash and only files that exist", () => {
  const css = read("css/pages.css");
  assert.doesNotMatch(css, /\u2014/);
  for (const [, file] of css.matchAll(/url\("?([^")]+)/g)) assert.ok(file.startsWith("data:") || existsSync(join(root, "css", file)));
});

test("write.html offers exactly the kinds of letter the script knows, and the ticks in the same words", () => {
  const html = read("write.html");
  assert.deepEqual([...html.matchAll(/name="kind" value="(\w+)"/g)].map((m) => m[1]), Object.keys(KINDS));
  for (const [name, text] of Object.entries(TICKS)) assert.match(html, new RegExp(`name="${name}"> <span>${text}</span>`));
});

const full = { where: " Sam's profile ", words: " a photo of me at the beach ", name: " Ana Diaz ", reach: " ana@example.com ", mine: "on", no_yes: "on" };

test("a letter about a private photo has both ticks, the place and the signature", () => {
  assert.equal(missing("private", full), null);
  assert.deepEqual(buildLetter("private", full), {
    kind: "private",
    name: "Ana Diaz",
    reach: "ana@example.com",
    words: "Ticked: This shows me, or somebody I speak for.\nTicked: I did not agree to it being shared.\nWhere: Sam's profile\na photo of me at the beach",
  });
});

test("the other letters carry only what was asked for", () => {
  const whereAndWords = "Where: Sam's profile\na photo of me at the beach";
  for (const [kind, text] of [["child", whereAndWords], ["copyright", whereAndWords], ["appeal", "a photo of me at the beach"], ["question", "a photo of me at the beach"]]) {
    assert.equal(missing(kind, full), null);
    assert.deepEqual(buildLetter(kind, full), { kind, name: "Ana Diaz", reach: "ana@example.com", words: text });
  }
});

test("what is missing is named, field by field", () => {
  const without = (kind, ...keys) => missing(kind, { ...full, ...Object.fromEntries(keys.map((key) => [key, ""])) })?.field;
  assert.equal(missing("", full).field, "kind");
  assert.equal(missing("toString", full).field, "kind");
  assert.equal(without("private", "where"), "where");
  assert.equal(without("private", "words"), "words");
  assert.equal(without("private", "mine"), "ticks");
  assert.equal(without("private", "no_yes"), "ticks");
  assert.equal(without("private", "name"), "name");
  assert.equal(without("private", "reach"), "reach");
  assert.equal(without("copyright", "name"), "name");
  assert.equal(without("child", "where", "name", "reach"), undefined); // nothing stands in the way of this one
  assert.equal(without("question", "name"), undefined);
  assert.equal(without("question", "reach"), "reach");
  assert.equal(without("appeal", "reach"), "reach");
});

test("the longest letter fits: the server cuts after 2,000 characters", () => {
  const html = read("write.html");
  const most = (id) => Number(new RegExp(`id="${id}"[^>]*maxlength="(\\d+)"`).exec(html)[1]);
  const letter = buildLetter("private", { ...full, where: "w".repeat(most("where")), words: "x".repeat(most("words")) });
  assert.ok(letter.words.length <= 2000);
  assert.ok(most("name") <= 80);
  assert.ok(most("reach") <= 120);
});

test("the address can pick the kind, and nothing else", () => {
  assert.equal(kindFrom("?kind=private"), "private");
  assert.equal(kindFrom("?a=1&kind=child"), "child");
  for (const odd of ["", "?kind=", "?kind=toString", "?kind=nonsense"]) assert.equal(kindFrom(odd), "");
});

test("the letter box is closed until Meetups has an address", () => {
  for (const none of [null, {}, { url: "", key: "" }, { url: "", key: "k" }]) for (const early of [false, true]) assert.equal(isOn(none, early), false);
  assert.equal(isOn({ url: "https://x.test", key: "k" }), true);
  assert.equal(isOn({ url: "https://x.test", key: "k", open: false }), false);
  assert.equal(isOn({ url: "https://x.test", key: "k", open: false }, true), true, "a phone with an early look");
});

const community = { url: "https://x.test", key: "public-key" };
const answer = (ok, body) => async () => ({ ok, json: async () => body });

test("a letter is posted the way the desk expects it, and gives a case number", async () => {
  let asked;
  const letter = buildLetter("question", full);
  const number = await send(letter, { community, post: async (url, options) => ((asked = { url, ...options }), { ok: true, json: async () => ({ case: 41 }) }) });
  assert.equal(number, 41);
  assert.equal(asked.url, "https://x.test/rest/v1/rpc/write_to_desk");
  assert.equal(asked.method, "POST");
  assert.deepEqual(asked.headers, { apikey: "public-key", "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(asked.body), { letter });
});

test("a refusal, a broken answer and a lost connection each get their own code", async () => {
  const code = (post) => send({}, { community, post }).then(() => "sent", (err) => err.message);
  assert.equal(await code(answer(false, { message: "slow_down" })), "slow_down");
  assert.equal(await code(answer(false, {})), "other");
  assert.equal(await code(async () => ({ ok: false, json: async () => JSON.parse("<html>") })), "other");
  assert.equal(await code(answer(true, null)), "lost");
  assert.equal(await code(async () => { throw new TypeError("offline"); }), "lost");
});

test("every refusal of the desk has a friendly sentence", () => {
  const sql = read("supabase/migrations/20261230110000_meetups.sql");
  const from = sql.indexOf("create function public.write_to_desk");
  const codes = [...sql.slice(from, sql.indexOf("end $$;", from)).matchAll(/hl\.fail\('(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(codes.length >= 5);
  for (const code of codes) assert.notEqual(sentence(code), sentence("something new"), `no sentence for ${code}`);
  assert.equal(sentence("constructor"), sentence("something new"));
});
