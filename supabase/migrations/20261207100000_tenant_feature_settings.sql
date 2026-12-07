-- Tenant-wide feature preferences for Indicado por and Fechamento Diario.
-- Both flags default to false when no row exists for a tenant.
-- Atomic dependency enforced in DB and serialized via lock_tenant_feature_scope:
--   daily_closing_email_enabled = true  => indicated_by_enabled = true
--   indicated_by_enabled cannot be disabled while daily_closing_email_enabled = true.

create table if not exists public.tenant_feature_settings (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  indicated_by_enabled boolean not null default false,
  daily_closing_email_enabled boolean not null default false,
  updated_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_feature_settings_dependency_check
    check (not daily_closing_email_enabled or indicated_by_enabled)
);

alter table public.tenant_feature_settings enable row level security;
revoke all on public.tenant_feature_settings from public, anon, authenticated;
grant select, insert, update on public.tenant_feature_settings to service_role;

create or replace function public.lock_tenant_feature_scope(p_tenant_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_tenant_id is null then
    raise exception 'Empresa invalida para configuracao.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('tenant_feature_settings:' || p_tenant_id::text, 0)
  );
end;
$$;

revoke all on function public.lock_tenant_feature_scope(uuid) from public, anon, authenticated;
grant execute on function public.lock_tenant_feature_scope(uuid) to service_role;

create or replace function public.get_tenant_feature_settings(
  p_tenant_id uuid
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_row public.tenant_feature_settings%rowtype;
begin
  if p_tenant_id is null then
    raise exception 'Empresa invalida para consultar preferencias.';
  end if;

  select *
  into v_row
  from public.tenant_feature_settings
  where tenant_id = p_tenant_id;

  if not found then
    return jsonb_build_object(
      'tenant_id', p_tenant_id,
      'indicated_by_enabled', false,
      'daily_closing_email_enabled', false,
      'exists', false,
      'updated_at', null,
      'updated_by_user_id', null
    );
  end if;

  return jsonb_build_object(
    'tenant_id', v_row.tenant_id,
    'indicated_by_enabled', v_row.indicated_by_enabled,
    'daily_closing_email_enabled', v_row.daily_closing_email_enabled,
    'exists', true,
    'updated_at', v_row.updated_at,
    'updated_by_user_id', v_row.updated_by_user_id
  );
end;
$$;

revoke all on function public.get_tenant_feature_settings(uuid) from public, anon, authenticated;
grant execute on function public.get_tenant_feature_settings(uuid) to service_role;

create or replace function public.update_tenant_feature_settings(
  p_tenant_id uuid,
  p_user_id uuid,
  p_indicated_by_enabled boolean default null,
  p_daily_closing_email_enabled boolean default null
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_profile_role text;
  v_profile_tenant_id uuid;
  v_profile_store_id bigint;
  v_curr_indicated boolean := false;
  v_curr_daily boolean := false;
  v_next_indicated boolean;
  v_next_daily boolean;
  v_saved public.tenant_feature_settings%rowtype;
begin
  if p_tenant_id is null or p_user_id is null then
    raise exception 'Usuario ou empresa invalida.';
  end if;

  select p.role, p.tenant_id, p.store_id
  into v_profile_role, v_profile_tenant_id, v_profile_store_id
  from public.profiles p
  where p.id = p_user_id;

  if not found or v_profile_tenant_id is distinct from p_tenant_id then
    raise exception 'Usuario sem acesso a esta empresa.';
  end if;

  if v_profile_role not in ('admin', 'manager') then
    raise exception 'Apenas gerentes de loja ou administradores da empresa podem alterar estes recursos.';
  end if;

  if v_profile_role = 'manager' then
    if v_profile_store_id is null or not exists (
      select 1
      from public.stores s
      where s.id = v_profile_store_id
        and s.tenant_id = p_tenant_id
    ) then
      raise exception 'Gerente sem loja vinculada nesta empresa.';
    end if;
  end if;

  if not exists (
    select 1 from public.tenants t where t.id = p_tenant_id
  ) then
    raise exception 'Empresa nao encontrada.';
  end if;

  perform public.lock_tenant_feature_scope(p_tenant_id);

  select
    coalesce(tfs.indicated_by_enabled, false),
    coalesce(tfs.daily_closing_email_enabled, false)
  into v_curr_indicated, v_curr_daily
  from public.tenant_feature_settings tfs
  where tfs.tenant_id = p_tenant_id;

  v_curr_indicated := coalesce(v_curr_indicated, false);
  v_curr_daily := coalesce(v_curr_daily, false);

  if p_daily_closing_email_enabled is true then
    if p_indicated_by_enabled is false then
      raise exception 'Nao e possivel desativar "Indicado por" enquanto o Fechamento Diario estiver ativo.';
    end if;
    v_next_daily := true;
    v_next_indicated := true;
  elsif p_daily_closing_email_enabled is false then
    if v_curr_daily is true and p_indicated_by_enabled is false then
      raise exception 'Desative o Fechamento Diario antes de desligar "Indicado por".';
    end if;
    v_next_daily := false;
    if v_curr_daily is false and p_indicated_by_enabled is not null then
      v_next_indicated := p_indicated_by_enabled;
    else
      v_next_indicated := v_curr_indicated;
    end if;
  else
    v_next_daily := v_curr_daily;
    if p_indicated_by_enabled is not null then
      if p_indicated_by_enabled is false and v_curr_daily is true then
        raise exception 'Nao e possivel desativar "Indicado por" enquanto o Fechamento Diario estiver ativo.';
      end if;
      v_next_indicated := p_indicated_by_enabled;
    else
      v_next_indicated := v_curr_indicated;
    end if;
  end if;

  insert into public.tenant_feature_settings (
    tenant_id,
    indicated_by_enabled,
    daily_closing_email_enabled,
    updated_by_user_id,
    created_at,
    updated_at
  )
  values (
    p_tenant_id,
    v_next_indicated,
    v_next_daily,
    p_user_id,
    now(),
    now()
  )
  on conflict (tenant_id) do update
    set indicated_by_enabled = excluded.indicated_by_enabled,
        daily_closing_email_enabled = excluded.daily_closing_email_enabled,
        updated_by_user_id = excluded.updated_by_user_id,
        updated_at = now()
  returning * into v_saved;

  return jsonb_build_object(
    'tenant_id', v_saved.tenant_id,
    'indicated_by_enabled', v_saved.indicated_by_enabled,
    'daily_closing_email_enabled', v_saved.daily_closing_email_enabled,
    'exists', true,
    'updated_at', v_saved.updated_at,
    'updated_by_user_id', v_saved.updated_by_user_id
  );
end;
$$;

revoke all on function public.update_tenant_feature_settings(uuid, uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.update_tenant_feature_settings(uuid, uuid, boolean, boolean) to service_role;

create or replace function public.merge_store_settings_atomic(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_profile_tenant uuid;
  v_profile_store bigint;
  v_store_tenant uuid;
  v_updated_settings jsonb;
begin
  if p_tenant_id is null or p_store_id is null or p_user_id is null then
    raise exception 'Parametros obrigatorios ausentes para atualizar configuracoes da loja.';
  end if;

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Patch de configuracoes invalido.';
  end if;

  select p.role, p.tenant_id, p.store_id
  into v_role, v_profile_tenant, v_profile_store
  from public.profiles p
  where p.id = p_user_id;

  if not found or v_profile_tenant is distinct from p_tenant_id then
    raise exception 'Usuario sem acesso a esta empresa.';
  end if;

  if v_role not in ('admin', 'manager') then
    raise exception 'Apenas gerentes ou administradores podem alterar configuracoes da loja.';
  end if;

  if v_role <> 'admin' and v_profile_store is distinct from p_store_id then
    raise exception 'Acesso negado para esta loja.';
  end if;

  select s.tenant_id
  into v_store_tenant
  from public.stores s
  where s.id = p_store_id
    and s.tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'Loja nao encontrada nesta empresa.';
  end if;

  update public.stores
  set settings = coalesce(settings, '{}'::jsonb) || p_patch
  where id = p_store_id
    and tenant_id = p_tenant_id
  returning settings into v_updated_settings;

  return coalesce(v_updated_settings, '{}'::jsonb);
end;
$$;

revoke all on function public.merge_store_settings_atomic(uuid, bigint, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_store_settings_atomic(uuid, bigint, uuid, jsonb) to service_role;

create or replace function public.merge_store_settings_service_atomic(
  p_store_id bigint,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_settings jsonb;
begin
  if p_store_id is null or p_store_id <= 0 then
    raise exception 'Loja invalida para atualizar configuracoes.';
  end if;

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Patch de configuracoes invalido.';
  end if;

  perform 1
  from public.stores s
  where s.id = p_store_id
  for update;

  if not found then
    raise exception 'Loja nao encontrada.';
  end if;

  update public.stores
  set settings = coalesce(settings, '{}'::jsonb) || p_patch
  where id = p_store_id
  returning settings into v_updated_settings;

  return coalesce(v_updated_settings, '{}'::jsonb);
end;
$$;

revoke all on function public.merge_store_settings_service_atomic(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.merge_store_settings_service_atomic(bigint, jsonb) to service_role;
