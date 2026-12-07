import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getComparativePeriodRanges,
  getSaoPauloDayBoundsUtc,
  toSaoPauloIsoDate,
} from '../src/lib/daily-closing/dates'
import {
  calculateDailyClosing,
  type CalculatorInput,
  type CoverageMarkerRecord,
  type PeriodSourceData,
} from '../src/lib/daily-closing/calculator'
import { renderDailyClosingEmailHtml } from '../src/lib/daily-closing/html-renderer'
import { normalizeSingleRecipientEmail } from '../src/lib/daily-closing/email-validation'
import {
  extractVerifiedSicrediSettlement,
  VERIFIED_PIX_SETTLEMENT_ORIGIN,
} from '../src/lib/pix/sicredi-settlement'
import type { DailyClosingRevisionDto, ManualClosingFields } from '../src/lib/daily-closing/types'

function emptyPeriod(startDate: string, endDate: string): PeriodSourceData {
  return {
    startDate,
    endDate,
    events: [],
    payments: [],
    installmentOps: [],
    pixPendingCharges: [],
    reversals: [],
    saleIndications: [],
    queryErrors: {},
  }
}

const fullMarkers: CoverageMarkerRecord[] = [
  { metric_key: 'sales_events', source_key: 'sale_lifecycle_events', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null },
  { metric_key: 'receipts_direct', source_key: 'pagamentos', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null },
  { metric_key: 'receipts_installments', source_key: 'installment_receipt_operations', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null },
  { metric_key: 'pix_settlement', source_key: 'pix_charges', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null },
  { metric_key: 'reversals', source_key: 'reversals_and_returns', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null },
]

const baseManual: ManualClosingFields = {
  withdrawalsCents: null,
  withdrawalsNotes: '',
  smallExpensesCents: null,
  smallExpensesNotes: '',
  cashDepositCents: null,
  checkDepositCents: null,
  depositResponsible: '',
  cashRemainingCents: null,
  lunchResponsible: '',
  warrantyRequests: '',
  relevantNotes: '',
  lostSales: [],
}

test('Sao Paulo timezone boundaries and comparative full/short/leap month rules', () => {
  // 2026-12-07T02:30:00Z is 2026-12-06 23:30 in America/Sao_Paulo (-03:00)!
  assert.equal(toSaoPauloIsoDate('2026-12-07T02:30:00Z'), '2026-12-06')
  assert.equal(toSaoPauloIsoDate('2026-12-07T03:00:00Z'), '2026-12-07')

  const bounds = getSaoPauloDayBoundsUtc('2026-12-07')
  assert.equal(bounds.startUtc, '2026-12-07T03:00:00.000Z')
  assert.equal(bounds.endUtc, '2026-12-08T03:00:00.000Z')

  // Full month April (30 days) compares against FULL previous month March (31 days)
  const aprilEnd = getComparativePeriodRanges('2026-04-30')
  assert.equal(aprilEnd.isFullMonthComparison, true)
  assert.equal(aprilEnd.previousMonth.startDate, '2026-03-01')
  assert.equal(aprilEnd.previousMonth.endDate, '2026-03-31')

  // Full month Feb 2025 (28 days) compares against FULL leap-year Feb 2024 (29 days)
  const feb2025 = getComparativePeriodRanges('2025-02-28')
  assert.equal(feb2025.previousYearMonth.startDate, '2024-02-01')
  assert.equal(feb2025.previousYearMonth.endDate, '2024-02-29')

  // Partial month 30/03 clamps previous month to 28/02 without overflowing into March!
  const march30 = getComparativePeriodRanges('2026-03-30')
  assert.equal(march30.isFullMonthComparison, false)
  assert.equal(march30.previousMonth.startDate, '2026-02-01')
  assert.equal(march30.previousMonth.endDate, '2026-02-28')
})

test('UX financial scenarios: carne entry + installment interest, Crédito em Loja separation, Pix pending/unverified, net-zero vs no-ops, and cashbox divergence', () => {
  const closingDate = '2026-12-07'
  const day = emptyPeriod(closingDate, closingDate)

  // Sale #10: R$ 1.000 with R$ 200 entry + R$ 800 carnê; later reopened (-1000) and reclosed (+1200) -> net 1200
  // Sale #11: R$ 200 paid R$ 150 Pix verified + R$ 50 Crédito em Loja
  // Sale #12: R$ 180 provisional Pix discarded (must NOT appear in cancelledSales!)
  day.events = [
    { id: 1, venda_id: 10, event_type: 'opened', business_date: closingDate, occurred_at: '2026-12-07T12:00:00Z', origin_context: 'sale', signed_amount_cents: 100000, net_amount_cents: 100000, cash_component_cents: null, financing_component_cents: null, composition_proven: false, reverses_event_id: null },
    { id: 2, venda_id: 10, event_type: 'closed', business_date: closingDate, occurred_at: '2026-12-07T12:10:00Z', origin_context: 'sale_close', signed_amount_cents: 100000, net_amount_cents: 100000, cash_component_cents: 20000, financing_component_cents: 80000, composition_proven: true, reverses_event_id: null },
    { id: 3, venda_id: 10, event_type: 'reopened', business_date: closingDate, occurred_at: '2026-12-07T12:20:00Z', origin_context: 'manual_reopen', signed_amount_cents: -100000, net_amount_cents: 100000, cash_component_cents: 20000, financing_component_cents: 80000, composition_proven: true, reverses_event_id: 2 },
    { id: 4, venda_id: 10, event_type: 'reclosed', business_date: closingDate, occurred_at: '2026-12-07T12:30:00Z', origin_context: 'sale_close', signed_amount_cents: 120000, net_amount_cents: 120000, cash_component_cents: 20000, financing_component_cents: 100000, composition_proven: true, reverses_event_id: null },
    { id: 5, venda_id: 11, event_type: 'closed', business_date: closingDate, occurred_at: '2026-12-07T14:00:00Z', origin_context: 'express_direct', signed_amount_cents: 20000, net_amount_cents: 20000, cash_component_cents: 20000, financing_component_cents: 0, composition_proven: true, reverses_event_id: null },
    { id: 6, venda_id: 12, event_type: 'provisional_pix_discarded', business_date: closingDate, occurred_at: '2026-12-07T15:00:00Z', origin_context: 'pix_provisional_discard', signed_amount_cents: 0, net_amount_cents: 18000, cash_component_cents: null, financing_component_cents: null, composition_proven: false, reverses_event_id: null },
  ]

  day.payments = [
    { id: 101, venda_id: 10, parcela_id: null, receipt_operation_id: null, valor_pago: 200, forma_pagamento: 'Dinheiro', data_pagamento: closingDate, created_at: '2026-12-07T12:10:00Z' },
    { id: 102, venda_id: 11, parcela_id: null, receipt_operation_id: null, valor_pago: 150, forma_pagamento: 'Pix Sicredi', data_pagamento: closingDate, created_at: '2026-12-07T14:00:00Z', is_pix_integrated: true, pix_settlement_origin: VERIFIED_PIX_SETTLEMENT_ORIGIN, pix_provider_settled_at: '2026-12-07T13:59:00Z', pix_end_to_end_id: 'E1234567890', pix_settlement_amount_cents: 15000 },
    { id: 103, venda_id: 11, parcela_id: null, receipt_operation_id: null, valor_pago: 50, forma_pagamento: 'Crédito em Loja', data_pagamento: closingDate, created_at: '2026-12-07T14:00:00Z' },
    // Pix settled without verified provider instant -> excluded from daily total!
    { id: 104, venda_id: 13, parcela_id: null, receipt_operation_id: null, valor_pago: 90, forma_pagamento: 'Pix Sicredi', data_pagamento: closingDate, created_at: '2026-12-07T16:00:00Z', is_pix_integrated: true, pix_settlement_origin: 'baixa_fallback', pix_provider_settled_at: null },
    // Child rows for installment receipt op #500 (mixed: R$ 110 Dinheiro + R$ 100 Cartao de Debito = R$ 210)
    { id: 105, venda_id: 9, parcela_id: 91, receipt_operation_id: 500, valor_pago: 110, forma_pagamento: 'Dinheiro', data_pagamento: closingDate, created_at: '2026-12-07T17:00:00Z' },
    { id: 106, venda_id: 9, parcela_id: 91, receipt_operation_id: 500, valor_pago: 100, forma_pagamento: 'Cartão de Débito', data_pagamento: closingDate, created_at: '2026-12-07T17:00:00Z' },
  ]

  day.installmentOps = [
    { id: 500, received_on: closingDate, received_amount: 210, interest_amount: 10, payment_methods: 'Dinheiro, Cartão de Débito', reversed_at: null },
  ]

  day.pixPendingCharges = [
    { id: 901, venda_id: 14, amount: 330, paid_at: '2026-12-07T18:00:00Z', settlement_status: 'PENDING', status: 'PAID' },
  ]

  day.saleIndications = [
    { id: 10, indicado_por_status: 'informed', indicado_por: 'Dra. Ana', net_amount_cents: 120000 },
    { id: 11, indicado_por_status: 'none_explicit', indicado_por: null, net_amount_cents: 20000 },
    { id: 12, indicado_por_status: null, indicado_por: null, net_amount_cents: 0 },
  ]

  const manualFields: ManualClosingFields = {
    ...baseManual,
    withdrawalsCents: 12000, // R$ 120 informed vs R$ 100 linked -> R$ 20 divergence!
    cashRemainingCents: 31000,
    relevantNotes: '<script>alert("xss")</script>',
    lostSales: [{ description: 'Cliente desistiu por prazo' }],
  }

  const input: CalculatorInput = {
    closingDate,
    coverageMarkers: fullMarkers,
    day,
    currentMonth: { ...emptyPeriod('2026-12-01', closingDate), events: day.events },
    previousMonth: emptyPeriod('2026-11-01', '2026-11-07'),
    previousYearMonth: emptyPeriod('2025-12-01', '2025-12-07'),
    previousDay: emptyPeriod('2026-12-06', '2026-12-06'),
    previousWeekWeekday: emptyPeriod('2026-11-30', '2026-11-30'),
    manualFields,
    cashboxLinks: [
      {
        link_bucket: 'withdrawals',
        caixa_movimentacao_id: 77,
        caixa_id: 10,
        movement_date: closingDate,
        movement_type: 'Saida',
        payment_method: 'Dinheiro',
        amount_cents: 10000,
        description_snapshot: 'Sangria manha',
        category_snapshot: 'Retirada',
      },
    ],
    availableMovements: [
      {
        id: 77,
        caixa_id: 10,
        movement_date: closingDate,
        tipo: 'Saida',
        forma_pagamento: 'Dinheiro',
        valor_cents: 10000,
        descricao: 'Sangria manha',
        categoria: 'Retirada',
        created_at: '2026-12-07T13:00:00Z',
      },
    ],
    closedCashboxSession: {
      id: 10,
      status: 'Fechado',
      data_abertura: '2026-12-07T11:00:00Z',
      data_fechamento: '2026-12-07T21:00:00Z',
      saldo_final: 300,
      closing_count_source: 'manual_count',
      closing_counted_at: '2026-12-07T21:00:00Z',
      closing_counted_by_user_id: 'u1',
      closing_counted_by_employee_id: 1,
      closing_counted_by_employee_name: 'Alice',
    },
  }

  const { summary, cashboxComparison } = calculateDailyClosing(input)

  // Net closed = 1000 - 1000 + 1200 + 200 = 1400 (140000 cents)
  assert.equal(summary.salesOfDay.closedNetAmount.amountCents, 140000)
  // Down payments strictly from carnê sale = 200 (not mixed with R$ 200 of sale #11!)
  assert.equal(summary.salesOfDay.installmentPlanSales.downPaymentsCents, 20000)
  assert.equal(summary.salesOfDay.cancelledSales.state, 'zero_no_ops')
  assert.equal(summary.salesOfDay.provisionalPixDiscardedCount, 1)

  // Applied payments = 200 (Dinheiro) + 150 (Pix) + 50 (Crédito Loja) + 210 (Parcela mista) = 61000 cents (R$ 90 unverified excluded!)
  assert.equal(summary.receiptsOfDay.appliedPaymentsTotal.amountCents, 61000)
  // Monetary cash = 610 - 50 (Crédito Loja) = 56000 cents
  assert.equal(summary.receiptsOfDay.monetaryCashInTotal.amountCents, 56000)
  assert.equal(summary.receiptsOfDay.storeCreditApplied.amountCents, 5000)
  assert.equal(summary.receiptsOfDay.byMethod.cash.amountCents, 31000) // 200 + 110
  assert.equal(summary.receiptsOfDay.byMethod.debit.amountCents, 10000)
  assert.equal(summary.receiptsOfDay.installmentReceipts.interestCents, 1000)
  assert.equal(summary.receiptsOfDay.byMethod.pixUnverifiedSettlement.amountCents, 9000)
  assert.equal(summary.receiptsOfDay.pixPendingReconciliation.count, 1)
  assert.equal(summary.receiptsOfDay.pixPendingReconciliation.amountCents, 33000)

  // Indicado por keeps historical absent separate
  assert.equal(summary.salesOfDay.indicatedBy.informedCount, 1)
  assert.equal(summary.salesOfDay.indicatedBy.noneExplicitCount, 1)
  assert.equal(summary.salesOfDay.indicatedBy.historicalAbsentCount, 1)

  // Cashbox links divergence: R$ 120 manual - R$ 100 linked = +2000 cents
  const withdrawalBucket = cashboxComparison.buckets.find((b) => b.bucket === 'withdrawals')!
  assert.equal(withdrawalBucket.isDivergent, true)
  assert.equal(withdrawalBucket.differenceCents, 2000)
  assert.equal(cashboxComparison.drawerCashComparison.comparable, true)
  assert.equal(cashboxComparison.drawerCashComparison.differenceCents, 1000) // 310 - 300

  // Auto-closed cashbox must NOT compare drawer cash
  const autoClosed = calculateDailyClosing({
    ...input,
    closedCashboxSession: { ...input.closedCashboxSession!, closing_count_source: 'auto_closed_on_opening' },
  })
  assert.equal(autoClosed.cashboxComparison.drawerCashComparison.comparable, false)

  // Net-zero (+1000 closed and -1000 reopened on same day) is distinguished from zero_no_ops, and error produces unavailable
  const netZeroDay = emptyPeriod(closingDate, closingDate)
  netZeroDay.events = [day.events[1], day.events[2]]
  const netZeroRes = calculateDailyClosing({ ...input, day: netZeroDay })
  assert.equal(netZeroRes.summary.salesOfDay.closedNetAmount.state, 'zero_net_ops')
  assert.equal(netZeroRes.summary.salesOfDay.closedNetAmount.amountCents, 0)

  const errDay = emptyPeriod(closingDate, closingDate)
  errDay.queryErrors.events = 'timeout'
  const errRes = calculateDailyClosing({ ...input, day: errDay })
  assert.equal(errRes.summary.salesOfDay.closedNetAmount.state, 'unavailable')
  assert.equal(errRes.summary.salesOfDay.closedNetAmount.amountCents, null)

  // Partial coverage comparative sets comparable = false
  const partialMarkers: CoverageMarkerRecord[] = [
    { metric_key: 'sales_events', source_key: 'sale_lifecycle_events', coverage_started_at: '2026-12-05T03:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null },
  ]
  const partialComp = calculateDailyClosing({ ...input, coverageMarkers: partialMarkers })
  assert.equal(partialComp.summary.comparatives[0].comparable, false)
  assert.equal(partialComp.summary.salesOfDay.closedNetAmount.state, 'value')

  // HTML escaping & single recipient email validation
  const revDto: DailyClosingRevisionDto = {
    id: 1,
    daily_closing_id: 1,
    store_id: 1,
    closing_date: closingDate,
    revision_number: 1,
    base_revision_number: 0,
    preview_id: 'p1',
    preview_hash: 'h1',
    manualFields,
    systemSummary: summary,
    coverage: summary.coverage,
    cashboxComparison,
    created_by_user_id: 'u1',
    created_by_employee_id: 1,
    created_by_employee_name: 'Alice',
    created_at: '2026-12-07T22:00:00Z',
  }
  const html = renderDailyClosingEmailHtml({ storeName: 'Otica <Alfa>', revision: revDto })
  assert.equal(html.includes('<script>alert("xss")</script>'), false)
  assert.ok(html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'))
  assert.ok(html.includes('#FEF3C7')) // Yellow divergence highlight
  assert.ok(html.includes('não substitui comprovante bancário efetivo'))

  assert.equal(normalizeSingleRecipientEmail('Gerente@Otica.com.br ').ok, true)
  assert.equal(normalizeSingleRecipientEmail('a@b.com, c@d.com').ok, false)
  assert.equal(normalizeSingleRecipientEmail("a@b.com\r\nBcc: x@y.com").ok, false)

  // Cash comparatives, separated direct vs installments, reversals breakdown & Achados #3/#4/#12
  assert.equal(summary.receiptsOfDay.directByMethod?.cash.amountCents, 20000)
  assert.equal(summary.receiptsOfDay.installmentsByMethod?.cash.amountCents, 11000)
  assert.ok(summary.comparatives.some((c) => c.key === 'cash_mtd_vs_prev_month'))
  assert.ok(summary.comparatives.some((c) => c.key === 'cash_mtd_vs_prev_year'))

  // Coverage starting at 12:00 SP is partial (never complete), and partial with 0 ops -> unavailable
  const noonSpMarkers: CoverageMarkerRecord[] = fullMarkers.map((m) =>
    m.source_key === 'sale_lifecycle_events'
      ? { ...m, coverage_started_at: '2026-12-07T15:00:00Z', contract_version: 1 }
      : m
  )
  const noonZero = calculateDailyClosing({
    ...input,
    coverageMarkers: noonSpMarkers,
    day: emptyPeriod(closingDate, closingDate),
  })
  assert.equal(noonZero.summary.salesOfDay.closedNetAmount.coverage, 'partial')
  assert.equal(noonZero.summary.salesOfDay.closedNetAmount.state, 'unavailable')
  assert.equal(noonZero.summary.salesOfDay.closedNetAmount.amountCents, null)

  // Missing markers still report proven operations as partial_subtotal instead of hiding them
  const noMarkerRes = calculateDailyClosing({ ...input, coverageMarkers: [] })
  assert.equal(noMarkerRes.summary.salesOfDay.closedNetAmount.state, 'partial_subtotal')
  assert.equal(noMarkerRes.summary.salesOfDay.closedNetAmount.amountCents, 140000)

  // Reversed installment stays on original received_on date; reversal appears on reversalsBreakdown; cross-day count rejected
  const revDay = emptyPeriod(closingDate, closingDate)
  revDay.installmentOps = [
    { id: 500, received_on: closingDate, received_amount: 210, interest_amount: 10, payment_methods: 'Dinheiro', reversed_at: '2026-12-08T12:00:00Z' },
  ]
  revDay.reversals = [
    { id: 700, kind: 'sale_return_credit', amount_cents: 15000, business_date: closingDate, is_monetary_refund: false },
  ]
  const revRes = calculateDailyClosing({
    ...input,
    day: revDay,
    closedCashboxSession: { ...input.closedCashboxSession!, closing_counted_at: '2026-12-08T13:00:00Z' },
  })
  assert.equal(revRes.summary.receiptsOfDay.installmentReceipts.totalReceived.amountCents, 21000)
  assert.equal(revRes.summary.receiptsOfDay.reversalsBreakdown.saleReturnsCreditCents, 15000)
  assert.equal(revRes.summary.receiptsOfDay.reversalsBreakdown.monetaryOutflowsCents, 0)
  assert.equal(revRes.cashboxComparison.drawerCashComparison.comparable, false)
})

test('Hardening regressions for Achados #2, #3, #4 (v1 default), #11, and #12', () => {
  const closingDate = '2026-12-07'
  const baseMarkers: CoverageMarkerRecord[] = [
    { metric_key: 'sales_events', source_key: 'sale_lifecycle_events', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null, contract_version: 'v1' as any },
    { metric_key: 'receipts_direct', source_key: 'pagamentos', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null, contract_version: 'v1' as any },
    { metric_key: 'receipts_installments', source_key: 'installment_receipt_operations', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null, contract_version: 'v1' as any },
    { metric_key: 'pix_settlement', source_key: 'pix_charges', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null, contract_version: 'v1' as any },
    { metric_key: 'reversals', source_key: 'reversals_and_returns', coverage_started_at: '2025-01-01T00:00:00Z', is_active: true, suspended_from: null, suspended_until: null, reason: null, contract_version: 'v1' as any },
  ]
  const baseInput: CalculatorInput = {
    closingDate,
    coverageMarkers: baseMarkers,
    day: emptyPeriod(closingDate, closingDate),
    currentMonth: emptyPeriod('2026-12-01', closingDate),
    previousMonth: emptyPeriod('2026-11-01', '2026-11-07'),
    previousYearMonth: emptyPeriod('2025-12-01', '2025-12-07'),
    previousDay: emptyPeriod('2026-12-06', '2026-12-06'),
    previousWeekWeekday: emptyPeriod('2026-11-30', '2026-11-30'),
    manualFields: baseManual,
    cashboxLinks: [],
    availableMovements: [],
    closedCashboxSession: {
      id: 90,
      status: 'Fechado',
      data_abertura: '2026-12-07T11:00:00Z',
      data_fechamento: '2026-12-07T21:00:00Z',
      saldo_final: 300,
      closing_count_source: 'manual_count',
      closing_counted_at: '2026-12-07T21:00:00Z',
      closing_counted_by_user_id: 'u-1',
      closing_counted_by_employee_id: 1,
      closing_counted_by_employee_name: 'Operador',
    },
  }

  // #2: extractVerifiedSicrediSettlement must require matching txid even when item lacks entry.txid
  assert.equal(
    extractVerifiedSicrediSettlement(
      { pix: [{ endToEndId: 'E2E1', valor: '150.00', horario: '2026-12-07T15:00:00Z' }] },
      150,
      'TXID-EXPECTED'
    ),
    null
  )
  assert.equal(
    extractVerifiedSicrediSettlement(
      { txid: 'TXID-OTHER', pix: [{ endToEndId: 'E2E1', valor: '150.00', horario: '2026-12-07T15:00:00Z' }] },
      150,
      'TXID-EXPECTED'
    ),
    null
  )
  assert.equal(
    extractVerifiedSicrediSettlement(
      { txid: 'TXID-EXPECTED', pix: [{ endToEndId: 'E2E1', valor: '150.00', horario: '2026-12-07T15:00:00Z' }] },
      150,
      'TXID-EXPECTED'
    )?.endToEndId,
    'E2E1'
  )

  // #2: Unlinked Pix Sicredi stays out of verified receipts and cash total even when pix query fails
  const pixDay = emptyPeriod(closingDate, closingDate)
  pixDay.payments = [
    {
      id: 910,
      venda_id: 50,
      parcela_id: null,
      receipt_operation_id: null,
      valor_pago: 150,
      forma_pagamento: 'Pix Sicredi',
      data_pagamento: closingDate,
      created_at: '2026-12-07T14:00:00Z',
    },
  ]
  pixDay.queryErrors.pixPending = 'timeout'
  const unlinkedPixRes = calculateDailyClosing({ ...baseInput, day: pixDay })
  assert.equal(unlinkedPixRes.summary.receiptsOfDay.monetaryCashInTotal.amountCents, null)
  assert.equal(unlinkedPixRes.summary.receiptsOfDay.byMethod.pixVerified.amountCents, null)
  assert.equal(unlinkedPixRes.summary.receiptsOfDay.byMethod.pixUnverifiedSettlement.amountCents, 15000)

  // #3: Reconstruction / reversals query failure with 0 direct payments must NOT certify zero_no_ops/complete
  const revErrDay = emptyPeriod(closingDate, closingDate)
  revErrDay.queryErrors.reversals = 'statement timeout'
  const revErrRes = calculateDailyClosing({ ...baseInput, day: revErrDay })
  assert.equal(revErrRes.summary.receiptsOfDay.appliedPaymentsTotal.state, 'unavailable')
  assert.notEqual(revErrRes.summary.receiptsOfDay.appliedPaymentsTotal.coverage, 'complete')
  assert.equal(revErrRes.summary.receiptsOfDay.monetaryCashInTotal.state, 'unavailable')

  // #4: SQL default contract_version = 'v1' parses cleanly (noon SP -> partial; invalid version -> unavailable)
  const v1NoonMarkers = baseMarkers.map((m) =>
    m.source_key === 'sale_lifecycle_events'
      ? { ...m, coverage_started_at: '2026-12-07T15:00:00Z', contract_version: 'v1' as any }
      : m
  )
  const v1NoonRes = calculateDailyClosing({ ...baseInput, coverageMarkers: v1NoonMarkers })
  assert.equal(v1NoonRes.summary.salesOfDay.closedNetAmount.coverage, 'partial')
  const invalidVerMarkers = baseMarkers.map((m) =>
    m.source_key === 'sale_lifecycle_events'
      ? { ...m, contract_version: 'v0' as any }
      : m
  )
  const invalidVerRes = calculateDailyClosing({ ...baseInput, coverageMarkers: invalidVerMarkers })
  assert.equal(invalidVerRes.summary.salesOfDay.closedNetAmount.coverage, 'unavailable')

  // #11: HTML renderer does not fall back to rec.byMethod on missing directByMethod/installmentsByMethod and shows item/installment columns
  const legacyHtmlRes = calculateDailyClosing({
    ...baseInput,
    day: {
      ...emptyPeriod(closingDate, closingDate),
      salesDetails: [
        {
          vendaId: 88,
          saleNumber: '#88',
          customerName: 'Ana',
          sellerName: 'João',
          status: 'Fechada',
          eventTypes: ['closed'],
          grossAmountCents: 40000,
          netAmountCents: 40000,
          cashComponentCents: 40000,
          financingComponentCents: 0,
          indicatedByStatus: 'none_explicit',
          indicatedByName: null,
          itemsSummary: '1x Armação Titanium',
          installmentsSummary: '4x — R$ 100.00',
          paymentSummary: 'Dinheiro: R$ 400.00',
        },
      ],
    },
  })
  const legacySnapSummary = {
    ...legacyHtmlRes.summary,
    receiptsOfDay: {
      ...legacyHtmlRes.summary.receiptsOfDay,
      directByMethod: undefined,
      installmentsByMethod: undefined,
    },
  }
  const legacyRev: DailyClosingRevisionDto = {
    id: 2,
    daily_closing_id: 2,
    store_id: 1,
    closing_date: closingDate,
    revision_number: 1,
    base_revision_number: 0,
    preview_id: 'prev-legacy',
    preview_hash: 'hash-legacy',
    manualFields: baseManual,
    systemSummary: legacySnapSummary,
    coverage: [],
    cashboxComparison: legacyHtmlRes.cashboxComparison,
    created_by_user_id: 'u-1',
    created_by_employee_id: 1,
    created_by_employee_name: 'Gerente',
    created_at: '2026-12-07T22:00:00Z',
  }
  const renderedLegacyHtml = renderDailyClosingEmailHtml({ storeName: 'Ótica Teste', revision: legacyRev })
  assert.ok(renderedLegacyHtml.includes('Snapshot legado sem separação específica de pagamentos diretos por meio.'))
  assert.ok(renderedLegacyHtml.includes('Snapshot legado sem separação específica de parcelas por meio.'))
  assert.ok(renderedLegacyHtml.includes('1x Armação Titanium'))
  assert.ok(renderedLegacyHtml.includes('4x — R$ 100.00'))

  // #12: manual_count lacking timestamp, author, or valid saldo_final must be marked comparable: false
  const noTsRes = calculateDailyClosing({
    ...baseInput,
    manualFields: { ...baseManual, cashRemainingCents: 30000 },
    closedCashboxSession: { ...baseInput.closedCashboxSession!, closing_counted_at: null },
  })
  assert.equal(noTsRes.cashboxComparison.drawerCashComparison.comparable, false)
  const noAuthorRes = calculateDailyClosing({
    ...baseInput,
    manualFields: { ...baseManual, cashRemainingCents: 30000 },
    closedCashboxSession: {
      ...baseInput.closedCashboxSession!,
      closing_counted_by_user_id: null,
      closing_counted_by_employee_id: null,
    },
  })
  assert.equal(noAuthorRes.cashboxComparison.drawerCashComparison.comparable, false)
  const nullSaldoRes = calculateDailyClosing({
    ...baseInput,
    manualFields: { ...baseManual, cashRemainingCents: 30000 },
    closedCashboxSession: { ...baseInput.closedCashboxSession!, saldo_final: null },
  })
  assert.equal(nullSaldoRes.cashboxComparison.drawerCashComparison.comparable, false)
  assert.equal(nullSaldoRes.cashboxComparison.drawerCashComparison.cashboxClosedCountCents, null)

  // #2 (re-audit): 'Pix   Sicredi' (collapsed whitespace) without settlement proof stays out of cash totals,
  // and missing pix_charges coverage marker never yields zero_no_ops/complete on receipts
  const multiSpacePixDay = emptyPeriod(closingDate, closingDate)
  multiSpacePixDay.payments = [
    {
      id: 920,
      venda_id: 60,
      parcela_id: null,
      receipt_operation_id: null,
      valor_pago: 150,
      forma_pagamento: 'Pix   Sicredi',
      data_pagamento: closingDate,
      created_at: '2026-12-07T14:00:00Z',
    },
  ]
  const multiSpaceRes = calculateDailyClosing({ ...baseInput, day: multiSpacePixDay })
  assert.equal(multiSpaceRes.summary.receiptsOfDay.monetaryCashInTotal.amountCents, 0)
  assert.equal(multiSpaceRes.summary.receiptsOfDay.byMethod.pixVerified.amountCents, 0)
  assert.equal(multiSpaceRes.summary.receiptsOfDay.byMethod.pixUnverifiedSettlement.amountCents, 15000)

  const noPixMarker = baseMarkers.filter((m) => m.source_key !== 'pix_charges')
  const noPixRes = calculateDailyClosing({
    ...baseInput,
    coverageMarkers: noPixMarker,
    day: emptyPeriod(closingDate, closingDate),
  })
  assert.equal(noPixRes.summary.receiptsOfDay.monetaryCashInTotal.state, 'unavailable')
  assert.notEqual(noPixRes.summary.receiptsOfDay.monetaryCashInTotal.coverage, 'complete')
  assert.equal(noPixRes.summary.receiptsOfDay.appliedPaymentsTotal.state, 'unavailable')
  assert.notEqual(noPixRes.summary.receiptsOfDay.appliedPaymentsTotal.coverage, 'complete')
  assert.equal(noPixRes.summary.receiptsOfDay.byMethod.pixUnverifiedSettlement.state, 'unavailable')
  assert.equal(noPixRes.summary.receiptsOfDay.directByMethod?.pixUnverifiedSettlement.state, 'unavailable')
  assert.equal(noPixRes.summary.receiptsOfDay.installmentsByMethod?.pixUnverifiedSettlement.state, 'unavailable')

  const noonPixMarkers = baseMarkers.map((m) =>
    m.source_key === 'pix_charges'
      ? { ...m, coverage_started_at: '2026-12-07T15:00:00Z' }
      : m
  )
  const noonPixRes = calculateDailyClosing({
    ...baseInput,
    coverageMarkers: noonPixMarkers,
    day: emptyPeriod(closingDate, closingDate),
  })
  assert.equal(noonPixRes.summary.receiptsOfDay.byMethod.pixUnverifiedSettlement.state, 'unavailable')
  assert.equal(noonPixRes.summary.receiptsOfDay.byMethod.pixUnverifiedSettlement.coverage, 'partial')
  assert.equal(noonPixRes.summary.receiptsOfDay.directByMethod?.pixUnverifiedSettlement.state, 'unavailable')
  assert.equal(noonPixRes.summary.receiptsOfDay.directByMethod?.pixUnverifiedSettlement.coverage, 'partial')
  assert.equal(noonPixRes.summary.receiptsOfDay.installmentsByMethod?.pixUnverifiedSettlement.state, 'unavailable')
  assert.equal(noonPixRes.summary.receiptsOfDay.installmentsByMethod?.pixUnverifiedSettlement.coverage, 'partial')

  // #2 (final audit): pending Pix settled in another civil day never leaks into creation day,
  // and missing provider_settled_at flags dateUncertain + warning
  const pendingNextDay = emptyPeriod('2026-12-06', '2026-12-06')
  pendingNextDay.pixPendingCharges = [
    {
      id: 7001,
      venda_id: 91,
      amount: 150,
      paid_at: '2026-12-07T02:50:00Z', // 2026-12-06 23:50 SP
      provider_settled_at: '2026-12-07T14:00:00Z', // 2026-12-07 11:00 SP -> canonical civil day is 2026-12-07
      created_at: '2026-12-07T02:49:00Z',
      settlement_status: 'PENDING',
      status: 'PAID',
    },
    {
      id: 7002,
      venda_id: 92,
      amount: 80,
      paid_at: '2026-12-06T16:00:00Z',
      provider_settled_at: null,
      created_at: '2026-12-06T15:59:00Z',
      date_uncertain: true,
      settlement_status: 'PENDING',
      status: 'PAID',
    },
  ]
  const pendingDec06 = calculateDailyClosing({
    ...baseInput,
    closingDate: '2026-12-06',
    coverageMarkers: baseMarkers.map((m) => ({ ...m, coverage_started_at: '2026-12-01T00:00:00Z' })),
    day: pendingNextDay,
  })
  assert.equal(pendingDec06.summary.receiptsOfDay.pixPendingReconciliation.count, 1)
  assert.equal(pendingDec06.summary.receiptsOfDay.pixPendingReconciliation.amountCents, 8000)
  assert.equal(pendingDec06.summary.receiptsOfDay.pixPendingReconciliation.charges[0].id, 7002)
  assert.equal(pendingDec06.summary.receiptsOfDay.pixPendingReconciliation.charges[0].dateUncertain, true)
  assert.ok(pendingDec06.summary.warnings.some((w) => w.includes('sem timestamp de liquidação no provedor')))

  const pendingDec07 = calculateDailyClosing({
    ...baseInput,
    closingDate: '2026-12-07',
    day: {
      ...pendingNextDay,
      startDate: '2026-12-07',
      endDate: '2026-12-07',
    },
  })
  assert.equal(pendingDec07.summary.receiptsOfDay.pixPendingReconciliation.count, 1)
  assert.equal(pendingDec07.summary.receiptsOfDay.pixPendingReconciliation.amountCents, 15000)
  assert.equal(pendingDec07.summary.receiptsOfDay.pixPendingReconciliation.charges[0].id, 7001)
  assert.equal(pendingDec07.summary.receiptsOfDay.pixPendingReconciliation.charges[0].dateUncertain, false)

  // #11 (final audit): indications & salesDetails queryErrors degrade overallCoverageStatus and populate warnings
  const degradedDetailsDay = emptyPeriod(closingDate, closingDate)
  degradedDetailsDay.queryErrors.indications = 'timeout vendas'
  degradedDetailsDay.queryErrors.salesDetails = 'timeout customers'
  const degradedDetailsRes = calculateDailyClosing({
    ...baseInput,
    day: degradedDetailsDay,
  })
  assert.notEqual(degradedDetailsRes.summary.overallCoverageStatus, 'complete')
  assert.equal(degradedDetailsRes.summary.overallCoverageStatus, 'partial')
  assert.equal(degradedDetailsRes.summary.salesOfDay.indicatedBy.coverage, 'unavailable')
  assert.equal(degradedDetailsRes.summary.salesOfDay.indicatedBy.error, 'timeout vendas')
  assert.ok(degradedDetailsRes.summary.coverage.some((c) => c.metricKey === 'indications' && c.status === 'unavailable'))
  assert.ok(degradedDetailsRes.summary.coverage.some((c) => c.metricKey === 'sales_details' && c.status === 'unavailable'))
  assert.ok(degradedDetailsRes.summary.warnings.some((w) => w.includes('indications')))
  assert.ok(degradedDetailsRes.summary.warnings.some((w) => w.includes('sales_details')))
})
