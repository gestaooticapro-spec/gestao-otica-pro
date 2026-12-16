-- Pré-atendimentos não são vendas. A sequência compartilhada reserva o número da futura venda.
begin;
create table public.pre_sales (
  id bigint primary key default nextval('public.vendas_id_seq'),
  tenant_id uuid not null,
  store_id bigint not null references public.stores,
  customer_id bigint not null references public.customers,
  original_employee_id bigint not null references public.employees,
  employee_id bigint not null references public.employees,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  status text not null default 'open' check (status in ('open','cancelled','converted')),
  converted_sale_id bigint unique references public.vendas,
  converted_at timestamptz,
  cancelled_at timestamptz,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  notes text,
  check ((status='converted') = (converted_sale_id is not null)
     and (status='converted') = (converted_at is not null)
     and (status='cancelled') = (cancelled_at is not null)
     and (converted_sale_id is null or converted_sale_id=id))
);
create index pre_sales_stalled on public.pre_sales(store_id,tenant_id,created_at,id) where status='open';

create table public.pre_sale_items (
  pre_sale_id bigint not null references public.pre_sales,
  item_key text not null check (length(trim(item_key)) between 1 and 80),
  product_id bigint references public.products,
  kind text not null check (kind in ('Armacao','Solar','Lente','Tratamento','Servico','Outro')),
  description text not null check (length(trim(description))>0),
  quantity integer not null check (quantity between 1 and 10000),
  unit text not null check (unit in ('Unidade','Par')),
  unit_price numeric(14,4) not null check (unit_price>=0),
  details jsonb not null default '{}',
  primary key(pre_sale_id,item_key)
);

create table public.pre_sale_service_orders (
  pre_sale_id bigint not null references public.pre_sales,
  order_key text not null check (length(trim(order_key)) between 1 and 80),
  protocol text,
  dependent_id bigint references public.dependentes,
  prescription_id bigint references public.customer_manual_prescriptions,
  fields jsonb not null check (jsonb_typeof(fields)='object'),
  primary key(pre_sale_id,order_key)
);
create index pre_sale_protocols on public.pre_sale_service_orders(protocol) where protocol is not null;

-- estoque_atual continua sendo o saldo livre lido pelos fluxos existentes.
-- held já está separado; requested - held é demanda sem lastro, nunca estoque negativo fictício.
create table public.stock_reservations (
  pre_sale_id bigint not null references public.pre_sales,
  item_key text not null,
  order_key text,
  eye text check (eye in ('OD','OE')),
  product_id bigint not null references public.products,
  variant_id bigint references public.product_variants,
  requested integer not null check (requested>0),
  held integer not null check (held between 0 and requested),
  created_at timestamptz not null default now(),
  foreign key(pre_sale_id,item_key) references public.pre_sale_items,
  foreign key(pre_sale_id,order_key) references public.pre_sale_service_orders,
  check ((order_key is null) = (eye is null)),
  check (eye is null or requested=1)
);
create unique index pre_sale_eye on public.stock_reservations(pre_sale_id,order_key,eye) where eye is not null;
create unique index pre_sale_unit on public.stock_reservations(pre_sale_id,item_key) where eye is null;
create index pre_sale_by_stock on public.stock_reservations(product_id,variant_id);
create table public.pre_sale_events (
  request_id uuid primary key,
  pre_sale_id bigint not null references public.pre_sales,
  actor_id bigint not null references public.employees,
  user_id uuid not null,
  occurred_at timestamptz not null default now(),
  action text not null,
  request jsonb not null,
  result jsonb not null
);
create index pre_sale_history on public.pre_sale_events(pre_sale_id,occurred_at);

do $$
declare t text;
begin
  foreach t in array array['pre_sales','pre_sale_items','pre_sale_service_orders','stock_reservations','pre_sale_events'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
    execute format('grant select on public.%I to service_role',t);
  end loop;
end $$;

-- Compartilha a trava existente do protocolo físico com a OS definitiva.
create function public.check_pre_sale_protocol() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_protocol text := nullif(btrim(new.protocolo_fisico),'');
begin
  if v_protocol is null or (tg_op='UPDATE' and old.store_id=new.store_id and btrim(old.protocolo_fisico)=v_protocol) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.store_id::text||':'||v_protocol,0));
  if exists(select 1 from pre_sale_service_orders o join pre_sales p on p.id=o.pre_sale_id
      where p.store_id=new.store_id and p.status='open' and o.protocol=v_protocol) then
    raise exception 'Protocolo reservado em pré-atendimento.';
  end if;
  return new;
end $$;
revoke all on function public.check_pre_sale_protocol() from public,anon,authenticated;
create trigger check_pre_sale_protocol before insert or update of protocolo_fisico,store_id on public.service_orders
for each row execute function public.check_pre_sale_protocol();

-- Trava o saldo da unidade/variante. Tanto a baixa temporária quanto a devolução
-- pertencem à mesma transação da edição, sem gerar uma saída de venda.
create function public.pre_sale_hold(p_store bigint,p_tenant uuid,p_product bigint,p_variant bigint,p_qty int)
returns integer language plpgsql set search_path=public,pg_temp as $$
declare available int; amount int;
begin
  if p_variant is null then
    select estoque_atual into available from products where id=p_product and store_id=p_store and tenant_id=p_tenant for update;
  else
    select estoque_atual into available from product_variants where id=p_variant and product_id=p_product
      and store_id=p_store and tenant_id=p_tenant for update;
  end if;
  if not found then raise exception 'Produto ou variante inválida nesta loja.'; end if;
  amount := least(greatest(coalesce(available,0),0),p_qty);
  if amount<>0 then
    if p_variant is null then
      update products set estoque_atual=available-amount where id=p_product;
    else
      update product_variants set estoque_atual=available-amount where id=p_variant;
    end if;
  end if;
  return amount;
end $$;
revoke all on function public.pre_sale_hold(bigint,uuid,bigint,bigint,int) from public,anon,authenticated,service_role;

-- O servidor autentica o usuário e resolve o PIN para p_actor. Nunca registrar PIN no histórico.
-- save substitui o conjunto completo de itens e OSs, com controle de revisão.
create function public.write_pre_sale(p_user uuid,p_store bigint,p_actor bigint,p_request uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  tenant uuid; enabled boolean; manager boolean;
  op text := p_data->>'action'; sid bigint := (p_data->>'id')::bigint;
  sale pre_sales%rowtype; previous pre_sale_events%rowtype;
  item pre_sale_items%rowtype; so pre_sale_service_orders%rowtype;
  rec record; doc jsonb; slot jsonb; response jsonb;
  previous_prices jsonb; agreed_price numeric; price_warnings jsonb := '[]';
  qty int; allocated int; variant bigint; grid boolean; target bigint;
  rx customer_manual_prescriptions%rowtype;
begin
  if op is null or op not in ('save','cancel','transfer') or p_request is null then raise exception 'Operação inválida.'; end if;
  select s.tenant_id,coalesce(s.settings->'pre_attendance_enabled'='true'::jsonb,false) into tenant,enabled
    from stores s join profiles p on p.tenant_id=s.tenant_id
    where s.id=p_store and p.id=p_user and p.role not in ('tower_user','platform_admin')
      and (p.role='admin' or p.store_id=s.id) for share of s,p;
  if not found then raise exception 'Acesso negado à loja.'; end if;
  select role='gerente' into manager from employees where id=p_actor and store_id=p_store and tenant_id=tenant and is_active for share;
  if not found then raise exception 'Funcionário inválido.'; end if;

  perform pg_advisory_xact_lock(hashtextextended('pre-sale:'||p_request::text,0));
  select * into previous from pre_sale_events where request_id=p_request;
  if found then
    if previous.actor_id<>p_actor or previous.user_id<>p_user or previous.request is distinct from p_data
      or not exists(select 1 from pre_sales where id=previous.pre_sale_id and store_id=p_store and tenant_id=tenant)
      then raise exception 'Tentativa já utilizada.'; end if;
    return previous.result;
  end if;

  if sid is null then
    if op<>'save' or not enabled then raise exception 'Pré-atendimento desativado.'; end if;
    perform 1 from customers where id=(p_data->>'customer_id')::bigint and store_id=p_store and tenant_id=tenant
      and lower(trim(full_name)) not in ('consumidor final','') for share;
    if not found then raise exception 'Identifique o cliente da loja.'; end if;
    insert into pre_sales(tenant_id,store_id,customer_id,original_employee_id,employee_id,created_by)
      values(tenant,p_store,(p_data->>'customer_id')::bigint,p_actor,p_actor,p_user) returning * into sale;
    sid := sale.id;
  else
    select * into sale from pre_sales where id=sid and tenant_id=tenant and store_id=p_store for update;
    if not found or sale.status<>'open' or sale.revision is distinct from (p_data->>'revision')::int then
      raise exception 'Atendimento indisponível ou alterado. Recarregue antes de continuar.';
    end if;
    if op='cancel' and p_actor<>sale.original_employee_id and not coalesce(manager,false) then
      raise exception 'Somente o vendedor original ou gerente pode cancelar.';
    end if;
    update pre_sales set updated_at=now(), revision=revision+1 where id=sid returning * into sale;
  end if;

  if op='transfer' then
    target := (p_data->>'employee_id')::bigint;
    if not coalesce(manager,false) or exists(select 1 from employees where id=sale.employee_id and is_active)
      or not exists(select 1 from employees where id=target and store_id=p_store and tenant_id=tenant and is_active)
      then raise exception 'Transferência exige gerente, vendedor inativo e novo vendedor ativo.'; end if;
    update pre_sales set employee_id=target where id=sid;
  else
    -- Ordem única de trava por loja para trocas entre duas grades/produtos.
    perform pg_advisory_xact_lock(hashtextextended('pre-stock:'||p_store::text,0));
    for rec in select * from stock_reservations where pre_sale_id=sid and held>0 order by product_id,variant_id loop
      perform pre_sale_hold(p_store,tenant,rec.product_id,rec.variant_id,-rec.held);
    end loop;
    delete from stock_reservations where pre_sale_id=sid;
  end if;

  if op='cancel' then
    update pre_sales set status='cancelled',cancelled_at=now() where id=sid;
    -- A receita de origem permanece intacta. Só criar avulsa para graus novos.
    for so in select * from pre_sale_service_orders where pre_sale_id=sid loop
      select * into rx from jsonb_populate_record(null::customer_manual_prescriptions,so.fields);
      if not exists(select 1 from jsonb_each_text(so.fields) f where f.key ~ '^receita_(perto|longe)_(od|oe)_(esferico|cilindrico)$'
          and f.value ~ '[0-9]') then continue; end if;
      if exists(select 1 from customer_manual_prescriptions m where m.tenant_id=tenant and m.store_id=p_store
          and m.customer_id=sale.customer_id and m.dependente_id is not distinct from so.dependent_id
          and (m.id=so.prescription_id or m.used_at is null)
          and not exists(
            select 1 from jsonb_each_text(to_jsonb(rx)) f where f.key like 'receita_%'
              and public.normalize_manual_prescription_degree(f.value) is distinct from
                  public.normalize_manual_prescription_degree(to_jsonb(m)->>f.key)
          )) then continue; end if;
      insert into customer_manual_prescriptions(tenant_id,store_id,customer_id,dependente_id,created_by,data_receita,oftalmologista_id,
        receita_longe_od_esferico,receita_longe_od_cilindrico,receita_longe_od_eixo,receita_longe_oe_esferico,receita_longe_oe_cilindrico,receita_longe_oe_eixo,
        receita_perto_od_esferico,receita_perto_od_cilindrico,receita_perto_od_eixo,receita_perto_oe_esferico,receita_perto_oe_cilindrico,receita_perto_oe_eixo,
        receita_adicao,medida_dnp_od,medida_dnp_oe,medida_altura_od,medida_altura_oe,obs_os)
      values(tenant,p_store,sale.customer_id,so.dependent_id,p_user,coalesce(rx.data_receita,(sale.created_at at time zone 'America/Sao_Paulo')::date),rx.oftalmologista_id,
        rx.receita_longe_od_esferico,rx.receita_longe_od_cilindrico,rx.receita_longe_od_eixo,rx.receita_longe_oe_esferico,rx.receita_longe_oe_cilindrico,rx.receita_longe_oe_eixo,
        rx.receita_perto_od_esferico,rx.receita_perto_od_cilindrico,rx.receita_perto_od_eixo,rx.receita_perto_oe_esferico,rx.receita_perto_oe_cilindrico,rx.receita_perto_oe_eixo,
        rx.receita_adicao,rx.medida_dnp_od,rx.medida_dnp_oe,rx.medida_altura_od,rx.medida_altura_oe,rx.obs_os);
    end loop;
  elsif op='save' then
    if jsonb_typeof(p_data->'items') is distinct from 'array' or jsonb_typeof(p_data->'orders') is distinct from 'array'
      or sale.customer_id is distinct from (p_data->>'customer_id')::bigint then raise exception 'Dados incompletos do atendimento.'; end if;
    update pre_sales set discount=coalesce((p_data->>'discount')::numeric,0),notes=p_data->>'notes' where id=sid;
    select jsonb_object_agg(item_key,jsonb_build_object('product',product_id,'unit',unit,'price',unit_price,'kind',kind))
      into previous_prices from pre_sale_items where pre_sale_id=sid and product_id is not null;
    delete from pre_sale_service_orders where pre_sale_id=sid;
    delete from pre_sale_items where pre_sale_id=sid;

    for doc in select value from jsonb_array_elements(p_data->'orders') loop
      insert into pre_sale_service_orders(pre_sale_id,order_key,protocol,dependent_id,prescription_id,fields)
      values(sid,doc->>'key',nullif(trim(doc->>'protocol'),''),(doc->>'dependent_id')::bigint,
        (doc->>'prescription_id')::bigint,coalesce(doc->'fields','{}')) returning * into so;
      if so.dependent_id is not null and not exists(select 1 from dependentes where id=so.dependent_id
        and customer_id=sale.customer_id and store_id=p_store and tenant_id=tenant) then raise exception 'Dependente inválido.'; end if;
      if so.prescription_id is not null and not exists(select 1 from customer_manual_prescriptions where id=so.prescription_id
        and customer_id=sale.customer_id and store_id=p_store and tenant_id=tenant and dependente_id is not distinct from so.dependent_id)
        then raise exception 'Receita inválida.'; end if;
      select * into rx from jsonb_populate_record(null::customer_manual_prescriptions,so.fields);
      if rx.oftalmologista_id is not null and not exists(select 1 from oftalmologistas where id=rx.oftalmologista_id and store_id=p_store)
        then raise exception 'Médico inválido.'; end if;
      if so.protocol is not null then
        perform pg_advisory_xact_lock(hashtextextended(p_store::text||':'||so.protocol,0));
        if exists(select 1 from service_orders where store_id=p_store and btrim(protocolo_fisico)=so.protocol)
          or exists(select 1 from pre_sale_service_orders o join pre_sales p on p.id=o.pre_sale_id
            where p.store_id=p_store and p.status='open' and o.protocol=so.protocol and (p.id<>sid or o.order_key<>so.order_key))
          then raise exception 'Protocolo já utilizado.'; end if;
      end if;
    end loop;

    for doc in select value from jsonb_array_elements(p_data->'items') loop
      agreed_price := (doc->>'unit_price')::numeric;
      if previous_prices->(doc->>'key') @> jsonb_build_object('product',(doc->>'product_id')::bigint,
          'unit',coalesce(doc->>'unit','Unidade'),'kind',doc->>'kind') then
        if agreed_price is distinct from (previous_prices->(doc->>'key')->>'price')::numeric then
          price_warnings := price_warnings || jsonb_build_array(doc->>'key');
          agreed_price := (previous_prices->(doc->>'key')->>'price')::numeric;
        end if;
      end if;
      insert into pre_sale_items(pre_sale_id,item_key,product_id,kind,description,quantity,unit,unit_price,details)
      values(sid,doc->>'key',(doc->>'product_id')::bigint,doc->>'kind',doc->>'description',(doc->>'quantity')::int,
        coalesce(doc->>'unit','Unidade'),agreed_price,coalesce(doc->'details','{}')) returning * into item;
      if item.product_id is null then continue; end if;
      select tem_grade into grid from products where id=item.product_id and tenant_id=tenant and store_id=p_store for update;
      if not found then raise exception 'Produto de outra loja.'; end if;
      if item.kind not in ('Armacao','Solar','Lente') then continue; end if;
      qty := item.quantity * case when item.unit='Par' then 2 else 1 end;
      if item.kind='Lente' then
        for slot in select value from jsonb_array_elements(coalesce(doc->'eyes','[]')) loop
          if qty=0 or slot->>'order_key' is null or slot->>'eye' is null then raise exception 'Vínculo de lente inválido.'; end if;
          variant := (slot->>'variant_id')::bigint;
          allocated := case when grid and variant is null then 0 else pre_sale_hold(p_store,tenant,item.product_id,variant,1) end;
          insert into stock_reservations(pre_sale_id,item_key,order_key,eye,product_id,variant_id,requested,held)
            values(sid,item.item_key,slot->>'order_key',slot->>'eye',item.product_id,variant,1,allocated);
          qty := qty-1;
        end loop;
      end if;
      if qty>0 then
        variant := (doc->>'variant_id')::bigint;
        allocated := case when grid and variant is null then 0 else pre_sale_hold(p_store,tenant,item.product_id,variant,qty) end;
        insert into stock_reservations(pre_sale_id,item_key,product_id,variant_id,requested,held)
          values(sid,item.item_key,item.product_id,variant,qty,allocated);
      end if;
    end loop;
  end if;

  select jsonb_build_object('id',sid,'revision',sale.revision,'held',coalesce(sum(held),0),
    'preserved_prices',price_warnings,'missing',coalesce(sum(requested-held),0),'reservations',coalesce(jsonb_agg(to_jsonb(r)),'[]'))
    into response from stock_reservations r where pre_sale_id=sid;
  insert into pre_sale_events(request_id,pre_sale_id,actor_id,user_id,action,request,result)
    values(p_request,sid,p_actor,p_user,op,p_data,response);
  return response;
end $$;
revoke all on function public.write_pre_sale(uuid,bigint,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.write_pre_sale(uuid,bigint,bigint,uuid,jsonb) to service_role;
commit;
