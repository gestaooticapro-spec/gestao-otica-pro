-- Espelho de entradas do extrato original. Não gera movimento financeiro.
create table public.ssotica_entradas_conferidas (
  tenant_id uuid not null references public.tenants(id),
  store_id bigint not null references public.stores(id),
  venda_id bigint not null references public.vendas(id),
  lote uuid not null,
  origem text not null,
  forma text not null,
  recebido numeric(14,2) not null check (recebido > 0),
  recebido_em date not null,
  arquivo_sha256 text not null,
  linha integer not null check (linha > 1),
  primary key (store_id, arquivo_sha256, linha),
  unique (tenant_id, store_id, lote, origem, forma)
);
alter table public.ssotica_entradas_conferidas enable row level security;
revoke all on public.ssotica_entradas_conferidas from public, anon, authenticated, service_role;
grant select on public.ssotica_entradas_conferidas to service_role;
