import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(read('src/lib/fiscal-item-values.ts'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { fiscalUnit, validateFiscalLines, prepareSaleLines } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
const sql = read('supabase/migrations/20261230210000_guard_sale_item_values.sql')
const source = 'ssotica'
const imported = (price, extra, discount, total, offset = 0) => ({
  quantidade: 1, valor_unitario: price, valor_total_item: total ?? 0,
  detalhes_avulsos: { linha_origem: [...Array(19 + offset).fill(null), 1, price, null, price, price, extra, discount, null, total] },
})
const sample = imported(399, 142.89, null, 541.89)
const rounding = { quantidade: 3, valor_unitario: 3.33, valor_total_item: 10, detalhes_avulsos: { original_price: 5 } }

test('rateios comprovados mantêm total, inclusive com quantidade maior que um', () => {
  const unit = fiscalUnit(rounding, null, 0)
  assert.equal(unit, 3.3333333333)
  validateFiscalLines([{ quantidade: 3, valor_unitario: unit, valor_total: 10 }], 10)
  assert.throws(() => fiscalUnit({ ...rounding, detalhes_avulsos: null }, null, 0))
  assert.throws(() => fiscalUnit({ ...rounding, valor_total_item: 10.02 }, null, 0))
  assert.equal(fiscalUnit(imported(300, null, -50, 250, 4), source, 0), 250)
  assert.equal(fiscalUnit(imported(149.90, null, -149.90, null), source, 0), 0)
  assert.throws(() => fiscalUnit({ ...sample, valor_total_item: 541.88 }, source, 0))
})

test('não permite duplicar um item, ignorar centavos ou aceitar valores inválidos', () => {
  const line = { codigo: '1', quantidade: 1, valor_unitario: 100, valor_total: 100 }
  const original = { quantidade: 1, valor_unitario: 100, valor_total_item: 100 }
  assert.throws(() => prepareSaleLines([line, line], { valor_final: 200,
    venda_itens: [1, 2].map(product_id => ({ ...original, product_id })) }, 200))
  assert.throws(() => validateFiscalLines([line], 100.01))
  assert.throws(() => validateFiscalLines([]))
  for (const valor_unitario of [-1, NaN, Infinity, 100.01]) {
    assert.throws(() => validateFiscalLines([{ ...line, valor_unitario }]))
  }
})

test('fechamento, alterações e Expressa validam na transação sem mudar históricos', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create table vendas(id bigint primary key, status text, import_source_system text);
      create table venda_itens(id bigint primary key, venda_id bigint, quantidade integer,
        valor_unitario numeric(10,2), valor_total_item numeric(10,2), detalhes_avulsos jsonb);
      insert into vendas values (1,'Em Aberto',null),(2,'Fechada',null),(3,'Em Aberto','ssotica');
      insert into venda_itens values(1,1,1,399,541.89,null),(2,2,1,399,541.89,null);
    `)
    await db.exec(sql)
    await assert.rejects(db.exec("update vendas set status='Fechada' where id=1"), /Item 1/)
    assert.equal((await db.query('select status from vendas where id=1')).rows[0].status, 'Em Aberto')
    assert.equal((await db.query('select valor_unitario from venda_itens where id=2')).rows[0].valor_unitario, '399.00')
    await assert.rejects(db.exec('insert into venda_itens values(4,2,1,10,11,null)'), /Item 4/)
    await db.exec("update venda_itens set valor_total_item=399 where id=1;update vendas set status='Fechada' where id=1")
    await assert.rejects(db.exec('update venda_itens set quantidade=2 where id=1'), /Item 1/)
    await db.query('insert into venda_itens values(3,3,1,399,541.89,$1)', [JSON.stringify(sample.detalhes_avulsos)])
    await db.exec("update vendas set status='Fechada' where id=3")
    await assert.rejects(db.exec('update venda_itens set valor_total_item=540 where id=3'), /Item 3/)
    for (const item of [rounding, imported(300,null,-50,250,4), imported(149.9,null,-149.9,null)]) {
      const result = await db.query('select sale_item_values_match($1,$2,$3,$4,$5) ok',
        [item.quantidade,item.valor_unitario,item.valor_total_item,JSON.stringify(item.detalhes_avulsos),source])
      assert.equal(result.rows[0].ok,true)
    }
  } finally { await db.close() }
})
