export type VerifiedPixSettlement = {
  settledAtIso: string
  businessDateSaoPaulo: string
  endToEndId: string | null
  settlementAmount: number | null
  dateOrigin: 'sicredi_pix_horario'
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
  expectedAmount?: number | null
): VerifiedPixSettlement | null {
  if (!rawResponse || typeof rawResponse !== 'object') return null
  const pixList = (rawResponse as { pix?: unknown }).pix
  if (!Array.isArray(pixList) || pixList.length === 0) return null

  const expectedCents =
    expectedAmount != null && Number.isFinite(Number(expectedAmount))
      ? Math.round(Number(expectedAmount) * 100)
      : null

  for (const entry of pixList) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as Record<string, unknown>
    const horario = typeof record.horario === 'string' ? record.horario.trim() : ''
    if (!horario || !EXPLICIT_TZ_RE.test(horario)) continue

    const parsedDate = new Date(horario)
    if (!Number.isFinite(parsedDate.getTime())) continue

    const endToEndId =
      typeof record.endToEndId === 'string' && record.endToEndId.trim()
        ? record.endToEndId.trim()
        : null

    const rawValor = record.valor
    const parsedValor = rawValor != null ? Number(rawValor) : null
    if (parsedValor != null && !Number.isFinite(parsedValor)) continue
    if (
      expectedCents != null
      && parsedValor != null
      && Math.round(parsedValor * 100) !== expectedCents
    ) {
      // Allow matching when multiple pix entries exist only if exact value matches
      continue
    }

    return {
      settledAtIso: parsedDate.toISOString(),
      businessDateSaoPaulo: formatSaoPauloDateKey(parsedDate),
      endToEndId,
      settlementAmount: parsedValor,
      dateOrigin: 'sicredi_pix_horario',
    }
  }

  return null
}
