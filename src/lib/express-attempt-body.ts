import { normalizeIndicatedByName, type IndicatedByInput, type IndicatedByStatus } from '@/lib/tenant-features'

export type ExpressAttemptItemInput = {
  originalId: number
  type: 'produtos_gerais' | 'armacoes'
  description: string
  price: number
  quantity: number
}

export type NormalizedExpressDirectBodyV2 = {
  v: 2
  modality: 'direct'
  employeeId: number
  items: Array<{
    originalId: number
    type: 'produtos_gerais' | 'armacoes'
    description: string
    priceCents: number
    quantity: number
  }>
  amountCents: number
  method: string
  installments: number
  paidOn: string
  note: string | null
  indicatedByStatus: IndicatedByStatus | null
  indicatedByName: string | null
}

export type NormalizedExpressPixBodyV2 = {
  v: 2
  modality: 'pix'
  employeeId: number
  items: NormalizedExpressDirectBodyV2['items']
  amountCents: number
  indicatedByStatus: IndicatedByStatus | null
  indicatedByName: string | null
}

export type NormalizedExpressCarneBodyV2 = {
  v: 2
  modality: 'carne'
  employeeId: number
  customerId: number
  items: NormalizedExpressDirectBodyV2['items']
  indicatedByStatus: IndicatedByStatus | null
  indicatedByName: string | null
}

export type NormalizedExpressBodyV2 =
  | NormalizedExpressDirectBodyV2
  | NormalizedExpressPixBodyV2
  | NormalizedExpressCarneBodyV2

function normalizeItems(items: ExpressAttemptItemInput[]) {
  return items.map((item) => ({
    originalId: Number(item.originalId),
    type: item.type === 'armacoes' ? ('armacoes' as const) : ('produtos_gerais' as const),
    description: String(item.description ?? '').trim(),
    priceCents: Math.round(Number(item.price) * 100),
    quantity: Number(item.quantity),
  }))
}

function normalizeIndication(indicatedBy: IndicatedByInput | null | undefined): {
  indicatedByStatus: IndicatedByStatus | null
  indicatedByName: string | null
} {
  if (!indicatedBy) {
    return { indicatedByStatus: null, indicatedByName: null }
  }
  if (indicatedBy.status === 'none_explicit') {
    return { indicatedByStatus: 'none_explicit', indicatedByName: null }
  }
  if (indicatedBy.status === 'informed') {
    const clean = normalizeIndicatedByName(indicatedBy.name)
    return {
      indicatedByStatus: clean ? 'informed' : null,
      indicatedByName: clean,
    }
  }
  return { indicatedByStatus: null, indicatedByName: null }
}

export function formatExpressCpfNote(raw: string | null | undefined): string | null {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) return null
  if (/^CPF\s*Nota:/i.test(trimmed)) {
    const inner = trimmed.replace(/^CPF\s*Nota:\s*/i, '').trim()
    return inner ? `CPF Nota: ${inner}` : null
  }
  return `CPF Nota: ${trimmed}`
}

export function normalizeExpressDirectBody(input: {
  employeeId: number
  items: ExpressAttemptItemInput[]
  amount: number
  method: string
  installments: number
  paidOn: string
  note?: string | null
  indicatedBy?: IndicatedByInput | null
}): NormalizedExpressDirectBodyV2 {
  const ind = normalizeIndication(input.indicatedBy)
  const cleanNote = formatExpressCpfNote(input.note)
  return {
    v: 2,
    modality: 'direct',
    employeeId: Number(input.employeeId),
    items: normalizeItems(input.items),
    amountCents: Math.round(Number(input.amount) * 100),
    method: String(input.method),
    installments: Number(input.installments || 1),
    paidOn: String(input.paidOn),
    note: cleanNote,
    indicatedByStatus: ind.indicatedByStatus,
    indicatedByName: ind.indicatedByName,
  }
}

export function normalizeExpressPixBody(input: {
  employeeId: number
  items: ExpressAttemptItemInput[]
  amount: number
  indicatedBy?: IndicatedByInput | null
}): NormalizedExpressPixBodyV2 {
  const ind = normalizeIndication(input.indicatedBy)
  return {
    v: 2,
    modality: 'pix',
    employeeId: Number(input.employeeId),
    items: normalizeItems(input.items),
    amountCents: Math.round(Number(input.amount) * 100),
    indicatedByStatus: ind.indicatedByStatus,
    indicatedByName: ind.indicatedByName,
  }
}

export function normalizeExpressCarneBody(input: {
  employeeId: number
  customerId: number
  items: ExpressAttemptItemInput[]
  indicatedBy?: IndicatedByInput | null
}): NormalizedExpressCarneBodyV2 {
  const ind = normalizeIndication(input.indicatedBy)
  return {
    v: 2,
    modality: 'carne',
    employeeId: Number(input.employeeId),
    customerId: Number(input.customerId),
    items: normalizeItems(input.items),
    indicatedByStatus: ind.indicatedByStatus,
    indicatedByName: ind.indicatedByName,
  }
}

export function adaptExpressAttemptBodyToV2(
  payloadVersion: number,
  modality: 'direct' | 'pix' | 'carne' | null,
  rawBody: unknown
): NormalizedExpressBodyV2 | null {
  if (!rawBody) return null
  if (payloadVersion >= 2 && typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    const obj = rawBody as Record<string, unknown>
    if (obj.v === 2 && (obj.modality === 'direct' || obj.modality === 'pix' || obj.modality === 'carne')) {
      return obj as unknown as NormalizedExpressBodyV2
    }
  }
  // Explicit v1 legacy array adapter: [employee_id, items, amount, method, installments, paid_on, note]
  if (payloadVersion === 1 && modality === 'direct' && Array.isArray(rawBody) && rawBody.length >= 7) {
    const [employeeId, items, amount, method, installments, paidOn, note] = rawBody
    if (Array.isArray(items)) {
      return normalizeExpressDirectBody({
        employeeId: Number(employeeId),
        items: items as ExpressAttemptItemInput[],
        amount: Number(amount),
        method: String(method || 'Dinheiro'),
        installments: Number(installments || 1),
        paidOn: String(paidOn || ''),
        note: note ? String(note) : null,
        indicatedBy: null,
      })
    }
  }
  return null
}
