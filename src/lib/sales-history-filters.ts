export type SalesHistoryStatusFilter = 'sem-canceladas' | 'fechadas' | 'abertas'

export const DEFAULT_SALES_HISTORY_STATUS_FILTER: SalesHistoryStatusFilter = 'sem-canceladas'

export const SALES_HISTORY_FILTER_OPTIONS: ReadonlyArray<{
  value: SalesHistoryStatusFilter
  label: string
}> = [
  { value: 'sem-canceladas', label: 'Não mostrar canceladas' },
  { value: 'fechadas', label: 'Só fechadas' },
  { value: 'abertas', label: 'Só abertas' },
]

export function parseSalesHistoryStatusFilter(value?: string | null): SalesHistoryStatusFilter {
  if (value === 'fechadas') return 'fechadas'
  if (value === 'abertas') return 'abertas'
  return 'sem-canceladas'
}

export function matchesSalesHistoryStatusFilter(
  status: string | null | undefined,
  filter: SalesHistoryStatusFilter
): boolean {
  if (filter === 'fechadas') return status === 'Fechada'
  if (filter === 'abertas') return status === 'Em Aberto'
  return status !== 'Cancelada'
}

export function filterSalesHistory<T extends { status?: string | null }>(
  sales: readonly T[],
  filter: SalesHistoryStatusFilter
): T[] {
  return sales.filter((sale) => matchesSalesHistoryStatusFilter(sale.status, filter))
}

export type SalesHistorySummarySale = {
  status?: string | null
  valor_final?: number | string | null
  valor_restante?: number | string | null
  is_historical_import?: boolean | null
}

export type SalesHistoryTotals = {
  count: number
  totalFinal: number
  totalFaltaPagar: number
  hiddenCanceledCount: number
}

function toFiniteNumber(value: number | string | null | undefined): number {
  const num = Number(value ?? 0)
  return Number.isFinite(num) ? num : 0
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100
}

export function getSaleRemainingBalance(
  sale: Pick<SalesHistorySummarySale, 'valor_restante' | 'is_historical_import'>
): number {
  if (sale.is_historical_import === true) return 0
  return toFiniteNumber(sale.valor_restante)
}

export function calculateSalesHistoryTotals(
  filteredSales: readonly SalesHistorySummarySale[],
  allSales?: readonly SalesHistorySummarySale[]
): SalesHistoryTotals {
  let totalFinal = 0
  let totalFaltaPagar = 0

  for (const sale of filteredSales) {
    totalFinal += toFiniteNumber(sale.valor_final)
    totalFaltaPagar += getSaleRemainingBalance(sale)
  }

  const sourceSales = allSales ?? filteredSales
  const totalCanceledInSource = sourceSales.filter((sale) => sale.status === 'Cancelada').length
  const visibleCanceled = filteredSales.filter((sale) => sale.status === 'Cancelada').length
  const hiddenCanceledCount = Math.max(0, totalCanceledInSource - visibleCanceled)

  return {
    count: filteredSales.length,
    totalFinal: roundCurrency(totalFinal),
    totalFaltaPagar: roundCurrency(totalFaltaPagar),
    hiddenCanceledCount,
  }
}

export function getCurrentMonthDateRange(now: Date = new Date()): {
  startDate: string
  endDate: string
} {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)

  const [year, month] = formatted.split('-')
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()

  return {
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
  }
}
