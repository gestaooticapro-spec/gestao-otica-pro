create table public.ssotica_historico (
  store_id bigint not null references public.stores(id),
  tenant_id uuid not null references public.tenants(id),
  tipo text not null check (tipo in ('Parcela','Venda','Cancelamento')),
  chave text not null,
  venda_origem text,
  customer_id bigint references public.customers(id),
  situacao text not null,
  vencimento date,
  baixa date,
  valor numeric,
  recebido numeric,
  meio text,
  itens jsonb not null default '[]'::jsonb,
  observacao text,
  primary key (store_id,tipo,chave)
);
create index ssotica_historico_cliente on public.ssotica_historico(store_id,customer_id);
create index ssotica_historico_venda on public.ssotica_historico(store_id,venda_origem);
alter table public.ssotica_historico enable row level security;
revoke all on public.ssotica_historico from public, anon, authenticated;
grant select on public.ssotica_historico to service_role;
