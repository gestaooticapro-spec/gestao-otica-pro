export const READY_PICKUP_WHATSAPP_SOURCES = [
  'entrega.ready_pickup_button',
  'gaveta.ready_pickup_button',
  'laboratorio.ready_pickup_button',
  'lab_tracking_modal.ready_pickup_button',
  'nfc.ready_pickup_button',
] as const

const READY_PICKUP_SOURCE_SET = new Set<string>(READY_PICKUP_WHATSAPP_SOURCES)

export type ReadyPickupNoticeState = {
  notifiedAt: string
  notifiedCount: number
}

export type FormattedReadyPickupNotice = {
  label: string
  title: string
  count: number
}

export function isReadyPickupWhatsAppSource(source: string): boolean {
  return READY_PICKUP_SOURCE_SET.has(source.trim())
}

export function extractReadyPickupOsId(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return null
  }

  const rawOsId = (metadata as Record<string, unknown>).osId
  const parsed =
    typeof rawOsId === 'number'
      ? rawOsId
      : typeof rawOsId === 'string' && rawOsId.trim().length > 0
        ? Number(rawOsId.trim())
        : NaN

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null
  }

  return parsed
}

export function formatReadyPickupNotice(
  notifiedAt?: string | null,
  count?: number | null
): FormattedReadyPickupNotice | null {
  const numericCount = Math.trunc(Number(count ?? 0))
  const safeCount = Number.isFinite(numericCount) && numericCount > 0 ? numericCount : 0
  const hasTimestamp = typeof notifiedAt === 'string' && notifiedAt.trim().length > 0

  if (!hasTimestamp && safeCount <= 0) {
    return null
  }

  const effectiveCount = Math.max(safeCount, hasTimestamp ? 1 : 0)
  let shortDate: string | null = null
  let fullDateTime: string | null = null

  if (hasTimestamp) {
    const parsedDate = new Date(notifiedAt.trim())
    if (!Number.isNaN(parsedDate.getTime())) {
      shortDate = parsedDate.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      })
      fullDateTime = parsedDate.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    }
  }

  let label: string
  if (effectiveCount > 1 && shortDate) {
    label = `Já avisado (${effectiveCount}x) · ${shortDate}`
  } else if (effectiveCount > 1) {
    label = `Já avisado (${effectiveCount}x)`
  } else if (shortDate) {
    label = `Já avisado em ${shortDate}`
  } else {
    label = 'Já avisado'
  }

  const timesLabel = effectiveCount === 1 ? 'vez' : 'vezes'
  const title = fullDateTime
    ? `Último aviso enviado em ${fullDateTime} (${effectiveCount} ${timesLabel})`
    : `Cliente já avisado (${effectiveCount} ${timesLabel})`

  return { label, title, count: effectiveCount }
}
