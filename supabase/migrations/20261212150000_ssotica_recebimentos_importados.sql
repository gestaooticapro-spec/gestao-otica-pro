-- Espelho somente para consulta. Não gera pagamentos nem movimenta caixa.
create table if not exists public.ssotica_recebimentos_importados (
  tenant_id uuid not null,
  store_id bigint not null,
  venda_id bigint not null,
  financiamento_id bigint not null,
  parcela_id bigint not null,
  titulo_origem text not null,
  valor_original numeric not null,
  recebido numeric not null,
  recebido_em date not null,
  forma text,
  desconto numeric not null,
  acrescimo numeric not null,
  multa numeric not null,
  juros numeric not null,
  check (recebido = valor_original - desconto + acrescimo + multa + juros)
);
create unique index if not exists ssotica_recebimentos_parcela
  on public.ssotica_recebimentos_importados(parcela_id);
create unique index if not exists ssotica_recebimentos_titulo
  on public.ssotica_recebimentos_importados(store_id, titulo_origem);
create index if not exists ssotica_recebimentos_venda
  on public.ssotica_recebimentos_importados(tenant_id, store_id, venda_id, financiamento_id);
alter table public.ssotica_recebimentos_importados enable row level security;
revoke all on public.ssotica_recebimentos_importados from public, anon, authenticated, service_role;
grant select on public.ssotica_recebimentos_importados to service_role;
