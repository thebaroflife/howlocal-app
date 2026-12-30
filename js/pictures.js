// The pictures of a spot, for the card and the details sheet. They are there to show what going is like,
// not just the building or the plate: real photos of the spot first, then a drawn moment of people having
// a good time at that kind of place, what to order as a board, and the map. A spot with no photo starts with
// its drawn storefront. The app always says when something is a drawing. Nothing here is ever taken from a
// review site or a business's own website. (The street outside is in the details only: see streetView in ui.js.)
import { heroPhoto, profileFor, orderLabel } from "./profiles.js";
import { mapsOn } from "./maps.js";

export const MAX_PHOTOS = 4;
const PLENTY = 3; // with this many real photos of a spot, the drawn moment steps aside

// Every openly licensed photo of the spot, the best one first.
export function photosOf(place, profile = profileFor(place)) {
  const hero = heroPhoto(place, profile);
  const more = ((profile && profile.photos) || [])
    .filter((p) => p && p.src)
    .map((p) => ({
      url: p.src,
      credit: p.credit || "",
      license: p.license || "",
      page: /^https:\/\//.test(p.page || "") ? p.page : "",
      changes: p.changes || "",
      pos: p.pos || "",
      shows: p.shows || "",
      picked: true,
    }));
  const seen = new Set();
  return [hero, ...more].filter((p) => p && !seen.has(p.url) && seen.add(p.url)).slice(0, MAX_PHOTOS);
}

/**
 * What there is to look at, in order: [{ kind: "photo" | "drawing" | "moment" | "board" | "map", ... }].
 */
export function picturesOf(place, profile = profileFor(place)) {
  const list = photosOf(place, profile).map((photo) => ({ kind: "photo", photo }));
  const photos = list.length;
  if (!photos) list.push({ kind: "drawing" });
  if (photos < PLENTY) list.push({ kind: "moment" });
  if (profile && profile.order && profile.order.length) list.push({ kind: "board", title: orderLabel(place), items: profile.order });
  if (mapsOn() && !place.sample && Number.isFinite(place.lat)) list.push({ kind: "map" });
  return list;
}
