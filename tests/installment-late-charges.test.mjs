import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

test('regra assinada, desconto, baixa parcial, estorno e compatibilidade dos carnês anteriores', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table stores(id bigint primary key, settings jsonb);
      create table financiamento_loja(id bigint primary key, store_id bigint);
      create table financiamento_parcelas(id bigint primary key, financiamento_id bigint, store_id bigint,
        data_vencimento date, valor_parcela numeric, valor_pago numeric, valor_transferido_entrada numeric,
        valor_transferido_saida numeric, valor_renegociado_saida numeric);
      create table installment_receipt_operations(store_id bigint, origin_installment_id bigint, received_on date,
        state text, interest_amount numeric);
      create table pix_installment_charges(store_id bigint, installment_id bigint, interest_amount numeric);
      insert into stores values(1,'{"installment_late_rates":{"fine":2,"monthly":1}}'),(2,'{}');
      insert into financiamento_loja values(1,1);
    `)
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208150000_installment_late_charges.sql', import.meta.url), 'utf8'))
    await db.exec(`
      insert into financiamento_loja(id,store_id) values(2,1),(3,2);
      update stores set settings='{"installment_late_rates":{"fine":0.5,"monthly":0.3}}' where id=1;
      insert into financiamento_loja(id,store_id) values(4,1);
      insert into financiamento_parcelas(id,financiamento_id,store_id,data_vencimento,valor_parcela)
        values(1,1,1,'2026-01-01',300),(2,2,1,'2026-01-01',300),(3,3,2,'2026-01-01',300),(4,4,1,'2026-01-01',300);
    `)
    const corrected = readFileSync(new URL('../supabase/migrations/20261208190000_audit_wallet_and_lab.sql',import.meta.url),'utf8')
    await db.exec('alter table installment_receipt_operations add column transferred_amount numeric, add column destination_installment_id bigint')
    await db.exec(corrected.slice(corrected.indexOf('create or replace function public.quote_'),corrected.indexOf('create or replace function public.record_collection')))
    const quote = async (id, day, store=1) => (await db.query('select quote_installment_late_charges($1,$2,$3) q',[store,id,day])).rows[0].q
    assert.equal(await quote(1,'2026-02-01'), null)
    assert.equal(await quote(3,'2026-02-01',2), null)
    assert.deepEqual(await quote(2,'2026-01-01'), {balance:300,fine:0,interest:0})
    assert.deepEqual(await quote(2,'2026-01-16'), {balance:300,fine:6,interest:1.5})
    assert.deepEqual(await quote(4,'2026-01-16'), {balance:300,fine:1.5,interest:0.45})
    const receipt = amount => db.query("insert into installment_receipt_operations(store_id,origin_installment_id,received_on,state,interest_amount) values(1,2,'2026-01-16','completed',$1) returning late_discount", [amount])
    await assert.rejects(receipt(7.51), /acima/)
    assert.equal(Number((await receipt(5)).rows[0].late_discount), 2.5)
    await db.exec('update financiamento_parcelas set valor_pago=100 where id=2')
    assert.deepEqual(await quote(2,'2026-01-31'), {balance:200,fine:0,interest:1})
    await db.exec("update installment_receipt_operations set transferred_amount=200,destination_installment_id=5; insert into financiamento_parcelas(id,financiamento_id,store_id,data_vencimento,valor_parcela,valor_transferido_entrada) values(5,2,1,'2026-02-01',300,200)")
    assert.equal((await quote(5,'2026-02-02')).fine,6)
    await db.exec("update installment_receipt_operations set state='reversed'; update financiamento_parcelas set valor_pago=0 where id=2")
    assert.deepEqual(await quote(2,'2026-01-31'), {balance:300,fine:6,interest:3})
  } finally { await db.close() }
})
