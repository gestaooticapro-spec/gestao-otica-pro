import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

test('Expressa: pagamento recusado reverte venda e itens no PostgreSQL', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table stores (id bigint primary key, tenant_id uuid);
      create table profiles (id uuid primary key, tenant_id uuid, store_id bigint, role text);
      create table employees (id bigint primary key, store_id bigint, tenant_id uuid, is_active boolean);
      create table products (id bigint primary key, store_id bigint, tenant_id uuid);
      create table customers (id bigint generated always as identity primary key, store_id bigint, tenant_id uuid, full_name text);
      create table vendas (id bigint generated always as identity primary key, store_id bigint, tenant_id uuid,
        customer_id bigint, employee_id bigint, created_by_user_id uuid, status text, data_fechamento timestamptz,
        valor_total numeric, valor_final numeric, valor_restante numeric);
      create table venda_itens (tenant_id uuid, store_id bigint, venda_id bigint references vendas,
        item_tipo text, descricao text not null, quantidade integer, valor_unitario numeric, valor_total_item numeric, product_id bigint);
      create table pagamentos (id bigint generated always as identity primary key, tenant_id uuid, store_id bigint,
        venda_id bigint references vendas, created_by_user_id uuid, valor_pago numeric, forma_pagamento text
        check (forma_pagamento = 'Dinheiro'), parcelas integer, data_pagamento date, obs text);
      insert into stores values (1, '00000000-0000-0000-0000-000000000001');
      insert into profiles values ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 1, 'store_operator');
      insert into products values (7, 1, '00000000-0000-0000-0000-000000000001'), (8, 2, '00000000-0000-0000-0000-000000000003');
      insert into employees values (1, 1, '00000000-0000-0000-0000-000000000001', true);
    `)
    await db.exec(readFileSync(new URL('../supabase/migrations/20261203150000_atomic_express_sale_payment.sql', import.meta.url), 'utf8'))
    const create = (method, product = 7) => db.query(`select public.create_paid_express_sale(
      1, '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 1,
      '[{"description":"Produto","originalId":${product},"price":100,"quantity":1}]', 100, $1, 1, '2026-12-03', null, '00000000-0000-0000-0000-000000000004'
    ) as receipt`, [method])
    await assert.rejects(create('Dinheiro', 8), /produto fora da loja/)
    await assert.rejects(create('Recusado'), /pagamentos_forma_pagamento_check/)
    for (const table of ['customers', 'vendas', 'venda_itens', 'pagamentos']) {
      assert.equal(Number((await db.query(`select count(*) from ${table}`)).rows[0].count), 0)
    }
    const { receipt } = (await create('Dinheiro')).rows[0]
    assert.ok(receipt.sale_id && receipt.payment_id)
    const replay = (await create('Dinheiro')).rows[0].receipt
    assert.deepEqual(replay, { ...receipt, replayed: true })
    await assert.rejects(create('Dinheiro', 8), /outros dados/)
    assert.deepEqual((await db.query(`select v.status, v.valor_restante, p.valor_pago from vendas v
      join pagamentos p on p.venda_id = v.id join venda_itens i on i.venda_id = v.id`)).rows,
    [{ status: 'Fechada', valor_restante: '0', valor_pago: '100.00' }])
  } finally {
    await db.close()
  }
})
