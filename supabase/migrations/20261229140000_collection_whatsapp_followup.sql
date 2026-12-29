begin;
-- Retornos existentes continuam exclusivamente internos.
alter table public.cobranca_historico
  add column whatsapp_status text check (whatsapp_status in ('scheduled','sending','sent','cancelled','failed')),
  add column whatsapp_phone text,
  add column whatsapp_installments bigint[],
  add column whatsapp_outbound_id bigint;
create index cobranca_whatsapp_pending on public.cobranca_historico(proxima_acao,id)
  where whatsapp_status='scheduled';

create function public.guard_collection_whatsapp() returns trigger
language plpgsql set search_path=public as $$
begin
  if current_user in ('anon','authenticated') and
    (new.whatsapp_status is not null or (tg_op='UPDATE' and old.whatsapp_status is not null))
  then raise exception 'Agendamento restrito ao servidor'; end if;
  if new.whatsapp_status='scheduled' and new.proxima_acao is null then
    new.whatsapp_status := 'cancelled';
  end if;
  return new;
end $$;
create trigger guard_collection_whatsapp before insert or update on public.cobranca_historico
for each row execute function public.guard_collection_whatsapp();

-- Uma leitura consistente de titular, parcelas e encargos no dia do envio.
create function public.collection_whatsapp_quote(p_store bigint, p_tenant uuid,
  p_customer bigint, p_sale bigint, p_ids bigint[]) returns jsonb
language sql stable security invoker set search_path=public as $$
  with clock as (select (now() at time zone 'America/Sao_Paulo')::date as today),
  items as materialized (
    select p.id,p.data_vencimento, public.quote_installment_late_charges(p_store,p.id,today) q,
      coalesce(p.valor_parcela,0)+coalesce(p.valor_transferido_entrada,0)-coalesce(p.valor_pago,0)
        -coalesce(p.valor_transferido_saida,0)-coalesce(p.valor_renegociado_saida,0) principal
    from public.financiamento_parcelas p
    join public.financiamento_loja f on f.id=p.financiamento_id and f.store_id=p_store and f.tenant_id=p_tenant
    join public.vendas v on v.id=f.venda_id and v.store_id=p_store and v.tenant_id=p_tenant
    cross join clock
    where p.store_id=p_store and p.tenant_id=p_tenant and p.customer_id=p_customer
      and f.customer_id=p_customer and p.status='Pendente' and p.data_vencimento<today
      and v.status not in ('Cancelada','Devolvida')
      and (p_sale is null or v.id=p_sale) and (p_ids is null or p.id=any(p_ids))
  )
  select jsonb_build_object('name',c.full_name,'phone',c.fone_movel,'day',today,
    'items',(select jsonb_agg(jsonb_build_object('id',id,'due',data_vencimento,
      'balance',coalesce((q->>'balance')::numeric,principal),'fine',coalesce((q->>'fine')::numeric,0),
      'interest',coalesce((q->>'interest')::numeric,0)) order by data_vencimento,id)
      from items where coalesce((q->>'balance')::numeric,principal)>0))
  from public.customers c cross join clock where c.id=p_customer and c.store_id=p_store
    and c.tenant_id=p_tenant and coalesce(c.cobranca_status,'Normal') not in ('Perdido','Externa')
$$;
revoke all on function public.collection_whatsapp_quote(bigint,uuid,bigint,bigint,bigint[]) from public, anon, authenticated;
grant execute on function public.collection_whatsapp_quote(bigint,uuid,bigint,bigint,bigint[]) to service_role;
notify pgrst,'reload schema';
commit;
