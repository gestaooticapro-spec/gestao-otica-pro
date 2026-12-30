begin;

-- Não regrava vendas existentes. Mantém a mesma regra de fiscal-item-values.ts.
create or replace function public.sale_item_values_match(
    qty integer, unit_price numeric, line_total numeric, details jsonb, source_system text
) returns boolean language plpgsql immutable set search_path = pg_catalog as $$
declare
    line jsonb := details->'linha_origem';
    shift_by integer;
    extra numeric;
    discount numeric;
begin
    if qty is null or qty <= 0 or unit_price is null or unit_price < 0 or line_total is null
       or line_total < 0 or unit_price = 'NaN'::numeric or line_total = 'NaN'::numeric then
        return false;
    end if;
    if unit_price * qty = line_total then return true; end if;
    -- Rateio com preço unitário arredondado para as duas casas da coluna.
    if qty > 1 and details->>'original_price' is not null and round(line_total / qty, 2) = unit_price then
        return true;
    end if;
    if source_system is distinct from 'ssotica' or jsonb_typeof(line) is distinct from 'array' then
        return false;
    end if;
    foreach shift_by in array array[0,4] loop
        if (line->>(19+shift_by))::numeric = qty and (line->>(22+shift_by))::numeric = unit_price then
            extra := coalesce((line->>(24+shift_by))::numeric,0);
            discount := coalesce((line->>(25+shift_by))::numeric,0);
            if extra >= 0 and discount <= 0 and extra = round(extra,2) and discount = round(discount,2)
               and unit_price * qty + extra + discount = line_total
               and ((line->>(27+shift_by))::numeric = line_total or
                    (line->(27+shift_by) = 'null'::jsonb and line_total = 0)) then
                return true;
            end if;
        end if;
    end loop;
    return false;
exception when invalid_text_representation or numeric_value_out_of_range then
    return false;
end;
$$;

create or replace function public.guard_sale_item_values()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
    bad_item bigint;
    sale public.vendas%rowtype;
begin
    if tg_table_name = 'vendas' then
        if new.status is distinct from 'Fechada' or old.status = 'Fechada' then return new; end if;
        select i.id into bad_item from public.venda_itens i
        where i.venda_id = new.id and not public.sale_item_values_match(
            i.quantidade, i.valor_unitario, i.valor_total_item, i.detalhes_avulsos::jsonb, new.import_source_system)
        order by i.id limit 1;
    else
        -- Expressa insere o cabeçalho fechado antes dos itens na mesma transação.
        -- Serializa alterações concorrentes de itens com o fechamento da venda.
        select * into sale from public.vendas where id = new.venda_id for update;
        if sale.status = 'Fechada' and not public.sale_item_values_match(
            new.quantidade, new.valor_unitario, new.valor_total_item, new.detalhes_avulsos::jsonb, sale.import_source_system)
        then bad_item := new.id; end if;
    end if;
    if bad_item is not null then
        raise exception 'Item %: quantidade, valor unitário e total não conferem. Revise o item antes de finalizar.', bad_item;
    end if;
    return new;
end;
$$;
revoke all on function public.guard_sale_item_values() from public, anon, authenticated;
revoke all on function public.sale_item_values_match(integer,numeric,numeric,jsonb,text) from public, anon, authenticated;

drop trigger if exists guard_sale_item_values on public.vendas;
create trigger guard_sale_item_values before update of status on public.vendas
for each row execute function public.guard_sale_item_values();

drop trigger if exists guard_closed_sale_item_values on public.venda_itens;
create trigger guard_closed_sale_item_values before insert or update of
    quantidade, valor_unitario, valor_total_item, venda_id, detalhes_avulsos on public.venda_itens
for each row execute function public.guard_sale_item_values();

commit;
