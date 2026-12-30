// The email with the sign-in code (supabase/templates/code.html). It lives at Supabase, so a mistake here shows up in
// people's mailboxes and nowhere else.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../js/config.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "supabase/templates/code.html"), "utf8");
const SITE = "https://howlocal.oyom.ai/";

test("the code is in the email once, as one run of digits in two groups", () => {
  assert.deepEqual(html.match(/{{.*?}}/g), ["{{ slice .Token 0 4 }}", "{{ slice .Token 4 }}"]);
  const filled = html.replace("{{ slice .Token 0 4 }}", "9192").replace("{{ slice .Token 4 }}", "5200");
  assert.match(filled.slice(filled.indexOf("<body")).replace(/<[^>]+>/g, ""), /\b91925200\b/, "copied and read as one number");
});

test("every picture and font in the email is a file of the live site", () => {
  const files = [...html.matchAll(/https:\/\/howlocal\.oyom\.ai\/([^")\s]+)/g)].map((m) => m[1]);
  assert.doesNotMatch(html, /github\.io/);
  assert.ok(files.length >= 6);
  for (const file of files) assert.ok(existsSync(join(root, file)), file);
  assert.ok(files.filter((f) => f.startsWith("assets/email/")).reduce((sum, f) => sum + statSync(join(root, f)).size, 0) < 400e3, "small enough for a phone on the road");
  for (const src of html.matchAll(/src(?:set)?="([^"]+)"/g)) assert.ok(src[1].startsWith(SITE), src[1]);
});

test("the email works where styles and pictures don't", () => {
  for (const img of html.match(/<img[^>]*>/g)) assert.match(img, /\balt="/, img);
  assert.match(html, /alt="HowLocal"/);
  assert.match(html, /format-detection" content="telephone=no/, "an iPhone takes 8 digits for a phone number");
  assert.match(html, /a\[x-apple-data-detectors\]\{color:inherit!important;text-decoration:none!important/);
  assert.equal(html.match(/content="light only"/g).length, 2, "Gmail's phone apps turn the code white on yellow in dark mode without \"only\"");
  assert.doesNotMatch(html.match(/class="c" style="([^"]+)"/)[1], /nowrap/, "with big text on Android the code goes on two lines, or its end is cut off");
  assert.doesNotMatch(html, /<script|<!--|javascript:/i);
  assert.ok(html.length < 12e3);
});

test("the app knows how long the code is", () => {
  assert.ok(CONFIG.community.digits >= 6 && CONFIG.community.digits <= 10);
});
