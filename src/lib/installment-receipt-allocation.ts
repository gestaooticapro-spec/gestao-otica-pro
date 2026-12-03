export type InstallmentReceiptLine = {
  number: number
  dueDate: string
  principal: number
  status: 'settled' | 'partial' | 'interest_only'
}

export function buildInstallmentReceiptAllocation(
  operation: { origin_installment_id: number; received_amount: number; interest_amount: number; installments_after: unknown },
  payments: Array<{ parcela_id: number | null; valor_pago: number | null }>,
) {
  const cents = (amount: number | null) => Math.round(Number(amount) * 100)
  const interest = cents(operation.interest_amount)
  const total = cents(operation.received_amount)
  const snapshots = Array.isArray(operation.installments_after) ? operation.installments_after : []
  const byInstallment = new Map<number, number>()
  for (const payment of payments) {
    const id = Number(payment.parcela_id)
    const paid = cents(payment.valor_pago)
    if (!id || !Number.isSafeInteger(paid) || paid <= 0) throw new Error('Pagamento da operação inválido.')
    byInstallment.set(id, (byInstallment.get(id) || 0) + paid)
  }
  if (!byInstallment.size || !Number.isSafeInteger(interest) || interest < 0
    || [...byInstallment.values()].reduce((sum, amount) => sum + amount, 0) !== total
    || interest > (byInstallment.get(Number(operation.origin_installment_id)) || 0)) {
    throw new Error('Os valores da operação não conferem para emitir o recibo.')
  }

  const installments = [...byInstallment].map(([id, paid]): InstallmentReceiptLine => {
    const snapshot = snapshots.find(item => Number(item?.id) === id)
    const number = Number(snapshot?.numero_parcela)
    if (!Number.isSafeInteger(number) || number <= 0 || !snapshot?.data_vencimento || !snapshot?.status) {
      throw new Error('O histórico da parcela não está disponível para emitir o recibo.')
    }
    const principal = paid - (id === Number(operation.origin_installment_id) ? interest : 0)
    return {
      number,
      dueDate: snapshot.data_vencimento,
      principal: principal / 100,
      status: snapshot.status === 'Pago' ? 'settled' : principal > 0 ? 'partial' : 'interest_only',
    }
  }).sort((a, b) => a.number - b.number)

  return { installments, interest: interest / 100, total: total / 100 }
}
