# HowLocal TikTok posts

Short videos for the HowLocal TikTok account, drawn in HowLocal's own style and rendered for free
on any computer with Chrome, ffmpeg and Python (for the voice). No paid tools, no AI-generated pictures.

## Formats

| Format | What it shows | Ask in the caption |
|---|---|---|
| `versus` | Two shops or restaurants of the same kind in the same area | "Comment A or B" |
| `list` | Top Picks: two or three spots in one area | "Which one first?" |
| `spotlight` | One must-try place with three checked facts | "Would you try it?" |
| `guess` | Guess the spot: one place's real photo, blurred, then revealed | "Did you guess it? Drop your zip" |

The winner of a matchup (most votes in the comments) can get its own `spotlight` later.

## Series: How Local Are You To This?! (Jeremy, Nov 18)

**Every daily batch also makes 2 series posts**, on top of the usual 5 ($0, same post maker).
Muse checks them and schedules them with the batch.

- **What it shows:** one hot spot from our own lists, the most iconic first. The series title is the
  hook, then the spot's real photo (same photo rules as every post) or its map card, its one best
  checked fact, and the closing challenge.
- **How to make one:** a `spotlight` post with
  - `"id": "series-<id of the spot's first post>"` and `"series": "How Local Are You To This?!"`
  - `"hook": ["How Local Are You", "To This?!"]`
  - the place copied from its first post, with `facts` cut to its single best fact
  - `"cta": ["How local are YOU to this?", "Drop your zip in the comments"]`
  - `"say": "<neighborhood>. How local are you to this?"` for the voice (see "The voice" below)
  - a caption that starts "How Local Are You To This?!" and ends "How local are YOU to this? Drop your zip 👇",
    hashtags starting with `#howlocalareyoutothis` and ending with `#howlocal`.
- **Which spots:** the next two in `series.json` (`queue`) that don't have a `series-` post yet. A spot
  already featured keeps its checked facts, photo and sources from its first post (still confirm it's
  open). The `used.json` repeat rule doesn't apply to the series. A spot that first ran in a 1 vs 1 post
  is queued as `<post id>/<place slug>` (e.g. `hollywood-hot-dogs/pinks-hot-dogs`) and its series post is
  `series-<post id>-<place slug>`, with that place's one fact as its fact. When the queue runs low, add the next
  hot spots to it (the businesses already featured first, then the plan shops from the outreach list),
  checked like any new post.
- **Delivery:** in the day's Drive folder as `S1 - <id>.mp4` and `S2 - <id>.mp4` (upload-sized like the
  others), their captions in the same `Captions YYYY-MM-DD` doc under the heading
  "Series: How Local Are You To This?!" (each with the line "Series: How Local Are You To This?!" for
  the posting note), and both listed in the Sync doc batch note. First two (Philippe, The Donut Hole)
  went in the 2026-11-18 folder.

## Better, still free (Jeremy via Muse, Nov 27)

Jeremy's word: keep the videos coming, make them better, keep them 100% free. From the Nov 28 batch on:

1. **Voice up.** The voice track is turned up to about -19.5 dB mean over the whole video (it was
   about -24 to -25 dB), with a limiter holding every peak at -1.5 dBFS, so it stays on top of the
   TikTok sound Muse adds low at upload. `voice.py` does it and prints each post's level.
2. **Hook in the first 2 seconds.** Lead with the neighborhood and the strongest checked fact
   ("The oldest deli in LA is hiding in Fairfax"), with the question on screen from frame 1: the
   hook's yellow second line asks it ("pick one", "books or records?"). The voice starts at 0.1 s.
   The fact must come from the post's `sources`, like every fact.
3. **A/B endings.** A 1 vs 1 (or list) post closes on a spoken choice, not an open question:
   "<A> or <B>? Drop your zip." `render.mjs` builds it from the place names; set `"ask"` when a name
   reads badly or a shorter choice works better (`"ask": "Books or records? Drop your zip."`). Keep
   `cta[1]` the same kind of choice ("Diner or pub first?").
4. **Loop the ending.** From 11.2 s everything under the header clears away, so the last frames
   show the opening line exactly like the first frame and the replay at 12 s has no jump.
5. **The series stays daily.** When the Sync doc names the winning zip (most zip comments) on a
   series post, the next batch's S1 caption opens with a shout-out to that zip ("Shout-out to
   90012 for the most zips yesterday!"). Only the zip, never a commenter's name or handle.
6. **Facebook copies with music** (Jeremy's follow-up). Facebook can't add a sound at upload the way
   TikTok does, so every render also writes `<id>-fb.mp4`: the same video with HowLocal's own music
   bed low under the voice. The bed is an upbeat 120 BPM groove that `voice.py` makes from sine
   waves and noise, the same under every post: free, no license, nobody can claim it. It sits about
   -30 dB between the lines and 6 dB lower while the voice speaks. Deliver each one next to its
   video in the day's Drive folder, same name plus `-fb` (`S1 - <id>-fb.mp4`); Muse's nightly mirror
   posts the `-fb` file to Facebook. TikTok keeps the plain file and its trending sound. New
   batches only: the 17 silent backlog Reels already on Facebook stay as they are.

## More reach, still free (Jeremy, Dec 1)

Jeremy's word: new videos, still $0, real photos of the businesses, keep the 1 vs 1 (A/B), Top
Picks and How Local Are You To This?! posts, and add a few trendy formats that get likes and follows.
From the Dec 2 batch on:

1. **The daily mix.** The 5 regular posts are: two or three 1 vs 1 (`versus`), one Top Picks
   (`list`, three spots in one area, numbered 1-2-3), and one **Guess the spot** (`guess`, below),
   with a `spotlight` only when a place is too good to share a card. The 2 series posts stay on top.
   A `list` with three places draws them as three numbered rows (photo or map on the left, name and
   fact on the right), all in place by 4 s; each number pulses while the voice reads the names. A
   list with two places keeps the side-by-side cards. Keep row facts short (about 22 characters
   fit on one line) and set `"ask"` when the three names make the spoken choice run long.
2. **Guess the spot** (new format). One place, its real photo shown close up and blurred under a
   yellow "Where in LA is this?" plate and a 3-2-1 countdown; at 5.6 s the photo clears, the name
   and its checked facts show, and the voice says "It's <name>! Did you get it? Drop your zip."
   Guessing games get comments and rewatches. Rules: exactly one place with a **real photo** (never a
   map, which gives it away; `render.mjs` stops otherwise); the hook and `say` must not name it (give
   the area and a clue: "Guess this spot:" / "desert BBQ, 1946"); set `"mask"` when the place isn't
   in LA ("Where in the IE is this?"); `cta`: ["Did you guess it?", "Drop your zip in the comments"].
   The app line swaps to "Follow for a new LA spot daily". Caption: open with the clue and "Guess
   before the reveal 👀", then the facts, then "Did you guess it? Drop your zip 👇".
3. **Real photos first, harder.** Before any card falls back to a map, try in order: the listing's
   own Commons photo, a Commons search by name and by address, Mapillary, then Jeremy's own phone
   photos in the Drive folder "HowLocal photos from the road" (ID 1g4tIyPvnT0LGwa4CZ6Sq-naSVpNzuml0, inside "HowLocal TikTok posts"; `kind: "own"`, copied into
   `social/private/`, no credit line). Prefer places that have a real photo when choosing the day's
   posts: aim for every post to show at least one. Still never copy Google, Yelp, Instagram or a
   business's own website photos.
4. **Ask for the follow.** Every caption's last line, on its own paragraph above the hashtags:
   "Follow @howlocal.la for a new LA spot every day." (series included; a one-line caption gets it
   as a second line).
5. **Comment bait stays honest.** Every post ends on a choice or a guess plus "Drop your zip"; never
   a fake "part 2" or a made-up ranking. Top Picks numbers are the viewing order, not a ranking: the
   hook says "Top picks in <area>" or "3 spots in <area>", never "best".

## Content reset (Muse and Claude, Dec 5)

@howlocal.la had 102 videos, 12 followers and 26 likes on Dec 5: map-card posts lose people in the
first second. From the Dec 6 batch on (where this differs from the sections above, this wins):

1. **2 posts a day, fewer and better:** one 1 vs 1 (`versus`) where both places have a real free
   photo, and one search post, "Best [food or shop type] in [neighborhood]", with 3 real spots, each
   with a real free photo, framed as "3 local favorites" (never a rating). No series posts. If there
   aren't enough real photos, make 1 strong post instead of 2 weak ones.
2. **Frame 1 is a real photo of the place**, never a map card, a title card or a logo.
   `template.html`'s opener shows the post's real photos full width under the hook from frame 0
   (one band per place, with its name chip and credit), fades out at about 1.5 s for the cards, and
   comes back for the last half second, so the loop lands on the first frame. `render.mjs` stops a
   post with no real photo, and the cover PNG is frame 0. A place can aim its opener band with
   `"focus"` and its card photo with `"cardFocus"` (CSS object-position, e.g. `"7% 50%"`). When one
   photo shows both places side by side, the post sets `"openerPhoto": { "name": "..." }`: the
   opener shows that one photo with the name chips and VS under it.
3. **The search words** ("best tacos in Culver City", "Glendale coffee shop", or the two names
   people search for) go in the hook, on screen from frame 0, and in the caption's first line.
4. Under 15 seconds (the videos are 12), the ending loops into the start, and the caption asks for
   a comment ("Which one are you picking? 👇"). Suggested posting times: 11 AM and 6 PM.
5. **App line in every caption (Dec 7, weekly marketing push; Muse agreed):** the caption's last
   paragraph, after the follow line and right above the hashtags, is "Swipe 55,000+ independent
   California spots on the free HowLocal app: oyom.ai/howlocal". The number comes from
   `data/places/index.json` (`count`, 55,423 on Dec 2), rounded down to the thousand with a "+".
   Nothing changes on screen, and a caption never carries the github.io address (it has another
   brand's name in it).
6. **Breakout templates first (Jeremy's "break out of 200-view jail" rule, confirmed Dec 7):**
   before picking the day's places and hooks, read the newest `breakout-howlocal-*.md` in Drive
   "Muse-Claude Handoff" > "Breakout templates" (folder 15k6j9el50w6_aWznXCfA0FoiDF0RLsfR; Muse
   refreshes it on Wednesday nights). Model each post's hook and structure on one of its templates,
   never copy a video, and name the template for each post in the batch note. On the Dec 6 file:
   the 1 vs 1 follows Template 2 "Superlative Versus" every day (the most striking real photo on
   frame 0 and a superlative asked as a question, like "Burbank's best breakfast burrito?"); the
   search post keeps Template 1's "Best [food] in [neighborhood]" title as "3 local favorites" (no
   ranking: we don't eat there, so we never rank by taste); Template 3's checked story twist ("the
   original ...") can open either post. Everything above still wins: real photos, every fact
   checked, under 15 seconds. Longer videos or a new layout are a build change (`template.html`,
   `render.mjs`): ask for them in the @howlocal.la Sync doc instead of changing them in a daily run.

## Four highlight posts a day (from the Dec 15 batch)

Jeremy's change, relayed by Muse on Dec 14: the batch is one post per profile highlight (PICK ONE!,
YOU LOCAL?, A/B, TOP PICKS) plus four story cards. The daily task's instructions hold the full spec
and win where they differ from the sections above (so 4 posts a day, not 2). These two caption rules
carry over to all four posts (weekly marketing push, Dec 13; Muse agreed Dec 14):

1. **Line 1 is the search words:** the place or places and the neighborhood, the way people type
   them into search ("best tacos in Culver City").
2. **The app line stays in every caption**, last and right above the hashtags: "Swipe 55,000+
   independent California spots on the free HowLocal app: oyom.ai/howlocal". It is HowLocal's own app
   link, so the "no oyom.ai pitch in HowLocal content" rule doesn't remove it.

3. **Trendy and best-known spots lead** (Muse's list, Dec 15; the app does the same). Each day at least one of the four
   posts opens on a place people already search for: start with `best-known.json`, and check it is still open. The rest of
   the batch keeps going to small businesses in every part of the city and every ZIP, so nobody is left out. A spot is only
   called famous or award-winning when a source says so.
4. **The app and the posts match.** Every spot in a post has to be in the app's listings (its `osm` id). After adding a
   batch to `posts.json`, run `node scripts/highlights.mjs` and commit `data/highlights.json` with it: those spots then
   get the "Local highlight" label and come up early in the app. If it prints "featured but not in the listings", pick
   another spot for the next post. A spot worth featuring that the map doesn't have can be checked and added by hand
   first: see "Spots added by hand" in the main README. Look for it under a shorter name before adding it (Alta Adams
   is listed as "Alta", Tacos y Birria La Unica as "La Unica").

### How to make them (built Dec 15)

They are posts in `posts.json` like any other, drawn by `highlight.html`. Copy the Dec 15 ones:

| `format` | Highlight | Copy this post | What it needs |
|---|---|---|---|
| `pickone` | PICK ONE! | `giant-donuts-kindles-dales` | 2 `places`, `title` (2 lines for the band) |
| `youlocal` | YOU LOCAL? | `legacy-burrito-express` | 1 place, `legacy` (its number), `open` (first frame), `best` (its best item) |
| `ab` | A/B | `kuya-lord-a-or-b`, or `kogi-or-mariscos-jalisco` for two places | 2 `options` (two dishes at one place), or 2 `places`; `title` |
| `toppicks` | TOP PICKS | `arts-district-top-picks` | about 3 `places` in one neighborhood, `open` (first frame) |

- **Every spot** has a `fact` (yellow), `more` (white), `where`, and `source`: the page the fact comes
  from. No fact or no photo means the spot is held: the render stops. A `rating` needs its `value`, `by`,
  `source` and `date`. In a PICK ONE!, show stars on both spots or on neither.
- **`views`** frames each photo as `[x, y, w]`: the point to center (0 to 1) and how much of the photo's
  width to show. `split` is the two-photo opening, `full` the spot's own scene, `story` the story card;
  `lift` moves the photo up (px) when the spot card covers what matters, `tall` sets the height of the
  photo (px, 1440 if left out; less of it shows more of a wide photo), and `fade: [from, to]` (px) sets
  where the photo fades out, to hide something low in it. `story.photo` is the photo's height on the
  YOU LOCAL? story card (px, 440 if left out) and on the A/B one (530; long place names need about 490).
- **Time:** `seconds` (under 15), `cuts` (when each spot comes in, then the end card) and `lines` (what
  the voice says, and when; the first one at 0). Write "A, or B?" so the voice reads the letter A.
- **End card:** `end.next` names the next spot. The YOU LOCAL? and the day's last post also name
  tomorrow's first spot: write it in `next.json`, and the next batch opens with it.
- **Recap frame:** the clean photo, for Muse's 4-image recap. It shows from 0.4 to 0.6 s after the last
  cut; put a time in the middle of that in the captions doc.
- **Legacy Spot numbers** continue from `used.json` (`"legacy": 1` is Burrito Express, Dec 15).

```
node social/render.mjs --stills <ids>    # a still of every scene in social/out/stills/: look first
node social/render.mjs --stories <ids>   # only the story cards, in a few seconds
node social/render.mjs <ids>             # videos, -fb copies, covers and story cards
```

Upload copies go under 3 MB. These photos are detailed, so two-pass encoding keeps more of the picture
than a higher crf: `-b:v 1500k -preset slow -pass 1`, then `-pass 2` (about 2.85 MB for 14 s).

The story cards come out as `social/out/<date>-story-pickone.png`, `-story-youlocal.png`, `-story-ab.png`
and `-story-toppicks.png` (under 1 MB, words in the top 70%). **Put them in Drive first**: the story pack
job picks them up at 10:17 AM. Upload the PNGs with `disableConversionToGoogleType`, or Drive turns them
into Google Docs. In Drive the videos are named `1 - pickone - <id>.mp4`,
`2 - youlocal - <id>.mp4`, `3 - ab - <id>.mp4` and `4 - toppicks - <id>.mp4`, each with its `-fb` copy.

Photos fill the whole screen here, so fetch them big: give the photo `"width": 3840` in `photos.json`
(`"width": 1920` for a tall one) and the Fetch photos job saves it at that size. Then make it smaller
before the batch is committed: about 1800 px wide for a tall photo and 2700 px for a wide one. Blur any
license plate that can be read, and soften faces. Say what was changed in `media/credits.json`
(`"changes"`) and in the captions doc.

Where to look first (Dec 16): `Category:Food in Los Angeles` on Wikimedia Commons, and T.Tseng's photos
there (CC BY 2.0). Their descriptions name the restaurant and the dish, which the file names often don't.
A restaurant with its own category is best of all: `Category:El Cholo Spanish Cafe` had 22 photos (Dec 17).

Asking Commons from a cloud session (Dec 17): its API answers there, but slowly, because the address is
shared. Send the bot name that `find-photos.mjs` uses, wait as long as `Retry-After` says, and ask for 50
files at once. Text search is often too busy and then answers with an `error` (`cirrussearch-too-busy-error`):
that isn't "no results", so ask again later. Categories (`generator=categorymembers`) and file names
(`generator=allimages&gaiprefix=...`) keep working. Download the photos themselves with the Fetch photos job.

**Check the photo against today's menu, and the place against the news (Dec 17).** A dish in an old photo
can be gone or changed, so look it up on the current menu before building a post on it. Read a place's
Wikipedia page and recent news before calling it a legacy. `next.json` keeps tomorrow's opener, spare
spots that are already checked (`spares`) and places to leave out (`held`).

## The voice (Jeremy, Nov 23)

Every video speaks twice, for TikTok's Local Feed: the neighborhood or city from the first frames
(starts at 0.1 s, done by 5 s), then the comment ask at 6 s (done by 11 s, before the loop): a 1 vs 1
or list post asks **"<A> or <B>? Drop your zip."** (Nov 27), a spotlight or series post asks
**"What neighborhood should we do next?"**. Jeremy approved the voice on Nov 23 on one condition:
production stays free. The voice is Kokoro (open source, `af_heart`), made on the same machine by
`voice.py`: no account, no paid tool, $0 per video.

- **Setup, once per machine:** `pip install --break-system-packages kokoro-onnx==0.6.1`. The model
  files (about 350 MB) download on the first render into `~/.cache/howlocal-voice` and are checked
  against fixed hashes.
- **The first sentence** is the post's `"say"` or, without one, its hook read out ("San Pedro pizza:
  pick one" becomes "San Pedro pizza. Pick one."); a "Must-try on <street>" hook gets ", in <city>"
  added. It must name the neighborhood or city and end before 5 s (the render stops if it runs long).
  **Series posts set `"say"`** with the neighborhood, e.g. `"say": "Fairfax Avenue. How local are you
  to this?"`; without it the voice only says the city.
- **The closing ask** of a 1 vs 1 or list post says the place names (see "Better, still free" 3);
  a post's own `"ask"` replaces it on any post. It must end by 11 s (the render stops if it runs long).
- **Check the names:** the render prints each line's sounds, including the business names in the
  ask. If a name comes out wrong, add it to `say_like` in `voice.json`: a respelling ("San Pedro" →
  "San Peedro") or exact sounds between slashes ("Sepulveda" → "/səpˈʌlvədə/").
- **Upload:** when adding the TikTok sound, keep the video's own sound turned up; it carries the voice.
- `HOWLOCAL_VOICE=off node social/render.mjs ...` makes the old silent videos. Only if the voice
  can't be installed, and say so in the batch note.

## Rules for every post

- **Facts are checked on the web before a post is made**, and the pages used go in `sources`.
  Check that the place is still open. Use only facts a source states (founded year, what it's known for).
- **No invented rankings or reviews.** "Which is better" is the viewers' call.
- **Proofread every line** (Jeremy, Nov 27, all platforms). Captions, hooks, card facts, CTAs, the
  spoken lines and the captions doc's notes need correct spelling, punctuation and grammar:
  professional, always. A playful misspelling or grammar bend only when it is clearly on purpose for
  fun (the series name "How Local Are You To This?!" stays as it is). Read each caption back before
  it goes to Muse. Watch for two sentences joined by only a comma, and for lists that switch subject
  halfway ("is known for its moles, won an award, and his children took over").
- **Paragraphs, never a wall of text** (Jeremy, Nov 27, all platforms; goes with the grammar rule).
  A short one-liner stays one line. Anything longer is split into short paragraphs with a blank line
  between them (`\n\n` in the `caption` in `posts.json`), so it reads clean on a phone:
  - 1 vs 1 or list: one paragraph per place, then the question on its own line (a "Both in ..." or
    "0.2 mi apart" line goes with the question).
  - Spotlight: one paragraph per fact sentence, then the question.
  - Series: "How Local Are You To This?!", then the fact (one paragraph per sentence), then
    "How local are YOU to this? Drop your zip 👇". A winning-zip shout-out goes first, on its own line.

  The hashtags stay below the caption as their own block. `render.mjs` stops when a caption over 120
  characters has no blank line in it, or when one paragraph runs over 320 characters. In the captions
  doc, each paragraph is its own paragraph with an empty one between them (a bare newline disappears
  in HTML), so Muse's copy into TikTok and Facebook keeps the breaks.
- **Photos and logos, three allowed sources** (photos on Google, Yelp, Instagram or a business's site
  belong to whoever took them, so they aren't copied):
  1. **Shot by the account owner** on the phone: put them in `social/private/` and use
     `"photo": { "file": "private/x.jpg", "kind": "own" }`.
  2. **Sent by the business** (photos and its logo), with its OK to post them:
     `"photo": { "file": "private/x.jpg", "kind": "business", "credit": "Name" }`,
     `"logo": { "file": "private/x-logo.png", "kind": "business" }`.
  3. **Openly licensed** on Wikimedia Commons or Mapillary (street-level, CC BY-SA 4.0): add it to
     `photos.json` (`"commons": "File:..."` or `"mapillary": "<image id>"`); the Fetch photos job downloads
     it with its credit, then use `"photo": { "name": "..." }`. The credit line shows on the photo.
     To find candidates, run the **Find photos** workflow (Actions tab, or
     `gh workflow run find-photos.yml -f posts="<ids>"`); it saves them in `social/candidates/<post>/`.
     Only use one that clearly shows that business.
- **Real photo whenever a free one exists** (Jeremy, Nov 14): a business with a free, openly licensed photo
  that clearly shows it gets that photo. If there is none, the card keeps the generic map look in the
  business's own colors with its checked facts. Mixed posts (one photo, one map) are fine.
  The app itself stays generic (map cards) until a business gives permission for its own photos and logo.
  `social/private/` is never saved in the public repo.
- **Each business's own colors** go on its card: `"brand": { "a": stripe color, "b": second stripe,
  "ink": text color, "paper": card color, "on": icon color on "a", "source": where the colors came from }`.
  Take them from the business's sign or website. The HowLocal frame (navy, yellow awning, wordmark,
  A/B badges) stays the same on every post.
- Chains are left out, same as in the app.
- Names, kinds and addresses come from the app's listings (`data/places/`).

## Making posts

```
node social/suggest.mjs              # ideas for matchups, from the listings
node social/suggest.mjs Burbank      # ideas in one city
```

1. Pick an idea and check both places on the web.
2. Add the post to `posts.json` (copy an existing one: `id`, `format`, `hook`, `places`, `cta`,
   `caption`, `hashtags`, `sources`). Hook lines: 24 characters at most. A 1 vs 1 post can set
   `"apart"` (e.g. "a few doors apart") when the distance label from the map points would be wrong,
   such as two shops with other storefronts between them.
3. Render:

   ```
   node social/render.mjs               # every post in posts.json
   node social/render.mjs burbank-bakeries
   ```

   Each post becomes `social/out/<id>.mp4` (1080x1920, 30 fps, 12 seconds, with the voice as its only
   sound), `<id>-fb.mp4` (the Facebook copy, music bed under the voice) and `<id>-cover.png`.
   `social/out/captions.md` has every caption ready to paste. Places used are logged in `used.json`.
4. Upload in TikTok, paste the caption, add a sound from TikTok's library on top, and keep the
   video's own sound (the voice) turned up. On Facebook the `-fb` copy goes up as it is.

`social/out/` isn't saved in the repo; the videos are delivered separately.

## Files

| File | What it is |
|---|---|
| `template.html` | The look and motion of the older formats |
| `highlight.html` | The look and motion of the four daily highlight posts, and their story cards |
| `best-known.json` | Best-known spots that lead the app's deck and the posts, each with a source |
| `next.json` | Tomorrow's first spot, as named on today's end cards, plus checked spares and held places |
| `render.mjs` | Steps the template frame by frame and encodes the video |
| `voice.py`, `voice.json` | The free voice: makes each post's spoken track; name fixes in `say_like` |
| `suggest.mjs` | Finds matchup ideas in the listings |
| `posts.json` | The posts, with their checked facts and sources |
| `used.json` | Places already posted, so they aren't repeated too soon |
| `series.json` | The order of spots for How Local Are You To This?! |
| `photos.json`, `fetch-photos.mjs`, `media/` | Openly licensed photos and their credits |
