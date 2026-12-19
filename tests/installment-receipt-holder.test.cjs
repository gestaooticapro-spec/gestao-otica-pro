// node --import tsx --test tests/installment-receipt-holder.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const { renderToStaticMarkup } = require('react-dom/server')
global.React = require('react')

let rows
const db = {
  from(table) {
    let result = rows[table]
    return {
      select() { return this },
      eq(key, value) {
        result = result.filter(row => key.split('.').reduce((r, k) => r?.[k], row) === value)
        return this
      },
      in(key, ids) { result = result.filter(row => ids.includes(row[key])); return this },
      order() { return this },
      single() { return { data: result[0] } },
      then(resolve) { resolve({ data: result, count: result.length }) },
    }
  },
}
function stub(path, exports) {
  const id = require.resolve(path)
  require.cache[id] = { id, loaded: true, exports }
}
const scope = { store_id: 1, tenant_id: 'test' }
stub('../src/lib/supabase/admin', { createAdminClient: () => db, getProfileByAdmin: () => scope })
stub('../src/lib/supabase/server', { createClient: () => ({ auth: { getUser: () => ({ data: { user: { id: 'test' } } }) } }) })
const page = require('../src/app/print/recibo/[id]/page.tsx').default
async function print(reprint = false) {
  const id = rows.pagamentos.map(p => p.id).join('-')
  return renderToStaticMarkup(await page({ params: { id }, searchParams: { reprint: String(reprint) } }))
}
test.beforeEach(() => {
  const customers = { ...scope, id: 2, full_name: 'Titular atual', cpf: '222' }
  const financing = { ...scope, id: 6, venda_id: 3, customers, valor_total_financiado: 184 }
  rows = {
    pagamentos: [{ ...scope, id: 1, venda_id: 3, parcela_id: 4, valor_pago: 184, forma_pagamento: 'Dinheiro', created_at: '2026-12-18T12:00:00Z' }],
    vendas: [{ ...scope, id: 3, customer_id: 1, customers: { id: 1, full_name: 'Cliente venda', cpf: '111' } }],
    financiamento_parcelas: [{ ...scope, id: 4, financiamento_id: 6, financiamento_loja: financing,
      numero_parcela: 2, valor_parcela: 184, valor_pago: 184, data_vencimento: '2026-12-18' }],
    stores: [{ id: 1, settings: {} }],
  }
})
for (const layout of ['half_a4', 'pre_printed']) {
  test(layout + ' usa o titular atual na emissão e acompanha a transferência na segunda via', async () => {
    rows.stores[0].settings.receipt_type = layout
    const html = await print()
    assert.match(html, /Titular atual/i)
    assert.doesNotMatch(html, /Cliente venda/i)
    if (layout === 'half_a4') assert.match(html, /CPF:<\/strong> 222/)
    rows.financiamento_parcelas[0].financiamento_loja.customers.full_name = 'Novo titular'
    assert.match(await print(true), /Novo titular/i)
  })
}
test('pagamento direto conserva o cliente da venda', async () => {
  rows.pagamentos[0].parcela_id = null
  assert.match(await print(), /Cliente venda/i)
})
test('titular fora da loja ou de outra venda impede impressão', async () => {
  const financing = rows.financiamento_parcelas[0].financiamento_loja
  financing.customers.store_id = 2
  assert.doesNotMatch(await print(), /receipt-print-ready/)
  financing.customers.store_id = 1
  financing.venda_id = 10
  assert.doesNotMatch(await print(true), /receipt-print-ready/)
})
test('não mistura titulares em impressão agrupada', async () => {
  rows.pagamentos.push({ ...rows.pagamentos[0], id: 2, parcela_id: null })
  assert.doesNotMatch(await print(), /receipt-print-ready/)
})
test('pagamento alocado em duas parcelas do mesmo carnê mantém o titular', async () => {
  rows.pagamentos.push({ ...rows.pagamentos[0], id: 2, parcela_id: 5 })
  rows.financiamento_parcelas.unshift({ ...rows.financiamento_parcelas[0], id: 5, numero_parcela: 3 })
  assert.match(await print(true), /Titular atual/i)
})
