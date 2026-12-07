-- 1. Indicado por columns and serialized insert guard on public.vendas
-- 2. Proven sale lifecycle events (opened, closed, reopened, reclosed, cancelled, provisional_pix_discarded, returned)
-- 3. Coverage markers per store, metric, source, and interval (no retroactive fake completion)
-- 4. Pix provider settlement timestamp proof columns (conditional if tables exist)
-- 5. Cashbox closing count origin metadata on public.caixa_diario (conditional if table exists)

alter table public.vendas
  add column if not exists indicado_por_status text;

alter table public.vendas
  add column if not exists indicado_por text;

alter table public.vendas
  drop constraint if exists vendas_indicado_por_integrity_check;

alter table public.vendas
  add constraint vendas_indicado_por_integrity_check
  check (
    (indicado_por_status is null and indicado_por is null)
    or (indicado_por_status = 'none_explicit' and indicado_por is null)
    or (
      indicado_por_status = 'informed'
      and indicado_por is not null
      and btrim(indicado_por) <> ''
      and char_length(indicado_por) <= 120
      and indicado_por = regexp_replace(btrim(indicado_por), '\s+', ' ', 'g')
    )
  );

create or replace function public.normalize_indicated_by_name(p_value text)
returns text
language sql
immutable
as $$
  select nullif(regexp_replace(btrim(coalesce(p_value, '')), '\s+', ' ', 'g'), '');
$$;

revoke all on function public.normalize_indicated_by_name(text) from public, anon, authenticated;
grant execute on function public.normalize_indicated_by_name(text) to service_role;

create or replace function public.guard_vendas_indicated_by_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_indicated_enabled boolean := false;
begin
  if coalesce(new.is_historical_import, false) then
    return new;
  end if;

  if new.tenant_id is null then
    raise exception 'Venda sem empresa vinculada.';
  end if;

  -- Same advisory lock used by update_tenant_feature_settings, works even without a row.
  perform public.lock_tenant_feature_scope(new.tenant_id);

  if new.indicado_por_status = 'informed' then
    new.indicado_por := public.normalize_indicated_by_name(new.indicado_por);
    if new.indicado_por is null then
      raise exception 'INDICATED_BY_REQUIRED: Informe quem indicou ou marque "Nao houve indicacao" para salvar a venda.';
    end if;
    if char_length(new.indicado_por) > 120 then
      raise exception 'INDICATED_BY_INVALID: O nome de quem indicou deve ter no maximo 120 caracteres.';
    end if;
  elsif new.indicado_por_status = 'none_explicit' then
    new.indicado_por := null;
  elsif new.indicado_por_status is not null then
    raise exception 'INDICATED_BY_INVALID: Situacao de indicacao invalida.';
  elsif new.indicado_por is not null then
    raise exception 'INDICATED_BY_INVALID: Situacao de indicacao obrigatoria quando houver texto.';
  end if;

  select coalesce(tfs.indicated_by_enabled, false)
  into v_indicated_enabled
  from public.tenant_feature_settings tfs
  where tfs.tenant_id = new.tenant_id;

  v_indicated_enabled := coalesce(v_indicated_enabled, false);

  if v_indicated_enabled then
    if new.indicado_por_status not in ('informed', 'none_explicit') or new.indicado_por_status is null then
      raise exception 'INDICATED_BY_REQUIRED: Informe quem indicou ou marque "Nao houve indicacao" para salvar a venda.';
    end if;
  else
    if new.indicado_por_status is not null or new.indicado_por is not null then
      raise exception 'INDICATED_BY_DISABLED: O campo Indicado por esta desativado para esta empresa.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_vendas_indicated_by_on_insert on public.vendas;
create trigger trg_guard_vendas_indicated_by_on_insert
before insert on public.vendas
for each row
execute function public.guard_vendas_indicated_by_on_insert();

revoke all on function public.guard_vendas_indicated_by_on_insert() from public, anon, authenticated;
grant execute on function public.guard_vendas_indicated_by_on_insert() to service_role;

-- Sale lifecycle events
create table if not exists public.sale_lifecycle_events (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  store_id bigint not null,
  venda_id bigint not null references public.vendas(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'opened',
      'closed',
      'reopened',
      'reclosed',
      'cancelled',
      'provisional_pix_discarded',
      'returned'
    )
  ),
  transition_key text not null,
  occurred_at timestamptz not null default now(),
  business_date date not null,
  origin_context text not null,
  signed_amount_cents bigint not null default 0,
  net_amount_cents bigint,
  cash_component_cents bigint,
  financing_component_cents bigint,
  composition_proven boolean not null default false,
  reverses_event_id bigint references public.sale_lifecycle_events(id),
  actor_user_id uuid,
  actor_employee_id bigint,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists sale_lifecycle_events_transition_key_idx
  on public.sale_lifecycle_events (tenant_id, store_id, transition_key);

create unique index if not exists sale_lifecycle_events_reverses_unique_idx
  on public.sale_lifecycle_events (reverses_event_id)
  where reverses_event_id is not null;

create index if not exists sale_lifecycle_events_store_date_idx
  on public.sale_lifecycle_events (tenant_id, store_id, business_date, event_type, id);

create index if not exists sale_lifecycle_events_venda_idx
  on public.sale_lifecycle_events (venda_id, id);

alter table public.sale_lifecycle_events enable row level security;
revoke all on public.sale_lifecycle_events from public, anon, authenticated;
grant select, insert on public.sale_lifecycle_events to service_role;

create or replace function public.compute_sale_canonical_composition_cents(
  p_venda_id bigint,
  out net_amount_cents bigint,
  out cash_component_cents bigint,
  out financing_component_cents bigint,
  out composition_proven boolean
)
language plpgsql
set search_path = public
as $$
declare
  v_sale record;
  v_items_total numeric := 0;
  v_has_items boolean := false;
  v_direct_paid numeric := 0;
  v_financed numeric := 0;
  v_net_numeric numeric := 0;
begin
  select id, valor_total, valor_desconto, valor_final
  into v_sale
  from public.vendas
  where id = p_venda_id;

  if not found then
    net_amount_cents := null;
    cash_component_cents := null;
    financing_component_cents := null;
    composition_proven := false;
    return;
  end if;

  select
    count(*) > 0,
    coalesce(sum(round(coalesce(valor_total_item, 0), 2)), 0)
  into v_has_items, v_items_total
  from public.venda_itens
  where venda_id = p_venda_id;

  if v_has_items then
    v_net_numeric := greatest(0, round(v_items_total - coalesce(v_sale.valor_desconto, 0), 2));
  else
    v_net_numeric := greatest(0, round(coalesce(v_sale.valor_final, coalesce(v_sale.valor_total, 0) - coalesce(v_sale.valor_desconto, 0)), 2));
  end if;

  net_amount_cents := round(v_net_numeric * 100)::bigint;

  if to_regclass('public.pagamentos') is not null then
    select coalesce(sum(round(coalesce(valor_pago, 0), 2)), 0)
    into v_direct_paid
    from public.pagamentos
    where venda_id = p_venda_id
      and parcela_id is null
      and receipt_operation_id is null;
  end if;

  if to_regclass('public.financiamento_loja') is not null then
    select coalesce(sum(round(coalesce(valor_total_financiado, 0), 2)), 0)
    into v_financed
    from public.financiamento_loja
    where venda_id = p_venda_id;
  end if;

  cash_component_cents := round(v_direct_paid * 100)::bigint;
  financing_component_cents := round(v_financed * 100)::bigint;
  composition_proven := (cash_component_cents + financing_component_cents = net_amount_cents) and net_amount_cents >= 0;
end;
$$;

revoke all on function public.compute_sale_canonical_composition_cents(bigint) from public, anon, authenticated;
grant execute on function public.compute_sale_canonical_composition_cents(bigint) to service_role;

create or replace function public.record_sale_close_event_internal(
  p_venda_id bigint,
  p_origin text default 'sale_close',
  p_actor_user_id uuid default null,
  p_actor_employee_id bigint default null,
  p_occurred_at timestamptz default null
)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  v_sale record;
  v_has_prior_close boolean := false;
  v_event_type text;
  v_occ timestamptz;
  v_bdate date;
  v_comp record;
  v_seq integer;
  v_event_id bigint;
  v_items_count integer := 0;
  v_items_summary text;
  v_fin_has_qty boolean := false;
  v_fin_qty integer;
  v_fin_amt numeric;
  v_installments_summary text;
begin
  select id, tenant_id, store_id, employee_id, created_by_user_id, data_fechamento
  into v_sale
  from public.vendas
  where id = p_venda_id;

  if not found then
    return null;
  end if;

  select exists (
    select 1
    from public.sale_lifecycle_events
    where venda_id = p_venda_id
      and event_type in ('closed', 'reclosed')
  ) into v_has_prior_close;

  v_event_type := case when v_has_prior_close then 'reclosed' else 'closed' end;
  v_occ := coalesce(p_occurred_at, v_sale.data_fechamento, now());
  v_bdate := (v_occ at time zone 'America/Sao_Paulo')::date;

  select * into v_comp from public.compute_sale_canonical_composition_cents(p_venda_id);

  if to_regclass('public.venda_itens') is not null then
    execute $q$
      select count(*)::integer,
             string_agg(label, ', ') filter (where rn <= 3)
      from (
        select row_number() over (order by id) as rn,
               format('%sx %s', coalesce(quantidade, 1), coalesce(nullif(btrim(descricao), ''), item_tipo, 'Item')) as label
        from public.venda_itens
        where venda_id = $1
      ) s
    $q$ into v_items_count, v_items_summary using p_venda_id;
    if coalesce(v_items_count, 0) > 3 and v_items_summary is not null then
      v_items_summary := v_items_summary || format(' (+%s)', v_items_count - 3);
    end if;
  end if;

  if to_regclass('public.financiamento_loja') is not null then
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'financiamento_loja' and column_name = 'quantidade_parcelas'
    ) into v_fin_has_qty;
    if v_fin_has_qty then
      execute $q$
        select quantidade_parcelas, valor_total_financiado
        from public.financiamento_loja
        where venda_id = $1
        order by id desc
        limit 1
      $q$ into v_fin_qty, v_fin_amt using p_venda_id;
    else
      execute $q$
        select null::integer, valor_total_financiado
        from public.financiamento_loja
        where venda_id = $1
        order by id desc
        limit 1
      $q$ into v_fin_qty, v_fin_amt using p_venda_id;
    end if;
    if v_fin_amt is not null then
      v_installments_summary := case
        when coalesce(v_fin_qty, 0) > 0 then format('%sx — R$ %s', v_fin_qty, to_char(round(v_fin_amt, 2), 'FM999999990.00'))
        else format('Financiado R$ %s', to_char(round(v_fin_amt, 2), 'FM999999990.00'))
      end;
    end if;
  end if;

  select count(*) + 1 into v_seq
  from public.sale_lifecycle_events
  where venda_id = p_venda_id
    and event_type in ('closed', 'reclosed');

  insert into public.sale_lifecycle_events (
    tenant_id,
    store_id,
    venda_id,
    event_type,
    transition_key,
    occurred_at,
    business_date,
    origin_context,
    signed_amount_cents,
    net_amount_cents,
    cash_component_cents,
    financing_component_cents,
    composition_proven,
    actor_user_id,
    actor_employee_id,
    metadata
  )
  values (
    v_sale.tenant_id,
    v_sale.store_id,
    p_venda_id,
    v_event_type,
    format('sale:%s:%s:%s', p_venda_id, v_event_type, v_seq),
    v_occ,
    v_bdate,
    coalesce(nullif(p_origin, ''), 'sale_close'),
    coalesce(v_comp.net_amount_cents, 0),
    v_comp.net_amount_cents,
    v_comp.cash_component_cents,
    v_comp.financing_component_cents,
    coalesce(v_comp.composition_proven, false),
    coalesce(p_actor_user_id, v_sale.created_by_user_id),
    coalesce(p_actor_employee_id, v_sale.employee_id),
    jsonb_build_object(
      'sequence', v_seq,
      'items_summary', v_items_summary,
      'installments_summary', v_installments_summary
    )
  )
  on conflict (tenant_id, store_id, transition_key) do nothing
  returning id into v_event_id;

  return v_event_id;
end;
$$;

revoke all on function public.record_sale_close_event_internal(bigint, text, uuid, bigint, timestamptz) from public, anon, authenticated;
grant execute on function public.record_sale_close_event_internal(bigint, text, uuid, bigint, timestamptz) to service_role;

create or replace function public.capture_sale_lifecycle_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_origin text;
  v_occ timestamptz;
  v_bdate date;
  v_actor_emp_text text;
  v_actor_emp bigint;
  v_actor_user_text text;
  v_actor_user uuid;
  v_comp record;
begin
  if coalesce(new.is_historical_import, false) then
    return new;
  end if;

  v_origin := coalesce(nullif(current_setting('app.sale_event_origin', true), ''), 'database_insert');
  v_occ := coalesce(new.created_at, now());
  v_bdate := (v_occ at time zone 'America/Sao_Paulo')::date;

  v_actor_emp_text := nullif(current_setting('app.sale_actor_employee_id', true), '');
  v_actor_emp := case when v_actor_emp_text ~ '^\d+$' then v_actor_emp_text::bigint else new.employee_id end;
  v_actor_user_text := nullif(current_setting('app.sale_actor_user_id', true), '');
  v_actor_user := case when v_actor_user_text ~* '^[0-9a-f-]{36}$' then v_actor_user_text::uuid else new.created_by_user_id end;

  select * into v_comp from public.compute_sale_canonical_composition_cents(new.id);

  insert into public.sale_lifecycle_events (
    tenant_id,
    store_id,
    venda_id,
    event_type,
    transition_key,
    occurred_at,
    business_date,
    origin_context,
    signed_amount_cents,
    net_amount_cents,
    cash_component_cents,
    financing_component_cents,
    composition_proven,
    actor_user_id,
    actor_employee_id,
    metadata
  )
  values (
    new.tenant_id,
    new.store_id,
    new.id,
    'opened',
    format('sale:%s:opened', new.id),
    v_occ,
    v_bdate,
    v_origin,
    coalesce(v_comp.net_amount_cents, 0),
    v_comp.net_amount_cents,
    null,
    null,
    false,
    v_actor_user,
    v_actor_emp,
    jsonb_build_object('initial_status', new.status)
  )
  on conflict (tenant_id, store_id, transition_key) do nothing;

  if new.status = 'Fechada' and coalesce(current_setting('app.defer_express_close_event', true), '') <> '1' then
    perform public.record_sale_close_event_internal(new.id, v_origin, v_actor_user, v_actor_emp, coalesce(new.data_fechamento, v_occ));
  end if;

  return new;
end;
$$;

drop trigger if exists trg_capture_sale_lifecycle_on_insert on public.vendas;
create trigger trg_capture_sale_lifecycle_on_insert
after insert on public.vendas
for each row
execute function public.capture_sale_lifecycle_on_insert();

revoke all on function public.capture_sale_lifecycle_on_insert() from public, anon, authenticated;
grant execute on function public.capture_sale_lifecycle_on_insert() to service_role;

create or replace function public.capture_sale_lifecycle_on_status_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_origin text;
  v_occ timestamptz := now();
  v_bdate date;
  v_actor_emp_text text;
  v_actor_emp bigint;
  v_actor_user_text text;
  v_actor_user uuid;
  v_last_close public.sale_lifecycle_events%rowtype;
  v_seq integer;
  v_comp record;
  v_event_type text;
begin
  if coalesce(new.is_historical_import, false) then
    return new;
  end if;

  if old.status is not distinct from new.status then
    return new;
  end if;

  v_origin := coalesce(nullif(current_setting('app.sale_event_origin', true), ''), 'database_status_update');
  v_bdate := (v_occ at time zone 'America/Sao_Paulo')::date;
  v_actor_emp_text := nullif(current_setting('app.sale_actor_employee_id', true), '');
  v_actor_emp := case when v_actor_emp_text ~ '^\d+$' then v_actor_emp_text::bigint else new.employee_id end;
  v_actor_user_text := nullif(current_setting('app.sale_actor_user_id', true), '');
  v_actor_user := case when v_actor_user_text ~* '^[0-9a-f-]{36}$' then v_actor_user_text::uuid else new.created_by_user_id end;

  if new.status = 'Fechada' then
    perform public.record_sale_close_event_internal(new.id, v_origin, v_actor_user, v_actor_emp, coalesce(new.data_fechamento, v_occ));
    return new;
  end if;

  if old.status = 'Fechada' and new.status = 'Em Aberto' then
    select e.*
    into v_last_close
    from public.sale_lifecycle_events e
    where e.venda_id = new.id
      and e.event_type in ('closed', 'reclosed')
      and not exists (
        select 1 from public.sale_lifecycle_events r
        where r.reverses_event_id = e.id
      )
    order by e.id desc
    limit 1;

    select count(*) + 1 into v_seq
    from public.sale_lifecycle_events
    where venda_id = new.id
      and event_type = 'reopened';

    if v_last_close.id is not null then
      insert into public.sale_lifecycle_events (
        tenant_id, store_id, venda_id, event_type, transition_key,
        occurred_at, business_date, origin_context,
        signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents,
        composition_proven, reverses_event_id, actor_user_id, actor_employee_id, metadata
      )
      values (
        new.tenant_id, new.store_id, new.id, 'reopened', format('sale:%s:reopened:%s', new.id, v_seq),
        v_occ, v_bdate, v_origin,
        -coalesce(v_last_close.net_amount_cents, 0),
        v_last_close.net_amount_cents,
        v_last_close.cash_component_cents,
        v_last_close.financing_component_cents,
        v_last_close.composition_proven,
        v_last_close.id,
        v_actor_user,
        v_actor_emp,
        jsonb_build_object('sequence', v_seq, 'reverses_transition_key', v_last_close.transition_key)
      )
      on conflict (tenant_id, store_id, transition_key) do nothing;
    else
      insert into public.sale_lifecycle_events (
        tenant_id, store_id, venda_id, event_type, transition_key,
        occurred_at, business_date, origin_context,
        signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents,
        composition_proven, reverses_event_id, actor_user_id, actor_employee_id, metadata
      )
      values (
        new.tenant_id, new.store_id, new.id, 'reopened', format('sale:%s:reopened:%s', new.id, v_seq),
        v_occ, v_bdate, v_origin,
        0, null, null, null, false, null,
        v_actor_user, v_actor_emp,
        jsonb_build_object('sequence', v_seq, 'legacy_unprovable_closing', true)
      )
      on conflict (tenant_id, store_id, transition_key) do nothing;
    end if;
    return new;
  end if;

  if new.status = 'Cancelada' then
    v_event_type := case
      when v_origin = 'pix_provisional_discard' then 'provisional_pix_discarded'
      else 'cancelled'
    end;
    select * into v_comp from public.compute_sale_canonical_composition_cents(new.id);
    select count(*) + 1 into v_seq
    from public.sale_lifecycle_events
    where venda_id = new.id
      and event_type = v_event_type;

    insert into public.sale_lifecycle_events (
      tenant_id, store_id, venda_id, event_type, transition_key,
      occurred_at, business_date, origin_context,
      signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents,
      composition_proven, actor_user_id, actor_employee_id, metadata
    )
    values (
      new.tenant_id, new.store_id, new.id, v_event_type, format('sale:%s:%s:%s', new.id, v_event_type, v_seq),
      v_occ, v_bdate, v_origin,
      0, v_comp.net_amount_cents, v_comp.cash_component_cents, v_comp.financing_component_cents,
      coalesce(v_comp.composition_proven, false),
      v_actor_user, v_actor_emp,
      jsonb_build_object('previous_status', old.status, 'sequence', v_seq)
    )
    on conflict (tenant_id, store_id, transition_key) do nothing;
    return new;
  end if;

  if new.status = 'Devolvida' then
    select * into v_comp from public.compute_sale_canonical_composition_cents(new.id);
    select count(*) + 1 into v_seq
    from public.sale_lifecycle_events
    where venda_id = new.id
      and event_type = 'returned';

    insert into public.sale_lifecycle_events (
      tenant_id, store_id, venda_id, event_type, transition_key,
      occurred_at, business_date, origin_context,
      signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents,
      composition_proven, actor_user_id, actor_employee_id, metadata
    )
    values (
      new.tenant_id, new.store_id, new.id, 'returned', format('sale:%s:returned:%s', new.id, v_seq),
      v_occ, v_bdate, v_origin,
      0, v_comp.net_amount_cents, v_comp.cash_component_cents, v_comp.financing_component_cents,
      coalesce(v_comp.composition_proven, false),
      v_actor_user, v_actor_emp,
      jsonb_build_object('previous_status', old.status, 'sequence', v_seq)
    )
    on conflict (tenant_id, store_id, transition_key) do nothing;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_capture_sale_lifecycle_on_status_update on public.vendas;
create trigger trg_capture_sale_lifecycle_on_status_update
after update of status on public.vendas
for each row
execute function public.capture_sale_lifecycle_on_status_update();

revoke all on function public.capture_sale_lifecycle_on_status_update() from public, anon, authenticated;
grant execute on function public.capture_sale_lifecycle_on_status_update() to service_role;

-- Transition RPCs with validated origin context
create or replace function public.reopen_sale_with_event(
  p_sale_id bigint,
  p_store_id bigint,
  p_tenant_id uuid,
  p_user_id uuid,
  p_origin text default 'manual_reopen',
  p_actor_employee_id bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.vendas%rowtype;
begin
  if not exists (
    select 1 from public.profiles p
    join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id and p.tenant_id = p_tenant_id
      and (p.role = 'admin' or p.store_id = p_store_id)
  ) then
    raise exception 'Usuario sem acesso a esta loja.';
  end if;

  select * into v_sale
  from public.vendas
  where id = p_sale_id and store_id = p_store_id and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'Venda nao encontrada.';
  end if;

  if coalesce(v_sale.is_historical_import, false) then
    raise exception 'O status de uma venda historica importada nao pode ser alterado.';
  end if;

  if v_sale.status = 'Devolvida' then
    raise exception 'Venda devolvida nao pode ser reaberta por este fluxo.';
  end if;

  if v_sale.status <> 'Fechada' then
    return jsonb_build_object('sale_id', v_sale.id, 'status', v_sale.status, 'changed', false);
  end if;

  perform set_config('app.sale_event_origin', coalesce(nullif(p_origin, ''), 'manual_reopen'), true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);
  if p_actor_employee_id is not null then
    perform set_config('app.sale_actor_employee_id', p_actor_employee_id::text, true);
  end if;

  update public.vendas
  set status = 'Em Aberto',
      data_fechamento = null
  where id = p_sale_id;

  return jsonb_build_object('sale_id', p_sale_id, 'status', 'Em Aberto', 'changed', true);
end;
$$;

revoke all on function public.reopen_sale_with_event(bigint, bigint, uuid, uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.reopen_sale_with_event(bigint, bigint, uuid, uuid, text, bigint) to service_role;

create or replace function public.cancel_sale_with_event(
  p_sale_id bigint,
  p_store_id bigint,
  p_tenant_id uuid,
  p_user_id uuid,
  p_origin text default 'manual_cancel',
  p_actor_employee_id bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.vendas%rowtype;
begin
  if not exists (
    select 1 from public.profiles p
    join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id and p.tenant_id = p_tenant_id
      and (p.role = 'admin' or p.store_id = p_store_id)
  ) then
    raise exception 'Usuario sem acesso a esta loja.';
  end if;

  select * into v_sale
  from public.vendas
  where id = p_sale_id and store_id = p_store_id and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'Venda nao encontrada.';
  end if;

  if coalesce(v_sale.is_historical_import, false) then
    raise exception 'O status de uma venda historica importada nao pode ser alterado.';
  end if;

  if v_sale.status = 'Devolvida' then
    raise exception 'Venda devolvida nao pode ser cancelada por este fluxo.';
  end if;

  if v_sale.status = 'Cancelada' then
    return jsonb_build_object('sale_id', v_sale.id, 'status', 'Cancelada', 'changed', false);
  end if;

  perform set_config('app.sale_event_origin', coalesce(nullif(p_origin, ''), 'manual_cancel'), true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);
  if p_actor_employee_id is not null then
    perform set_config('app.sale_actor_employee_id', p_actor_employee_id::text, true);
  end if;

  update public.vendas
  set status = 'Cancelada'
  where id = p_sale_id;

  return jsonb_build_object('sale_id', p_sale_id, 'status', 'Cancelada', 'changed', true);
end;
$$;

revoke all on function public.cancel_sale_with_event(bigint, bigint, uuid, uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.cancel_sale_with_event(bigint, bigint, uuid, uuid, text, bigint) to service_role;

create or replace function public.discard_express_pix_sale_atomic(
  p_store_id bigint,
  p_tenant_id uuid,
  p_user_id uuid,
  p_venda_id bigint,
  p_charge_id bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.vendas%rowtype;
  v_charge_status text;
  v_charge_venda_id bigint;
  v_payments_count integer := 0;
  v_has_provisional_origin boolean := false;
begin
  if not exists (
    select 1 from public.profiles p
    join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id and p.tenant_id = p_tenant_id
      and (p.role = 'admin' or p.store_id = p_store_id)
  ) then
    raise exception 'Usuario sem acesso a esta loja.';
  end if;

  select * into v_sale
  from public.vendas
  where id = p_venda_id and store_id = p_store_id and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'Venda expressa provisoria nao encontrada.';
  end if;

  if p_charge_id is null or to_regclass('public.pix_sale_charges') is null then
    raise exception 'Identificador da cobranca Pix cancelada e obrigatorio para descartar a venda provisoria.';
  end if;

  select status, venda_id
  into v_charge_status, v_charge_venda_id
  from public.pix_sale_charges
  where id = p_charge_id
    and store_id = p_store_id
    and tenant_id = p_tenant_id;

  if not found or v_charge_venda_id <> p_venda_id or v_charge_status <> 'CANCELLED' then
    raise exception 'A cobranca Pix precisa estar cancelada antes de descartar a venda provisoria.';
  end if;

  v_has_provisional_origin := exists (
    select 1
    from public.sale_lifecycle_events e
    where e.venda_id = p_venda_id
      and e.event_type = 'opened'
      and e.origin_context in ('express_pix', 'express_pix_provisional')
  );

  if not v_has_provisional_origin and to_regclass('public.express_sale_attempts') is not null then
    execute $q$
      select exists (
        select 1
        from public.express_sale_attempts a
        where a.tenant_id = $1
          and a.store_id = $2
          and a.modality = 'pix'
          and a.sale_id = $3
      )
    $q$
    into v_has_provisional_origin
    using p_tenant_id, p_store_id, p_venda_id;
  end if;

  if not v_has_provisional_origin and to_regclass('public.pix_express_creation_requests') is not null then
    execute $q$
      select exists (
        select 1
        from public.pix_express_creation_requests r
        where r.tenant_id = $1
          and r.store_id = $2
          and r.venda_id = $3
      )
    $q$
    into v_has_provisional_origin
    using p_tenant_id, p_store_id, p_venda_id;
  end if;

  if not coalesce(v_has_provisional_origin, false) then
    raise exception 'Apenas vendas expressas Pix provisorias podem ser descartadas por este fluxo.';
  end if;

  if to_regclass('public.pagamentos') is not null then
    select count(*) into v_payments_count
    from public.pagamentos
    where venda_id = p_venda_id;

    if v_payments_count > 0 then
      raise exception 'Esta venda ja possui pagamento e nao pode ser descartada.';
    end if;
  end if;

  if v_sale.status = 'Cancelada' then
    return jsonb_build_object('sale_id', p_venda_id, 'status', 'Cancelada', 'discarded', true);
  end if;

  if v_sale.status <> 'Em Aberto' then
    raise exception 'Apenas venda provisoria em aberto pode ser descartada.';
  end if;

  perform set_config('app.sale_event_origin', 'pix_provisional_discard', true);
  perform set_config('app.sale_actor_user_id', p_user_id::text, true);

  update public.vendas
  set status = 'Cancelada',
      data_fechamento = now(),
      valor_restante = 0
  where id = p_venda_id;

  return jsonb_build_object('sale_id', p_venda_id, 'status', 'Cancelada', 'discarded', true);
end;
$$;

revoke all on function public.discard_express_pix_sale_atomic(bigint, uuid, uuid, bigint, bigint) from public, anon, authenticated;
grant execute on function public.discard_express_pix_sale_atomic(bigint, uuid, uuid, bigint, bigint) to service_role;

-- Coverage markers table (never auto-backfilled as complete)
create table if not exists public.daily_closing_coverage_markers (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  store_id bigint not null references public.stores(id) on delete cascade,
  metric_key text not null,
  source_key text not null,
  coverage_started_at timestamptz not null,
  contract_version text not null default 'v1',
  is_active boolean not null default false,
  suspended_from timestamptz,
  suspended_until timestamptz,
  reason text,
  certified_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, store_id, metric_key, source_key)
);

alter table public.daily_closing_coverage_markers enable row level security;
revoke all on public.daily_closing_coverage_markers from public, anon, authenticated;
grant select, insert, update on public.daily_closing_coverage_markers to service_role;

-- Conditional columns on existing tables (Pix settlement timestamp proof & cashbox closing count origin)
do $$
begin
  if to_regclass('public.pix_sale_charges') is not null then
    alter table public.pix_sale_charges add column if not exists provider_settled_at timestamptz;
    alter table public.pix_sale_charges add column if not exists provider_end_to_end_id text;
    alter table public.pix_sale_charges add column if not exists provider_settlement_amount numeric(14,2);
    alter table public.pix_sale_charges add column if not exists settlement_date_origin text;
  end if;

  if to_regclass('public.pix_installment_charges') is not null then
    alter table public.pix_installment_charges add column if not exists provider_settled_at timestamptz;
    alter table public.pix_installment_charges add column if not exists provider_end_to_end_id text;
    alter table public.pix_installment_charges add column if not exists provider_settlement_amount numeric(14,2);
    alter table public.pix_installment_charges add column if not exists settlement_date_origin text;
  end if;

  if to_regclass('public.caixa_diario') is not null then
    alter table public.caixa_diario add column if not exists closing_count_source text;
    alter table public.caixa_diario add column if not exists closing_counted_at timestamptz;
    alter table public.caixa_diario add column if not exists closing_counted_by_user_id uuid;
    alter table public.caixa_diario add column if not exists closing_counted_by_employee_id bigint;
    alter table public.caixa_diario drop constraint if exists caixa_diario_closing_count_source_check;
    alter table public.caixa_diario add constraint caixa_diario_closing_count_source_check
      check (closing_count_source is null or closing_count_source in ('manual_count', 'auto_closed_on_opening', 'inherited'));
  end if;
end;
$$;
