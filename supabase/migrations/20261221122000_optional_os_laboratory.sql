begin;
-- A OS pode ficar em A definir. Vínculos informados continuam sujeitos à validação da loja.
create or replace function public.guard_lab_assignment() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare enabled boolean; target text; source text;
begin
 select settings->>'lab_board'='true' into enabled from stores where id=new.store_id and tenant_id=new.tenant_id;
 if tg_op='UPDATE' then
   new.lab_revision:=old.lab_revision;
   if new.laboratorio_id is not distinct from old.laboratorio_id then
     if new.lab_nome is distinct from old.lab_nome then
       if enabled then raise exception 'Selecione o laboratório pelo cadastro.'; end if;
       new.laboratorio_id:=null;
       new.lab_revision:=old.lab_revision+1;
     end if;
     return new;
   end if;
   if old.dt_entregue_em is not null or old.lab_encerrada_em is not null or
     exists(select from vendas where id=old.venda_id and status in ('Cancelada','Devolvida')) then
     raise exception 'Esta OS não está em andamento.';
   end if;
   new.lab_revision:=old.lab_revision+1;
 end if;
 if new.laboratorio_id is null then
   if enabled then new.lab_nome:=null; end if;
   return new;
 end if;
 if enabled is not true then raise exception 'Quadro desativado ou loja inválida.'; end if;
 select name into target from store_laboratories where store_id=new.store_id and id=new.laboratorio_id and active for share;
 if not found then raise exception 'Laboratório indisponível nesta loja.'; end if;
 new.lab_nome:=target;
 if tg_op='UPDATE' and old.laboratorio_id is not null then
   select name into source from store_laboratories where id=old.laboratorio_id;
   insert into lab_transfers(store_id,os_id,origin,destination) values(new.store_id,new.id,source,target);
 end if;
 return new;
end $$;

-- Preserva a promoção de 20261215160000 e leva o laboratório escolhido para a OS.
create or replace function public.promote_pre_sale(p_user uuid,p_store bigint,p_actor bigint,p_id bigint,p_revision int,p_request uuid)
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
    insert into service_orders(laboratorio_id,lab_nome,tenant_id,store_id,venda_id,customer_id,dependente_id,protocolo_fisico,lab_pedido_por_id,
      armacao_com_cliente,os_enviada_ao_lab,source_optical_evaluation_id,
      oftalmologista_id,data_receita,receita_longe_od_esferico,receita_longe_od_cilindrico,receita_longe_od_eixo,receita_longe_oe_esferico,receita_longe_oe_cilindrico,receita_longe_oe_eixo,
      receita_perto_od_esferico,receita_perto_od_cilindrico,receita_perto_od_eixo,receita_perto_oe_esferico,receita_perto_oe_cilindrico,receita_perto_oe_eixo,receita_adicao,
      medida_dnp_od,medida_dnp_oe,medida_altura_od,medida_altura_oe,medida_diametro_od,medida_diametro_oe,medida_horizontal,medida_vertical,medida_diagonal,medida_ponte,obs_os,dt_prometido_para)
    values(case when local_settings->>'lab_board'='true' then rx.laboratorio_id end,
      case when local_settings->>'lab_board' is distinct from 'true' then rx.lab_nome end,s.tenant_id,p_store,s.id,s.customer_id,o.dependent_id,o.protocol,s.employee_id,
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
commit;
