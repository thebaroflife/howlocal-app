// The test copy of the backend (supabase start), and people to try it with.
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DB = "supabase_db_howlocal-app";
const run = (cmd, args, input) => execFileSync(cmd, args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"] }).trim();

// Runs SQL as the owner of the database. Only the tests do this; the app can't.
export const sql = (text) => run("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-f", "-"], text);

// The keys of the copy on this computer. They open nothing else.
function keys() {
  const env = run("docker", ["exec", "supabase_kong_howlocal-app", "cat", "/home/kong/kong.yml"]);
  const found = (name) => (env.match(new RegExp(`${name}_[A-Za-z0-9_-]+`)) || [])[0];
  return { open: found("sb_publishable"), secret: found("sb_secret") };
}

export const URL_ = "http://127.0.0.1:15421";
export const { open: KEY, secret: SECRET } = keys();

export async function call(path, { method = "POST", body, token, key = KEY, headers = {}, raw } = {}) {
  const res = await fetch(URL_ + path, {
    method,
    headers: { apikey: key, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(raw ? {} : { "Content-Type": "application/json" }), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

// Somebody who is signed in. `rpc` answers with the data, or with { error } when it was refused.
export class Someone {
  constructor(session, email) {
    Object.assign(this, { token: session.access_token, id: session.user.id, email });
  }
  async rpc(name, args = {}) {
    const { status, data } = await call(`/rest/v1/rpc/${name}`, { body: args, token: this.token });
    if (data && data.refused) return { error: data.refused, status }; // a no that stays counted
    return status < 300 ? data : { error: (data && data.message) || `http ${status}`, status };
  }
  // The way the app does it: a file without these headers isn't taken on.
  upload(path, bytes, type = "image/jpeg", where = "people") {
    return call(`/storage/v1/object/${where}/${path}`, { token: this.token, raw: bytes, headers: { "Content-Type": type, "cache-control": "private, max-age=86400", "x-upsert": "false" } });
  }
  // Whether this person can open a file right now.
  async sees(path, where = "people") {
    return (await call(`/storage/v1/object/authenticated/${where}/${path}`, { method: "GET", token: this.token })).status === 200;
  }
}

let made = 0;
export async function signUp(email = `someone${Date.now()}x${++made}@example.test`) {
  await call("/auth/v1/admin/users", { key: SECRET, body: { email, email_confirm: true } });
  const link = await call("/auth/v1/admin/generate_link", { key: SECRET, body: { type: "magiclink", email } });
  const otp = link.data.email_otp || (link.data.properties && link.data.properties.email_otp);
  const done = await call("/auth/v1/verify", { body: { type: "email", email, token: otp } });
  if (!done.data || !done.data.access_token) throw new Error(`could not sign in ${email}: ${JSON.stringify(done.data || link.data).slice(0, 200)}`);
  return new Someone(done.data, email);
}

export async function member(name, more = {}) {
  const who = await signUp(more.email);
  const { email, ...profile } = more;
  const made = await who.rpc("save_profile", { profile: { name, town: "Los Angeles", face: "f02", born: "1990-05-05", rules: true, ...profile } });
  if (made.error) throw new Error(`${name}: ${made.error}`);
  return who;
}

// The app's listings, served from this computer: the test copy can't reach the internet.
export async function serveListings(port = 15480) {
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, "http://x").pathname;
      if (!/^\/data\/places\/-?\d+\/-?\d+\.json$/.test(path)) throw new Error("no");
      const body = await readFile(join(root, path));
      res.writeHead(200, { "Content-Type": "application/json" }).end(body);
    } catch {
      res.writeHead(404).end("no");
    }
  });
  await new Promise((done) => server.listen(port, "0.0.0.0", done));
  const gate = run("docker", ["network", "inspect", "supabase_network_howlocal-app", "--format", "{{(index .IPAM.Config 0).Gateway}}"]);
  sql(`update hl.settings set value = 'http://${gate}:${port}/data/places' where key = 'listings';`);
  return server;
}

export const wipe = () => sql("delete from auth.users; truncate hl.places cascade; delete from hl.reports; delete from hl.acts; delete from hl.barred; delete from hl.letters; delete from hl.bad_files; update hl.settings set value='yes' where key='open';");
// The files of earlier runs. Only the file storage itself may delete them, so this asks it to.
export async function wipeFiles() {
  for (const bucket of ["people", "reviews"]) {
    const names = sql(`select name from storage.objects where bucket_id = '${bucket}'`).split("\n").filter(Boolean);
    for (let i = 0; i < names.length; i += 100) await call(`/storage/v1/object/${bucket}`, { method: "DELETE", key: SECRET, token: SECRET, body: { prefixes: names.slice(i, i + 100) } });
  }
}
export const mod = (who) => sql(`insert into hl.moderators values ('${who.id}') on conflict do nothing;`);
// Some hours from now, at a time of day when people meet.
export function soon(days = 2, hour = 12) {
  const day = new Date(Date.now() + days * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const off = new Date(`${day}T12:00:00Z`).toLocaleString("en-US", { timeZone: "America/Los_Angeles", timeZoneName: "longOffset" }).match(/GMT([+-]\d\d:\d\d)/)[1];
  return `${day}T${String(hour).padStart(2, "0")}:00:00${off}`;
}
// The smallest real JPEG there is.
export const JPG = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=", "base64");
