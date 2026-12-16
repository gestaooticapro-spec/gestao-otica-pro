begin;
alter table public.pre_sales add column evaluation_id bigint references public.optical_evaluations;
create unique index pre_sale_evaluation_open on public.pre_sales(evaluation_id) where status='open';
alter table public.stock_movements add column promoted_item_id bigint;
create index stock_promoted_item on public.stock_movements(promoted_item_id) where promoted_item_id is not null;

-- O vínculo é reservado na criação, sem registrar conversão antes da promoção.
create function public.bind_pre_sale_evaluation() returns trigger language plpgsql
security definer set search_path=public,pg_temp as $$
declare ev bigint := (new.request->>'evaluation_id')::bigint;
begin
  if ev is not null and new.action='save' and new.request->>'id' is null then
    perform 1 from optical_evaluations e join pre_sales p on p.id=new.pre_sale_id
      where e.id=ev and e.tenant_id=p.tenant_id and e.store_id=p.store_id and e.exported_venda_id is null
       and p.customer_id in (e.evaluated_customer_id,e.responsible_customer_id) for update of e;
    if not found then raise exception 'Avaliação indisponível para este cliente.'; end if;
    update pre_sales set evaluation_id=ev where id=new.pre_sale_id;
  end if;
  return new;
end $$;
revoke all on function public.bind_pre_sale_evaluation() from public,anon,authenticated;
create trigger bind_pre_sale_evaluation after insert on public.pre_sale_events
  for each row execute function public.bind_pre_sale_evaluation();

create function public.promote_pre_sale(p_user uuid,p_store bigint,p_actor bigint,p_id bigint,p_revision int,p_request uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  s pre_sales%rowtype; i pre_sale_items%rowtype; o pre_sale_service_orders%rowtype;
  r stock_reservations%rowtype; rx service_orders%rowtype; l jsonb; origin jsonb;
  ids jsonb := '{}'; orders jsonb := '{}'; item_id bigint; os_id bigint;
  subtotal numeric := 0; distributed numeric := 0; line numeric;
  amount numeric; missing int; answer jsonb; promoted timestamptz; local_settings jsonb;
begin
  select * into s from pre_sales where id=p_id and store_id=p_store for update;
  if not found or not exists(select 1 from profiles where id=p_user and tenant_id=s.tenant_id
    and role not in ('tower_user','platform_admin') and (role='admin' or store_id=p_store))
    or not exists(select 1 from employees where id=p_actor and tenant_id=s.tenant_id and store_id=p_store and is_active)
    then raise exception 'Sem acesso ao pré-atendimento.'; end if;
  if s.status='converted' then return jsonb_build_object('id',s.id,'replayed',true); end if;
  if s.status<>'open' or s.revision is distinct from p_revision then raise exception 'Atendimento alterado. Reabra antes de promover.'; end if;
  perform 1 from employees where id=s.employee_id and tenant_id=s.tenant_id and store_id=p_store and is_active for share;
  if not found then raise exception 'Vendedor inativo. Solicite transferência a um gerente.'; end if;
  perform 1 from customers where id=s.customer_id and tenant_id=s.tenant_id and store_id=p_store and lower(trim(full_name))<>'consumidor final' for share;
  if not found then raise exception 'Cliente inválido.'; end if;
  select settings into local_settings from stores where id=p_store and tenant_id=s.tenant_id;
  if not found then raise exception 'Loja inválida.'; end if;
  if s.evaluation_id is not null then
    perform 1 from optical_evaluations where id=s.evaluation_id and tenant_id=s.tenant_id and store_id=p_store and exported_venda_id is null for update;
    if not found then raise exception 'Avaliação já utilizada.'; end if;
  end if;
  select sum(round(quantity*unit_price,2)) into amount from pre_sale_items where pre_sale_id=s.id;
  if amount is null or amount<=s.discount then raise exception 'Confira os itens e o desconto antes de promover.'; end if;
  select request into origin from pre_sale_events where pre_sale_id=s.id and action='save' and request->>'id' is null limit 1;
  promoted := clock_timestamp();
  insert into vendas(id,tenant_id,store_id,customer_id,employee_id,created_by_user_id,created_at,status,
      valor_total,valor_desconto,valor_final,valor_restante,obs_geral,indicado_por_status,indicado_por)
    values(s.id,s.tenant_id,p_store,s.customer_id,s.employee_id,p_user,promoted,'Em Aberto',
      amount-s.discount,0,amount-s.discount,amount-s.discount,s.notes,origin->>'indicado_por_status',origin->>'indicado_por');
  -- Libera os protocolos para a própria venda, dentro da mesma transação.
  update pre_sales set status='converted',converted_sale_id=s.id,converted_at=promoted,updated_at=promoted,revision=revision+1 where id=s.id;
  for i in select * from pre_sale_items where pre_sale_id=s.id order by item_key loop
    if i.product_id is not null and not exists(select 1 from products where id=i.product_id and store_id=p_store and tenant_id=s.tenant_id)
      then raise exception 'Produto fora da loja.'; end if;
    select coalesce(sum(requested-held),0) into missing from stock_reservations where pre_sale_id=s.id and item_key=i.item_key;
    -- Rateio pelo acumulado em centavos: a última linha fecha exatamente o total negociado.
    subtotal := subtotal + round(i.quantity*i.unit_price,2);
    line := round(subtotal*(amount-s.discount)/amount,2)-distributed;
    distributed := distributed+line;
    insert into venda_itens(tenant_id,store_id,venda_id,product_id,item_tipo,descricao,quantidade,unidade,valor_unitario,valor_total_item,detalhes_avulsos)
      values(s.tenant_id,p_store,s.id,i.product_id,i.kind,i.description,i.quantity,i.unit,line/i.quantity,line,
        i.details || jsonb_build_object('original_price',coalesce((i.details->>'original_price')::numeric,i.unit_price),'pre_sale_key',i.item_key,'pre_sale_missing',missing))
      returning id into item_id;
    ids := ids || jsonb_build_object(i.item_key,item_id);
  end loop;

  for o in select * from pre_sale_service_orders where pre_sale_id=s.id order by order_key loop
    select * into rx from jsonb_populate_record(null::service_orders,o.fields || jsonb_build_object(
      'medida_diametro_od',nullif(replace(trim(o.fields->>'medida_diametro_od'),',','.'),''),
      'medida_diametro_oe',nullif(replace(trim(o.fields->>'medida_diametro_oe'),',','.'),'')));
    if o.dependent_id is not null and not exists(select 1 from dependentes where id=o.dependent_id and customer_id=s.customer_id and store_id=p_store and tenant_id=s.tenant_id)
      then raise exception 'Dependente fora do cadastro.'; end if;
    if o.protocol is null and local_settings->>'local_protocol_enabled'='true' then
      o.protocol := reserve_next_store_local_protocol(p_store,(local_settings->>'local_protocol_initial')::int)::text;
    end if;
    insert into service_orders(tenant_id,store_id,venda_id,customer_id,dependente_id,protocolo_fisico,lab_pedido_por_id,
      armacao_com_cliente,os_enviada_ao_lab,source_optical_evaluation_id,
      oftalmologista_id,data_receita,receita_longe_od_esferico,receita_longe_od_cilindrico,receita_longe_od_eixo,receita_longe_oe_esferico,receita_longe_oe_cilindrico,receita_longe_oe_eixo,
      receita_perto_od_esferico,receita_perto_od_cilindrico,receita_perto_od_eixo,receita_perto_oe_esferico,receita_perto_oe_cilindrico,receita_perto_oe_eixo,receita_adicao,
      medida_dnp_od,medida_dnp_oe,medida_altura_od,medida_altura_oe,medida_diametro_od,medida_diametro_oe,medida_horizontal,medida_vertical,medida_diagonal,medida_ponte,obs_os,dt_prometido_para)
    values(s.tenant_id,p_store,s.id,s.customer_id,o.dependent_id,o.protocol,s.employee_id,
      coalesce(rx.armacao_com_cliente,false),false,case when o.fields->>'evaluation_id'=s.evaluation_id::text then s.evaluation_id end,
      rx.oftalmologista_id,rx.data_receita,rx.receita_longe_od_esferico,rx.receita_longe_od_cilindrico,rx.receita_longe_od_eixo,rx.receita_longe_oe_esferico,rx.receita_longe_oe_cilindrico,rx.receita_longe_oe_eixo,
      rx.receita_perto_od_esferico,rx.receita_perto_od_cilindrico,rx.receita_perto_od_eixo,rx.receita_perto_oe_esferico,rx.receita_perto_oe_cilindrico,rx.receita_perto_oe_eixo,rx.receita_adicao,
      rx.medida_dnp_od,rx.medida_dnp_oe,rx.medida_altura_od,rx.medida_altura_oe,rx.medida_diametro_od,rx.medida_diametro_oe,rx.medida_horizontal,rx.medida_vertical,rx.medida_diagonal,rx.medida_ponte,rx.obs_os,rx.dt_prometido_para)
    returning id into os_id;
    if o.protocol is null then update service_orders set protocolo_fisico=os_id::text where id=os_id; end if;
    orders := orders || jsonb_build_object(o.order_key,os_id);
    for l in select value from jsonb_array_elements(coalesce(o.fields->'links','[]')) loop
      item_id := (ids->>(l->>'item_id'))::bigint;
      if item_id is null or l->>'uso' not in ('armacao','lente_od','lente_oe') then raise exception 'Vínculo da OS inválido.'; end if;
      insert into venda_itens_os_links(tenant_id,store_id,service_order_id,venda_item_id,uso_na_os)
        values(s.tenant_id,p_store,os_id,item_id,l->>'uso');
    end loop;
    if o.prescription_id is not null then perform consume_manual_prescription(o.prescription_id,os_id,p_store,s.tenant_id); end if;
    if o.fields->>'evaluation_id'=s.evaluation_id::text then
      update optical_evaluations set exported_venda_id=s.id,exported_service_order_id=os_id,updated_at=promoted where id=s.evaluation_id;
    end if;
  end loop;
  if s.evaluation_id is not null and not exists(select 1 from optical_evaluations where id=s.evaluation_id and exported_venda_id=s.id)
    then raise exception 'Mantenha a OS da avaliação.'; end if;

  -- O saldo livre foi debitado na reserva. Registra somente unidades realmente separadas.
  for r in select * from stock_reservations where pre_sale_id=s.id and held>0 loop
    insert into stock_movements(tenant_id,store_id,product_id,variant_id,tipo,quantidade,motivo,custo_unitario_momento,
      registrado_por_id,employee_id,related_venda_id,related_os_id,promoted_item_id)
    values(s.tenant_id,p_store,r.product_id,r.variant_id,'Saida',r.held,
      case when r.eye is null then 'Pré-atendimento #'||s.id||' promovido'
        else 'Reserva automatica de lente exata [OS_SLOT:'||r.eye||']' end,
      coalesce((select preco_custo from products where id=r.product_id),0),p_user,p_actor,s.id,
      (orders->>r.order_key)::bigint,(ids->>r.item_key)::bigint);
  end loop;
  delete from stock_reservations where pre_sale_id=s.id;
  perform update_venda_financeiro(s.id);
  answer := jsonb_build_object('id',s.id,'replayed',false,'customer_id',s.customer_id,'items',ids,'orders',orders);
  insert into pre_sale_events(request_id,pre_sale_id,actor_id,user_id,action,request,result)
    values(p_request,s.id,p_actor,p_user,'promote',jsonb_build_object('revision',p_revision),answer);
  return answer;
end $$;
revoke all on function public.promote_pre_sale(uuid,bigint,bigint,bigint,int,uuid) from public,anon,authenticated;
grant execute on function public.promote_pre_sale(uuid,bigint,bigint,bigint,int,uuid) to service_role;

-- Reabrir não libera unidades. Cancelar ou remover o item devolve uma única vez.
create function public.release_promoted_stock() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare sale_id bigint; item_id bigint; m stock_movements%rowtype;
begin
  if tg_table_name='vendas' then
    sale_id := new.id;
  else
    sale_id := old.venda_id; item_id := old.id;
  end if;
  if not exists(select 1 from pre_sales where id=sale_id and status='converted') then return null; end if;
  for m in select * from stock_movements where related_venda_id=sale_id and promoted_item_id is not null
      and (item_id is null or promoted_item_id=item_id) and tipo='Saida' order by product_id,variant_id for update loop
    perform pre_sale_hold(m.store_id,m.tenant_id,m.product_id,m.variant_id,-m.quantidade);
    update stock_movements set tipo='Devolucao', motivo='Estorno da promoção #'||sale_id||' / '||motivo where id=m.id;
  end loop;
  return null;
end $$;
revoke all on function public.release_promoted_stock() from public,anon,authenticated;
create trigger release_promoted_on_cancel after update of status on public.vendas
  for each row when (new.status='Cancelada' and old.status is distinct from new.status) execute function public.release_promoted_stock();
create trigger release_promoted_on_remove after delete on public.venda_itens
  for each row execute function public.release_promoted_stock();
-- Atribuição comercial permanece com o vendedor da negociação (inclusive se outro PIN a promover).
create function public.keep_pre_sale_seller() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if exists(select 1 from pre_sales where converted_sale_id=old.id and employee_id is distinct from new.employee_id)
    then raise exception 'A venda pertence ao vendedor do pré-atendimento.'; end if;
  return new;
end $$;
revoke all on function public.keep_pre_sale_seller() from public,anon,authenticated;
create trigger keep_pre_sale_seller before update of employee_id on public.vendas
  for each row when (new.employee_id is distinct from old.employee_id) execute function public.keep_pre_sale_seller();

-- O abandono usa a mesma transação de cancelamento. Só as unidades separadas
-- podem virar perda. O gatilho de cancelamento devolve as demais.
create function public.abandon_promoted_sale(p_sale_id bigint,p_store_id bigint,p_tenant_id uuid,p_user_id uuid,
  p_return_frames boolean,p_lens_action text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform 1 from vendas v join pre_sales s on s.converted_sale_id=v.id
    where v.id=p_sale_id and v.store_id=p_store_id and v.tenant_id=p_tenant_id and v.status<>'Cancelada' for update of v;
  if not found then raise exception 'Venda promovida indisponível.'; end if;
  if p_return_frames is null or coalesce(p_lens_action,'') not in ('estoque','perda','nenhuma') then
    raise exception 'Destino do estoque inválido.';
  end if;
  if p_lens_action='nenhuma' and exists(select 1 from stock_movements m join venda_itens i on i.id=m.promoted_item_id
      where m.related_venda_id=p_sale_id and m.tipo='Saida' and i.item_tipo='Lente') then
    raise exception 'Escolha o destino das lentes reservadas.';
  end if;
  update stock_movements m set tipo='Perda',motivo='Abandono da venda #'||p_sale_id||' / '||m.motivo
    from venda_itens i where m.related_venda_id=p_sale_id and m.tipo='Saida' and m.promoted_item_id=i.id
      and ((i.item_tipo='Lente' and p_lens_action='perda') or (i.item_tipo in ('Solar','Armacao') and not p_return_frames));
  return cancel_sale_with_event(p_sale_id,p_store_id,p_tenant_id,p_user_id,'abandonment');
end $$;
revoke all on function public.abandon_promoted_sale(bigint,bigint,uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.abandon_promoted_sale(bigint,bigint,uuid,uuid,boolean,text) to service_role;

-- Uma venda direta não pode usar o saldo separado de outra negociação.
-- Sem reserva concorrente, mantém a política anterior da loja para falta de saldo.
create function public.check_reserved_stock() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare available int;
begin
  if new.product_id is null or new.item_tipo not in ('Armacao','Solar','Lente')
    or exists(select 1 from pre_sales where converted_sale_id=new.venda_id and status='converted'
        and new.detalhes_avulsos->>'pre_sale_key' is not null)
    or exists(select 1 from vendas where id=new.venda_id and is_historical_import) then return new; end if;
  if not exists(select 1 from stores where id=new.store_id and settings->>'pre_attendance_enabled'='true')
    and not exists(select 1 from stock_reservations where product_id=new.product_id and held>0) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('pre-stock:'||new.store_id::text,0));
  select estoque_atual into available from products where id=new.product_id and store_id=new.store_id for update;
  if coalesce(available,0)<new.quantidade*(case when new.unidade='Par' then 2 else 1 end)
     and exists(select 1 from stock_reservations where product_id=new.product_id and variant_id is null and held>0) then
    raise exception 'Produto separado em outro pré-atendimento. Confira o saldo livre.';
  end if;
  return new;
end $$;
revoke all on function public.check_reserved_stock() from public,anon,authenticated;
create trigger check_reserved_stock before insert on public.venda_itens for each row execute function public.check_reserved_stock();

commit;

