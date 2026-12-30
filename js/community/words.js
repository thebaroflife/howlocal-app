// The words of the Meetups and Feed screens that are used in more than one place.
import { addDays, dayParts, laClock } from "./when.js";

// What each refusal from the backend means. The codes are listed in docs/community.md.
const SAY = {
  offline: "This needs a connection. Check yours and try again.",
  server: "Something went wrong on our side. Try again in a minute.",
  closed: "Reviews and meetups are taking a break right now. Swiping still works.",
  sign_in: "You were signed out. Sign in again.",
  no_profile: "Make your profile first.",
  paused: "Your profile is paused while somebody looks at a report.",
  gone: "That isn't here any more.",
  over: "It's too late for that now.",
  full: "Every seat is taken.",
  not_this_one: "You can't join this one. There are others.",
  not_yours: "Only the person who planned it can do that.",
  call_it_off: "It's your plan, so call it off instead.",
  not_in: "Only the people who are in can do that.",
  not_yet: "It hasn't started yet.",
  talk_closed: "This talk closed a day after the meetup.",
  slow_down: "That was a lot at once. Wait a minute and try again.",
  tomorrow: "That's enough for one day. Try again tomorrow.",
  empty: "Write something first.",
  too_long: "That's too long. Make it shorter.",
  link: "Links aren't allowed here. That keeps spam out.",
  contact: "Leave out phone numbers and email addresses. Other people can read this.",
  words: "One of those words isn't allowed here.",
  name: "Use your first name, letters only.",
  town: "Write only the name of your town.",
  face: "Pick one of the faces.",
  born: "That birth date doesn't look right.",
  rules: "Tick the box to agree to the house rules.",
  barred: "This email address can't be used on HowLocal any more.",
  too_soon: "Pick a time at least half an hour from now.",
  too_far: "Pick a day in the next few weeks.",
  when: "Pick a day and a time.",
  hours: "Meetups start between 6 am and 10 pm.",
  size: "A group is 3 to 8 people.",
  three_plans: "You have three plans coming up. That's the most at one time.",
  not_in_app: "That spot isn't in the app, so nobody can meet there.",
  listing_check: "We couldn't check that spot. Try again in a minute.",
  no_file: "The photo didn't arrive. Try again.",
  no_room: "There's no room for new photos right now.",
  no_room_video: "There's no room for new videos right now. A photo still works.",
  not_this_photo: "That photo was taken down, so it can't be used.",
  three: "Three photos is the most.",
  why: "Pick what's wrong first.",
  reach: "Tell us how to reach you, so that we can answer.",
  email: "That doesn't look like an email address.",
  code: "That code isn't right, or it's too old. Use the newest email.",
  codes_wait: "Too many codes were sent. Wait a few minutes and try again.",
  no_mail: "HowLocal can't send codes right now. Try again later.",
  photo: "That photo can't be read. Try another one.",
  small: "That photo is too small. Pick a bigger one.",
  again: "First: would you go back?",
  taken_down: "Your review of this spot was taken down. Think that's a mistake? Write to us.",
  looking: "Somebody reported this review. You can change it once we've looked.",
  have_one: "You wrote about this spot before.",
  four: "Four is the most.",
  one_video: "One video is the most.",
  video: "That video can't be read. Try another one.",
  video_short: "That video is too short. A second is the least.",
  video_phone: "This phone can't make the video small enough. Send a photo instead.",
};

export const sayError = (err) => SAY[err && err.code] || SAY.server;

// What somebody can report, the most common first. The last item says which kinds of thing it fits.
export const REASONS = [
  ["rude", "Mean, hateful or won't leave me alone"],
  ["unsafe", "Threats, or I felt unsafe"],
  ["sexual", "Nudity or sexual talk"],
  ["money", "Asks for money or sells something"],
  ["fake", "Fake profile or somebody else's photo", ["person", "photo", "meetup", "talk", "media"]],
  ["made_up", "Made up, or about their own business", ["review"]],
  ["no_show", "Didn't show up", ["person"]],
  ["young", "Might be under 18", ["person"]],
  ["minor", "Somebody under 18 is in it", ["photo", "review", "media"]],
  ["child", "A child is in danger"],
  ["private", "Somebody is in it who didn't say yes", ["photo", "person", "review", "media"]],
  ["other", "Something else"],
];

export const reasonName = (why) => (REASONS.find(([id]) => id === why) || [why, why])[1];

// Ideas for the name of a plan, by the kind of place. A tap puts one in the box.
const IDEAS = {
  eat: ["Share a few plates", "Dinner with new people", "First time here, join me"],
  coffee: ["Coffee and a good talk", "Slow Sunday coffee", "Work side by side"],
  sweets: ["Dessert first", "Something sweet after dinner", "Try every flavor"],
  bakery: ["Early pastries", "Bread run, then a walk", "Coffee and something warm"],
  drinks: ["One drink and good stories", "Easy evening out", "Try the house special"],
  market: ["Snack run", "Shop, then cook at home", "Find something new to eat"],
  style: ["Dig for good finds", "Try on something bold", "Look around together"],
  books: ["Browse, then talk books", "Pick a book for each other", "Quiet hour with books"],
  music: ["Dig through the crates", "Trade records", "Find a song for each other"],
  art: ["Look at art, talk about it", "Get inspired together", "Slow walk around"],
  any: ["Look around together", "Show me your favorite thing here", "New in town, come along"],
};

export const ideasFor = (group) => IDEAS[group] || IDEAS.any;

// Example lines for the "one line about you" box.
export const LINES = ["Always up for dumplings.", "New here, showing up hungry.", "Knows a good taco spot.", "Will talk about records for hours."];

const people = (n) => `${n} ${n === 1 ? "person" : "people"}`;

// The seats: "1 seat open", "3 of 6 in", "Full".
export function seatsLine(m) {
  if (m.in >= m.size) return m.size === 2 ? "Both seats are taken" : `Full, ${m.size} of ${m.size}`;
  if (m.size === 2) return "1 seat open";
  return `${m.in} of ${m.size} in`;
}

export const kindOf = (m) => (m.size === 2 ? "1 on 1" : "Group");

// A line of news about a meetup or a photo: { text, meetup } or null for a kind this version doesn't know.
export function newsLine(item) {
  const who = item.who ? item.who.name : "Somebody";
  const plan = item.title ? `“${item.title}”` : "a meetup";
  const text = {
    asked: `${who} asks to join ${plan}`,
    joined: `${who} is in for ${plan}`,
    left: `${who} can't make it to ${plan}`,
    yes: `${who} said yes. You're in for ${plan}`,
    no: `The seat in ${plan} went another way this time. There are others`,
    off: item.why === "desk" ? `HowLocal took down ${plan}` : `${who} called off ${plan}`,
    removed: `You're no longer in ${plan}`,
    heart: Number(item.why) > 1 ? `${who} and others like your review of ${item.title} (${item.why} so far)` : `${who} likes your review of ${item.title}`,
    answer: `${who} said something about your review of ${item.title}`,
    answer_too: `${who} wrote below the review of ${item.title} too`,
    media_no: `A picture in your review of ${item.title} can't be shown. ${item.why || "It broke the house rules."}`,
    review_no: `Your review of ${item.title} was taken down. It broke the house rules.`,
    review_back: item.review ? `We looked again: your review of ${item.title} is back.` : `We looked again: you can write about ${item.title} again.`,
    photo_no: `One of your photos can't be shown. ${item.why || "It broke the house rules."}`,
    warning: "Something you did broke the house rules. Please read them again. Next time your profile is paused.",
    report_done: item.why === "action" ? "Thanks for your report. We looked and took action." : "Thanks for your report. We looked, and it doesn't break the rules.",
  }[item.kind];
  return text ? { text, tab: onFeed(item) ? "feed" : "meetups", icon: { photo_no: "camera", media_no: "camera", warning: "shield", review_no: "shield", review_back: "flag", report_done: "shield", off: "close", heart: "heart", answer: "talk", answer_too: "talk" }[item.kind] || "calendar" } : null;
}

// News about a review belongs on the Feed, everything else on Meetups.
export const onFeed = (item) => ["heart", "answer", "answer_too", "media_no", "review_no", "review_back"].includes(item.kind);

export const cameLine = (n) => (n > 0 ? `Came to ${n} ${n === 1 ? "meetup" : "meetups"}` : "New to meetups");

export { people as peopleCount };

/* ---- reviews ---- */

// "Went Saturday", "Went Dec 12", "Went Dec 12, 2025"
const LONG = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
export function wentLine(day, now = Date.now()) {
  const today = laClock(now).key;
  if (day === today) return "Went today";
  if (day === addDays(today, -1)) return "Went yesterday";
  const p = dayParts(day, now);
  if (day > addDays(today, -7) && day < today) return `Went ${LONG[p.weekday]}`;
  return `Went ${p.month} ${p.num}${day.slice(0, 4) === today.slice(0, 4) ? "" : `, ${day.slice(0, 4)}`}`;
}

// What somebody could write about, by the kind of place: the grey words in the box.
const STARTERS = {
  eat: "What did you get? Where should people sit? When is it quiet?",
  coffee: "What did you get? Good for work, or for a long talk?",
  sweets: "Which flavor? Worth the line?",
  bakery: "What was still warm? What time should people come?",
  drinks: "What did you get? How loud is it? Who would like it?",
  market: "What do they have that nobody else has?",
  books: "What did you find? Do they let you sit and read?",
  music: "What did you find? Can you listen before you buy?",
  style: "What did you find? How are the prices and the sizes?",
};
export const starters = (group) => STARTERS[group] || "What did you find? What should people know before they go?";
