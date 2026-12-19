-- Append-only optical knowledge, independent of store prices and device installations.
create schema optical_knowledge;
revoke all on schema optical_knowledge from public, anon, authenticated, service_role;

create table optical_knowledge.design_revisions (
  digest text primary key check (digest ~ '^[a-f0-9]{64}$'),
  design_key text not null,
  facts jsonb not null check (jsonb_typeof(facts) = 'object'
    and facts ?& array['key','source','variants'] and facts->>'key' = design_key),
  created_at timestamptz not null default now(),
  unique (digest, design_key)
);
create index optical_design_history on optical_knowledge.design_revisions(design_key, created_at desc);

-- A new publication pins its exact design revisions. A later edition can reference the same facts.
create table optical_knowledge.publications (
  id bigint generated always as identity primary key,
  edition uuid not null,
  reader integer not null check (reader in (1,2)),
  manufacturer text not null,
  package_hash text not null check (package_hash ~ '^[a-f0-9]{64}$'),
  technical_hash text not null check (technical_hash ~ '^[a-f0-9]{64}$'),
  treatments jsonb not null check (jsonb_typeof(treatments) = 'array'),
  missing_grades jsonb,
  published_at timestamptz not null default now(),
  published_by text not null default session_user,
  reason text not null check (length(btrim(reason)) between 1 and 500),
  check ((reader = 1 and missing_grades is null) or
         (reader = 2 and missing_grades is not null and jsonb_typeof(missing_grades) = 'array'))
);
create index optical_latest on optical_knowledge.publications(edition, reader, id desc);

create table optical_knowledge.publication_designs (
  publication_id bigint not null references optical_knowledge.publications,
  position integer not null check (position > 0),
  design_key text not null,
  digest text not null,
  primary key (publication_id, design_key),
  unique (publication_id, position),
  foreign key (digest, design_key) references optical_knowledge.design_revisions(digest, design_key)
);
create index optical_design_usage on optical_knowledge.publication_designs(digest, design_key);

create table optical_knowledge.family_links (
  publication_id bigint not null,
  position integer not null check (position > 0),
  family_id uuid not null,
  design_key text not null,
  choices jsonb not null check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) > 0),
  exceptions jsonb not null check (jsonb_typeof(exceptions) = 'object'),
  primary key (publication_id, family_id),
  unique (publication_id, position),
  foreign key (publication_id, design_key)
    references optical_knowledge.publication_designs(publication_id, design_key)
);

create function optical_knowledge.prevent_rewrite() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Optical revisions are immutable. Publish a new revision.';
end
$$;

do $$
declare relation_name text;
begin
  foreach relation_name in array array['design_revisions','publications','publication_designs','family_links'] loop
    execute format('alter table optical_knowledge.%I enable row level security', relation_name);
    execute format('create trigger optical_immutable before update or delete on optical_knowledge.%I
      for each statement execute function optical_knowledge.prevent_rewrite()', relation_name);
  end loop;
end
$$;
revoke all on all tables in schema optical_knowledge from public, anon, authenticated, service_role;
revoke all on all sequences in schema optical_knowledge from public, anon, authenticated, service_role;
revoke all on all functions in schema optical_knowledge from public, anon, authenticated, service_role;

-- Order in arrays is part of the SHA-256 contract. Preserve it across JSONB round trips.
create function optical_knowledge.package(p optical_knowledge.publications)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'format', p.reader, 'scope', 'pilot', 'edition', p.edition, 'manufacturer', p.manufacturer,
    'technicalHash', p.technical_hash, 'treatments', p.treatments,
    'designs', (select jsonb_agg(d.facts order by a.position)
      from optical_knowledge.publication_designs a
      join optical_knowledge.design_revisions d using (digest)
      where a.publication_id = p.id),
    'links', (select jsonb_agg(jsonb_build_object('family', l.family_id, 'design', l.design_key,
      'choices', l.choices, 'exceptions', l.exceptions) order by l.position)
      from optical_knowledge.family_links l where l.publication_id = p.id)
  ) || case when p.reader = 2 then jsonb_build_object('missingGrades',p.missing_grades) else '{}'::jsonb end
$$;
revoke all on function optical_knowledge.package(optical_knowledge.publications) from public, anon, authenticated, service_role;

-- One snapshot for authorization of the requested editions and their latest compatible revisions.
create function public.read_tower_optical_packages(p_editions uuid[], p_reader integer, p_known text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'edition', v.id, 'sha256', p.package_hash,
    'data', case when p.id is null or p.package_hash = any(p_known) then null
                 else optical_knowledge.package(p) end
  ) order by requested.ord), '[]'::jsonb)
  from unnest(p_editions) with ordinality requested(id,ord)
  join public.global_catalog_versions v on v.id = requested.id and v.status = 'published'
  left join lateral (
    select r.* from optical_knowledge.publications r
    where r.edition = v.id and r.reader = p_reader order by r.id desc limit 1
  ) p on true
  where cardinality(p_editions) between 1 and 64 and cardinality(p_known) <= 64 and p_reader in (1,2)
$$;
revoke all on function public.read_tower_optical_packages(uuid[],integer,text[]) from public, anon, authenticated;
grant execute on function public.read_tower_optical_packages(uuid[],integer,text[]) to service_role;
notify pgrst, 'reload schema';
