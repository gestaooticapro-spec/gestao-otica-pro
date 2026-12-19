-- Um canal temporário por equipamento. Só as rotas autenticadas usam service_role.
create table public.tower_settings_links (
  device_id uuid primary key references public.tower_devices(id) on delete cascade,
  tenant_id uuid not null,
  store_id bigint not null,
  user_id uuid not null,
  token_hash text not null,
  revision uuid not null default gen_random_uuid(),
  expires_at timestamptz not null,
  phase text not null check (phase in ('connect','key','verify','ready','apply','saved','failed')),
  payload jsonb not null default '{}'::jsonb
);
alter table public.tower_settings_links enable row level security;
revoke all on public.tower_settings_links from public, anon, authenticated;
grant select,insert,update,delete on public.tower_settings_links to service_role;
