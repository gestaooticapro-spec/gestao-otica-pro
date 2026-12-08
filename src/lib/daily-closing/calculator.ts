import { createHash } from 'node:crypto'
import {
  addDaysToIsoDate,
  formatIsoDateToBr,
  getComparativePeriodRanges,
  getSaoPauloRangeBoundsUtc,
  toSaoPauloIsoDate,
} from '@/lib/daily-closing/dates'
import { VERIFIED_PIX_SETTLEMENT_ORIGIN } from '@/lib/pix/sicredi-settlement'
import type {
  BucketConfrontationRow,
  CashboxComparisonSnapshot,
  CashboxLinkBucket,
  CashboxMovementCandidate,
  CashboxMovementLinkInput,
  ComparativeMetric,
  CoverageEntry,
  CoverageStatus,
  DailyClosingSaleDetailRow,
  DailyClosingSummary,
  IndicatedByRankingItem,
  ManualClosingFields,
  MetricState,
  MetricValue,
  ReceiptsMethodBreakdown,
  ReversalsBreakdown,
} from '@/lib/daily-closing/types'

export function toCents(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return 0
  return Math.round(parsed * 100)
}

export type CoverageMarkerRecord = {
  metric_key: string
  source_key: string
  coverage_started_at: string
  is_active: boolean
  suspended_from: string | null
  suspended_until: string | null
  reason: string | null
  contract_version?: string | number | null
}

export type SaleLifecycleEventRecord = {
  id: number
  venda_id: number
  event_type:
    | 'opened'
    | 'closed'
    | 'reopened'
    | 'reclosed'
    | 'cancelled'
    | 'provisional_pix_discarded'
    | 'returned'
  business_date: string
  occurred_at: string
  origin_context: string
  signed_amount_cents: number
  net_amount_cents: number | null
  cash_component_cents: number | null
  financing_component_cents: number | null
  composition_proven: boolean
  reverses_event_id: number | null
}

export type SaleIndicationRecord = {
  id: number
  indicado_por_status: 'informed' | 'none_explicit' | null
  indicado_por: string | null
  net_amount_cents: number
}

export type DirectPaymentRecord = {
  id: number
  venda_id: number | null
  parcela_id: number | null
  receipt_operation_id: number | null
  valor_pago: number | string
  forma_pagamento: string | null
  data_pagamento: string | null
  created_at: string
  is_pix_integrated?: boolean
  pix_settlement_origin?: string | null
  pix_provider_settled_at?: string | null
  pix_end_to_end_id?: string | null
  pix_settlement_amount_cents?: number | null
  reconstructed_from_removal?: boolean
}

export type InstallmentReceiptOperationRecord = {
  id: number
  received_on: string
  received_amount: number | string
  interest_amount: number | string
  payment_methods: string | null
  reversed_at?: string | null
  is_pix_integrated?: boolean
  pix_settlement_origin?: string | null
  pix_provider_settled_at?: string | null
  pix_end_to_end_id?: string | null
  pix_settlement_amount_cents?: number | null
}

export type PixPendingChargeRecord = {
  id: number
  venda_id: number | null
  amount: number | string
  paid_at: string | null
  provider_settled_at?: string | null
  created_at?: string | null
  date_uncertain?: boolean
  settlement_status?: string | null
  status: string
}

export type FinancialReversalKind =
  | 'direct_payment_removal'
  | 'installment_reversal'
  | 'sale_return_credit'
  | 'wallet_reversal'
  | 'monetary_refund'

export type FinancialReversalRecord = {
  id: number | string
  kind?: FinancialReversalKind
  amount_cents: number
  business_date: string
  is_monetary_refund: boolean
}

export type CashboxSessionRecord = {
  id: number
  status: string
  data_abertura: string
  data_fechamento: string | null
  saldo_final: number | string | null
  closing_count_source: 'manual_count' | 'auto_closed_on_opening' | 'inherited' | null
  closing_counted_at: string | null
  closing_counted_by_user_id: string | null
  closing_counted_by_employee_id: number | null
  closing_counted_by_employee_name?: string | null
}

export type PeriodSourceData = {
  startDate: string
  endDate: string
  events: SaleLifecycleEventRecord[]
  payments: DirectPaymentRecord[]
  reconstructedPayments?: DirectPaymentRecord[]
  installmentOps: InstallmentReceiptOperationRecord[]
  pixPendingCharges: PixPendingChargeRecord[]
  reversals: FinancialReversalRecord[]
  saleIndications: SaleIndicationRecord[]
  salesDetails?: DailyClosingSaleDetailRow[]
  queryErrors: {
    events?: string | null
    payments?: string | null
    installmentOps?: string | null
    pixPending?: string | null
    reversals?: string | null
    indications?: string | null
    salesDetails?: string | null
    coverage?: string | null
  }
}

export type CalculatorInput = {
  closingDate: string
  calculatedAt?: string
  coverageMarkers: CoverageMarkerRecord[]
  day: PeriodSourceData
  currentMonth: PeriodSourceData
  previousMonth: PeriodSourceData
  previousYearMonth: PeriodSourceData
  previousDay: PeriodSourceData
  previousWeekWeekday: PeriodSourceData
  manualFields: ManualClosingFields
  cashboxLinks: CashboxMovementLinkInput[]
  availableMovements: CashboxMovementCandidate[]
  closedCashboxSession: CashboxSessionRecord | null
  cashboxQueryError?: string | null
}

function normalizePaymentMethod(method: string | null | undefined): string {
  return String(method || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function isStoreCreditMethod(method: string | null | undefined): boolean {
  const norm = normalizePaymentMethod(method)
  return norm.includes('credito em loja') || norm.includes('credito_loja') || norm.includes('store_credit')
}

export function isIntegratedPixPaymentMethod(method: string | null | undefined): boolean {
  const norm = normalizePaymentMethod(method)
  return /\bpix[\s_-]*sicredi\b/.test(norm)
}

export function classifyPaymentMethodBucket(method: string | null | undefined): 'cash' | 'pix' | 'debit' | 'creditCard' | 'storeCredit' | 'other' {
  if (isStoreCreditMethod(method)) return 'storeCredit'
  const norm = normalizePaymentMethod(method)
  if (norm.includes('dinheiro')) return 'cash'
  if (norm.includes('pix')) return 'pix'
  if (norm.includes('debito')) return 'debit'
  if (norm.includes('credito') || norm.includes('cartao')) return 'creditCard'
  return 'other'
}

export function evaluateSourceCoverage(
  markers: CoverageMarkerRecord[],
  metricKey: string,
  sourceKey: string,
  startDate: string,
  endDate: string,
  queryError?: string | null
): { status: CoverageStatus; reason: string | null; markerStart: string | null; contractVersion: number | null } {
  if (queryError) {
    return {
      status: 'unavailable',
      reason: `Falha na consulta da fonte (${sourceKey}): ${queryError}`,
      markerStart: null,
      contractVersion: null,
    }
  }

  const marker = markers.find((m) => m.metric_key === metricKey && m.source_key === sourceKey)
    || markers.find((m) => m.metric_key === 'all' && m.source_key === sourceKey)
    || markers.find((m) => m.metric_key === metricKey && m.source_key === 'all')

  const rawContractVersion = marker?.contract_version
  const parsedContractVersion =
    typeof rawContractVersion === 'number'
      ? rawContractVersion
      : typeof rawContractVersion === 'string' && /^v?(\d+)$/i.test(rawContractVersion.trim())
        ? Number(rawContractVersion.trim().replace(/^v/i, ''))
        : Number.NaN
  const contractVersion = Number.isFinite(parsedContractVersion) ? parsedContractVersion : null
  const invalidContractVersion =
    marker != null &&
    rawContractVersion != null &&
    (!Number.isFinite(parsedContractVersion) || parsedContractVersion < 1)

  if (!marker || !marker.is_active || invalidContractVersion) {
    return {
      status: 'unavailable',
      reason: marker?.reason || `Cobertura não certificada para ${sourceKey} neste período.`,
      markerStart: marker?.coverage_started_at || null,
      contractVersion,
    }
  }

  const markerStartMs = Date.parse(marker.coverage_started_at)
  const markerStartDate = toSaoPauloIsoDate(marker.coverage_started_at)
  if (!Number.isFinite(markerStartMs) || !markerStartDate) {
    return {
      status: 'unavailable',
      reason: `Data inicial de cobertura inválida para ${sourceKey}.`,
      markerStart: marker.coverage_started_at,
      contractVersion,
    }
  }

  const bounds = getSaoPauloRangeBoundsUtc(startDate, endDate)
  const rangeStartMs = Date.parse(bounds.startUtc)
  const rangeEndMs = Date.parse(bounds.endUtc)

  if (markerStartMs >= rangeEndMs) {
    return {
      status: 'unavailable',
      reason: `O intervalo (${formatIsoDateToBr(startDate)} a ${formatIsoDateToBr(endDate)}) antecede o início da cobertura em ${formatIsoDateToBr(markerStartDate)}.`,
      markerStart: marker.coverage_started_at,
      contractVersion,
    }
  }

  let status: CoverageStatus = markerStartMs > rangeStartMs ? 'partial' : 'complete'
  let reason: string | null = markerStartMs > rangeStartMs
    ? `Cobertura parcial: captura iniciada em ${marker.coverage_started_at} (${formatIsoDateToBr(markerStartDate)}).`
    : null

  if (marker.suspended_from) {
    const suspStartMs = Date.parse(marker.suspended_from)
    const suspEndMs = marker.suspended_until ? Date.parse(marker.suspended_until) : Number.POSITIVE_INFINITY
    const validBounds = Number.isFinite(suspStartMs) && (!marker.suspended_until || Number.isFinite(suspEndMs))
    if (!validBounds) {
      return {
        status: 'unavailable',
        reason: `Janela de suspensão inválida para ${sourceKey}.`,
        markerStart: marker.coverage_started_at,
        contractVersion,
      }
    }
    const overlaps = suspEndMs > rangeStartMs && suspStartMs < rangeEndMs
    if (overlaps) {
      if (suspStartMs <= rangeStartMs && suspEndMs >= rangeEndMs) {
        return {
          status: 'unavailable',
          reason: marker.reason || `Cobertura suspensa em todo o intervalo para ${sourceKey}.`,
          markerStart: marker.coverage_started_at,
          contractVersion,
        }
      }
      status = 'partial'
      reason = marker.reason || `Cobertura suspensa parcialmente durante o intervalo para ${sourceKey}.`
    }
  }

  return {
    status,
    reason,
    markerStart: marker.coverage_started_at,
    contractVersion,
  }
}

function combineCoverage(statuses: CoverageStatus[]): CoverageStatus {
  if (statuses.some((s) => s === 'unavailable')) {
    return statuses.some((s) => s === 'complete' || s === 'partial') ? 'partial' : 'unavailable'
  }
  if (statuses.some((s) => s === 'partial')) return 'partial'
  return 'complete'
}

export function buildMetricValue(
  amountCents: number | null,
  count: number,
  coverage: CoverageStatus,
  reason: string | null = null,
  breakdown?: Record<string, unknown>
): MetricValue {
  if (coverage === 'unavailable' || amountCents === null) {
    if (count > 0 && amountCents !== null) {
      return {
        state: 'partial_subtotal',
        amountCents,
        count,
        coverage: 'partial',
        reason: reason || 'Subtotal parcial: há registros comprovados sem cobertura certificada completa.',
        breakdown,
      }
    }
    return {
      state: 'unavailable',
      amountCents: null,
      count: 0,
      coverage: 'unavailable',
      reason: reason || 'Histórico indisponível ou falha de leitura.',
      breakdown,
    }
  }
  if (coverage === 'partial') {
    if (count === 0) {
      return {
        state: 'unavailable',
        amountCents: null,
        count: 0,
        coverage: 'partial',
        reason: reason || 'Cobertura parcial sem operações comprovadas no intervalo.',
        breakdown,
      }
    }
    return {
      state: 'partial_subtotal',
      amountCents,
      count,
      coverage: 'partial',
      reason: reason || 'Subtotal parcial: parte do período sem cobertura certificada.',
      breakdown,
    }
  }
  if (count === 0) {
    return {
      state: 'zero_no_ops',
      amountCents: 0,
      count: 0,
      coverage: 'complete',
      reason,
      breakdown,
    }
  }
  if (amountCents === 0) {
    return {
      state: 'zero_net_ops',
      amountCents: 0,
      count,
      coverage: 'complete',
      reason: reason || 'Operações comprovadas de sinais opostos resultaram em saldo líquido zero.',
      breakdown,
    }
  }
  return {
    state: 'value',
    amountCents,
    count,
    coverage: 'complete',
    reason,
    breakdown,
  }
}

function aggregateSalesEventsForPeriod(
  period: PeriodSourceData,
  coverage: { status: CoverageStatus; reason: string | null }
) {
  if (period.queryErrors.events) {
    return {
      openedCount: 0,
      closedGrossAmount: buildMetricValue(null, 0, 'unavailable', coverage.reason),
      closedNetAmount: buildMetricValue(null, 0, 'unavailable', coverage.reason),
      reopenedCount: 0,
      reopenedAmountCents: 0,
      reclosedCount: 0,
      reclosedAmountCents: 0,
      cashSales: buildMetricValue(null, 0, 'unavailable', coverage.reason),
      installmentPlanSales: {
        ...buildMetricValue(null, 0, 'unavailable', coverage.reason),
        downPaymentsCents: null,
        financedCents: null,
      },
      cancelledSales: buildMetricValue(null, 0, 'unavailable', coverage.reason),
      returnedSales: buildMetricValue(null, 0, 'unavailable', coverage.reason),
      provisionalPixDiscardedCount: 0,
      averageTicket: buildMetricValue(null, 0, 'unavailable', coverage.reason),
      netClosedSaleCount: 0,
      unprovedReopenedCount: 0,
    }
  }

  // Deduplicate by event ID so identical transitions are never counted twice
  const uniqueEvents = new Map<number, SaleLifecycleEventRecord>()
  for (const ev of period.events) {
    uniqueEvents.set(ev.id, ev)
  }

  let openedCount = 0
  let grossClosedCents = 0
  let grossClosedCount = 0
  let netClosedCents = 0
  let netClosedCount = 0
  let reopenedCount = 0
  let reopenedAmountCents = 0
  let reclosedCount = 0
  let reclosedAmountCents = 0
  let cashComponentTotalCents = 0
  let financedComponentTotalCents = 0
  let installmentDownPaymentsCents = 0
  let cashSalesCount = 0
  let installmentSalesCount = 0
  let cancelledCents = 0
  let cancelledCount = 0
  let returnedCents = 0
  let returnedCount = 0
  let provisionalPixDiscardedCount = 0
  let unprovedCompositionCount = 0
  let unprovedReopenedCount = 0

  for (const ev of uniqueEvents.values()) {
    switch (ev.event_type) {
      case 'opened':
        openedCount += 1
        break
      case 'closed': {
        const amt = Number(ev.signed_amount_cents || 0)
        grossClosedCents += amt
        grossClosedCount += 1
        netClosedCents += amt
        netClosedCount += 1
        if (ev.composition_proven) {
          const cashPart = Number(ev.cash_component_cents || 0)
          const finPart = Number(ev.financing_component_cents || 0)
          cashComponentTotalCents += cashPart
          financedComponentTotalCents += finPart
          if (finPart > 0) {
            installmentSalesCount += 1
            installmentDownPaymentsCents += cashPart
          } else {
            cashSalesCount += 1
          }
        } else {
          unprovedCompositionCount += 1
        }
        break
      }
      case 'reclosed': {
        const amt = Number(ev.signed_amount_cents || 0)
        reclosedCount += 1
        reclosedAmountCents += amt
        netClosedCents += amt
        netClosedCount += 1
        if (ev.composition_proven) {
          const cashPart = Number(ev.cash_component_cents || 0)
          const finPart = Number(ev.financing_component_cents || 0)
          cashComponentTotalCents += cashPart
          financedComponentTotalCents += finPart
          if (finPart > 0) {
            installmentSalesCount += 1
            installmentDownPaymentsCents += cashPart
          } else {
            cashSalesCount += 1
          }
        } else {
          unprovedCompositionCount += 1
        }
        break
      }
      case 'reopened': {
        reopenedCount += 1
        if (ev.net_amount_cents === null && Number(ev.signed_amount_cents || 0) === 0) {
          unprovedReopenedCount += 1
          netClosedCount -= 1
          break
        }
        const absAmt = Math.abs(Number(ev.signed_amount_cents || 0))
        reopenedAmountCents += absAmt
        netClosedCents -= absAmt
        netClosedCount -= 1
        if (ev.composition_proven) {
          const cashPart = Number(ev.cash_component_cents || 0)
          const finPart = Number(ev.financing_component_cents || 0)
          cashComponentTotalCents -= cashPart
          financedComponentTotalCents -= finPart
          if (finPart > 0) {
            installmentSalesCount -= 1
            installmentDownPaymentsCents -= cashPart
          } else {
            cashSalesCount -= 1
          }
        } else {
          unprovedCompositionCount += 1
        }
        break
      }
      case 'cancelled': {
        cancelledCount += 1
        cancelledCents += Math.abs(Number(ev.net_amount_cents ?? ev.signed_amount_cents ?? 0))
        break
      }
      case 'provisional_pix_discarded': {
        // NEVER count provisional Pix discard as a completed sale cancellation
        provisionalPixDiscardedCount += 1
        break
      }
      case 'returned': {
        returnedCount += 1
        returnedCents += Math.abs(Number(ev.net_amount_cents ?? ev.signed_amount_cents ?? 0))
        break
      }
    }
  }

  const netOpsCount = grossClosedCount + reopenedCount + reclosedCount
  const netSalesCoverage: CoverageStatus = unprovedReopenedCount > 0 && coverage.status === 'complete'
    ? 'partial'
    : coverage.status
  const netSalesReason = unprovedReopenedCount > 0
    ? `${unprovedReopenedCount} evento(s) legado(s) de reabertura sem valor líquido comprovado.`
    : coverage.reason

  const compCoverage: CoverageStatus = (unprovedCompositionCount > 0 || unprovedReopenedCount > 0) && coverage.status === 'complete'
    ? 'partial'
    : coverage.status

  const compReason = unprovedReopenedCount > 0
    ? netSalesReason
    : unprovedCompositionCount > 0
      ? `${unprovedCompositionCount} evento(s) sem composição à vista/carnê comprovada.`
      : coverage.reason

  const ticketCoverage: CoverageStatus = netSalesCoverage === 'complete' && netClosedCount > 0
    ? 'complete'
    : netSalesCoverage === 'partial'
      ? 'partial'
      : netClosedCount <= 0 && netOpsCount > 0
        ? 'unavailable'
        : netSalesCoverage

  const ticketValueCents = ticketCoverage === 'unavailable'
    ? null
    : netClosedCount > 0
      ? Math.round(netClosedCents / netClosedCount)
      : 0

  return {
    openedCount,
    closedGrossAmount: buildMetricValue(grossClosedCents, grossClosedCount, coverage.status, coverage.reason),
    closedNetAmount: buildMetricValue(netClosedCents, netOpsCount, netSalesCoverage, netSalesReason),
    reopenedCount,
    reopenedAmountCents,
    reclosedCount,
    reclosedAmountCents,
    cashSales: buildMetricValue(
      cashComponentTotalCents,
      Math.max(0, cashSalesCount),
      compCoverage,
      compReason
    ),
    installmentPlanSales: {
      ...buildMetricValue(
        financedComponentTotalCents,
        Math.max(0, installmentSalesCount),
        compCoverage,
        compReason
      ),
      downPaymentsCents: Math.max(0, installmentDownPaymentsCents),
      financedCents: financedComponentTotalCents,
    },
    cancelledSales: buildMetricValue(cancelledCents, cancelledCount, coverage.status, coverage.reason),
    returnedSales: buildMetricValue(returnedCents, returnedCount, coverage.status, coverage.reason),
    provisionalPixDiscardedCount,
    averageTicket: buildMetricValue(
      ticketValueCents,
      Math.max(0, netClosedCount),
      ticketCoverage,
      netClosedCount <= 0 && netOpsCount > 0
        ? 'Sem vendas líquidas positivas no período para calcular ticket médio.'
        : netSalesReason
    ),
    netClosedSaleCount: netClosedCount,
    unprovedReopenedCount,
  }
}

type MutableMethodAccumulator = {
  cashCents: number
  cashCount: number
  pixVerifiedCents: number
  pixVerifiedCount: number
  pixUnverifiedCents: number
  pixUnverifiedCount: number
  debitCents: number
  debitCount: number
  creditCardCents: number
  creditCardCount: number
  otherCents: number
  otherCount: number
  storeCreditCents: number
  storeCreditCount: number
}

function createEmptyMethodAcc(): MutableMethodAccumulator {
  return {
    cashCents: 0,
    cashCount: 0,
    pixVerifiedCents: 0,
    pixVerifiedCount: 0,
    pixUnverifiedCents: 0,
    pixUnverifiedCount: 0,
    debitCents: 0,
    debitCount: 0,
    creditCardCents: 0,
    creditCardCount: 0,
    otherCents: 0,
    otherCount: 0,
    storeCreditCents: 0,
    storeCreditCount: 0,
  }
}

function addToMethodAcc(
  acc: MutableMethodAccumulator,
  bucket: ReturnType<typeof classifyPaymentMethodBucket>,
  amount: number,
  countDelta = 1
) {
  switch (bucket) {
    case 'storeCredit':
      acc.storeCreditCents += amount
      acc.storeCreditCount += countDelta
      break
    case 'cash':
      acc.cashCents += amount
      acc.cashCount += countDelta
      break
    case 'pix':
      acc.pixVerifiedCents += amount
      acc.pixVerifiedCount += countDelta
      break
    case 'debit':
      acc.debitCents += amount
      acc.debitCount += countDelta
      break
    case 'creditCard':
      acc.creditCardCents += amount
      acc.creditCardCount += countDelta
      break
    default:
      acc.otherCents += amount
      acc.otherCount += countDelta
      break
  }
}

function isPixSettlementStrictlyVerified(record: {
  pix_settlement_origin?: string | null
  pix_provider_settled_at?: string | null
  pix_end_to_end_id?: string | null
  pix_settlement_amount_cents?: number | null
}, expectedCents: number): boolean {
  if (record.pix_settlement_origin !== VERIFIED_PIX_SETTLEMENT_ORIGIN) return false
  if (!record.pix_provider_settled_at) return false
  if (!record.pix_end_to_end_id || !String(record.pix_end_to_end_id).trim()) return false
  if (record.pix_settlement_amount_cents == null || record.pix_settlement_amount_cents !== expectedCents) return false
  return true
}

function finalizeMethodBreakdown(
  acc: MutableMethodAccumulator,
  baseCoverage: CoverageStatus,
  baseReason: string | null,
  pixCov: { status: CoverageStatus; reason: string | null },
  pixQueryFailed: boolean
): ReceiptsMethodBreakdown {
  const pixDepCov: CoverageStatus = pixQueryFailed
    ? (baseCoverage === 'unavailable' ? 'unavailable' : 'partial')
    : combineCoverage([baseCoverage, pixCov.status])
  const pixReason = pixQueryFailed ? pixCov.reason : baseReason || pixCov.reason

  return {
    cash: buildMetricValue(baseCoverage === 'unavailable' ? null : acc.cashCents, acc.cashCount, baseCoverage, baseReason),
    pixVerified: buildMetricValue(
      pixDepCov === 'unavailable' && acc.pixVerifiedCount === 0 ? null : acc.pixVerifiedCents,
      acc.pixVerifiedCount,
      pixDepCov,
      pixReason
    ),
    pixUnverifiedSettlement: buildMetricValue(
      pixDepCov === 'unavailable' && acc.pixUnverifiedCount === 0
        ? null
        : acc.pixUnverifiedCents,
      acc.pixUnverifiedCount,
      acc.pixUnverifiedCount > 0 ? 'partial' : pixDepCov,
      acc.pixUnverifiedCount > 0
        ? 'Baixas Pix sem prova completa do provedor (horário, identificador ou valor): exibidas separadamente sem compor o total monetário do dia.'
        : pixReason
    ),
    debit: buildMetricValue(baseCoverage === 'unavailable' ? null : acc.debitCents, acc.debitCount, baseCoverage, baseReason),
    creditCard: buildMetricValue(baseCoverage === 'unavailable' ? null : acc.creditCardCents, acc.creditCardCount, baseCoverage, baseReason),
    other: buildMetricValue(baseCoverage === 'unavailable' ? null : acc.otherCents, acc.otherCount, baseCoverage, baseReason),
  }
}

function aggregateReceiptsForPeriod(
  period: PeriodSourceData,
  paymentsCov: { status: CoverageStatus; reason: string | null },
  installmentsCov: { status: CoverageStatus; reason: string | null },
  pixCov: { status: CoverageStatus; reason: string | null },
  reversalsCov: { status: CoverageStatus; reason: string | null }
) {
  const pixQueryFailed = Boolean(period.queryErrors.pixPending)
  const paymentsFailed = Boolean(period.queryErrors.payments)
  const installmentsFailed = Boolean(period.queryErrors.installmentOps)
  const reversalsFailed = Boolean(period.queryErrors.reversals)
  const receiptCombinedCoverage = combineCoverage([
    paymentsCov.status,
    installmentsCov.status,
    pixCov.status,
    ...(pixQueryFailed ? ['partial' as CoverageStatus] : []),
    ...(reversalsFailed ? ['unavailable' as CoverageStatus] : []),
  ])
  const receiptReason = period.queryErrors.reversals
    ? reversalsCov.reason
    : pixQueryFailed || pixCov.status !== 'complete'
      ? pixCov.reason || paymentsCov.reason || installmentsCov.reason
      : paymentsCov.reason || installmentsCov.reason

  // Deduplicate direct payments (and reconstruct removed payments by original payment ID without duplicating)
  const uniquePayments = new Map<number, DirectPaymentRecord>()
  const childPaymentsByOpId = new Map<number, DirectPaymentRecord[]>()
  for (const p of [...period.payments, ...(period.reconstructedPayments || [])]) {
    if (p.receipt_operation_id !== null) {
      const existing = childPaymentsByOpId.get(p.receipt_operation_id) || []
      if (!existing.some((x) => x.id === p.id)) existing.push(p)
      childPaymentsByOpId.set(p.receipt_operation_id, existing)
      continue
    }
    if (p.parcela_id !== null) continue
    if (!uniquePayments.has(p.id)) {
      uniquePayments.set(p.id, p)
    }
  }

  // Deduplicate installment receipt operations (NEVER exclude reversed ops from their original receipt date!)
  const uniqueInstallments = new Map<number, InstallmentReceiptOperationRecord>()
  for (const op of period.installmentOps) {
    uniqueInstallments.set(op.id, op)
  }

  const directAcc = createEmptyMethodAcc()
  const instAcc = createEmptyMethodAcc()

  if (!paymentsFailed) {
    for (const p of uniquePayments.values()) {
      const cents = toCents(p.valor_pago)
      if (cents <= 0) continue

      const isPixIntegrated =
        Boolean(p.is_pix_integrated) || isIntegratedPixPaymentMethod(p.forma_pagamento)
      if (isPixIntegrated) {
        if (!pixQueryFailed && isPixSettlementStrictlyVerified(p, cents) && p.pix_provider_settled_at) {
          const settledDate = toSaoPauloIsoDate(p.pix_provider_settled_at)
          if (settledDate >= period.startDate && settledDate <= period.endDate) {
            directAcc.pixVerifiedCents += cents
            directAcc.pixVerifiedCount += 1
          }
        } else {
          directAcc.pixUnverifiedCents += cents
          directAcc.pixUnverifiedCount += 1
        }
        continue
      }

      addToMethodAcc(directAcc, classifyPaymentMethodBucket(p.forma_pagamento), cents, 1)
    }
  }

  let installmentTotalCents = 0
  let installmentInterestCents = 0
  let installmentOpCount = 0

  if (!installmentsFailed) {
    for (const op of uniqueInstallments.values()) {
      const receivedCents = toCents(op.received_amount)
      const interestCents = toCents(op.interest_amount)
      if (receivedCents <= 0) continue

      const childRows = childPaymentsByOpId.get(op.id) || []
      const childHasIntegratedPix = childRows.some(
        (child) => Boolean(child.is_pix_integrated) || isIntegratedPixPaymentMethod(child.forma_pagamento)
      )
      const isOpIntegratedPix =
        Boolean(op.is_pix_integrated) ||
        isIntegratedPixPaymentMethod(op.payment_methods) ||
        childHasIntegratedPix

      if (isOpIntegratedPix) {
        if (!pixQueryFailed && isPixSettlementStrictlyVerified(op, receivedCents) && op.pix_provider_settled_at) {
          const settledDate = toSaoPauloIsoDate(op.pix_provider_settled_at)
          if (settledDate >= period.startDate && settledDate <= period.endDate) {
            instAcc.pixVerifiedCents += receivedCents
            instAcc.pixVerifiedCount += 1
            installmentTotalCents += receivedCents
            installmentInterestCents += interestCents
            installmentOpCount += 1
          }
        } else {
          instAcc.pixUnverifiedCents += receivedCents
          instAcc.pixUnverifiedCount += 1
        }
        continue
      }

      installmentTotalCents += receivedCents
      installmentInterestCents += interestCents
      installmentOpCount += 1

      const childSum = childRows.reduce((sum, row) => sum + toCents(row.valor_pago), 0)
      if (childRows.length > 0 && childSum === receivedCents) {
        childRows.forEach((child) => {
          const childCents = toCents(child.valor_pago)
          if (childCents <= 0) return
          addToMethodAcc(instAcc, classifyPaymentMethodBucket(child.forma_pagamento), childCents, 1)
        })
      } else {
        const rawMethods = String(op.payment_methods || '')
        const isMixedUnreconciled = /[,/+]/.test(rawMethods)
        const bucket = isMixedUnreconciled ? 'other' : classifyPaymentMethodBucket(rawMethods)
        addToMethodAcc(instAcc, bucket, receivedCents, 1)
      }
    }
  }

  const totalAcc: MutableMethodAccumulator = {
    cashCents: directAcc.cashCents + instAcc.cashCents,
    cashCount: directAcc.cashCount + instAcc.cashCount,
    pixVerifiedCents: directAcc.pixVerifiedCents + instAcc.pixVerifiedCents,
    pixVerifiedCount: directAcc.pixVerifiedCount + instAcc.pixVerifiedCount,
    pixUnverifiedCents: directAcc.pixUnverifiedCents + instAcc.pixUnverifiedCents,
    pixUnverifiedCount: directAcc.pixUnverifiedCount + instAcc.pixUnverifiedCount,
    debitCents: directAcc.debitCents + instAcc.debitCents,
    debitCount: directAcc.debitCount + instAcc.debitCount,
    creditCardCents: directAcc.creditCardCents + instAcc.creditCardCents,
    creditCardCount: directAcc.creditCardCount + instAcc.creditCardCount,
    otherCents: directAcc.otherCents + instAcc.otherCents,
    otherCount: directAcc.otherCount + instAcc.otherCount,
    storeCreditCents: directAcc.storeCreditCents + instAcc.storeCreditCents,
    storeCreditCount: directAcc.storeCreditCount + instAcc.storeCreditCount,
  }

  // Confirmed Pix pending settlement (excluded from settled receipts) assigned to a single canonical day
  const pendingCharges = period.pixPendingCharges.filter((c) => {
    if (c.status !== 'PAID' || c.settlement_status === 'COMPLETED') return false
    const refTs = c.provider_settled_at || c.paid_at || c.created_at || null
    if (!refTs) return true
    const refDate = toSaoPauloIsoDate(refTs)
    return refDate >= period.startDate && refDate <= period.endDate
  })
  const pendingCents = pendingCharges.reduce((acc, c) => acc + toCents(c.amount), 0)

  const uniqueReversals = new Map<string, FinancialReversalRecord>()
  for (const rev of period.reversals) {
    const dedupKey = `${rev.kind || 'reversal'}:${rev.id}`
    uniqueReversals.set(dedupKey, rev)
  }

  const reversalsBreakdown: ReversalsBreakdown = {
    directPaymentRemovalsCents: 0,
    directPaymentRemovalsCount: 0,
    installmentReversalsCents: 0,
    installmentReversalsCount: 0,
    saleReturnsCreditCents: 0,
    saleReturnsCreditCount: 0,
    walletReversalsCents: 0,
    walletReversalsCount: 0,
    monetaryOutflowsCents: 0,
    monetaryOutflowsCount: 0,
  }

  let reversalsCents = 0
  let reversalsCount = 0
  if (!period.queryErrors.reversals) {
    for (const rev of uniqueReversals.values()) {
      const absAmt = Math.abs(rev.amount_cents)
      reversalsCents += absAmt
      reversalsCount += 1
      switch (rev.kind) {
        case 'direct_payment_removal':
          reversalsBreakdown.directPaymentRemovalsCents += absAmt
          reversalsBreakdown.directPaymentRemovalsCount += 1
          break
        case 'installment_reversal':
          reversalsBreakdown.installmentReversalsCents += absAmt
          reversalsBreakdown.installmentReversalsCount += 1
          break
        case 'sale_return_credit':
          reversalsBreakdown.saleReturnsCreditCents += absAmt
          reversalsBreakdown.saleReturnsCreditCount += 1
          break
        case 'wallet_reversal':
          reversalsBreakdown.walletReversalsCents += absAmt
          reversalsBreakdown.walletReversalsCount += 1
          break
        case 'monetary_refund':
          break
      }
      if (rev.is_monetary_refund) {
        reversalsBreakdown.monetaryOutflowsCents += absAmt
        reversalsBreakdown.monetaryOutflowsCount += 1
      }
    }
  }

  const monetaryCashCents =
    totalAcc.cashCents +
    totalAcc.pixVerifiedCents +
    totalAcc.debitCents +
    totalAcc.creditCardCents +
    totalAcc.otherCents
  const monetaryOpsCount =
    totalAcc.cashCount +
    totalAcc.pixVerifiedCount +
    totalAcc.debitCount +
    totalAcc.creditCardCount +
    totalAcc.otherCount
  const appliedPaymentsCents = monetaryCashCents + totalAcc.storeCreditCents
  const appliedOpsCount = monetaryOpsCount + totalAcc.storeCreditCount

  const installmentPrincipalCents = Math.max(0, installmentTotalCents - installmentInterestCents)
  const totalUnavailable = (paymentsFailed && installmentsFailed) || (paymentsFailed && receiptCombinedCoverage === 'unavailable' && appliedOpsCount === 0)

  const directEffectiveCov: CoverageStatus = paymentsFailed
    ? 'unavailable'
    : combineCoverage([
        paymentsCov.status,
        pixCov.status,
        ...(pixQueryFailed ? ['partial' as CoverageStatus] : []),
        ...(reversalsFailed ? ['unavailable' as CoverageStatus] : []),
      ])
  const instEffectiveCov: CoverageStatus = installmentsFailed
    ? 'unavailable'
    : combineCoverage([
        installmentsCov.status,
        pixCov.status,
        ...(pixQueryFailed ? ['partial' as CoverageStatus] : []),
      ])
  const storeCreditCov: CoverageStatus = paymentsFailed
    ? 'unavailable'
    : reversalsFailed
      ? combineCoverage([paymentsCov.status, 'unavailable'])
      : paymentsCov.status
  const directReason = reversalsFailed
    ? reversalsCov.reason || paymentsCov.reason || receiptReason
    : paymentsCov.reason || receiptReason

  return {
    appliedPaymentsTotal: totalUnavailable
      ? buildMetricValue(null, 0, 'unavailable', receiptReason)
      : buildMetricValue(appliedPaymentsCents, appliedOpsCount, receiptCombinedCoverage, receiptReason),
    monetaryCashInTotal: totalUnavailable
      ? buildMetricValue(null, 0, 'unavailable', receiptReason)
      : buildMetricValue(monetaryCashCents, monetaryOpsCount, receiptCombinedCoverage, receiptReason),
    storeCreditApplied: buildMetricValue(
      paymentsFailed ? null : totalAcc.storeCreditCents,
      totalAcc.storeCreditCount,
      storeCreditCov,
      reversalsFailed ? reversalsCov.reason || paymentsCov.reason : paymentsCov.reason
    ),
    byMethod: finalizeMethodBreakdown(totalAcc, receiptCombinedCoverage, receiptReason, pixCov, pixQueryFailed),
    directByMethod: finalizeMethodBreakdown(directAcc, directEffectiveCov, directReason, pixCov, pixQueryFailed),
    installmentsByMethod: finalizeMethodBreakdown(instAcc, instEffectiveCov, installmentsCov.reason || receiptReason, pixCov, pixQueryFailed),
    installmentReceipts: {
      totalReceived: buildMetricValue(
        installmentsFailed ? null : installmentTotalCents,
        installmentOpCount,
        instEffectiveCov,
        installmentsCov.reason
      ),
      principalCents: installmentsFailed || (instEffectiveCov === 'unavailable' && installmentOpCount === 0) ? null : installmentPrincipalCents,
      interestCents: installmentsFailed || (instEffectiveCov === 'unavailable' && installmentOpCount === 0) ? null : installmentInterestCents,
      operationsCount: installmentOpCount,
    },
    pixPendingReconciliation: (() => {
      const uncertainCount = pendingCharges.filter((c) => Boolean(c.date_uncertain || !c.provider_settled_at)).length
      const charges = pendingCharges.map((c) => ({
        id: c.id,
        vendaId: c.venda_id,
        amountCents: toCents(c.amount),
        paidAt: c.provider_settled_at || c.paid_at || c.created_at || null,
        dateUncertain: Boolean(c.date_uncertain || !c.provider_settled_at),
      }))
      const note = pendingCharges.length > 0
        ? uncertainCount > 0
          ? `Cobranças Pix confirmadas no provedor aguardando baixa no sistema (conciliação pendente; ${uncertainCount} sem data de liquidação do provedor, alocada(s) provisoriamente).`
          : 'Cobranças Pix confirmadas no provedor aguardando baixa no sistema (conciliação pendente).'
        : null
      return {
        count: pendingCharges.length,
        amountCents: pendingCents,
        charges,
        note,
      }
    })(),
    reversalsAndRefunds: buildMetricValue(
      period.queryErrors.reversals ? null : reversalsCents,
      reversalsCount,
      period.queryErrors.reversals ? 'unavailable' : reversalsCov.status,
      reversalsCov.reason
    ),
    reversalsBreakdown,
  }
}

function buildComparativeMetric(
  key: ComparativeMetric['key'],
  label: string,
  currentLabel: string,
  previousLabel: string,
  current: MetricValue,
  previous: MetricValue
): ComparativeMetric {
  if (current.coverage !== 'complete' || previous.coverage !== 'complete' || current.amountCents === null || previous.amountCents === null) {
    return {
      key,
      label,
      currentLabel,
      previousLabel,
      current,
      previous,
      deltaCents: null,
      deltaPercent: null,
      comparable: false,
      reason: 'Comparativo indisponível por histórico incompleto em um ou ambos os períodos.',
    }
  }

  const deltaCents = current.amountCents - previous.amountCents
  const deltaPercent = previous.amountCents > 0
    ? Math.round((deltaCents / previous.amountCents) * 10000) / 100
    : null

  return {
    key,
    label,
    currentLabel,
    previousLabel,
    current,
    previous,
    deltaCents,
    deltaPercent,
    comparable: true,
    reason: previous.amountCents <= 0
      ? 'Referência zerada ou negativa: diferença em valor calculada, percentual indisponível.'
      : null,
  }
}

function summarizeIndicatedBy(indications: SaleIndicationRecord[], queryError?: string | null) {
  if (queryError) {
    return {
      informedCount: 0,
      noneExplicitCount: 0,
      historicalAbsentCount: 0,
      topNames: [] as IndicatedByRankingItem[],
      coverage: 'unavailable' as CoverageStatus,
      error: queryError,
    }
  }

  let informedCount = 0
  let noneExplicitCount = 0
  let historicalAbsentCount = 0
  const map = new Map<string, { count: number; netAmountCents: number }>()

  for (const s of indications) {
    if (s.indicado_por_status === 'informed' && s.indicado_por) {
      informedCount += 1
      const prev = map.get(s.indicado_por) || { count: 0, netAmountCents: 0 }
      prev.count += 1
      prev.netAmountCents += Number(s.net_amount_cents || 0)
      map.set(s.indicado_por, prev)
    } else if (s.indicado_por_status === 'none_explicit') {
      noneExplicitCount += 1
    } else {
      historicalAbsentCount += 1
    }
  }

  const topNames: IndicatedByRankingItem[] = Array.from(map.entries())
    .map(([name, stats]) => ({ name, count: stats.count, netAmountCents: stats.netAmountCents }))
    .sort((a, b) => b.count - a.count || b.netAmountCents - a.netAmountCents || a.name.localeCompare(b.name))
    .slice(0, 10)

  return {
    informedCount,
    noneExplicitCount,
    historicalAbsentCount,
    topNames,
    coverage: 'complete' as CoverageStatus,
    error: null,
  }
}

export function buildCashboxComparison(params: {
  closingDate: string
  manualFields: ManualClosingFields
  cashboxLinks: CashboxMovementLinkInput[]
  availableMovements: CashboxMovementCandidate[]
  closedCashboxSession: CashboxSessionRecord | null
  cashboxQueryError?: string | null
}): CashboxComparisonSnapshot {
  const { closingDate, manualFields, cashboxLinks, availableMovements, closedCashboxSession, cashboxQueryError } = params

  const bucketDefinitions: Array<{
    bucket: CashboxLinkBucket
    label: string
    manualAmountCents: number | null
  }> = [
    { bucket: 'withdrawals', label: 'Retiradas / Sangrias', manualAmountCents: manualFields.withdrawalsCents },
    { bucket: 'small_expenses', label: 'Pequenos gastos no caixa', manualAmountCents: manualFields.smallExpensesCents },
    { bucket: 'cash_deposit', label: 'Depósito em dinheiro', manualAmountCents: manualFields.cashDepositCents },
    { bucket: 'check_deposit', label: 'Depósito em cheque', manualAmountCents: manualFields.checkDepositCents },
  ]

  const linkedMovementIds = new Set(cashboxLinks.map((l) => l.caixa_movimentacao_id))
  const availableById = new Map(availableMovements.map((m) => [m.id, m]))
  let hasAnyDivergence = false

  const buckets: BucketConfrontationRow[] = bucketDefinitions.map((def) => {
    const bucketLinks = cashboxLinks.filter((l) => l.link_bucket === def.bucket)
    const missingOrChanged = bucketLinks.filter((l) => {
      const current = availableById.get(l.caixa_movimentacao_id)
      return !current || current.valor_cents !== l.amount_cents || current.movement_date !== closingDate
    })

    const linkedSum = bucketLinks.reduce((sum, l) => sum + Number(l.amount_cents || 0), 0)

    if (def.manualAmountCents === null) {
      return {
        bucket: def.bucket,
        label: def.label,
        manualAmountCents: null,
        linkedMovementsCount: bucketLinks.length,
        linkedCashboxCents: linkedSum,
        differenceCents: null,
        isDivergent: false,
        links: bucketLinks,
        note: bucketLinks.length > 0
          ? 'Valor manual não informado; revise antes de comparar.'
          : 'Não informado manualmente.',
      }
    }

    if (bucketLinks.length === 0) {
      return {
        bucket: def.bucket,
        label: def.label,
        manualAmountCents: def.manualAmountCents,
        linkedMovementsCount: 0,
        linkedCashboxCents: 0,
        differenceCents: null,
        isDivergent: false,
        links: [],
        note: 'Sem comparação automática: nenhum movimento compatível do Livro Caixa foi vinculado.',
      }
    }

    if (missingOrChanged.length > 0) {
      hasAnyDivergence = true
      return {
        bucket: def.bucket,
        label: def.label,
        manualAmountCents: def.manualAmountCents,
        linkedMovementsCount: bucketLinks.length,
        linkedCashboxCents: linkedSum,
        differenceCents: def.manualAmountCents - linkedSum,
        isDivergent: true,
        links: bucketLinks,
        note: `${missingOrChanged.length} movimento(s) vinculado(s) alterado(s) ou excluído(s) no Livro Caixa após a seleção.`,
      }
    }

    const diff = def.manualAmountCents - linkedSum
    const isDivergent = diff !== 0
    if (isDivergent) hasAnyDivergence = true

    return {
      bucket: def.bucket,
      label: def.label,
      manualAmountCents: def.manualAmountCents,
      linkedMovementsCount: bucketLinks.length,
      linkedCashboxCents: linkedSum,
      differenceCents: diff,
      isDivergent,
      links: bucketLinks,
      note: isDivergent
        ? 'Divergência entre valor manual e soma dos movimentos vinculados.'
        : 'Conciliado com os movimentos vinculados do Livro Caixa.',
    }
  })

  const unlinkedCashboxEntries = availableMovements.filter((m) => !linkedMovementIds.has(m.id))

  let drawerCashComparison: CashboxComparisonSnapshot['drawerCashComparison']
  const manualDrawer = manualFields.cashRemainingCents

  if (cashboxQueryError) {
    drawerCashComparison = {
      manualAmountCents: manualDrawer,
      cashboxClosedCountCents: null,
      cashboxCountSource: 'no_closed_cashbox',
      countedAt: null,
      countedByUserId: null,
      countedByEmployeeId: null,
      countedByEmployeeName: null,
      differenceCents: null,
      comparable: false,
      isDivergent: false,
      note: `Falha ao consultar o fechamento de caixa: ${cashboxQueryError}`,
    }
  } else if (!closedCashboxSession || closedCashboxSession.status !== 'Fechado') {
    drawerCashComparison = {
      manualAmountCents: manualDrawer,
      cashboxClosedCountCents: null,
      cashboxCountSource: 'no_closed_cashbox',
      countedAt: null,
      countedByUserId: null,
      countedByEmployeeId: null,
      countedByEmployeeName: null,
      differenceCents: null,
      comparable: false,
      isDivergent: false,
      note: 'Sem comparação: não há fechamento contado no Livro Caixa para esta data.',
    }
  } else {
    const parsedCountedMs = closedCashboxSession.closing_counted_at
      ? Date.parse(closedCashboxSession.closing_counted_at)
      : Number.NaN
    const countedDate = Number.isFinite(parsedCountedMs)
      ? toSaoPauloIsoDate(closedCashboxSession.closing_counted_at!)
      : null
    const countedOnWrongDay = closedCashboxSession.closing_count_source === 'manual_count'
      && Boolean(countedDate)
      && countedDate !== closingDate
    const hasSaldoFinal =
      closedCashboxSession.saldo_final !== null &&
      closedCashboxSession.saldo_final !== undefined &&
      closedCashboxSession.saldo_final !== '' &&
      Number.isFinite(Number(closedCashboxSession.saldo_final))
    const hasCountedAuthor = Boolean(
      closedCashboxSession.closing_counted_by_user_id ||
      closedCashboxSession.closing_counted_by_employee_id
    )
    const missingManualProof =
      closedCashboxSession.closing_count_source === 'manual_count' &&
      (!countedDate || !hasCountedAuthor || !hasSaldoFinal)

    if (closedCashboxSession.closing_count_source !== 'manual_count' || countedOnWrongDay || missingManualProof) {
      const sourceKind = closedCashboxSession.closing_count_source === 'auto_closed_on_opening'
        ? 'auto_closed_on_opening'
        : closedCashboxSession.closing_count_source === 'inherited'
          ? 'inherited'
          : 'legacy_unknown'
      drawerCashComparison = {
        manualAmountCents: manualDrawer,
        cashboxClosedCountCents: hasSaldoFinal ? toCents(closedCashboxSession.saldo_final) : null,
        cashboxCountSource: countedOnWrongDay || missingManualProof ? 'legacy_unknown' : sourceKind,
        countedAt: closedCashboxSession.closing_counted_at || closedCashboxSession.data_fechamento,
        countedByUserId: closedCashboxSession.closing_counted_by_user_id,
        countedByEmployeeId: closedCashboxSession.closing_counted_by_employee_id,
        countedByEmployeeName: closedCashboxSession.closing_counted_by_employee_name || null,
        differenceCents: null,
        comparable: false,
        isDivergent: false,
        note: countedOnWrongDay
          ? `Sem comparação: contagem do caixa registrada em data civil diferente (${formatIsoDateToBr(countedDate!)}).`
          : missingManualProof
            ? 'Sem comparação: contagem manual do caixa sem carimbo de data/hora, autor registrado ou saldo final válido.'
            : sourceKind === 'auto_closed_on_opening'
              ? 'Sem comparação: o caixa foi fechado automaticamente ao abrir o caixa seguinte (saldo herdado, não é contagem efetiva da gaveta).'
              : 'Sem comparação: o saldo final registrado no Livro Caixa não possui origem comprovada como contagem manual da gaveta.',
      }
    } else if (manualDrawer === null) {
      drawerCashComparison = {
        manualAmountCents: null,
        cashboxClosedCountCents: toCents(closedCashboxSession.saldo_final),
        cashboxCountSource: 'manual_count',
        countedAt: closedCashboxSession.closing_counted_at || closedCashboxSession.data_fechamento,
        countedByUserId: closedCashboxSession.closing_counted_by_user_id,
        countedByEmployeeId: closedCashboxSession.closing_counted_by_employee_id,
        countedByEmployeeName: closedCashboxSession.closing_counted_by_employee_name || null,
        differenceCents: null,
        comparable: false,
        isDivergent: false,
        note: 'Contagem manual registrada no Livro Caixa disponível; valor na gaveta ainda não informado no fechamento diário.',
      }
    } else {
      const cashboxCents = toCents(closedCashboxSession.saldo_final)
      const diff = manualDrawer - cashboxCents
      const isDiv = diff !== 0
      if (isDiv) hasAnyDivergence = true

      drawerCashComparison = {
        manualAmountCents: manualDrawer,
        cashboxClosedCountCents: cashboxCents,
        cashboxCountSource: 'manual_count',
        countedAt: closedCashboxSession.closing_counted_at || closedCashboxSession.data_fechamento,
        countedByUserId: closedCashboxSession.closing_counted_by_user_id,
        countedByEmployeeId: closedCashboxSession.closing_counted_by_employee_id,
        countedByEmployeeName: closedCashboxSession.closing_counted_by_employee_name || null,
        differenceCents: diff,
        comparable: true,
        isDivergent: isDiv,
        note: isDiv
          ? 'Divergência entre dinheiro informado na gaveta e contagem manual registrada no Livro Caixa.'
          : 'Dinheiro na gaveta confere com a contagem manual do Livro Caixa.',
      }
    }
  }

  return {
    buckets,
    unlinkedCashboxEntries,
    drawerCashComparison,
    hasAnyDivergence,
    queryError: cashboxQueryError || null,
  }
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
}

export function computeDailyClosingFingerprint(payload: {
  closingDate: string
  salesOfDay: DailyClosingSummary['salesOfDay']
  receiptsOfDay: DailyClosingSummary['receiptsOfDay']
  salesDetails: DailyClosingSummary['salesDetails']
  comparatives: DailyClosingSummary['comparatives']
  coverage: CoverageEntry[]
  cashboxLinks: CashboxMovementLinkInput[]
  manualFields: ManualClosingFields
  cashboxComparison: CashboxComparisonSnapshot
}): string {
  return createHash('sha256')
    .update(stableStringify(payload))
    .digest('hex')
}

export function calculateDailyClosing(input: CalculatorInput): {
  summary: DailyClosingSummary
  monthSales: Pick<DailyClosingSummary['salesOfDay'], 'cashSales' | 'installmentPlanSales'>
  cashboxComparison: CashboxComparisonSnapshot
} {
  const ranges = getComparativePeriodRanges(input.closingDate)
  const markers = input.coverageMarkers

  // Coverage per source & interval
  const dayEventsCov = evaluateSourceCoverage(markers, 'sales_events', 'sale_lifecycle_events', input.closingDate, input.closingDate, input.day.queryErrors.events)
  const dayPaymentsCov = evaluateSourceCoverage(markers, 'receipts_direct', 'pagamentos', input.closingDate, input.closingDate, input.day.queryErrors.payments)
  const dayInstallmentsCov = evaluateSourceCoverage(markers, 'receipts_installments', 'installment_receipt_operations', input.closingDate, input.closingDate, input.day.queryErrors.installmentOps)
  const dayPixCov = evaluateSourceCoverage(markers, 'pix_settlement', 'pix_charges', input.closingDate, input.closingDate, input.day.queryErrors.pixPending)
  const dayReversalsCov = evaluateSourceCoverage(markers, 'reversals', 'reversals_and_returns', input.closingDate, input.closingDate, input.day.queryErrors.reversals)

  const salesDayAgg = aggregateSalesEventsForPeriod(input.day, dayEventsCov)
  const receiptsDayAgg = aggregateReceiptsForPeriod(input.day, dayPaymentsCov, dayInstallmentsCov, dayPixCov, dayReversalsCov)

  // Comparative aggregations
  const mtdEventsCov = evaluateSourceCoverage(markers, 'sales_events', 'sale_lifecycle_events', ranges.currentMonth.startDate, ranges.currentMonth.endDate, input.currentMonth.queryErrors.events)
  const prevMonthEventsCov = evaluateSourceCoverage(markers, 'sales_events', 'sale_lifecycle_events', ranges.previousMonth.startDate, ranges.previousMonth.endDate, input.previousMonth.queryErrors.events)
  const prevYearEventsCov = evaluateSourceCoverage(markers, 'sales_events', 'sale_lifecycle_events', ranges.previousYearMonth.startDate, ranges.previousYearMonth.endDate, input.previousYearMonth.queryErrors.events)
  const prevDayEventsCov = evaluateSourceCoverage(markers, 'sales_events', 'sale_lifecycle_events', ranges.previousDay.date, ranges.previousDay.date, input.previousDay.queryErrors.events)
  const prevWeekEventsCov = evaluateSourceCoverage(markers, 'sales_events', 'sale_lifecycle_events', ranges.previousWeekSameWeekday.date, ranges.previousWeekSameWeekday.date, input.previousWeekWeekday.queryErrors.events)

  const mtdPaymentsCov = evaluateSourceCoverage(markers, 'receipts_direct', 'pagamentos', ranges.currentMonth.startDate, ranges.currentMonth.endDate, input.currentMonth.queryErrors.payments)
  const mtdInstallmentsCov = evaluateSourceCoverage(markers, 'receipts_installments', 'installment_receipt_operations', ranges.currentMonth.startDate, ranges.currentMonth.endDate, input.currentMonth.queryErrors.installmentOps)
  const mtdPixCov = evaluateSourceCoverage(markers, 'pix_settlement', 'pix_charges', ranges.currentMonth.startDate, ranges.currentMonth.endDate, input.currentMonth.queryErrors.pixPending)
  const prevMonthPaymentsCov = evaluateSourceCoverage(markers, 'receipts_direct', 'pagamentos', ranges.previousMonth.startDate, ranges.previousMonth.endDate, input.previousMonth.queryErrors.payments)
  const prevMonthInstallmentsCov = evaluateSourceCoverage(markers, 'receipts_installments', 'installment_receipt_operations', ranges.previousMonth.startDate, ranges.previousMonth.endDate, input.previousMonth.queryErrors.installmentOps)
  const prevMonthPixCov = evaluateSourceCoverage(markers, 'pix_settlement', 'pix_charges', ranges.previousMonth.startDate, ranges.previousMonth.endDate, input.previousMonth.queryErrors.pixPending)
  const prevYearPaymentsCov = evaluateSourceCoverage(markers, 'receipts_direct', 'pagamentos', ranges.previousYearMonth.startDate, ranges.previousYearMonth.endDate, input.previousYearMonth.queryErrors.payments)
  const prevYearInstallmentsCov = evaluateSourceCoverage(markers, 'receipts_installments', 'installment_receipt_operations', ranges.previousYearMonth.startDate, ranges.previousYearMonth.endDate, input.previousYearMonth.queryErrors.installmentOps)
  const prevYearPixCov = evaluateSourceCoverage(markers, 'pix_settlement', 'pix_charges', ranges.previousYearMonth.startDate, ranges.previousYearMonth.endDate, input.previousYearMonth.queryErrors.pixPending)

  const mtdSales = aggregateSalesEventsForPeriod(input.currentMonth, mtdEventsCov)
  const prevMonthSales = aggregateSalesEventsForPeriod(input.previousMonth, prevMonthEventsCov)
  const prevYearSales = aggregateSalesEventsForPeriod(input.previousYearMonth, prevYearEventsCov)
  const prevDaySales = aggregateSalesEventsForPeriod(input.previousDay, prevDayEventsCov)
  const prevWeekSales = aggregateSalesEventsForPeriod(input.previousWeekWeekday, prevWeekEventsCov)

  const mtdReceipts = aggregateReceiptsForPeriod(input.currentMonth, mtdPaymentsCov, mtdInstallmentsCov, mtdPixCov, { status: 'complete', reason: null })
  const prevMonthReceipts = aggregateReceiptsForPeriod(input.previousMonth, prevMonthPaymentsCov, prevMonthInstallmentsCov, prevMonthPixCov, { status: 'complete', reason: null })
  const prevYearReceipts = aggregateReceiptsForPeriod(input.previousYearMonth, prevYearPaymentsCov, prevYearInstallmentsCov, prevYearPixCov, { status: 'complete', reason: null })

  const comparatives: ComparativeMetric[] = [
    buildComparativeMetric(
      'mtd_vs_prev_month',
      ranges.isFullMonthComparison ? 'Vendas: Mês completo vs Mês anterior completo' : 'Vendas: Acumulado do mês vs Mês anterior',
      ranges.currentMonth.label,
      ranges.previousMonth.label,
      mtdSales.closedNetAmount,
      prevMonthSales.closedNetAmount
    ),
    buildComparativeMetric(
      'mtd_vs_prev_year',
      ranges.isFullMonthComparison ? 'Vendas: Mês completo vs Mesmo mês do ano anterior' : 'Vendas: Acumulado do mês vs Ano anterior',
      ranges.currentMonth.label,
      ranges.previousYearMonth.label,
      mtdSales.closedNetAmount,
      prevYearSales.closedNetAmount
    ),
    buildComparativeMetric(
      'cash_mtd_vs_prev_month',
      ranges.isFullMonthComparison ? 'Caixa Monetário: Mês completo vs Mês anterior completo' : 'Caixa Monetário: Acumulado do mês vs Mês anterior',
      ranges.currentMonth.label,
      ranges.previousMonth.label,
      mtdReceipts.monetaryCashInTotal,
      prevMonthReceipts.monetaryCashInTotal
    ),
    buildComparativeMetric(
      'cash_mtd_vs_prev_year',
      ranges.isFullMonthComparison ? 'Caixa Monetário: Mês completo vs Mesmo mês do ano anterior' : 'Caixa Monetário: Acumulado do mês vs Ano anterior',
      ranges.currentMonth.label,
      ranges.previousYearMonth.label,
      mtdReceipts.monetaryCashInTotal,
      prevYearReceipts.monetaryCashInTotal
    ),
    buildComparativeMetric(
      'day_vs_prev_day',
      'Vendas do dia vs Dia anterior',
      formatIsoDateToBr(input.closingDate),
      ranges.previousDay.label,
      salesDayAgg.closedNetAmount,
      prevDaySales.closedNetAmount
    ),
    buildComparativeMetric(
      'day_vs_last_week_weekday',
      'Vendas do dia vs Mesmo dia da semana passada',
      formatIsoDateToBr(input.closingDate),
      ranges.previousWeekSameWeekday.label,
      salesDayAgg.closedNetAmount,
      prevWeekSales.closedNetAmount
    ),
  ]

  const coverage: CoverageEntry[] = [
    {
      metricKey: 'sales_events',
      source: 'sale_lifecycle_events',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayEventsCov.status,
      reason: dayEventsCov.reason,
      markerStart: dayEventsCov.markerStart,
      contractVersion: dayEventsCov.contractVersion,
    },
    {
      metricKey: 'receipts_direct',
      source: 'pagamentos',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayPaymentsCov.status,
      reason: dayPaymentsCov.reason,
      markerStart: dayPaymentsCov.markerStart,
      contractVersion: dayPaymentsCov.contractVersion,
    },
    {
      metricKey: 'receipts_installments',
      source: 'installment_receipt_operations',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayInstallmentsCov.status,
      reason: dayInstallmentsCov.reason,
      markerStart: dayInstallmentsCov.markerStart,
      contractVersion: dayInstallmentsCov.contractVersion,
    },
    {
      metricKey: 'pix_settlement',
      source: 'pix_charges',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayPixCov.status,
      reason: dayPixCov.reason,
      markerStart: dayPixCov.markerStart,
      contractVersion: dayPixCov.contractVersion,
    },
    {
      metricKey: 'reversals',
      source: 'reversals_and_returns',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayReversalsCov.status,
      reason: dayReversalsCov.reason,
      markerStart: dayReversalsCov.markerStart,
      contractVersion: dayReversalsCov.contractVersion,
    },
    {
      metricKey: 'comparative_prev_month',
      source: 'sale_lifecycle_events',
      intervalLabel: ranges.previousMonth.label,
      status: prevMonthEventsCov.status,
      reason: prevMonthEventsCov.reason,
      markerStart: prevMonthEventsCov.markerStart,
      contractVersion: prevMonthEventsCov.contractVersion,
    },
    {
      metricKey: 'comparative_prev_year',
      source: 'sale_lifecycle_events',
      intervalLabel: ranges.previousYearMonth.label,
      status: prevYearEventsCov.status,
      reason: prevYearEventsCov.reason,
      markerStart: prevYearEventsCov.markerStart,
      contractVersion: prevYearEventsCov.contractVersion,
    },
  ]

  if (input.day.queryErrors.indications) {
    coverage.push({
      metricKey: 'indications',
      source: 'vendas',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: 'unavailable',
      reason: `Falha ao consultar indicações do dia: ${input.day.queryErrors.indications}`,
    })
  }
  if (input.day.queryErrors.salesDetails) {
    coverage.push({
      metricKey: 'sales_details',
      source: 'vendas_itens_financiamento',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: 'unavailable',
      reason: `Falha ao consultar detalhamento complementar das vendas: ${input.day.queryErrors.salesDetails}`,
    })
  }

  const overallCoverageStatus = combineCoverage(coverage.map((c) => c.status))
  const warnings: string[] = []
  for (const c of coverage) {
    if (c.status !== 'complete' && c.reason) {
      warnings.push(`${c.metricKey} (${c.intervalLabel}): ${c.reason}`)
    }
  }
  if (salesDayAgg.unprovedReopenedCount > 0) {
    warnings.push(`${salesDayAgg.unprovedReopenedCount} reabertura(s) legada(s) sem valor líquido comprovado no dia.`)
  }
  if (receiptsDayAgg.pixPendingReconciliation.count > 0) {
    warnings.push(
      `${receiptsDayAgg.pixPendingReconciliation.count} cobrança(s) Pix confirmada(s) no provedor ainda sem baixa vinculada no sistema.`
    )
    const uncertainPixCount = receiptsDayAgg.pixPendingReconciliation.charges.filter((c) => c.dateUncertain).length
    if (uncertainPixCount > 0) {
      warnings.push(
        `${uncertainPixCount} cobrança(s) Pix pendente(s) sem timestamp de liquidação no provedor; alocadas provisoriamente pela data de pagamento/criação.`
      )
    }
  }
  if (receiptsDayAgg.byMethod.pixUnverifiedSettlement.count > 0) {
    warnings.push(
      `${receiptsDayAgg.byMethod.pixUnverifiedSettlement.count} recebimento(s) Pix baixado(s) sem prova completa do provedor (exibido fora do total monetário diário).`
    )
  }

  const salesOfDay: DailyClosingSummary['salesOfDay'] = {
    openedCount: salesDayAgg.openedCount,
    closedGrossAmount: salesDayAgg.closedGrossAmount,
    closedNetAmount: salesDayAgg.closedNetAmount,
    reopenedCount: salesDayAgg.reopenedCount,
    reopenedAmountCents: salesDayAgg.reopenedAmountCents,
    reclosedCount: salesDayAgg.reclosedCount,
    reclosedAmountCents: salesDayAgg.reclosedAmountCents,
    cashSales: salesDayAgg.cashSales,
    installmentPlanSales: salesDayAgg.installmentPlanSales,
    cancelledSales: salesDayAgg.cancelledSales,
    returnedSales: salesDayAgg.returnedSales,
    provisionalPixDiscardedCount: salesDayAgg.provisionalPixDiscardedCount,
    averageTicket: salesDayAgg.averageTicket,
    indicatedBy: summarizeIndicatedBy(input.day.saleIndications, input.day.queryErrors.indications),
  }

  const cashboxComparison = buildCashboxComparison({
    closingDate: input.closingDate,
    manualFields: input.manualFields,
    cashboxLinks: input.cashboxLinks,
    availableMovements: input.availableMovements,
    closedCashboxSession: input.closedCashboxSession,
    cashboxQueryError: input.cashboxQueryError,
  })

  if (cashboxComparison.hasAnyDivergence) {
    warnings.push('Há divergências apontadas no confronto entre valores manuais e Livro Caixa (marcadas em amarelo).')
  }

  const salesDetails = input.day.salesDetails || []
  const receiptsOfDay: DailyClosingSummary['receiptsOfDay'] = {
    appliedPaymentsTotal: receiptsDayAgg.appliedPaymentsTotal,
    monetaryCashInTotal: receiptsDayAgg.monetaryCashInTotal,
    storeCreditApplied: receiptsDayAgg.storeCreditApplied,
    byMethod: receiptsDayAgg.byMethod,
    directByMethod: receiptsDayAgg.directByMethod,
    installmentsByMethod: receiptsDayAgg.installmentsByMethod,
    installmentReceipts: receiptsDayAgg.installmentReceipts,
    pixPendingReconciliation: receiptsDayAgg.pixPendingReconciliation,
    reversalsAndRefunds: receiptsDayAgg.reversalsAndRefunds,
    reversalsBreakdown: receiptsDayAgg.reversalsBreakdown,
  }

  const sourceFingerprint = computeDailyClosingFingerprint({
    closingDate: input.closingDate,
    salesOfDay,
    receiptsOfDay,
    salesDetails,
    comparatives,
    coverage,
    cashboxLinks: input.cashboxLinks,
    manualFields: input.manualFields,
    cashboxComparison,
  })

  return {
    monthSales: { cashSales: mtdSales.cashSales, installmentPlanSales: mtdSales.installmentPlanSales },
    summary: {
      closingDate: input.closingDate,
      timezone: 'America/Sao_Paulo',
      calculatedAt: input.calculatedAt || new Date().toISOString(),
      salesOfDay,
      receiptsOfDay,
      salesDetails,
      comparatives,
      coverage,
      overallCoverageStatus,
      warnings,
      sourceFingerprint,
    },
    cashboxComparison,
  }
}

export function buildPeriodDateList(startDate: string, endDate: string): string[] {
  const out: string[] = []
  let curr = startDate
  while (curr <= endDate) {
    out.push(curr)
    curr = addDaysToIsoDate(curr, 1)
  }
  return out
}
