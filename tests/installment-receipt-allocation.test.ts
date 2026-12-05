import assert from 'node:assert/strict'
import test from 'node:test'
import { buildInstallmentReceiptAllocation } from '../src/lib/installment-receipt-allocation'

const operation = {
  origin_installment_id: 201, received_amount: 165, interest_amount: 5,
  installments_after: [
    { id: 201, numero_parcela: 1, data_vencimento: '2026-11-20', status: 'Pago' },
    { id: 202, numero_parcela: 2, data_vencimento: '2026-12-20', status: 'Pendente' },
    { id: 203, numero_parcela: 3, data_vencimento: '2027-01-20', status: 'Pendente' },
  ],
}
const payments = [
  { parcela_id: 201, valor_pago: 95 }, { parcela_id: 201, valor_pago: 10 },
  { parcela_id: 202, valor_pago: 60 },
]

test('documents each covered installment, its state at payment, and separate interest', () => {
  const allocation = buildInstallmentReceiptAllocation(operation, payments)
  assert.deepEqual(allocation, {
    total: 165, interest: 5, installments: [
      { number: 1, dueDate: '2026-11-20', principal: 100, status: 'settled' },
      { number: 2, dueDate: '2026-12-20', principal: 60, status: 'partial' },
    ],
  })

})

test('an incomplete or inconsistent operation cannot produce a receipt', () => {
  assert.throws(() => buildInstallmentReceiptAllocation(operation, payments.slice(0, 2)), /valores/)
  assert.throws(() => buildInstallmentReceiptAllocation({ ...operation, installments_after: [] }, payments), /hist/)
})
