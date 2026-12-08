begin;
alter table public.financiamento_loja
  add column late_fine_rate numeric(5,2) check (late_fine_rate between 0 and 2),
  add column late_monthly_rate numeric(5,2) check (late_monthly_rate between 0 and 1);

create function public.snapshot_installment_late_rates() returns trigger
language plpgsql set search_path = public as $$
declare rates jsonb;
begin
  if tg_op = 'UPDATE' then
    new.late_fine_rate := old.late_fine_rate;
    new.late_monthly_rate := old.late_monthly_rate;
  else
    select settings->'installment_late_rates' into rates from stores where id = new.store_id;
    new.late_fine_rate := (rates->>'fine')::numeric;
    new.late_monthly_rate := (rates->>'monthly')::numeric;
  end if;
  return new;
end $$;
create trigger snapshot_late_rates before insert or update of late_fine_rate, late_monthly_rate
on public.financiamento_loja for each row execute function public.snapshot_installment_late_rates();

alter table public.installment_receipt_operations
  add column late_fine numeric(14,2),
  add column late_interest numeric(14,2),
  add column late_discount numeric(14,2);

create function public.quote_installment_late_charges(p_store bigint, p_installment bigint, p_day date)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  p financiamento_parcelas%rowtype;
  f financiamento_loja%rowtype;
  last_day date;
  balance numeric;
  fine numeric := 0;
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
    if last_day is null then fine := round(balance * coalesce(f.late_fine_rate,0) / 100,2); end if;
    interest := round(balance * coalesce(f.late_monthly_rate,0) * (p_day - greatest(last_day,p.data_vencimento)) / 3000,2);
  end if;
  return jsonb_build_object('fine',fine,'interest',interest,'balance',balance);
end $$;
revoke all on function public.quote_installment_late_charges(bigint,bigint,date) from public, anon, authenticated;
grant execute on function public.quote_installment_late_charges(bigint,bigint,date) to service_role;

create function public.record_installment_late_charges() returns trigger
language plpgsql set search_path = public as $$
declare quote jsonb;
begin
  quote := quote_installment_late_charges(new.store_id,new.origin_installment_id,new.received_on);
  if quote is not null then
    new.late_fine := (quote->>'fine')::numeric;
    new.late_interest := (quote->>'interest')::numeric;
    new.late_discount := new.late_fine + new.late_interest - new.interest_amount;
    if new.late_discount < 0 then raise exception 'Encargos acima do valor contratado. Atualize a parcela.'; end if;
  end if;
  return new;
end $$;
create trigger record_late_charges before insert on public.installment_receipt_operations
for each row execute function public.record_installment_late_charges();

create function public.check_pix_installment_late_charges() returns trigger
language plpgsql set search_path = public as $$
declare quote jsonb;
begin
  quote := quote_installment_late_charges(new.store_id,new.installment_id,
    (now() at time zone 'America/Sao_Paulo')::date);
  if new.interest_amount > (quote->>'fine')::numeric + (quote->>'interest')::numeric then
    raise exception 'Encargos do Pix acima do valor contratado. Atualize a parcela.';
  end if;
  return new;
end $$;
create trigger check_pix_late_charges before insert on public.pix_installment_charges
for each row execute function public.check_pix_installment_late_charges();
commit;
