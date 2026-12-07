import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'
import {
  clearStoredExpressAttemptRef,
  readAllStoredExpressAttemptRefs,
  readStoredExpressAttemptRef,
  removeStoredExpressAttemptRef,
  writeStoredExpressAttemptRef,
} from '../src/lib/express-attempt-storage.ts'
import {
  normalizeExpressCarneBody,
  normalizeExpressDirectBody,
  normalizeExpressPixBody,
} from '../src/lib/express-attempt-body.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const TENANT_A = '10000000-0000-4000-8000-000000000001'
const USER_1 = '00000000-0000-4000-8000-000000000011'
const USER_2 = '00000000-0000-4000-8000-000000000012'
const KEY_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const KEY_2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const KEY_3 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'
const KEY_CARNE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4'
const KEY_LEGACY_OLD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa98'
const KEY_LEGACY_NEW = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99'

async function setupExpressDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table tenants (id uuid primary key, name text);
    create table stores (id bigint primary key, tenant_id uuid references tenants(id), name text);
    create table profiles (id uuid primary key, tenant_id uuid, store_id bigint, role text);
    create table employees (id bigint primary key, store_id bigint, tenant_id uuid, full_name text, is_active boolean default true);
    create table products (id bigint primary key, store_id bigint, tenant_id uuid);
    create table customers (id bigint generated always as identity primary key, store_id bigint, tenant_id uuid, full_name text);
    create table vendas (
      id bigint generated always as identity primary key,
      tenant_id uuid not null,
      store_id bigint not null,
      customer_id bigint,
      employee_id bigint,
      created_by_user_id uuid,
      status text default 'Em Aberto',
      is_historical_import boolean default false,
      data_fechamento timestamptz,
      valor_total numeric(14,2) default 0,
      valor_desconto numeric(14,2) default 0,
      valor_final numeric(14,2) default 0,
      valor_restante numeric(14,2) default 0,
      financiamento_id bigint,
      created_at timestamptz default now()
    );
    create table venda_itens (
      id bigint generated always as identity primary key,
      tenant_id uuid,
      store_id bigint,
      venda_id bigint references vendas(id) on delete cascade,
      item_tipo text,
      descricao text not null,
      quantidade integer,
      valor_unitario numeric(14,2),
      valor_total_item numeric(14,2),
      product_id bigint
    );
    create table pagamentos (
      id bigint generated always as identity primary key,
      tenant_id uuid,
      store_id bigint,
      venda_id bigint references vendas(id) on delete cascade,
      customer_id bigint,
      employee_id bigint,
      created_by_user_id uuid,
      valor_pago numeric(14,2),
      forma_pagamento text,
      parcelas integer default 1,
      data_pagamento date,
      obs text,
      parcela_id bigint,
      receipt_operation_id bigint,
      created_at timestamptz default now()
    );
    create table financiamento_loja (
      id bigint generated always as identity primary key,
      tenant_id uuid,
      store_id bigint,
      venda_id bigint references vendas(id) on delete cascade,
      customer_id bigint,
      valor_total_financiado numeric(14,2) default 0
    );
    create table pix_sale_charges (
      id bigint generated always as identity primary key,
      tenant_id uuid, store_id bigint, venda_id bigint, status text, amount numeric(14,2)
    );
    create table pix_installment_charges (
      id bigint generated always as identity primary key,
      tenant_id uuid, store_id bigint, venda_id bigint, status text, amount numeric(14,2)
    );
    create table caixa_diario (
      id bigint generated always as identity primary key,
      tenant_id uuid, store_id bigint, status text, data_abertura timestamptz, data_fechamento timestamptz, saldo_final numeric(14,2)
    );

    insert into tenants values ('${TENANT_A}', 'Otica Teste');
    insert into stores values (1, '${TENANT_A}', 'Loja 1'), (2, '${TENANT_A}', 'Loja 2');
    insert into profiles values
      ('${USER_1}', '${TENANT_A}', 1, 'store_operator'),
      ('${USER_2}', '${TENANT_A}', 1, 'store_operator');
    insert into employees values (1, 1, '${TENANT_A}', 'Vendedor 1', true);
    insert into products values (7, 1, '${TENANT_A}');
    insert into customers (store_id, tenant_id, full_name) values (1, '${TENANT_A}', 'Cliente Carne');
  `)

  await db.exec(read('supabase/migrations/20261203150000_atomic_express_sale_payment.sql'))
  await db.exec(read('supabase/migrations/20261207100000_tenant_feature_settings.sql'))
  await db.exec(read('supabase/migrations/20261207110000_sales_indicated_by_and_events.sql'))
  await db.exec(read('supabase/migrations/20261207120000_express_sale_recovery_and_rpc_v2.sql'))
  return db
}

test('Expressa recovery protocol: Direct, Pix, Carne, missing-row closure, response loss, body discard & cross-account isolation', async () => {
  const db = await setupExpressDb()
  try {
    const items = [{ description: 'Armacao Solaris', originalId: 7, price: 250, quantity: 1, type: 'armacoes' }]

    // 0. Create a pre-activation legacy sale via 11-arg signature so we can test legacy replay after activation
    const legacySale = (await db.query(
      `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_LEGACY_OLD]
    )).rows[0].r
    assert.ok(legacySale.sale_id > 0)

    const bodyDirect = normalizeExpressDirectBody({
      employeeId: 1,
      items,
      amount: 250,
      method: 'Dinheiro',
      installments: 1,
      paidOn: '2026-12-07',
      indicatedBy: null,
    })

    // 1. Reserve direct attempt -> lost response replay -> query sees reserved state
    const res1 = (await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600) r`,
      [TENANT_A, USER_1, KEY_1, JSON.stringify(bodyDirect)]
    )).rows[0].r
    assert.equal(res1.outcome, 'reserved')
    assert.equal(res1.status, 'reserved')

    // Replaying reservation with divergent body throws ATTEMPT_BODY_CONFLICT
    const divergentBody = normalizeExpressDirectBody({
      employeeId: 1,
      items,
      amount: 300,
      method: 'Dinheiro',
      installments: 1,
      paidOn: '2026-12-07',
      indicatedBy: null,
    })
    await assert.rejects(
      db.query(
        `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600)`,
        [TENANT_A, USER_1, KEY_1, JSON.stringify(divergentBody)]
      ),
      /ATTEMPT_BODY_CONFLICT/
    )

    // Another account cannot see USER_1's attempt
    const otherLookup = (await db.query(
      `select get_express_sale_attempt($1, 1, $2, $3) r`,
      [TENANT_A, USER_2, KEY_1]
    )).rows[0].r
    assert.equal(otherLookup.found, false)

    // Closing WITHOUT force when active reservation exists returns reservation_found instead of destroying it
    const closeCheck = (await db.query(
      `select close_express_sale_attempt($1, 1, $2, $3, false, 'user_abort') r`,
      [TENANT_A, USER_1, KEY_1]
    )).rows[0].r
    assert.equal(closeCheck.outcome, 'reservation_found')

    // 2. Commit atomic direct sale v2 and verify body conflict rejection & idempotent replay
    await assert.rejects(
      db.query(
        `select create_paid_express_sale_v2(1, $1, $2, 1, $3::jsonb, 300, 'Dinheiro', 1, '2026-12-07', null, $4, null, null)`,
        [TENANT_A, USER_1, JSON.stringify(items), KEY_1]
      ),
      /ATTEMPT_BODY_CONFLICT/
    )

    const committed = (await db.query(
      `select create_paid_express_sale_v2(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4, null, null) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_1]
    )).rows[0].r
    assert.ok(committed.sale_id > 0 && committed.payment_id > 0)

    // Replay returns same sale without creating duplicate
    const replayedDirect = (await db.query(
      `select create_paid_express_sale_v2(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4, null, null) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_1]
    )).rows[0].r
    assert.equal(replayedDirect.replayed, true)
    assert.equal(replayedDirect.sale_id, committed.sale_id)

    // Subsequent close request returns already_committed with original sale
    const closeAfterCommit = (await db.query(
      `select close_express_sale_attempt($1, 1, $2, $3, true, 'late_close') r`,
      [TENANT_A, USER_1, KEY_1]
    )).rows[0].r
    assert.equal(closeAfterCommit.outcome, 'already_committed')
    assert.equal(closeAfterCommit.sale_id, committed.sale_id)

    // Even after purging expired body, minimal attempt row remains terminal and key CANNOT be reused for another sale!
    await db.query(`update express_sale_attempts set body_retain_until = now() - interval '1 hour' where attempt_key = $1`, [KEY_1])
    const purged = (await db.query(`select discard_expired_express_attempt_bodies(now()) c`)).rows[0].c
    assert.ok(purged >= 1)
    const rowAfterPurge = (await db.query(`select normalized_body, body_discarded_at, status, sale_id from express_sale_attempts where attempt_key = $1`, [KEY_1])).rows[0]
    assert.equal(rowAfterPurge.normalized_body, null)
    assert.ok(rowAfterPurge.body_discarded_at)
    assert.equal(rowAfterPurge.status, 'committed')

    const reserveAfterPurge = (await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600) r`,
      [TENANT_A, USER_1, KEY_1, JSON.stringify(bodyDirect)]
    )).rows[0].r
    assert.equal(reserveAfterPurge.outcome, 'committed')
    assert.equal(reserveAfterPurge.body_discarded, true)
    assert.equal(reserveAfterPurge.sale_id, committed.sale_id)

    // 3. "Encerrar tentativa" when NO row exists yet -> inserts minimal closed_no_sale and blocks late reserve
    const closedNoRow = (await db.query(
      `select close_express_sale_attempt($1, 1, $2, $3, false, 'reload_without_reserve') r`,
      [TENANT_A, USER_1, KEY_2]
    )).rows[0].r
    assert.equal(closedNoRow.outcome, 'closed_no_sale')

    // Closing again is idempotent (same outcome)
    const closedAgain = (await db.query(
      `select close_express_sale_attempt($1, 1, $2, $3, false, 'retry') r`,
      [TENANT_A, USER_1, KEY_2]
    )).rows[0].r
    assert.equal(closedAgain.outcome, 'closed_no_sale')

    // Late reserve with KEY_2 is rejected (ATTEMPT_TERMINAL)
    await assert.rejects(
      db.query(
        `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600)`,
        [TENANT_A, USER_1, KEY_2, JSON.stringify(bodyDirect)]
      ),
      /ATTEMPT_TERMINAL/
    )

    // 4. Activate indicated_by_enabled -> legacy 11-arg blocks NEW sales, preserves pre-existing authorized replay!
    await db.query(`update profiles set role = 'manager' where id = $1`, [USER_1])
    await db.query(`select update_tenant_feature_settings($1, $2, true, false)`, [TENANT_A, USER_1])
    await db.query(`update profiles set role = 'store_operator' where id = $1`, [USER_1])

    // Legacy 11-arg signature cannot create NEW sales once indicated_by_enabled = true
    await assert.rejects(
      db.query(
        `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4)`,
        [TENANT_A, USER_1, JSON.stringify(items), KEY_LEGACY_NEW]
      ),
      /INDICATED_BY_REQUIRED/
    )

    // Pre-existing legacy authorized replay still works after activation
    const legacyReplay = (await db.query(
      `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_LEGACY_OLD]
    )).rows[0].r
    assert.equal(legacyReplay.replayed, true)
    assert.equal(legacyReplay.sale_id, legacySale.sale_id)

    // 5. Pix & Carne atomic RPCs with indication
    const pixBody = normalizeExpressPixBody({
      employeeId: 1,
      items,
      amount: 250,
      indicatedBy: { status: 'informed', name: 'Indicacao Pix' },
    })
    await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'pix', 2, $4::jsonb, 600)`,
      [TENANT_A, USER_1, KEY_3, JSON.stringify(pixBody)]
    )
    const pixSaleRes = (await db.query(
      `select create_express_pix_sale_atomic(1, $1, $2, 1, $3::jsonb, 250, $4, 'informed', 'Indicacao Pix') r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_3]
    )).rows[0].r
    assert.ok(pixSaleRes.sale_id > 0)
    const pixRow = (await db.query(`select status, indicado_por_status, indicado_por from vendas where id = $1`, [pixSaleRes.sale_id])).rows[0]
    assert.equal(pixRow.status, 'Em Aberto')
    assert.equal(pixRow.indicado_por, 'Indicacao Pix')

    // Carnê path
    const carneBody = normalizeExpressCarneBody({
      employeeId: 1,
      customerId: 1,
      items,
      indicatedBy: { status: 'none_explicit', name: null },
    })
    await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'carne', 2, $4::jsonb, 600)`,
      [TENANT_A, USER_1, KEY_CARNE, JSON.stringify(carneBody)]
    )
    const carneSaleRes = (await db.query(
      `select create_express_carne_sale_atomic(1, $1, $2, 1, 1, $3::jsonb, $4, 'none_explicit', null) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_CARNE]
    )).rows[0].r
    assert.ok(carneSaleRes.sale_id > 0)
    const carneReplay = (await db.query(
      `select create_express_carne_sale_atomic(1, $1, $2, 1, 1, $3::jsonb, $4, 'none_explicit', null) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_CARNE]
    )).rows[0].r
    assert.equal(carneReplay.replayed, true)
    assert.equal(carneReplay.sale_id, carneSaleRes.sale_id)
    const carneRow = (await db.query(`select status, indicado_por_status, indicado_por from vendas where id = $1`, [carneSaleRes.sale_id])).rows[0]
    assert.equal(carneRow.status, 'Em Aberto')
    assert.equal(carneRow.indicado_por_status, 'none_explicit')
    assert.equal(carneRow.indicado_por, null)

    // 6. Seller vs PIN authorizer separation + CPF note canonicalization + non-throwing expired status + ACL hardening
    const KEY_EXPIRED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6'
    const KEY_AUTH = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7'
    const authBody = normalizeExpressDirectBody({
      employeeId: 1,
      items,
      amount: 250,
      method: 'Dinheiro',
      installments: 1,
      paidOn: '2026-12-07',
      note: '12345678900',
      indicatedBy: { status: 'none_explicit', name: null },
    })
    assert.equal(authBody.note, 'CPF Nota: 12345678900')
    await db.query(`insert into employees (id, store_id, tenant_id, full_name, is_active) values (2, 1, $1, 'Gerente Autorizador', true) on conflict (id) do nothing`, [TENANT_A])
    await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600)`,
      [TENANT_A, USER_1, KEY_AUTH, JSON.stringify(authBody)]
    )
    const diffAuthSale = (await db.query(
      `select create_paid_express_sale_v2(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', '12345678900', $4, 'none_explicit', null, 2) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_AUTH]
    )).rows[0].r
    assert.ok(diffAuthSale.sale_id > 0)
    const saleEmp = (await db.query(`select employee_id from vendas where id = $1`, [diffAuthSale.sale_id])).rows[0]
    const payEmp = (await db.query(`select employee_id, obs from pagamentos where id = $1`, [diffAuthSale.payment_id])).rows[0]
    assert.equal(Number(saleEmp.employee_id), 1)
    assert.equal(Number(payEmp.employee_id), 2)
    assert.equal(payEmp.obs, 'CPF Nota: 12345678900')

    await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600)`,
      [TENANT_A, USER_1, KEY_EXPIRED, JSON.stringify(authBody)]
    )
    await db.query(`update express_sale_attempts set expires_at = now() - interval '1 minute' where attempt_key = $1`, [KEY_EXPIRED])
    const expCommit = (await db.query(
      `select create_paid_express_sale_v2(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', '12345678900', $4, 'none_explicit', null, 2) r`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_EXPIRED]
    )).rows[0].r
    assert.equal(expCommit.outcome, 'expired')
    const expStatus = (await db.query(`select status from express_sale_attempts where attempt_key = $1`, [KEY_EXPIRED])).rows[0]
    assert.equal(expStatus.status, 'expired')

    // 7. Achado #7: get_express_sale_attempt returns sale_status for committed Pix sale
    const pixAttemptStatus = (await db.query(
      `select get_express_sale_attempt($1, 1, $2, $3) r`,
      [TENANT_A, USER_1, KEY_3]
    )).rows[0].r
    assert.equal(pixAttemptStatus.status, 'committed')
    assert.equal(pixAttemptStatus.sale_status, 'Em Aberto')

    // 8. Achado #8: reject modality replay mismatch on legacy request & reject discarding non-provisional Pix sale
    await assert.rejects(
      db.query(
        `select reserve_express_sale_attempt($1, 1, $2, $3, 'pix', 2, $4::jsonb, 600)`,
        [TENANT_A, USER_1, KEY_LEGACY_OLD, JSON.stringify(pixBody)]
      ),
      /ATTEMPT_MODALITY_MISMATCH/
    )
    const nonProvSale = (await db.query(`
      insert into vendas (tenant_id, store_id, employee_id, created_by_user_id, status, valor_total, valor_final, valor_restante, indicado_por_status)
      values ($1, 1, 1, $2, 'Em Aberto', 100, 100, 100, 'none_explicit')
      returning id
    `, [TENANT_A, USER_1])).rows[0]
    const fakeCharge = (await db.query(`
      insert into pix_sale_charges (tenant_id, store_id, venda_id, status, amount)
      values ($1, 1, $2, 'CANCELLED', 100)
      returning id
    `, [TENANT_A, nonProvSale.id])).rows[0]
    await assert.rejects(
      db.query(
        `select discard_express_pix_sale_atomic(1, $1, $2, $3, $4)`,
        [TENANT_A, USER_1, nonProvSale.id, fakeCharge.id]
      ),
      /Apenas vendas expressas Pix provisorias podem ser descartadas/i
    )

    // 9. Achado #13: discard_expired_express_attempt_bodies expires abandoned reserved rows past expires_at
    const KEY_ABANDONED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8'
    await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 600)`,
      [TENANT_A, USER_1, KEY_ABANDONED, JSON.stringify(authBody)]
    )
    await db.query(
      `update express_sale_attempts set expires_at = now() - interval '2 minutes', body_retain_until = now() - interval '1 minute' where attempt_key = $1`,
      [KEY_ABANDONED]
    )
    const purgedAbandoned = (await db.query(`select discard_expired_express_attempt_bodies(now()) c`)).rows[0].c
    assert.ok(purgedAbandoned >= 1)
    const abandonedAfter = (await db.query(
      `select status, normalized_body, body_discarded_at from express_sale_attempts where attempt_key = $1`,
      [KEY_ABANDONED]
    )).rows[0]
    assert.equal(abandonedAfter.status, 'expired')
    assert.equal(abandonedAfter.normalized_body, null)
    assert.ok(abandonedAfter.body_discarded_at)

    // #8 (re-audit): legacy 11-arg create_paid_express_sale cannot hijack a committed v2 Pix or modified v2 direct key
    await assert.rejects(
      db.query(
        `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4)`,
        [TENANT_A, USER_1, JSON.stringify(items), KEY_3]
      ),
      /ATTEMPT_MODALITY_MISMATCH/
    )
    await assert.rejects(
      db.query(
        `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 999, 'Dinheiro', 1, '2026-12-07', '12345678900', $4)`,
        [TENANT_A, USER_1, JSON.stringify(items), KEY_AUTH]
      ),
      /ATTEMPT_BODY_CONFLICT/
    )

    const acl = (await db.query(`
      select
        has_function_privilege('anon', 'assert_express_store_user_access(uuid, bigint, uuid)', 'EXECUTE') as anon_acc,
        has_function_privilege('authenticated', 'lock_express_sale_attempt(uuid, bigint, uuid, uuid)', 'EXECUTE') as auth_lock,
        has_function_privilege('anon', 'lock_express_user_scope(uuid, bigint, uuid)', 'EXECUTE') as anon_scope,
        has_function_privilege('authenticated', 'lock_express_user_scope(uuid, bigint, uuid)', 'EXECUTE') as auth_scope
    `)).rows[0]
    assert.equal(acl.anon_acc, false)
    assert.equal(acl.auth_lock, false)
    assert.equal(acl.anon_scope, false)
    assert.equal(acl.auth_scope, false)

    // #7 (DB single-active-reservation lock): two different keys cannot stay reserved simultaneously for same (tenant, store, user)
    const KEY_SCOPE_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa81'
    const KEY_SCOPE_B = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa82'
    const resScopeA = (await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 120) res`,
      [TENANT_A, USER_1, KEY_SCOPE_A, JSON.stringify(bodyDirect)]
    )).rows[0].res
    assert.equal(resScopeA.outcome, 'reserved')

    await assert.rejects(
      db.query(
        `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 120)`,
        [TENANT_A, USER_1, KEY_SCOPE_B, JSON.stringify(bodyDirect)]
      ),
      /ACTIVE_ATTEMPT_EXISTS/
    )

    // Distinct account USER_2 in the same store can reserve independently without blocking USER_1
    const KEY_SCOPE_USER2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa83'
    const resUser2 = (await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 120) res`,
      [TENANT_A, USER_2, KEY_SCOPE_USER2, JSON.stringify(bodyDirect)]
    )).rows[0].res
    assert.equal(resUser2.outcome, 'reserved')

    // Expired first reservation auto-expires on reserve_express_sale_attempt so second key can reserve cleanly
    await db.query(
      `update express_sale_attempts set expires_at = clock_timestamp() - interval '1 minute' where attempt_key = $1`,
      [KEY_SCOPE_A]
    )
    const resScopeB = (await db.query(
      `select reserve_express_sale_attempt($1, 1, $2, $3, 'direct', 2, $4::jsonb, 120) res`,
      [TENANT_A, USER_1, KEY_SCOPE_B, JSON.stringify(bodyDirect)]
    )).rows[0].res
    assert.equal(resScopeB.outcome, 'reserved')
    const expiredAStatus = (await db.query(`select status from express_sale_attempts where attempt_key = $1`, [KEY_SCOPE_A])).rows[0].status
    assert.equal(expiredAStatus, 'expired')

    // #7: legacy 11-arg create_paid_express_sale cannot bypass active v2 reservation, and auto-expires stale ones
    await db.query(`update tenant_feature_settings set indicated_by_enabled = false, daily_closing_email_enabled = false where tenant_id = $1`, [TENANT_A])
    const KEY_LEGACY_CONFLICT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa84'
    await assert.rejects(
      db.query(
        `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4)`,
        [TENANT_A, USER_1, JSON.stringify(items), KEY_LEGACY_CONFLICT]
      ),
      /ACTIVE_ATTEMPT_EXISTS/
    )

    const statusDuringReserve = (await db.query(
      `select get_express_sale_attempt($1, 1, $2, $3) res`,
      [TENANT_A, USER_1, KEY_SCOPE_B]
    )).rows[0].res
    assert.equal(statusDuringReserve.status, 'reserved')

    await db.query(
      `update express_sale_attempts set expires_at = clock_timestamp() - interval '1 minute' where attempt_key = $1`,
      [KEY_SCOPE_B]
    )
    const legacyAfterExpire = (await db.query(
      `select create_paid_express_sale(1, $1, $2, 1, $3::jsonb, 250, 'Dinheiro', 1, '2026-12-07', null, $4) res`,
      [TENANT_A, USER_1, JSON.stringify(items), KEY_LEGACY_CONFLICT]
    )).rows[0].res
    assert.ok(legacyAfterExpire.sale_id)
    const expiredBStatus = (await db.query(`select status from express_sale_attempts where attempt_key = $1`, [KEY_SCOPE_B])).rows[0].status
    assert.equal(expiredBStatus, 'expired')

    const purgedCount = (await db.query(`select discard_expired_express_attempt_bodies(clock_timestamp() + interval '40 days') cnt`)).rows[0].cnt
    assert.ok(Number(purgedCount) >= 1)

    await db.query(`select close_express_sale_attempt($1, 1, $2, $3, true, 'cleanup')`, [TENANT_A, USER_2, KEY_SCOPE_USER2])
  } finally {
    await db.close()
  }
})

test('Browser minimal storage scopes by (storeId, userId) and stores zero PIN/token/sale fields', () => {
  const map = new Map()
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  }

  writeStoredExpressAttemptRef(
    { attemptKey: KEY_1, storeId: 1, userId: USER_1, modality: 'direct', createdAt: '2026-12-07T10:00:00Z' },
    storage
  )

  // Account USER_1 in Store 1 reads KEY_1
  assert.equal(readStoredExpressAttemptRef(1, storage, USER_1)?.attemptKey, KEY_1)
  // Different account USER_2 in Store 1 sees null!
  assert.equal(readStoredExpressAttemptRef(1, storage, USER_2), null)
  // Store 2 sees null!
  assert.equal(readStoredExpressAttemptRef(2, storage, USER_1), null)

  // Ensure zero sensitive fields leaked in JSON
  const rawStored = Array.from(map.values())[0]
  assert.equal(/pin|token|cpf|valor|price|items/i.test(rawStored), false)

  // Multi-tab concurrent attempts for same (storeId, userId) preserve sibling keys on single-key removal (Achado #7)
  writeStoredExpressAttemptRef(
    { attemptKey: KEY_2, storeId: 1, userId: USER_1, modality: 'pix', createdAt: '2026-12-07T10:05:00Z' },
    storage
  )
  assert.deepEqual(
    readAllStoredExpressAttemptRefs(1, storage, USER_1).map((x) => x.attemptKey),
    [KEY_2, KEY_1]
  )
  removeStoredExpressAttemptRef(1, KEY_2, storage, USER_1)
  assert.deepEqual(
    readAllStoredExpressAttemptRefs(1, storage, USER_1).map((x) => x.attemptKey),
    [KEY_1]
  )

  clearStoredExpressAttemptRef(1, storage, USER_1)
  assert.equal(readStoredExpressAttemptRef(1, storage, USER_1), null)

  // #7 (re-audit): standard enumerable Storage (per-item keys) preserves interleaved cross-tab writes on remove
  const enumMap = new Map()
  let interleavedDone = false
  const enumStorage = {
    get length() {
      return enumMap.size
    },
    key: (idx) => Array.from(enumMap.keys())[idx] ?? null,
    getItem: (k) => (enumMap.has(k) ? enumMap.get(k) : null),
    setItem: (k, v) => enumMap.set(k, v),
    removeItem: (k) => {
      enumMap.delete(k)
      if (!interleavedDone && k.includes(KEY_1)) {
        interleavedDone = true
        writeStoredExpressAttemptRef(
          { attemptKey: KEY_2, storeId: 1, userId: USER_1, modality: 'pix', createdAt: '2026-12-07T10:06:00Z' },
          enumStorage
        )
      }
    },
  }
  writeStoredExpressAttemptRef(
    { attemptKey: KEY_1, storeId: 1, userId: USER_1, modality: 'direct', createdAt: '2026-12-07T10:00:00Z' },
    enumStorage
  )
  removeStoredExpressAttemptRef(1, KEY_1, enumStorage, USER_1)
  assert.deepEqual(
    readAllStoredExpressAttemptRefs(1, enumStorage, USER_1).map((x) => x.attemptKey),
    [KEY_2]
  )
})

test('Achado #7: discard_expired_express_attempt_bodies adquire locks em ordem global unica sem inversao entre duas execucoes', async () => {
  const db = await setupExpressDb()
  try {
    await db.exec(`
      create table lock_trace (
        seq integer generated always as identity primary key,
        kind text not null,
        user_id uuid not null,
        attempt_key uuid
      );

      create or replace function public.lock_express_user_scope(
        p_tenant_id uuid,
        p_store_id bigint,
        p_user_id uuid
      ) returns void language plpgsql as $$
      begin
        insert into public.lock_trace (kind, user_id, attempt_key) values ('scope', p_user_id, null);
        perform pg_advisory_xact_lock(
          hashtextextended(concat_ws(':', 'express_user_scope', p_tenant_id::text, p_store_id::text, p_user_id::text), 0)
        );
      end;
      $$;

      create or replace function public.lock_express_sale_attempt(
        p_tenant_id uuid,
        p_store_id bigint,
        p_user_id uuid,
        p_attempt_key uuid
      ) returns void language plpgsql as $$
      begin
        insert into public.lock_trace (kind, user_id, attempt_key) values ('attempt', p_user_id, p_attempt_key);
        perform pg_advisory_xact_lock(
          hashtextextended(concat_ws(':', 'express_attempt', p_tenant_id::text, p_store_id::text, p_user_id::text, p_attempt_key::text), 0)
        );
      end;
      $$;
    `)

    const K_EARLY = '00000000-0000-4000-8000-000000000101' // USER_2, expired (purge at 09:00Z)
    const K_MID   = '00000000-0000-4000-8000-000000000202' // USER_1, reserved (expires at 10:00Z)
    const K_BOTH  = '00000000-0000-4000-8000-000000000303' // USER_2, reserved (expires 08:00Z, purge 09:45Z)

    await db.query(
      `insert into express_sale_attempts (
         tenant_id, store_id, user_id, attempt_key, modality, payload_version,
         normalized_body, body_hash, status, reserved_at, expires_at, body_retain_until, created_at, updated_at
       ) values
         ($1, 1, $3, $4, 'direct', 2, '{"old":1}'::jsonb, 'h1', 'expired', '2026-11-01T10:00:00Z', '2026-11-01T10:30:00Z', '2026-12-07T09:00:00Z', '2026-11-01T10:00:00Z', '2026-11-01T10:00:00Z'),
         ($1, 1, $2, $5, 'direct', 2, '{"res":1}'::jsonb, 'h2', 'reserved', '2026-12-07T09:00:00Z', '2026-12-07T10:00:00Z', '2027-01-01T00:00:00Z', '2026-12-07T09:00:00Z', '2026-12-07T09:00:00Z'),
         ($1, 1, $3, $6, 'pix',    2, '{"both":1}'::jsonb, 'h3', 'reserved', '2026-12-07T07:00:00Z', '2026-12-07T08:00:00Z', '2026-12-07T09:45:00Z', '2026-12-07T07:00:00Z', '2026-12-07T07:00:00Z')`,
      [TENANT_A, USER_1, USER_2, K_EARLY, K_MID, K_BOTH]
    )

    // First cutoff (09:50Z): K_EARLY (purge) and K_BOTH (expire) are eligible; K_MID is not yet expired.
    await db.query(`select discard_expired_express_attempt_bodies('2026-12-07T09:50:00Z'::timestamptz)`)
    const trace1 = (await db.query(`select kind, user_id, attempt_key from lock_trace order by seq`)).rows
    assert.deepEqual(
      trace1.map((r) => `${r.kind}:${r.user_id}:${r.attempt_key || ''}`),
      [
        `scope:${USER_2}:`,
        `attempt:${USER_2}:${K_EARLY}`,
        `scope:${USER_2}:`,
        `attempt:${USER_2}:${K_BOTH}`,
      ]
    )
    const afterFirstBoth = (await db.query(
      `select status, normalized_body from express_sale_attempts where attempt_key = $1`,
      [K_BOTH]
    )).rows[0]
    assert.equal(afterFirstBoth.status, 'expired')
    assert.equal(afterFirstBoth.normalized_body, null)

    // Reset rows and test second cutoff (10:15Z) where K_MID (USER_1), K_EARLY (USER_2) and K_BOTH (USER_2) are all eligible.
    // Every lock is acquired at most once in strictly ascending (user_id, attempt_key) order — zero B -> A vs A -> B inversion.
    await db.query(`truncate table lock_trace restart identity`)
    await db.query(
      `update express_sale_attempts set status = 'expired', normalized_body = '{"old":1}'::jsonb, body_discarded_at = null where attempt_key = $1`,
      [K_EARLY]
    )
    await db.query(
      `update express_sale_attempts set status = 'reserved', normalized_body = '{"both":1}'::jsonb, body_discarded_at = null where attempt_key = $1`,
      [K_BOTH]
    )

    await db.query(`select discard_expired_express_attempt_bodies('2026-12-07T10:15:00Z'::timestamptz)`)
    const trace2 = (await db.query(`select kind, user_id, attempt_key from lock_trace order by seq`)).rows
    assert.deepEqual(
      trace2.map((r) => `${r.kind}:${r.user_id}:${r.attempt_key || ''}`),
      [
        `scope:${USER_1}:`,
        `attempt:${USER_1}:${K_MID}`,
        `scope:${USER_2}:`,
        `attempt:${USER_2}:${K_EARLY}`,
        `scope:${USER_2}:`,
        `attempt:${USER_2}:${K_BOTH}`,
      ]
    )
    const afterSecondBoth = (await db.query(
      `select status, normalized_body from express_sale_attempts where attempt_key = $1`,
      [K_BOTH]
    )).rows[0]
    assert.equal(afterSecondBoth.status, 'expired')
    assert.equal(afterSecondBoth.normalized_body, null)
  } finally {
    await db.close()
  }
})
