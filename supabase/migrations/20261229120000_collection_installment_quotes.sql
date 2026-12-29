begin;

create or replace function public.quote_collection_installments(
  p_store bigint, p_ids bigint[], p_day date
) returns table (installment_id bigint, charges jsonb)
language sql stable security invoker set search_path = public as $$
  select p.id::bigint, public.quote_installment_late_charges(p_store, p.id, p_day)
  from public.financiamento_parcelas p
  where p.store_id = p_store and p.id = any(p_ids)
    and p.status = 'Pendente' and p.data_vencimento < p_day
$$;

revoke all on function public.quote_collection_installments(bigint,bigint[],date) from public, anon, authenticated;
grant execute on function public.quote_collection_installments(bigint,bigint[],date) to service_role;
notify pgrst, 'reload schema';
commit;
