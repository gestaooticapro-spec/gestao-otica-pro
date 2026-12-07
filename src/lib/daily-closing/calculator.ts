import { createHash } from 'node:crypto'
import {
  addDaysToIsoDate,
  formatIsoDateToBr,
  getComparativePeriodRanges,
  toSaoPauloIsoDate,
} from '@/lib/daily-closing/dates'
import type {
  BucketConfrontationRow,
  CashboxComparisonSnapshot,
  CashboxLinkBucket,
  CashboxMovementCandidate,
  CashboxMovementLinkInput,
  ComparativeMetric,
  CoverageEntry,
  CoverageStatus,
  DailyClosingSummary,
  IndicatedByRankingItem,
  ManualClosingFields,
  MetricState,
  MetricValue,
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
}

export type PixPendingChargeRecord = {
  id: number
  venda_id: number | null
  amount: number | string
  paid_at: string | null
  provider_settled_at?: string | null
  settlement_status?: string | null
  status: string
}

export type FinancialReversalRecord = {
  id: number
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
  installmentOps: InstallmentReceiptOperationRecord[]
  pixPendingCharges: PixPendingChargeRecord[]
  reversals: FinancialReversalRecord[]
  saleIndications: SaleIndicationRecord[]
  queryErrors: {
    events?: string | null
    payments?: string | null
    installmentOps?: string | null
    pixPending?: string | null
    reversals?: string | null
    indications?: string | null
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
    .trim()
}

export function isStoreCreditMethod(method: string | null | undefined): boolean {
  const norm = normalizePaymentMethod(method)
  return norm.includes('credito em loja') || norm.includes('credito_loja') || norm.includes('store_credit')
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
): { status: CoverageStatus; reason: string | null; markerStart: string | null } {
  if (queryError) {
    return {
      status: 'unavailable',
      reason: `Falha na consulta da fonte (${sourceKey}): ${queryError}`,
      markerStart: null,
    }
  }

  const marker = markers.find((m) => m.metric_key === metricKey && m.source_key === sourceKey)
    || markers.find((m) => m.metric_key === 'all' && m.source_key === sourceKey)
    || markers.find((m) => m.metric_key === metricKey && m.source_key === 'all')

  if (!marker || !marker.is_active) {
    return {
      status: 'unavailable',
      reason: marker?.reason || `Cobertura não certificada para ${sourceKey} neste período.`,
      markerStart: marker?.coverage_started_at || null,
    }
  }

  const markerStartDate = toSaoPauloIsoDate(marker.coverage_started_at)
  if (!markerStartDate) {
    return {
      status: 'unavailable',
      reason: `Data inicial de cobertura inválida para ${sourceKey}.`,
      markerStart: marker.coverage_started_at,
    }
  }

  if (markerStartDate > endDate) {
    return {
      status: 'unavailable',
      reason: `O intervalo (${formatIsoDateToBr(startDate)} a ${formatIsoDateToBr(endDate)}) antecede o início da cobertura em ${formatIsoDateToBr(markerStartDate)}.`,
      markerStart: marker.coverage_started_at,
    }
  }

  let status: CoverageStatus = markerStartDate > startDate ? 'partial' : 'complete'
  let reason: string | null = markerStartDate > startDate
    ? `Cobertura parcial: captura iniciada em ${formatIsoDateToBr(markerStartDate)}.`
    : null

  if (marker.suspended_from) {
    const suspStartDate = toSaoPauloIsoDate(marker.suspended_from)
    const suspEndDate = marker.suspended_until ? toSaoPauloIsoDate(marker.suspended_until) : null
    const overlaps = (!suspEndDate || suspEndDate >= startDate) && suspStartDate <= endDate
    if (overlaps) {
      if (suspStartDate <= startDate && (!suspEndDate || suspEndDate >= endDate)) {
        return {
          status: 'unavailable',
          reason: marker.reason || `Cobertura suspensa em todo o intervalo para ${sourceKey}.`,
          markerStart: marker.coverage_started_at,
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
    return {
      state: 'unavailable',
      amountCents: null,
      count,
      coverage: 'unavailable',
      reason: reason || 'Histórico indisponível ou falha de leitura.',
      breakdown,
    }
  }
  if (coverage === 'partial') {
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
  if (coverage.status === 'unavailable') {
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
        const absAmt = Math.abs(Number(ev.signed_amount_cents || 0))
        reopenedCount += 1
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
  const compCoverage: CoverageStatus = unprovedCompositionCount > 0 && coverage.status === 'complete'
    ? 'partial'
    : coverage.status

  const compReason = unprovedCompositionCount > 0
    ? `${unprovedCompositionCount} evento(s) sem composição à vista/carnê comprovada.`
    : coverage.reason

  const ticketCoverage: CoverageStatus = coverage.status === 'complete' && netClosedCount > 0
    ? 'complete'
    : coverage.status === 'partial'
      ? 'partial'
      : netClosedCount <= 0 && netOpsCount > 0
        ? 'unavailable'
        : coverage.status

  const ticketValueCents = ticketCoverage === 'unavailable'
    ? null
    : netClosedCount > 0
      ? Math.round(netClosedCents / netClosedCount)
      : 0

  return {
    openedCount,
    closedGrossAmount: buildMetricValue(grossClosedCents, grossClosedCount, coverage.status, coverage.reason),
    closedNetAmount: buildMetricValue(netClosedCents, netOpsCount, coverage.status, coverage.reason),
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
        : coverage.reason
    ),
    netClosedSaleCount: netClosedCount,
  }
}

function aggregateReceiptsForPeriod(
  period: PeriodSourceData,
  paymentsCov: { status: CoverageStatus; reason: string | null },
  installmentsCov: { status: CoverageStatus; reason: string | null },
  pixCov: { status: CoverageStatus; reason: string | null },
  reversalsCov: { status: CoverageStatus; reason: string | null }
) {
  const anyReceiptUnavailable = paymentsCov.status === 'unavailable' || installmentsCov.status === 'unavailable'
  const receiptCombinedCoverage = combineCoverage([paymentsCov.status, installmentsCov.status])

  // Deduplicate direct payments (exclude child rows linked to installment_receipt_operations)
  const uniquePayments = new Map<number, DirectPaymentRecord>()
  const childPaymentsByOpId = new Map<number, DirectPaymentRecord[]>()
  for (const p of period.payments) {
    if (p.receipt_operation_id !== null) {
      const existing = childPaymentsByOpId.get(p.receipt_operation_id) || []
      if (!existing.some((x) => x.id === p.id)) existing.push(p)
      childPaymentsByOpId.set(p.receipt_operation_id, existing)
      continue
    }
    if (p.parcela_id !== null) continue
    uniquePayments.set(p.id, p)
  }

  // Deduplicate installment receipt operations
  const uniqueInstallments = new Map<number, InstallmentReceiptOperationRecord>()
  for (const op of period.installmentOps) {
    if (op.reversed_at) continue
    uniqueInstallments.set(op.id, op)
  }

  let cashCents = 0
  let cashCount = 0
  let pixVerifiedCents = 0
  let pixVerifiedCount = 0
  let pixUnverifiedCents = 0
  let pixUnverifiedCount = 0
  let debitCents = 0
  let debitCount = 0
  let creditCardCents = 0
  let creditCardCount = 0
  let storeCreditCents = 0
  let storeCreditCount = 0
  let otherCents = 0
  let otherCount = 0

  for (const p of uniquePayments.values()) {
    const cents = toCents(p.valor_pago)
    if (cents <= 0) continue

    if (p.is_pix_integrated) {
      if (p.pix_settlement_origin === 'provider_verified' && p.pix_provider_settled_at) {
        const settledDate = toSaoPauloIsoDate(p.pix_provider_settled_at)
        if (settledDate >= period.startDate && settledDate <= period.endDate) {
          pixVerifiedCents += cents
          pixVerifiedCount += 1
        }
      } else {
        // Settled without verified provider timestamp: shown separately, excluded from daily monetary total
        pixUnverifiedCents += cents
        pixUnverifiedCount += 1
      }
      continue
    }

    const bucket = classifyPaymentMethodBucket(p.forma_pagamento)
    switch (bucket) {
      case 'storeCredit':
        storeCreditCents += cents
        storeCreditCount += 1
        break
      case 'cash':
        cashCents += cents
        cashCount += 1
        break
      case 'pix':
        pixVerifiedCents += cents
        pixVerifiedCount += 1
        break
      case 'debit':
        debitCents += cents
        debitCount += 1
        break
      case 'creditCard':
        creditCardCents += cents
        creditCardCount += 1
        break
      default:
        otherCents += cents
        otherCount += 1
        break
    }
  }

  let installmentTotalCents = 0
  let installmentInterestCents = 0
  let installmentOpCount = 0

  const addBucketAmount = (bucket: ReturnType<typeof classifyPaymentMethodBucket>, amount: number, countDelta = 1) => {
    switch (bucket) {
      case 'storeCredit':
        storeCreditCents += amount
        storeCreditCount += countDelta
        break
      case 'cash':
        cashCents += amount
        cashCount += countDelta
        break
      case 'pix':
        pixVerifiedCents += amount
        pixVerifiedCount += countDelta
        break
      case 'debit':
        debitCents += amount
        debitCount += countDelta
        break
      case 'creditCard':
        creditCardCents += amount
        creditCardCount += countDelta
        break
      default:
        otherCents += amount
        otherCount += countDelta
        break
    }
  }

  for (const op of uniqueInstallments.values()) {
    const receivedCents = toCents(op.received_amount)
    const interestCents = toCents(op.interest_amount)
    if (receivedCents <= 0) continue

    if (op.is_pix_integrated) {
      if (op.pix_settlement_origin === 'provider_verified' && op.pix_provider_settled_at) {
        const settledDate = toSaoPauloIsoDate(op.pix_provider_settled_at)
        if (settledDate >= period.startDate && settledDate <= period.endDate) {
          pixVerifiedCents += receivedCents
          pixVerifiedCount += 1
          installmentTotalCents += receivedCents
          installmentInterestCents += interestCents
          installmentOpCount += 1
        }
      } else {
        pixUnverifiedCents += receivedCents
        pixUnverifiedCount += 1
      }
      continue
    }

    installmentTotalCents += receivedCents
    installmentInterestCents += interestCents
    installmentOpCount += 1

    const childRows = childPaymentsByOpId.get(op.id) || []
    const childSum = childRows.reduce((sum, row) => sum + toCents(row.valor_pago), 0)
    if (childRows.length > 0 && childSum === receivedCents) {
      childRows.forEach((child) => {
        const childCents = toCents(child.valor_pago)
        if (childCents <= 0) return
        addBucketAmount(classifyPaymentMethodBucket(child.forma_pagamento), childCents, 1)
      })
    } else {
      const rawMethods = String(op.payment_methods || '')
      const isMixedUnreconciled = /[,/+]/.test(rawMethods)
      const bucket = isMixedUnreconciled ? 'other' : classifyPaymentMethodBucket(rawMethods)
      addBucketAmount(bucket, receivedCents, 1)
    }
  }

  // Confirmed Pix pending settlement (excluded from settled receipts)
  const pendingCharges = period.pixPendingCharges.filter(
    (c) => c.status === 'PAID' && c.settlement_status !== 'COMPLETED'
  )
  const pendingCents = pendingCharges.reduce((acc, c) => acc + toCents(c.amount), 0)

  const uniqueReversals = new Map<number, FinancialReversalRecord>()
  for (const rev of period.reversals) {
    uniqueReversals.set(rev.id, rev)
  }
  let reversalsCents = 0
  let reversalsCount = 0
  for (const rev of uniqueReversals.values()) {
    reversalsCents += Math.abs(rev.amount_cents)
    reversalsCount += 1
  }

  const monetaryCashCents = cashCents + pixVerifiedCents + debitCents + creditCardCents + otherCents
  const monetaryOpsCount = cashCount + pixVerifiedCount + debitCount + creditCardCount + otherCount
  const appliedPaymentsCents = monetaryCashCents + storeCreditCents
  const appliedOpsCount = monetaryOpsCount + storeCreditCount

  const installmentPrincipalCents = Math.max(0, installmentTotalCents - installmentInterestCents)

  return {
    appliedPaymentsTotal: anyReceiptUnavailable && receiptCombinedCoverage === 'unavailable'
      ? buildMetricValue(null, 0, 'unavailable', paymentsCov.reason || installmentsCov.reason)
      : buildMetricValue(appliedPaymentsCents, appliedOpsCount, receiptCombinedCoverage, paymentsCov.reason || installmentsCov.reason),
    monetaryCashInTotal: anyReceiptUnavailable && receiptCombinedCoverage === 'unavailable'
      ? buildMetricValue(null, 0, 'unavailable', paymentsCov.reason || installmentsCov.reason)
      : buildMetricValue(monetaryCashCents, monetaryOpsCount, receiptCombinedCoverage, paymentsCov.reason || installmentsCov.reason),
    storeCreditApplied: buildMetricValue(
      paymentsCov.status === 'unavailable' ? null : storeCreditCents,
      storeCreditCount,
      paymentsCov.status,
      paymentsCov.reason
    ),
    byMethod: {
      cash: buildMetricValue(cashCents, cashCount, receiptCombinedCoverage, paymentsCov.reason || installmentsCov.reason),
      pixVerified: buildMetricValue(pixVerifiedCents, pixVerifiedCount, combineCoverage([receiptCombinedCoverage, pixCov.status]), pixCov.reason),
      pixUnverifiedSettlement: buildMetricValue(
        pixUnverifiedCents,
        pixUnverifiedCount,
        pixCov.status === 'unavailable' ? 'unavailable' : pixUnverifiedCount > 0 ? 'partial' : 'complete',
        pixUnverifiedCount > 0
          ? 'Baixas Pix sem instante autenticado do provedor: exibidas separadamente sem compor o total monetário do dia.'
          : null
      ),
      debit: buildMetricValue(debitCents, debitCount, receiptCombinedCoverage),
      creditCard: buildMetricValue(creditCardCents, creditCardCount, receiptCombinedCoverage),
      other: buildMetricValue(otherCents, otherCount, receiptCombinedCoverage),
    },
    installmentReceipts: {
      totalReceived: buildMetricValue(
        installmentsCov.status === 'unavailable' ? null : installmentTotalCents,
        installmentOpCount,
        installmentsCov.status,
        installmentsCov.reason
      ),
      principalCents: installmentsCov.status === 'unavailable' ? null : installmentPrincipalCents,
      interestCents: installmentsCov.status === 'unavailable' ? null : installmentInterestCents,
      operationsCount: installmentOpCount,
    },
    pixPendingReconciliation: {
      count: pendingCharges.length,
      amountCents: pendingCents,
      charges: pendingCharges.map((c) => ({
        id: c.id,
        vendaId: c.venda_id,
        amountCents: toCents(c.amount),
        paidAt: c.provider_settled_at || c.paid_at || null,
      })),
      note: pendingCharges.length > 0
        ? 'Cobranças Pix confirmadas no provedor aguardando baixa no sistema (conciliação pendente).'
        : null,
    },
    reversalsAndRefunds: buildMetricValue(
      reversalsCov.status === 'unavailable' ? null : reversalsCents,
      reversalsCount,
      reversalsCov.status,
      reversalsCov.reason
    ),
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

function summarizeIndicatedBy(indications: SaleIndicationRecord[]) {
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
  } else if (closedCashboxSession.closing_count_source !== 'manual_count') {
    const sourceKind = closedCashboxSession.closing_count_source === 'auto_closed_on_opening'
      ? 'auto_closed_on_opening'
      : closedCashboxSession.closing_count_source === 'inherited'
        ? 'inherited'
        : 'legacy_unknown'
    drawerCashComparison = {
      manualAmountCents: manualDrawer,
      cashboxClosedCountCents: closedCashboxSession.saldo_final !== null ? toCents(closedCashboxSession.saldo_final) : null,
      cashboxCountSource: sourceKind,
      countedAt: closedCashboxSession.closing_counted_at || closedCashboxSession.data_fechamento,
      countedByUserId: closedCashboxSession.closing_counted_by_user_id,
      countedByEmployeeId: closedCashboxSession.closing_counted_by_employee_id,
      countedByEmployeeName: closedCashboxSession.closing_counted_by_employee_name || null,
      differenceCents: null,
      comparable: false,
      isDivergent: false,
      note: sourceKind === 'auto_closed_on_opening'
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
  comparatives: DailyClosingSummary['comparatives']
  manualFields: ManualClosingFields
  cashboxComparison: CashboxComparisonSnapshot
}): string {
  return createHash('sha256')
    .update(stableStringify(payload))
    .digest('hex')
}

export function calculateDailyClosing(input: CalculatorInput): {
  summary: DailyClosingSummary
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

  const mtdSales = aggregateSalesEventsForPeriod(input.currentMonth, mtdEventsCov)
  const prevMonthSales = aggregateSalesEventsForPeriod(input.previousMonth, prevMonthEventsCov)
  const prevYearSales = aggregateSalesEventsForPeriod(input.previousYearMonth, prevYearEventsCov)
  const prevDaySales = aggregateSalesEventsForPeriod(input.previousDay, prevDayEventsCov)
  const prevWeekSales = aggregateSalesEventsForPeriod(input.previousWeekWeekday, prevWeekEventsCov)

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
    },
    {
      metricKey: 'receipts_direct',
      source: 'pagamentos',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayPaymentsCov.status,
      reason: dayPaymentsCov.reason,
      markerStart: dayPaymentsCov.markerStart,
    },
    {
      metricKey: 'receipts_installments',
      source: 'installment_receipt_operations',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayInstallmentsCov.status,
      reason: dayInstallmentsCov.reason,
      markerStart: dayInstallmentsCov.markerStart,
    },
    {
      metricKey: 'pix_settlement',
      source: 'pix_charges',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayPixCov.status,
      reason: dayPixCov.reason,
      markerStart: dayPixCov.markerStart,
    },
    {
      metricKey: 'reversals',
      source: 'reversals_and_returns',
      intervalLabel: formatIsoDateToBr(input.closingDate),
      status: dayReversalsCov.status,
      reason: dayReversalsCov.reason,
      markerStart: dayReversalsCov.markerStart,
    },
    {
      metricKey: 'comparative_prev_month',
      source: 'sale_lifecycle_events',
      intervalLabel: ranges.previousMonth.label,
      status: prevMonthEventsCov.status,
      reason: prevMonthEventsCov.reason,
      markerStart: prevMonthEventsCov.markerStart,
    },
    {
      metricKey: 'comparative_prev_year',
      source: 'sale_lifecycle_events',
      intervalLabel: ranges.previousYearMonth.label,
      status: prevYearEventsCov.status,
      reason: prevYearEventsCov.reason,
      markerStart: prevYearEventsCov.markerStart,
    },
  ]

  const overallCoverageStatus = combineCoverage(coverage.map((c) => c.status))
  const warnings: string[] = []
  for (const c of coverage) {
    if (c.status !== 'complete' && c.reason) {
      warnings.push(`${c.metricKey} (${c.intervalLabel}): ${c.reason}`)
    }
  }
  if (receiptsDayAgg.pixPendingReconciliation.count > 0) {
    warnings.push(
      `${receiptsDayAgg.pixPendingReconciliation.count} cobrança(s) Pix confirmada(s) no provedor ainda sem baixa vinculada no sistema.`
    )
  }
  if (receiptsDayAgg.byMethod.pixUnverifiedSettlement.count > 0) {
    warnings.push(
      `${receiptsDayAgg.byMethod.pixUnverifiedSettlement.count} recebimento(s) Pix baixado(s) sem instante autenticado do provedor (exibido fora do total monetário diário).`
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
    indicatedBy: summarizeIndicatedBy(input.day.saleIndications),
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

  const sourceFingerprint = computeDailyClosingFingerprint({
    closingDate: input.closingDate,
    salesOfDay,
    receiptsOfDay: receiptsDayAgg,
    comparatives,
    manualFields: input.manualFields,
    cashboxComparison,
  })

  return {
    summary: {
      closingDate: input.closingDate,
      timezone: 'America/Sao_Paulo',
      calculatedAt: input.calculatedAt || new Date().toISOString(),
      salesOfDay,
      receiptsOfDay: receiptsDayAgg,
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
