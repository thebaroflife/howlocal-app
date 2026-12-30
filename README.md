# HowLocal

Swipe through the independent shops and restaurants near you. Right to save a spot, left to pass.

**Live site:** https://howlocal.oyom.ai/ (since Dec 30, 2026; the address before it, https://thebaroflife.github.io/howlocal-app/, stays on)

A simple web app for phones. Swiping needs no account and nothing outside this repo. Reviews with
the Feed, and Meetups, where people plan to meet at a spot, have a small free backend: `docs/community.md` says how they
work and how to switch them on.
Built by OYO, on his own ([oyom.ai](https://oyom.ai/)).

## What it does

- Enter a ZIP code (or use your location) and pick a distance from 1 to 100 miles.
- One business card at a time. **Swipe right** to save it, **swipe left** to pass.
- A passed place never comes back, even after you change ZIP or distance or reopen the app.
- One-step **Undo** for the last swipe.
- **Several pictures per spot:** tap the right side of a card's picture for the next one. They show what it is like to be
  there, not only the building. See "Pictures".
- **Been here:** the flag marks a spot you have visited. It leaves the deck and counts toward **How local are you?**
  (New in town, Getting around, Regular, Local, True local, Local legend).
- **My town:** every saved or visited spot is a storefront on your own street, or a plain list. Address, hours, phone,
  website and directions are one tap away.
- **Reviews and the Feed** (hidden until they open): after "Been here" the app asks how it was. Would you go
  back, a few words, photos and a short video. Reviews are on the card of the spot, and people like and answer them in the
  Feed. No stars. See `docs/community.md`.
- **Meetups** (hidden until the backend is connected): make a small profile with up to three photos of yourself, plan a
  meetup at a spot in the app, 1 on 1 or as a group, or join one. Adults only, public places only, not a dating app.
  See `docs/community.md`.
- **Share a spot:** a link that opens that spot in the app (`?spot=<listing id>&at=<lat>,<lon>`).
- **Today's hours on the card:** when a spot keeps different hours on different days, the card's one hours line is
  today's ("Today 2pm–12am", "Closed today"). The details sheet lists every day. Hours written in an unusual way,
  that do not name today, or that give a day two separate sittings as two rules, are shown as before rather than
  guessed at.
- **Profiles for well-known spots:** a real photo, what the spot is **known for**, what to order, and a checked address
  and hours, with the sources listed. 288 spots so far. See "Profiles".
- **Lists above the deck:** Trending, New Spots, Hidden Gems, Known For and HowLocal Are You? Tap one to swipe only the
  spots on it, nearest first; "All" brings back the main deck where it was. Every card says why it is on the list. See
  "Lists".
- **Best-known spots first.** The deck opens with well-known places nearby (marked "Local highlight", unless a list mark is there already), then mixes them with every other small business until all of them have been shown. See "Which spots lead".
- Independents only: chains are filtered out.
- **The look** comes from the logo's road rug: a town with roads under the cards, a van that drives a block with every
  swipe, day or night by the phone's own clock (`?sky=day` or `?sky=night` shows either). With "reduce motion" on,
  nothing moves.
- Installs to the home screen: "Get the app" walks through it on iPhone and Android, and the
  installed app opens without a connection.
- **Try mode** for other websites: `?try=1` gives 10 free swipes, then asks people to get the app.
  `?get=1` opens the install steps. oyom.ai shows HowLocal this way (`docs/oyom-tab-spec.md`).

## Where it works

**California for now**, the whole state.
A ZIP outside that area is turned away with a message. More regions can be added in
`.github/workflows/refresh-listings.yml`.

## Where the listings come from

The listings ship with the app, as small files in `data/places/`. The app reads only its own files:
nothing is asked of outside servers while someone is swiping.

The files are built from [OpenStreetMap](https://www.openstreetmap.org/copyright), a free map that
volunteers keep up. It has names, types, and often addresses and hours, but **no photos or ratings**,
and some listings are incomplete or out of date. Coverage is strong in the cities and thin in some
outlying areas. The app credits "OpenStreetMap contributors" as the data license requires.

### Maps and photos

- **Street maps** on cards and in details: [OpenFreeMap](https://openfreemap.org) (free, no key), drawn with MapLibre (bundled in `vendor/maplibre/`).
- **Photos on cards:** openly licensed Wikimedia Commons photos linked from the map data (CC0, public domain, CC BY, CC BY-SA), found by the monthly listings build and credited on the card.
- **Profile photos:** hand-picked Wikimedia Commons photos under the same licenses, saved small in `assets/places/`. The card credits the photographer and license; the details sheet also links to the photo's page and says what was changed. See "Profiles".
- **Street view in details:** a recent [Mapillary](https://www.mapillary.com) photo facing the spot (CC BY-SA 4.0, credited with the photographer and year). The "Street photos" job (`.github/workflows/street-photos.yml`, `scripts/street.mjs`) finds them and renews their links on the 1st and 15th, because Mapillary picture links expire after about 30 days. It uses the `MAPILLARY_TOKEN` repository secret. Results live in `data/street/`. Street view photos are not used on cards, since many are road shots rather than storefronts.

### Pictures

A card's pictures, in order (`js/pictures.js`):

1. **Visitors' photos,** up to three: the newest ones from reviews of the spot, each with a first name, once somebody at
   the desk has looked at them (when the backend is connected).
2. **Real photos,** up to four: the profile's `photo` (the one linked from the map data when it has none), then its
   `photos`.
3. **A drawn storefront** when there is no real photo, with the spot's name on the sign (`js/storefront.js`).
4. **A drawn moment:** people enjoying that kind of place: friends around a plate of tacos, a child with a cone, somebody
   digging through the crates (`js/moments.js`, people in `js/people.js`). It is left out when a spot has three or more
   real photos.
5. **What to order,** when the profile says.
6. **The map.** (Street view is in the details only.)

Nobody may be shown the wrong food. When the map says no more than "Restaurant", the name on the sign picks the plate
("Los Portales Taco Shop"), and a kitchen the drawings have no plate for gets a table of dishes to share. The table stands
outside when the map says the spot has outdoor seating. A profile's `scene` overrules all of it.

The drawings are made on the phone from shapes in the code: no picture files, no outside service, no cost, and they work
offline. The same spot always gets the same drawing. Each one is **marked "Drawing"** and shows the kind of place it is,
never a claim about that one. A real photo always goes in front of a drawing.

### How the listings are refreshed

The **Refresh listings** job (GitHub Actions, free for public repos) runs on the 1st of each month,
and whenever the build rules change. It can also be started by hand from the repo's Actions tab.

1. Downloads the California map extract from Geofabrik.
2. `scripts/extract-places.py` pulls out every named shop and food or drink spot.
3. `scripts/build-places.mjs` adds the spots in `data/extra-places.json`, applies the app's own rules,
   drops chains and duplicates, and writes the listing files: one small file per map square about
   1.4 miles tall, plus `index.json`. `scripts/names.mjs` writes the names once more for finding a spot by typing it.
4. Commits `data/places/` and `data/names/` and republishes the site.

### Which spots lead

`data/highlights.json` lists them, written by `scripts/highlights.mjs`. A spot leads when it is on the best-known list with a
source (`social/best-known.json`), has its own Wikidata entry in the map data, or was featured in a HowLocal post
(`social/posts.json`). Theme-park stands don't lead on a Wikidata entry alone. The map data has no ratings or popularity
scores, so the app claims none. Nothing is removed: every
listed small business is still dealt. After adding posts, run `node scripts/highlights.mjs` and commit the result.

### Spots added by hand

Some well-known spots aren't on the map yet. `data/extra-places.json` adds them: each has the map's own tags, the day it
was checked, and a source that shows it is open at that address. Leave out anything the source doesn't say (hours most of
all), and never reuse an `id`. `social/best-known.json` and `social/posts.json` call the first one `extra/1`. Saving the file
to `main` starts a listings refresh (about 30 minutes). If the map gets the spot later, the build keeps one listing.

### Spots that closed or reopened

The build drops places that Overture Maps' open data marks closed, plus the ones in `data/closed-overrides.json`, each
checked by hand with a source. When one opens again, give its entry `"open": true` (with the new source and date): a
person's check beats Overture's list, which can lag by months. Spots added by hand are never dropped by that list.

### Profiles

`data/profiles.json` adds hand-checked details to a listing, by its id: what the spot is **known for**, what to order (in a
shop: what to look for), a few lines that are good to know, a photo, and a checked name, address or hours when the map's
are wrong or missing. The card shows the photo and the Known for line. The details sheet shows all of it, then the day it
was checked and links to the sources. A listing without a profile looks the way it always did.

Rules for a profile:

- **Only what a source says.** Every profile lists its `sources` and the day it was `checked`. No ratings, rankings or
  boasts ("best", "famous", "popular"): the app claims none, and the checker refuses them. A named award or designation
  is a fact and is fine; so is quoting a shop's own sign, in quotation marks ("Its sign reads “Since 1959”").
- **Hours only from the business's own website**, written the way the map writes them (`Mo-Fr 11:00-21:00; Sa off`), with
  `hoursFrom` naming that site (`"hoursFrom": "thetalpa.com"`) and a page on it among the `sources`. The sheet says
  "From thetalpa.com. Hours change, so call ahead."
- **A profile belongs to one business.** It only shows while the listing still has the `name` the profile was checked
  for. When a refresh renames a listing, the profile goes quiet until someone checks it is the same spot.
- **Photos:** HowLocal's own, or a Wikimedia Commons photo that is CC0, public domain, CC BY or CC BY-SA. Never a photo
  from Yelp, Google, Instagram or a business's website. A Commons photo names the photographer (`credit`: a person or
  account, never just "Wikimedia Commons"), the `license`, its Commons `page` and what was changed (`changes`).
  HowLocal's own photo is `{ "src": ..., "credit": "HowLocal", "own": true }`.
- **More pictures:** `photos` holds one to three more, shown after `photo`. Pick the ones that show what it is like to be
  there first (guests at the bar, the dining room, the line at the counter), then the food, then the building. Each one
  has `shows`: a few plain words for what is in it ("A seat at the bar"), with no full stop and no boast. These are CC0,
  public domain or CC BY only. `shows` may be set on `photo` too.
- **Make the copy from the file as Commons serves it, and only crop and resize it.** Never from an edited copy: the
  files in `social/media/` were re-cut for video posts, and some had sky or pavement added, which a credit line cannot
  honestly call "cropped". Each photo's first download is in the repo's history
  (`git show <the commit that added it>:social/media/<name>.jpg`). Then:
  `convert original.jpg -auto-orient -crop <WxH+X+Y> +repage -resize '1200x1200>' -strip -interlace Plane -sampling-factor 4:2:0 -quality 80 assets/places/<name>.jpg`.
  Write exactly what was done in `changes` ("cropped, resized"). Crop out license plates and strangers' faces instead
  of painting over them where the photo allows it; if a face must be softened, say so ("faces softened, resized").
  `pos` (`"50% 30%"`) says which part of the photo stays in view when the card crops it.
- **`scene`** picks the drawing when the listing's own kind would show the wrong thing: the map calls a place known for its
  noodles a coffee shop. It is one of the names in `SCENE_NAMES` (`js/moments.js`); `npm run profiles` lists them when one
  is misspelled.
- `name` is the listing's name as the map has it. `title` is the checked spelling, only when the map's is wrong. `at` is
  where the listing sits.

After editing, run `npm run profiles`. It checks every entry and says when a monthly refresh renamed, moved or dropped a
listing that has a profile (a profile without a listing is simply not shown). Then run the tests and bump the cache name
in `sw.js`, so phones that keep the app offline pick up the change. `CONFIG.profilesPath = ""` turns profiles off.

### Lists

The row above the deck, and the marks on cards and in details, come from the same profiles (`js/tags.js`). A spot is on a
list only for a reason somebody checked. The app counts no visits and has no ratings, so no list is a popularity score:

| List | A spot is on it when its profile has | The card says |
|---|---|---|
| Trending | `news` from the last 90 days: something that happened there | "Reopened on Nov 19, 2026" |
| New Spots | `opened` in the last 12 months | "Opened on Dec 11, 2026" |
| Hidden Gems | `hidden`: where it sits or how you get in | "A diner at the Galpin Ford dealership" |
| Known For | a `known` line | the line itself |
| HowLocal Are You? | `since`, 25 years ago or more | "Since 1947" |

- `news` is `{ "what": "Reopened", "on": "2026-11-19", "from": <one of the sources> }`. `what` is a short phrase with no
  date and no full stop: the app adds the date. `on` and `opened` are a day, or a month (`"2026-11"`) when the day is not
  known. Neither can be in the future.
- **Trending and New Spots end by themselves** when their date gets old. `npm run profiles` lists the ones that have, so
  the news can be replaced and `opened` turned into `since`.
- Never put a spot on a list for being "popular", "loved" or "the best". An award it won is news, on the day it won.
- The row only offers lists with a spot within 100 miles of the search. It is hidden when there are none, and when the
  profiles could not be loaded.

### What counts as a chain

- Anything tagged with a brand in the map data.
- A list of national chain names in `js/categories.js`.
- Any name with **10 or more locations** in the region (`CHAIN_AT` in `scripts/tiles-lib.mjs`),
  except names many unrelated family shops share, like "La Michoacana" or "Donuts".

Small local groups with fewer than 10 locations stay in.

### How the deck is dealt

The app covers the search circle with small cells and works outward from the center, so every place
in range is dealt exactly once. On wide searches it also borrows a few places at a time from random
cells farther out, so a 100-mile search isn't only the closest blocks. Areas that were fully swiped
are skipped for two weeks.

## Run it on your computer

```
npm install
npm run serve        # http://localhost:8080
```

`npm install` is only needed for the tests and build scripts. The app itself is plain files:
open it from any static web host.

To rebuild the listings yourself (needs Python 3 and `pip install osmium`):

```
curl -L -o region.osm.pbf https://download.geofabrik.de/north-america/us/california-latest.osm.pbf
python3 scripts/extract-places.py region.osm.pbf raw-places.jsonl
node scripts/build-places.mjs raw-places.jsonl data/places "California"
```

## Tests

```
npm test             # logic: distance math, filters, never-show-again, undo, listing files, search coverage
npm run test:ui      # drives the app in a phone-size headless Chrome and saves screenshots
npm run test:real    # the same browser, against the real listing files
npm run test:try     # try mode, the install steps, the app inside another site, offline opening
npm run build:preview && npm run test:ui -- preview    # the same browser run on the one-file preview
npm run build:preview && npm run test:meet             # Meetups, every screen, with made-up people
npm run test:trouble                                    # Meetups with a bad connection, a no, a block, a form left halfway
npm run test:feed                                      # Reviews and the Feed, the same way
npm run test:feed:video                                # a video in a review, from picking it to watching it
npm run test:trouble:feed                              # the Feed with a bad connection, another ZIP, somebody new
npm run test:care                                      # reviews with ordinary fingers: an iPhone, Back, a second review
npm run profiles     # checks data/profiles.json and its photos against the listings
```

The backend has its own tests: see `docs/community.md`.

`test:ui` serves a made-up neighborhood in place of the listing files, so its results never change
with the data. Both browser tests need Chrome; set `CHROME_PATH` if it isn't at `/usr/bin/google-chrome`.
To run them against the live site: `SITE_URL=https://howlocal.oyom.ai/ npm run test:ui`
(or `test:real`).

## Files

| Path | What it is |
|---|---|
| `index.html`, `css/app.css` | The page and its styles |
| `js/app.js` | Startup and screen logic |
| `js/deck.js` | The card stack and swipe gestures |
| `js/places.js` | Reading, cleaning and ordering listings |
| `js/find.js`, `scripts/names.mjs` | Finding a spot by its name |
| `js/categories.js` | Which map tags count as a spot, with labels, colors and icons |
| `js/geo.js` | Distance math, the search grid, ZIP lookup |
| `js/tags.js` | The lists above the deck: what puts a spot on one, and the deck a list deals |
| `js/store.js` | Saved, visited and passed spots, and settings (kept on the device) |
| `js/pictures.js` | Which pictures a spot shows, and in what order (see "Pictures") |
| `js/storefront.js`, `js/moments.js`, `js/people.js`, `js/draw.js` | The drawings: storefronts, what it is like there, the people, the shared shapes |
| `js/scene.js`, `assets/town-day.svg`, `assets/town-night.svg` | The town behind the app, day or night, and the van |
| `assets/share.jpg`, `scripts/share-picture.mjs` | The picture people see when somebody shares a HowLocal link, drawn from the app's own town, logo and scenes |
| `wrangler.jsonc`, `cloudflare/`, `.assetsignore`, `_headers` | howlocal.oyom.ai: see "Hosting" |
| `assets/email/`, `scripts/email-art.mjs` | The sign and the street with the driving van in the sign-in email (`supabase/templates/code.html`). The app itself doesn't use them |
| `js/town.js` | The levels of "How local are you?" |
| `js/ui.js` | Cards, details sheet, forms and messages |
| `js/profiles.js`, `data/profiles.json`, `assets/places/` | Hand-checked profiles and their photos (see "Profiles") |
| `scripts/profiles.mjs` | Checks the profiles file |
| `js/config.js` | Settings: where the listings are, default distance, the address of the backend for reviews and Meetups |
| `js/community/`, `css/feed.css`, `css/meetups.css`, `supabase/` | Reviews, the Feed and Meetups: the screens and the backend (see `docs/community.md`) |
| `privacy.html`, `rules.html`, `terms.html`, `write.html`, `css/pages.css` | Privacy, house rules, terms, and the form to write to us |
| `data/places/` | The listings: `index.json` and one file per map square |
| `data/names/` | The same spots with only their names, one file per big square, loaded when somebody searches |
| `data/extra-places.json`, `data/closed-overrides.json` | Spots added by hand, and spots dropped because they closed |
| `data/zips/` | US ZIP code table, split by first digit |
| `preview/config.js`, `data/sample-places.json` | Settings and made-up cards for the preview build |
| `scripts/extract-places.py`, `scripts/build-places.mjs`, `scripts/tiles-lib.mjs` | The listings build |
| `scripts/` (others) | One-time generators (ZIP table, icons, fonts) and the preview build |
| `.github/workflows/refresh-listings.yml` | The monthly listings refresh |
| `js/install.js`, `sw.js` | Install steps, try mode count, offline opening |
| `docs/oyom-tab-spec.md` | How oyom.ai shows HowLocal (built in oyom.ai's own repo) |
| `social/` | TikTok post maker: see `social/README.md` |
| `tests/` | Logic tests and the browser tests |

## Hosting

The app is static, so any static host works. It has two addresses, and every push to `main` goes to both, for $0:

- **howlocal.oyom.ai**, the app's own address (Jeremy, December 30, 2026: HowLocal stays connected to oyom.ai, because OYO
  created it). Cloudflare's free plan serves it from this repo. `wrangler.jsonc` holds the settings, `cloudflare/worker.js`
  answers the front door, `.assetsignore` lists what is public there (a new folder or file at the top that the app needs has
  to be added), `_headers` says how long things may be kept. The name in `routes` decides which address gets this app: it
  must never be anything but `howlocal.oyom.ai`. `tests/address.test.mjs` checks all of it.
- **thebaroflife.github.io/howlocal-app**, GitHub Pages: Settings, Pages, "Deploy from a branch", `main`, `/ (root)`. It
  stays on for good: people have the app on their home screen from there, and saved spots and sign-ins belong to the
  address where they were made.

`npm run build:preview` makes `dist/preview.html`, a single self-contained file with sample
cards, for places that can't load outside data.

## Known limits

- California only, for now. Nationwide later needs a bigger free home for the listing files than GitHub Pages.
- Few real photos yet: Commons photos for a small share of places, street view for about half. No ratings. Free photos
  of small shops are rare, so photos from visitors and owners are the way to fill this in.
- Profiles cover 288 spots, nearly all in the Los Angeles area (238 say what the spot is known for, 111 what to order,
  115 have a photo and 33 of those have more than one, 10 have hours checked on the business's own website).
  Every other listing shows drawings, the map and what the map knows until someone checks it. On a very short screen
  (about 510 px tall or less, a small phone with the browser bars showing) the card leaves the Known for line to the
  details sheet.
- Listings are as fresh as the last monthly refresh, and as complete as the open map is for that area.
- ZIP codes are placed at the middle of their area. For very large ZIPs that can be far from the
  shops; "Use my location" or a wider distance fixes it.
- The address to share is howlocal.oyom.ai. The older one is on GitHub's free hosting, which is meant for prototypes.
- Saved, visited and passed spots live in the browser on one device. Clearing browser data clears them.

## Next steps

- A second open data source to fill in thin areas.
- Photos and ratings from a places service.
- Featured spots and a way for owners to add photos and offers.
- Lists that follow you across devices, for people with an account.
- App Store and Play Store builds by wrapping this web app (Apple $99 a year, Google Play $25 once).
  Fill in `CONFIG.stores` and the "Get the app" screen shows store buttons.

## Credits

- Map data © OpenStreetMap contributors, available under the Open Database License.
  Regional extract by Geofabrik.
- Poppins and Lilita One typefaces, SIL Open Font License (`assets/fonts/Poppins-LICENSE.txt`,
  `assets/fonts/LilitaOne-LICENSE.txt`).
- ZIP code table generated from the `zipcodes` npm package.
