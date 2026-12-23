import type { Json } from '@/lib/database.types'
import type { WhatsAppBirthdayGreetingSettings } from '@/lib/store-modules'

export const BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS = 30 * 24 * 60 * 60 * 1000

export const DEFAULT_BIRTHDAY_GREETING_BASE_MESSAGE =
  'Olá {cliente}! Hoje é um dia especial para você! Nós não podíamos esquecer. Queremos continuar te ajudando a enxergar o mundo com mais clareza, nitidez e alegria!'

export const BIRTHDAY_GREETING_OPT_OUT_LINE =
  'Para não receber mais mensagens de aniversário por WhatsApp, responda PARAR.'

export const DEFAULT_BIRTHDAY_GREETING_TEMPLATE = [
  DEFAULT_BIRTHDAY_GREETING_BASE_MESSAGE,
  '',
  BIRTHDAY_GREETING_OPT_OUT_LINE,
].join('\n')

export type BirthdayGreetingSettings = Required<WhatsAppBirthdayGreetingSettings>

export type BirthdayGreetingContext = {
  greetingId?: number | null
  customerId?: number | null
  outboundMessageId?: number | null
  sentAt?: string | null
  expiresAt?: string | null
  birthdayDate?: string | null
  birthdayYear?: number | null
}

export type BirthdayGreetingHistoryRow = {
  id?: number | null
  customer_id?: number | null
  outbound_message_id?: number | null
  remote_phone?: string | null
  birthday_date?: string | null
  birthday_year?: number | null
  sent_at?: string | null
  status?: string | null
}

export function buildBirthdayGreetingSettings(
  saved?: WhatsAppBirthdayGreetingSettings | null
): BirthdayGreetingSettings {
  const rawTemplate = saved?.template?.trim()
  return {
    enabled: saved?.enabled === true,
    template: rawTemplate || DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
  }
}

export function stripBirthdayOptOutLine(template: string): string {
  const lines = template
    .split(/\r?\n/)
    .filter((line) => !/^\s*para n[aã]o receber mais.*responda\s+parar\.?\s*$/i.test(line))

  while (lines.length > 0 && !lines[lines.length - 1].trim()) {
    lines.pop()
  }

  return lines.join('\n').trim()
}

export function renderBirthdayGreetingMessage(
  template: string | null | undefined,
  context: {
    customerName?: string | null
    stripOptOutLine?: boolean
  }
): string {
  let baseTemplate = template?.trim() || DEFAULT_BIRTHDAY_GREETING_TEMPLATE
  if (context.stripOptOutLine) {
    baseTemplate = stripBirthdayOptOutLine(baseTemplate) || DEFAULT_BIRTHDAY_GREETING_BASE_MESSAGE
  }

  const holder = context.customerName?.trim() || 'cliente'
  const firstName = holder.split(/\s+/)[0] || 'cliente'

  return baseTemplate
    .replace(/\{cliente\}/gi, firstName)
    .replace(/\{nome\}/gi, firstName)
    .replace(/\{titular\}/gi, holder)
}

export function matchesBirthdayMonthDay(
  birthDate: string | null | undefined,
  targetMonthDay: string
): boolean {
  if (!birthDate || !/^\d{2}-\d{2}$/.test(targetMonthDay)) return false
  const datePart = String(birthDate).trim().slice(0, 10)
  const match = datePart.match(/^\d{4}-(\d{2}-\d{2})$/)
  return Boolean(match && match[1] === targetMonthDay)
}

export function buildBirthdayGreetingContextFromRow(
  row: BirthdayGreetingHistoryRow | null | undefined,
  nowMs = Date.now(),
  windowMs = BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS
): BirthdayGreetingContext | null {
  if (!row || row.status !== 'sent' || !row.sent_at) return null
  const sentAtMs = Date.parse(row.sent_at)
  if (!Number.isFinite(sentAtMs)) return null
  if (nowMs - sentAtMs > windowMs) return null

  const toFiniteNumber = (input: unknown) =>
    typeof input === 'number' && Number.isFinite(input) ? input : null

  return {
    greetingId: toFiniteNumber(row.id),
    customerId: toFiniteNumber(row.customer_id),
    outboundMessageId: toFiniteNumber(row.outbound_message_id),
    sentAt: new Date(sentAtMs).toISOString(),
    expiresAt: new Date(sentAtMs + windowMs).toISOString(),
    birthdayDate:
      typeof row.birthday_date === 'string' && row.birthday_date.trim()
        ? row.birthday_date.slice(0, 10)
        : null,
    birthdayYear: toFiniteNumber(row.birthday_year),
  }
}

export function readBirthdayGreetingContextFromMetadata(
  metadata: Json | null | undefined,
  nowMs = Date.now()
): BirthdayGreetingContext | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null
  const raw = (metadata as Record<string, Json | undefined>).birthdayGreetingContext
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const value = raw as Record<string, unknown>
  const expiresAt = typeof value.expiresAt === 'string' ? value.expiresAt : null
  if (expiresAt) {
    const expiresMs = Date.parse(expiresAt)
    if (Number.isFinite(expiresMs) && expiresMs < nowMs) return null
  }

  const toNumber = (input: unknown) => (typeof input === 'number' && Number.isFinite(input) ? input : null)
  const toString = (input: unknown) => (typeof input === 'string' && input.trim() ? input.trim() : null)

  return {
    greetingId: toNumber(value.greetingId),
    customerId: toNumber(value.customerId),
    outboundMessageId: toNumber(value.outboundMessageId),
    sentAt: toString(value.sentAt),
    expiresAt: toString(value.expiresAt),
    birthdayDate: toString(value.birthdayDate),
    birthdayYear: toNumber(value.birthdayYear),
  }
}
