import test from 'node:test'
import assert from 'node:assert/strict'
import { importedPrescription, linkedOrder, mergeOrderNotes, orderHistoryDate } from '../src/lib/imported-prescription'

const prescription = {
  source_system: 'ssotica',
  historical_sale_id: 500,
  source_service_order_id: '17',
  prescription_date: null,
  created_at: '2026-12-12T15:00:00Z',
  service_description: 'Validade: 2027-06-15 00:00:00 | Data do exame ausente na origem',
}
const order = {
  id: 200,
  venda_id: 500,
  protocolo_fisico: '17',
  venda_origem: { import_source_system: 'ssotica' },
  created_at: '2026-06-15T15:00:00Z',
}

test('validade e data de carga não substituem a data do exame', () => {
  const rx = importedPrescription(prescription)
  assert.equal(rx.date, '')
  assert.equal(rx.description, 'Validade: 15/06/2027')
  assert.equal(orderHistoryDate(order), '')
  assert.equal(orderHistoryDate({ ...order, data_receita: '2026-06-15' }), '2026-06-15')
  assert.equal(mergeOrderNotes(rx.description, rx.description), rx.description)
})

test('a receita só é agrupada na mesma venda e OS do SSÓtica', () => {
  assert.equal(linkedOrder([order], prescription), order)
  assert.equal(linkedOrder([{ ...order, venda_id: 501 }], prescription), undefined)
  assert.equal(linkedOrder([{ ...order, protocolo_fisico: '18' }], prescription), undefined)
  assert.equal(linkedOrder([{ ...order, venda_origem: null }], prescription), undefined)
  assert.equal(linkedOrder([], prescription), undefined)
})

test('outras origens mantêm a data anterior e o texto original', () => {
  const rx = importedPrescription({ ...prescription, source_system: 'outro' })
  assert.equal(rx.date, prescription.created_at)
  assert.equal(rx.description, prescription.service_description)
  assert.equal(orderHistoryDate({ ...order, venda_origem: null }), order.created_at)
})
