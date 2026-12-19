-- Global reviewed copy, independent of prices and technical package revisions.
create table optical_knowledge.editorial_revisions (
  id bigint generated always as identity primary key,
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  content jsonb not null check (
    jsonb_typeof(content) = 'object' and content ?& array['designs','treatments']
    and jsonb_typeof(content->'designs') = 'object'
    and jsonb_typeof(content->'treatments') = 'object'
    and octet_length(content::text) <= 65536
  ),
  reason text not null check (length(trim(reason)) between 1 and 500),
  created_at timestamptz not null default now()
);
revoke all on optical_knowledge.editorial_revisions from public, anon, authenticated, service_role;

create function public.read_tower_editorial(p_known text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('format', 1, 'revision', id, 'sha256', digest,
    'data', case when digest = p_known then null else content end)
  from optical_knowledge.editorial_revisions order by id desc limit 1
$$;
revoke all on function public.read_tower_editorial(text) from public, anon, authenticated;
grant execute on function public.read_tower_editorial(text) to service_role;
notify pgrst, 'reload schema';
