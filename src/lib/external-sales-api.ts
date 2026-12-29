export const EXTERNAL_API_TIMEZONE = 'America/Sao_Paulo'
export const EXTERNAL_API_MAX_RANGE_DAYS = 90
export const EXTERNAL_API_DEFAULT_PAGE_SIZE = 200
export const EXTERNAL_API_MAX_PAGE_SIZE = 500
export const EXTERNAL_API_SCOPE_SALES_READ = 'sales:read'

export type ExternalSaleStatus = 'Em Aberto' | 'Fechada' | 'Cancelada' | 'Devolvida'

export type RawExternalSaleRow = {
  id: number
  store_id: number
  employee_id: number | null
  status: ExternalSaleStatus
  valor_final: number | string | null
  data_fechamento: string | null
  created_at: string
  updated_at: string | null
  is_historical_import: boolean | null
}

export type ExternalSaleRecord = {
  order_number: number
  sale_date: string | null
  closed_at: string | null
  created_at: string
  updated_at: string
  store_id: number
  store_name: string | null
  seller_id: number | null
  seller_name: string | null
  total_amount: number
  status: ExternalSaleStatus
  is_historical_import: boolean
}

export type ParsedSalesQuery =
  | {
      ok: true
      mode: 'updated_since'
      updatedSinceIso: string
      storeId: number | null
      includeHistorical: boolean
      includeNonClosed: boolean
      page: number
      pageSize: number
    }
  | {
      ok: true
      mode: 'window'
      from: string
      to: string
      fromIso: string
      toIso: string
      storeId: number | null
      includeHistorical: boolean
      includeNonClosed: boolean
      page: number
      pageSize: number
    }
  | {
      ok: false
      error: string
      details?: string
    }

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_DATETIME_WITH_TZ_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:?\d{2})$/
const POSITIVE_INT_REGEX = /^\d+$/

const saoPauloDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: EXTERNAL_API_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const saoPauloDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: EXTERNAL_API_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export function isValidDateOnly(value: string): boolean {
  const match = DATE_ONLY_REGEX.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false

  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function addDaysToDateOnly(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  const y = String(date.getUTCFullYear()).padStart(4, '0')
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function diffDaysInclusive(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const fromUtc = Date.UTC(fy, fm - 1, fd)
  const toUtc = Date.UTC(ty, tm - 1, td)
  return Math.floor((toUtc - fromUtc) / 86_400_000) + 1
}

/**
 * Converts a YYYY-MM-DD date in America/Sao_Paulo (UTC-03:00) to its UTC start timestamp.
 */
export function saoPauloDateStartIso(dateStr: string): string {
  if (!isValidDateOnly(dateStr)) {
    throw new Error(`Invalid date: ${dateStr}`)
  }
  return `${dateStr}T03:00:00.000Z`
}

/**
 * Converts a YYYY-MM-DD date in America/Sao_Paulo (UTC-03:00) to its UTC inclusive end timestamp.
 */
export function saoPauloDateEndIso(dateStr: string): string {
  if (!isValidDateOnly(dateStr)) {
    throw new Error(`Invalid date: ${dateStr}`)
  }
  const nextDate = addDaysToDateOnly(dateStr, 1)
  return `${nextDate}T02:59:59.999Z`
}

export function formatDateOnlyInSaoPaulo(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null

  const parts = saoPauloDateFormatter.formatToParts(date)
  const year = parts.find((p) => p.type === 'year')?.value
  const month = parts.find((p) => p.type === 'month')?.value
  const day = parts.find((p) => p.type === 'day')?.value
  if (!year || !month || !day) return null
  return `${year}-${month}-${day}`
}

export function formatIsoInSaoPaulo(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null

  const parts = saoPauloDateTimeFormatter.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''

  const year = get('year')
  const month = get('month')
  const day = get('day')
  const rawHour = get('hour')
  const hour = rawHour === '24' ? '00' : rawHour
  const minute = get('minute')
  const second = get('second')

  if (!year || !month || !day || !hour || !minute || !second) return null
  return `${year}-${month}-${day}T${hour}:${minute}:${second}-03:00`
}

function parseBooleanParam(
  raw: string | null,
  defaultValue: boolean,
  paramName: string
): { ok: true; value: boolean } | { ok: false; error: string } {
  if (raw === null || raw === '') return { ok: true, value: defaultValue }
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'true' || normalized === '1') return { ok: true, value: true }
  if (normalized === 'false' || normalized === '0') return { ok: true, value: false }
  return { ok: false, error: `Invalid boolean value for '${paramName}'. Use true or false.` }
}

function parsePositiveIntParam(
  raw: string | null,
  paramName: string
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === null || raw.trim() === '') return { ok: true, value: null }
  const trimmed = raw.trim()
  if (!POSITIVE_INT_REGEX.test(trimmed)) {
    return { ok: false, error: `Invalid integer value for '${paramName}'.` }
  }
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return { ok: false, error: `'${paramName}' must be a positive integer.` }
  }
  return { ok: true, value: parsed }
}

export function parseSalesQueryParams(searchParams: URLSearchParams): ParsedSalesQuery {
  const storeParsed = parsePositiveIntParam(searchParams.get('store_id'), 'store_id')
  if (!storeParsed.ok) return { ok: false, error: storeParsed.error }

  const pageParsed = parsePositiveIntParam(searchParams.get('page'), 'page')
  if (!pageParsed.ok) return { ok: false, error: pageParsed.error }
  const page = pageParsed.value ?? 1

  const pageSizeParsed = parsePositiveIntParam(searchParams.get('page_size'), 'page_size')
  if (!pageSizeParsed.ok) return { ok: false, error: pageSizeParsed.error }
  const pageSize = pageSizeParsed.value ?? EXTERNAL_API_DEFAULT_PAGE_SIZE
  if (pageSize > EXTERNAL_API_MAX_PAGE_SIZE) {
    return {
      ok: false,
      error: `'page_size' cannot exceed ${EXTERNAL_API_MAX_PAGE_SIZE}.`,
    }
  }

  const includeHistoricalParsed = parseBooleanParam(
    searchParams.get('include_historical'),
    false,
    'include_historical'
  )
  if (!includeHistoricalParsed.ok) {
    return { ok: false, error: includeHistoricalParsed.error }
  }

  const includeNonClosedParsed = parseBooleanParam(
    searchParams.get('include_non_closed'),
    false,
    'include_non_closed'
  )
  if (!includeNonClosedParsed.ok) {
    return { ok: false, error: includeNonClosedParsed.error }
  }

  const updatedSinceRaw = searchParams.get('updated_since')?.trim() ?? ''
  const fromRaw = searchParams.get('from')?.trim() ?? ''
  const toRaw = searchParams.get('to')?.trim() ?? ''

  if (updatedSinceRaw && (fromRaw || toRaw)) {
    return {
      ok: false,
      error: "Do not combine 'updated_since' with 'from'/'to'. Use either incremental sync or a date window.",
    }
  }

  if (updatedSinceRaw) {
    if (!ISO_DATETIME_WITH_TZ_REGEX.test(updatedSinceRaw)) {
      return {
        ok: false,
        error: "Invalid 'updated_since'. Provide an ISO 8601 timestamp with timezone (e.g. 2026-12-28T03:00:00-03:00 or Z).",
      }
    }
    const parsedDate = new Date(updatedSinceRaw)
    if (Number.isNaN(parsedDate.getTime())) {
      return {
        ok: false,
        error: "Invalid 'updated_since' date value.",
      }
    }
    return {
      ok: true,
      mode: 'updated_since',
      updatedSinceIso: parsedDate.toISOString(),
      storeId: storeParsed.value,
      includeHistorical: includeHistoricalParsed.value,
      includeNonClosed: includeNonClosedParsed.value,
      page,
      pageSize,
    }
  }

  if (!fromRaw || !toRaw) {
    return {
      ok: false,
      error: "Missing date filter. Provide either 'updated_since' or both 'from' and 'to' (YYYY-MM-DD).",
    }
  }

  if (!isValidDateOnly(fromRaw) || !isValidDateOnly(toRaw)) {
    return {
      ok: false,
      error: "Invalid date format for 'from' or 'to'. Expected valid YYYY-MM-DD dates.",
    }
  }

  if (fromRaw > toRaw) {
    return {
      ok: false,
      error: "'from' date must be earlier than or equal to 'to' date.",
    }
  }

  const spanDays = diffDaysInclusive(fromRaw, toRaw)
  if (spanDays > EXTERNAL_API_MAX_RANGE_DAYS) {
    return {
      ok: false,
      error: `Date range cannot exceed ${EXTERNAL_API_MAX_RANGE_DAYS} days per request (received ${spanDays} days).`,
    }
  }

  return {
    ok: true,
    mode: 'window',
    from: fromRaw,
    to: toRaw,
    fromIso: saoPauloDateStartIso(fromRaw),
    toIso: saoPauloDateEndIso(toRaw),
    storeId: storeParsed.value,
    includeHistorical: includeHistoricalParsed.value,
    includeNonClosed: includeNonClosedParsed.value,
    page,
    pageSize,
  }
}

export function roundCurrency(value: number | string | null | undefined): number {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return 0
  return Math.round((num + Number.EPSILON) * 100) / 100
}

export function serializeExternalSale(
  row: RawExternalSaleRow,
  storeNameMap: Map<number, string>,
  sellerNameMap: Map<number, string>
): ExternalSaleRecord {
  const sellerId = row.employee_id === null || row.employee_id === undefined
    ? null
    : Number(row.employee_id)
  const storeId = Number(row.store_id)
  const createdAtIso = formatIsoInSaoPaulo(row.created_at) ?? row.created_at
  const updatedSource = row.updated_at ?? row.data_fechamento ?? row.created_at
  const updatedAtIso = formatIsoInSaoPaulo(updatedSource) ?? updatedSource

  return {
    order_number: Number(row.id),
    sale_date: formatDateOnlyInSaoPaulo(row.data_fechamento ?? row.created_at),
    closed_at: row.data_fechamento ? formatIsoInSaoPaulo(row.data_fechamento) : null,
    created_at: createdAtIso,
    updated_at: updatedAtIso,
    store_id: storeId,
    store_name: storeNameMap.get(storeId) ?? null,
    seller_id: sellerId,
    seller_name: sellerId === null ? null : (sellerNameMap.get(sellerId) ?? null),
    total_amount: roundCurrency(row.valor_final),
    status: row.status,
    is_historical_import: Boolean(row.is_historical_import),
  }
}
