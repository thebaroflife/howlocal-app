// Turns the posts in social/posts.json into ready-to-upload TikTok videos.
//   node social/render.mjs                 every post
//   node social/render.mjs pasadena-burgers one post
// Writes social/out/<id>.mp4 (1080x1920, 30 fps, 12 s, H.264 with the HowLocal voice on its sound
// track and nothing else, so TikTok's own music can be added on top), social/out/<id>-fb.mp4 (the
// same video with HowLocal's own music bed low under the voice, for Facebook: Jeremy via Muse,
// Nov 27), social/out/<id>-cover.png, and social/out/captions.md. Places used are added to
// social/used.json so they aren't picked again too soon.
// The voice (Jeremy, Nov 23) says the area right away and asks for comments mid-video: a 1 vs 1 or
// list post ends on a spoken choice, "<A> or <B>? Drop your zip." (Jeremy via Muse, Nov 27), every
// other post asks "What neighborhood should we do next?". It's free and runs here (social/voice.py).
// HOWLOCAL_VOICE=off renders the old silent track instead; only for when the voice can't be
// installed, and say so in the batch note.
import puppeteer from "puppeteer-core";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../scripts/serve.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(here, "out");
mkdirSync(out, { recursive: true });

const FPS = 30;
const SECONDS = 12;
const PORT = 8131;
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const VOICE = process.env.HOWLOCAL_VOICE !== "off";
const PYTHON = process.env.HOWLOCAL_PYTHON || "python3";
// When the voice speaks: the hook from the first frames, said by 5 s, then the comment ask in the
// middle of the video, done by 11 s so the last second (the loop back to the opening) is quiet.
const INTRO_AT = 0.1;
const INTRO_BY = 5;
const NEXT = "What neighborhood should we do next?";
const ASK_AT = 6;
const ASK_BY = 11;

const posts = JSON.parse(readFileSync(join(here, "posts.json"), "utf8"));
const only = process.argv.slice(2);
const todo = only.length ? posts.filter((p) => only.includes(p.id)) : posts;
if (!todo.length) throw new Error(`No post called ${only.join(", ")}`);

// Photos and logos: every one must say where it came from.
//   { "name": "philippe-storefront" }                        openly licensed, from social/media/credits.json
//   { "file": "private/x.jpg", "kind": "own" }               shot by the HowLocal account owner
//   { "file": "private/x.jpg", "kind": "business", "credit": "Martino's Bakery" }   sent by the business
// Logos only come from the business itself: { "file": "private/x-logo.png", "kind": "business" }.
// social/private/ stays out of the public repo: those pictures were shared for HowLocal's posts only.
const creditsFile = join(here, "media", "credits.json");
const credits = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, "utf8")) : {};
function resolvePicture(pic, what, problems) {
  if (!pic) return null;
  if (pic.name) {
    const c = credits[pic.name];
    if (!c) return problems.push(`${what} "${pic.name}" hasn't been fetched yet (social/photos.json)`), null;
    return { file: `media/${pic.name}.jpg`, kind: "cc", credit: c.credit, license: c.license };
  }
  if (!["own", "business"].includes(pic.kind)) return problems.push(`${what}: say whose it is (kind "own" or "business")`), null;
  if (pic.kind === "business" && what === "photo" && !pic.credit) problems.push(`${what}: a business photo needs a credit`);
  if (!existsSync(join(here, pic.file))) return problems.push(`${what}: ${pic.file} is missing`), null;
  return pic;
}

// Short checks so a post never goes out with a missing fact or a hook that runs off the screen.
for (const p of todo) {
  const problems = [];
  for (const pl of p.places || []) {
    pl.photo = resolvePicture(pl.photo, "photo", problems);
    if (pl.logo && pl.logo.kind !== "business") problems.push(`logo for ${pl.name}: logos only come from the business`);
    pl.logo = resolvePicture(pl.logo, "logo", problems);
  }
  // One photo that shows the places side by side, for the opener (template.html, "openerPhoto").
  if (p.openerPhoto) p.openerPhoto = resolvePicture(p.openerPhoto, "opener photo", problems);
  if (!["versus", "spotlight", "list", "guess"].includes(p.format)) problems.push(`unknown format ${p.format}`);
  // Guess the spot only works with a real photo of the place: a map would give the answer away.
  if (p.format === "guess" && (p.places?.length !== 1 || !p.places[0].photo || p.places[0].photo.kind === "map")) problems.push("a guess post needs exactly one place with a real photo");
  if (p.format === "guess" && p.hook.join(" ").toLowerCase().includes(p.places[0].name.toLowerCase())) problems.push("a guess post's hook gives the name away");
  // Content reset (Dec 5): frame 1 is a real photo of the place, never a map card, a title card or a
  // logo (template.html's opener). A post with no real photo isn't made.
  if (p.format !== "guess" && !p.openerPhoto && !(p.places || []).some((pl) => pl.photo && ["cc", "own", "business"].includes(pl.photo.kind))) problems.push("frame 1 must be a real photo of the place (content reset, Dec 5): add a free Commons or Mapillary photo, or one Jeremy shot, or drop the post");
  if (!p.places?.length || p.places.some((pl) => !pl.name || !pl.street || !pl.city)) problems.push("a place is missing its name or address");
  if (!p.sources?.length) problems.push("no sources: every fact must be checked on the web first");
  if (p.hook.some((line) => line.length > 24)) problems.push("a hook line is longer than 24 characters");
  if ((p.caption + p.hashtags.join(" ")).length > 2000) problems.push("caption too long");
  // Jeremy's paragraph rule (Nov 27): anything longer than a one-liner is split into short paragraphs.
  const paragraphs = p.caption.split(/\n\s*\n/);
  if (p.caption.length > 120 && paragraphs.length < 2) problems.push("the caption is one block: split it into paragraphs with a blank line between them (README, Paragraphs)");
  if (paragraphs.some((text) => text.length > 320)) problems.push("a caption paragraph is longer than 320 characters: split it");
  if (p.say !== undefined && (typeof p.say !== "string" || !p.say.trim())) problems.push('"say" must be the sentence the voice opens with');
  if (p.ask !== undefined && (typeof p.ask !== "string" || !p.ask.trim())) problems.push('"ask" must be the sentence the voice closes with');
  if (problems.length) throw new Error(`${p.id}: ${problems.join("; ")}`);
}

// The voice's first sentence: the post's own "say" when it has one, otherwise the hook read out
// ("San Pedro pizza: pick one" -> "San Pedro pizza. Pick one."). It must name the neighborhood or
// city. A "Must-try on <street>" hook gets the city added; a series post should set "say".
function sayLine(post) {
  if (post.say) return post.say.trim();
  const place = post.places[0];
  if (post.series) return `${place.city}. How local are you to this?`;
  let line = post.hook.join(" ").replace(/:\s*/g, ". ").replace(/\s+/g, " ").trim();
  if (post.format === "spotlight" && !line.toLowerCase().includes(place.city.toLowerCase())) line += `, in ${place.city}`;
  line = line.replace(/([.?!]) ([a-z])/g, (_, mark, c) => `${mark} ${c.toUpperCase()}`);
  return /[.?!]$/.test(line) ? line : `${line}.`;
}

// The voice's closing ask: the post's own "ask" when it has one. A pick-one (1 vs 1 or list) ends on
// a choice between the places on screen plus "Drop your zip": a choice gets more comments than an
// open question. A spotlight or series post asks for the next neighborhood.
function askLine(post) {
  if (post.ask) return post.ask.trim();
  if (post.format === "spotlight") return NEXT;
  if (post.format === "guess") return `It's ${post.places[0].name}! Did you get it? Drop your zip.`;
  const names = post.places.map((pl) => pl.name);
  return `${names.length > 2 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names.join(" or ")}? Drop your zip.`;
}

const voiceDir = join(out, "voice");
if (VOICE) {
  mkdirSync(voiceDir, { recursive: true });
  const jobs = todo.map((p) => ({
    id: p.id,
    seconds: SECONDS,
    lines: [
      { text: sayLine(p), at: INTRO_AT, by: INTRO_BY },
      { text: askLine(p), at: ASK_AT, by: ASK_BY },
    ],
  }));
  writeFileSync(join(voiceDir, "lines.json"), JSON.stringify(jobs, null, 2));
  console.log("Voice:");
  const code = await new Promise((resolve) => spawn(PYTHON, [join(here, "voice.py"), join(voiceDir, "lines.json")], { stdio: "inherit" }).on("close", resolve).on("error", () => resolve(-1)));
  if (code !== 0) {
    throw new Error("The voice couldn't be made (see above). Install it with: pip install --break-system-packages kokoro-onnx==0.6.1 . Only if that can't work: HOWLOCAL_VOICE=off node social/render.mjs ... (silent videos; say so in the batch note).");
  }
}

function encoder(file, voice) {
  // The voice is mono: copy it to both sides at full level (a plain upmix would make it 3 dB quieter).
  const sound = voice ? ["-i", voice, "-filter:a", "pan=stereo|c0=c0|c1=c0"] : ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"];
  const ff = spawn(
    "ffmpeg",
    [
      "-y", "-loglevel", "error",
      "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
      ...sound,
      "-map", "0:v:0", "-map", "1:a:0",
      "-shortest",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS),
      "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
      "-movflags", "+faststart",
      file,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = new Promise((resolve, reject) => ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)))));
  return { ff, done };
}

// The Facebook copy: the finished video's frames as they are, with the voice + music bed track
// (voice.py's <id>-fb.wav) as its sound. A sound can't be added to a Facebook post at upload.
function withBed(video, sound, file) {
  const ff = spawn(
    "ffmpeg",
    [
      "-y", "-loglevel", "error",
      "-i", video, "-i", sound,
      "-map", "0:v:0", "-map", "1:a:0",
      "-c:v", "copy",
      "-filter:a", "pan=stereo|c0=c0|c1=c0",
      "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
      "-shortest", "-movflags", "+faststart",
      file,
    ],
    { stdio: ["ignore", "inherit", "inherit"] },
  );
  return new Promise((resolve, reject) => ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)))));
}

const server = await startServer({ port: PORT, dir: root });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : []),
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
page.on("pageerror", (err) => {
  throw err;
});
await page.goto(`http://127.0.0.1:${PORT}/social/template.html`, { waitUntil: "networkidle0" });

const usedFile = join(here, "used.json");
const used = existsSync(usedFile) ? JSON.parse(readFileSync(usedFile, "utf8")) : [];
const today = new Date().toISOString().slice(0, 10);

for (const post of todo) {
  const started = Date.now();
  const layout = await page.evaluate((p) => window.build(p), post);
  if (layout.overflow) throw new Error(`${post.id}: the layout runs off the screen`);
  const file = join(out, `${post.id}.mp4`);
  const { ff, done } = encoder(file, VOICE ? join(voiceDir, `${post.id}.wav`) : null);
  for (let i = 0; i < FPS * SECONDS; i++) {
    await page.evaluate((t) => window.seek(t), i / FPS);
    const jpg = await page.screenshot({ type: "jpeg", quality: 92 });
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await done;
  if (VOICE) await withBed(file, join(voiceDir, `${post.id}-fb.wav`), join(out, `${post.id}-fb.mp4`));
  // The cover is frame 0 when the post opens on its real photos (content reset, Dec 5).
  await page.evaluate((t) => window.seek(t), layout.opener ? 0 : 8);
  await page.screenshot({ path: join(out, `${post.id}-cover.png`) });
  for (const pl of post.places) {
    if (!used.some((u) => u.osm === pl.osm && u.post === post.id)) used.push({ osm: pl.osm, name: pl.name, post: post.id, date: today });
  }
  console.log(`${post.id}.mp4${VOICE ? ` + ${post.id}-fb.mp4` : ""}  ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

writeFileSync(usedFile, `${JSON.stringify(used, null, 2)}\n`);

const captions = todo
  .map((p, i) => `## ${i + 1}. ${p.id}.mp4\n\n${p.caption}\n\n${p.hashtags.join(" ")}\n\nChecked: ${p.sources.join(" , ")}\n`)
  .join("\n");
const soundNote = VOICE
  ? "add a sound from TikTok's library, and keep the video's own sound turned up: it carries the HowLocal voice"
  : "add a sound from TikTok's library";
const facebook = VOICE ? " On Facebook, post the -fb copy (same caption): its music is already in it." : "";
writeFileSync(join(out, "captions.md"), `# HowLocal TikTok posts\n\nUpload each video, paste its caption, ${soundNote}.${facebook}\n\n${captions}`);

await browser.close();
server.close();
