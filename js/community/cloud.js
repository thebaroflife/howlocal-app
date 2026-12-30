// The line to HowLocal's backend (a Supabase project): signing in with a code from an email, the functions in
// supabase/migrations, and the photo files. Written by hand with fetch, so the app needs no outside code.
// js/community/practice.js has the same methods and works without any backend.
import { CloudError } from "./errors.js";

const KEY = "hl.account"; // the sign-in, kept on this phone only
const EARLY_MS = 60000; // a sign-in is renewed this long before it runs out
const PATIENCE_MS = 15000;
const AT_HAND = 160; // photos kept in memory, so that going back to a screen doesn't load them again

// Gives up after a while. Older iPhones don't have AbortSignal.timeout.
export function patience(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
}

const isMail = (text) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text);

export class Cloud {
  #url;
  #key;
  #storage;
  #fetch;
  #now;
  #heard = new Set();
  #photos = new Map(); // "people/<path>" -> a promise of its address on this phone, the last used one last
  #renewing = null;

  constructor({ url = "", key = "", digits = 0, storage, fetcher = (...args) => fetch(...args), now = Date.now } = {}) {
    this.digits = digits; // how long the code in the email is, 0 when that isn't known
    this.#url = url.replace(/\/+$/, "");
    this.#key = key;
    this.#storage = storage;
    this.#fetch = fetcher;
    this.#now = now;
  }

  practice = false;

  // False until the app knows its backend: then the Meetups tab stays hidden.
  get on() {
    return !!(this.#url && this.#key);
  }

  get #account() {
    const kept = this.#storage.get(KEY);
    return kept && kept.token && kept.refresh && kept.id ? kept : null;
  }

  get session() {
    const kept = this.#account;
    return kept ? { id: kept.id, email: kept.email } : null;
  }

  onChange(fn) {
    this.#heard.add(fn);
    return () => this.#heard.delete(fn);
  }

  #changed() {
    for (const fn of this.#heard) fn();
  }

  /* ---- signing in ---- */

  async sendCode(email) {
    const mail = String(email || "").trim();
    if (!isMail(mail)) throw new CloudError("email");
    await this.#ask("/auth/v1/otp", { method: "POST", body: { email: mail, create_user: true } });
  }

  async checkCode(email, code) {
    const token = String(code || "").replace(/\D/g, "");
    if (token.length < 6) throw new CloudError("code");
    const got = await this.#ask("/auth/v1/verify", { method: "POST", body: { type: "email", email: String(email).trim(), token } });
    if (!this.#keep(got)) throw new CloudError("server");
    this.#changed();
  }

  // `gone` is for an account that was just deleted: then there is nothing left to sign out of.
  async signOut({ gone = false } = {}) {
    const kept = this.#account;
    this.#forget();
    if (!kept || gone) return;
    try {
      await this.#ask("/auth/v1/logout?scope=local", { method: "POST", token: kept.token });
    } catch {
      /* it is gone from this phone either way */
    }
  }

  #keep(got) {
    if (!got || !got.access_token || !got.refresh_token || !got.user) return false;
    this.#storage.set(KEY, {
      token: got.access_token,
      refresh: got.refresh_token,
      until: got.expires_at ? got.expires_at * 1000 : this.#now() + (got.expires_in || 3600) * 1000,
      id: got.user.id,
      email: got.user.email || "",
    });
    return true;
  }

  #forget() {
    for (const kept of this.#photos.keys()) this.#letGo(kept);
    if (!this.#storage.get(KEY)) return;
    this.#storage.remove(KEY);
    this.#changed();
  }

  // A sign-in that still works, renewed when it is about to run out. "" when nobody is signed in.
  async #token({ renew = false } = {}) {
    const kept = this.#account;
    if (!kept) return "";
    if (!renew && kept.until - this.#now() > EARLY_MS) return kept.token;
    // Once at a time: the old sign-in can be traded in only once, also with the app open in two tabs.
    this.#renewing ||= this.#renew(kept).finally(() => {
      this.#renewing = null;
    });
    return this.#renewing;
  }

  async #renew(old) {
    const work = async () => {
      const kept = this.#account;
      if (!kept) return "";
      if (kept.token !== old.token && kept.until - this.#now() > EARLY_MS) return kept.token; // the other tab did it
      try {
        const got = await this.#ask("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: kept.refresh } });
        if (this.#keep(got)) return got.access_token;
        throw new CloudError("server");
      } catch (err) {
        if (err.status === 400 || err.status === 401 || err.status === 403) {
          this.#forget(); // signed out somewhere else, or the account is gone
          return "";
        }
        throw err;
      }
    };
    const locks = globalThis.navigator && navigator.locks;
    return locks ? locks.request("hl.account", work) : work();
  }

  /* ---- asking ---- */

  // Calls one of the functions in the database. Throws a CloudError with the function's own code.
  async rpc(name, args = {}) {
    const path = `/rest/v1/rpc/${name}`;
    const token = await this.#token();
    let got;
    try {
      got = await this.#ask(path, { method: "POST", body: args, token });
    } catch (err) {
      if (err.status !== 401 || !token) throw err;
      const fresh = await this.#token({ renew: true });
      if (!fresh) throw new CloudError("sign_in");
      got = await this.#ask(path, { method: "POST", body: args, token: fresh });
    }
    if (got && got.refused) throw new CloudError(got.refused); // a no that the backend wanted to count
    return got;
  }

  async #ask(path, { method = "GET", body, token = "", type = "application/json", more = {} } = {}) {
    let res;
    try {
      res = await this.#fetch(`${this.#url}${path}`, {
        method,
        headers: { apikey: this.#key, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": type }), ...more },
        body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
        cache: "no-store",
        signal: patience(type === "application/json" ? PATIENCE_MS : PATIENCE_MS * 4),
      });
    } catch {
      throw new CloudError("offline");
    }
    const text = await res.text().catch(() => "");
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* not an answer of ours */
    }
    if (res.ok) return data;
    const err = new CloudError(codeOf(res.status, data));
    err.status = res.status;
    throw err;
  }

  /* ---- files: "people" has the photos on profiles, "reviews" the photos and videos in reviews ---- */

  // Puts a photo in this person's own folder, or a file of a review in the folder of that review, and answers with its
  // path. add_photo() or add_media() then says what it is.
  async upload(blob, where = "people", review = "") {
    const token = await this.#token();
    const kept = this.#account;
    if (!token || !kept) throw new CloudError("sign_in");
    const video = blob.type === "video/mp4";
    const path = `${where === "reviews" ? review : kept.id}/${newId()}.${video ? "mp4" : "jpg"}`;
    await this.#ask(`/storage/v1/object/${where}/${path}`, { method: "POST", body: blob, type: video ? "video/mp4" : "image/jpeg", token, more: { "x-upsert": "false", "cache-control": "private, max-age=86400" } });
    return path;
  }

  async dropFiles(paths, where = "people") {
    if (!paths.length) return;
    const token = await this.#token();
    if (!token) throw new CloudError("sign_in");
    for (const path of paths) this.#letGo(`${where}/${path}`);
    await this.#ask(`/storage/v1/object/${where}`, { method: "DELETE", body: { prefixes: paths }, token });
  }

  // Every photo in this person's folder, for deleting an account completely. my_review_files() has the ones in reviews.
  async myFiles() {
    const token = await this.#token();
    const kept = this.#account;
    if (!token || !kept) return [];
    const list = await this.#ask("/storage/v1/object/list/people", { method: "POST", body: { prefix: `${kept.id}/`, limit: 100, offset: 0 }, token });
    return (Array.isArray(list) ? list : []).filter((file) => file && file.name && file.id).map((file) => `${kept.id}/${file.name}`);
  }

  // A photo or video as an address that works on this phone only, or "" when this person may not see it. The backend
  // looks at every single request, so nothing goes on working after a block or after a photo came down. Pictures in
  // reviews are for everybody, also without signing in.
  photo(path, where = "people") {
    const name = `${where}/${path}`;
    const at = this.#photos.get(name) || this.#load(name, where).catch(() => "").then((url) => {
      if (!url) this.#photos.delete(name);
      return url;
    });
    this.#photos.delete(name);
    this.#photos.set(name, at);
    if (this.#photos.size > AT_HAND) this.#letGo(this.#photos.keys().next().value);
    return at;
  }

  async #load(name, where) {
    const token = await this.#token();
    if (!token && where === "people") return "";
    const res = await this.#fetch(`${this.#url}/storage/v1/object/authenticated/${name}`, {
      headers: { apikey: this.#key, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: patience(PATIENCE_MS * 4),
    });
    if (!res.ok) return "";
    const file = await res.blob();
    // What it is comes from its name, not from what the file says about itself.
    return URL.createObjectURL(new Blob([file], { type: name.endsWith(".mp4") ? "video/mp4" : "image/jpeg" }));
  }

  #letGo(name) {
    const at = this.#photos.get(name);
    this.#photos.delete(name);
    if (at) at.then((url) => url && URL.revokeObjectURL(url));
  }
}

// A name for a new file. Older iPhones don't have crypto.randomUUID.
function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-4$3-a$4-$5");
}

// The app's own codes come as the message ("full"). Everything else is boiled down to a few of them.
function codeOf(status, data) {
  const message = String((data && (data.message || data.msg)) || "");
  const code = String((data && (data.error_code || data.code)) || "");
  if (data && data.code === "P0001" && /^[a-z_]{2,24}$/.test(message)) return message;
  if (/over_email_send_rate_limit|over_request_rate_limit/.test(code)) return "codes_wait";
  if (/otp_expired|otp_disabled|invalid_credentials/.test(code)) return "code";
  if (/validation_failed|email_address_invalid/.test(code)) return "email";
  if (/email_address_not_authorized|email_provider_disabled|signup_disabled/.test(code) || /error sending/i.test(message)) return "no_mail";
  if (status === 429) return "slow_down";
  if (status === 401) return "sign_in";
  if (status === 413) return "photo";
  return "server";
}
