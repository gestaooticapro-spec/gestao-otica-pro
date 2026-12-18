-- Impede que uma tela aberta antes da transferência grave uma OS com o titular antigo.
create or replace function public.guard_sale_order_holder() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.venda_id is null then return new; end if;
  perform 1 from vendas where id=new.venda_id and store_id=new.store_id
    and tenant_id=new.tenant_id and customer_id=new.customer_id for share;
  if not found then
    raise exception 'Confira o titular da venda e atualize a tela antes de salvar a OS.';
  end if;
  if new.dependente_id is not null and not exists (
    select 1 from dependentes where id=new.dependente_id and customer_id=new.customer_id
      and store_id=new.store_id and tenant_id=new.tenant_id
  ) then raise exception 'O dependente da OS não pertence ao titular da venda.'; end if;
  return new;
end $$;

drop trigger if exists guard_sale_order_holder on public.service_orders;
create trigger guard_sale_order_holder before insert or update of customer_id, dependente_id, venda_id
on public.service_orders for each row execute function public.guard_sale_order_holder();

-- A prévia e a confirmação usam os mesmos dados. Chave 0 identifica o titular
-- de cada lado. Uma única escolha vale para todas as OSs do mesmo paciente.
create or replace function public.transfer_sale_holder(
  p_user uuid, p_store bigint, p_sale bigint, p_old bigint, p_new bigint,
  p_employee bigint default null, p_revision text default null,
  p_choices jsonb default null, p_reason text default null
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  sale vendas%rowtype;
  seller text;
  patients jsonb;
  targets jsonb;
  revision text;
  patient jsonb;
  choice text;
  dest bigint;
  used bigint[] := '{}';
  audit text := '';
  affected int;
begin
  select v.* into sale from vendas v
    join stores s on s.id=v.store_id and s.tenant_id=v.tenant_id
    join profiles p on p.tenant_id=s.tenant_id and p.id=p_user
    where v.id=p_sale and v.store_id=p_store and v.customer_id=p_old
      and p.role not in ('tower_user','platform_admin') and (p.role='admin' or p.store_id=p_store)
    for update of v;
  if not found or p_old=p_new or sale.status not in ('Em Aberto','Fechada') or sale.is_historical_import then
    raise exception 'Venda indisponível para transferência. Atualize a tela e confira o titular.';
  end if;

  perform 1 from customers where id in (p_old,p_new) and store_id=p_store and tenant_id=sale.tenant_id
    order by id for update;
  get diagnostics affected = row_count;
  if affected <> 2 then raise exception 'Confira os dois clientes da loja.'; end if;
  perform 1 from service_orders where venda_id=p_sale order by id for update;
  perform 1 from dependentes where customer_id in (p_old,p_new) order by id for share;
  if exists (
    select 1 from service_orders o left join dependentes d on d.id=o.dependente_id
      and d.customer_id=p_old and d.store_id=p_store and d.tenant_id=sale.tenant_id
    where o.venda_id=p_sale and (o.customer_id is distinct from p_old or o.store_id is distinct from p_store
      or o.tenant_id is distinct from sale.tenant_id or (o.dependente_id is not null and d.id is null))
  ) then raise exception 'Há uma OS com paciente ou loja divergente. Confira antes de transferir.'; end if;

  with people as (
    select customer_id, id, full_name, birth_date from dependentes
      where customer_id in (p_old,p_new) and tenant_id=sale.tenant_id and store_id=p_store
    union all
    select id,0,full_name,birth_date from customers where id in (p_old,p_new)
  ), orders as (
    select coalesce(dependente_id,0) as id, jsonb_agg(id order by id) as ids
      from service_orders where venda_id=p_sale group by 1
  ), people_with_names as (
    select *, trim(regexp_replace(lower(translate(full_name,
      'ÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç','AAAAEEIOOOUUCaaaaeeiooouuc')), '[^[:alnum:]]+', ' ', 'g')) as canonical
    from people
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name,'birth',p.birth_date,
      'orders',o.ids,'matches',coalesce((
        select jsonb_agg(t.id order by t.id) from people_with_names t
        where t.customer_id=p_new and t.canonical=p.canonical and p.canonical<>''
          and (p.birth_date is null or t.birth_date is null or t.birth_date=p.birth_date)
      ),'[]'::jsonb)) order by p.id)
      from people_with_names p join orders o using(id) where p.customer_id=p_old),'[]'::jsonb),
    (select jsonb_agg(jsonb_build_object('id',id,'name',full_name,'birth',birth_date) order by id)
       from people where customer_id=p_new)
    into patients,targets;
  revision := md5(jsonb_build_array(p_sale,p_old,p_new,(select xmin::text from vendas where id=p_sale),patients,targets)::text);
  if p_employee is null then
    return jsonb_build_object('patients',patients,'targets',targets,'revision',revision);
  end if;

  select full_name into seller from employees where id=p_employee and id=sale.employee_id
    and is_active and store_id=p_store and tenant_id=sale.tenant_id for share;
  if not found then raise exception 'Somente o vendedor que abriu a venda pode autorizar a transferência.'; end if;
  if revision is distinct from p_revision then
    raise exception 'A venda ou os pacientes mudaram. Selecione o novo titular novamente.';
  end if;

  update vendas set customer_id=p_new where id=p_sale;
  if not found then raise exception 'Falha ao alterar a venda.'; end if;
  for patient in select value from jsonb_array_elements(patients) loop
    choice := p_choices->>(patient->>'id');
    if choice='new' then
      insert into dependentes(tenant_id,store_id,customer_id,full_name,birth_date)
        values(sale.tenant_id,p_store,p_new,patient->>'name',(patient->>'birth')::date)
        returning id into strict dest;
    elsif choice ~ '^[0-9]+$' and (patient->'matches') @> jsonb_build_array(choice::bigint) then
      dest := choice::bigint;
    else
      raise exception 'Confirme o paciente de cada OS antes de transferir.';
    end if;
    if dest=any(used) then raise exception 'Dois pacientes não podem usar o mesmo cadastro.'; end if;
    used := array_append(used,dest);
    update service_orders set customer_id=p_new, dependente_id=nullif(dest,0)
      where venda_id=p_sale and coalesce(dependente_id,0)=(patient->>'id')::bigint and customer_id=p_old;
    get diagnostics affected = row_count;
    if affected <> jsonb_array_length(patient->'orders') then raise exception 'Falha ao atualizar as OSs.'; end if;
    audit := audit || format(' OS %s: %s → %s.',patient->'orders',
      case when patient->>'id'='0' then 'titular' else 'dependente #'||(patient->>'id') end,
      case when dest=0 then 'titular' else 'dependente #'||dest end);
  end loop;

  perform 1 from financiamento_loja where venda_id=p_sale for update;
  perform 1 from financiamento_parcelas where financiamento_id in
    (select id from financiamento_loja where venda_id=p_sale) for update;
  update financiamento_loja set customer_id=p_new where venda_id=p_sale
    and store_id=p_store and tenant_id=sale.tenant_id and customer_id=p_old;
  update financiamento_parcelas set customer_id=p_new where financiamento_id in
    (select id from financiamento_loja where venda_id=p_sale)
    and store_id=p_store and tenant_id=sale.tenant_id and customer_id=p_old;
  if exists (
    select 1 from financiamento_loja f left join financiamento_parcelas i on i.financiamento_id=f.id
    where f.venda_id=p_sale and (f.customer_id is distinct from p_new or f.store_id is distinct from p_store
      or f.tenant_id is distinct from sale.tenant_id or (i.id is not null and
      (i.customer_id is distinct from p_new or i.store_id is distinct from p_store or i.tenant_id is distinct from sale.tenant_id)))
  ) then raise exception 'Confira os vínculos do carnê e das parcelas antes de transferir.'; end if;

  insert into cobranca_historico(tenant_id,store_id,customer_id,venda_id,tipo_contato,resumo_conversa,registrado_por_id)
    values(sale.tenant_id,p_store,p_new,p_sale,'Auditoria',
      format('Venda #%s transferida do cliente #%s para #%s por %s (#%s).%s Motivo: %s',
        p_sale,p_old,p_new,seller,p_employee,audit,coalesce(nullif(trim(p_reason),''),'não informado')),p_user);
  if not found then raise exception 'Falha ao registrar a transferência.'; end if;
  return jsonb_build_object('success',true);
end $$;

revoke all on function public.transfer_sale_holder(uuid,bigint,bigint,bigint,bigint,bigint,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.transfer_sale_holder(uuid,bigint,bigint,bigint,bigint,bigint,text,jsonb,text) to service_role;
