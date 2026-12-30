// Photos somebody adds, of themselves or to a review. Each one is drawn again on the phone as a smaller JPEG before it
// goes anywhere: that leaves behind everything hidden in the file, like where and when it was taken.
import { CloudError } from "./errors.js";

export const MAX_PHOTOS = 3;
const LONG = 1080; // the longest side, in pixels
const SHORTEST = 240; // smaller than this looks bad in the circle
const MOST_BYTES = 1400000; // the backend takes 1.5 MB

async function open(file) {
  if (globalThis.createImageBitmap) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* some phones can't open their own photo format this way: try it as a picture */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new CloudError("photo");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

// The size a picture gets: never bigger than it was.
export function fit(width, height, long = LONG) {
  const by = Math.min(1, long / Math.max(width, height));
  return [Math.max(1, Math.round(width * by)), Math.max(1, Math.round(height * by))];
}

export async function shrink(file) {
  if (!file || (file.type && !/^image\//.test(file.type))) throw new CloudError("photo");
  const picture = await open(file);
  const wide = picture.width || picture.naturalWidth;
  const high = picture.height || picture.naturalHeight;
  if (!wide || !high) throw new CloudError("photo");
  if (Math.min(wide, high) < SHORTEST) throw new CloudError("small");
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = fit(wide, high);
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff"; // behind a see-through picture
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  if (picture.close) picture.close();
  for (const quality of [0.86, 0.72, 0.55]) {
    const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.type === "image/jpeg" && blob.size <= MOST_BYTES) return blob;
  }
  throw new CloudError("photo");
}
