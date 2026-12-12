-- Composição original para consulta, independente de pagamentos e baixas.
create table public.ssotica_composicao_venda (
  tenant_id uuid not null,
  store_id bigint not null,
  lote uuid not null,
  origem text not null,
  venda_id bigint primary key references public.vendas(id) on delete cascade,
  meio text not null,
  valor numeric(14,2) not null check (valor > 0),
  entrada boolean not null,
  carne numeric(14,2) not null check (carne > 0),
  unique (tenant_id, store_id, lote, origem)
);
alter table public.ssotica_composicao_venda enable row level security;
revoke all on public.ssotica_composicao_venda from public, anon, authenticated, service_role;
grant select on public.ssotica_composicao_venda to service_role;
