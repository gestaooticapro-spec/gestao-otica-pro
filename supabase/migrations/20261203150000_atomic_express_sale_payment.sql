create table if not exists public.express_sale_requests (
  tenant_id uuid not null, store_id bigint not null, user_id uuid not null, request_id uuid not null,
  request_body jsonb not null, sale_id bigint not null, payment_id bigint not null,
  primary key (tenant_id, store_id, user_id, request_id)
);
alter table public.express_sale_requests enable row level security;
revoke all on public.express_sale_requests from public, anon, authenticated;
grant select, insert on public.express_sale_requests to service_role;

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
begin
  if not exists (
    select 1 from public.profiles p join public.stores s on s.id = p_store_id and s.tenant_id = p.tenant_id
    where p.id = p_user_id and p.tenant_id = p_tenant_id and (p.role = 'admin' or p.store_id = p_store_id)
  ) then raise exception 'Usuario sem acesso a esta loja.'; end if;
  if p_request_id is null then raise exception 'Tentativa da venda obrigatoria.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':', p_tenant_id, p_store_id, p_user_id, p_request_id), 0));
  v_body := jsonb_build_array(p_employee_id, p_items, p_amount, p_method, p_installments, p_paid_on, p_note);
  select * into v_existing from public.express_sale_requests
  where tenant_id = p_tenant_id and store_id = p_store_id and user_id = p_user_id and request_id = p_request_id;
  if found then
    if v_existing.request_body is distinct from v_body then
      raise exception 'A tentativa ja foi registrada com outros dados.';
    end if;
    return jsonb_build_object('sale_id', v_existing.sale_id, 'payment_id', v_existing.payment_id, 'replayed', true);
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
    -- Serializa apenas a criação do cadastro compartilhado na loja.
    perform 1 from public.stores where id = p_store_id for update;
    select id into v_customer_id from public.customers
    where store_id = p_store_id and tenant_id = p_tenant_id and full_name ilike 'Consumidor Final'
    order by id limit 1;
    if v_customer_id is null then
      insert into public.customers (store_id, tenant_id, full_name)
      values (p_store_id, p_tenant_id, 'Consumidor Final') returning id into v_customer_id;
    end if;
  end if;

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

  insert into public.express_sale_requests (tenant_id, store_id, user_id, request_id, request_body, sale_id, payment_id)
  values (p_tenant_id, p_store_id, p_user_id, p_request_id, v_body, v_sale_id, v_payment_id);
  return jsonb_build_object('sale_id', v_sale_id, 'payment_id', v_payment_id, 'replayed', false);
end;
$$;

revoke all on function public.create_paid_express_sale(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid)
  from public, anon, authenticated;
grant execute on function public.create_paid_express_sale(bigint, uuid, uuid, bigint, jsonb, numeric, text, integer, date, text, uuid)
  to service_role;
