alter table public.employees add column commission_on_collection boolean not null default false;

-- As taxas da carteira acompanham a venda, inclusive após mudanças na equipe.
create table public.sale_collection_policies (
  id bigint generated always as identity primary key,
  venda_id bigint not null references public.vendas(id) on delete cascade,
  employee_id bigint not null references public.employees(id),
  seller_rate numeric not null,
  total_rate numeric not null,
  received_rate numeric not null,
  profit_rate numeric not null,
  unique (venda_id, employee_id)
);
alter table public.sale_collection_policies enable row level security;
revoke all on public.sale_collection_policies from public, anon, authenticated;
grant select on public.sale_collection_policies to service_role;

create function public.snapshot_sale_collection_policies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sale_collection_policies(venda_id,employee_id,seller_rate,total_rate,received_rate,profit_rate)
  select new.id, e.id, coalesce(e.comm_rate_store_credit,0), coalesce(e.comm_rate_store_total,0),
    coalesce(e.comm_rate_received,0), coalesce(e.comm_rate_profit,0)
  from public.employees e where e.store_id=new.store_id and e.tenant_id=new.tenant_id
    and e.is_active and e.commission_on_collection;
  return new;
end $$;
create trigger snapshot_sale_collection_policies after insert on public.vendas
for each row when (new.is_historical_import is not true) execute function public.snapshot_sale_collection_policies();

alter table public.commissions
  add column collection_operation_id bigint references public.installment_receipt_operations(id),
  add column collection_principal numeric;
create unique index commissions_collection_employee on public.commissions(collection_operation_id, employee_id);

create function public.record_collection_commissions(op public.installment_receipt_operations) returns void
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
  select op.tenant_id,op.store_id,employee_id,sale.id,'individual',amount,'Pendente',
    case when sale.status='Fechada' then 'final' else 'provisional' end,
    (op.received_on + time '12:00') at time zone 'America/Sao_Paulo',op.id,principal
  from (
    select employee_id, round(principal / 100 * (
      case when employee_id=sale.employee_id then seller_rate else 0 end + total_rate + received_rate +
      profit_rate * coalesce(greatest(0,sale.valor_final-cost)/nullif(sale.valor_final,0),0)
    ),2) amount from public.sale_collection_policies where venda_id=sale.id
  ) earned where amount>0
  on conflict (collection_operation_id,employee_id) do update set
    commission_stage=excluded.commission_stage, status='Pendente', reversal_reason=null
    where commissions.status in ('Pendente','Cancelado');
end $$;

create function public.sync_collection_commission_receipt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.state='reversed' then
    update public.commissions set status=case when status='Pago' then status else 'Estornado' end,
      reversal_reason='Recebimento estornado' where collection_operation_id=new.id;
  else
    perform public.record_collection_commissions(new);
  end if;
  return new;
end $$;
create trigger sync_collection_commission_receipt after insert or update of state on public.installment_receipt_operations
for each row when (new.state in ('completed','reversed')) execute function public.sync_collection_commission_receipt();

create function public.finalize_collection_commissions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.sale_collection_policies where venda_id=new.id) then
    perform public.record_collection_commissions(op) from public.installment_receipt_operations op
      where op.venda_id=new.id and op.state='completed';
  end if;
  return new;
end $$;
create trigger finalize_collection_commissions after update of status on public.vendas
for each row when (new.status='Fechada' and old.status is distinct from new.status)
execute function public.finalize_collection_commissions();
revoke all on function public.snapshot_sale_collection_policies(), public.record_collection_commissions(public.installment_receipt_operations),
  public.sync_collection_commission_receipt(), public.finalize_collection_commissions() from public, authenticated, anon;
