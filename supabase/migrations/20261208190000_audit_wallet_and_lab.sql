begin;
CREATE OR REPLACE FUNCTION public.advance_nfc_tray(
    p_tray_id TEXT,
    p_store_id BIGINT,
    p_action TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_tray public.nfc_trays%ROWTYPE;
    v_os public.service_orders%ROWTYPE;
    v_event_action TEXT;
    v_now TIMESTAMPTZ := now();
BEGIN
    IF p_action NOT IN ('LENTE_CHEGOU', 'MONTAGEM_CONCLUIDA', 'RECEBER_NA_LOJA', 'DESVINCULAR_BANDEJA') THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Ação NFC inválida.';
    END IF;

    SELECT * INTO v_tray
      FROM public.nfc_trays
     WHERE id = p_tray_id AND store_id = p_store_id
     FOR UPDATE;

    IF NOT FOUND OR v_tray.current_service_order_id IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Nenhuma OS vinculada a esta bandeja.';
    END IF;
    IF v_tray.status <> 'active' THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A bandeja está inativa ou perdida.';
    END IF;

    SELECT * INTO v_os
      FROM public.service_orders
     WHERE id = v_tray.current_service_order_id AND store_id = p_store_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'A OS vinculada não pertence a esta loja.';
    END IF;

    IF p_action = 'LENTE_CHEGOU' THEN
        IF v_os.dt_lente_chegou IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A chegada da lente já foi confirmada.';
        END IF;

        UPDATE public.service_orders
           SET dt_pedido_em = COALESCE(dt_pedido_em, v_now),
               dt_lente_chegou = v_now
         WHERE id = v_os.id;
        v_event_action := 'LENS_RECEIVED';

    ELSIF p_action = 'RECEBER_NA_LOJA' THEN
        IF NOT coalesce(v_os.os_enviada_ao_lab,false) OR v_os.dt_montado_no_lab IS NULL OR v_os.dt_recebido_na_loja IS NOT NULL THEN
            RAISE EXCEPTION 'A OS não aguarda retorno à loja.';
        END IF;
        UPDATE public.service_orders SET dt_recebido_na_loja=v_now, dt_montado_em=v_now WHERE id=v_os.id;
        v_event_action := 'RECEIVED_AT_STORE';
    ELSIF p_action = 'MONTAGEM_CONCLUIDA' THEN
        IF v_os.dt_lente_chegou IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Confirme primeiro a chegada da lente.';
        END IF;

        IF COALESCE(v_os.os_enviada_ao_lab, false) THEN
            IF v_os.dt_montado_no_lab IS NULL THEN
                UPDATE public.service_orders
                   SET dt_montado_no_lab = v_now
                 WHERE id = v_os.id;
                v_event_action := 'ASSEMBLY_COMPLETED_AT_LAB';
            ELSE
                RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A OS já está pronta para entrega.';
            END IF;
        ELSE
            IF v_os.dt_montado_em IS NOT NULL THEN
                RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A montagem já foi confirmada.';
            END IF;

            UPDATE public.service_orders
               SET dt_pedido_em = COALESCE(dt_pedido_em, COALESCE(dt_lente_chegou, v_now)),
                   dt_lente_chegou = COALESCE(dt_lente_chegou, v_now),
                   dt_montado_em = v_now
             WHERE id = v_os.id;
            v_event_action := 'ASSEMBLY_COMPLETED';
        END IF;

    ELSE
        IF v_os.dt_montado_em IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'A bandeja só pode ser esvaziada após a chegada do óculos na loja.';
        END IF;

        UPDATE public.nfc_trays
           SET current_service_order_id = NULL
         WHERE id = v_tray.id;
        v_event_action := 'TRAY_UNLINKED';
    END IF;

    INSERT INTO public.nfc_tray_events (tray_id, store_id, service_order_id, action)
    VALUES (v_tray.id, p_store_id, v_os.id, v_event_action);

    RETURN jsonb_build_object('service_order_id', v_os.id, 'action', p_action);
END;
$$;

REVOKE ALL ON FUNCTION public.advance_nfc_tray(TEXT, BIGINT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.advance_nfc_tray(TEXT, BIGINT, TEXT) TO service_role;

create or replace function public.renegotiate_store_financing(
  p_financing_id bigint,
  p_sale_id bigint,
  p_store_id bigint,
  p_employee_id bigint,
  p_user_id uuid,
  p_tenant_id uuid,
  p_installments jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fin public.financiamento_loja%rowtype;
  v_sale public.vendas%rowtype;
  v_row public.financiamento_parcelas%rowtype;
  v_item jsonb;
  v_snapshot jsonb;
  v_created jsonb := '[]'::jsonb;
  v_balance numeric(14,2) := 0;
  v_item_total numeric(14,2) := 0;
  v_returned_to_sale numeric(14,2) := 0;
  v_financed_total_after numeric(14,2);
  v_row_paid numeric(14,2);
  v_row_balance numeric(14,2);
  v_had_receipt boolean;
  v_preserved_count integer := 0;
  v_next_number integer := 0;
  v_created_count integer := 0;
  v_renegotiation_id bigint;
  v_new_installment public.financiamento_parcelas%rowtype;
  v_first_due date;
begin
  if coalesce(jsonb_typeof(p_installments), '') <> 'array'
     or jsonb_array_length(p_installments) = 0 then
    raise exception 'Informe ao menos uma nova parcela para a renegociacao.';
  end if;

  select * into v_fin
  from public.financiamento_loja
  where id = p_financing_id
    and venda_id = p_sale_id
    and store_id = p_store_id
    and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'Carne nao encontrado para esta venda.';
  end if;

  select * into v_sale
  from public.vendas
  where id = p_sale_id
    and store_id = p_store_id
    and tenant_id = p_tenant_id
  for update;

  if not found then
    raise exception 'Venda nao encontrada.';
  end if;
  if lower(coalesce(v_sale.status, '')) = 'cancelada' then
    raise exception 'Venda cancelada nao pode ser renegociada.';
  end if;
  if v_sale.is_historical_import is true then
    raise exception 'Carne historico importado nao pode ser renegociado.';
  end if;

  perform 1
  from public.employees
  where id = p_employee_id
    and store_id = p_store_id
    and is_active is true;
  if not found then
    raise exception 'Funcionario nao autorizado nesta loja.';
  end if;

  -- Mesma ordem de bloqueio dos recebimentos: carne, venda, parcelas.
  for v_row in
    select * from public.financiamento_parcelas
    where financiamento_id = p_financing_id
    order by numero_parcela, id
    for update
  loop
    null;
  end loop;

  select coalesce(jsonb_agg(to_jsonb(fp) order by fp.numero_parcela, fp.id), '[]'::jsonb)
  into v_snapshot
  from public.financiamento_parcelas fp
  where fp.financiamento_id = p_financing_id;

  for v_row in
    select * from public.financiamento_parcelas
    where financiamento_id = p_financing_id
    order by numero_parcela, id
  loop
    select coalesce(sum(p.valor_pago) filter (where p.receipt_operation_id is null), 0)
    into v_row_paid
    from public.pagamentos p
    where p.parcela_id = v_row.id;

    v_row_paid := greatest(coalesce(v_row.valor_pago, 0), coalesce(v_row_paid, 0));
    v_row_balance := case
      when lower(coalesce(v_row.status, '')) = 'pago' then 0
      else greatest(0, round(
        coalesce(v_row.valor_parcela, 0)
        + coalesce(v_row.valor_transferido_entrada, 0)
        - v_row_paid
        - coalesce(v_row.valor_transferido_saida, 0)
        - coalesce(v_row.valor_renegociado_saida, 0), 2
      ))
    end;
    v_balance := v_balance + v_row_balance;
  end loop;
  v_balance := round(v_balance, 2);

  if v_balance <= 0 then
    raise exception 'Este carne nao possui saldo em aberto para renegociar.';
  end if;

  for v_item in select value from jsonb_array_elements(p_installments)
  loop
    if coalesce(round((v_item->>'valor_parcela')::numeric, 2), 0) <= 0
       or nullif(v_item->>'data_vencimento', '') is null then
      raise exception 'As novas parcelas precisam de valor e vencimento validos.';
    end if;
    v_item_total := v_item_total + round((v_item->>'valor_parcela')::numeric, 2);
  end loop;
  v_item_total := round(v_item_total, 2);

  select min((value->>'data_vencimento')::date)
  into v_first_due
  from jsonb_array_elements(p_installments);

  if v_item_total > v_balance then
    raise exception 'A soma das novas parcelas (%) nao pode superar o saldo a renegociar (%).', v_item_total, v_balance;
  end if;

  v_returned_to_sale := round(v_balance - v_item_total, 2);
  if v_returned_to_sale > 0 and lower(coalesce(v_sale.status, '')) <> 'em aberto' then
    raise exception 'O valor do carne so pode ser reduzido quando a venda estiver Em Aberto.';
  end if;

  -- Reduz apenas a parte ainda nao recebida. O principal ja recebido segue na capa,
  -- pois pagamentos de parcelas nao sao pagamentos diretos da venda.
  v_financed_total_after := round(v_fin.valor_total_financiado - v_returned_to_sale, 2);
  if v_financed_total_after < 0 then
    raise exception 'O valor formalizado no carne e inconsistente com o saldo das parcelas.';
  end if;

  insert into public.installment_renegotiations (
    tenant_id, store_id, financiamento_id, venda_id, customer_id,
    authorized_by_employee_id, authorized_by_user_id, balance_renegotiated,
    balance_after, amount_returned_to_sale, installments_before, installments_created
  ) values (
    p_tenant_id, p_store_id, p_financing_id, p_sale_id, v_fin.customer_id,
    p_employee_id, p_user_id, v_balance, v_item_total, v_returned_to_sale, v_snapshot, p_installments
  ) returning id into v_renegotiation_id;

  -- Mantem qualquer parcela que recebeu dinheiro e encerra o saldo antigo dela.
  for v_row in
    select * from public.financiamento_parcelas
    where financiamento_id = p_financing_id
    order by numero_parcela, id
  loop
    select coalesce(sum(p.valor_pago) filter (where p.receipt_operation_id is null), 0), exists(select 1 from public.pagamentos p where p.parcela_id = v_row.id)
    into v_row_paid, v_had_receipt
    from public.pagamentos p
    where p.parcela_id = v_row.id;
    v_row_paid := greatest(coalesce(v_row.valor_pago, 0), coalesce(v_row_paid, 0));

    if v_had_receipt or v_row_paid > 0.01 then
      v_row_balance := case
        when lower(coalesce(v_row.status, '')) = 'pago' then 0
        else greatest(0, round(
          coalesce(v_row.valor_parcela, 0)
          + coalesce(v_row.valor_transferido_entrada, 0)
          - v_row_paid
          - coalesce(v_row.valor_transferido_saida, 0)
          - coalesce(v_row.valor_renegociado_saida, 0), 2
        ))
      end;

      update public.financiamento_parcelas
      set valor_pago = v_row_paid,
          valor_renegociado_saida = round(coalesce(valor_renegociado_saida, 0) + v_row_balance, 2),
          status = 'Pago',
          data_pagamento = coalesce(
            data_pagamento,
            (select max(p.data_pagamento)::date from public.pagamentos p where p.parcela_id = v_row.id),
            current_date
          ),
          obs = case when v_row_balance > 0.01 then
            concat_ws(' | ', nullif(obs, ''), format('Saldo de R$ %s encerrado na renegociacao #%s', to_char(v_row_balance, 'FM999999990D00'), v_renegotiation_id))
          else obs end
      where id = v_row.id;
      v_preserved_count := v_preserved_count + 1;
    end if;
  end loop;

  delete from public.financiamento_parcelas fp
  where fp.financiamento_id = p_financing_id
    and coalesce(fp.valor_pago, 0) <= 0.01
    and lower(coalesce(fp.status, '')) <> 'pago'
    and not exists (select 1 from public.pagamentos p where p.parcela_id = fp.id);

  select coalesce(max(numero_parcela), 0)
  into v_next_number
  from public.financiamento_parcelas
  where financiamento_id = p_financing_id;

  for v_item in select value from jsonb_array_elements(p_installments)
  loop
    v_next_number := v_next_number + 1;
    insert into public.financiamento_parcelas (
      tenant_id, store_id, financiamento_id, customer_id, numero_parcela,
      data_vencimento, valor_parcela, valor_pago, status,
      valor_transferido_entrada, valor_transferido_saida, valor_renegociado_saida
    ) values (
      p_tenant_id, p_store_id, p_financing_id, v_fin.customer_id, v_next_number,
      (v_item->>'data_vencimento')::date, round((v_item->>'valor_parcela')::numeric, 2), 0, 'Pendente',
      0, 0, 0
    ) returning * into v_new_installment;
    v_created := v_created || jsonb_build_array(to_jsonb(v_new_installment));
    v_created_count := v_created_count + 1;
  end loop;

  update public.installment_renegotiations
  set installments_created = v_created
  where id = v_renegotiation_id;

  update public.financiamento_loja
  set valor_total_financiado = v_financed_total_after,
      quantidade_parcelas = (
        select count(*) from public.financiamento_parcelas where financiamento_id = p_financing_id
      ),
      data_inicio = v_first_due
  where id = p_financing_id;

  perform public.update_venda_financeiro(p_sale_id);
  select * into v_sale from public.vendas where id = p_sale_id;

  return jsonb_build_object(
    'renegotiation_id', v_renegotiation_id,
    'balance_renegotiated', v_balance,
    'balance_after', v_item_total,
    'amount_returned_to_sale', v_returned_to_sale,
    'sale_balance', v_sale.valor_restante,
    'preserved_installment_count', v_preserved_count,
    'created_installment_count', v_created_count
  );
end;
$$;

revoke all on function public.renegotiate_store_financing(bigint, bigint, bigint, bigint, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.renegotiate_store_financing(bigint, bigint, bigint, bigint, uuid, uuid, jsonb) to service_role;

create or replace function public.quote_installment_late_charges(p_store bigint, p_installment bigint, p_day date)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  p financiamento_parcelas%rowtype;
  f financiamento_loja%rowtype;
  last_day date;
  balance numeric;
  fine numeric := 0;
  already_fined numeric;
  interest numeric := 0;
begin
  select * into strict p from financiamento_parcelas where id=p_installment and store_id=p_store;
  select * into strict f from financiamento_loja where id=p.financiamento_id and store_id=p_store;
  if f.late_fine_rate is null and f.late_monthly_rate is null then return null; end if;
  balance := greatest(0, coalesce(p.valor_parcela,0) + coalesce(p.valor_transferido_entrada,0)
    - coalesce(p.valor_pago,0) - coalesce(p.valor_transferido_saida,0) - coalesce(p.valor_renegociado_saida,0));
  select max(received_on) into last_day from installment_receipt_operations
   where store_id=p_store and origin_installment_id=p_installment and state='completed'
     and received_on > p.data_vencimento and late_fine is not null;
  if p_day < last_day then raise exception 'Data anterior ao último recebimento de encargos.'; end if;
  if p_day > p.data_vencimento then
    select coalesce(sum(transferred_amount),0) into already_fined
    from installment_receipt_operations where destination_installment_id=p.id and store_id=p_store
      and state='completed' and late_fine is not null and received_on >
        (select data_vencimento from financiamento_parcelas where id=origin_installment_id);
    if last_day is null then fine := round(greatest(0,balance-already_fined) * coalesce(f.late_fine_rate,0) / 100,2); end if;
    interest := round(balance * coalesce(f.late_monthly_rate,0) * (p_day - greatest(last_day,p.data_vencimento)) / 3000,2);
  end if;
  return jsonb_build_object('fine',fine,'interest',interest,'balance',balance);
end $$;

create or replace function public.record_collection_commissions(op public.installment_receipt_operations) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sale public.vendas%rowtype;
  principal numeric := op.received_amount - coalesce(op.interest_amount,0);
  cost numeric;
begin
  if op.state <> 'completed' or principal <= 0 or not exists
    (select 1 from public.sale_collection_policies where venda_id=op.venda_id) then return; end if;
  select * into sale from public.vendas where id=op.venda_id and store_id=op.store_id and tenant_id=op.tenant_id;
  if not found or sale.is_historical_import is true or not (
    sale.status='Fechada' or (sale.status='Em Aberto' and exists (
      select 1 from public.stores where id=sale.store_id and settings->>'commission_generation_mode'='open_or_closed'
    ))) then return; end if;
  select coalesce(sum(p.preco_custo * coalesce(i.quantidade,1) /
    case when i.detalhes_avulsos->>'lens_sale_unit_mode'='true' then 2.0 else 1 end),0)
    into cost from public.venda_itens i join public.products p on p.id=i.product_id where i.venda_id=sale.id;

  insert into public.commissions(tenant_id,store_id,employee_id,venda_id,type,amount,status,
    commission_stage,created_at,collection_operation_id,collection_principal)
  select op.tenant_id,op.store_id,employee_id,sale.id,kind,amount,'Pendente',
    case when sale.status='Fechada' then 'final' else 'provisional' end,
    (op.received_on + time '12:00') at time zone 'America/Sao_Paulo',op.id,principal
  from (
    select employee_id, case when total_rate+received_rate+profit_rate>0 then 'global_collection' else 'individual' end kind, round(principal / 100 * (
      case when employee_id=sale.employee_id then seller_rate else 0 end + total_rate + received_rate +
      profit_rate * coalesce(greatest(0,sale.valor_final-cost)/nullif(sale.valor_final,0),0)
    ),2) amount from public.sale_collection_policies where venda_id=sale.id
  ) earned where amount>0 or exists(select 1 from public.commissions c
    where c.collection_operation_id=op.id and c.employee_id=earned.employee_id and c.status='Pendente')
  on conflict (collection_operation_id,employee_id) do update set
    amount=excluded.amount, type=excluded.type, commission_stage=excluded.commission_stage, status='Pendente', reversal_reason=null
    where commissions.status in ('Pendente','Cancelado');
  delete from public.commissions where collection_operation_id=op.id and status='Pendente' and amount=0;
end $$;


update public.commissions c set type='global_collection'
from public.sale_collection_policies p where p.venda_id=c.venda_id and p.employee_id=c.employee_id
and c.collection_operation_id is not null and p.total_rate+p.received_rate+p.profit_rate>0;
commit;
