export const VERIFIED_PIX_SETTLEMENT_ORIGIN = 'sicredi_pix_horario' as const

export type VerifiedPixSettlement = {
  settledAtIso: string
  businessDateSaoPaulo: string
  endToEndId: string
  settlementAmount: number
  dateOrigin: typeof VERIFIED_PIX_SETTLEMENT_ORIGIN
}

const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo'

// Accepts ISO-8601 timestamps only when they carry an explicit UTC or numeric offset
// (Z, +HH:MM, -HH:MM, +HHMM, -HHMM). Naive local datetimes without offset are rejected.
const EXPLICIT_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i

export function formatSaoPauloDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (!Number.isFinite(d.getTime())) {
    throw new Error('Instante inválido para data civil de São Paulo.')
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const year = parts.find((p) => p.type === 'year')?.value || '0000'
  const month = parts.find((p) => p.type === 'month')?.value || '00'
  const day = parts.find((p) => p.type === 'day')?.value || '00'
  return `${year}-${month}-${day}`
}

export function extractVerifiedSicrediSettlement(
  rawResponse: Record<string, unknown> | null | undefined,
  expectedAmount?: number | null,
  expectedTxid?: string | null
): VerifiedPixSettlement | null {
  if (!rawResponse || typeof rawResponse !== 'object') return null
  const pixList = (rawResponse as { pix?: unknown }).pix
  if (!Array.isArray(pixList) || pixList.length === 0) return null

  const expectedCents =
    expectedAmount != null && Number.isFinite(Number(expectedAmount))
      ? Math.round(Number(expectedAmount) * 100)
      : null
  const normalizedExpectedTxid =
    typeof expectedTxid === 'string' && expectedTxid.trim() ? expectedTxid.trim() : null

  for (const entry of pixList) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as Record<string, unknown>
    if (normalizedExpectedTxid) {
      const entryTxid = typeof record.txid === 'string' ? record.txid.trim() : ''
      if (entryTxid) {
        if (entryTxid !== normalizedExpectedTxid) continue
      } else {
        const topLevelTxid =
          typeof rawResponse.txid === 'string' ? rawResponse.txid.trim() : ''
        if (!topLevelTxid || topLevelTxid !== normalizedExpectedTxid) continue
      }
    }

    const horario = typeof record.horario === 'string' ? record.horario.trim() : ''
    if (!horario || !EXPLICIT_TZ_RE.test(horario)) continue

    const parsedDate = new Date(horario)
    if (!Number.isFinite(parsedDate.getTime())) continue

    const endToEndId =
      typeof record.endToEndId === 'string' ? record.endToEndId.trim() : ''
    if (!endToEndId) continue

    const rawValor = record.valor
    const parsedValor =
      rawValor == null ? Number.NaN : Number(String(rawValor).replace(',', '.'))
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) continue

    if (
      expectedCents != null &&
      Math.round(parsedValor * 100) !== expectedCents
    ) {
      continue
    }

    return {
      settledAtIso: parsedDate.toISOString(),
      businessDateSaoPaulo: formatSaoPauloDateKey(parsedDate),
      endToEndId,
      settlementAmount: Math.round(parsedValor * 100) / 100,
      dateOrigin: VERIFIED_PIX_SETTLEMENT_ORIGIN,
    }
  }

  return null
}
