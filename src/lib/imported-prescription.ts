type ImportedPrescription = {
  source_system: string
  prescription_date: string | null
  created_at: string
  service_description: string | null
}

export function importedPrescription(item: ImportedPrescription) {
  const ssotica = item.source_system === 'ssotica'
  // An empty sort key keeps undated exams after dated entries.
  const date = item.prescription_date || (ssotica ? '' : item.created_at)
  const description = ssotica
    ? item.service_description
        ?.replace(/Validade: (\d{4})-(\d{2})-(\d{2})(?: 00:00:00)?/, 'Validade: $3/$2/$1')
        .replace(' | Data do exame ausente na origem', '')
    : item.service_description
  return { date, description: description || null }
}

type Order = {
  id: number
  venda_id: number | null
  protocolo_fisico: string | number | null
  venda_origem?: { import_source_system?: string | null } | null
  created_at: string
  data_receita?: string | null
}

export function orderHistoryDate(order: Order) {
  return order.venda_origem?.import_source_system === 'ssotica' ? order.data_receita || '' : order.created_at
}

// Only merge rows already in the same patient's history. A payer can differ from the patient.
export function linkedOrder<T extends Order>(orders: T[], item: {
  source_system: string
  historical_sale_id: number | null
  source_service_order_id: string | null
}): T | undefined {
  if (item.source_system !== 'ssotica' || !item.historical_sale_id || !item.source_service_order_id) return
  return orders.find(order => order.venda_origem?.import_source_system === 'ssotica'
    && order.venda_id === item.historical_sale_id
    && String(order.protocolo_fisico) === item.source_service_order_id)
}

export function mergeOrderNotes(notes: string | null | undefined, description: string | null) {
  const parts = (description || '').split(' | ').filter(part =>
    part && !(part.startsWith('Validade: ') && notes?.includes(part)))
  return [notes, ...parts].filter(Boolean).join(' | ')
}
