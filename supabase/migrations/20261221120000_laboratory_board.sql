begin;
create table public.store_laboratories (
 id bigint generated always as identity primary key,
 store_id bigint not null references public.stores(id),
 name text not null check (length(trim(name)) between 1 and 100),
 active boolean not null default true,
 preference text check (preference in ('vs','multi')),
 unique(store_id,id)
);
create unique index lab_unique_name on public.store_laboratories(store_id,lower(trim(name)));
create unique index lab_preferred on public.store_laboratories(store_id,preference) where active;

alter table public.service_orders
 add column laboratorio_id bigint,
 add column lab_revision integer not null default 0,
 add constraint lab_same_store foreign key(store_id,laboratorio_id) references public.store_laboratories(store_id,id);
create index os_lab_store on public.service_orders(store_id,laboratorio_id);
create table public.lab_transfers (
 id bigint generated always as identity primary key,
 store_id bigint not null references public.stores(id),
 os_id bigint not null references public.service_orders(id) on delete cascade,
 origin text not null, destination text not null,
 moved_at timestamptz not null default clock_timestamp()
);
create index lab_history on public.lab_transfers(store_id,os_id,id);
alter table public.store_laboratories enable row level security;
alter table public.lab_transfers enable row level security;
revoke all on public.store_laboratories, public.lab_transfers from public,anon,authenticated;
grant select,insert,update on public.store_laboratories to service_role;
grant select on public.lab_transfers to service_role;

-- Serialize settings changes and retirement of the last active destination.
create function public.guard_lab_board() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare sid bigint; enabled boolean;
begin
 if tg_table_name='stores' then
   sid:=new.id;
   enabled:=new.settings->>'lab_board'='true';
 else
   sid:=old.store_id;
   select settings->>'lab_board'='true' into enabled from stores where id=sid for update;
 end if;
 if enabled and not exists(select from store_laboratories where store_id=sid and active) then
   raise exception 'Mantenha ao menos um laboratório ativo ou desligue o quadro.';
 end if;
 return new;
end $$;
create trigger lab_settings after update of settings on public.stores for each row execute function public.guard_lab_board();
create trigger lab_retire after update of active on public.store_laboratories for each row when (old.active and not new.active) execute function public.guard_lab_board();

create function public.guard_lab_assignment() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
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
   if enabled then raise exception 'Escolha um laboratório ativo.'; end if;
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
create trigger lab_assignment before insert or update of laboratorio_id,lab_nome,lab_revision on public.service_orders
 for each row execute function public.guard_lab_assignment();
revoke all on function public.guard_lab_assignment(), public.guard_lab_board() from public,anon,authenticated;
-- Only the server may submit a reviewed batch. Recheck names and revisions at write time.
create function public.link_legacy_laboratories(p_store bigint, p_tenant uuid, p_rows jsonb)
returns integer language plpgsql set search_path=public,pg_temp as $$
declare linked integer;
begin
 update service_orders os
 set laboratorio_id=l.id
 from jsonb_to_recordset(p_rows) as row_input(id bigint,revision integer,destination bigint)
 join store_laboratories l on l.store_id=p_store and l.id=row_input.destination and l.active
 where os.store_id=p_store and os.tenant_id=p_tenant and os.id=row_input.id
   and os.laboratorio_id is null and os.lab_revision=row_input.revision
   and lower(trim(os.lab_nome))=lower(trim(l.name))
   and os.lab_encerrada_em is null and os.dt_entregue_em is null
   and exists(select from vendas v where v.id=os.venda_id and v.status not in ('Cancelada','Devolvida'));
 get diagnostics linked = row_count;
 return linked;
end $$;
revoke all on function public.link_legacy_laboratories(bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.link_legacy_laboratories(bigint,uuid,jsonb) to service_role;
commit;
