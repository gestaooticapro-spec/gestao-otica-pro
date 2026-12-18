import type { Json } from '@/lib/database.types'

export const INSTALLMENT_REMINDER_OPT_OUT_FALLBACK_MS = 30 * 24 * 60 * 60 * 1000

export type PaymentReminderContext = {
  reminderId?: number | null
  installmentId?: number | null
  customerId?: number | null
  outboundMessageId?: number | null
  sentAt?: string | null
  expiresAt?: string | null
  dueDate?: string | null
  amount?: number | null
  installmentNumber?: number | null
  totalInstallments?: number | null
}

export type InstallmentReminderHistoryRow = {
  id?: number | null
  installment_id?: number | null
  customer_id?: number | null
  outbound_message_id?: number | null
  remote_phone?: string | null
  due_date?: string | null
  sent_at?: string | null
  status?: string | null
  payload?: Json | null
}

function normalizePreferenceText(value: string | null | undefined) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function installmentReminderPreferenceCommand(value: string | null | undefined): {
  action: 'opt_out' | 'opt_in'
  requiresReminderContext: boolean
} | null {
  const normalized = normalizePreferenceText(value)

  if (normalized === 'parar') return { action: 'opt_out', requiresReminderContext: true }
  if (['voltar', 'reativar'].includes(normalized)) return { action: 'opt_in', requiresReminderContext: false }
  if (['sair', 'cancelar', 'nao receber', 'nao quero receber'].includes(normalized)) {
    return { action: 'opt_out', requiresReminderContext: true }
  }

  return null
}

export function buildPaymentReminderContextFromRow(
  row: InstallmentReminderHistoryRow | null | undefined,
  nowMs = Date.now(),
  windowMs = INSTALLMENT_REMINDER_OPT_OUT_FALLBACK_MS
): PaymentReminderContext | null {
  if (!row || row.status !== 'sent' || !row.sent_at) return null
  const sentAtMs = Date.parse(row.sent_at)
  if (!Number.isFinite(sentAtMs)) return null
  if (nowMs - sentAtMs > windowMs) return null

  const payload =
    row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
      ? (row.payload as Record<string, unknown>)
      : {}
  const toFiniteNumber = (input: unknown) =>
    typeof input === 'number' && Number.isFinite(input) ? input : null

  return {
    reminderId: toFiniteNumber(row.id),
    installmentId: toFiniteNumber(row.installment_id),
    customerId: toFiniteNumber(row.customer_id),
    outboundMessageId: toFiniteNumber(row.outbound_message_id),
    sentAt: new Date(sentAtMs).toISOString(),
    expiresAt: new Date(sentAtMs + windowMs).toISOString(),
    dueDate: typeof row.due_date === 'string' && row.due_date.trim() ? row.due_date.slice(0, 10) : null,
    amount: toFiniteNumber(payload.valorParcela),
    installmentNumber: toFiniteNumber(payload.numeroParcela),
    totalInstallments: toFiniteNumber(payload.totalParcelas),
  }
}
