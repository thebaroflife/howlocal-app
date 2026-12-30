# HowLocal build checklist

Plan: `implementation_plan.md` (approved 2026-11-12). Rule for this build: free services only.

- [x] 1. Project setup: tooling, brand fonts, icons from the logo
- [x] 2. ZIP table (`data/zips/0.json` to `9.json`): 41,906 US ZIPs
- [x] 3. Core logic with tests: geo, categories, store, places (40 tests passing)
- [x] 4. Screens: start, swipe deck, saved, details, search area
- [x] 5. Phone-size browser run with screenshots (48 checks passing)
- [x] 6. Preview build with sample cards, published in Claude (44 checks passing on the build)
- [x] 7. GitHub repo `howlocal-app` and free Pages hosting: live at https://thebaroflife.github.io/howlocal-app/ (browser run against the live site: 48 checks passing, with stand-in listings)
- [x] 8. README and plan status
- [x] 9. First test with real listings on a phone: places didn't load. The free public map servers are overloaded, and their usage rules don't allow an app like this to lean on them. Approved fix (2026-11-12): build the listings into the app.

## Listings built into the app (approved 2026-11-12)

- [x] 10. Data build: `scripts/extract-places.py` pulls shops and food spots from the Southern California OpenStreetMap extract; `scripts/build-places.mjs` applies the app's own rules and writes `data/places/` tiles
- [x] 11. GitHub Actions job `refresh-listings.yml`: runs the data build monthly and on demand, commits the result
- [x] 12. App reads the tiles (`TileSource`); live map-server lookups removed; messages for ZIPs outside the covered area and for spots with nothing in range
- [x] 13. Tests: 49 logic tests, browser run with stand-in tiles (54 checks), browser run with real listings (13 checks), preview build (46 checks)
- [x] 14. README, plan and status notes updated
- [x] 15. Wide searches mix in places from farther out; empty stretches of the map are skipped at no cost
- [x] 16. Maker credit on the start screen and in About: "Built by OYO, on his own."

## Next phase (approved 2026-11-12)

Plan: section 10 of `implementation_plan.md`.

- [x] 17. Try mode (`?try=1`): 10 free swipes, then the "Get the app" screen
- [x] 18. "Get the app" steps for iPhone, Android and computers; `sw.js` for offline opening; store links ready for later (`CONFIG.stores`)
- [x] 19. Spec for the oyom.ai menu item and `/howlocal` page (`docs/oyom-tab-spec.md`), queued in the Muse-Claude sync doc for oyom.ai's Sunday update
- [x] 20. TikTok post maker in `social/` and five checked sample posts
- [x] 21. Tests (52 logic tests, 23 checks in the new try run) and notes

## All of California (2026-11-13)

- [x] 22. Listings job builds from the California extract (was Southern California): 55,765 places

## Realistic look (proposed 2026-11-13, waiting for approval)

Plan: section 11 of `implementation_plan.md`.

- [x] 23. Photo-first cards; real street map with a pin when there's no photo (OpenFreeMap)
- [x] 24. Live map in the details sheet
- [x] 25. Commons photos linked from the map data (176 places so far)
- [x] 26. Mapillary street view in the details (Jeremy chose details only; cards keep the map). Job: Street photos
- [x] 27. Videos with the real map and photos

## Profiles, tags, meetups, business donation (Jeremy's brief, 2026-12-29)

Plan: section 12 of `implementation_plan.md`. One step at a time, each tested and pushed before the next.

- [x] 28. Richer business profiles: hero photo, a "Known for" line, what to order, checked address and hours, sources shown (`data/profiles.json`, 261 spots, 110 with a photo); the card's hours line shows today's hours
- [x] 29. Category tags on cards and as filters (Trending, New Spots, Hidden Gems, Known For, HowLocal Are You?), each with a reason that was checked (`js/tags.js`); Maydan Market and Heisei added
- [x] 30. A brand new look from the logo's road rug: town, van, day and night, My town, Been here, "How local are you?", sharing a spot (Jeremy, 2026-12-30)
- [x] 31. Several pictures per spot that show the experience: 72 more real photos for 36 businesses (5 of them had none), drawn storefronts and moments everywhere else, marked as drawings
- [x] 32. Reviews, Feed and Meetups: the plan with pictures, costs and safety was shown, and Jeremy said yes (2026-12-30: "yes do it build the Meetups", three photos of yourself at most)
- [x] 33. Meetups: a code by email instead of a password, small profiles, plan or join 1 on 1 or as a group, the talk, block and report, the desk, and pages for privacy, house rules and terms (`docs/community.md`). Five independent reviews before it went out. The tab stays hidden until `CONFIG.community` has the address and the public key of the backend
- [ ] 34. Switching the Feed and Meetups on: Jeremy's free Supabase project is there and holds the backend (December 30, the same as the tested one to the letter), the app knows it, and `?early=1` shows the tabs on one phone. Left: the mailbox for the codes, a try with two phones, the first person at the desk, then `open: false` goes
- [x] 35. Reviews with people's own photos and videos, a button on the card to read them, and the Feed: "Would you go back?", up to four pictures, likes and answers, finding a spot by its name, and the desk that looks at every picture. Three independent reviews; what they found has its own tests (`npm run test:care`). Hidden until the backend is connected, like Meetups
- [ ] 36. Businesses: the $5 profile upgrade email and the $3 a month, plan and email shown first. Nothing is sent or built before Jeremy's yes

Small changes from the plan, made during the build:
- Added `preview/config.js` and `scripts/build-preview.mjs`: the Claude preview is built as one self-contained file.
- Added `scripts/serve.mjs`, `scripts/setup-assets.mjs`, `scripts/build-icons.py` and `tests/helpers.mjs` as support files.
- The start screen asks only for ZIP and distance. The food and shops filter is in the search-area sheet.
- "Hide" is worded as "Pass" throughout.
