# Reviews, the Feed and Meetups: how they work, and how to switch them on

People make a small profile, say what a spot was like (with photos and a short video), and answer each other in the
**Feed**. In **Meetups** they plan or join meetups at spots in the app, 1 on 1 or as a group. It isn't a dating app: there
is no list of people, no search for people and no messages outside a meetup.

Everything else in HowLocal still works without an account and without a connection.

## Where things are

| Path | What it is |
|---|---|
| `js/community/open.js` | The door: loads the rest when it is needed. Without an address in `js/config.js`, or before it opens (`open: false`), the two tabs stay hidden and nothing is loaded |
| `js/community/index.js` | What is known about the person using the app, the plans near them, the sheet with its Back button, and looking again after a while or once the connection is back |
| `js/community/feed.js`, `review.js` | The Feed tab, the reviews of one spot, one review with what people wrote below it, and writing one |
| `js/community/video.js`, `vendor/mediabunny/` | Makes a video short and small on the phone, without where it was taken. Loaded only when somebody picks one |
| `js/find.js`, `data/names/` | Finding a spot by its name, for a review or a plan. On the phone: no search leaves it |
| `js/community/tab.js`, `one.js`, `plan.js`, `join.js`, `me.js`, `person.js`, `desk.js` | The screens: the tab, one meetup and its talk, planning, getting in, my profile, somebody else's, the desk |
| `js/community/cloud.js` | The line to the backend: signing in, calling its functions, photo files |
| `js/community/practice.js`, `practice-reviews.js` | The same functions, on the phone alone, with made-up people. The preview build uses it, and so do the tests |
| `js/community/when.js`, `words.js`, `photos.js`, `faces.js`, `parts.js` | Days and times (always Los Angeles), the words, making photos smaller, the drawn faces, small pieces |
| `supabase/migrations/` | The whole backend: tables, rules and functions |
| `supabase/fingerprint.sql` | One line for each kind of thing in the backend, to compare two copies of it |
| `supabase/templates/code.html` | The email with the sign-in code. Its pictures are in `assets/email/`, drawn by `scripts/email-art.mjs` |
| `privacy.html`, `rules.html`, `terms.html`, `write.html` | The pages people can read, and the form to write to the desk |
| `.github/workflows/meetups-awake.yml` | Keeps the free backend awake and cleaned up |

## The rules that are built in

- **18 and over.** The birth date is asked before the email address, checked again by the backend, and not kept. Somebody
  under 18 leaves nothing behind.
- **Only at spots in the app.** The backend looks the spot up in the app's own listings; an address somebody types in
  can't be used. Between 6 am and 10 pm, three plans a person. The app offers the next three weeks (`DAYS_AHEAD` in
  `when.js`); the backend refuses anything more than 45 days ahead.
- **No contact details or links** in names, plans or messages, and no slurs or sexual words (`hl.words`, kept as
  fingerprints so that the list can't be read here).
- **Photos** lose their location data on the phone and are looked at by a person before anybody else can see them. There
  are no links to them: every photo is fetched with the person's own sign-in, and the backend checks each time. A file
  that was checked can't be swapped for another one.
- **Strangers see plans, never people.** Names, faces and notes are for people with a profile; the talk is for the people
  who are in.
- **Reviews are public,** with the first name and the drawn face of whoever wrote them and nothing to find that person
  with. One review a person and spot, "Would you go back?" yes or no, up to four pictures of which one video (20 seconds).
  The words are up at once; a picture is up when somebody at the desk has looked at it. No stars, no ranking: newest
  first. The first photos of a spot on its card are the ones from reviews. An older review is never replaced without a
  question, and a review that isn't finished stays on the phone for two weeks.
- **Pictures in reviews** lie under the review's own number, so their address says nothing about whose they are.
- **Block** works both ways and at once, and deletes what the two wrote below each other's reviews.
- **Report** goes to the desk. "A child is in danger", "Somebody is in it who didn't say yes", nudity and "Somebody under 18
  is in it" hide the picture, message or answer right away. The words of a review stay until the desk has looked, except for
  a child in danger. Once the desk has said "It's fine", the same person can't hide it again; the report still comes in.
- **What is taken down stays down,** also when its writer deletes it and writes it again, until the desk puts it back. A
  picture that is taken down for good goes everywhere it is (profiles, reviews, the still of a video) and the same file is
  refused from then on.
- **Deleting an account** deletes the email address (also from the sign-in log), profile, photos, plans and messages.
  Somebody who is paused or reported for something serious can't start over that way: their address stays shut until the
  desk has looked, 60 days at most.
- What is deleted when, and what stays after a report, is on the privacy page. Change both together.

## The desk

Whoever looks after HowLocal gets a "Desk" button in the Feed and in the Meetups tab: new photos and videos to check,
reports, letters from `write.html`, a way to find somebody (first name or email address) or a review (the spot, first name or
email address), paused profiles, and a switch that closes the Feed and Meetups for everybody. It also says when the free room
for files is filling up, and who uses the most of it. Look at it at least once a day. The pages promise that a private photo
comes down within 48 hours.

- "It's fine" brings back what that report hid, unless another open report hides it too. On the last open report about
  somebody it also ends a pause that came from a report.
- An answer to one report closes the others about the same thing. "A child is in danger" is always looked at by itself.
- A warning or a pause takes the thing down as well. Paused people can't write or join, and nobody sees their profile,
  reviews or plans.
- "Take only the pictures down" leaves the words of a review where they are.
- A review that was taken down can be put back ("Find a review"): its words return, its pictures don't.
- An address that was removed can be let back in: find it, then "Let them sign up again".

Somebody is put at the desk with one line in Supabase's SQL editor, after they have made a profile:

```sql
insert into hl.moderators (person) select id from auth.users where email = 'their@address';
```

If a report says a child is in danger and it may be real: don't copy or forward anything, report it at
report.cybertip.org, then remove the profile. The photo stays in the storage, where only the desk can open it, because the
law asks to keep it for a year. That goes for reports of the kind "A child is in danger", which the desk can also make
itself, from a new photo or from "Find somebody". Somebody who may be under 18 is something else: remove them, and
everything of theirs is deleted.

## Switching it on

It costs $0 on Supabase's free plan: 50,000 people a month, 500 MB of data, 1 GB of photos and videos (about 7,000 photos,
or 350 videos), and 5 GB of downloads a month. At 85% full the backend takes no new videos, at 95% no new photos, and the
desk says so. One person can send 60 MB a day. Nothing here can stop a script from using up the downloads: Supabase then
stops the project until the next month, and doesn't send a bill. Past the free plan it is $25 a month: ask Jeremy first.

Where it stands on December 30, 2026: steps 1, 2 and 5 are done. The project is called `howlocal` (organization HowLocal.la).
It got the two files from `supabase/migrations/` in eight parts and without their comments; `supabase/fingerprint.sql` gives
the same answer there and in the test copy.

1. A free account at supabase.com, and a new project: region "West US (North California)", with the Data API on.
2. SQL editor: paste and run the files in `supabase/migrations/`, the oldest first. Then run `supabase/fingerprint.sql` there
   and in the test copy: the two answers have to be the same.
3. Authentication, Emails: put `supabase/templates/code.html` in both "Magic link or OTP" and "Confirm sign up", with the
   subject `{{ .Token }} is your HowLocal code`. The email's pictures and fonts come from howlocal.oyom.ai, so that
   address has to open, with `assets/email/` pushed, before the template goes in. A change can take 10 minutes to show up
   in the next email. Then SMTP, the mailbox the codes come from. Without it Supabase only sends to the project's own team.
   Gmail works: host `smtp.gmail.com`, port 465, the address, and an app password (it needs 2-Step Verification). Whoever
   owns the mailbox types that password in; it is never written down here. A Gmail account sends 500 emails a day at most,
   everything else it sends included. Past that nobody new gets in until the next day, so more people than that need a mail
   service with an address of our own.
4. Authentication, Rate limits: 100 emails an hour. Sign-ups by email on, everything else off. Audit logs: writing them to
   the database off (the backend also cleans them, but then there is nothing to clean).
5. Project settings, API keys: the project's address and its **publishable** key go into `community` in `js/config.js`, with
   `open: false`. Both are public by design. The secret key and the database password never go into this repo. The "Meetups
   awake" job starts by itself.
6. An early look: open the app once with `?early=1` at the end of its address, in Safari or Chrome. Only that phone gets the
   two tabs and the letter box (`?early=0` ends it). Make a profile there. `digits` says how many digits the code has (8 since
   December 30, 2026): change it when that is changed at Supabase. Put the person at the desk with the line above.
7. Try everything with two phones, one of them an iPhone: a review with a photo and a video, the desk looks at them, a plan,
   joining it, the talk, a report, a block, a letter, deleting an account.
8. For everybody: take `open: false` out of `js/config.js`, raise `version` there and the cache name in `sw.js`, run the
   tests, push.

To switch it off again, press the switch at the desk: the tab stays and says that Meetups are taking a break, and people
can still delete their account and write letters. Don't empty `url` and `key` while the backend holds anybody's data: that
takes away the tab, "Delete my account" and the letter box, which the pages promise. For good: close it at the desk, tell
people, delete the accounts, and only then empty the two.

## The functions

The app can call these and nothing else; the tables can't be reached. Each one checks who is asking. Without signing in
only `meetups`, `meetup`, `spots_reviewed`, `reviews`, `feed`, `review` and `write_to_desk` answer. The ones that change something about the person asking answer with
`hello()`, so that the app is always up to date.

| Function | Does |
|---|---|
| `hello(step)` | Me, my photos, my meetups and my news. `step` is the "How local are you?" level from the phone |
| `save_profile(profile)` | Makes or changes my profile: `name`, `town`, `line`, `face`; the first time also `born`, `rules`, `step`. `{young: true}` means under 18, and everything is deleted |
| `add_photo(path)`, `drop_photo(photo)`, `first_photo(photo)` | My photos, three at most |
| `meetups(near)`, `meetup(id)` | What is coming up, nearest first within 100 miles; one meetup |
| `plan_meetup(plan)`, `call_off(meetup)` | `plan`: `place {id, lat, lon}`, `at`, `title`, `note`, `size` (2 to 8), `ask`. The same plan sent twice answers with the one that is up |
| `join_meetup(meetup)`, `answer_ask(meetup, who, yes)`, `leave_meetup(meetup)`, `take_out(meetup, who)` | Seats. A no is told in the news, with a kind line |
| `talk(meetup, after)`, `say(meetup, words)` | The talk, until a day after. When a meetup is called off it can still be read, so the reason isn't lost. The same words twice within a minute are one message |
| `spots_reviewed(near)` | For the cards: the spots near here with reviews, how many would go back, and the newest checked photos |
| `reviews(place)`, `feed(want)`, `review(id)` | The reviews of a spot; what people wrote lately, near here, of a kind, or at the spots in my town; one with everything below it |
| `save_review(what)`, `add_media(what)`, `drop_media(media)`, `drop_review(review)` | My review and its pictures. `what`: `place {id, lat, lon}`, `again`, `words`, `went`, `feed`, and `id` when an older one changes. A picture is uploaded to `<review>/<uuid>.jpg` first. The app deletes the files these answer with |
| `my_review_files()` | The names of all my pictures in reviews, for deleting an account completely |
| `heart(review, yes)`, `answer(review, words)`, `drop_answer(answer)` | |
| `who_came(meetup, people)` | Afterwards: who was there. "Came to 4 meetups" counts what others said |
| `person(who)`, `block_person(who)`, `unblock_person(who)`, `blocked_people()`, `report(about)` | Other people |
| `news_read(ids)`, `delete_account()`, `write_to_desk(letter)` | |
| `desk()`, `desk_photo`, `desk_media`, `desk_report`, `desk_person`, `desk_find`, `desk_letin`, `desk_letter`, `desk_switch`, `desk_reviews`, `desk_take_down`, `desk_put_back` | Only for people at the desk |

A refusal is an error whose message is one word, like `full` or `too_soon`, or `{refused: "not_in_app"}` when the try has to
stay counted. `js/community/words.js` has the sentence for each one, and a test checks that none is missing.

Blocking somebody answers with two lists: `shared`, groups of other people with both of them in it, and `mine`, my own plans
they were in. They still know when and where those are, so the app shows both right away, with the way out.

Nothing is sent to anybody's phone and there are no emails besides the code. News waits in the Feed and in the Meetups tab,
and every question in the app says so.

## Trying it

```
npm run build:preview && npm run test:meet   # every screen of Meetups, in the practice version
npm run test:trouble                         # a bad connection, a no, a block, a form left halfway
npm run test:feed                            # and every screen of the Feed
npm run test:feed:video                      # a video: made smaller, cut at 20 seconds, without its location, and watched
npm run test:trouble:feed                    # the Feed with a bad connection, another ZIP, somebody new
npm run test:care                            # an iPhone's way with buttons, a second review, words that are still there, Back
node --test tests/community.*.test.mjs       # the practice version against the SQL, the words, days and times
```

The backend itself runs on any computer with Docker, with the [Supabase CLI](https://supabase.com/docs/guides/local-development):

```
supabase start                 # the ports are in supabase/config.jsonc
npm run test:cloud             # the functions, the way the app uses them and the way somebody misusing them would
npm run test:cloud:ui          # three phones and the desk, on the real screens: a meetup, a review with a video
```

What has to hold for reviews is in `tests/review-rules.mjs`; the practice version and the backend both run it.
`supabase db reset` loads a changed SQL file. The two files that are there now run on the real backend: never change them
again, add a new one next to them.
