create or replace function public.snapshot_sale_collection_policies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sale_collection_policies(venda_id,employee_id,seller_rate,total_rate,received_rate,profit_rate)
  select new.id, e.id, coalesce(e.comm_rate_guaranteed,0), coalesce(e.comm_rate_store_total,0),
    coalesce(e.comm_rate_received,0), coalesce(e.comm_rate_profit,0)
  from public.employees e where e.store_id=new.store_id and e.tenant_id=new.tenant_id
    and e.is_active and e.commission_on_collection;
  return new;
end $$;
