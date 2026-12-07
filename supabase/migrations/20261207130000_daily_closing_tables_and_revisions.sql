-- Daily Closing tables, recipient persistence, preview confirmation, and revisioned saves.
-- * 1 recipient email per store (no automatic fallback) with optimistic revision and audit history
-- * 1 daily closing row per (store_id, closing_date) with immutable revision snapshots
-- * Lost sales linked by composite FK to (revision_id, tenant_id, store_id)
-- * Explicit cashbox links (unique per revision_id + caixa_movimentacao_id)
-- * Server-generated preview verification and optimistic concurrency control

create table if not exists public.daily_closing_recipients (
  store_id bigint primary key references public.stores(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  recipient_email text not null,
  revision integer not null default 1 check (revision > 0),
  updated_by_user_id uuid not null,
  updated_by_employee_id bigint not null references public.employees(id),
  updated_by_employee_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_closing_recipient_history (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  store_id bigint not null references public.stores(id) on delete cascade,
  recipient_email text not null,
  revision integer not null,
  updated_by_user_id uuid not null,
  updated_by_employee_id bigint not null,
  updated_by_employee_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_closings (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  store_id bigint not null references public.stores(id) on delete cascade,
  closing_date date not null,
  current_revision integer not null default 0 check (current_revision >= 0),
  current_revision_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, closing_date),
  unique (id, tenant_id, store_id)
);

create table if not exists public.daily_closing_revisions (
  id bigint generated always as identity primary key,
  daily_closing_id bigint not null,
  tenant_id uuid not null,
  store_id bigint not null,
  closing_date date not null,
  revision_number integer not null check (revision_number > 0),
  base_revision_number integer not null check (base_revision_number >= 0),
  preview_id uuid not null,
  preview_hash text not null,
  -- Manual fields (NULL means not informed, distinct from 0)
  manual_withdrawals_cents bigint check (manual_withdrawals_cents is null or manual_withdrawals_cents >= 0),
  manual_withdrawals_notes text,
  manual_small_expenses_cents bigint check (manual_small_expenses_cents is null or manual_small_expenses_cents >= 0),
  manual_small_expenses_notes text,
  manual_cash_deposit_cents bigint check (manual_cash_deposit_cents is null or manual_cash_deposit_cents >= 0),
  manual_check_deposit_cents bigint check (manual_check_deposit_cents is null or manual_check_deposit_cents >= 0),
  manual_deposit_responsible text,
  manual_cash_remaining_cents bigint check (manual_cash_remaining_cents is null or manual_cash_remaining_cents >= 0),
  manual_lunch_responsible text,
  manual_warranty_requests text,
  manual_relevant_notes text,
  -- Immutable server-calculated snapshots
  system_summary_snapshot jsonb not null,
  coverage_snapshot jsonb not null,
  cashbox_comparison_snapshot jsonb not null,
  -- Authorship derived strictly on server
  created_by_user_id uuid not null,
  created_by_employee_id bigint not null references public.employees(id),
  created_by_employee_name text not null,
  created_at timestamptz not null default now(),
  unique (daily_closing_id, revision_number),
  unique (id, tenant_id, store_id),
  foreign key (daily_closing_id, tenant_id, store_id)
    references public.daily_closings(id, tenant_id, store_id) on delete cascade
);

create table if not exists public.daily_closing_lost_sales (
  id bigint generated always as identity primary key,
  revision_id bigint not null,
  tenant_id uuid not null,
  store_id bigint not null,
  position_index integer not null default 0,
  description text not null check (btrim(description) <> ''),
  customer_name text,
  customer_type text,
  attendant_name text,
  prescription_notes text,
  lens_notes text,
  estimated_value_cents bigint check (estimated_value_cents is null or estimated_value_cents >= 0),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (revision_id, tenant_id, store_id)
    references public.daily_closing_revisions(id, tenant_id, store_id) on delete cascade
);

create table if not exists public.daily_closing_cashbox_links (
  id bigint generated always as identity primary key,
  revision_id bigint not null,
  tenant_id uuid not null,
  store_id bigint not null,
  link_bucket text not null check (link_bucket in ('withdrawals', 'small_expenses', 'cash_deposit', 'check_deposit')),
  caixa_movimentacao_id bigint not null,
  caixa_id bigint not null,
  movement_date date not null,
  movement_type text not null,
  payment_method text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  description_snapshot text not null,
  category_snapshot text,
  declared_purpose text,
  operator_justification text,
  movement_created_at_snapshot timestamptz,
  created_at timestamptz not null default now(),
  unique (revision_id, caixa_movimentacao_id),
  foreign key (revision_id, tenant_id, store_id)
    references public.daily_closing_revisions(id, tenant_id, store_id) on delete cascade
);

create table if not exists public.daily_closing_previews (
  preview_id uuid primary key,
  tenant_id uuid not null,
  store_id bigint not null,
  closing_date date not null,
  base_revision_number integer not null,
  preview_hash text not null,
  source_state_hash text not null default '',
  payload jsonb not null,
  created_by_user_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

alter table public.daily_closing_previews
  add column if not exists source_state_hash text not null default '';

create index if not exists daily_closings_tenant_store_date_idx
  on public.daily_closings (tenant_id, store_id, closing_date desc);

create index if not exists daily_closing_revisions_store_date_idx
  on public.daily_closing_revisions (tenant_id, store_id, closing_date, revision_number desc);

create index if not exists daily_closing_previews_lookup_idx
  on public.daily_closing_previews (tenant_id, store_id, closing_date, expires_at);

alter table public.daily_closing_recipients enable row level security;
alter table public.daily_closing_recipient_history enable row level security;
alter table public.daily_closings enable row level security;
alter table public.daily_closing_revisions enable row level security;
alter table public.daily_closing_lost_sales enable row level security;
alter table public.daily_closing_cashbox_links enable row level security;
alter table public.daily_closing_previews enable row level security;

revoke all on public.daily_closing_recipients from public, anon, authenticated;
revoke all on public.daily_closing_recipient_history from public, anon, authenticated;
revoke all on public.daily_closings from public, anon, authenticated;
revoke all on public.daily_closing_revisions from public, anon, authenticated;
revoke all on public.daily_closing_lost_sales from public, anon, authenticated;
revoke all on public.daily_closing_cashbox_links from public, anon, authenticated;
revoke all on public.daily_closing_previews from public, anon, authenticated;

grant select, insert, update on public.daily_closing_recipients to service_role;
grant select, insert on public.daily_closing_recipient_history to service_role;
grant select, insert, update on public.daily_closings to service_role;
grant select, insert on public.daily_closing_revisions to service_role;
grant select, insert on public.daily_closing_lost_sales to service_role;
grant select, insert on public.daily_closing_cashbox_links to service_role;
grant select, insert, update on public.daily_closing_previews to service_role;

create or replace function public.assert_daily_closing_actor(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_employee_id bigint
)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_emp_name text;
begin
  if not exists (
    select 1
    from public.profiles p
    join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id
      and p.tenant_id = p_tenant_id
      and p.role in ('admin', 'manager', 'store_operator')
      and (p.role = 'admin' or p.store_id = p_store_id)
  ) then
    raise exception 'Usuario sem acesso operacional ao Fechamento Diario desta loja.';
  end if;

  select e.full_name
  into v_emp_name
  from public.employees e
  where e.id = p_employee_id
    and e.store_id = p_store_id
    and e.tenant_id = p_tenant_id
    and e.is_active = true;

  if not found or v_emp_name is null then
    raise exception 'Funcionario autorizador invalido ou inativo para esta loja.';
  end if;

  return v_emp_name;
end;
$$;

revoke all on function public.assert_daily_closing_actor(uuid, bigint, uuid, bigint) from public, anon, authenticated;
grant execute on function public.assert_daily_closing_actor(uuid, bigint, uuid, bigint) to service_role;

create or replace function public.compute_daily_closing_source_state_hash(
  p_tenant_id uuid,
  p_store_id bigint,
  p_closing_date date
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parts text[] := array[p_tenant_id::text, p_store_id::text, p_closing_date::text];
  v_val text;
  v_fin_has_qty boolean := false;
begin
  if to_regclass('public.sale_lifecycle_events') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, venda_id, event_type, business_date, signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents, composition_proven, coalesce(metadata::text, '')), '|' order by id), ''))
    into v_val
    from public.sale_lifecycle_events
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'sle=' || v_val);
  end if;

  if to_regclass('public.pagamentos') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, venda_id, parcela_id, receipt_operation_id, round(coalesce(valor_pago, 0) * 100)::bigint, forma_pagamento, data_pagamento, created_at), '|' order by id), ''))
    into v_val
    from public.pagamentos
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'pag=' || v_val);
  end if;

  if to_regclass('public.installment_receipt_operations') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, received_on, round(coalesce(received_amount, 0) * 100)::bigint, round(coalesce(interest_amount, 0) * 100)::bigint, payment_method, reversed_at), '|' order by id), ''))
    into v_val
    from public.installment_receipt_operations
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'iro=' || v_val);
  end if;

  if to_regclass('public.pix_sale_charges') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, venda_id, settlement_pagamento_id, round(coalesce(amount, 0) * 100)::bigint, status, settlement_status, provider_settled_at, provider_end_to_end_id, round(coalesce(provider_settlement_amount, 0) * 100)::bigint, settlement_date_origin), '|' order by id), ''))
    into v_val
    from public.pix_sale_charges
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'psc=' || v_val);
  end if;

  if to_regclass('public.pix_installment_charges') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, venda_id, settlement_operation_id, round(coalesce(amount, 0) * 100)::bigint, status, settlement_status, provider_settled_at, provider_end_to_end_id, round(coalesce(provider_settlement_amount, 0) * 100)::bigint, settlement_date_origin), '|' order by id), ''))
    into v_val
    from public.pix_installment_charges
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'pic=' || v_val);
  end if;

  if to_regclass('public.sale_return_operations') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, venda_id, coalesce(result::text, ''), created_at), '|' order by id), ''))
    into v_val
    from public.sale_return_operations
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'sro=' || v_val);
  end if;

  if to_regclass('public.direct_payment_removals') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, venda_id, payment_id, coalesce(payment_snapshot::text, ''), created_at), '|' order by id), ''))
    into v_val
    from public.direct_payment_removals
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'dpr=' || v_val);
  end if;

  if to_regclass('public.wallet_transactions') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, related_venda_id, payment_id, reversed_payment_id, round(coalesce(amount, 0) * 100)::bigint, operation_type, coalesce(operation_payload::text, ''), created_at), '|' order by id), ''))
    into v_val
    from public.wallet_transactions
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'wt=' || v_val);
  end if;

  if to_regclass('public.vendas') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, status, round(coalesce(valor_total, 0) * 100)::bigint, round(coalesce(valor_final, 0) * 100)::bigint, indicado_por_status, indicado_por, created_at), '|' order by id), ''))
    into v_val
    from public.vendas
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'vnd=' || v_val);
  end if;

  if to_regclass('public.daily_closing_coverage_markers') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, metric_key, source_key, is_active, coverage_started_at, suspended_from, suspended_until, contract_version), '|' order by id), ''))
    into v_val
    from public.daily_closing_coverage_markers
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'cov=' || v_val);
  end if;

  if to_regclass('public.caixa_diario') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, status, data_abertura, saldo_final, closing_count_source, closing_counted_at, closing_counted_by_user_id, closing_counted_by_employee_id, data_fechamento), '|' order by id), ''))
    into v_val
    from public.caixa_diario
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'cd=' || v_val);
  end if;

  if to_regclass('public.caixa_movimentacoes') is not null then
    select md5(coalesce(string_agg(concat_ws(':', id, caixa_id, tipo, forma_pagamento, valor, descricao, categoria, created_at), '|' order by id), ''))
    into v_val
    from public.caixa_movimentacoes
    where tenant_id = p_tenant_id and store_id = p_store_id;
    v_parts := array_append(v_parts, 'cm=' || v_val);
  end if;

  if to_regclass('public.venda_itens') is not null then
    execute $q$
      select md5(coalesce(string_agg(concat_ws(':', id, venda_id, item_tipo, descricao, quantidade, round(coalesce(valor_unitario, 0) * 100)::bigint, round(coalesce(valor_total_item, 0) * 100)::bigint), '|' order by id), ''))
      from public.venda_itens
      where tenant_id = $1 and store_id = $2
    $q$ into v_val using p_tenant_id, p_store_id;
    v_parts := array_append(v_parts, 'vi=' || coalesce(v_val, ''));
  end if;

  if to_regclass('public.financiamento_loja') is not null then
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'financiamento_loja' and column_name = 'quantidade_parcelas'
    ) into v_fin_has_qty;
    if v_fin_has_qty then
      execute $q$
        select md5(coalesce(string_agg(concat_ws(':', id, venda_id, quantidade_parcelas, round(coalesce(valor_total_financiado, 0) * 100)::bigint), '|' order by id), ''))
        from public.financiamento_loja
        where tenant_id = $1 and store_id = $2
      $q$ into v_val using p_tenant_id, p_store_id;
    else
      execute $q$
        select md5(coalesce(string_agg(concat_ws(':', id, venda_id, round(coalesce(valor_total_financiado, 0) * 100)::bigint), '|' order by id), ''))
        from public.financiamento_loja
        where tenant_id = $1 and store_id = $2
      $q$ into v_val using p_tenant_id, p_store_id;
    end if;
    v_parts := array_append(v_parts, 'fl=' || coalesce(v_val, ''));
  end if;

  return md5(array_to_string(v_parts, ';'));
end;
$$;

revoke all on function public.compute_daily_closing_source_state_hash(uuid, bigint, date) from public, anon, authenticated;
grant execute on function public.compute_daily_closing_source_state_hash(uuid, bigint, date) to service_role;

create or replace function public.save_daily_closing_recipient(
  p_tenant_id uuid,
  p_store_id bigint,
  p_user_id uuid,
  p_employee_id bigint,
  p_email text,
  p_expected_revision integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_emp_name text;
  v_email text;
  v_current public.daily_closing_recipients%rowtype;
  v_saved public.daily_closing_recipients%rowtype;
  v_next_rev integer;
begin
  v_emp_name := public.assert_daily_closing_actor(p_tenant_id, p_store_id, p_user_id, p_employee_id);
  v_email := lower(btrim(coalesce(p_email, '')));

  if v_email = '' or char_length(v_email) > 254 or v_email ~ '[\r\n\t,;<> ]' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um unico endereco de e-mail valido para o destinatario.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(concat_ws(':', 'daily_closing_recipient', p_tenant_id::text, p_store_id::text), 0)
  );

  select *
  into v_current
  from public.daily_closing_recipients
  where store_id = p_store_id;

  if found then
    if coalesce(p_expected_revision, 0) <> v_current.revision then
      raise exception 'CONFLICT_RECIPIENT_REVISION: O destinatario foi alterado por outro funcionario (revisao atual %). Atualize antes de salvar.', v_current.revision;
    end if;
    v_next_rev := v_current.revision + 1;

    update public.daily_closing_recipients
    set recipient_email = v_email,
        revision = v_next_rev,
        updated_by_user_id = p_user_id,
        updated_by_employee_id = p_employee_id,
        updated_by_employee_name = v_emp_name,
        updated_at = now()
    where store_id = p_store_id
    returning * into v_saved;
  else
    if coalesce(p_expected_revision, 0) <> 0 then
      raise exception 'CONFLICT_RECIPIENT_REVISION: Destinatario inexistente para revisao esperada.';
    end if;
    v_next_rev := 1;

    insert into public.daily_closing_recipients (
      store_id, tenant_id, recipient_email, revision,
      updated_by_user_id, updated_by_employee_id, updated_by_employee_name,
      created_at, updated_at
    )
    values (
      p_store_id, p_tenant_id, v_email, v_next_rev,
      p_user_id, p_employee_id, v_emp_name,
      now(), now()
    )
    returning * into v_saved;
  end if;

  insert into public.daily_closing_recipient_history (
    tenant_id, store_id, recipient_email, revision,
    updated_by_user_id, updated_by_employee_id, updated_by_employee_name, created_at
  )
  values (
    p_tenant_id, p_store_id, v_saved.recipient_email, v_saved.revision,
    p_user_id, p_employee_id, v_emp_name, now()
  );

  return jsonb_build_object(
    'store_id', v_saved.store_id,
    'tenant_id', v_saved.tenant_id,
    'recipient_email', v_saved.recipient_email,
    'revision', v_saved.revision,
    'updated_by_employee_id', v_saved.updated_by_employee_id,
    'updated_by_employee_name', v_saved.updated_by_employee_name,
    'updated_at', v_saved.updated_at
  );
end;
$$;

revoke all on function public.save_daily_closing_recipient(uuid, bigint, uuid, bigint, text, integer) from public, anon, authenticated;
grant execute on function public.save_daily_closing_recipient(uuid, bigint, uuid, bigint, text, integer) to service_role;

create or replace function public.save_daily_closing_revision(
  p_tenant_id uuid,
  p_store_id bigint,
  p_closing_date date,
  p_user_id uuid,
  p_employee_id bigint,
  p_base_revision_number integer,
  p_preview_id uuid,
  p_preview_hash text,
  p_manual_fields jsonb,
  p_system_summary_snapshot jsonb,
  p_coverage_snapshot jsonb,
  p_cashbox_comparison_snapshot jsonb,
  p_lost_sales jsonb default '[]'::jsonb,
  p_cashbox_links jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_emp_name text;
  v_closing public.daily_closings%rowtype;
  v_next_revision integer;
  v_revision public.daily_closing_revisions%rowtype;
  v_preview public.daily_closing_previews%rowtype;
  v_live_source_hash text;
  v_now timestamptz := now();
begin
  v_emp_name := public.assert_daily_closing_actor(p_tenant_id, p_store_id, p_user_id, p_employee_id);

  if p_closing_date is null or p_preview_id is null or coalesce(btrim(p_preview_hash), '') = '' then
    raise exception 'Dados obrigatorios da previa de fechamento ausentes.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(concat_ws(':', 'daily_closing', p_tenant_id::text, p_store_id::text, p_closing_date::text), 0)
  );

  select *
  into v_preview
  from public.daily_closing_previews
  where preview_id = p_preview_id
    and tenant_id = p_tenant_id
    and store_id = p_store_id
    and closing_date = p_closing_date
  for update;

  if not found then
    raise exception 'PREVIEW_INVALID: Previa nao encontrada. Gere uma nova previa antes de salvar.';
  end if;
  if v_preview.created_by_user_id is distinct from p_user_id then
    raise exception 'PREVIEW_OWNER_MISMATCH: A previa pertence a outra sessao de usuario. Gere uma nova previa.';
  end if;
  if v_preview.base_revision_number is distinct from coalesce(p_base_revision_number, 0) then
    raise exception 'CONFLICT_REVISION: A revisao-base da previa (%) diverge da revisao informada (%).', v_preview.base_revision_number, coalesce(p_base_revision_number, 0);
  end if;
  if v_preview.consumed_at is not null then
    raise exception 'PREVIEW_CONSUMED: Esta previa ja foi utilizada. Gere uma nova previa.';
  end if;
  if v_preview.expires_at <= v_now then
    raise exception 'PREVIEW_EXPIRED: A previa expirou. Confira e confirme uma nova previa.';
  end if;
  if v_preview.preview_hash is distinct from p_preview_hash then
    raise exception 'PREVIEW_MISMATCH: A previa confirmada diverge do conteudo atual.';
  end if;
  if coalesce(v_preview.source_state_hash, '') <> '' then
    v_live_source_hash := public.compute_daily_closing_source_state_hash(p_tenant_id, p_store_id, p_closing_date);
    if v_live_source_hash is distinct from v_preview.source_state_hash then
      raise exception 'PREVIEW_BASE_CHANGED: A base financeira ou o Livro Caixa foi alterado apos gerar esta previa. Confira a nova previa antes de confirmar.';
    end if;
  end if;

  select *
  into v_closing
  from public.daily_closings
  where store_id = p_store_id
    and closing_date = p_closing_date
  for update;

  if not found then
    if coalesce(p_base_revision_number, 0) <> 0 then
      raise exception 'CONFLICT_REVISION: Revisao base divergente (% vs 0). Recarregue a tela.', p_base_revision_number;
    end if;
    insert into public.daily_closings (tenant_id, store_id, closing_date, current_revision, created_at, updated_at)
    values (p_tenant_id, p_store_id, p_closing_date, 0, v_now, v_now)
    returning * into v_closing;
  elsif v_closing.tenant_id <> p_tenant_id then
    raise exception 'Conflito de empresa para o fechamento.';
  elsif coalesce(p_base_revision_number, 0) <> v_closing.current_revision then
    raise exception 'CONFLICT_REVISION: Outro funcionario salvou a revisao % antes desta confirmacao. Revise os dados atuais.', v_closing.current_revision;
  end if;

  v_next_revision := v_closing.current_revision + 1;

  if jsonb_typeof(coalesce(p_lost_sales, '[]'::jsonb)) <> 'array' then
    raise exception 'Lista de compras perdidas invalida.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_lost_sales, '[]'::jsonb)) as ls(description text)
    where coalesce(btrim(ls.description), '') = ''
  ) then
    raise exception 'Toda compra perdida exige uma descricao do que foi perdido.';
  end if;

  if jsonb_typeof(coalesce(p_cashbox_links, '[]'::jsonb)) <> 'array' then
    raise exception 'Lista de vinculos do Livro Caixa invalida.';
  end if;

  insert into public.daily_closing_revisions (
    daily_closing_id, tenant_id, store_id, closing_date,
    revision_number, base_revision_number, preview_id, preview_hash,
    manual_withdrawals_cents, manual_withdrawals_notes,
    manual_small_expenses_cents, manual_small_expenses_notes,
    manual_cash_deposit_cents, manual_check_deposit_cents,
    manual_deposit_responsible, manual_cash_remaining_cents,
    manual_lunch_responsible, manual_warranty_requests, manual_relevant_notes,
    system_summary_snapshot, coverage_snapshot, cashbox_comparison_snapshot,
    created_by_user_id, created_by_employee_id, created_by_employee_name, created_at
  )
  values (
    v_closing.id, p_tenant_id, p_store_id, p_closing_date,
    v_next_revision, v_closing.current_revision, p_preview_id, p_preview_hash,
    (p_manual_fields->>'withdrawalsCents')::bigint,
    nullif(btrim(coalesce(p_manual_fields->>'withdrawalsNotes', '')), ''),
    (p_manual_fields->>'smallExpensesCents')::bigint,
    nullif(btrim(coalesce(p_manual_fields->>'smallExpensesNotes', '')), ''),
    (p_manual_fields->>'cashDepositCents')::bigint,
    (p_manual_fields->>'checkDepositCents')::bigint,
    nullif(btrim(coalesce(p_manual_fields->>'depositResponsible', '')), ''),
    (p_manual_fields->>'cashRemainingCents')::bigint,
    nullif(btrim(coalesce(p_manual_fields->>'lunchResponsible', '')), ''),
    nullif(btrim(coalesce(p_manual_fields->>'warrantyRequests', '')), ''),
    nullif(btrim(coalesce(p_manual_fields->>'relevantNotes', '')), ''),
    p_system_summary_snapshot,
    p_coverage_snapshot,
    p_cashbox_comparison_snapshot,
    p_user_id, p_employee_id, v_emp_name, v_now
  )
  returning * into v_revision;

  insert into public.daily_closing_lost_sales (
    revision_id, tenant_id, store_id, position_index,
    description, customer_name, customer_type, attendant_name,
    prescription_notes, lens_notes, estimated_value_cents, notes, created_at
  )
  select
    v_revision.id,
    p_tenant_id,
    p_store_id,
    row_number() over () - 1,
    btrim(ls.description),
    nullif(btrim(coalesce(ls.customer_name, '')), ''),
    nullif(btrim(coalesce(ls.customer_type, '')), ''),
    nullif(btrim(coalesce(ls.attendant_name, '')), ''),
    nullif(btrim(coalesce(ls.prescription_notes, '')), ''),
    nullif(btrim(coalesce(ls.lens_notes, '')), ''),
    ls.estimated_value_cents,
    nullif(btrim(coalesce(ls.notes, '')), ''),
    v_now
  from jsonb_to_recordset(coalesce(p_lost_sales, '[]'::jsonb)) as ls(
    description text,
    customer_name text,
    customer_type text,
    attendant_name text,
    prescription_notes text,
    lens_notes text,
    estimated_value_cents bigint,
    notes text
  );

  insert into public.daily_closing_cashbox_links (
    revision_id, tenant_id, store_id, link_bucket,
    caixa_movimentacao_id, caixa_id, movement_date, movement_type,
    payment_method, amount_cents, description_snapshot, category_snapshot,
    declared_purpose, operator_justification, movement_created_at_snapshot, created_at
  )
  select
    v_revision.id,
    p_tenant_id,
    p_store_id,
    lk.link_bucket,
    lk.caixa_movimentacao_id,
    lk.caixa_id,
    lk.movement_date,
    lk.movement_type,
    lk.payment_method,
    lk.amount_cents,
    lk.description_snapshot,
    lk.category_snapshot,
    lk.declared_purpose,
    lk.operator_justification,
    lk.movement_created_at_snapshot,
    v_now
  from jsonb_to_recordset(coalesce(p_cashbox_links, '[]'::jsonb)) as lk(
    link_bucket text,
    caixa_movimentacao_id bigint,
    caixa_id bigint,
    movement_date date,
    movement_type text,
    payment_method text,
    amount_cents bigint,
    description_snapshot text,
    category_snapshot text,
    declared_purpose text,
    operator_justification text,
    movement_created_at_snapshot timestamptz
  );

  update public.daily_closings
  set current_revision = v_next_revision,
      current_revision_id = v_revision.id,
      updated_at = v_now
  where id = v_closing.id;

  update public.daily_closing_previews
  set consumed_at = v_now
  where preview_id = p_preview_id;

  return jsonb_build_object(
    'daily_closing_id', v_closing.id,
    'revision_id', v_revision.id,
    'revision_number', v_revision.revision_number,
    'closing_date', v_revision.closing_date,
    'created_by_employee_id', v_revision.created_by_employee_id,
    'created_by_employee_name', v_revision.created_by_employee_name,
    'created_at', v_revision.created_at
  );
end;
$$;

revoke all on function public.save_daily_closing_revision(uuid, bigint, date, uuid, bigint, integer, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_daily_closing_revision(uuid, bigint, date, uuid, bigint, integer, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;
