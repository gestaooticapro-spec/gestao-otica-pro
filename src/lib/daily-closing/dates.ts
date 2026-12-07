import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

export const DAILY_CLOSING_TIMEZONE = 'America/Sao_Paulo'
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false
  const [y, m, d] = dateStr.split('-').map(Number)
  const check = new Date(Date.UTC(y, m - 1, d))
  return (
    check.getUTCFullYear() === y
    && check.getUTCMonth() + 1 === m
    && check.getUTCDate() === d
  )
}

export function getTodaySaoPauloIsoDate(now: Date = new Date()): string {
  return formatInTimeZone(now, DAILY_CLOSING_TIMEZONE, 'yyyy-MM-dd')
}

export function formatIsoDateToBr(dateStr: string): string {
  if (!ISO_DATE_RE.test(dateStr)) return dateStr
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

export function formatTimestampSaoPaulo(isoTs: string | null | undefined): string {
  if (!isoTs) return '—'
  const date = new Date(isoTs)
  if (Number.isNaN(date.getTime())) return '—'
  return formatInTimeZone(date, DAILY_CLOSING_TIMEZONE, 'dd/MM/yyyy HH:mm:ss')
}

export function toSaoPauloIsoDate(tsOrDate: string | Date): string {
  if (typeof tsOrDate === 'string' && ISO_DATE_RE.test(tsOrDate.trim())) {
    return tsOrDate.trim()
  }
  const date = tsOrDate instanceof Date ? tsOrDate : new Date(tsOrDate)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return formatInTimeZone(date, DAILY_CLOSING_TIMEZONE, 'yyyy-MM-dd')
}

export function getLastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function addDaysToIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

export function buildIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function getSaoPauloDayBoundsUtc(dateStr: string): { startUtc: string; endUtc: string } {
  if (!isValidIsoDate(dateStr)) {
    throw new Error(`Data civil inválida: ${dateStr}`)
  }
  const nextDateStr = addDaysToIsoDate(dateStr, 1)
  const start = fromZonedTime(`${dateStr}T00:00:00.000`, DAILY_CLOSING_TIMEZONE)
  const end = fromZonedTime(`${nextDateStr}T00:00:00.000`, DAILY_CLOSING_TIMEZONE)
  return {
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
  }
}

export function getSaoPauloRangeBoundsUtc(
  startDateStr: string,
  endDateStr: string
): { startUtc: string; endUtc: string } {
  if (!isValidIsoDate(startDateStr) || !isValidIsoDate(endDateStr) || startDateStr > endDateStr) {
    throw new Error(`Intervalo civil inválido: ${startDateStr}..${endDateStr}`)
  }
  const nextAfterEnd = addDaysToIsoDate(endDateStr, 1)
  return {
    startUtc: fromZonedTime(`${startDateStr}T00:00:00.000`, DAILY_CLOSING_TIMEZONE).toISOString(),
    endUtc: fromZonedTime(`${nextAfterEnd}T00:00:00.000`, DAILY_CLOSING_TIMEZONE).toISOString(),
  }
}

export type ComparativePeriodRanges = {
  isFullMonthComparison: boolean
  currentMonth: { startDate: string; endDate: string; label: string }
  previousMonth: { startDate: string; endDate: string; label: string }
  previousYearMonth: { startDate: string; endDate: string; label: string }
  previousDay: { date: string; label: string }
  previousWeekSameWeekday: { date: string; label: string }
}

/**
 * Computes comparative ranges per specification:
 * - If closingDate is the last calendar day of its month, compare full month against full previous month and full same month last year
 *   (handling 28/29/30/31-day months properly, e.g., 28/02/2025 vs 01/02/2024..29/02/2024; 31/03 vs 01/02..28/02).
 * - Otherwise (partial month), clamp to min(day, lastDayOfTargetMonth) without overflowing into the next month.
 */
export function getComparativePeriodRanges(closingDateStr: string): ComparativePeriodRanges {
  if (!isValidIsoDate(closingDateStr)) {
    throw new Error(`Data civil inválida para comparativo: ${closingDateStr}`)
  }

  const [year, month, day] = closingDateStr.split('-').map(Number)
  const currentLastDay = getLastDayOfMonth(year, month)
  const isEndOfMonth = day === currentLastDay

  const prevMonthYear = month === 1 ? year - 1 : year
  const prevMonthNum = month === 1 ? 12 : month - 1
  const prevMonthLastDay = getLastDayOfMonth(prevMonthYear, prevMonthNum)

  const prevYear = year - 1
  const prevYearMonthLastDay = getLastDayOfMonth(prevYear, month)

  const prevMonthEndDay = isEndOfMonth ? prevMonthLastDay : Math.min(day, prevMonthLastDay)
  const prevYearEndDay = isEndOfMonth ? prevYearMonthLastDay : Math.min(day, prevYearMonthLastDay)

  const currentStart = buildIsoDate(year, month, 1)
  const prevMonthStart = buildIsoDate(prevMonthYear, prevMonthNum, 1)
  const prevMonthEnd = buildIsoDate(prevMonthYear, prevMonthNum, prevMonthEndDay)
  const prevYearStart = buildIsoDate(prevYear, month, 1)
  const prevYearEnd = buildIsoDate(prevYear, month, prevYearEndDay)

  const previousDayDate = addDaysToIsoDate(closingDateStr, -1)
  const previousWeekDate = addDaysToIsoDate(closingDateStr, -7)

  return {
    isFullMonthComparison: isEndOfMonth,
    currentMonth: {
      startDate: currentStart,
      endDate: closingDateStr,
      label: isEndOfMonth
        ? `Mês fechado (${formatIsoDateToBr(currentStart)} a ${formatIsoDateToBr(closingDateStr)})`
        : `Acumulado do mês (${formatIsoDateToBr(currentStart)} a ${formatIsoDateToBr(closingDateStr)})`,
    },
    previousMonth: {
      startDate: prevMonthStart,
      endDate: prevMonthEnd,
      label: `${formatIsoDateToBr(prevMonthStart)} a ${formatIsoDateToBr(prevMonthEnd)}`,
    },
    previousYearMonth: {
      startDate: prevYearStart,
      endDate: prevYearEnd,
      label: `${formatIsoDateToBr(prevYearStart)} a ${formatIsoDateToBr(prevYearEnd)}`,
    },
    previousDay: {
      date: previousDayDate,
      label: formatIsoDateToBr(previousDayDate),
    },
    previousWeekSameWeekday: {
      date: previousWeekDate,
      label: formatIsoDateToBr(previousWeekDate),
    },
  }
}
