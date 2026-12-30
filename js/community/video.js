// Makes a video from the phone small enough to send: 20 seconds at most, 960 pixels on its long side, and nothing in
// it but picture and sound. The place it was filmed at stays on the phone. Needs vendor/mediabunny (loaded only when
// somebody picks a video).
import { CloudError } from "./errors.js";

export const MAX_SECS = 20;
const LONG_SIDE = 960;
const PICTURE_BITS = 1_250_000; // a second: about 3.4 MB for 20 seconds with its sound
const SOUND_BITS = 96_000;

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
export function sizeFor(w, h) {
  const scale = Math.min(1, LONG_SIDE / Math.max(w, h));
  return [even(w * scale), even(h * scale)];
}

/** Answers { blob, poster, w, h, secs, cut }: an MP4, a still from it, and whether the end was left out. `stop` is an
 *  AbortSignal: somebody took the video away before it was ready. */
export async function shrinkVideo(file, { onProgress = () => {}, stop = null, codecs = ["avc"], lib = () => import("../../vendor/mediabunny/mediabunny.js") } = {}) {
  let m;
  try {
    m = await lib();
  } catch {
    throw new CloudError("offline");
  }
  const input = new m.Input({ source: new m.BlobSource(file), formats: [m.MP4, m.QTFF, m.WEBM, m.MATROSKA] });
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);
    if (!track) throw new CloudError("video");
    const whole = await input.computeDuration();
    const secs = Math.min(whole, MAX_SECS);
    if (!(secs >= 1)) throw new CloudError("video_short");
    const [w, h] = sizeFor(await track.getDisplayWidth?.() ?? track.displayWidth, await track.getDisplayHeight?.() ?? track.displayHeight);
    let codec = null;
    for (const c of codecs) codec ||= (await m.canEncodeVideo(c, { width: w, height: h })) ? c : null;
    if (!codec) throw new CloudError("video_phone");
    const aac = await m.canEncodeAudio("aac").catch(() => false);
    const output = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: "in-memory" }), target: new m.BufferTarget() });
    const work = await m.Conversion.init({
      input,
      output,
      tracks: "primary",
      showWarnings: false,
      trim: { start: 0, end: secs },
      video: { width: w, height: h, fit: "contain", codec, bitrate: PICTURE_BITS, frameRate: 30, keyFrameInterval: 2, forceTranscode: true, allowTransformationMetadata: false },
      audio: aac ? { codec: "aac", bitrate: SOUND_BITS, numberOfChannels: 2, forceTranscode: true } : {},
      tags: {},
    });
    if (!work.isValid || !work.utilizedTracks.some((t) => t.type === "video")) throw new CloudError("video_phone");
    work.onProgress = onProgress;
    if (stop) stop.addEventListener("abort", () => work.cancel(), { once: true });
    if (stop && stop.aborted) throw new CloudError("video");
    await work.execute();
    const blob = new Blob([output.target.buffer], { type: "video/mp4" });
    return { blob, poster: await still(blob, w, h), w, h, secs: Math.round(secs), cut: whole > MAX_SECS + 0.5 };
  } catch (err) {
    if (err instanceof CloudError) throw err;
    if (!(stop && stop.aborted)) console.error(err);
    throw new CloudError("video");
  } finally {
    input.dispose?.();
  }
}

// The picture people see before they tap play: a moment after the start, when the camera has settled.
async function still(blob, w, h) {
  const url = URL.createObjectURL(blob);
  const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: url });
  try {
    await new Promise((done, fail) => {
      video.onloadeddata = done;
      video.onerror = () => fail(new CloudError("video"));
      setTimeout(() => fail(new CloudError("video")), 12000);
      video.load();
    });
    await new Promise((done) => {
      video.onseeked = done;
      setTimeout(done, 3000);
      video.currentTime = Math.min(0.6, video.duration / 2);
    });
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    canvas.getContext("2d").drawImage(video, 0, 0, w, h);
    const jpg = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.78));
    if (!jpg) throw new CloudError("video");
    return jpg;
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
  }
}
