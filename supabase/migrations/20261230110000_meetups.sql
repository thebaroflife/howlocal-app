-- HowLocal: people, their photos, and meetups.
--
-- Everything is kept in the schema "hl", which nobody outside can reach. The app can only call the functions in
-- "public" at the end of this file, and each of them checks who is asking. There is no way to ask for a list of
-- people. What the functions answer and the words for each refusal are described in docs/community.md.

create schema if not exists hl;
revoke all on schema hl from public;
create extension if not exists http with schema extensions;

/* ---------- what is kept ---------- */

create table hl.settings (key text primary key, value text not null);
insert into hl.settings (key, value) values
  ('open', 'yes'),                                                             -- 'no' closes everything at once
  ('listings', 'https://thebaroflife.github.io/howlocal-app/data/places'),     -- the app's own list of spots
  ('tile', '0.02'),                                                            -- how that list is cut up (index.json)
  ('rules', '2026-12-30'),                                                     -- the house rules people agree to
  ('room', '1000000000'),                                                      -- bytes of photos and videos on the free plan
  ('tidied', '2000-01-01');

-- One row per person who finished a profile. The birth date is checked once and never stored.
create table hl.people (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  town text not null default '',
  line text not null default '',
  face text not null default 'f01',            -- the drawn face, for whoever shows no photo
  step smallint not null default 0,            -- "How local are you?", as counted on their phone
  came integer not null default 0,             -- meetups where somebody else said they were there
  paused boolean not null default false,
  pause_why text not null default '',                  -- 'report' when a report did it by itself, 'desk' when a person did
  rules text not null,                         -- which house rules they agreed to
  adult_at timestamptz not null default now(), -- when they passed the age check
  made_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);

-- Up to three photos of themselves. Others see one only after it was checked ('ok').
create table hl.photos (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references hl.people (id) on delete cascade,
  path text not null unique,
  tag text not null default '',                        -- the fingerprint of the very file that was put up
  pos smallint not null default 1,
  state text not null default 'waiting' check (state in ('waiting', 'ok', 'no')),
  why text not null default '',
  made_at timestamptz not null default now(),
  checked_at timestamptz,
  checked_by uuid
);
create index on hl.photos (person);
create index on hl.photos (state) where state = 'waiting';

-- The spots people meet at, copied from the app's own published list the first time one is used.
create table hl.places (
  id text primary key,
  name text not null,
  lat double precision not null,
  lon double precision not null,
  grp text not null,
  label text not null,
  addr text not null default '',
  hours text not null default '',
  checked_at timestamptz not null default now()
);

create table hl.meetups (
  id uuid primary key default gen_random_uuid(),
  planner uuid not null references hl.people (id) on delete cascade,
  place text not null references hl.places (id),
  at timestamptz not null,
  title text not null,
  note text not null default '',
  size smallint not null check (size between 2 and 8), -- everybody, the planner too
  ask boolean not null default false,                  -- the planner says yes to each person first
  state text not null default 'on' check (state in ('on', 'off')),
  made_at timestamptz not null default now(),
  off_at timestamptz
);
create index on hl.meetups (at) where state = 'on';
create index on hl.meetups (planner, at);

create table hl.seats (
  meetup uuid not null references hl.meetups (id) on delete cascade,
  person uuid not null references hl.people (id) on delete cascade,
  state text not null check (state in ('asked', 'in', 'out', 'no', 'removed')),
  made_at timestamptz not null default now(),
  in_at timestamptz,
  read_to bigint not null default 0,                   -- the last message they have seen
  told_at timestamptz,                                 -- when they said who came
  primary key (meetup, person)
);
create index on hl.seats (person);

create table hl.talk (
  id bigint generated always as identity primary key,
  meetup uuid not null references hl.meetups (id) on delete cascade,
  person uuid references hl.people (id) on delete set null,
  words text not null,
  careful boolean not null default false,              -- mentions money or moving to another app
  gone boolean not null default false,                 -- out of sight: after a report, or taken down
  down boolean not null default false,                 -- taken down by the desk
  at timestamptz not null default now()
);
create index on hl.talk (meetup, id);

create table hl.came (
  meetup uuid not null references hl.meetups (id) on delete cascade,
  about uuid not null references hl.people (id) on delete cascade,
  by uuid not null references hl.people (id) on delete cascade,
  primary key (meetup, about, by)
);

-- What somebody should hear about: an ask, a yes, a plan that was called off.
create table hl.news (
  id bigint generated always as identity primary key,
  person uuid not null references hl.people (id) on delete cascade,
  kind text not null,
  meetup uuid references hl.meetups (id) on delete set null,
  title text not null default '',
  who uuid references hl.people (id) on delete set null,
  why text not null default '',
  read boolean not null default false,
  at timestamptz not null default now()
);
create index on hl.news (person, id desc);

create table hl.blocks (
  by uuid not null references hl.people (id) on delete cascade,
  who uuid not null references hl.people (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (by, who),
  check (by <> who)
);
create index on hl.blocks (who);

-- A report keeps its own copy of what was reported, so it can still be read when the original is gone.
create table hl.reports (
  id bigint generated always as identity primary key,
  by uuid,
  about uuid,
  kind text not null check (kind in ('person', 'photo', 'meetup', 'talk')),
  ref text not null default '',
  meetup uuid,
  why text not null,
  words text not null default '',
  copy jsonb not null default '{}',
  state text not null default 'open' check (state in ('open', 'done')),
  outcome text not null default '',
  at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid
);
create index on hl.reports (state, at);
create index on hl.reports (about);

-- Letters to the desk from anybody, with or without a profile: take down a private photo of me, a child is in danger,
-- something copied from me, a review of my shop, or a question. The number is the case number they get.
create table hl.letters (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('private', 'child', 'copyright', 'shop', 'appeal', 'question')),
  name text not null default '',
  reach text not null default '',
  words text not null,
  person uuid,
  mark text not null default '',                       -- a fingerprint of where it came from, to stop floods
  state text not null default 'open' check (state in ('open', 'done')),
  at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid
);
create index on hl.letters (state, at);

-- Exact copies of a photo that was taken down for good can't be put up again.
create table hl.bad_files (tag text primary key, at timestamptz not null default now());

create table hl.moderators (person uuid primary key references hl.people (id) on delete cascade);
-- Fingerprints of the email addresses of people who were removed, so they can't come straight back. `until` is for
-- somebody who deleted a paused account: they stay out until the desk has looked, 60 days at most.
create table hl.barred (mail text primary key, who uuid, until timestamptz, at timestamptz not null default now());
-- How often somebody did something lately, to stop floods. Emptied after two days.
create table hl.acts (person uuid not null, what text not null, at timestamptz not null default now());
create index on hl.acts (person, what, at);
-- Words that never belong here (hard) and words that ask for a warning (not hard), as fingerprints.
create table hl.words (mark text primary key, hard boolean not null default true);
insert into hl.words (mark) values
  ('0033728f0fbc83a0f022'), ('01c06291df2a58e02f00'), ('02220db0f7239e9c3895'), ('044eb98b18769b887d5a'),
  ('0508a634445d401652d0'), ('0515b9e67e0e8306381c'), ('05b71b9303ad6c74e623'), ('066e6872d9312d7153bf'),
  ('08a841e996781e9e77d3'), ('0ce875d620076b533c6e'), ('0f28c4960d96647e77e7'), ('102626eace2d12939928'),
  ('11618a00f039995c82ba'), ('11cf8376a1575fdcbe1c'), ('120f6e5b4ea32f65bda6'), ('12e6274e4309293e2d48'),
  ('158869a97379229b7681'), ('16ea09fc78ca83ca502c'), ('17a110e5332848721f27'), ('17bde8b4064612e266ea'),
  ('1835efb512949f54e038'), ('18d0f9c28d8c75f733ad'), ('1b37f78044d5b8571131'), ('1e02eec4f1095143be28'),
  ('22fc75e65a0e9d343240'), ('27a62b68179c96f50c67'), ('27ff9edf2536061ad343'), ('2944474a2c8b8c375dbc'),
  ('2b5fb5b4fe28c57848b6'), ('2c5468c380cabdf97967'), ('2d66da9f764ef58ceb72'), ('3011afcf6014f73e6395'),
  ('333f7618092958c75b8c'), ('33740da8a87dc7defbdb'), ('341d56384afc0f47b34c'), ('39c7ad800c5792108f33'),
  ('3b1e0d7c5dd45583867e'), ('402f7ebd98864afed481'), ('4140197ec7959b1c0674'), ('41b4d5e85655f1b35e00'),
  ('4250c0f1a20027a0a1b0'), ('45cd3e1bb472d8e285a1'), ('4c58f5d5fe92c3ed1846'), ('4d9128c239659d26be11'),
  ('4dc9418555a26aa694ef'), ('517ae3f73216da641d8d'), ('5468b428a6b190fd0eb8'), ('566ef33a4c996c24f6dc'),
  ('566f532d486c947709d3'), ('58d5ed002eca1b4fdc4f'), ('59cc3cb8a42973019cdd'), ('5af6e7f08d4bfea30f09'),
  ('5b3ae48be122f7ed19b4'), ('5f6b813514a4f1e2e903'), ('61a696d2d224fea7fc62'), ('64fab7987c4a2fc3b90e'),
  ('6556c1a58444e10f074e'), ('6577be77529947bf04c4'), ('665cb762e3bc03d078de'), ('6a1434eef95646478ac6'),
  ('6d1833779e389477ac67'), ('6e96d94f39a37dcf6e60'), ('701d6943ae042badbeb7'), ('70e4043b678ff365b637'),
  ('70fc4b74eac4319f1f55'), ('7122c9a14ba2d20ebb6e'), ('74305616b2bc16c06f19'), ('76f0362224621511964a'),
  ('7875e526ba78c09ff03f'), ('793922ac29bcc4f3e3e5'), ('7e85c676fd97d370e230'), ('7fcbaa12e2aca2753a05'),
  ('82159dd02870c13ec30e'), ('82e695c9e75f5bc67dee'), ('85580f904474c32c4d82'), ('867d78976655050c6f36'),
  ('87595db4d28ba64dff0a'), ('8947dbf35e890bf4ef56'), ('8c5c04391361cbf4afd7'), ('8cd51f6265cf511bc8e0'),
  ('8e6740a5526b00be54e2'), ('8f5083e3e5c7dc8932f2'), ('908ada823720127cf28f'), ('9156dd2db0e3331e24ec'),
  ('937d56e49744d20669ab'), ('96efbc43a462ab9d9c6a'), ('98b52c4b6b7d1f48e747'), ('98d44e13f455d916674d'),
  ('9915ba2d822280f22c28'), ('99ec68fed53dd6fc0363'), ('9a22e5ed9042eb73110d'), ('9ae315a94e428a7ee3b5'),
  ('9e0cc3ac15e85ac0c396'), ('a38a73ed1bbbccdc2544'), ('a448294a6283de8a4438'), ('a6ee0e6b8b6a6ba1287f'),
  ('a76d588d0047e3b04340'), ('a9e4ba6a8c661826ebfa'), ('ab26f6966ee37fdf3b66'), ('ad6cacf3af98d07bf480'),
  ('b3cec2f6ece2cef2abef'), ('b9c4682d9f631546f007'), ('ba6fb01a93edd5964eee'), ('ba79229c14881e61b795'),
  ('bb209d506bb8b17815af'), ('bc86e3cd94a18e6232a4'), ('bd331fb1d24298f52943'), ('c1cabb6f6e431f9c4dea'),
  ('c2c3b68b48832afd9a4d'), ('c74677aba35aef499bbe'), ('c91d7a2081dc6d69a99e'), ('cc02032349c833ac5e97'),
  ('d067075bc9d8def2dabf'), ('d0a32ecf89f3c0ce7965'), ('d3c75401b551ed8d6d0b'), ('d516dbecbf6a8cb4d281'),
  ('d7d34a40733b781818e4'), ('da0a6b1b9213d48ff10c'), ('da5214d0ffb6f96c8230'), ('db775d1df73f2886f1bc'),
  ('dc675e448132fd2a4fed'), ('dcb50ee3659fb7420864'), ('dcd2ee35085fdfb0dc8c'), ('dd32831e9d5f3da30c30'),
  ('deef980036ada7c49813'), ('e273db21d19ee957f90c'), ('e5fa94453a925017e514'), ('e7282d82ac6c9ebf6968'),
  ('e742d17ff490c87e19d0'), ('e90bbde34c98c34cbe1b'), ('ee6f01a92dd8063b3236'), ('eef3bd091670c3447022'),
  ('ef9bd733a9c5bada4949'), ('eff26b18165ece9cd159'), ('f64c6fad9c3c8b576272'), ('f6952d6eef555ddd87ac'),
  ('f9d0d9b18ae9033a5ea3'), ('fdfa5f8b9a004c9c7313');
insert into hl.words (mark, hard) values
  ('081051d6f856fbd46ddb', false), ('0de62a1e8b8aafc6ab1b', false), ('3f40462915a3e6026a4d', false), ('598aa5e2d9557cce8e7c', false),
  ('6b88c087247aa2f07ee1', false), ('8139e763e2cd1cef18ea', false), ('87f7a01549bbb3c1adc0', false), ('bc826c7af2aec7d8444c', false),
  ('c6816dc95102dc486050', false), ('cafaad8980a6f6b0d22e', false), ('d79ea19e3e204e1c3b67', false), ('da2f073e06f78938166f', false),
  ('ec8202b6f9fb16f9e26b', false);

-- No table can be read or written from outside, even if somebody opens the schema by mistake one day.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'hl' loop
    execute format('alter table hl.%I enable row level security', t.tablename);
    execute format('revoke all on hl.%I from anon, authenticated', t.tablename);
  end loop;
end $$;

/* ---------- helpers, for the functions below only ---------- */

-- Refuses, with a short code that the app turns into a sentence.
create function hl.fail(code text) returns void language plpgsql set search_path = '' as $$
begin raise exception using message = code, errcode = 'P0001'; end $$;

create function hl.setting(name text) returns text language sql stable set search_path = '' as $$
  select value from hl.settings where key = name $$;

create function hl.is_mod() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from hl.moderators where person = (select auth.uid())) $$;

-- The person asking. Refuses when they aren't signed in, have no profile, or are paused.
create function hl.need() returns hl.people language plpgsql stable set search_path = '' as $$
declare p hl.people;
begin
  if hl.setting('open') <> 'yes' then perform hl.fail('closed'); end if;
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  select * into p from hl.people where id = auth.uid();
  if p.id is null then perform hl.fail('no_profile'); end if;
  if p.paused then perform hl.fail('paused'); end if;
  return p;
end $$;

-- True when one of the two blocked the other.
create function hl.apart(one uuid, other uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from hl.blocks b where (b.by = one and b.who = other) or (b.by = other and b.who = one)) $$;

create function hl.count_act(deed text, per_minute int, per_day int) returns void language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || deed, 0)); -- one after the other, or many at once would slip through
  if (select count(*) from hl.acts a where a.person = auth.uid() and a.what = deed and a.at > now() - interval '1 day') >= per_day then perform hl.fail('tomorrow'); end if;
  if (select count(*) from hl.acts a where a.person = auth.uid() and a.what = deed and a.at > now() - interval '1 minute') >= per_minute then perform hl.fail('slow_down'); end if;
  insert into hl.acts (person, what) values (auth.uid(), deed);
end $$;

create function hl.miles(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 3958.7613 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)))) $$;

-- Does a text have a word from the list? Looks at single words and at two in a row ("tele gram").
create function hl.has_word(words text, only_hard boolean) returns boolean language sql stable set search_path = '' as $$
  with raw as (
    select regexp_replace(translate(lower(w), '013457@$!', 'oieastasi'), '[^a-z]', '', 'g') as t, n
    from regexp_split_to_table(words, '[^[:alnum:]@$!'']+') with ordinality as s(w, n)
  ), one as (
    select t, row_number() over (order by n) as n from raw where t <> ''
  ), tokens as (
    select t from one union all select a.t || b.t from one a join one b on b.n = a.n + 1
  ), forms as (
    select t from tokens
    union select regexp_replace(t, '(.)\1{2,}', '\1', 'g') from tokens
    union select regexp_replace(t, '(.)\1{2,}', '\1\1', 'g') from tokens
  )
  select exists (
    select 1 from forms f join hl.words w on w.mark = left(encode(extensions.digest(f.t, 'sha256'), 'hex'), 20)
    where w.hard = only_hard) $$;

-- Tidies something a person typed and refuses what doesn't belong. `chat` lets contact details through.
create function hl.clean(words text, least_ int, most int, chat boolean default false) returns text
language plpgsql stable set search_path = '' as $$
declare t text;
begin
  t := regexp_replace(coalesce(words, ''), '[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]', '', 'g');
  t := btrim(regexp_replace(regexp_replace(t, '[ \t\u00A0]+', ' ', 'g'), '\s*\n\s*(\n\s*)*', E'\n', 'g'), E' \n');
  if not chat then t := replace(t, E'\n', ' '); end if;
  if char_length(t) < least_ then perform hl.fail('empty'); end if;
  if char_length(t) > most then perform hl.fail('too_long'); end if;
  if not chat and (t ~* '[^\s@]+@[^\s@]+\.[a-z]{2,}' or t ~ '(\+?\d[\s().-]*){9,}') then perform hl.fail('contact'); end if;
  -- An email address isn't a link.
  if regexp_replace(t, '[^\s@/]+@[^\s@/]+\.[a-z]{2,}', ' ', 'gi') ~* '(https?:|www\.|[a-z0-9-]\.(com|net|org|info|app|link|xyz|ru|cn|shop|site|online|gg|ly|tv|biz|club|vip|top|io)(/|[^a-z]|$))' then
    perform hl.fail('link');
  end if;
  if hl.has_word(t, true) then perform hl.fail('words'); end if;
  return t;
end $$;

-- An email address, so that small changes ("a.b+c@gmail.com") don't make a new one, as a fingerprint.
create function hl.mail_mark(mail text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(
    case when lower(mail) ~ '@(gmail|googlemail)\.com$'
      then replace(split_part(split_part(lower(mail), '@', 1), '+', 1), '.', '') || '@gmail.com'
      else split_part(split_part(lower(mail), '@', 1), '+', 1) || '@' || split_part(lower(mail), '@', 2) end, 'sha256'), 'hex') $$;

-- How a person looks next to something they said or joined.
create function hl.face(p hl.people) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'face', p.face, 'step', p.step, 'came', p.came,
    'photo', (select f.path from hl.photos f where f.person = p.id and f.state = 'ok' order by f.pos, f.made_at limit 1)) $$;

create function hl.taken(which uuid) returns int language sql stable set search_path = '' as $$
  select count(*)::int from hl.seats where meetup = which and state = 'in' $$;

create function hl.tell(whom uuid, what text, m hl.meetups, about uuid default null, reason text default '') returns void
language sql set search_path = '' as $$
  insert into hl.news (person, kind, meetup, title, who, why) values (whom, what, (m).id, coalesce((m).title, ''), about, reason) $$;

-- A meetup as the list shows it. Names and faces are only for people with a profile (`member`).
create function hl.card(m hl.meetups, viewer uuid, member boolean) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  spot hl.places;
  seat hl.seats;
  seated int := hl.taken(m.id);
  faces jsonb := '[]';
begin
  select * into spot from hl.places where id = m.place;
  if viewer is not null then select * into seat from hl.seats where meetup = m.id and person = viewer; end if;
  if member then
    select coalesce(jsonb_agg(hl.face(p) order by (p.id = m.planner) desc, s.in_at), '[]') into faces
    from hl.seats s join hl.people p on p.id = s.person
    where s.meetup = m.id and s.state = 'in' and not p.paused and not hl.apart(p.id, viewer);
  end if;
  return jsonb_build_object(
    'id', m.id, 'title', m.title, 'at', m.at, 'size', m.size, 'ask', m.ask, 'state', m.state, 'in', seated,
    'place', jsonb_build_object('id', spot.id, 'name', spot.name, 'lat', spot.lat, 'lon', spot.lon, 'group', spot.grp,
                                'label', spot.label, 'addr', spot.addr, 'hours', spot.hours),
    'people', faces,
    'more', seated - jsonb_array_length(faces),
    'me', case when viewer = m.planner then 'planner' else coalesce(seat.state, '') end,
    'asks', case when viewer = m.planner then (select count(*) from hl.seats a where a.meetup = m.id and a.state = 'asked') else 0 end,
    -- Only what can still be read: the talk opens until a day after.
    'unread', case when seat.state = 'in' and now() < m.at + interval '1 day'
      then (select count(*) from hl.talk t where t.meetup = m.id and t.id > seat.read_to and not t.gone
              and t.person is distinct from viewer and (t.person is null or not hl.apart(t.person, viewer))) else 0 end,
    'told', seat.told_at is not null);
end $$;

-- The spot somebody wants to meet at, from the app's own published list. A place that isn't in the app can't be used,
-- whatever the phone says: that is what keeps meetups out of people's homes. When the list was asked and said no, this
-- answers with `refused` instead of failing, so that the try stays counted: a failure would undo that too.
create function hl.spot(want text, at_lat double precision, at_lon double precision, out known hl.places, out refused text)
language plpgsql set search_path = '' as $$
declare
  answer extensions.http_response;
  line jsonb;
  cut double precision := hl.setting('tile')::double precision;
begin
  if want is null or want !~ '^[nwre][0-9]{1,14}$' or at_lat is null or at_lon is null
     or at_lat not between 32 and 43 or at_lon not between -125 and -114 then perform hl.fail('not_in_app'); end if;
  select * into known from hl.places where id = want and checked_at > now() - interval '14 days';
  if known.id is not null then return; end if;
  -- Three lookups at a time for everybody together, four seconds each: they can't hold up the rest of the app.
  if not (pg_try_advisory_xact_lock(1230, 1) or pg_try_advisory_xact_lock(1230, 2) or pg_try_advisory_xact_lock(1230, 3)) then
    refused := 'listing_check';
    return;
  end if;
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '4');
    answer := extensions.http_get(hl.setting('listings') || '/' || floor(at_lat / cut)::int || '/' || floor(at_lon / cut)::int || '.json');
    if answer.status = 200 then
      select row_ into line from jsonb_array_elements(answer.content::jsonb) as list(row_) where row_ ->> 0 = want limit 1;
    elsif answer.status <> 404 then
      refused := 'listing_check';
    end if;
  exception when others then refused := 'listing_check';
  end;
  if refused is null and line is null then refused := 'not_in_app'; end if;
  if refused is not null then return; end if;
  insert into hl.places (id, name, lat, lon, grp, label, addr, hours)
  values (want, line ->> 1, (line ->> 2)::double precision, (line ->> 3)::double precision, line ->> 5, line ->> 6,
          coalesce(line ->> 7, ''), coalesce(line ->> 8, ''))
  on conflict (id) do update set name = excluded.name, lat = excluded.lat, lon = excluded.lon, grp = excluded.grp,
    label = excluded.label, addr = excluded.addr, hours = excluded.hours, checked_at = now();
  select * into known from hl.places where id = want;
end $$;

-- Calls a meetup off and tells everybody who was in or had asked.
create function hl.call_off_(m hl.meetups, reason text default '') returns void language plpgsql set search_path = '' as $$
begin
  update hl.meetups set state = 'off', off_at = now() where id = m.id and state = 'on';
  if found then
    insert into hl.news (person, kind, meetup, title, who, why)
    select s.person, 'off', m.id, m.title, m.planner, reason from hl.seats s
    where s.meetup = m.id and s.state in ('in', 'asked') and s.person <> m.planner;
  end if;
end $$;

-- Takes somebody out of everything that is still to come.
create function hl.clear_plans(whom uuid) returns void language plpgsql set search_path = '' as $$
declare m hl.meetups;
begin
  for m in select * from hl.meetups where planner = whom and state = 'on' and at > now() loop
    perform hl.call_off_(m);
  end loop;
  for m in select x.* from hl.meetups x join hl.seats s on s.meetup = x.id
           where s.person = whom and s.state in ('in', 'asked') and x.state = 'on' and x.at > now() and x.planner <> whom loop
    update hl.seats set state = 'out' where meetup = m.id and person = whom;
    perform hl.tell(m.planner, 'left', m, null);
  end loop;
end $$;

-- Takes an account away completely, also out of the sign-in log: that has the email address in it.
create function hl.erase(who uuid) returns void language plpgsql set search_path = '' as $$
declare mail_ text := (select u.email from auth.users u where u.id = who);
begin
  begin
    delete from auth.audit_log_entries a where a.payload ->> 'actor_id' = who::text or a.payload ->> 'actor_username' = mail_ or a.payload #>> '{traits,user_email}' = mail_;
  exception when insufficient_privilege or undefined_table then null; -- then the log is switched off, see docs/community.md
  end;
  delete from auth.users u where u.id = who;
end $$;

-- What nobody needs any more goes away by itself, once a day.
create function hl.tidy() returns void language plpgsql set search_path = '' as $$
begin
  update hl.settings set value = now()::text where key = 'tidied' and value::timestamptz < now() - interval '1 day';
  if not found then return; end if;
  delete from hl.talk t using hl.meetups m where t.meetup = m.id and m.at < now() - interval '30 days';
  delete from hl.acts where at < now() - interval '2 days';
  delete from hl.barred where until < now();
  delete from hl.news where at < now() - interval '60 days';
  delete from hl.meetups where at < now() - interval '1 year';
  delete from hl.reports where state = 'done' and done_at < now() - interval '1 year';
  delete from hl.letters where state = 'done' and done_at < now() - interval '1 year';
  -- Somebody typed an email address and never made a profile: a week later it is gone.
  perform hl.erase(u.id) from auth.users u where u.created_at < now() - interval '7 days' and not exists (select 1 from hl.people p where p.id = u.id);
  -- The sign-in log (address, internet address, browser) is kept for a month.
  begin delete from auth.audit_log_entries a where a.created_at < now() - interval '30 days';
  exception when insufficient_privilege or undefined_table then null;
  end;
end $$;

-- The worst reports put something out of sight at once, until somebody at the desk has looked.
create function hl.hides(why text) returns boolean language sql immutable set search_path = '' as $$
  select why in ('child', 'private', 'sexual', 'minor') $$;

-- True while an open report, other than this one, keeps something out of sight.
create function hl.held(kind_ text, ref_ text, but bigint default 0) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from hl.reports o where o.state = 'open' and o.id <> but and o.kind = kind_ and o.ref = ref_ and hl.hides(o.why)) $$;

-- The desk has looked at this very thing and found nothing wrong. Then the next report still reaches the desk, but it hides
-- nothing and pauses nobody by itself. Only somebody else who says that they are in it, or that a child is in danger, may
-- know more than the last one did.
create function hl.answered(kind_ text, ref_ text, why_ text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from hl.reports o where o.outcome = 'nothing' and o.kind = kind_ and o.ref = ref_
                 and (o."by" = auth.uid() or (o.why = why_ and why_ not in ('private', 'child')))) $$;

-- New photos for the desk. One that a report has put out of sight waits with that report.
create function hl.new_photos() returns setof hl.photos language sql stable set search_path = '' as $$
  select f.* from hl.photos f where f.state = 'waiting' and not hl.held('photo', f.path) $$;

create function hl.my_photos(whom uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'path', f.path, 'state', f.state, 'why', f.why) order by f.pos, f.made_at), '[]')
  from hl.photos f where f.person = whom $$;

-- The sign-in service lets anybody keep a megabyte of anything in their own account. The app uses none of it.
create function hl.no_luggage() returns trigger language plpgsql set search_path = '' as $$
begin
  new.raw_user_meta_data := '{}';
  return new;
end $$;
create trigger no_luggage before insert or update of raw_user_meta_data on auth.users for each row execute function hl.no_luggage();

/* ---------- photos: who may add, see and delete a file ---------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('people', 'people', false, 1500000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- What the file storage is doing at this moment. A photo is handed out one at a time, to somebody who may see it right
-- then. Everything else the storage can do stays shut: links that go on working after a block, lists of all folders
-- (which are the ids of people), and other ways to put a file where one was already checked.
create function hl.doing(variadic what text[]) returns boolean language sql stable set search_path = '' as $$
  select regexp_replace(coalesce(current_setting('storage.operation', true), ''), '^storage\.', '') = any (what) $$;

create function hl.file_tag(file text) returns text language sql stable set search_path = '' as $$
  select o.metadata ->> 'eTag' from storage.objects o where o.bucket_id = 'people' and o.name = file $$;

-- How full the free gigabyte is, from 0 to 1.
create function hl.full_up() returns double precision language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::double precision / hl.setting('room')::double precision from storage.objects o where o.bucket_id in ('people', 'reviews') $$;

-- True for a file that was put up by this person the way the app does it: a photo made small, and nothing that asks a
-- phone or a server on the way to keep it for longer than a day.
create function hl.fits(bucket text, file text, whose uuid, mime text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from storage.objects o where o.bucket_id = bucket and o.name = file and o.owner_id = whose::text and o.metadata ->> 'mimetype' = mime
                 and o.metadata ->> 'cacheControl' = 'private, max-age=86400' and (mime = 'video/mp4' or (o.metadata ->> 'size')::bigint <= 1500000)) $$;

-- Their own folder only, with a profile, and never more than a few files. A name is used once: a file that was put up
-- can't be swapped for another one later.
create function hl.may_add(file text) returns boolean language sql stable security definer set search_path = '' as $$
  select hl.doing('object.upload')
     and file ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$')
     and exists (select 1 from hl.people p where p.id = (select auth.uid()) and not p.paused)
     and not exists (select 1 from hl.photos f where f.path = file)
     and (select count(*) from storage.objects o where o.bucket_id = 'people' and o.name like (select auth.uid())::text || '/%') < 12
     and hl.full_up() < 0.98 $$;

-- Your own folder (to add, list and delete), and other people's photos once they were checked: the very file that was
-- checked, not across a block, not from somebody who is paused, and not while everything is closed.
create function hl.may_see(file text) returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
    (hl.doing('object.get_authenticated', 'object.upload', 'object.list', 'object.delete', 'object.delete_many')
      and (split_part(file, '/', 1) = (select auth.uid())::text or hl.is_mod()))
    or (hl.doing('object.get_authenticated') and hl.setting('open') = 'yes'
      and exists (select 1 from hl.photos f join hl.people p on p.id = f.person
                  where f.path = file and f.state = 'ok' and f.tag = hl.file_tag(file) and not p.paused
                    and exists (select 1 from hl.people me where me.id = (select auth.uid()) and not me.paused)
                    and not hl.apart(p.id, (select auth.uid()))))) $$;

-- A file that belongs to a child safety report has to be kept for a year. It is out of sight: only the desk can open it.
create function hl.kept(file text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from hl.reports r where r.why = 'child' and (r.ref = file or r.copy::text like '%' || file || '%')) $$;

create function hl.may_drop(file text) returns boolean language sql stable security definer set search_path = '' as $$
  select (split_part(file, '/', 1) = (select auth.uid())::text or hl.is_mod()) and not hl.kept(file) $$;

-- Takes a photo away, and every exact copy of it when it must not come back.
create function hl.drop_file(file text, reason text, for_good boolean) returns void language plpgsql set search_path = '' as $$
declare tag_ text := hl.file_tag(file); f hl.photos;
begin
  if for_good and tag_ is not null then insert into hl.bad_files (tag) values (tag_) on conflict do nothing; end if;
  for f in select x.* from hl.photos x where x.state <> 'no' and (x.path = file or (for_good and tag_ is not null and x.tag = tag_)) loop
    update hl.photos x set state = 'no', why = reason, checked_at = now(), checked_by = auth.uid() where x.id = f.id;
    insert into hl.news (person, kind, why) values (f.person, 'photo_no', reason);
  end loop;
end $$;

create policy "people add their own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'people' and hl.may_add(name));
create policy "people see checked photos" on storage.objects for select to authenticated
  using (bucket_id = 'people' and hl.may_see(name));
create policy "people delete their own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'people' and hl.may_drop(name));

/* ---------- what the app can call ---------- */

-- Everything about me: my profile, my meetups, my news.
create function public.hello(step int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  select * into me from hl.people where id = auth.uid();
  if me.id is null then
    return jsonb_build_object('person', null, 'news', '[]'::jsonb, 'mine', '[]'::jsonb, 'desk', null, 'open', hl.setting('open') = 'yes');
  end if;
  if me.seen_at < now() - interval '1 hour' or (hello.step between 0 and 5 and hello.step <> me.step) then
    update hl.people p set seen_at = now(), step = case when hello.step between 0 and 5 then hello.step else p.step end where p.id = me.id returning * into me;
  end if;
  perform hl.tidy();
  return jsonb_build_object(
    'open', hl.setting('open') = 'yes',
    'person', jsonb_build_object('id', me.id, 'name', me.name, 'town', me.town, 'line', me.line, 'face', me.face, 'step', me.step,
                                 'came', me.came, 'paused', me.paused, 'photos', hl.my_photos(me.id)),
    'news', (select coalesce(jsonb_agg(n.j order by n.id desc), '[]') from (
        select x.id, jsonb_build_object('id', x.id, 'kind', x.kind, 'at', x.at, 'read', x.read, 'meetup', x.meetup, 'title', x.title, 'why', x.why,
                 'who', (select hl.face(p) from hl.people p where p.id = x.who and not hl.apart(p.id, me.id))) as j
        from hl.news x where x.person = me.id order by x.id desc limit 30) n),
    'mine', (select coalesce(jsonb_agg(hl.card(m, me.id, not me.paused) order by m.at), '[]')
             from hl.meetups m join hl.seats s on s.meetup = m.id and s.person = me.id and s.state in ('in', 'asked')
             where m.at > now() - interval '7 days' and (m.state = 'on' or m.off_at > now() - interval '2 days')),
    'desk', case when hl.is_mod() then jsonb_build_object(
        'photos', (select count(*) from hl.new_photos()),
        'reports', (select count(*) from hl.reports where state = 'open') + (select count(*) from hl.letters where state = 'open')) end);
end $$;

-- Makes or changes my profile. The first time it needs a birth date and a yes to the house rules.
create function public.save_profile(profile jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me hl.people;
  born date;
  name_ text;
  town_ text;
  line_ text;
  face_ text;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  if hl.setting('open') <> 'yes' then perform hl.fail('closed'); end if;
  select * into me from hl.people where id = auth.uid();
  if me.paused then perform hl.fail('paused'); end if;
  perform hl.count_act('profile', 10, 60);
  name_ := hl.clean(profile ->> 'name', 1, 20);
  town_ := hl.clean(profile ->> 'town', 0, 30);
  line_ := hl.clean(profile ->> 'line', 0, 90);
  if name_ ~ '[0-9@#$%^&*()_+=\[\]{}|\\/<>:;"!?~`,]' or name_ !~ '[[:alpha:]]' then perform hl.fail('name'); end if;
  if town_ ~ '[0-9@#$%^&*()_+=\[\]{}|\\/<>:;"!?~`]' then perform hl.fail('town'); end if;
  face_ := coalesce(profile ->> 'face', me.face, 'f01');
  if face_ !~ '^f(0[1-9]|1[0-2])$' then perform hl.fail('face'); end if;
  if me.id is not null then
    update hl.people set name = name_, town = town_, line = line_, face = face_ where id = me.id;
    return public.hello();
  end if;
  if exists (select 1 from hl.barred b join auth.users u on b.mail = hl.mail_mark(u.email) where u.id = auth.uid() and (b.until is null or b.until > now())) then perform hl.fail('barred'); end if;
  begin born := (profile ->> 'born')::date; exception when others then born := null; end;
  if born is null or born < date '1900-01-01' or born > current_date then perform hl.fail('born'); end if;
  if born + interval '18 years' > (now() at time zone 'America/Los_Angeles') then
    -- Under 18: nothing is kept, not even the email address.
    perform hl.erase(auth.uid());
    return jsonb_build_object('young', true);
  end if;
  if coalesce(profile ->> 'rules', '') <> 'true' then perform hl.fail('rules'); end if;
  insert into hl.people (id, name, town, line, face, step, rules)
  values (auth.uid(), name_, town_, line_, face_, least(5, greatest(0, coalesce((profile ->> 'step')::int, 0))), hl.setting('rules'));
  return public.hello();
end $$;

-- A photo of mine that was just uploaded. Three at most.
create function public.add_photo(path text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need();
begin
  perform 1 from hl.people p where p.id = me.id for update; -- one at a time, so that three stays three
  perform hl.count_act('photo', 8, 20);
  if add_photo.path is null or not hl.fits('people', add_photo.path, me.id, 'image/jpeg') then perform hl.fail('no_file'); end if;
  if exists (select 1 from hl.bad_files b where b.tag = hl.file_tag(add_photo.path)) then perform hl.fail('not_this_photo'); end if;
  if (select count(*) from hl.photos f where f.person = me.id) >= 3 then perform hl.fail('three'); end if;
  insert into hl.photos (person, path, tag, pos)
  values (me.id, add_photo.path, hl.file_tag(add_photo.path), coalesce((select max(f.pos) from hl.photos f where f.person = me.id), 0) + 1) on conflict do nothing;
  return hl.my_photos(me.id);
end $$;

create function public.drop_photo(photo uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  delete from hl.photos f where f.id = drop_photo.photo and f.person = auth.uid();
  return hl.my_photos(auth.uid());
end $$;

-- The one that goes in the circle.
create function public.first_photo(photo uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need();
begin
  update hl.photos f set pos = case when f.id = first_photo.photo then 0 else o.n end
  from (select g.id, row_number() over (order by g.pos, g.made_at) as n from hl.photos g where g.person = me.id) o
  where o.id = f.id and exists (select 1 from hl.photos x where x.id = first_photo.photo and x.person = me.id);
  return hl.my_photos(me.id);
end $$;

-- Somebody's profile, for people with a profile of their own.
create function public.person(who uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me hl.people := hl.need(); p hl.people;
begin
  select * into p from hl.people where id = person.who;
  if p.id is null or (p.paused and p.id <> me.id) or exists (select 1 from hl.blocks b where b.by = p.id and b.who = me.id) then perform hl.fail('gone'); end if;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'town', p.town, 'line', p.line, 'face', p.face, 'step', p.step, 'came', p.came,
    'since', to_char(p.made_at at time zone 'America/Los_Angeles', 'YYYY-MM'),
    'photos', (select coalesce(jsonb_agg(f.path order by f.pos, f.made_at), '[]') from hl.photos f where f.person = p.id and f.state = 'ok'),
    'planned', (select coalesce(jsonb_agg(hl.card(m, me.id, true) order by m.at), '[]') from hl.meetups m where m.planner = p.id and m.state = 'on' and m.at > now()),
    'me', p.id = me.id,
    'blocked', exists (select 1 from hl.blocks b where b.by = me.id and b.who = p.id));
end $$;

-- The meetups that are coming up, the nearest day first. Anybody can see the plans; only people with a profile see who is in.
create function public.meetups(near jsonb default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  member boolean := exists (select 1 from hl.people p where p.id = auth.uid() and not p.paused);
  lat_ double precision := (near ->> 'lat')::double precision;
  lon_ double precision := (near ->> 'lon')::double precision;
begin
  perform hl.tidy();
  if hl.setting('open') <> 'yes' then return jsonb_build_object('open', false, 'meetups', '[]'::jsonb); end if;
  return jsonb_build_object('open', true, 'meetups', (
    select coalesce(jsonb_agg(hl.card(row(x.id, x.planner, x.place, x.at, x.title, x.note, x.size, x.ask, x.state, x.made_at, x.off_at)::hl.meetups, viewer, member)
                              || jsonb_build_object('dist', x.dist) order by x.at), '[]')
    from (
      select m.*, case when lat_ is not null and lon_ is not null then hl.miles(lat_, lon_, s.lat, s.lon) end as dist
      from hl.meetups m join hl.places s on s.id = m.place join hl.people p on p.id = m.planner
      where m.state = 'on' and m.at > now() - interval '30 minutes' and not p.paused
        and (viewer is null or not hl.apart(p.id, viewer))
      order by (case when lat_ is null or hl.miles(lat_, lon_, s.lat, s.lon) <= 100 then 0 else 1 end), m.at
      limit 80) x));
end $$;

create function public.meetup(id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  member boolean := exists (select 1 from hl.people p where p.id = auth.uid() and not p.paused);
  m hl.meetups;
  mine text;
begin
  select * into m from hl.meetups x where x.id = meetup.id;
  if m.id is null or (viewer is not null and hl.apart(m.planner, viewer)) then perform hl.fail('gone'); end if;
  select s.state into mine from hl.seats s where s.meetup = m.id and s.person = viewer;
  if m.state = 'off' and coalesce(mine, '') not in ('in', 'asked') then perform hl.fail('gone'); end if;
  if (select p.paused from hl.people p where p.id = m.planner) then perform hl.fail('gone'); end if;
  return hl.card(m, viewer, member) || jsonb_build_object(
    'note', case when member then m.note else '' end,
    'planner', case when member then m.planner end,
    'waiting', case when viewer = m.planner then (
        select coalesce(jsonb_agg(hl.face(p) || jsonb_build_object('line', p.line, 'town', p.town) order by s.made_at), '[]')
        from hl.seats s join hl.people p on p.id = s.person where s.meetup = m.id and s.state = 'asked' and not p.paused and not hl.apart(p.id, viewer)) else '[]'::jsonb end,
    'talk', coalesce(mine = 'in', false) and now() < m.at + interval '1 day');
end $$;

create function public.plan_meetup(plan jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me hl.people := hl.need();
  spot record;
  m hl.meetups;
  when_ timestamptz;
  hour_ int;
  size_ int := coalesce((plan ->> 'size')::int, 2);
  title_ text := hl.clean(plan ->> 'title', 3, 60);
  note_ text := hl.clean(plan ->> 'note', 0, 240);
begin
  begin when_ := date_trunc('minute', (plan ->> 'at')::timestamptz); exception when others then when_ := null; end;
  if when_ is null then perform hl.fail('when'); end if;
  if when_ < now() + interval '30 minutes' then perform hl.fail('too_soon'); end if;
  if when_ > now() + interval '45 days' then perform hl.fail('too_far'); end if;
  hour_ := extract(hour from when_ at time zone 'America/Los_Angeles');
  if hour_ < 6 or hour_ > 22 then perform hl.fail('hours'); end if;
  if size_ not between 2 and 8 then perform hl.fail('size'); end if;
  perform 1 from hl.people p where p.id = me.id for update;
  -- The same plan twice is one plan: the answer got lost on the way and somebody tapped again.
  select * into m from hl.meetups x
  where x.planner = me.id and x.state = 'on' and x.place = plan #>> '{place,id}' and x.at = when_ and x.title = title_ and x.size = size_ limit 1;
  if m.id is not null then return public.meetup(m.id); end if;
  if (select count(*) from hl.meetups x where x.planner = me.id and x.state = 'on' and x.at > now()) >= 3 then perform hl.fail('three_plans'); end if;
  perform hl.count_act('plan', 3, 8);
  spot := hl.spot(plan #>> '{place,id}', (plan #>> '{place,lat}')::double precision, (plan #>> '{place,lon}')::double precision);
  if spot.refused is not null then return jsonb_build_object('refused', spot.refused); end if;
  insert into hl.meetups (planner, place, at, title, note, size, ask)
  values (me.id, (spot.known).id, when_, title_, note_, size_, size_ = 2 or coalesce((plan ->> 'ask')::boolean, false)) returning * into m;
  insert into hl.seats (meetup, person, state, in_at) values (m.id, me.id, 'in', now());
  return public.meetup(m.id);
end $$;

create function public.call_off(meetup uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m hl.meetups;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  select * into m from hl.meetups x where x.id = call_off.meetup for update;
  if m.id is null or m.planner <> auth.uid() then perform hl.fail('not_yours'); end if;
  if m.at < now() then perform hl.fail('over'); end if;
  perform hl.call_off_(m);
  return public.hello();
end $$;

-- "I'm in", or "Can I come?" when the planner says yes to each person first.
create function public.join_meetup(meetup uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); m hl.meetups; was text;
begin
  select * into m from hl.meetups x where x.id = join_meetup.meetup for update;
  if m.id is null or m.state <> 'on' or hl.apart(m.planner, me.id) or (select p.paused from hl.people p where p.id = m.planner) then perform hl.fail('gone'); end if;
  if m.at < now() then perform hl.fail('over'); end if;
  select s.state into was from hl.seats s where s.meetup = m.id and s.person = me.id;
  if was in ('in', 'asked') then return public.meetup(m.id); end if;
  -- Nobody ends up at a table with somebody they blocked. They are not told why.
  if was in ('no', 'removed') or exists (select 1 from hl.seats s where s.meetup = m.id and s.state = 'in' and hl.apart(s.person, me.id)) then perform hl.fail('not_this_one'); end if;
  if hl.taken(m.id) >= m.size then perform hl.fail('full'); end if;
  perform hl.count_act('join', 6, 25);
  insert into hl.seats (meetup, person, state, in_at, read_to)
  values (m.id, me.id, case when m.ask then 'asked' else 'in' end, case when m.ask then null else now() end,
          coalesce((select max(t.id) from hl.talk t where t.meetup = m.id), 0))
  on conflict on constraint seats_pkey do update set state = excluded.state, in_at = excluded.in_at, made_at = now(), read_to = excluded.read_to;
  perform hl.tell(m.planner, case when m.ask then 'asked' else 'joined' end, m, me.id);
  return public.meetup(m.id);
end $$;

create function public.answer_ask(meetup uuid, who uuid, yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); m hl.meetups;
begin
  select * into m from hl.meetups x where x.id = answer_ask.meetup for update;
  if m.id is null or m.planner <> me.id then perform hl.fail('not_yours'); end if;
  if m.state <> 'on' then perform hl.fail('gone'); end if;
  if not exists (select 1 from hl.seats s join hl.people p on p.id = s.person
                 where s.meetup = m.id and s.person = answer_ask.who and s.state = 'asked' and not p.paused) then perform hl.fail('gone'); end if;
  if answer_ask.yes then
    if m.at < now() then perform hl.fail('over'); end if;
    if hl.taken(m.id) >= m.size then perform hl.fail('full'); end if;
    if exists (select 1 from hl.seats s where s.meetup = m.id and s.state = 'in' and hl.apart(s.person, answer_ask.who)) then perform hl.fail('not_this_one'); end if;
    update hl.seats s set state = 'in', in_at = now() where s.meetup = m.id and s.person = answer_ask.who;
    perform hl.tell(answer_ask.who, 'yes', m, me.id);
  else
    update hl.seats s set state = 'no' where s.meetup = m.id and s.person = answer_ask.who;
    perform hl.tell(answer_ask.who, 'no', m);
  end if;
  return public.meetup(m.id);
end $$;

create function public.leave_meetup(meetup uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m hl.meetups; was text;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  select * into m from hl.meetups x where x.id = leave_meetup.meetup for update;
  if m.id is null then perform hl.fail('gone'); end if;
  if m.planner = auth.uid() then perform hl.fail('call_it_off'); end if;
  select s.state into was from hl.seats s where s.meetup = m.id and s.person = auth.uid();
  if was not in ('in', 'asked') or was is null then return public.hello(); end if;
  if m.at < now() then perform hl.fail('over'); end if;
  update hl.seats s set state = 'out' where s.meetup = m.id and s.person = auth.uid();
  if was = 'in' and m.state = 'on' then perform hl.tell(m.planner, 'left', m, auth.uid()); end if;
  return public.hello();
end $$;

-- The planner takes somebody out. They can't come back into this one.
create function public.take_out(meetup uuid, who uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); m hl.meetups;
begin
  select * into m from hl.meetups x where x.id = take_out.meetup for update;
  if m.id is null or m.planner <> me.id or take_out.who = me.id then perform hl.fail('not_yours'); end if;
  update hl.seats s set state = 'removed' where s.meetup = m.id and s.person = take_out.who and s.state in ('in', 'asked');
  if found and m.state = 'on' and m.at > now() then perform hl.tell(take_out.who, 'removed', m); end if;
  return public.meetup(m.id);
end $$;

-- The talk of a meetup, only for the people who are in.
create function public.talk(meetup uuid, after bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); m hl.meetups; list jsonb;
begin
  select x.* into m from hl.meetups x join hl.seats s on s.meetup = x.id where x.id = talk.meetup and s.person = me.id and s.state = 'in';
  if m.id is null then perform hl.fail('not_in'); end if;
  select coalesce(jsonb_agg(q.j order by q.id), '[]') into list from (
    select t.id, jsonb_build_object('id', t.id, 'at', t.at, 'words', case when t.gone then '' else t.words end, 'gone', t.gone, 'careful', t.careful,
             'who', (select hl.face(p) from hl.people p where p.id = t.person)) as j
    from hl.talk t where t.meetup = m.id and t.id > coalesce(talk.after, 0) and (t.person is null or not hl.apart(t.person, me.id))
    order by t.id desc limit 200) q;
  update hl.seats s set read_to = greatest(s.read_to, coalesce((select max(t.id) from hl.talk t where t.meetup = m.id), 0))
  where s.meetup = m.id and s.person = me.id and s.read_to < coalesce((select max(t.id) from hl.talk t where t.meetup = m.id), 0);
  return jsonb_build_object('talk', list, 'open', m.state = 'on' and now() < m.at + interval '1 day');
end $$;

create function public.say(meetup uuid, words text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); m hl.meetups; t text; new_ bigint;
begin
  select x.* into m from hl.meetups x join hl.seats s on s.meetup = x.id where x.id = say.meetup and s.person = me.id and s.state = 'in';
  if m.id is null then perform hl.fail('not_in'); end if;
  if m.state <> 'on' or now() > m.at + interval '1 day' then perform hl.fail('talk_closed'); end if;
  t := hl.clean(say.words, 1, 500, true);
  perform hl.count_act('say', 12, 300);
  -- The same words again within a minute: the answer got lost on the way and somebody tapped again.
  select x.id into new_ from hl.talk x where x.meetup = m.id and x.person = me.id and x.words = t and x.at > now() - interval '1 minute' order by x.id desc limit 1;
  if new_ is not null then return public.talk(m.id, new_ - 1); end if;
  insert into hl.talk (meetup, person, words, careful) values (m.id, me.id, t, hl.has_word(t, false)) returning id into new_;
  return public.talk(m.id, new_ - 1);
end $$;

-- After a meetup, everybody who was in can say who came. The first time somebody else says so, it counts.
create function public.who_came(meetup uuid, people uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); m hl.meetups; one uuid;
begin
  select x.* into m from hl.meetups x join hl.seats s on s.meetup = x.id where x.id = who_came.meetup and s.person = me.id and s.state = 'in' for update of x;
  if m.id is null or m.state <> 'on' then perform hl.fail('not_in'); end if;
  if now() < m.at then perform hl.fail('not_yet'); end if;
  if now() > m.at + interval '7 days' then perform hl.fail('over'); end if;
  for one in select distinct s.person from hl.seats s where s.meetup = m.id and s.state = 'in' and s.person <> me.id and s.person = any (who_came.people) loop
    if not exists (select 1 from hl.came c where c.meetup = m.id and c.about = one) then
      update hl.people p set came = p.came + 1 where p.id = one;
    end if;
    insert into hl.came (meetup, about, by) values (m.id, one, me.id) on conflict do nothing;
  end loop;
  update hl.seats s set told_at = now() where s.meetup = m.id and s.person = me.id;
  return public.hello();
end $$;

create function public.news_read() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  update hl.news set read = true where person = auth.uid() and not read;
end $$;

-- After a block neither of the two sees the other. Answers with the plans they still share, to leave or not.
create function public.block_person(who uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m hl.meetups; knew uuid[] := '{}';
begin
  if auth.uid() is null or not exists (select 1 from hl.people p where p.id = auth.uid()) then perform hl.fail('no_profile'); end if;
  if block_person.who = auth.uid() or not exists (select 1 from hl.people p where p.id = block_person.who) then perform hl.fail('gone'); end if;
  insert into hl.blocks (by, who) values (auth.uid(), block_person.who) on conflict do nothing;
  -- Out of my own plans, and out of the way in theirs.
  for m in select * from hl.meetups x where x.planner = auth.uid() and x.state = 'on' and x.at > now() loop
    update hl.seats s set state = 'removed' where s.meetup = m.id and s.person = block_person.who and s.state in ('in', 'asked');
    if found then knew := knew || m.id; end if;
  end loop;
  update hl.seats s set state = 'out' from hl.meetups x
  where s.meetup = x.id and x.planner = block_person.who and s.person = auth.uid() and s.state in ('in', 'asked') and x.at > now();
  return jsonb_build_object('shared', (
    select coalesce(jsonb_agg(hl.card(x, auth.uid(), true) order by x.at), '[]') from hl.meetups x
    where x.state = 'on' and x.at > now()
      and exists (select 1 from hl.seats a where a.meetup = x.id and a.person = auth.uid() and a.state = 'in')
      and exists (select 1 from hl.seats b where b.meetup = x.id and b.person = block_person.who and b.state = 'in')),
    -- My own plans they were in or asked for: they still know when and where.
    'mine', (select coalesce(jsonb_agg(hl.card(x, auth.uid(), true) order by x.at), '[]') from hl.meetups x where x.id = any (knew)));
end $$;

create function public.unblock_person(who uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  delete from hl.blocks b where b.by = auth.uid() and b.who = unblock_person.who;
end $$;

create function public.blocked_people() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'face', p.face) order by b.at desc), '[]')
          from hl.blocks b join hl.people p on p.id = b.who where b.by = auth.uid());
end $$;

-- Tells the desk about a person, one of their photos, a meetup or something that was said.
-- about: { kind, id, meetup, why, words }
create function public.report(about jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  kind_ text := about ->> 'kind';
  why_ text := about ->> 'why';
  id_ text := btrim(about ->> 'id');
  said text := left(regexp_replace(coalesce(about ->> 'words', ''), '[\u0001-\u0008\u000B-\u001F]', '', 'g'), 600);
  whom uuid;
  copy_ jsonb;
  meet uuid;
  known boolean;
begin
  if auth.uid() is null or not exists (select 1 from hl.people p where p.id = auth.uid()) then perform hl.fail('no_profile'); end if;
  if why_ is null or why_ not in ('child', 'young', 'minor', 'private', 'unsafe', 'rude', 'sexual', 'fake', 'money', 'no_show', 'other') then perform hl.fail('why'); end if;
  if not hl.is_mod() then
    perform hl.count_act('report', 5, 20);
    if why_ in ('child', 'young') then perform hl.count_act('report_now', 2, 3); end if;
  end if;
  if char_length(id_) > 120 then perform hl.fail('gone'); end if;
  if kind_ = 'person' then
    select p.id, to_jsonb(p) - 'rules' - 'adult_at' || jsonb_build_object('photos', hl.my_photos(p.id)) into whom, copy_ from hl.people p where p.id = id_::uuid;
  elsif kind_ = 'photo' then
    select f.person, to_jsonb(f) into whom, copy_ from hl.photos f where f.path = id_ and (f.state = 'ok' or (f.state = 'waiting' and hl.is_mod()));
  elsif kind_ = 'meetup' then
    select m.planner, to_jsonb(m) || jsonb_build_object('spot', (select s.name from hl.places s where s.id = m.place)), m.id into whom, copy_, meet from hl.meetups m where m.id = id_::uuid;
  elsif kind_ = 'talk' then
    -- Only somebody who can read the talk can report from it. The lines around it come along.
    select t.person, to_jsonb(t) || jsonb_build_object('around', (
             select jsonb_agg(jsonb_build_object('who', a.person, 'words', a.words, 'at', a.at) order by a.id) from hl.talk a where a.meetup = t.meetup and a.id between t.id - 15 and t.id + 5)), t.meetup
      into whom, copy_, meet from hl.talk t join hl.seats s on s.meetup = t.meetup and s.person = auth.uid() and s.state = 'in' where t.id = id_::bigint;
  end if;
  if whom is null or whom = auth.uid() then perform hl.fail('gone'); end if;
  if meet is null and about ->> 'meetup' is not null then
    select s.meetup into meet from hl.seats s where s.meetup = (about ->> 'meetup')::uuid and s.person = auth.uid();
  end if;
  insert into hl.reports (by, about, kind, ref, meetup, why, words, copy) values (auth.uid(), whom, kind_, id_, meet, why_, said, copy_);
  -- The worst things are out of sight at once, until somebody at the desk has looked.
  known := hl.answered(kind_, id_, why_);
  if hl.hides(why_) and not known then
    if kind_ = 'photo' then update hl.photos f set state = 'waiting' where f.path = id_ and f.state = 'ok';
    elsif kind_ = 'talk' then update hl.talk t set gone = true where t.id = id_::bigint;
    end if;
  end if;
  -- A child in danger, somebody who may be under 18, or three different people in a month: paused until the desk has looked.
  if not exists (select 1 from hl.moderators d where d.person = whom)
     and ((why_ in ('child', 'young') and not known) or (select count(distinct r.by) from hl.reports r where r.about = whom and r.at > now() - interval '30 days' and r.outcome is distinct from 'nothing') >= 3) then
    update hl.people p set paused = true, pause_why = 'report' where p.id = whom and not p.paused;
    if found then perform hl.clear_plans(whom); end if;
  end if;
  return jsonb_build_object('thanks', true);
end $$;

-- A letter to the desk, from anybody. letter: { kind, name, reach, words }. Answers with the case number.
create function public.write_to_desk(letter jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  kind_ text := letter ->> 'kind';
  words_ text := btrim(left(regexp_replace(coalesce(letter ->> 'words', ''), '[\u0001-\u0008\u000B-\u001F]', '', 'g'), 2000));
  reach_ text := btrim(left(coalesce(letter ->> 'reach', ''), 120));
  name_ text := btrim(left(coalesce(letter ->> 'name', ''), 80));
  from_ text := coalesce(current_setting('request.headers', true)::jsonb ->> 'cf-connecting-ip', split_part(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ',', 1), '');
  mark_ text;
  rush_ text[] := case when letter ->> 'kind' in ('private', 'child') then array['private', 'child'] else array['copyright', 'shop', 'appeal', 'question'] end;
  new_ bigint;
begin
  if kind_ is null or kind_ not in ('private', 'child', 'copyright', 'shop', 'appeal', 'question') then perform hl.fail('what'); end if;
  if char_length(words_) < 5 then perform hl.fail('empty'); end if;
  if kind_ in ('private', 'copyright', 'shop') and name_ = '' then perform hl.fail('name'); end if;
  if kind_ <> 'child' and reach_ = '' and auth.uid() is null then perform hl.fail('reach'); end if;
  -- One connection has a whole block of the long kind of addresses: that counts as one sender.
  from_ := regexp_replace(from_, '^::ffff:', '', 'i');
  begin if from_ like '%:%' then from_ := network(set_masklen(from_::inet, 64))::text; end if; exception when others then null; end;
  mark_ := encode(extensions.digest(from_ || current_date::text || hl.setting('listings'), 'sha256'), 'hex');
  perform pg_advisory_xact_lock(1230, 9); -- one after the other, or many at once would slip through
  -- Six a day from one person or one place. Letters from strangers also have a limit for all of them together, and
  -- questions can't use up the room for urgent ones.
  if (select count(*) from hl.letters l where l.at > now() - interval '1 day' and case when auth.uid() is null then l.person is null and l.mark = mark_ else l.person = auth.uid() end) >= 6
     or (auth.uid() is null and (select count(*) from hl.letters l where l.person is null and l.kind = any (rush_) and l.at > now() - interval '1 hour') >= case when 'child' = any (rush_) then 300 else 60 end)
  then perform hl.fail('slow_down'); end if;
  insert into hl.letters (kind, name, reach, words, person, mark) values (kind_, name_, reach_, words_, auth.uid(), mark_) returning id into new_;
  return jsonb_build_object('case', new_);
end $$;

-- Deletes me and everything about me. The app deletes the photo files first.
create function public.delete_account() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  -- Somebody who is paused, or reported for something serious, can't start over by deleting and signing up again.
  if exists (select 1 from hl.people p where p.id = auth.uid() and p.paused)
     or exists (select 1 from hl.reports r where r.about = auth.uid() and r.state = 'open' and r.why in ('child', 'young', 'private', 'unsafe', 'sexual')) then
    insert into hl.barred (mail, who, until) select hl.mail_mark(u.email), u.id, now() + interval '60 days' from auth.users u where u.id = auth.uid() and u.email is not null on conflict do nothing;
  end if;
  if exists (select 1 from hl.people p where p.id = auth.uid()) then perform hl.clear_plans(auth.uid()); end if;
  delete from hl.talk t where t.person = auth.uid();
  perform hl.erase(auth.uid());
  return jsonb_build_object('deleted', true);
end $$;

/* ---------- the desk: whoever looks after HowLocal ---------- */

create function hl.need_mod() returns void language plpgsql stable set search_path = '' as $$
begin if not hl.is_mod() then perform hl.fail('not_yours'); end if; end $$;

-- Files of photos that can go: taken down, never used for a day, or left behind by somebody who is gone.
create function hl.loose_photos() returns table (name text) language sql stable set search_path = '' as $$
  with loose as materialized (
    select s.name, s.created_at from storage.objects s left join hl.photos f on f.path = s.name
    where s.bucket_id = 'people' and (f.state = 'no' or (f.id is null and s.created_at < now() - interval '1 day')
          or not exists (select 1 from hl.people p where p.id::text = split_part(s.name, '/', 1))))
  select l.name from loose l order by l.created_at $$;

create function public.desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  return jsonb_build_object(
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'path', f.path, 'at', f.made_at, 'who', hl.face(p)) order by f.made_at), '[]')
               from (select * from hl.new_photos() order by made_at limit 60) f join hl.people p on p.id = f.person),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'why', r.why, 'words', r.words, 'at', r.at, 'copy', r.copy,
                    'by', (select hl.face(p) from hl.people p where p.id = r.by),
                    'about', (select hl.face(p) || jsonb_build_object('paused', p.paused, 'since', p.made_at,
                                'reports', (select count(*) from hl.reports o where o.about = p.id)) from hl.people p where p.id = r.about))
                  order by (r.why in ('child', 'young', 'minor', 'private', 'unsafe')) desc, r.at), '[]')
                from (select * from hl.reports where state = 'open' order by (why in ('child', 'young', 'minor', 'private', 'unsafe')) desc, at limit 60) r),
    'letters', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'name', l.name, 'reach', l.reach, 'words', l.words, 'at', l.at,
                    'who', (select hl.face(p) from hl.people p where p.id = l.person)) order by (l.kind in ('private', 'child')) desc, l.at), '[]')
                from (select * from hl.letters where state = 'open' order by (kind in ('private', 'child')) desc, at limit 60) l),
    'paused', (select coalesce(jsonb_agg(hl.face(p) order by p.name), '[]') from hl.people p where p.paused),
    -- Photo files that can go: taken down, or left behind by somebody who is gone. The desk's screen deletes them,
    -- because only the file storage itself may do that.
    'files', (select coalesce(jsonb_agg(o.name), '[]') from (
        select l.name from hl.loose_photos() l where not hl.kept(l.name) limit 100) o),
    'open', hl.setting('open') = 'yes');
end $$;

-- People by their first name, with all their photos: for a letter that says "the second photo on Diego's profile".
create function public.desk_find(name text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare want text := lower(btrim(coalesce(desk_find.name, '')));
begin
  perform hl.need_mod();
  if want = '' then return '[]'::jsonb; end if;
  if want like '%@%' and exists (select 1 from hl.barred b where b.mail = hl.mail_mark(want) and (b.until is null or b.until > now())) then
    return jsonb_build_array(jsonb_build_object('barred', true, 'mail', want));
  end if;
  return (select coalesce(jsonb_agg(hl.face(p) || jsonb_build_object('town', p.town, 'line', p.line, 'paused', p.paused, 'since', p.made_at, 'photos', hl.my_photos(p.id),
                    'reports', (select count(*) from hl.reports o where o.about = p.id)) order by p.name, p.made_at), '[]')
          from (select * from hl.people x
                where case when want like '%@%' then x.id in (select u.id from auth.users u where lower(u.email) = want) else starts_with(lower(x.name), want) end
                order by x.name, x.made_at limit 40) p);
end $$;

-- Lets an email address back in: somebody was removed by mistake, or was right to ask for another look.
create function public.desk_letin(mail text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  delete from hl.barred b where b.mail = hl.mail_mark(lower(btrim(desk_letin.mail)));
  if not found then perform hl.fail('gone'); end if;
  return jsonb_build_object('done', true);
end $$;

create function public.desk_letter(letter bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  update hl.letters l set state = 'done', done_at = now(), done_by = auth.uid() where l.id = desk_letter.letter and l.state = 'open';
  return public.desk();
end $$;

-- Closes or opens planning, joining and talking for everybody. Reports, blocks and deleting an account always work.
create function public.desk_switch(open boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  update hl.settings set value = case when desk_switch.open then 'yes' else 'no' end where key = 'open';
  return public.desk();
end $$;

-- Says yes or no to a photo. `for_good` also takes every exact copy down, and keeps it from coming back.
create function public.desk_photo(photo uuid, ok boolean, why text default '', for_good boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f hl.photos;
begin
  perform hl.need_mod();
  select * into f from hl.photos x where x.id = desk_photo.photo;
  if f.id is null then perform hl.fail('gone'); end if;
  if desk_photo.ok then update hl.photos x set state = case when hl.held('photo', x.path) then 'waiting' else 'ok' end, why = '', checked_at = now(), checked_by = auth.uid() where x.id = f.id;
  else perform hl.drop_file(f.path, left(coalesce(desk_photo.why, ''), 120), coalesce(desk_photo.for_good, false)); end if;
  return public.desk();
end $$;

create function public.desk_person(who uuid, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  if exists (select 1 from hl.moderators d where d.person = desk_person.who) then perform hl.fail('not_yours'); end if;
  if what = 'pause' then
    update hl.people p set paused = true, pause_why = 'desk' where p.id = desk_person.who;
    if found then perform hl.clear_plans(desk_person.who); end if;
  elsif what = 'unpause' then
    update hl.people p set paused = false, pause_why = '' where p.id = desk_person.who;
    delete from hl.barred b where b.who = desk_person.who and b.until is not null; -- they had left already
  elsif what = 'warn' then
    insert into hl.news (person, kind) select p.id, 'warning' from hl.people p where p.id = desk_person.who;
  elsif what = 'remove' then
    if exists (select 1 from hl.people p where p.id = desk_person.who) then
      insert into hl.barred (mail, who) select hl.mail_mark(u.email), u.id from auth.users u where u.id = desk_person.who and u.email is not null
      on conflict (mail) do update set who = excluded.who, until = null;
      perform hl.clear_plans(desk_person.who);
      delete from hl.talk t where t.person = desk_person.who;
      perform hl.erase(desk_person.who);
    else update hl.barred b set until = null where b.who = desk_person.who; -- they had left already
    end if;
  else perform hl.fail('what'); end if;
  return public.desk();
end $$;

-- Closes reports, and answers the people who sent them.
create function hl.close_reports(which bigint[], what text) returns void language plpgsql set search_path = '' as $$
begin
  insert into hl.news (person, kind, why)
  select distinct p.id, 'report_done', case what when 'nothing' then 'no_rule' else 'action' end
  from hl.reports r join hl.people p on p.id = r."by" where r.id = any (which) and r.state = 'open' and p.id <> auth.uid();
  update hl.reports r set state = 'done', outcome = what, done_at = now(), done_by = auth.uid() where r.id = any (which) and r.state = 'open';
end $$;

-- Closes a report. what: 'nothing', 'take_down' (the photo, the plan or the words), 'warn' and 'pause' (that too, and the
-- person hears about it or is paused), or 'remove' (the person). Everybody who reported the same thing is answered, but a
-- child in danger is always looked at by itself.
create function public.desk_report(report bigint, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r hl.reports; m hl.meetups; closed bigint[];
begin
  perform hl.need_mod();
  select * into r from hl.reports x where x.id = desk_report.report and x.state = 'open' for update;
  if r.id is null then perform hl.fail('gone'); end if;
  if what not in ('nothing', 'take_down', 'warn', 'pause', 'remove') or (what = 'take_down' and r.kind = 'person') then perform hl.fail('what'); end if;
  closed := array[r.id];
  if what in ('take_down', 'warn', 'pause') then
    if r.kind = 'photo' then
      perform hl.drop_file(r.ref, 'It broke the house rules.', hl.hides(r.why));
    elsif r.kind = 'meetup' then
      select * into m from hl.meetups x where x.id = r.ref::uuid for update;
      if m.id is not null then perform hl.call_off_(m, 'desk'); end if;
    elsif r.kind = 'talk' then
      update hl.talk t set gone = true, down = true where t.id = r.ref::bigint;
    end if;
    if r.kind <> 'person' then
      closed := closed || array(select o.id from hl.reports o where o.state = 'open' and o.kind = r.kind and o.ref = r.ref and (o.why <> 'child' or r.why = 'child'));
    end if;
  elsif what = 'remove' then
    closed := closed || array(select o.id from hl.reports o where o.state = 'open' and o.about = r.about);
  else
    -- It was fine after all: what was hidden at once comes back, unless another report still hides it or it was taken down.
    if r.kind = 'photo' then update hl.photos f set state = 'ok' where f.path = r.ref and f.state = 'waiting' and f.checked_at is not null and not hl.held('photo', r.ref, r.id); end if;
    if r.kind = 'talk' then update hl.talk t set gone = false where t.id = r.ref::bigint and not t.down and not hl.held('talk', r.ref, r.id); end if;
    if not exists (select 1 from hl.reports o where o.about = r.about and o.state = 'open' and o.id <> r.id) then
      update hl.people p set paused = false, pause_why = '' where p.id = r.about and p.paused and p.pause_why = 'report';
      delete from hl.barred b where b.who = r.about and b.until is not null; -- they had left already
    end if;
  end if;
  if what in ('warn', 'pause', 'remove') and r.about is not null then perform public.desk_person(r.about, what); end if;
  perform hl.close_reports(closed, what);
  return public.desk();
end $$;

/* ---------- who may call what ---------- */

revoke execute on all functions in schema hl from public, anon, authenticated;
grant usage on schema hl to authenticated; -- for the three photo rules above, and nothing else
grant execute on function hl.may_add(text), hl.may_see(text), hl.may_drop(text) to authenticated;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('hello','save_profile','add_photo','drop_photo','first_photo','person','meetups','meetup','plan_meetup','call_off',
             'join_meetup','answer_ask','leave_meetup','take_out','talk','say','who_came','news_read','block_person','unblock_person','blocked_people',
             'report','write_to_desk','delete_account','desk','desk_photo','desk_person','desk_report','desk_letter','desk_switch','desk_find','desk_letin') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname in ('meetups', 'meetup', 'write_to_desk') then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
