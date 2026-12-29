-- External read-only Sales API v1 (multi-tenant)
-- Adds vendas.updated_at for reliable incremental sync (updated_since)
-- and public.external_api_keys for SHA-256 hashed Bearer tokens.

alter table public.vendas
  add column if not exists updated_at timestamptz;

update public.vendas
set updated_at = coalesce(data_fechamento, created_at, now())
where updated_at is null;

alter table public.vendas
  alter column updated_at set default now(),
  alter column updated_at set not null;

create or replace function public.set_vendas_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_vendas_set_updated_at on public.vendas;

create trigger trg_vendas_set_updated_at
before update on public.vendas
for each row
execute function public.set_vendas_updated_at();

create index if not exists idx_vendas_store_data_fechamento
  on public.vendas (store_id, data_fechamento desc)
  where data_fechamento is not null;

create index if not exists idx_vendas_store_updated_at
  on public.vendas (store_id, updated_at desc);

create table if not exists public.external_api_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  label text not null,
  key_prefix text not null,
  key_hash text not null unique,
  allowed_store_ids bigint[] not null check (cardinality(allowed_store_ids) > 0),
  scopes text[] not null default array['sales:read']::text[] check (cardinality(scopes) > 0),
  created_by_user_id uuid null,
  last_used_at timestamptz null,
  revoked_at timestamptz null,
  created_at timestamptz not null default now()
);

create index if not exists idx_external_api_keys_tenant
  on public.external_api_keys (tenant_id, created_at desc);

create index if not exists idx_external_api_keys_active_hash
  on public.external_api_keys (key_hash)
  where revoked_at is null;

alter table public.external_api_keys enable row level security;
