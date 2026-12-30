-- HowLocal: reviews of spots, with photos and short videos, and what people write below them (the Feed).
--
-- Comes after the meetups file and uses its helpers. Anybody can read reviews, with the first name and the drawn face
-- of whoever wrote them. Writing one, a heart or an answer needs a profile. A photo or video is seen by nobody else
-- until a person at the desk has looked at it.

/* ---------- what is kept ---------- */

-- One review per person and spot. It can be changed later.
create table hl.reviews (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references hl.people (id) on delete cascade,
  place text not null references hl.places (id),
  again boolean not null,                              -- would they go back?
  words text not null default '',
  went date,                                           -- the day they were there, when they said so
  feed boolean not null default true,                  -- on the Feed too, or only at the spot
  gone boolean not null default false,                 -- out of sight: after a report, or taken down
  down boolean not null default false,                 -- taken down by the desk
  made_at timestamptz not null default now(),
  changed_at timestamptz,
  unique (person, place)
);
create index on hl.reviews (place, made_at desc);
create index on hl.reviews (made_at desc) where feed and not gone;

-- Up to four photos, or three and one video. `poster` is the still of a video.
create table hl.media (
  id uuid primary key default gen_random_uuid(),
  review uuid not null references hl.reviews (id) on delete cascade,
  person uuid not null references hl.people (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  path text not null unique,
  tag text not null default '',                        -- the fingerprint of the very file that was put up
  poster text not null default '',
  poster_tag text not null default '',
  w int not null default 0,
  h int not null default 0,
  secs int not null default 0,
  state text not null default 'waiting' check (state in ('waiting', 'ok', 'no')),
  why text not null default '',
  made_at timestamptz not null default now(),
  checked_at timestamptz,
  checked_by uuid
);
create index on hl.media (review);
create index on hl.media (poster) where poster <> '';
create index on hl.media (made_at) where state = 'waiting';

create table hl.hearts (
  review uuid not null references hl.reviews (id) on delete cascade,
  person uuid not null references hl.people (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (review, person)
);
create index on hl.hearts (person);

create table hl.answers (
  id bigint generated always as identity primary key,
  review uuid not null references hl.reviews (id) on delete cascade,
  person uuid not null references hl.people (id) on delete cascade,
  words text not null,
  careful boolean not null default false,
  gone boolean not null default false,
  down boolean not null default false,
  at timestamptz not null default now()
);
create index on hl.answers (review, id);
create index on hl.answers (person);

-- Somebody whose review was taken down can't write about that spot again, also not after deleting it.
create table hl.shut (
  person uuid not null references hl.people (id) on delete cascade,
  place text not null references hl.places (id),
  at timestamptz not null default now(),
  primary key (person, place)
);

alter table hl.news add column review uuid references hl.reviews (id) on delete cascade;
alter table hl.reports drop constraint reports_kind_check;
alter table hl.reports add constraint reports_kind_check check (kind in ('person', 'photo', 'meetup', 'talk', 'review', 'media', 'answer'));

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'hl' loop
    execute format('alter table hl.%I enable row level security', t.tablename);
    execute format('revoke all on hl.%I from anon, authenticated', t.tablename);
  end loop;
end $$;

/* ---------- the files ---------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reviews', 'reviews', false, 9000000, array['image/jpeg', 'video/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function hl.media_tag(file text) returns text language sql stable set search_path = '' as $$
  select o.metadata ->> 'eTag' from storage.objects o where o.bucket_id = 'reviews' and o.name = file $$;

-- A file lies in the folder of its review. The folder of a person would tell strangers which reviews are by the same one.
-- A name is used once: a file that was put up is never replaced by another one, because it may have been checked already.
create function hl.may_add_media(file text) returns boolean language sql stable security definer set search_path = '' as $$
  select hl.doing('object.upload')
     and file ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|mp4)$'
     and exists (select 1 from hl.reviews r join hl.people p on p.id = r.person where r.id::text = split_part(file, '/', 1) and p.id = (select auth.uid()) and not p.paused and not r.gone)
     and not exists (select 1 from hl.media m where m.path = file)
     and not exists (select 1 from hl.media m where m.poster = file and m.poster <> '')
     and (select count(*) from storage.objects o where o.bucket_id = 'reviews' and o.owner_id = (select auth.uid())::text
            and not exists (select 1 from hl.media m where m.path = o.name) and not exists (select 1 from hl.media m where m.poster = o.name and m.poster <> '')) < 12
     and hl.full_up() < case when file like '%.mp4' then 0.85 else 0.95 end $$;

create function hl.may_see_media(file text, whose text) returns boolean language sql stable security definer set search_path = '' as $$
  select (hl.doing('object.get_authenticated') and hl.setting('open') = 'yes'
          and exists (select 1 from hl.media m join hl.reviews r on r.id = m.review join hl.people p on p.id = m.person
                      where ((m.path = file and m.tag = hl.media_tag(file)) or (m.poster = file and file <> '' and m.poster_tag = hl.media_tag(file)))
                        and m.state = 'ok' and not r.gone and not p.paused
                        and ((select auth.uid()) is null or not hl.apart(p.id, (select auth.uid())))))
      or (hl.doing('object.get_authenticated', 'object.upload', 'object.list', 'object.delete', 'object.delete_many')
          and (select auth.uid()) is not null and (whose = (select auth.uid())::text or hl.is_mod())) $$;

create function hl.may_drop_media(file text, whose text) returns boolean language sql stable security definer set search_path = '' as $$
  select (whose = (select auth.uid())::text or hl.is_mod()) and not hl.kept(file) $$;

create policy "people add photos and videos to reviews" on storage.objects for insert to authenticated
  with check (bucket_id = 'reviews' and hl.may_add_media(name));
create policy "anybody sees checked photos and videos" on storage.objects for select to anon, authenticated
  using (bucket_id = 'reviews' and hl.may_see_media(name, owner_id));
create policy "people delete their own photos and videos" on storage.objects for delete to authenticated
  using (bucket_id = 'reviews' and hl.may_drop_media(name, owner_id));

/* ---------- taking pictures down ---------- */

-- Remembers fingerprints that must not come back, and answers with them.
create function hl.never_again(tags text[]) returns text[] language plpgsql set search_path = '' as $$
declare real_ text[] := array(select distinct t from unnest(tags) t where t <> '');
begin
  insert into hl.bad_files (tag) select t from unnest(real_) t on conflict do nothing;
  return real_;
end $$;

-- Takes down these files and every exact copy of them (`tags`), on profiles and in reviews. The still of a video counts
-- too. Whoever put one up hears about it, unless their whole review was taken down: then they heard about that.
create function hl.take_off(files text[], tags text[], reason text) returns void language plpgsql set search_path = '' as $$
declare f hl.photos; m hl.media;
begin
  for f in select x.* from hl.photos x where x.state <> 'no' and (x.path = any (files) or x.tag = any (tags)) loop
    update hl.photos x set state = 'no', why = reason, checked_at = now(), checked_by = auth.uid() where x.id = f.id;
    insert into hl.news (person, kind, why) values (f.person, 'photo_no', reason);
  end loop;
  for m in select x.* from hl.media x where x.state <> 'no' and (x.path = any (files) or x.tag = any (tags) or x.poster_tag = any (tags)) loop
    update hl.media x set state = 'no', why = reason, checked_at = now(), checked_by = auth.uid() where x.id = m.id;
    insert into hl.news (person, kind, review, title, why)
    select m.person, 'media_no', r.id, s.name, reason from hl.reviews r join hl.places s on s.id = r.place where r.id = m.review and not r.down;
  end loop;
end $$;

create or replace function hl.drop_file(file text, reason text, for_good boolean) returns void language plpgsql set search_path = '' as $$
declare tags_ text[] := '{}';
begin
  if for_good then tags_ := hl.never_again(array[hl.file_tag(file), (select f.tag from hl.photos f where f.path = file)]); end if;
  perform hl.take_off(array[file], tags_, reason);
end $$;

create function hl.drop_media_(file text, reason text, for_good boolean) returns void language plpgsql set search_path = '' as $$
declare tags_ text[] := '{}'; m hl.media;
begin
  if for_good then
    select * into m from hl.media x where x.path = file;
    tags_ := hl.never_again(array[hl.media_tag(file), m.tag, m.poster_tag]);
  end if;
  perform hl.take_off(array[file], tags_, reason);
end $$;

-- Takes a whole review down. Its pictures go with it, and it can't be written again. Its writer still sees it.
create function hl.take_down_review(which uuid, for_good boolean) returns void language plpgsql set search_path = '' as $$
declare r hl.reviews; file text;
begin
  select * into r from hl.reviews x where x.id = which for update;
  if r.id is null then return; end if;
  update hl.reviews x set gone = true, down = true where x.id = r.id;
  insert into hl.shut (person, place) values (r.person, r.place) on conflict do nothing;
  for file in select x.path from hl.media x where x.review = r.id and x.state <> 'no' loop perform hl.drop_media_(file, 'It broke the house rules.', for_good); end loop;
  if not r.down then insert into hl.news (person, kind, review, title) select r.person, 'review_no', r.id, s.name from hl.places s where s.id = r.place; end if;
end $$;

-- New pictures in reviews for the desk. One that a report has put out of sight waits with that report.
create function hl.new_media() returns setof hl.media language sql stable set search_path = '' as $$
  select m.* from hl.media m where m.state = 'waiting' and not hl.held('media', m.path) and not hl.held('review', m.review::text) $$;

/* ---------- helpers ---------- */

-- Somebody as strangers may see them: a first name and a drawn face, nothing to open.
create function hl.face_for(p hl.people, member boolean) returns jsonb language sql stable set search_path = '' as $$
  select case when member then hl.face(p) else jsonb_build_object('id', null, 'name', p.name, 'face', p.face, 'step', p.step, 'came', 0, 'photo', null) end $$;

create function hl.is_member() returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from hl.people p where p.id = (select auth.uid()) and not p.paused) $$;

create function hl.may_read(r hl.reviews, viewer uuid) returns boolean language sql stable set search_path = '' as $$
  select (r).person is not distinct from viewer
      or (not (r).gone and exists (select 1 from hl.people p where p.id = (r).person and not p.paused) and (viewer is null or not hl.apart((r).person, viewer))) $$;

create function hl.answers_of(which uuid, viewer uuid, member boolean, since bigint, most int) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(j order by id), '[]') from (
    select a.id, jsonb_build_object('id', a.id, 'at', a.at, 'words', a.words, 'careful', a.careful, 'who', hl.face_for(p, member), 'me', p.id is not distinct from viewer) as j
    from hl.answers a join hl.people p on p.id = a.person
    where a.review = which and a.id > since and not a.gone and not p.paused and (viewer is null or not hl.apart(p.id, viewer))
    order by a.id desc limit most) x $$;

-- A review as the lists show it. The two newest answers come along.
create function hl.review_card(r hl.reviews, viewer uuid, member boolean) returns jsonb language plpgsql stable set search_path = '' as $$
declare spot hl.places; writer hl.people; own boolean := r.person is not distinct from viewer;
begin
  select * into spot from hl.places where id = r.place;
  select * into writer from hl.people where id = r.person;
  return jsonb_build_object(
    'id', r.id, 'at', r.made_at, 'changed', r.changed_at is not null, 'again', r.again, 'words', r.words, 'went', r.went, 'feed', r.feed,
    'gone', r.gone, 'down', r.down, 'me', own, 'who', hl.face_for(writer, member),
    'place', jsonb_build_object('id', spot.id, 'name', spot.name, 'lat', spot.lat, 'lon', spot.lon, 'group', spot.grp,
                                'label', spot.label, 'addr', spot.addr, 'hours', spot.hours),
    'media', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'path', m.path, 'poster', m.poster, 'w', m.w, 'h', m.h, 'secs', m.secs,
                                                           'state', m.state, 'why', case when own then m.why else '' end) order by m.made_at), '[]')
              from hl.media m where m.review = r.id and (m.state = 'ok' or own)),
    'hearts', (select count(*) from hl.hearts x where x.review = r.id),
    'hearted', exists (select 1 from hl.hearts x where x.review = r.id and x.person = viewer),
    'answers', (select count(*) from hl.answers a join hl.people p on p.id = a.person where a.review = r.id and not a.gone and not p.paused and (viewer is null or not hl.apart(p.id, viewer))),
    'last', hl.answers_of(r.id, viewer, member, 0, 2));
end $$;

-- News about a review. While somebody hasn't read the last one, it is brought up to date instead of adding another.
create function hl.tell_review(whom uuid, what text, which uuid, about uuid, count_ text default '') returns void language plpgsql set search_path = '' as $$
declare spot text := (select s.name from hl.reviews r join hl.places s on s.id = r.place where r.id = which);
begin
  if whom = about or hl.apart(whom, about) then return; end if;
  update hl.news n set who = about, at = now(), why = count_ where n.person = whom and n.kind = what and n.review = which and not n.read;
  if not found then insert into hl.news (person, kind, review, title, who, why) values (whom, what, which, spot, about, count_); end if;
end $$;

/* ---------- reading ---------- */

-- For the cards: the spots near here with a review: how many, how many would go back, three faces, and the newest checked
-- photos. The nearest 500, because every phone asks for this each time it starts. When there are more, `miles` says how
-- far these reach, so that the app doesn't call a spot behind that one without reviews.
create function public.spots_reviewed(near jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  lat_ double precision := (near ->> 'lat')::double precision;
  lon_ double precision := (near ->> 'lon')::double precision;
begin
  if hl.setting('open') <> 'yes' then return jsonb_build_object('spots', '{}'::jsonb, 'miles', null); end if;
  return (with spots as (
      select r.place, count(*) as n, count(*) filter (where r.again) as again, to_jsonb((array_agg(p.face order by r.made_at desc))[1:3]) as faces,
        max(r.made_at) as last, min(hl.miles(lat_, lon_, s.lat, s.lon)) as far
      from hl.reviews r join hl.people p on p.id = r.person join hl.places s on s.id = r.place
      where not r.gone and not p.paused and (viewer is null or not hl.apart(p.id, viewer))
        and (lat_ is null or lon_ is null or hl.miles(lat_, lon_, s.lat, s.lon) <= 110)
      group by r.place),
    page as (select * from spots order by far, last desc limit 500)
    select jsonb_build_object(
      'spots', (select coalesce(jsonb_object_agg(q.place, jsonb_build_object('n', q.n, 'again', q.again, 'faces', q.faces,
          'photos', (select coalesce(jsonb_agg(jsonb_build_object('path', case when m.kind = 'video' then m.poster else m.path end, 'by', m.name)), '[]')
            from (select x.kind, x.path, x.poster, o.name from hl.media x join hl.reviews y on y.id = x.review join hl.people o on o.id = x.person
                  where y.place = q.place and x.state = 'ok' and not y.gone and not o.paused and (viewer is null or not hl.apart(o.id, viewer))
                  order by x.made_at desc limit 3) m))), '{}') from page q),
      'miles', case when (select count(*) from spots) > 500 then (select coalesce(max(far), 0) from page) end));
end $$;

-- The reviews of one spot, the newest first.
create function public.reviews(place text, before timestamptz default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare viewer uuid := auth.uid(); member boolean := hl.is_member();
begin
  if hl.setting('open') <> 'yes' then return jsonb_build_object('open', false, 'n', 0, 'again', 0, 'mine', null, 'reviews', '[]'::jsonb, 'more', false); end if;
  return (with mine as (select r.* from hl.reviews r where r.place = reviews.place and hl.may_read(r, viewer)),
    page as (select r.* from mine r where reviews.before is null or r.made_at < reviews.before order by r.made_at desc limit 21)
    select jsonb_build_object('open', true,
      'n', (select count(*) from mine where not gone), 'again', (select count(*) from mine where again and not gone),
      'mine', (select m.id from mine m where m.person = viewer),
      'reviews', (select coalesce(jsonb_agg(hl.review_card(row(x.*)::hl.reviews, viewer, member) order by x.made_at desc), '[]') from (select * from page order by made_at desc limit 20) x),
      'more', (select count(*) > 20 from page)));
end $$;

-- The Feed: what people wrote lately, the newest first. want: { near: {lat, lon, miles}, groups: [...], places: [...] }
create function public.feed(want jsonb default '{}', before timestamptz default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  member boolean := hl.is_member();
  lat_ double precision := (want -> 'near' ->> 'lat')::double precision;
  lon_ double precision := (want -> 'near' ->> 'lon')::double precision;
  miles_ double precision := least(500, greatest(1, coalesce((want -> 'near' ->> 'miles')::double precision, 25)));
  groups_ text[] := (select array_agg(g) from jsonb_array_elements_text(case when jsonb_typeof(want -> 'groups') = 'array' then want -> 'groups' else '[]' end) g);
  places_ text[] := (select array_agg(g) from (select g from jsonb_array_elements_text(case when jsonb_typeof(want -> 'places') = 'array' then want -> 'places' else '[]' end) g limit 500) x);
begin
  if hl.setting('open') <> 'yes' then return jsonb_build_object('open', false, 'feed', '[]'::jsonb, 'more', false); end if;
  return (with page as (
      select r.*, case when lat_ is not null and lon_ is not null then hl.miles(lat_, lon_, s.lat, s.lon) end as dist
      from hl.reviews r join hl.places s on s.id = r.place
      where r.feed and not r.gone
        and (feed.before is null or r.made_at < feed.before)
        and (groups_ is null or s.grp = any (groups_))
        and (places_ is null or r.place = any (places_))
        -- one after the other: far away is quick to see, who may read what takes longer
        and case when lat_ is null or lon_ is null or hl.miles(lat_, lon_, s.lat, s.lon) <= miles_
                 then hl.may_read(r, viewer) and (r.words <> '' or exists (select 1 from hl.media m where m.review = r.id and m.state = 'ok')) else false end
      order by r.made_at desc limit 16)
    select jsonb_build_object('open', true,
      'feed', (select coalesce(jsonb_agg(hl.review_card(row(x.id, x.person, x.place, x.again, x.words, x.went, x.feed, x.gone, x.down, x.made_at, x.changed_at)::hl.reviews, viewer, member)
                                         || jsonb_build_object('dist', x.dist) order by x.made_at desc), '[]') from (select * from page order by made_at desc limit 15) x),
      'more', (select count(*) > 15 from page)));
end $$;

-- One review with everything below it.
create function public.review(id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r hl.reviews; viewer uuid := auth.uid(); member boolean := hl.is_member();
begin
  if hl.setting('open') <> 'yes' then perform hl.fail('closed'); end if;
  select * into r from hl.reviews x where x.id = review.id;
  if r.id is null or not hl.may_read(r, viewer) then perform hl.fail('gone'); end if;
  return hl.review_card(r, viewer, member) || jsonb_build_object('talk', hl.answers_of(r.id, viewer, member, 0, 300));
end $$;

/* ---------- writing ---------- */

-- Writes my review of a spot, or changes it. what: { place: {id, lat, lon}, again, words, went, feed, id }
-- There is one for each spot. `id` is the one that changes: without it, an older one is never replaced.
create function public.save_review(what jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me hl.people := hl.need();
  spot record;
  words_ text;
  went_ date;
  r hl.reviews;
begin
  perform 1 from hl.people p where p.id = me.id for update;
  -- Changing one is counted apart: sending a picture again on a bad connection saves the review again too.
  if exists (select 1 from hl.reviews x where x.person = me.id and x.place = what -> 'place' ->> 'id') then perform hl.count_act('change', 10, 60);
  else perform hl.count_act('review', 4, 20); end if;
  if jsonb_typeof(what -> 'again') is distinct from 'boolean' then perform hl.fail('again'); end if;
  words_ := hl.clean(what ->> 'words', 0, 1000);
  begin went_ := (what ->> 'went')::date; exception when others then went_ := null; end;
  if went_ > (now() at time zone 'America/Los_Angeles')::date or went_ < current_date - 3660 then went_ := null; end if;
  spot := hl.spot(what -> 'place' ->> 'id', (what -> 'place' ->> 'lat')::double precision, (what -> 'place' ->> 'lon')::double precision);
  if spot.refused is not null then return jsonb_build_object('refused', spot.refused); end if;
  select * into r from hl.reviews x where x.person = me.id and x.place = (spot.known).id;
  if r.down or exists (select 1 from hl.shut x where x.person = me.id and x.place = (spot.known).id) then perform hl.fail('taken_down'); end if;
  if r.gone then perform hl.fail('looking'); end if;
  if r.id is not null and r.id::text is distinct from what ->> 'id' then perform hl.fail('have_one'); end if;
  insert into hl.reviews (person, place, again, words, went, feed)
  values (me.id, (spot.known).id, (what ->> 'again')::boolean, words_, went_, coalesce((what ->> 'feed')::boolean, true))
  on conflict (person, place) do update set again = excluded.again, words = excluded.words, went = excluded.went, feed = excluded.feed, changed_at = now()
  returning * into r;
  return hl.review_card(r, me.id, true) || jsonb_build_object('room', hl.full_up() < 0.95, 'room_video', hl.full_up() < 0.85);
end $$;

-- A photo or video that was just uploaded. Four at most, one of them a video.
create function public.add_media(what jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me hl.people := hl.need();
  r hl.reviews;
  path_ text := what ->> 'path';
  poster_ text := coalesce(what ->> 'poster', '');
  kind_ text := case when what ->> 'path' like '%.mp4' then 'video' else 'photo' end;
begin
  select * into r from hl.reviews x where x.id = (what ->> 'review')::uuid and x.person = me.id for update;
  if r.id is null or r.gone then perform hl.fail('gone'); end if;
  -- It is in already: the answer got lost on the way and the app asks again.
  if exists (select 1 from hl.media m where m.review = r.id and m.path = path_) then return hl.review_card(r, me.id, true); end if;
  perform hl.count_act('media', 12, 60);
  if path_ is null or split_part(path_, '/', 1) <> r.id::text or not hl.fits('reviews', path_, me.id, case kind_ when 'video' then 'video/mp4' else 'image/jpeg' end) then perform hl.fail('no_file'); end if;
  if kind_ = 'video' and (split_part(poster_, '/', 1) <> r.id::text or not hl.fits('reviews', poster_, me.id, 'image/jpeg')) then perform hl.fail('no_file'); end if;
  -- One person can't use up everybody's room: 60 megabytes a day are about seven videos.
  if (select sum((o.metadata ->> 'size')::bigint) from storage.objects o where o.bucket_id = 'reviews' and o.owner_id = me.id::text and o.created_at > now() - interval '1 day') > 60000000 then perform hl.fail('tomorrow'); end if;
  if exists (select 1 from hl.bad_files b where b.tag in (hl.media_tag(path_), hl.media_tag(poster_))) then perform hl.fail('not_this_photo'); end if;
  if (select count(*) from hl.media m where m.review = r.id and m.state <> 'no') >= 4 then perform hl.fail('four'); end if;
  if kind_ = 'video' and exists (select 1 from hl.media m where m.review = r.id and m.kind = 'video' and m.state <> 'no') then perform hl.fail('one_video'); end if;
  insert into hl.media (review, person, kind, path, tag, poster, poster_tag, w, h, secs)
  values (r.id, me.id, kind_, path_, hl.media_tag(path_), case kind_ when 'video' then poster_ else '' end, case kind_ when 'video' then hl.media_tag(poster_) else '' end,
          least(9999, greatest(0, coalesce((what ->> 'w')::int, 0))), least(9999, greatest(0, coalesce((what ->> 'h')::int, 0))), least(60, greatest(0, coalesce((what ->> 'secs')::int, 0))))
  on conflict do nothing;
  return hl.review_card(r, me.id, true);
end $$;

-- The app deletes the files this answers with.
create function public.drop_media(media uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m hl.media; r hl.reviews;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  delete from hl.media x where x.id = drop_media.media and x.person = auth.uid() returning * into m;
  if m.id is null then perform hl.fail('gone'); end if;
  select * into r from hl.reviews x where x.id = m.review;
  return hl.review_card(r, auth.uid(), true) || jsonb_build_object('files', (select jsonb_agg(f) from unnest(array[m.path, m.poster]) f where f <> ''));
end $$;

create function public.drop_review(review uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare files_ jsonb;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  select coalesce(jsonb_agg(f), '[]') into files_ from hl.media m join hl.reviews r on r.id = m.review, unnest(array[m.path, m.poster]) f
  where r.id = drop_review.review and r.person = auth.uid() and f <> '';
  delete from hl.reviews r where r.id = drop_review.review and r.person = auth.uid();
  if not found then perform hl.fail('gone'); end if;
  return jsonb_build_object('files', files_);
end $$;

create function public.heart(review uuid, yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); r hl.reviews;
begin
  select * into r from hl.reviews x where x.id = heart.review;
  if r.id is null or r.gone or not hl.may_read(r, me.id) then perform hl.fail('gone'); end if;
  if heart.yes then
    perform hl.count_act('heart', 40, 600);
    insert into hl.hearts (review, person) values (r.id, me.id) on conflict do nothing;
    if found then perform hl.tell_review(r.person, 'heart', r.id, me.id, (select count(*)::text from hl.hearts h where h.review = r.id)); end if;
  else delete from hl.hearts h where h.review = r.id and h.person = me.id;
  end if;
  return jsonb_build_object('hearts', (select count(*) from hl.hearts h where h.review = r.id), 'hearted', heart.yes);
end $$;

-- Says something below a review. Everybody can read it, so contact details are refused.
create function public.answer(review uuid, words text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me hl.people := hl.need(); r hl.reviews; said text; p record;
begin
  select * into r from hl.reviews x where x.id = answer.review;
  if r.id is null or r.gone or not hl.may_read(r, me.id) then perform hl.fail('gone'); end if;
  perform hl.count_act('answer', 8, 150);
  said := hl.clean(answer.words, 1, 400);
  -- The same words again within a minute: the answer got lost on the way and somebody tapped again.
  if exists (select 1 from hl.answers a where a.review = r.id and a.person = me.id and a.words = said and a.at > now() - interval '1 minute') then return public.review(r.id); end if;
  insert into hl.answers (review, person, words, careful) values (r.id, me.id, said, hl.has_word(said, false));
  perform hl.tell_review(r.person, 'answer', r.id, me.id);
  for p in select distinct a.person from hl.answers a where a.review = r.id and a.person not in (me.id, r.person) and not a.gone and a.at > now() - interval '14 days' limit 30 loop
    perform hl.tell_review(p.person, 'answer_too', r.id, me.id);
  end loop;
  return public.review(r.id);
end $$;

-- Takes back something I wrote, or something below my own review.
create function public.drop_answer(answer bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare which uuid; r hl.reviews;
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  delete from hl.answers a using hl.reviews x where a.id = drop_answer.answer and x.id = a.review and auth.uid() in (a.person, x.person) returning x.id into which;
  if which is null then perform hl.fail('gone'); end if;
  select * into r from hl.reviews x where x.id = which;
  if hl.setting('open') <> 'yes' or not hl.may_read(r, auth.uid()) then return jsonb_build_object('id', which, 'shut', true); end if; -- nothing to show, but the words are gone
  return public.review(which);
end $$;

-- Two people who are apart don't stay in each other's talk: whoever blocks could no longer see what the other one wrote
-- below their review, or take it down, while everybody else goes on reading it.
create function hl.part_ways() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from hl.answers a using hl.reviews r where r.id = a.review and ((r.person = new."by" and a.person = new.who) or (r.person = new.who and a.person = new."by")); -- "by" is a word of plpgsql
  return new;
end $$;
create trigger part_ways after insert on hl.blocks for each row execute function hl.part_ways();

-- The names of all my files in reviews, for deleting an account completely.
create function public.my_review_files() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  return (select coalesce(jsonb_agg(o.name), '[]') from (select s.name from storage.objects s where s.bucket_id = 'reviews' and s.owner_id = auth.uid()::text order by s.created_at limit 3000) o);
end $$;

/* ---------- functions from the first file that know about reviews now ---------- */

-- Everything about me: my profile, my meetups, my news.
create or replace function public.hello(step int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    'news', (select coalesce(jsonb_agg(n.j order by n.at desc), '[]') from (
        select x.at, jsonb_build_object('id', x.id, 'kind', x.kind, 'at', x.at, 'read', x.read, 'meetup', x.meetup, 'review', x.review, 'title', x.title, 'why', x.why,
                 'who', (select hl.face(p) from hl.people p where p.id = x.who and not hl.apart(p.id, me.id))) as j
        from hl.news x where x.person = me.id order by x.at desc limit 30) n),
    'mine', (select coalesce(jsonb_agg(hl.card(m, me.id, not me.paused) order by m.at), '[]')
             from hl.meetups m join hl.seats s on s.meetup = m.id and s.person = me.id and s.state in ('in', 'asked')
             where m.at > now() - interval '7 days' and (m.state = 'on' or m.off_at > now() - interval '2 days')),
    'reviewed', (select coalesce(jsonb_object_agg(r.place, r.id), '{}') from hl.reviews r where r.person = me.id),
    'desk', case when hl.is_mod() then jsonb_build_object(
        'photos', (select count(*) from hl.new_photos()) + (select count(*) from hl.new_media()),
        'reports', (select count(*) from hl.reports where state = 'open') + (select count(*) from hl.letters where state = 'open')) end);
end $$;

-- Somebody's profile, for people with a profile of their own.
create or replace function public.person(who uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me hl.people := hl.need(); p hl.people;
begin
  select * into p from hl.people where id = person.who;
  if p.id is null or (p.paused and p.id <> me.id) or exists (select 1 from hl.blocks b where b.by = p.id and b.who = me.id) then perform hl.fail('gone'); end if;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'town', p.town, 'line', p.line, 'face', p.face, 'step', p.step, 'came', p.came,
    'since', to_char(p.made_at at time zone 'America/Los_Angeles', 'YYYY-MM'),
    'photos', (select coalesce(jsonb_agg(f.path order by f.pos, f.made_at), '[]') from hl.photos f where f.person = p.id and f.state = 'ok'),
    'planned', (select coalesce(jsonb_agg(hl.card(m, me.id, true) order by m.at), '[]') from hl.meetups m where m.planner = p.id and m.state = 'on' and m.at > now()),
    'reviews', (select coalesce(jsonb_agg(hl.review_card(row(r.*)::hl.reviews, me.id, true) order by r.made_at desc), '[]')
                from (select * from hl.reviews x where x.person = p.id and not x.gone order by x.made_at desc limit 5) r),
    'reviewed', (select count(*) from hl.reviews x where x.person = p.id and not x.gone),
    'me', p.id = me.id,
    'blocked', exists (select 1 from hl.blocks b where b.by = me.id and b.who = p.id));
end $$;

-- Tells the desk about a person, one of their photos, a meetup, something that was said, a review, one of its pictures
-- or an answer below it. about: { kind, id, meetup, why, words }
create or replace function public.report(about jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  if why_ is null or why_ not in ('child', 'young', 'minor', 'private', 'unsafe', 'rude', 'sexual', 'fake', 'made_up', 'money', 'no_show', 'other') then perform hl.fail('why'); end if;
  if not hl.is_mod() then
    perform hl.count_act('report', 5, 20);
    if why_ in ('child', 'young') then perform hl.count_act('report_now', 2, 3); end if;
  end if;
  if char_length(id_) > 120 then perform hl.fail('gone'); end if;
  if kind_ = 'person' then
    select p.id, to_jsonb(p) - 'rules' - 'adult_at' || jsonb_build_object('photos', hl.my_photos(p.id)) into whom, copy_ from hl.people p where p.id = id_::uuid;
    -- With a child in danger the pictures in their reviews belong to it too. Files that are named here are kept.
    if why_ = 'child' then
      copy_ := copy_ || jsonb_build_object('media', (select coalesce(jsonb_agg(jsonb_build_object('path', m.path, 'poster', m.poster, 'kind', m.kind) order by m.made_at desc), '[]') from hl.media m where m.person = whom));
    end if;
  elsif kind_ = 'photo' then
    select f.person, to_jsonb(f) into whom, copy_ from hl.photos f where f.path = id_ and (f.state = 'ok' or (f.state = 'waiting' and hl.is_mod()));
  elsif kind_ = 'meetup' then
    select m.planner, to_jsonb(m) || jsonb_build_object('spot', (select s.name from hl.places s where s.id = m.place)), m.id into whom, copy_, meet from hl.meetups m where m.id = id_::uuid;
  elsif kind_ = 'talk' then
    -- Only somebody who can read the talk can report from it. The lines around it come along.
    select t.person, to_jsonb(t) || jsonb_build_object('around', (
             select jsonb_agg(jsonb_build_object('who', a.person, 'words', a.words, 'at', a.at) order by a.id) from hl.talk a where a.meetup = t.meetup and a.id between t.id - 15 and t.id + 5)), t.meetup
      into whom, copy_, meet from hl.talk t join hl.seats s on s.meetup = t.meetup and s.person = auth.uid() and s.state = 'in' where t.id = id_::bigint;
  elsif kind_ = 'review' then
    select r.person, to_jsonb(r) || jsonb_build_object('spot', (select s.name from hl.places s where s.id = r.place),
             'media', (select coalesce(jsonb_agg(jsonb_build_object('path', m.path, 'poster', m.poster, 'kind', m.kind)), '[]') from hl.media m where m.review = r.id))
      into whom, copy_ from hl.reviews r where r.id = id_::uuid and not r.gone;
  elsif kind_ = 'media' then
    select m.person, to_jsonb(m) || jsonb_build_object('spot', (select s.name from hl.reviews r join hl.places s on s.id = r.place where r.id = m.review))
      into whom, copy_ from hl.media m where m.path = id_ and (m.state = 'ok' or (m.state = 'waiting' and hl.is_mod()));
  elsif kind_ = 'answer' then
    -- The spot and the review come along: an answer makes no sense without them.
    select a.person, to_jsonb(a) || (select jsonb_build_object('spot', s.name, 'below', r.words) from hl.reviews r join hl.places s on s.id = r.place where r.id = a.review) || jsonb_build_object('around', (
             select jsonb_agg(jsonb_build_object('who', b.person, 'words', b.words, 'at', b.at) order by b.id) from hl.answers b where b.review = a.review and b.id between a.id - 15 and a.id + 5))
      into whom, copy_ from hl.answers a where a.id = id_::bigint and not a.gone;
  end if;
  if whom is null or whom = auth.uid() then perform hl.fail('gone'); end if;
  if meet is null and about ->> 'meetup' is not null then
    select s.meetup into meet from hl.seats s where s.meetup = (about ->> 'meetup')::uuid and s.person = auth.uid();
  end if;
  insert into hl.reports (by, about, kind, ref, meetup, why, words, copy) values (auth.uid(), whom, kind_, id_, meet, why_, said, copy_);
  -- The worst things are out of sight at once, until somebody at the desk has looked. Of a review that is only its
  -- pictures: the words stay, or one reader could make any honest review disappear. With a child in danger all of it goes.
  known := hl.answered(kind_, id_, why_);
  if hl.hides(why_) and not known then
    if kind_ = 'photo' then update hl.photos f set state = 'waiting' where f.path = id_ and f.state = 'ok';
    elsif kind_ = 'talk' then update hl.talk t set gone = true where t.id = id_::bigint;
    elsif kind_ = 'media' then update hl.media m set state = 'waiting' where m.path = id_ and m.state = 'ok';
    elsif kind_ = 'answer' then update hl.answers a set gone = true where a.id = id_::bigint;
    elsif kind_ = 'review' and why_ = 'child' then update hl.reviews r set gone = true where r.id = id_::uuid;
    elsif kind_ = 'review' then update hl.media m set state = 'waiting' where m.review = id_::uuid and m.state = 'ok';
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

-- Marks news as read: the ones that were on the screen, or all of it.
drop function public.news_read();
create function public.news_read(ids bigint[] default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform hl.fail('sign_in'); end if;
  update hl.news n set read = true where n.person = auth.uid() and not n.read and (news_read.ids is null or n.id = any (news_read.ids));
end $$;

/* ---------- the desk ---------- */

-- Files of photos and videos that can go: taken down, never used for a day, or left behind by a review that is gone.
-- Looked up through the names (path, poster), or this would take minutes with a few thousand files.
create function hl.loose_media() returns table (name text) language sql stable set search_path = '' as $$
  with loose as materialized (
    select s.name, s.created_at from storage.objects s
    left join hl.media m on m.path = s.name left join hl.media v on v.poster = s.name and v.poster <> ''
    where s.bucket_id = 'reviews' and (coalesce(m.state, v.state) = 'no' or (m.id is null and v.id is null and s.created_at < now() - interval '1 day')
          or not exists (select 1 from hl.reviews r where r.id::text = split_part(s.name, '/', 1))))
  select l.name from loose l order by l.created_at $$;

create or replace function public.desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  return jsonb_build_object(
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'path', f.path, 'at', f.made_at, 'who', hl.face(p)) order by f.made_at), '[]')
               from (select * from hl.new_photos() order by made_at limit 60) f join hl.people p on p.id = f.person),
    'media', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'path', m.path, 'poster', m.poster, 'secs', m.secs, 'at', m.made_at,
                                                           'who', hl.face(p), 'spot', s.name, 'words', r.words) order by m.made_at), '[]')
              from (select * from hl.new_media() order by made_at limit 60) m
              join hl.people p on p.id = m.person join hl.reviews r on r.id = m.review join hl.places s on s.id = r.place),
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
    -- Files that can go: taken down, or left behind by somebody who is gone. The desk's screen deletes them, because
    -- only the file storage itself may do that.
    'files', (select coalesce(jsonb_agg(o.name), '[]') from (
        select l.name from hl.loose_photos() l where not hl.kept(l.name) limit 100) o),
    'review_files', (select coalesce(jsonb_agg(o.name), '[]') from (
        select l.name from hl.loose_media() l where not hl.kept(l.name) limit 100) o),
    'full', round(hl.full_up()::numeric, 3),
    -- Whose files take up the most, once it gets full.
    'biggest', case when hl.full_up() < 0.6 then '[]'::jsonb else (select coalesce(jsonb_agg(hl.face(p) || jsonb_build_object('mb', x.mb) order by x.mb desc), '[]')
      from (select o.owner_id, round(sum((o.metadata ->> 'size')::bigint) / 1000000.0) as mb from storage.objects o where o.bucket_id in ('people', 'reviews') group by o.owner_id order by 2 desc limit 3) x
      join hl.people p on p.id::text = x.owner_id) end,
    'open', hl.setting('open') = 'yes');
end $$;

-- Says yes or no to a photo or video in a review.
create function public.desk_media(media uuid, ok boolean, why text default '', for_good boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m hl.media;
begin
  perform hl.need_mod();
  select * into m from hl.media x where x.id = desk_media.media;
  if m.id is null then perform hl.fail('gone'); end if;
  if desk_media.ok then update hl.media x set state = case when hl.held('media', x.path) or hl.held('review', x.review::text) then 'waiting' else 'ok' end, why = '', checked_at = now(), checked_by = auth.uid() where x.id = m.id;
  else perform hl.drop_media_(m.path, left(coalesce(desk_media.why, ''), 120), coalesce(desk_media.for_good, false)); end if;
  return public.desk();
end $$;

-- Reviews for a letter that says "the second photo in Diego's review of the taco spot": by the name of the spot, the
-- first name of the writer or their email address. A row without an id is a review that was taken down and then deleted.
create function public.desk_reviews(name text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare want text := translate(lower(btrim(coalesce(desk_reviews.name, ''))), '’', '''');
begin
  perform hl.need_mod();
  if char_length(want) < 2 then return '[]'::jsonb; end if;
  return (with rows_ as (
      select r.id, r.person, r.place, r.again, r.words, r.gone, r.down, r.made_at as at from hl.reviews r
      union all
      select null, x.person, x.place, null, '', true, true, x.at from hl.shut x where not exists (select 1 from hl.reviews r where r.person = x.person and r.place = x.place))
    select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'at', f.at, 'again', f.again, 'words', f.words, 'gone', f.gone, 'down', f.down,
        'who', hl.face(p), 'place', jsonb_build_object('id', s.id, 'name', s.name),
        'media', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'path', m.path, 'poster', m.poster, 'w', m.w, 'h', m.h, 'secs', m.secs,
                                                               'state', m.state) order by m.made_at), '[]') from hl.media m where m.review = f.id)) order by f.at desc), '[]')
    from (select x.* from rows_ x join hl.people o on o.id = x.person join hl.places q on q.id = x.place
          where case when want like '%@%' then o.id in (select u.id from auth.users u where lower(u.email) = want)
                     else starts_with(lower(o.name), want) or position(want in translate(lower(q.name), '’', '''')) > 0 end
          order by x.at desc limit 40) f
    join hl.people p on p.id = f.person join hl.places s on s.id = f.place);
end $$;

-- Takes down a review that a letter is about. Reports about it are answered at the same time, but a child in danger is
-- always looked at by itself.
create function public.desk_take_down(review uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform hl.need_mod();
  if not exists (select 1 from hl.reviews r where r.id = desk_take_down.review) then perform hl.fail('gone'); end if;
  perform hl.take_down_review(desk_take_down.review, false);
  perform hl.close_reports(array(select o.id from hl.reports o where o.state = 'open' and o.why <> 'child' and (
      (o.kind = 'review' and o.ref = desk_take_down.review::text) or (o.kind = 'media' and o.ref in (select m.path from hl.media m where m.review = desk_take_down.review)))), 'take_down');
  return public.desk();
end $$;

-- Another look: a review that was taken down comes back without its pictures, or can be written again.
create function public.desk_put_back(who uuid, place text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare which uuid;
begin
  perform hl.need_mod();
  delete from hl.shut x where x.person = desk_put_back.who and x.place = desk_put_back.place;
  if not found then perform hl.fail('gone'); end if;
  update hl.reviews r set gone = false, down = false where r.person = desk_put_back.who and r.place = desk_put_back.place returning r.id into which;
  insert into hl.news (person, kind, review, title) select desk_put_back.who, 'review_back', which, s.name from hl.places s where s.id = desk_put_back.place;
  return public.desk();
end $$;

-- Closes a report. what: 'nothing', 'take_down' (what was reported), 'pictures' (only those of a review), 'warn' and
-- 'pause' (what was reported goes, and the person hears about it or is paused), or 'remove' (the person). Everybody who
-- reported the same thing is answered, but a child in danger is always looked at by itself.
create or replace function public.desk_report(report bigint, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r hl.reports; m hl.meetups; file text; bad boolean; closed bigint[];
begin
  perform hl.need_mod();
  select * into r from hl.reports x where x.id = desk_report.report and x.state = 'open' for update;
  if r.id is null then perform hl.fail('gone'); end if;
  if what not in ('nothing', 'take_down', 'pictures', 'warn', 'pause', 'remove') or (what = 'take_down' and r.kind = 'person') or (what = 'pictures' and r.kind <> 'review') then perform hl.fail('what'); end if;
  bad := hl.hides(r.why);
  closed := array[r.id];
  if what in ('take_down', 'warn', 'pause') then
    if r.kind = 'photo' then
      perform hl.drop_file(r.ref, 'It broke the house rules.', bad);
    elsif r.kind = 'meetup' then
      select * into m from hl.meetups x where x.id = r.ref::uuid for update;
      if m.id is not null then perform hl.call_off_(m, 'desk'); end if;
    elsif r.kind = 'talk' then
      update hl.talk t set gone = true, down = true where t.id = r.ref::bigint;
    elsif r.kind = 'media' then
      perform hl.drop_media_(r.ref, 'It broke the house rules.', bad);
    elsif r.kind = 'answer' then
      update hl.answers a set gone = true, down = true where a.id = r.ref::bigint;
    elsif r.kind = 'review' then
      -- Deleted, or deleted and written again, before the desk looked: it is about the same person and the same spot.
      insert into hl.shut (person, place) select r.about, s.id from hl.places s where s.id = r.copy ->> 'place' and exists (select 1 from hl.people p where p.id = r.about) on conflict do nothing;
      perform hl.take_down_review((select x.id from hl.reviews x where x.person = r.about and x.place = r.copy ->> 'place'), bad);
    end if;
    -- Its owner may have deleted it by now. The fingerprints in the report still find every copy.
    if bad and r.kind in ('photo', 'media') then perform hl.take_off('{}', hl.never_again(array[r.copy ->> 'tag', r.copy ->> 'poster_tag']), 'It broke the house rules.'); end if;
    if r.kind <> 'person' then
      closed := closed || array(select o.id from hl.reports o where o.state = 'open' and (o.why <> 'child' or r.why = 'child') and (
          (o.kind = r.kind and o.ref = r.ref) or (r.kind = 'review' and o.kind = 'media' and o.ref in (select x.path from hl.media x where x.review::text = r.ref))));
    end if;
  elsif what = 'pictures' then
    for file in select x.path from hl.media x where x.review::text = r.ref and x.state <> 'no' loop perform hl.drop_media_(file, 'It broke the house rules.', bad); end loop;
    update hl.reviews x set gone = false where x.id::text = r.ref and not x.down and not exists (select 1 from hl.reports o where o.state = 'open' and o.id <> r.id and o.kind = 'review' and o.ref = r.ref and o.why = 'child');
    closed := closed || array(select o.id from hl.reports o where o.state = 'open' and o.why <> 'child' and (
        (o.kind = 'review' and o.ref = r.ref and hl.hides(o.why)) or (o.kind = 'media' and o.ref in (select x.path from hl.media x where x.review::text = r.ref))));
  elsif what = 'remove' then
    closed := closed || array(select o.id from hl.reports o where o.state = 'open' and o.about = r.about);
  else
    -- It was fine after all: what was hidden at once comes back, unless another report still hides it or it was taken down.
    if r.kind = 'photo' then update hl.photos x set state = 'ok' where x.path = r.ref and x.state = 'waiting' and x.checked_at is not null and not hl.held('photo', r.ref, r.id); end if;
    if r.kind = 'talk' then update hl.talk t set gone = false where t.id = r.ref::bigint and not t.down and not hl.held('talk', r.ref, r.id); end if;
    if r.kind = 'answer' then update hl.answers a set gone = false where a.id = r.ref::bigint and not a.down and not hl.held('answer', r.ref, r.id); end if;
    if r.kind = 'review' then
      update hl.reviews x set gone = false where x.id::text = r.ref and not x.down and not exists (select 1 from hl.reports o where o.state = 'open' and o.id <> r.id and o.kind = 'review' and o.ref = r.ref and o.why = 'child');
    end if;
    if r.kind in ('review', 'media') then
      update hl.media x set state = 'ok' where (x.path = r.ref or x.review::text = r.ref) and x.state = 'waiting' and x.checked_at is not null
        and not hl.held('media', x.path, r.id) and not hl.held('review', x.review::text, r.id);
    end if;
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
grant usage on schema hl to anon, authenticated; -- for the rules about files, and nothing else
grant execute on function hl.may_add(text), hl.may_see(text), hl.may_drop(text), hl.may_add_media(text), hl.may_see_media(text, text), hl.may_drop_media(text, text) to authenticated;
grant execute on function hl.may_see_media(text, text) to anon;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('hello','person','report','news_read','desk','desk_report','desk_media','desk_reviews','desk_take_down','desk_put_back',
             'spots_reviewed','reviews','feed','review','save_review','add_media','drop_media','drop_review','heart','answer','drop_answer','my_review_files') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname in ('spots_reviewed', 'reviews', 'feed', 'review') then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
