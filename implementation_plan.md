# HowLocal swipe app — implementation plan (v1)

**Status:** Approved and built (2026-11-12).
**Goal:** A simple Tinder-style app that shows independent shops and restaurants near a ZIP code. Swipe right to save, swipe left to hide for good.

---

## Build status (2026-11-12, version 1.1)

- **The app shows real places.** Listings now ship with the app instead of being looked up live (see "Change after the first real test" below).
- **Covers all of California for now:** about 55,800 independent shops and food spots, refreshed on the 1st of each month by a free job in this repository.
- **Tested.** 49 logic tests pass. Phone-size browser runs pass 54 checks with stand-in listings, 13 checks with the real listings, and 46 on the preview build.
- **Preview in Claude:** "HowLocal Swipe Preview", a private page that shows made-up sample cards.
- **Code location:** this repository (`thebaroflife/howlocal-app`). Nothing here touches any other site or repository.
- **Hosting:** GitHub Pages, served from the `main` branch.
- **Ground rules:** spend no money. Later goals: cut running costs, then ship to the Apple and Google app stores.

### Change after the first real test

The first test on a phone showed "Places didn't load". The free public map servers were overloaded, and their usage rules don't allow an app like this to lean on them. Approved fix: **build the listings into the app.**

- A GitHub Actions job (`refresh-listings.yml`) downloads the Southern California OpenStreetMap extract, keeps named shops and food spots, applies the app's own rules, and writes small listing files to `data/places/`.
- The app reads only its own files. No outside server is asked for anything while someone swipes, so there is nothing to overload and nothing to pay for.
- A ZIP outside the covered area is turned away with a message. Other regions can be added to the job later.
- Regional chains: besides brand tags and a list of national names, any name with 10 or more locations in the region is treated as a chain. Shared family-shop names such as "La Michoacana" are kept.
- Wide searches work outward from the center and mix in a few places at a time from random spots farther out.

Other changes from the plan below, made during the build:

- "Hide" is worded as "Pass" in the app.
- The start screen asks only for ZIP and distance. The food and shops filter is in the search-area sheet.
- The Claude preview is one self-contained file made by `scripts/build-preview.mjs` with `preview/config.js`. It carries ZIP codes starting with 9 only.
- Areas a person has fully swiped are remembered for two weeks and skipped, which keeps daily use fast.
- Support files added: `scripts/serve.mjs`, `scripts/setup-assets.mjs`, `scripts/build-icons.py`, `tests/helpers.mjs`, and for the listings `scripts/extract-places.py`, `scripts/build-places.mjs`, `scripts/tiles-lib.mjs`, `tests/real.smoke.mjs`.
- The app credits its maker on the start screen and in About: "Built by OYO, on his own."

Sections 4 and 7 below are the original plan. Where they mention live lookups from the phone or the free map servers, the change above replaces them.

---

## 1. Decisions in this plan

| # | Decision | Why |
|---|---|---|
| 1 | **Web app that installs to the home screen** (not an App Store app yet) | Works on any phone today, no Apple/Google developer accounts, can be wrapped for the stores later |
| 2 | **Listings from OpenStreetMap** (free, open map data) | No account, no API key, no bill. It also tags chains, so the app can show independents only |
| 3 | **No photos or ratings in v1** | Open map data doesn't have them. Cards use category art instead. Paid options are in section 8 |
| 4 | **No accounts.** Saved and hidden lists live on the phone | Keeps v1 basic. Sync across devices comes later |
| 5 | **Code in a new GitHub repo, hosted free on GitHub Pages** | Your GitHub (thebaroflife) is already linked. The app needs its own web address to pull live listings |
| 6 | **A private preview inside Claude with sample cards** | Lets you feel the swipe on your phone right away. Pages inside Claude are sandboxed and cannot load outside listings, so the preview uses clearly labeled sample businesses |

---

## 2. What the user sees

1. **Start** — HowLocal logo, ZIP field, radius slider (1–100 miles, default 5), and a choice of Food & drink, Shops, or Both. "Use my location" as an alternative to typing a ZIP (hosted version only).
2. **Swipe** — one business card at a time. Drag it or tap the ✕ / ♥ buttons. Tap the card for details. One-step **Undo**.
3. **Saved** — the places swiped right, with address, hours, phone, website and a Directions link.
4. **Settings** — change ZIP, radius or categories; reset hidden places (asks first); data credit.

Each card shows: name, type (for example "Thai restaurant" or "Bookstore"), distance, and address, hours and website when the data has them.

---

## 3. Swipe rules

- **Right = save.** Goes to the Saved list and never comes back into the deck.
- **Left = hide.** Never shown again on that phone, even after changing ZIP or radius or reopening the app.
- **Undo** reverses only the most recent swipe.
- Removing a place from Saved hides it too.
- The only way to bring hidden places back is "Reset hidden places" in Settings.
- Each business is tracked by its map-data ID, so the same place is recognized no matter where you search from.

---

## 4. How listings are found

- The ZIP is turned into a map point using a ZIP table bundled with the app (all US ZIPs, no outside service).
- The phone asks the public OpenStreetMap query service for named shops and food spots in small areas: closest first, mixed with random picks across the chosen radius, so a 100-mile setting doesn't only show the nearest few blocks.
- **Included:** restaurants, cafes, bakeries, dessert, bars, and retail shops (clothing, books, gifts, records, plants, toys, bikes and similar).
- **Left out by default:** anything tagged as a chain or brand; gas stations, car repair, banks; vape, tobacco, cannabis and adult shops. Easy to change.
- Results are kept on the phone for a day so repeat visits are fast and light on the free servers.
- Footer credit "© OpenStreetMap contributors" (required by the data license).

---

## 5. Files

Everything is new. Plain HTML, CSS and JavaScript: no framework, no build step, no backend, no API keys.

```
[NEW] index.html                  app shell: start, swipe, saved, settings
[NEW] css/app.css                 HowLocal theme (navy / yellow / white, Poppins), cards, swipe motion
[NEW] js/config.js                data source (live or sample), service addresses, defaults
[NEW] js/app.js                   startup and screen switching
[NEW] js/deck.js                  card stack, drag and tap swipes, undo
[NEW] js/places.js                fetch listings, drop chains, de-duplicate, order batches
[NEW] js/categories.js            map tags -> label, icon, color
[NEW] js/geo.js                   ZIP lookup, distance math, search-area picking
[NEW] js/store.js                 saved list, hidden list, settings, one-day cache
[NEW] js/ui.js                    details sheet, saved list, settings, messages
[NEW] data/zips/0.json ... 9.json ZIP -> coordinates, split by first digit
[NEW] data/sample-places.json     labeled sample cards for the in-Claude preview
[NEW] assets/                     logo.svg plus home-screen icons made from your logo
[NEW] manifest.webmanifest        home-screen install details
[NEW] scripts/build-zips.mjs      one-time generator for the ZIP table
[NEW] tests/*.test.mjs            logic tests
[NEW] tests/ui.smoke.mjs          phone-size browser run with screenshots
[NEW] README.md                   how to run it, host it, and what's next
[NEW] task.md                     build checklist
```

`[MODIFY]` none. `[DELETE]` none.

---

## 6. Testing

- **Logic tests:** a hidden place never reappears (across ZIP changes, radius changes and reloads); a saved place never reappears; undo; chain filter; distance stays inside the radius; no duplicates.
- **Phone-size browser run:** swipe by drag and by button, saved list, settings. Screenshots sent to you.
- **Live listings:** see the first risk below.

---

## 7. Limits and risks

1. **Live listings can't be tested from my workspace.** The map service refuses connections from it, so the first real-data test happens when you open the hosted app on your phone. Error and retry screens are built in, and I'll fix anything that shows up.
2. **Data quality varies.** OpenStreetMap is volunteer-maintained: some places lack hours or addresses, and a few closed businesses may linger.
3. **Free map servers are for prototypes.** Their guidance is roughly 10,000 requests a day, and public-facing apps are expected to move to their own copy of the data. Fine for testing; needs a pre-built data file or a paid source before a real launch.
4. **GitHub's free hosting is for prototypes too.** It needs a public repo on the free plan and isn't meant for running a business. Launch should move to a regular web host on your own domain.
5. **Saves are per phone.** Clearing browser data clears them.

---

## 8. Later (not in v1)

- **Photos and ratings via Google Places.** Needs your Google Cloud account with a card on file. Search calls: 1,000–5,000 free a month depending on detail level, then $32–$40 per 1,000. Photos: 1,000 free a month, then $7 per 1,000. Google has no chain filter.
- **Yelp** is paid only, with plans reported from about $229 a month.
- **Featured spots:** cards for places HowLocal has spotlighted on TikTok, plus a way for owners to add photos and offers. This is the "promote the business" side.
- Accounts and sync, App Store / Play Store wrapper, own domain.

---

## 9. What I need from you

1. **Approval** of this plan.
2. For the live version: an **empty public GitHub repo** (suggested name `howlocal-app`), then its name. I push the code; you switch on Pages in the repo settings. If Claude's GitHub access is limited to selected repos, the new one has to be added to that list.

The preview inside Claude needs nothing from you.

---

## 10. Next phase: oyom.ai tab, download step, TikTok

**Status:** Approved and built 2026-11-12 ("yes build it"). The oyom.ai page ships with oyom.ai's own Sunday update. Everything here costs $0.

**Goal:** put HowLocal in front of people through oyom.ai and TikTok, without tying the two sites together.

### 10.1 Keeping the two sites separate

- HowLocal keeps its own repository, its own hosting and its own deploys. oyom.ai keeps its own.
- The only connection is a menu link and one page on oyom.ai that shows the HowLocal app from HowLocal's own address.
- Once that page exists, a HowLocal update never needs an oyom.ai change, and the reverse.

### 10.2 HowLocal side (this repository)

```
[MODIFY] js/config.js            try-mode card limit (10), store links (empty until the store apps exist)
[MODIFY] js/app.js               try mode, the "Get the app" screen, install steps
[MODIFY] js/ui.js, css/app.css   screens and styles for both
[MODIFY] manifest.webmanifest    install details
[NEW]    sw.js                   lets the installed app open without a connection
[NEW]    tests                   try limit, "Get the app" screen, install steps
```

- **Try mode.** Opened with `?try=1`, which is how oyom.ai shows the app. It deals 10 cards, then a "Get the app to keep swiping" screen.
- **Get the app.** Until the store apps exist, that means adding HowLocal to the phone's home screen, which is free. iPhone: Share, then Add to Home Screen. Android: an Install button. Later the same buttons point to the App Store and Google Play.
- The app at its own address stays unlimited for now. One setting can change that to "installed only".
- Places saved during the 10-card try don't carry into the installed app, because phones keep the two apart.
- **Credit.** Done: "Built by OYO, on his own." on the start screen and in About.

### 10.3 oyom.ai side (not this repository)

- A "HowLocal" item in the site's menu, and a footer link.
- A new page, `/howlocal`: what the app is, the app itself in a phone frame in try mode, a "Get the app" button, and "Built by OYO, on his own."
- It ships with oyom.ai's own weekly update, as a no-cost item, from a short written spec. Nothing in this repository touches oyom.ai.

### 10.4 TikTok for HowLocal

```
[NEW] social/                    post templates, the renderer (headless Chrome and ffmpeg), a log of places already used
```

- **Formats.** Shop vs shop and restaurant vs restaurant in the same area, where viewers vote and a later post shows the winner. Must-try spotlights. Hidden gems. New spots, when the opening can be confirmed.
- **Look.** HowLocal's own storefront cards, animated. They are drawn with code, so they cost nothing.
- **Photos.** None taken from Google, Yelp, Instagram or other sites. Those belong to whoever shot them, and TikTok removes reposts when owners complain. Real photos only when the account owner shot them, the business sent them, or the license allows reuse.
- **Facts.** Names, addresses and hours come from the app's listings. Every place is checked on the web as still open before it goes in a post. No invented reviews or rankings: "which is better" is the viewers' vote.
- **Volume.** Five a day is 35 a week. TikTok's own scheduler takes videos only, up to 10 days ahead, and the posting connection available to this build needs the account owner to confirm each post. So each batch is delivered as ready-to-upload videos with captions.

### 10.5 Costs

- $0 for everything above.
- Later, for the stores: Apple charges $99 a year and Google Play $25 once. New personal Google Play accounts must also run a test with 12 testers for 14 days before going public.

### 10.6 What I need from you

1. A yes to this plan.
2. An OK to queue the oyom.ai page for that site's next weekly update.
3. For TikTok: the handle once the account exists, and where finished posts should be delivered.

---

## 11. Next: a realistic look (proposed 2026-11-13, waiting for approval)

**Goal (Jeremy, 2026-11-13):** a legit app people use every day, with a realistic look instead of a cartoon one. California only for now. The app stays live while it's perfected. $0.

### 11.1 Cards that look like the real place

- **Photo first.** When a real photo of the place exists, the card becomes that photo, full-bleed, with the name, kind and distance over a dark fade, like Yelp or Tinder.
- **Real street map when there's no photo.** The card shows the actual block from the map with a pin on the spot, instead of the big category drawing. Map from OpenFreeMap: free, no key, no limits.
- **HowLocal stays in the frame:** navy, yellow, the awning in the header, the Save and Pass buttons. The card itself drops the cartoon awning and big icon.
- **Details sheet:** a live map you can pan, plus the Apple Maps and Google Maps buttons.

### 11.2 Where real photos come from, all free and legit

1. **Openly licensed photos linked from the map data** (Wikimedia Commons). Few places, but real and credited.
2. **Mapillary street-level photos** (free, CC BY-SA, credit shown). The build job picks a photo taken right in front of each place. Needs a free Mapillary account and its access token saved as a GitHub secret (Jeremy does those two steps; the token is never put in chat). Coverage and quality vary by street, so a photo is only used when it was taken very close to the place.
3. **Owners' own photos and logos**, later, through a "claim your spot" form.

### 11.3 Videos

Same look: the real map with both spots pinned and the distance, real photos when they exist, each business's own colors, HowLocal frame.

### 11.4 Order

1. Map-based cards, the map in details, and Commons photos (no account needed).
2. Mapillary photos once the account and token exist.
3. Owner photos later.

Risk: the free map service has no uptime promise. If it's down, cards fall back to today's design.

---

## 12. Richer profiles, tags, meetups, business donation (Jeremy's brief, 2026-12-29)

Four steps, in order, each tested and pushed before the next. Rule: spend $0, and ask before anything that costs money.

### 12.1 Richer business profiles (built 2026-12-29, version 1.8.0)

- `data/profiles.json` holds hand-checked details for 261 spots, by listing id: a "Known for" line (214 spots), what to
  order (103), "good to know" lines, a photo (110), and a checked name, address or hours where the map's were wrong or
  empty. `js/profiles.js` reads it; `js/ui.js` shows it on the card and in the details sheet.
- **Where the facts came from.** 89 spots were researched on Dec 29 with two separate web-search passes: one to find
  each fact, a second, skeptical one to confirm or correct it against a source. Facts the second pass could not confirm
  were left out. The other 172 reuse facts that were already checked for HowLocal's posts in November and December.
  Every profile lists its sources and the day it was checked, and the details sheet shows both. The search tool returns
  summaries, not whole pages, so a fact here is "a source says so", not "read on the page": anyone who can open the
  pages should spot-check before a profile is quoted elsewhere.
- **Two independent reviews before shipping.** The first found boasts and rankings a source could not carry ("the
  oldest", a place on a magazine list, an award), three profiles with only thin sources, and photos that had been
  edited for video posts. The second, after those fixes, found no blocker but more to tighten: two sets of hours that
  could not be trusted as written (dropped), a photo of a papered-over window with a "temporarily moved" notice
  (dropped), and a handful of lines resting on thin pages (shortened to what the source or the sign can carry). The
  checker now refuses ratings, rankings and boasts, and both reviews' cases are in its tests.
- **Photos.** All 110 are Wikimedia Commons photos: 23 CC0, 2 public domain, 29 CC BY, 56 CC BY-SA. Each is credited on
  the card, and the details sheet links to its Commons page and says what was changed. None comes from Yelp, Google,
  Instagram or a business's website. Every copy was made again from the photo as first downloaded from Commons (kept
  in the repo's history), as a plain crop and resize: the copies in `social/media/` had been re-cut for video posts, 14
  with sky or pavement added, which a credit line cannot honestly call "cropped". One copy keeps softened faces and
  says so. Three photos were left out: one whose credit named no photographer, one that mostly showed the restaurant
  next door, and one that showed the shop's windows papered over.
- **Hours** are only set by hand (10 spots) when they came from the business's own website; each names that site
  (`hoursFrom`) and the sheet says "From <site>. Hours change, so call ahead."
- A profile only shows while the listing still has the name it was checked for, so a new tenant under the same map id
  never inherits the old facts.
- Nine names the map misspells ("Gwen Speciaty", "Pinks Hot Dogs") are shown with the checked spelling.
- A listing without a profile looks as it did. If the profiles file can't be loaded, every card is a plain listing.
- On the smallest phones (a deck 345 px tall or less, about a 320 x 568 screen) the card leaves the Known for line to
  the details sheet, so the name, distance and hours keep their room.
- **Today's hours on the card.** A card showed only the first line of a spot's hours ("Mon 5:30pm–12am" on a
  Wednesday). When the hours differ by day it now shows today's ("Today 2pm–12am", "Closed today"), for every listing,
  not only profiles (about 9,400 listings have hours that differ by day). Hours it cannot read with certainty, that do
  not name today, or that split a day into two rules (lunch, then dinner) are shown as before.
- Checks: `npm run profiles`, 8 new logic tests, 17 new checks in the phone-size browser run.

### 12.2 Category tags (shipped December 30)

Trending, New Spots, Hidden Gems, Known For and HowLocal Are You? are marks on cards and in details, and a row of filters
above the deck. The rules for each list are in the README ("Lists").

- **A reason or nothing.** Every spot on a list shows why: "Reopened on Nov 19, 2026", "Behind a liquor shop in the
  Westfield UTC mall", "Since 1947". Trending means in the news in the last 90 days, never "popular": the app has no
  visits or ratings to say that with. Trending and New Spots drop a spot by themselves when its date gets old.
- **On the lists on day one:** 5 Trending, 7 New Spots, 20 Hidden Gems, 238 Known For, 126 HowLocal Are You? The research
  was done from search results, by one helper and then checked by another; what could not be confirmed was left out (a
  new bakery with no opening date, a bar that turned out to be a chain, one report of an opening that nobody else had).
- **The four places Jeremy named:** The Apple Pan and Horseless Carriage (listed as "Galpin Horseless Carriage
  Restaurant") were already in the listings. Maydan Market was added by hand. Heisei was added too, but the map got it
  the same week, so the map's own listing is the one shown.
- **Listings fixed along the way:** Sutro Hall, Lodge Bread in Pasadena and La Morocha added; Cole's French Dip back
  after it reopened; Mourad and Cold Spring Tavern taken out because they closed.
- A list deals like the main deck: a save or a pass counts everywhere, and nothing comes back. At its end it says how far
  the next spot is and offers to widen the search to it. "All" returns to the same main-deck cards.
- On shorter phones the bars and buttons give up the height of the new row, so the cards keep their size.
- Checks: 14 new logic tests, 18 new checks in the phone-size browser run.

### 12.3 A brand new look, and pictures that show the experience (shipped December 30)

Jeremy, December 30: "Just give it a brand new look and make it something people can get addicted to by swiping", "3-4
images to recap the business", and "in the photos show the experience you get from trying these places".

- **The look** is the logo's road rug brought to life: a town under the cards, roads, a van that drives a block with every
  swipe, day and night. The logo and its three colors are unchanged. Lilita One for names and titles, Poppins for the rest.
- **Several pictures per spot.** 72 more real photos for 36 businesses, the ones with people in them first
  (guests at the bar at Smuggler's Cove, an evening in Bestia's courtyard, the line at Pink's). Strangers' faces are
  softened and the credit says so. Everywhere else the app draws the storefront and what it is like there, always marked
  "Drawing". The kind of place decides what is drawn, then the name on the sign, then the profile, so nobody sees the
  wrong food. A review found a tray of burgers in front of 936 places the map only calls "fast food"; that is gone.
- **Reasons to come back that are true:** a flag for spots you have been to, "How local are you?" with six levels, and My
  town, a street that grows with every spot. No streaks to lose, no fake counts, nothing that nags.
- **Share a spot** with a link that opens it in the app.
- Everything is still free, offline and without accounts. Room is left for the next two tabs.
- Two fresh reviewers looked at the code and at every picture before it shipped: 23 findings, all fixed. A third pass made
  short and sideways phones right: the words that matter always fit, and a phone held sideways gets its picture on the left
  and its buttons on the right. Left as it is: on a 320 px wide phone, 9 of the 55 longest order boards show two of their three
  dishes, and the three longest photo credits end in dots (the details sheet shows both in full).
- Checks: 39 new logic tests, 67 new checks in the phone-size browser run.

### 12.4 Reviews, Feed and Meetups

Jeremy, December 30: reviews with people's own photos and videos, a button on the card to read them, a feed for reviews and
talk under them, and a separate Meetups tab for one-to-one or group plans at a place in the app. Not a dating app. Later,
people's own photos and videos take the place of the free pictures and the drawings.

All three need accounts and a place to keep data, which the app does not have. One plan for all of it went to Jeremy before
any code: where sign-in and data would live, what it costs per month at 100 and 10,000 users, how minors and safety are
handled, and what privacy page it needs. He said yes on December 30, with three photos of yourself at most.

What was decided:

- One free Supabase project for sign-in, data and photos, $0 a month at the start. The app stays a static site on GitHub
  Pages, and swiping and saving still need no account and no connection.
- Meetups first, then Reviews and the Feed. Each one is a tab of its own, hidden until the backend is connected.
- 18 and over, only at spots in the app, no list of people and no messages outside a meetup. Every photo of a person is
  looked at before anybody else can see it. Nothing is sent to a phone; news waits in the tab.
- Reviews are public and signed with a first name and a drawn face. "Would you go back?" yes or no, words, up to four
  pictures; no stars and no ranking. The words are up at once, a picture once somebody has looked at it. The newest checked
  photos of a spot take the place of the free ones on its card.
- How it works, how it is switched on and what the desk does: `docs/community.md`.

### 12.5 Businesses: the $5 profile upgrade and the $3 a month (plan only)

Jeremy, December 30: an email to each business with its own drawn storefront, a $5 button, and a form for the details,
photos and videos it wants shown. Payment fees, what Jeremy must set up himself and the email itself are shown to him first.
Nothing is built for payments and nothing is sent before his yes.

---

## Sources

- [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing)
- [Overpass API manual: usage of the public servers](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)
- [OpenStreetMap wiki: Overpass API public instances](https://wiki.openstreetmap.org/wiki/Overpass_API)
- [GitHub Docs: GitHub Pages plans](https://docs.github.com/en/enterprise-server@3.8/pages/getting-started-with-github-pages)
- [GitHub Docs: What is GitHub Pages (limits)](https://help.github.com/articles/what-is-github-pages)
- [TechCrunch: Yelp API pricing (2024)](https://techcrunch.com/2024/08/02/yelps-lack-of-transparency-around-api-charges-angers-developers)
- [Metricool: scheduling TikTok posts, and TikTok Studio's limits](https://metricool.com/schedule-tiktok-videos/)
- [Sked Social: TikTok photo posts through the posting API](https://skedsocial.com/blog/schedule-tiktok-photo-carousels.md)
- [Choicely: what it costs to publish an app](https://www.choicely.com/tutorials/how-much-does-it-cost-to-publish-an-app)
- [iLab: store publishing requirements in 2026](https://ilab.md/en/articles/publishing-on-the-app-store-and-google-play-in-2026-timelines-costs-and-7-hidden-requirements-that-could-derail-your-launch)
- [OpenFreeMap](https://openfreemap.org)
- [Mapillary: image license](https://help.mapillary.com/hc/en-us/articles/115001770409-CC-BY-SA-license-for-open-data)
- [Mapillary: street-level imagery access](https://blog.mapillary.com/update/2024/07/08/expanding-public-street-level-imagery-access.html)
