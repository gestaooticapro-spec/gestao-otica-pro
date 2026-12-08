-- Restaura a obrigatoriedade apenas para empresas com Indicado por habilitado.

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

