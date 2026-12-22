import assert from 'node:assert/strict'
import test, { before, beforeEach, after } from 'node:test'
import { readFileSync } from 'node:fs'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const tenant = '00000000-0000-0000-0000-000000000001'
const user = '00000000-0000-0000-0000-000000000002'
const prevMigration = read('supabase/migrations/20261107140000_atomic_payment_method_change.sql')
const migration = read('supabase/migrations/20261222150000_bonuscred_discovery1_payment_method.sql')

const db = new PGlite()
before(async () =>
  db.exec('create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);')
)
after(async () => db.close())

beforeEach(async () => {
  await db.exec(`drop schema public cascade;create schema public;
    create table profiles(id uuid,tenant_id uuid,store_id bigint,role text);
    create table stores(id bigint primary key,tenant_id uuid);
    create table employees(id bigint primary key,tenant_id uuid,store_id bigint,is_active boolean);
    create table vendas(id bigint primary key,tenant_id uuid,store_id bigint,status text,is_historical_import boolean default false,
      valor_total numeric,valor_final numeric,valor_restante numeric,valor_desconto numeric default 0);
    create table pagamentos(id bigint primary key,tenant_id uuid,store_id bigint,venda_id bigint,employee_id bigint,
      valor_pago numeric,forma_pagamento text,parcelas integer,data_pagamento date,parcela_id bigint,receipt_operation_id bigint);
    create table accounts_receivable(id bigint generated always as identity primary key,tenant_id uuid,store_id bigint,
      description text,amount numeric,due_date date,status text,type text,origin_payment_id bigint references pagamentos(id),
      paid_at timestamptz,received_amount numeric default 0,reconciled boolean default false);
    create table pix_sale_charges(settlement_pagamento_id bigint);
    create table venda_itens(venda_id bigint,valor_total_item numeric);
    create table financiamento_loja(venda_id bigint,valor_total_financiado numeric);
    insert into stores values(1,'${tenant}'),(14,'${tenant}');
    insert into profiles values('${user}','${tenant}',14,'admin');
    insert into employees values(5,'${tenant}',1,true),(15,'${tenant}',14,true);
    insert into vendas values(10,'${tenant}',1,'Fechada',false,100,100,0,0),(20,'${tenant}',14,'Fechada',false,100,100,0,0);
    insert into pagamentos values
      (30,'${tenant}',1,10,5,100,'Dinheiro',1,'2026-12-22',null,null),
      (40,'${tenant}',14,20,15,100,'Dinheiro',1,'2026-12-22',null,null);
    insert into venda_itens values(10,100),(20,100);
    insert into auth.users values('${user}') on conflict do nothing;`)
  await db.exec(read('supabase/migrations/20260829100000_payment_method_change_audit.sql'))
  await db.exec(read('supabase/migrations/20260828193000_exclude_installment_payments_from_sale_balance.sql'))
  await db.exec(read('supabase/migrations/20261106180000_guard_direct_payment_sale_balance.sql'))
  await db.exec(prevMigration)
  await db.exec(migration)
})

const change = (payment, store, employee, method, count = 1) =>
  db.query('select change_payment_method_with_audit($1,$2,$3,$4,$5,$6)', [payment, store, method, count, employee, user])

async function state() {
  const out = {}
  for (const table of ['pagamentos', 'accounts_receivable', 'payment_method_change_audit']) {
    out[table] = (await db.query(`select to_jsonb(t) value from ${table} t order by id`)).rows.map((x) => x.value)
  }
  return out
}

test('helper restringe BonusCred à Discovery 1 e trata como parcelável', async () => {
  const mod = await import('../src/lib/payment-methods.ts')
  assert.equal(mod.BONUSCRED_PAYMENT_METHOD, 'BonusCred')
  assert.equal(mod.DISCOVERY_1_STORE_ID, 14)
  assert.equal(mod.isBonusCredEnabledForStore(14), true)
  assert.equal(mod.isBonusCredEnabledForStore('14'), true)
  for (const other of [1, 2, 15, null, undefined, '']) {
    assert.equal(mod.isBonusCredEnabledForStore(other), false)
  }
  assert.equal(mod.isParcelablePaymentMethod('BonusCred'), true)
  assert.equal(mod.isParcelablePaymentMethod('Cartão Crédito'), true)
  assert.equal(mod.isParcelablePaymentMethod('Cheque-Pré'), true)
  assert.equal(mod.isParcelablePaymentMethod('Dinheiro'), false)
})

test('Discovery 1 (store_id = 14) altera Dinheiro para BonusCred em 3x gerando recebíveis e auditoria', async () => {
  await change(40, 14, 15, 'BonusCred', 3)
  const s = await state()
  const payment = s.pagamentos.find((p) => p.id === 40)
  assert.equal(payment.forma_pagamento, 'BonusCred')
  assert.equal(payment.parcelas, 3)
  assert.deepEqual(
    s.accounts_receivable.map((r) => r.amount),
    [33.34, 33.33, 33.33]
  )
  assert.ok(s.accounts_receivable.every((r) => r.type === 'BonusCred'))
  assert.deepEqual(
    s.accounts_receivable.map((r) => r.due_date),
    ['2026-12-22', '2027-01-21', '2027-02-20']
  )
  assert.equal(s.payment_method_change_audit.length, 1)
})

test('Discovery 1 altera parcelamento de BonusCred (3x -> 2x) e volta para Dinheiro removendo recebíveis', async () => {
  await change(40, 14, 15, 'BonusCred', 3)
  await change(40, 14, 15, 'BonusCred', 2)
  let s = await state()
  assert.deepEqual(s.accounts_receivable.map((r) => r.amount), [50, 50])
  assert.ok(s.accounts_receivable.every((r) => r.type === 'BonusCred'))

  await change(40, 14, 15, 'Dinheiro', 2)
  s = await state()
  const payment = s.pagamentos.find((p) => p.id === 40)
  assert.equal(payment.forma_pagamento, 'Dinheiro')
  assert.equal(payment.parcelas, 1)
  assert.deepEqual(s.accounts_receivable, [])
})

test('outras lojas (ex.: store_id = 1) são bloqueadas ao tentar mudar para BonusCred', async () => {
  await assert.rejects(change(30, 1, 5, 'BonusCred', 1), /Forma de pagamento nao permitida nesta edicao\./)
  const s = await state()
  const payment = s.pagamentos.find((p) => p.id === 30)
  assert.equal(payment.forma_pagamento, 'Dinheiro')
  assert.deepEqual(s.accounts_receivable, [])
})

test('permissão de execução da RPC permanece revogada para authenticated', async () => {
  const r = await db.query(
    "select has_function_privilege('authenticated','change_payment_method_with_audit(bigint,bigint,text,integer,bigint,uuid)','execute') allowed"
  )
  assert.equal(r.rows[0].allowed, false)
})

test('mapeamentos fiscais NFC-e e NF-e enviam BonusCred como código 03', () => {
  const fiscalModal = read('src/components/modals/FiscalEmissionModal.tsx')
  const fiscalNfe = read('src/lib/actions/fiscal-nfe.actions.ts')
  assert.match(fiscalModal, /'BonusCred':\s*'03'/)
  assert.match(fiscalNfe, /normalized\.includes\("bonuscred"\).*return "03"/)
})
