// node --import tsx --test tests/sales-report-receipts.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const { calcularRecebimentos, somarComposicao } = require('../src/lib/sales-report-receipts')

const pix = (valor_pago, parcela_id = null) => ({ valor_pago, parcela_id, forma_pagamento: 'Pix' })
const parcela = (id, valor_parcela, valor_pago, status = 'Pendente') => ({ id, valor_parcela, valor_pago, status })
const venda = {
  status: 'Fechada', valor_final: 150, valor_restante: 0, pagamentos: [pix(50)],
  financiamento_loja: [{ valor_total_financiado: 100, financiamento_parcelas: [parcela(1, 100, 0)] }],
}

test('Expressa soma as formas diretas em centavos', () => {
  const r = calcularRecebimentos({ ...venda, financiamento_loja: [], pagamentos: [pix(100.1), pix(49.9)] })
  assert.equal(r.valor_pago, 150)
  assert.deepEqual(r.composicao, [{ origem: 'Direto · Pix', valor: 150 }])
})

test('Experimental não soma a promessa do carnê nem repete principal após baixa parcial com juros', () => {
  const antes = calcularRecebimentos(venda)
  assert.equal(antes.valor_pago, 50)
  assert.equal(antes.saldo_devedor, 100)
  const r = calcularRecebimentos({ ...venda, pagamentos: [pix(50), pix(42, 1)],
    financiamento_loja: [{ valor_total_financiado: 100, financiamento_parcelas: [parcela(1, 100, 40)] }] })
  assert.equal(r.valor_pago, 92)
  assert.equal(r.saldo_devedor, 60)
  assert.equal(r.composicao.length, 2)
  // O estorno remove o pagamento e restaura a parcela.
  assert.deepEqual(calcularRecebimentos(venda), antes)
})

test('baixa importada substitui o valor da parcela e ignora cópia do mesmo título', () => {
  const baixa = { titulo: 'X', parcelaId: 1, valor: 97, forma: 'Dinheiro' }
  const r = calcularRecebimentos({ ...venda, financiamento_loja: [
    { valor_total_financiado: 100, financiamento_parcelas: [parcela(1, 100, 97, 'Pago')] },
  ] }, [baixa, { ...baixa, parcelaId: undefined }])
  assert.equal(r.valor_pago, 147)
  assert.equal(r.saldo_devedor, 0)
})

test('permuta e Pix do extrato substituem a entrada histórica, sem repetir pagamento direto', () => {
  const entrada = [{ origem: 'Permuta', valor: 30 }, { origem: 'Pix', valor: 20 }]
  const historica = { ...venda, is_historical_import: true, historical_entry_amount: 50 }
  assert.equal(calcularRecebimentos(historica, [], entrada).valor_pago, 50)
  const r = calcularRecebimentos({ ...historica, pagamentos: [] }, [{ titulo: 'A', valor: 12, forma: 'Pix' }], entrada)
  assert.equal(r.valor_pago, 62)
  assert.equal(r.composicao.length, 3)
})

test('saldo transferido e renegociado não é recebimento', () => {
  const r = calcularRecebimentos({ ...venda, financiamento_loja: [{ valor_total_financiado: 100,
    financiamento_parcelas: [
      { ...parcela(1, 50, 30, 'Pago'), valor_transferido_saida: 20 },
      { ...parcela(2, 50, 0), valor_transferido_entrada: 20, valor_renegociado_saida: 10 },
    ] }] })
  assert.equal(r.valor_pago, 80)
  assert.equal(r.saldo_devedor, 60)
})

test('venda cancelada não tem saldo e o rodapé agrupa somente as linhas recebidas', () => {
  const r = calcularRecebimentos({ ...venda, status: 'Cancelada' })
  assert.equal(r.saldo_devedor, 0)
  assert.deepEqual(somarComposicao([...r.composicao, ...r.composicao]), [{ origem: 'Direto · Pix', valor: 100 }])
})
