-- What is in the backend, as one short line for each kind of thing: how many there are, and a fingerprint of all of them.
-- Run it in Supabase's SQL editor and in the test copy (docs/community.md): the answers have to be the same. Comments and
-- spaces inside the functions don't count. `listings` is left out, because the test copy has its own.
with things as (
  select 'function' as kind, n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as name,
    concat_ws('|', pg_get_function_result(p.oid), l.lanname, p.provolatile, p.prosecdef, p.proisstrict, p.proretset, p.proconfig::text, coalesce(pg_get_expr(p.proargdefaults, 0), ''),
      (select string_agg(a::text, ',' order by a::text) from unnest(p.proacl) a), regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', ' ', 'g')) as what
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang where n.nspname in ('hl', 'public') and l.lanname in ('sql', 'plpgsql')
  union all select 'column', c.relname || '.' || a.attname, concat_ws('|', format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, pg_get_expr(d.adbin, d.adrelid))
  from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum where c.relnamespace = 'hl'::regnamespace and c.relkind = 'r'
  union all select 'table', c.relname, concat_ws('|', c.relrowsecurity, (select string_agg(a::text, ',' order by a::text) from unnest(c.relacl) a)) from pg_class c where c.relnamespace = 'hl'::regnamespace and c.relkind = 'r'
  union all select 'constraint', c.conrelid::regclass::text || '.' || c.conname, pg_get_constraintdef(c.oid) from pg_constraint c where c.connamespace = 'hl'::regnamespace and c.contype <> 'n'
  union all select 'index', i.indexname, i.indexdef from pg_indexes i where i.schemaname = 'hl'
  union all select 'trigger', t.tgname, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and (c.relnamespace = 'hl'::regnamespace or t.tgfoid in (select oid from pg_proc where pronamespace = 'hl'::regnamespace))
  union all select 'policy', p.policyname, concat_ws('|', p.tablename, p.permissive, p.roles::text, p.cmd, p.qual, p.with_check) from pg_policies p where p.schemaname in ('storage', 'hl')
  union all select 'bucket', b.id, concat_ws('|', b.name, b.public, b.file_size_limit, b.allowed_mime_types::text) from storage.buckets b
  union all select 'setting', s.key, s.value from hl.settings s where s.key not in ('tidied', 'listings')
  union all select 'word', w.mark, w.hard::text from hl.words w
  union all select 'schema', n.nspname, (select string_agg(a::text, ',' order by a::text) from unnest(n.nspacl) a) from pg_namespace n where n.nspname in ('hl')
  union all select 'extension', e.extname, n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname in ('http', 'pgcrypto')
)
select kind, count(*) as how_many, md5(string_agg(name || md5(what), '' order by name)) as fingerprint from things group by kind order by kind;
