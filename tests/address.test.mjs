// howlocal.oyom.ai: Cloudflare puts every push to main there (wrangler.jsonc). A wrong line in these files would show
// up on the live address and nowhere else, so they are checked here.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../cloudflare/worker.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(root, f), "utf8");
const lines = (f) => read(f).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

test("it is put at howlocal.oyom.ai and at no other address", () => {
  const w = JSON.parse(read("wrangler.jsonc").replace(/^\s*\/\/.*$/gm, ""));
  assert.equal(w.name, "howlocal-app", "Cloudflare looks for the project under this name");
  assert.deepEqual(w.routes, [{ pattern: "howlocal.oyom.ai", custom_domain: true }], "a deploy takes over any address written here, oyom.ai too");
  assert.equal(w.route, undefined);
  assert.equal(w.env, undefined);
  assert.equal(w.workers_dev, false);
  assert.deepEqual(w.assets, { directory: ".", binding: "ASSETS", html_handling: "none", not_found_handling: "none" });
  assert.ok(existsSync(join(root, w.main)));
});

test("everything the app opens is public there, and the rest of the repository isn't", () => {
  const list = lines(".assetsignore");
  assert.equal(list[0], "/*", "nothing is public unless it is named");
  const open = new Set(list.filter((l) => l.startsWith("!/")).map((l) => l.slice(2)));
  const shell = [...read("sw.js").match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
  for (const file of [...shell, "sw.js"]) {
    const top = file.includes("/") ? file.split("/")[0] + "/" : file.endsWith(".html") ? "*.html" : file;
    assert.ok(open.has(top), `${file} is missing on howlocal.oyom.ai: add ${top} to .assetsignore`);
  }
  assert.deepEqual([...open].sort(), ["*.html", "assets/", "css/", "data/", "js/", "manifest.webmanifest", "sw.js", "vendor/"]);
  assert.ok(readdirSync(root).filter((f) => f.endsWith(".html")).length >= 5);
});

test("the front door opens the app, a wrong name says so", async () => {
  const asked = [];
  const env = { ASSETS: { fetch: async (r) => (asked.push(r.url), new Response("the app")) } };
  const at = (path) => worker.fetch(new Request("https://howlocal.oyom.ai" + path), env);
  assert.equal(await (await at("/?try=1")).text(), "the app");
  assert.deepEqual(asked, ["https://howlocal.oyom.ai/index.html?try=1"]);
  assert.equal((await at("/privacy")).status, 404);
  assert.equal(asked.length, 1);
});

test("a mail app may use the fonts and pictures", () => {
  const blocks = read("_headers").split(/^(?=\/)/m).filter((b) => b.startsWith("/"));
  const assets = blocks.find((b) => b.startsWith("/assets/*"));
  assert.match(assets, /^ {2}Access-Control-Allow-Origin: \*$/m);
  assert.doesNotMatch(read("_headers"), /X-Frame-Options|frame-ancestors/i, "oyom.ai/howlocal shows the app in a frame");
});

test("Cloudflare sends the pages as they are, and links people share lead to this address", () => {
  const pages = read("_headers").split(/^(?=\/)/m).find((b) => b.startsWith("/*.html"));
  assert.match(pages, /^ {2}Cache-Control: public, max-age=0, must-revalidate, no-transform$/m, "without no-transform Cloudflare adds its own visitor counter, and the privacy page says there is none");
  for (const line of ['<link rel="canonical" href="https://howlocal.oyom.ai/">', 'property="og:url" content="https://howlocal.oyom.ai/"', 'property="og:image" content="https://howlocal.oyom.ai/assets/share.jpg"']) assert.ok(read("index.html").includes(line), line);
  assert.match(read("privacy.html"), /<strong>Cloudflare and GitHub<\/strong> host the app/);
});
