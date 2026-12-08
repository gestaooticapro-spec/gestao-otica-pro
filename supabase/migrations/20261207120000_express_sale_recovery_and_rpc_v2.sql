-- Express sale recovery across direct, Pix, and carne paths.
-- 1. public.express_sale_attempts + shared advisory lock lock_express_sale_attempt
-- 2. reserve_express_sale_attempt, get_express_sale_attempt, close_express_sale_attempt, discard_expired_express_attempt_bodies
-- 3. create_paid_express_sale_v2 (direct), create_express_pix_sale_atomic, create_express_carne_sale_atomic
-- 4. Safe transition of legacy 11-arg create_paid_express_sale (replays allowed, new creation blocked if indicated_by_enabled = true)

create table if not exists public.express_sale_attempts (
  tenant_id uuid not null,
  store_id bigint not null,
  user_id uuid not null,
  attempt_key uuid not null,
  modality text check (modality is null or modality in ('direct', 'pix', 'carne')),
  payload_version integer not null default 2,
  normalized_body jsonb,
  body_hash text,
  body_discarded_at timestamptz,
  status text not null check (status in ('reserved', 'committed', 'failed_before_sale', 'closed_no_sale', 'expired')),
  sale_id bigint,
  payment_id bigint,
  result_summary jsonb,
  failure_code text,
  failure_message text,
  reserved_at timestamptz,
  expires_at timestamptz,
  body_retain_until timestamptz,
  terminated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, store_id, user_id, attempt_key)
);

create index if not exists express_sale_attempts_retain_idx
  on public.express_sale_attempts (body_retain_until)
  where normalized_body is not null and status in ('committed', 'failed_before_sale', 'closed_no_sale', 'expired');

create unique index if not exists express_sale_attempts_one_active_reserved_idx
  on public.express_sale_attempts (tenant_id, store_id, user_id)
  where status = 'reserved';

alter table public.express_sale_attempts enable row level security;
revoke all on public.express_sale_attempts from public, anon, authenticated;
grant select, insert, update on public.express_sale_attempts to service_role;

create or replace function public.lock_express_user_scope(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid
)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_tenant_id is null or p_store_id is null or p_user_id is null then
    raise exception 'Escopo de tentativa expressa invalido.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      concat_ws(':', 'express_user_scope', p_tenant_id::text, p_store_id::text, p_user_id::text),
      0
    )
  );
end;
$$;

revoke all on function public.lock_express_user_scope(uuid, bigint, uuid) from public, anon, authenticated;
grant execute on function public.lock_express_user_scope(uuid, bigint, uuid) to service_role;

create or replace function public.lock_express_sale_attempt(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_attempt_key uuid
)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_tenant_id is null or p_store_id is null or p_user_id is null or p_attempt_key is null then
    raise exception 'Chave de tentativa expressa invalida.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      concat_ws(':', 'express_attempt', p_tenant_id::text, p_store_id::text, p_user_id::text, p_attempt_key::text),
      0
    )
  );
end;
$$;

revoke all on function public.lock_express_sale_attempt(uuid, bigint, uuid, uuid) from public, anon, authenticated;
grant execute on function public.lock_express_sale_attempt(uuid, bigint, uuid, uuid) to service_role;

create or replace function public.assert_express_store_user_access(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid
)
returns void
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.profiles p
    join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id
      and p.tenant_id = p_tenant_id
      and (p.role = 'admin' or p.store_id = p_store_id)
  ) then
    raise exception 'Usuario sem acesso a esta loja.';
  end if;
end;
$$;

revoke all on function public.assert_express_store_user_access(uuid, bigint, uuid) from public, anon, authenticated;
grant execute on function public.assert_express_store_user_access(uuid, bigint, uuid) to service_role;

create or replace function public.reserve_express_sale_attempt(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_attempt_key uuid,
  p_modality text,
  p_payload_version integer,
  p_normalized_body jsonb,
  p_ttl_seconds integer default 1800
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.express_sale_attempts%rowtype;
  v_legacy public.express_sale_requests%rowtype;
  v_legacy_note text;
  v_legacy_v2 jsonb;
  v_legacy_hash text;
  v_body_hash text;
  v_now timestamptz;
  v_ttl integer := greatest(60, least(coalesce(p_ttl_seconds, 1800), 86400));
  v_retain_interval interval := interval '30 days';
begin
  perform public.assert_express_store_user_access(p_tenant_id, p_store_id, p_user_id);

  if p_modality not in ('direct', 'pix', 'carne') then
    raise exception 'Modalidade de tentativa expressa invalida.';
  end if;
  if p_normalized_body is null or jsonb_typeof(p_normalized_body) <> 'object' then
    raise exception 'Corpo normalizado da tentativa obrigatorio.';
  end if;

  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_attempt_key);
  perform pg_advisory_xact_lock(
    hashtextextended(concat_ws(':', p_tenant_id, p_store_id, p_user_id, p_attempt_key), 0)
  );
  v_now := clock_timestamp();

  v_body_hash := md5(p_normalized_body::text);

  -- Expire stale active reservations across this user/store scope before enforcing the single-active rule
  update public.express_sale_attempts
  set status = 'expired',
      terminated_at = coalesce(terminated_at, v_now),
      body_retain_until = coalesce(body_retain_until, v_now + v_retain_interval),
      updated_at = v_now
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and status = 'reserved'
    and expires_at is not null
    and expires_at <= v_now;

  select *
  into v_existing
  from public.express_sale_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  if not found then
    select *
    into v_legacy
    from public.express_sale_requests
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and request_id = p_attempt_key;

    if found then
      if p_modality <> 'direct' then
        raise exception 'ATTEMPT_MODALITY_MISMATCH: Esta tentativa legada pertence a outra modalidade.';
      end if;

      v_legacy_note := nullif(btrim(coalesce(v_legacy.request_body ->> 6, '')), '');
      if v_legacy_note is not null then
        v_legacy_note := nullif(btrim(regexp_replace(v_legacy_note, '^CPF\s*Nota:\s*', '', 'i')), '');
        if v_legacy_note is not null then
          v_legacy_note := 'CPF Nota: ' || v_legacy_note;
        end if;
      end if;

      v_legacy_v2 := jsonb_build_object(
        'v', 2,
        'modality', 'direct',
        'employeeId', (v_legacy.request_body ->> 0)::bigint,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'originalId', i."originalId",
            'type', i.type,
            'description', btrim(coalesce(i.description, '')),
            'priceCents', round(coalesce(i.price, 0) * 100)::bigint,
            'quantity', i.quantity
          ))
          from jsonb_to_recordset(coalesce(v_legacy.request_body -> 1, '[]'::jsonb)) as i("originalId" bigint, type text, description text, price numeric, quantity integer)
        ), '[]'::jsonb),
        'amountCents', round(coalesce((v_legacy.request_body ->> 2)::numeric, 0) * 100)::bigint,
        'method', v_legacy.request_body ->> 3,
        'installments', coalesce((v_legacy.request_body ->> 4)::integer, 1),
        'paidOn', v_legacy.request_body ->> 5,
        'note', v_legacy_note,
        'indicatedByStatus', null,
        'indicatedByName', null
      );
      v_legacy_hash := md5(v_legacy_v2::text);
      if v_legacy_hash is distinct from v_body_hash then
        raise exception 'ATTEMPT_BODY_CONFLICT: Esta tentativa legada foi confirmada com outros dados.';
      end if;

      return jsonb_build_object(
        'outcome', 'committed',
        'replayed', true,
        'legacy', true,
        'status', 'committed',
        'modality', 'direct',
        'payload_version', 1,
        'normalized_body', v_legacy.request_body,
        'sale_id', v_legacy.sale_id,
        'payment_id', v_legacy.payment_id,
        'result_summary', jsonb_build_object('sale_id', v_legacy.sale_id, 'payment_id', v_legacy.payment_id, 'legacy', true)
      );
    end if;
  end if;

  if v_existing.attempt_key is not null then
    -- Expire stale active reservation deterministically under the lock
    if v_existing.status = 'reserved' and v_existing.expires_at is not null and v_existing.expires_at <= v_now then
      update public.express_sale_attempts
      set status = 'expired',
          terminated_at = coalesce(terminated_at, v_now),
          body_retain_until = coalesce(body_retain_until, v_now + v_retain_interval),
          updated_at = v_now
      where tenant_id = p_tenant_id
        and store_id = p_store_id
        and user_id = p_user_id
        and attempt_key = p_attempt_key
      returning * into v_existing;
    end if;

    if v_existing.status = 'committed' then
      if v_existing.body_discarded_at is not null or v_existing.normalized_body is null then
        return jsonb_build_object(
          'outcome', 'committed',
          'status', v_existing.status,
          'modality', v_existing.modality,
          'payload_version', v_existing.payload_version,
          'body_discarded', true,
          'sale_id', v_existing.sale_id,
          'payment_id', v_existing.payment_id,
          'result_summary', v_existing.result_summary
        );
      end if;
      if v_existing.body_hash is distinct from v_body_hash then
        raise exception 'ATTEMPT_BODY_CONFLICT: Esta chave ja foi confirmada com outros dados.';
      end if;
      return jsonb_build_object(
        'outcome', 'committed',
        'status', v_existing.status,
        'modality', v_existing.modality,
        'payload_version', v_existing.payload_version,
        'normalized_body', v_existing.normalized_body,
        'sale_id', v_existing.sale_id,
        'payment_id', v_existing.payment_id,
        'result_summary', v_existing.result_summary
      );
    end if;

    if v_existing.status in ('closed_no_sale', 'expired', 'failed_before_sale') then
      raise exception 'ATTEMPT_TERMINAL: Esta tentativa ja foi encerrada ou expirou (%). Inicie uma nova tentativa.', v_existing.status;
    end if;

    -- Existing active reservation
    if v_existing.modality is distinct from p_modality or v_existing.body_hash is distinct from v_body_hash then
      raise exception 'ATTEMPT_BODY_CONFLICT: A reserva desta tentativa pertence a outros dados.';
    end if;

    return jsonb_build_object(
      'outcome', 'reserved',
      'replayed', true,
      'status', v_existing.status,
      'modality', v_existing.modality,
      'payload_version', v_existing.payload_version,
      'normalized_body', v_existing.normalized_body,
      'reserved_at', v_existing.reserved_at,
      'expires_at', v_existing.expires_at
    );
  end if;

  if exists (
    select 1
    from public.express_sale_attempts
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and status = 'reserved'
      and attempt_key <> p_attempt_key
  ) then
    raise exception 'ACTIVE_ATTEMPT_EXISTS: Ja existe outra tentativa ativa da Venda Expressa nesta loja para esta conta.';
  end if;

  insert into public.express_sale_attempts (
    tenant_id,
    store_id,
    user_id,
    attempt_key,
    modality,
    payload_version,
    normalized_body,
    body_hash,
    status,
    reserved_at,
    expires_at,
    body_retain_until,
    created_at,
    updated_at
  )
  values (
    p_tenant_id,
    p_store_id,
    p_user_id,
    p_attempt_key,
    p_modality,
    coalesce(p_payload_version, 2),
    p_normalized_body,
    v_body_hash,
    'reserved',
    v_now,
    v_now + make_interval(secs => v_ttl),
    v_now + v_retain_interval,
    v_now,
    v_now
  )
  returning * into v_existing;

  return jsonb_build_object(
    'outcome', 'reserved',
    'replayed', false,
    'status', v_existing.status,
    'modality', v_existing.modality,
    'payload_version', v_existing.payload_version,
    'normalized_body', v_existing.normalized_body,
    'reserved_at', v_existing.reserved_at,
    'expires_at', v_existing.expires_at
  );
end;
$$;

revoke all on function public.reserve_express_sale_attempt(uuid, bigint, uuid, uuid, text, integer, jsonb, integer) from public, anon, authenticated;
grant execute on function public.reserve_express_sale_attempt(uuid, bigint, uuid, uuid, text, integer, jsonb, integer) to service_role;

create or replace function public.get_express_sale_attempt(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_attempt_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.express_sale_attempts%rowtype;
  v_legacy public.express_sale_requests%rowtype;
  v_now timestamptz;
  v_sale_status text := null;
  v_pix_charge_status text := null;
begin
  perform public.assert_express_store_user_access(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_attempt_key);
  v_now := clock_timestamp();

  select *
  into v_existing
  from public.express_sale_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  if not found then
    select *
    into v_legacy
    from public.express_sale_requests
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and request_id = p_attempt_key;

    if found then
      return jsonb_build_object(
        'found', true,
        'status', 'committed',
        'modality', 'direct',
        'payload_version', 1,
        'normalized_body', v_legacy.request_body,
        'body_discarded', false,
        'sale_id', v_legacy.sale_id,
        'payment_id', v_legacy.payment_id,
        'result_summary', jsonb_build_object('sale_id', v_legacy.sale_id, 'payment_id', v_legacy.payment_id, 'legacy', true)
      );
    end if;

    return jsonb_build_object(
      'found', false,
      'status', null
    );
  end if;

  if v_existing.status = 'reserved' and v_existing.expires_at is not null and v_existing.expires_at <= v_now then
    update public.express_sale_attempts
    set status = 'expired',
        terminated_at = coalesce(terminated_at, v_now),
        updated_at = v_now
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and attempt_key = p_attempt_key
    returning * into v_existing;
  end if;

  if v_existing.sale_id is not null and to_regclass('public.vendas') is not null then
    select v.status
    into v_sale_status
    from public.vendas v
    where v.id = v_existing.sale_id
      and v.tenant_id = p_tenant_id
      and v.store_id = p_store_id;
  end if;

  if v_existing.sale_id is not null and v_existing.modality = 'pix' and to_regclass('public.pix_sale_charges') is not null then
    select c.status
    into v_pix_charge_status
    from public.pix_sale_charges c
    where c.venda_id = v_existing.sale_id
      and c.tenant_id = p_tenant_id
      and c.store_id = p_store_id
    order by c.id desc
    limit 1;
  end if;

  return jsonb_build_object(
    'found', true,
    'status', v_existing.status,
    'modality', v_existing.modality,
    'payload_version', v_existing.payload_version,
    'normalized_body', v_existing.normalized_body,
    'body_discarded', v_existing.body_discarded_at is not null,
    'sale_id', v_existing.sale_id,
    'payment_id', v_existing.payment_id,
    'sale_status', v_sale_status,
    'pix_charge_status', v_pix_charge_status,
    'result_summary', v_existing.result_summary,
    'failure_code', v_existing.failure_code,
    'failure_message', v_existing.failure_message,
    'reserved_at', v_existing.reserved_at,
    'expires_at', v_existing.expires_at,
    'terminated_at', v_existing.terminated_at
  );
end;
$$;

revoke all on function public.get_express_sale_attempt(uuid, bigint, uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_express_sale_attempt(uuid, bigint, uuid, uuid) to service_role;

create or replace function public.close_express_sale_attempt(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_attempt_key uuid,
  p_close_existing_reservation boolean default false,
  p_reason text default 'operator_closed_missing_reservation'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.express_sale_attempts%rowtype;
  v_legacy public.express_sale_requests%rowtype;
  v_now timestamptz;
  v_sale_status text := null;
  v_pix_charge_status text := null;
begin
  perform public.assert_express_store_user_access(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_attempt_key);
  perform pg_advisory_xact_lock(
    hashtextextended(concat_ws(':', p_tenant_id, p_store_id, p_user_id, p_attempt_key), 0)
  );
  v_now := clock_timestamp();

  select *
  into v_existing
  from public.express_sale_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  if not found then
    select *
    into v_legacy
    from public.express_sale_requests
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and request_id = p_attempt_key;

    if found then
      return jsonb_build_object(
        'outcome', 'already_committed',
        'status', 'committed',
        'modality', 'direct',
        'sale_id', v_legacy.sale_id,
        'payment_id', v_legacy.payment_id,
        'result_summary', jsonb_build_object('sale_id', v_legacy.sale_id, 'payment_id', v_legacy.payment_id, 'legacy', true),
        'normalized_body', v_legacy.request_body,
        'body_discarded', false,
        'can_start_new', false
      );
    end if;

      insert into public.express_sale_attempts (
      tenant_id,
      store_id,
      user_id,
      attempt_key,
      modality,
      payload_version,
      normalized_body,
      body_hash,
      body_discarded_at,
      status,
      failure_code,
      failure_message,
      body_retain_until,
      terminated_at,
      created_at,
      updated_at
    )
    values (
      p_tenant_id,
      p_store_id,
      p_user_id,
      p_attempt_key,
      null,
      2,
      null,
      null,
      v_now,
      'closed_no_sale',
      'CLOSED_WITHOUT_RESERVATION',
      coalesce(nullif(p_reason, ''), 'Tentativa encerrada sem venda gravada.'),
      v_now,
      v_now,
      v_now,
      v_now
    )
    returning * into v_existing;

    return jsonb_build_object(
      'outcome', 'closed_no_sale',
      'status', v_existing.status,
      'sale_id', null,
      'terminated_at', v_existing.terminated_at,
      'can_start_new', true
    );
  end if;

  if v_existing.status = 'reserved' and v_existing.expires_at is not null and v_existing.expires_at <= v_now then
    update public.express_sale_attempts
    set status = 'expired',
        terminated_at = coalesce(terminated_at, v_now),
        updated_at = v_now
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and attempt_key = p_attempt_key
    returning * into v_existing;
  end if;

  if v_existing.status = 'committed' then
    return jsonb_build_object(
      'outcome', 'already_committed',
      'status', v_existing.status,
      'modality', v_existing.modality,
      'sale_id', v_existing.sale_id,
      'payment_id', v_existing.payment_id,
      'result_summary', v_existing.result_summary,
      'normalized_body', v_existing.normalized_body,
      'body_discarded', v_existing.body_discarded_at is not null,
      'can_start_new', false
    );
  end if;

  if v_existing.status = 'reserved' then
    if not coalesce(p_close_existing_reservation, false) then
      return jsonb_build_object(
        'outcome', 'reservation_found',
        'status', v_existing.status,
        'modality', v_existing.modality,
        'payload_version', v_existing.payload_version,
        'normalized_body', v_existing.normalized_body,
        'reserved_at', v_existing.reserved_at,
        'expires_at', v_existing.expires_at,
        'can_start_new', false
      );
    end if;

    update public.express_sale_attempts
    set status = 'closed_no_sale',
        failure_code = 'CLOSED_RESERVATION_NO_SALE',
        failure_message = coalesce(nullif(p_reason, ''), 'Reserva encerrada manualmente sem gravacao de venda.'),
        terminated_at = v_now,
        updated_at = v_now
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and attempt_key = p_attempt_key
    returning * into v_existing;

    return jsonb_build_object(
      'outcome', 'closed_no_sale',
      'status', v_existing.status,
      'sale_id', null,
      'terminated_at', v_existing.terminated_at,
      'can_start_new', true
    );
  end if;

  -- Already terminal (closed_no_sale, expired, failed_before_sale)
  return jsonb_build_object(
    'outcome', v_existing.status,
    'status', v_existing.status,
    'sale_id', v_existing.sale_id,
    'terminated_at', v_existing.terminated_at,
    'can_start_new', true
  );
end;
$$;

revoke all on function public.close_express_sale_attempt(uuid, bigint, uuid, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.close_express_sale_attempt(uuid, bigint, uuid, uuid, boolean, text) to service_role;

create or replace function public.discard_expired_express_attempt_bodies(
  p_now timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_count integer := 0;
  v_step integer := 0;
  v_last_tenant_id uuid := null;
  v_last_store_id bigint := null;
  v_last_user_id uuid := null;
begin
  -- Single globally ordered pass over all rows needing expiration and/or body purge:
  -- acquires each user-scope lock once per contiguous (tenant, store, user) group and each attempt lock at most once
  -- to guarantee lock ordering cannot invert across concurrent cleanups.
  for v_row in
    select tenant_id, store_id, user_id, attempt_key
    from public.express_sale_attempts
    where (
      status = 'reserved'
      and expires_at is not null
      and expires_at <= p_now
    )
    or (
      status in ('committed', 'failed_before_sale', 'closed_no_sale', 'expired')
      and body_retain_until is not null
      and body_retain_until <= p_now
      and normalized_body is not null
    )
    order by tenant_id, store_id, user_id, attempt_key
  loop
    if v_last_tenant_id is distinct from v_row.tenant_id
      or v_last_store_id is distinct from v_row.store_id
      or v_last_user_id is distinct from v_row.user_id then
      perform public.lock_express_user_scope(v_row.tenant_id, v_row.store_id, v_row.user_id);
      v_last_tenant_id := v_row.tenant_id;
      v_last_store_id := v_row.store_id;
      v_last_user_id := v_row.user_id;
    end if;
    perform public.lock_express_sale_attempt(v_row.tenant_id, v_row.store_id, v_row.user_id, v_row.attempt_key);

    update public.express_sale_attempts
    set status = 'expired',
        terminated_at = coalesce(terminated_at, p_now),
        body_retain_until = coalesce(body_retain_until, p_now + interval '30 days'),
        updated_at = p_now
    where tenant_id = v_row.tenant_id
      and store_id = v_row.store_id
      and user_id = v_row.user_id
      and attempt_key = v_row.attempt_key
      and status = 'reserved'
      and expires_at is not null
      and expires_at <= p_now;

    update public.express_sale_attempts
    set normalized_body = null,
        body_discarded_at = coalesce(body_discarded_at, p_now),
        updated_at = p_now
    where tenant_id = v_row.tenant_id
      and store_id = v_row.store_id
      and user_id = v_row.user_id
      and attempt_key = v_row.attempt_key
      and status in ('committed', 'failed_before_sale', 'closed_no_sale', 'expired')
      and body_retain_until is not null
      and body_retain_until <= p_now
      and normalized_body is not null;

    get diagnostics v_step = row_count;
    v_count := v_count + v_step;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.discard_expired_express_attempt_bodies(timestamptz) from public, anon, authenticated;
grant execute on function public.discard_expired_express_attempt_bodies(timestamptz) to service_role;

-- V2 atomic direct Express sale (reservation-enforced + indicated_by + lifecycle events)
drop function if exists public.create_paid_express_sale_v2(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid, text, text);
create or replace function public.create_paid_express_sale_v2(
  p_store_id bigint,
  p_tenant_id uuid,
  p_user_id uuid,
  p_employee_id bigint,
  p_items jsonb,
  p_amount numeric,
  p_method text,
  p_installments integer,
  p_paid_on date,
  p_note text,
  p_request_id uuid,
  p_indicated_by_status text default null,
  p_indicated_by text default null,
  p_authorized_by_employee_id bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.express_sale_attempts%rowtype;
  v_now timestamptz;
  v_customer_id bigint;
  v_sale_id bigint;
  v_payment_id bigint;
  v_total numeric;
  v_legacy_body jsonb;
  v_existing_legacy public.express_sale_requests%rowtype;
  v_norm_indicated text;
  v_norm_note text;
  v_auth_employee_id bigint;
  v_expected_body jsonb;
  v_expected_hash text;
begin
  perform public.assert_express_store_user_access(p_tenant_id, p_store_id, p_user_id);

  if p_request_id is null then
    raise exception 'Tentativa da venda obrigatoria.';
  end if;

  -- Same advisory lock ordering across reservation, creation, close, and expiration
  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_request_id);

  -- Also keep compatibility with legacy advisory lock key
  perform pg_advisory_xact_lock(
    hashtextextended(concat_ws(':', p_tenant_id, p_store_id, p_user_id, p_request_id), 0)
  );
  v_now := clock_timestamp();
  v_auth_employee_id := coalesce(p_authorized_by_employee_id, p_employee_id);

  v_norm_indicated := case
    when p_indicated_by_status = 'informed' then public.normalize_indicated_by_name(p_indicated_by)
    else null
  end;
  v_norm_note := nullif(btrim(coalesce(p_note, '')), '');
  if v_norm_note is not null then
    v_norm_note := nullif(btrim(regexp_replace(v_norm_note, '^CPF\s*Nota:\s*', '', 'i')), '');
    if v_norm_note is not null then
      v_norm_note := 'CPF Nota: ' || v_norm_note;
    end if;
  end if;

  v_expected_body := jsonb_build_object(
    'v', 2,
    'modality', 'direct',
    'employeeId', p_employee_id,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'originalId', i."originalId",
        'type', i.type,
        'description', btrim(coalesce(i.description, '')),
        'priceCents', round(coalesce(i.price, 0) * 100)::bigint,
        'quantity', i.quantity
      ))
      from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i("originalId" bigint, type text, description text, price numeric, quantity integer)
    ), '[]'::jsonb),
    'amountCents', round(coalesce(p_amount, 0) * 100)::bigint,
    'method', p_method,
    'installments', coalesce(p_installments, 1),
    'paidOn', p_paid_on::text,
    'note', v_norm_note,
    'indicatedByStatus', p_indicated_by_status,
    'indicatedByName', v_norm_indicated
  );
  v_expected_hash := md5(v_expected_body::text);

  select *
  into v_attempt
  from public.express_sale_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_request_id;

  if found then
    if v_attempt.status = 'reserved' and v_attempt.expires_at is not null and v_attempt.expires_at <= v_now then
      update public.express_sale_attempts
      set status = 'expired',
          terminated_at = coalesce(terminated_at, v_now),
          body_retain_until = coalesce(body_retain_until, v_now + interval '30 days'),
          updated_at = v_now
      where tenant_id = p_tenant_id
        and store_id = p_store_id
        and user_id = p_user_id
        and attempt_key = p_request_id;
      return jsonb_build_object(
        'outcome', 'expired',
        'expired', true,
        'error_code', 'ATTEMPT_EXPIRED',
        'message', 'A reserva desta tentativa expirou. Inicie uma nova tentativa.'
      );
    end if;

    if v_attempt.status = 'committed' then
      if v_attempt.body_discarded_at is not null or v_attempt.normalized_body is null then
        return jsonb_build_object(
          'sale_id', v_attempt.sale_id,
          'payment_id', v_attempt.payment_id,
          'replayed', true,
          'body_discarded', true
        );
      end if;
      if v_attempt.body_hash is distinct from v_expected_hash then
        raise exception 'ATTEMPT_BODY_CONFLICT: Esta tentativa ja foi confirmada com outros dados.';
      end if;
      return jsonb_build_object(
        'sale_id', v_attempt.sale_id,
        'payment_id', v_attempt.payment_id,
        'replayed', true
      );
    end if;

    if v_attempt.status in ('closed_no_sale', 'expired', 'failed_before_sale') then
      raise exception 'ATTEMPT_TERMINAL: Esta tentativa foi encerrada (%). Inicie uma nova tentativa.', v_attempt.status;
    end if;

    if v_attempt.modality <> 'direct' then
      raise exception 'ATTEMPT_MODALITY_MISMATCH: A tentativa foi reservada para outra modalidade.';
    end if;
    if v_attempt.body_hash is distinct from v_expected_hash then
      raise exception 'ATTEMPT_BODY_CONFLICT: Os dados da venda divergem da reserva confirmada.';
    end if;
  else
    -- Legacy replay check (if created before express_sale_attempts existed)
    v_legacy_body := jsonb_build_array(p_employee_id, p_items, p_amount, p_method, p_installments, p_paid_on, p_note);
    select *
    into v_existing_legacy
    from public.express_sale_requests
    where tenant_id = p_tenant_id and store_id = p_store_id and user_id = p_user_id and request_id = p_request_id;
    if found then
      if v_existing_legacy.request_body is distinct from v_legacy_body then
        raise exception 'A tentativa ja foi registrada com outros dados.';
      end if;
      return jsonb_build_object(
        'sale_id', v_existing_legacy.sale_id,
        'payment_id', v_existing_legacy.payment_id,
        'replayed', true
      );
    end if;

    raise exception 'ATTEMPT_NOT_RESERVED: Reserve a tentativa antes de confirmar a venda.';
  end if;

  if not exists (
    select 1 from public.employees
    where id = p_employee_id and store_id = p_store_id and tenant_id = p_tenant_id and is_active
  ) then
    raise exception 'Vendedor invalido ou inativo.';
  end if;

  if not exists (
    select 1 from public.employees
    where id = v_auth_employee_id and store_id = p_store_id and tenant_id = p_tenant_id and is_active
  ) then
    raise exception 'Funcionario autorizador invalido ou inativo.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A cesta da venda esta vazia.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as i(quantity integer, price numeric)
    where quantity is null or quantity <= 0 or price is null or price < 0
  ) then
    raise exception 'A cesta possui item invalido.';
  end if;

  select sum(round(quantity * price, 2)) into v_total
  from jsonb_to_recordset(p_items) as i(quantity integer, price numeric);

  if p_amount is null or round(p_amount, 2) <> v_total or v_total <= 0 then
    raise exception 'O valor do pagamento deve ser igual ao total da cesta.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_items) as i("originalId" bigint)
    where not exists (
      select 1 from public.products p
      where p.id = i."originalId" and p.store_id = p_store_id and p.tenant_id = p_tenant_id
    )
  ) then
    raise exception 'A cesta possui produto fora da loja.';
  end if;

  select id into v_customer_id
  from public.customers
  where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
  order by id limit 1;

  if v_customer_id is null then
    perform 1 from public.stores where id = p_store_id for update;
    select id into v_customer_id
    from public.customers
    where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
    order by id limit 1;
    if v_customer_id is null then
      insert into public.customers (store_id, tenant_id, full_name)
      values (p_store_id, p_tenant_id, 'Consumidor Final')
      returning id into v_customer_id;
    end if;
  end if;

  perform set_config('app.sale_event_origin', 'express_direct', true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);
  perform set_config('app.sale_actor_employee_id', v_auth_employee_id::text, true);
  perform set_config('app.defer_express_close_event', '1', true);

  insert into public.vendas (
    store_id, tenant_id, customer_id, employee_id, created_by_user_id,
    status, data_fechamento, valor_total, valor_final, valor_restante,
    indicado_por_status, indicado_por
  )
  values (
    p_store_id, p_tenant_id, v_customer_id, p_employee_id, p_user_id,
    'Fechada', v_now, v_total, v_total, 0,
    p_indicated_by_status, v_norm_indicated
  )
  returning id into v_sale_id;

  insert into public.venda_itens (
    tenant_id, store_id, venda_id, item_tipo, descricao,
    quantidade, valor_unitario, valor_total_item, product_id
  )
  select
    p_tenant_id, p_store_id, v_sale_id,
    case when i.type = 'armacoes' then 'Armacao' else 'Outro' end,
    i.description, i.quantity, i.price, round(i.quantity * i.price, 2), i."originalId"
  from jsonb_to_recordset(p_items) as i(type text, description text, quantity integer, price numeric, "originalId" bigint);

  insert into public.pagamentos (
    tenant_id, store_id, venda_id, customer_id, employee_id, created_by_user_id,
    valor_pago, forma_pagamento, parcelas, data_pagamento, obs
  )
  values (
    p_tenant_id, p_store_id, v_sale_id, v_customer_id, v_auth_employee_id, p_user_id,
    v_total, p_method, p_installments, p_paid_on, v_norm_note
  )
  returning id into v_payment_id;

  -- Record close lifecycle event after items and payment exist so composition is proven
  perform set_config('app.defer_express_close_event', '0', true);
  perform public.record_sale_close_event_internal(v_sale_id, 'express_direct', p_user_id, v_auth_employee_id, v_now);

  update public.express_sale_attempts
  set status = 'committed',
      sale_id = v_sale_id,
      payment_id = v_payment_id,
      result_summary = jsonb_build_object(
        'sale_id', v_sale_id,
        'payment_id', v_payment_id,
        'seller_employee_id', p_employee_id,
        'authorized_by_employee_id', v_auth_employee_id,
        'indicated_by_status', p_indicated_by_status,
        'indicated_by', v_norm_indicated
      ),
      terminated_at = v_now,
      updated_at = v_now
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_request_id;

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'payment_id', v_payment_id,
    'replayed', false
  );
end;
$$;

revoke all on function public.create_paid_express_sale_v2(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function public.create_paid_express_sale_v2(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid, text, text, bigint) to service_role;

-- Update legacy 11-parameter overload:
--   * preserves authorized replay of prior express_sale_requests (even if indicated_by_enabled was turned on later)
--   * rejects closed/expired attempt keys
--   * blocks new creation when indicated_by_enabled = true so old signature cannot bypass Indicado por
create or replace function public.create_paid_express_sale(
  p_store_id bigint, p_tenant_id uuid, p_user_id uuid, p_employee_id bigint,
  p_items jsonb, p_amount numeric, p_method text, p_installments integer, p_paid_on date, p_note text, p_request_id uuid
) returns jsonb
language plpgsql set search_path = public
as $$
declare
  v_customer_id bigint;
  v_sale_id bigint;
  v_payment_id bigint;
  v_total numeric;
  v_body jsonb;
  v_existing public.express_sale_requests%rowtype;
  v_attempt public.express_sale_attempts%rowtype;
  v_indicated_enabled boolean := false;
  v_legacy_note text;
  v_legacy_v2 jsonb;
  v_legacy_hash text;
  v_now timestamptz;
begin
  if not exists (
    select 1 from public.profiles p join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id and p.tenant_id = p_tenant_id and (p.role = 'admin' or p.store_id = p_store_id)
  ) then raise exception 'Usuario sem acesso a esta loja.'; end if;
  if p_request_id is null then raise exception 'Tentativa da venda obrigatoria.'; end if;

  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_request_id);
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':', p_tenant_id, p_store_id, p_user_id, p_request_id), 0));
  v_now := clock_timestamp();

  v_body := jsonb_build_array(p_employee_id, p_items, p_amount, p_method, p_installments, p_paid_on, p_note);
  select * into v_existing from public.express_sale_requests
  where tenant_id = p_tenant_id and store_id = p_store_id and user_id = p_user_id and request_id = p_request_id;
  if found then
    if v_existing.request_body is distinct from v_body then
      raise exception 'A tentativa ja foi registrada com outros dados.';
    end if;
    return jsonb_build_object('sale_id', v_existing.sale_id, 'payment_id', v_existing.payment_id, 'replayed', true);
  end if;

  -- Expire stale active reservations across this user/store scope before enforcing single-active-attempt guard
  update public.express_sale_attempts
  set status = 'expired',
      terminated_at = coalesce(terminated_at, v_now),
      body_retain_until = coalesce(body_retain_until, v_now + interval '30 days'),
      updated_at = v_now
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and status = 'reserved'
    and expires_at is not null
    and expires_at <= v_now;

  select * into v_attempt from public.express_sale_attempts
  where tenant_id = p_tenant_id and store_id = p_store_id and user_id = p_user_id and attempt_key = p_request_id;
  if found then
    if v_attempt.status = 'committed' then
      if v_attempt.modality <> 'direct' then
        raise exception 'ATTEMPT_MODALITY_MISMATCH: Esta chave pertence a outra modalidade da Venda Expressa.';
      end if;
      v_legacy_note := nullif(btrim(coalesce(p_note, '')), '');
      if v_legacy_note is not null then
        v_legacy_note := nullif(btrim(regexp_replace(v_legacy_note, '^CPF\s*Nota:\s*', '', 'i')), '');
        if v_legacy_note is not null then
          v_legacy_note := 'CPF Nota: ' || v_legacy_note;
        end if;
      end if;
      v_legacy_v2 := jsonb_build_object(
        'v', 2,
        'modality', 'direct',
        'employeeId', p_employee_id,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'originalId', i."originalId",
            'type', i.type,
            'description', btrim(coalesce(i.description, '')),
            'priceCents', round(coalesce(i.price, 0) * 100)::bigint,
            'quantity', i.quantity
          ))
          from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i("originalId" bigint, type text, description text, price numeric, quantity integer)
        ), '[]'::jsonb),
        'amountCents', round(coalesce(p_amount, 0) * 100)::bigint,
        'method', p_method,
        'installments', coalesce(p_installments, 1),
        'paidOn', p_paid_on::text,
        'note', v_legacy_note,
        'indicatedByStatus', null,
        'indicatedByName', null
      );
      v_legacy_hash := md5(v_legacy_v2::text);
      if v_attempt.body_hash is distinct from v_legacy_hash then
        raise exception 'ATTEMPT_BODY_CONFLICT: Esta tentativa ja foi confirmada com outros dados.';
      end if;
      return jsonb_build_object(
        'sale_id', v_attempt.sale_id,
        'payment_id', v_attempt.payment_id,
        'replayed', true,
        'body_discarded', v_attempt.body_discarded_at is not null
      );
    end if;
    if v_attempt.status = 'reserved' then
      raise exception 'ATTEMPT_V2_RESERVED: Esta chave pertence a uma reserva v2. Conclua ou encerre pela tela atual.';
    end if;
    if v_attempt.status in ('closed_no_sale', 'expired', 'failed_before_sale') then
      raise exception 'ATTEMPT_TERMINAL: Esta tentativa ja foi encerrada.';
    end if;
  end if;

  if exists (
    select 1
    from public.express_sale_attempts
    where tenant_id = p_tenant_id
      and store_id = p_store_id
      and user_id = p_user_id
      and status = 'reserved'
      and attempt_key <> p_request_id
  ) then
    raise exception 'ACTIVE_ATTEMPT_EXISTS: Ja existe outra tentativa ativa da Venda Expressa nesta loja para esta conta.';
  end if;

  perform public.lock_tenant_feature_scope(p_tenant_id);
  select coalesce(indicated_by_enabled, false) into v_indicated_enabled
  from public.tenant_feature_settings
  where tenant_id = p_tenant_id;
  if coalesce(v_indicated_enabled, false) then
    raise exception 'INDICATED_BY_REQUIRED: Atualize a tela para informar quem indicou antes de concluir a venda.';
  end if;

  if not exists (
    select 1 from public.employees where id = p_employee_id and store_id = p_store_id
      and tenant_id = p_tenant_id and is_active
  ) then raise exception 'Funcionario autorizador invalido ou inativo.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A cesta da venda esta vazia.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as i(quantity integer, price numeric)
    where quantity is null or quantity <= 0 or price is null or price < 0
  ) then raise exception 'A cesta possui item invalido.'; end if;

  select sum(round(quantity * price, 2)) into v_total
  from jsonb_to_recordset(p_items) as i(quantity integer, price numeric);
  if p_amount is null or round(p_amount, 2) <> v_total or v_total <= 0 then
    raise exception 'O valor do pagamento deve ser igual ao total da cesta.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_items) as i("originalId" bigint)
    where not exists (select 1 from public.products p where p.id = i."originalId"
      and p.store_id = p_store_id and p.tenant_id = p_tenant_id)
  ) then raise exception 'A cesta possui produto fora da loja.'; end if;

  select id into v_customer_id from public.customers
  where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
  order by id limit 1;
  if v_customer_id is null then
    perform 1 from public.stores where id = p_store_id for update;
    select id into v_customer_id from public.customers
    where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
    order by id limit 1;
    if v_customer_id is null then
      insert into public.customers (store_id, tenant_id, full_name)
      values (p_store_id, p_tenant_id, 'Consumidor Final') returning id into v_customer_id;
    end if;
  end if;

  perform set_config('app.sale_event_origin', 'express_direct_legacy', true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);
  perform set_config('app.sale_actor_employee_id', p_employee_id::text, true);
  perform set_config('app.defer_express_close_event', '1', true);

  insert into public.vendas (store_id, tenant_id, customer_id, employee_id, created_by_user_id,
    status, data_fechamento, valor_total, valor_final, valor_restante)
  values (p_store_id, p_tenant_id, v_customer_id, p_employee_id, p_user_id,
    'Fechada', now(), v_total, v_total, 0) returning id into v_sale_id;

  insert into public.venda_itens (tenant_id, store_id, venda_id, item_tipo, descricao,
    quantidade, valor_unitario, valor_total_item, product_id)
  select p_tenant_id, p_store_id, v_sale_id, case when i.type = 'armacoes' then 'Armacao' else 'Outro' end,
    i.description, i.quantity, i.price, round(i.quantity * i.price, 2), i."originalId"
  from jsonb_to_recordset(p_items) as i(type text, description text, quantity integer, price numeric, "originalId" bigint);

  insert into public.pagamentos (tenant_id, store_id, venda_id, created_by_user_id,
    valor_pago, forma_pagamento, parcelas, data_pagamento, obs)
  values (p_tenant_id, p_store_id, v_sale_id, p_user_id, v_total, p_method, p_installments, p_paid_on, p_note)
  returning id into v_payment_id;

  perform set_config('app.defer_express_close_event', '0', true);
  perform public.record_sale_close_event_internal(v_sale_id, 'express_direct_legacy', p_user_id, p_employee_id, now());

  insert into public.express_sale_requests (tenant_id, store_id, user_id, request_id, request_body, sale_id, payment_id)
  values (p_tenant_id, p_store_id, p_user_id, p_request_id, v_body, v_sale_id, v_payment_id);
  return jsonb_build_object('sale_id', v_sale_id, 'payment_id', v_payment_id, 'replayed', false);
end;
$$;

revoke all on function public.create_paid_express_sale(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid) from public, anon, authenticated;
grant execute on function public.create_paid_express_sale(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid) to service_role;

-- Atomic Express Pix provisional sale creation (coupled with attempt reservation)
drop function if exists public.create_express_pix_sale_atomic(bigint, uuid, uuid, bigint, jsonb, numeric, uuid, text, text);
create or replace function public.create_express_pix_sale_atomic(
  p_store_id bigint,
  p_tenant_id uuid,
  p_user_id uuid,
  p_employee_id bigint,
  p_items jsonb,
  p_amount numeric,
  p_attempt_key uuid,
  p_indicated_by_status text default null,
  p_indicated_by text default null,
  p_authorized_by_employee_id bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.express_sale_attempts%rowtype;
  v_now timestamptz;
  v_customer_id bigint;
  v_sale_id bigint;
  v_total numeric;
  v_norm_indicated text;
  v_auth_employee_id bigint;
  v_expected_body jsonb;
  v_expected_hash text;
begin
  perform public.assert_express_store_user_access(p_tenant_id, p_store_id, p_user_id);

  if p_attempt_key is null then
    raise exception 'Chave da tentativa Pix obrigatoria.';
  end if;

  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_attempt_key);
  v_now := clock_timestamp();
  v_auth_employee_id := coalesce(p_authorized_by_employee_id, p_employee_id);

  v_norm_indicated := case
    when p_indicated_by_status = 'informed' then public.normalize_indicated_by_name(p_indicated_by)
    else null
  end;

  v_expected_body := jsonb_build_object(
    'v', 2,
    'modality', 'pix',
    'employeeId', p_employee_id,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'originalId', i."originalId",
        'type', i.type,
        'description', btrim(coalesce(i.description, '')),
        'priceCents', round(coalesce(i.price, 0) * 100)::bigint,
        'quantity', i.quantity
      ))
      from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i("originalId" bigint, type text, description text, price numeric, quantity integer)
    ), '[]'::jsonb),
    'amountCents', round(coalesce(p_amount, 0) * 100)::bigint,
    'indicatedByStatus', p_indicated_by_status,
    'indicatedByName', v_norm_indicated
  );
  v_expected_hash := md5(v_expected_body::text);

  select *
  into v_attempt
  from public.express_sale_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  if not found then
    raise exception 'ATTEMPT_NOT_RESERVED: Reserve a tentativa Pix antes de criar a venda.';
  end if;

  if v_attempt.status = 'reserved' and v_attempt.expires_at is not null and v_attempt.expires_at <= v_now then
    update public.express_sale_attempts
    set status = 'expired',
        terminated_at = coalesce(terminated_at, v_now),
        body_retain_until = coalesce(body_retain_until, v_now + interval '30 days'),
        updated_at = v_now
    where tenant_id = p_tenant_id and store_id = p_store_id and user_id = p_user_id and attempt_key = p_attempt_key;
    return jsonb_build_object(
      'outcome', 'expired',
      'expired', true,
      'error_code', 'ATTEMPT_EXPIRED',
      'message', 'A reserva Pix expirou. Inicie uma nova tentativa.'
    );
  end if;

  if v_attempt.status = 'committed' then
    if v_attempt.body_discarded_at is not null or v_attempt.normalized_body is null then
      return jsonb_build_object('sale_id', v_attempt.sale_id, 'replayed', true, 'body_discarded', true);
    end if;
    if v_attempt.body_hash is distinct from v_expected_hash then
      raise exception 'ATTEMPT_BODY_CONFLICT: Esta tentativa Pix ja foi confirmada com outros dados.';
    end if;
    return jsonb_build_object('sale_id', v_attempt.sale_id, 'replayed', true);
  end if;

  if v_attempt.status in ('closed_no_sale', 'expired', 'failed_before_sale') then
    raise exception 'ATTEMPT_TERMINAL: Esta tentativa Pix ja foi encerrada.';
  end if;

  if v_attempt.modality <> 'pix' then
    raise exception 'ATTEMPT_MODALITY_MISMATCH: A tentativa pertence a outra modalidade.';
  end if;
  if v_attempt.body_hash is distinct from v_expected_hash then
    raise exception 'ATTEMPT_BODY_CONFLICT: Os dados do Pix divergem da reserva confirmada.';
  end if;

  if not exists (
    select 1 from public.employees
    where id = p_employee_id and store_id = p_store_id and tenant_id = p_tenant_id and is_active
  ) then
    raise exception 'Vendedor invalido ou inativo.';
  end if;

  if not exists (
    select 1 from public.employees
    where id = v_auth_employee_id and store_id = p_store_id and tenant_id = p_tenant_id and is_active
  ) then
    raise exception 'Funcionario autorizador invalido ou inativo.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A cesta da venda esta vazia.';
  end if;

  select sum(round(quantity * price, 2)) into v_total
  from jsonb_to_recordset(p_items) as i(quantity integer, price numeric);

  if p_amount is null or round(p_amount, 2) <> v_total or v_total <= 0 then
    raise exception 'O valor do Pix deve ser igual ao total da cesta.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_items) as i("originalId" bigint)
    where not exists (
      select 1 from public.products p
      where p.id = i."originalId" and p.store_id = p_store_id and p.tenant_id = p_tenant_id
    )
  ) then
    raise exception 'A cesta possui produto fora da loja.';
  end if;

  v_norm_indicated := case
    when p_indicated_by_status = 'informed' then public.normalize_indicated_by_name(p_indicated_by)
    else null
  end;

  select id into v_customer_id
  from public.customers
  where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
  order by id limit 1;

  if v_customer_id is null then
    perform 1 from public.stores where id = p_store_id for update;
    select id into v_customer_id
    from public.customers
    where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
    order by id limit 1;
    if v_customer_id is null then
      insert into public.customers (store_id, tenant_id, full_name)
      values (p_store_id, p_tenant_id, 'Consumidor Final')
      returning id into v_customer_id;
    end if;
  end if;

  perform set_config('app.sale_event_origin', 'express_pix', true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);
  perform set_config('app.sale_actor_employee_id', v_auth_employee_id::text, true);

  insert into public.vendas (
    store_id, tenant_id, customer_id, employee_id, created_by_user_id,
    status, valor_total, valor_final, valor_restante,
    indicado_por_status, indicado_por
  )
  values (
    p_store_id, p_tenant_id, v_customer_id, p_employee_id, p_user_id,
    'Em Aberto', v_total, v_total, v_total,
    p_indicated_by_status, v_norm_indicated
  )
  returning id into v_sale_id;

  insert into public.venda_itens (
    tenant_id, store_id, venda_id, item_tipo, descricao,
    quantidade, valor_unitario, valor_total_item, product_id
  )
  select
    p_tenant_id, p_store_id, v_sale_id,
    case when i.type = 'armacoes' then 'Armacao' else 'Outro' end,
    i.description, i.quantity, i.price, round(i.quantity * i.price, 2), i."originalId"
  from jsonb_to_recordset(p_items) as i(type text, description text, quantity integer, price numeric, "originalId" bigint);

  update public.express_sale_attempts
  set status = 'committed',
      sale_id = v_sale_id,
      result_summary = jsonb_build_object(
        'sale_id', v_sale_id,
        'seller_employee_id', p_employee_id,
        'authorized_by_employee_id', v_auth_employee_id,
        'indicated_by_status', p_indicated_by_status,
        'indicated_by', v_norm_indicated
      ),
      terminated_at = v_now,
      updated_at = v_now
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  return jsonb_build_object('sale_id', v_sale_id, 'replayed', false);
end;
$$;

revoke all on function public.create_express_pix_sale_atomic(bigint, uuid, uuid, bigint, jsonb, numeric, uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function public.create_express_pix_sale_atomic(bigint, uuid, uuid, bigint, jsonb, numeric, uuid, text, text, bigint) to service_role;

-- Atomic Express Carne sale creation (isolates store/tenant/customer/employee/products + attempt recovery)
create or replace function public.create_express_carne_sale_atomic(
  p_store_id bigint,
  p_tenant_id uuid,
  p_user_id uuid,
  p_employee_id bigint,
  p_customer_id bigint,
  p_items jsonb,
  p_attempt_key uuid,
  p_indicated_by_status text default null,
  p_indicated_by text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.express_sale_attempts%rowtype;
  v_now timestamptz;
  v_sale_id bigint;
  v_total numeric;
  v_norm_indicated text;
  v_expected_body jsonb;
  v_expected_hash text;
begin
  perform public.assert_express_store_user_access(p_tenant_id, p_store_id, p_user_id);

  if p_attempt_key is null then
    raise exception 'Chave da tentativa de carne obrigatoria.';
  end if;

  perform public.lock_express_user_scope(p_tenant_id, p_store_id, p_user_id);
  perform public.lock_express_sale_attempt(p_tenant_id, p_store_id, p_user_id, p_attempt_key);
  v_now := clock_timestamp();

  v_norm_indicated := case
    when p_indicated_by_status = 'informed' then public.normalize_indicated_by_name(p_indicated_by)
    else null
  end;

  v_expected_body := jsonb_build_object(
    'v', 2,
    'modality', 'carne',
    'employeeId', p_employee_id,
    'customerId', p_customer_id,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'originalId', i."originalId",
        'type', i.type,
        'description', btrim(coalesce(i.description, '')),
        'priceCents', round(coalesce(i.price, 0) * 100)::bigint,
        'quantity', i.quantity
      ))
      from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i("originalId" bigint, type text, description text, price numeric, quantity integer)
    ), '[]'::jsonb),
    'indicatedByStatus', p_indicated_by_status,
    'indicatedByName', v_norm_indicated
  );
  v_expected_hash := md5(v_expected_body::text);

  select *
  into v_attempt
  from public.express_sale_attempts
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  if not found then
    raise exception 'ATTEMPT_NOT_RESERVED: Reserve a tentativa antes de criar a venda do carne.';
  end if;

  if v_attempt.status = 'reserved' and v_attempt.expires_at is not null and v_attempt.expires_at <= v_now then
    update public.express_sale_attempts
    set status = 'expired',
        terminated_at = coalesce(terminated_at, v_now),
        body_retain_until = coalesce(body_retain_until, v_now + interval '30 days'),
        updated_at = v_now
    where tenant_id = p_tenant_id and store_id = p_store_id and user_id = p_user_id and attempt_key = p_attempt_key;
    return jsonb_build_object(
      'outcome', 'expired',
      'expired', true,
      'error_code', 'ATTEMPT_EXPIRED',
      'message', 'A reserva expirou. Inicie uma nova tentativa.'
    );
  end if;

  if v_attempt.status = 'committed' then
    if v_attempt.body_discarded_at is not null or v_attempt.normalized_body is null then
      return jsonb_build_object('sale_id', v_attempt.sale_id, 'customer_id', p_customer_id, 'replayed', true, 'body_discarded', true);
    end if;
    if v_attempt.body_hash is distinct from v_expected_hash then
      raise exception 'ATTEMPT_BODY_CONFLICT: Esta tentativa de carne ja foi confirmada com outros dados.';
    end if;
    return jsonb_build_object('sale_id', v_attempt.sale_id, 'customer_id', p_customer_id, 'replayed', true);
  end if;

  if v_attempt.status in ('closed_no_sale', 'expired', 'failed_before_sale') then
    raise exception 'ATTEMPT_TERMINAL: Esta tentativa ja foi encerrada.';
  end if;

  if v_attempt.modality <> 'carne' then
    raise exception 'ATTEMPT_MODALITY_MISMATCH: A tentativa pertence a outra modalidade.';
  end if;
  if v_attempt.body_hash is distinct from v_expected_hash then
    raise exception 'ATTEMPT_BODY_CONFLICT: Os dados do carne divergem da reserva confirmada.';
  end if;

  if not exists (
    select 1 from public.employees
    where id = p_employee_id and store_id = p_store_id and tenant_id = p_tenant_id and is_active
  ) then
    raise exception 'Vendedor invalido ou inativo nesta loja.';
  end if;

  if not exists (
    select 1 from public.customers
    where id = p_customer_id and store_id = p_store_id and tenant_id = p_tenant_id
  ) then
    raise exception 'Cliente nao encontrado nesta loja.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A cesta da venda esta vazia.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as i(quantity integer, price numeric)
    where quantity is null or quantity <= 0 or price is null or price < 0
  ) then
    raise exception 'A cesta possui item invalido.';
  end if;

  select sum(round(quantity * price, 2)) into v_total
  from jsonb_to_recordset(p_items) as i(quantity integer, price numeric);

  if v_total is null or v_total <= 0 then
    raise exception 'O total da venda deve ser maior que zero.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_items) as i("originalId" bigint)
    where not exists (
      select 1 from public.products p
      where p.id = i."originalId" and p.store_id = p_store_id and p.tenant_id = p_tenant_id
    )
  ) then
    raise exception 'A cesta possui produto fora da loja.';
  end if;

  v_norm_indicated := case
    when p_indicated_by_status = 'informed' then public.normalize_indicated_by_name(p_indicated_by)
    else null
  end;

  perform set_config('app.sale_event_origin', 'express_carne', true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);
  perform set_config('app.sale_actor_employee_id', p_employee_id::text, true);

  insert into public.vendas (
    store_id, tenant_id, customer_id, employee_id, created_by_user_id,
    status, valor_total, valor_final, valor_restante,
    indicado_por_status, indicado_por
  )
  values (
    p_store_id, p_tenant_id, p_customer_id, p_employee_id, p_user_id,
    'Em Aberto', v_total, v_total, v_total,
    p_indicated_by_status, v_norm_indicated
  )
  returning id into v_sale_id;

  insert into public.venda_itens (
    tenant_id, store_id, venda_id, item_tipo, descricao,
    quantidade, valor_unitario, valor_total_item, product_id
  )
  select
    p_tenant_id, p_store_id, v_sale_id,
    case when i.type = 'armacoes' then 'Armacao' else 'Outro' end,
    i.description, i.quantity, i.price, round(i.quantity * i.price, 2), i."originalId"
  from jsonb_to_recordset(p_items) as i(type text, description text, quantity integer, price numeric, "originalId" bigint);

  update public.express_sale_attempts
  set status = 'committed',
      sale_id = v_sale_id,
      result_summary = jsonb_build_object(
        'sale_id', v_sale_id,
        'customer_id', p_customer_id,
        'indicated_by_status', p_indicated_by_status,
        'indicated_by', v_norm_indicated
      ),
      terminated_at = v_now,
      updated_at = v_now
  where tenant_id = p_tenant_id
    and store_id = p_store_id
    and user_id = p_user_id
    and attempt_key = p_attempt_key;

  return jsonb_build_object('sale_id', v_sale_id, 'customer_id', p_customer_id, 'replayed', false);
end;
$$;

revoke all on function public.create_express_carne_sale_atomic(bigint, uuid, uuid, bigint, bigint, jsonb, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_express_carne_sale_atomic(bigint, uuid, uuid, bigint, bigint, jsonb, uuid, text, text) to service_role;
