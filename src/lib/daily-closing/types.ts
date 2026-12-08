export type MetricState =
  | 'value'
  | 'zero_no_ops'
  | 'zero_net_ops'
  | 'partial_subtotal'
  | 'unavailable'

export type CoverageStatus = 'complete' | 'partial' | 'unavailable'

export type MetricValue = {
  state: MetricState
  amountCents: number | null
  count: number
  coverage: CoverageStatus
  reason: string | null
  breakdown?: Record<string, unknown>
}

export type CoverageEntry = {
  metricKey: string
  source: string
  intervalLabel: string
  status: CoverageStatus
  reason: string | null
  markerStart?: string | null
  markerEnd?: string | null
  contractVersion?: string | number | null
}

export type CashboxLinkBucket =
  | 'withdrawals'
  | 'small_expenses'
  | 'cash_deposit'
  | 'check_deposit'

export type LostSaleInput = {
  description: string
  customer_name?: string | null
  customer_type?: string | null
  attendant_name?: string | null
  prescription_notes?: string | null
  lens_notes?: string | null
  estimated_value_cents?: number | null
  notes?: string | null
}

export type ManualClosingFields = {
  withdrawalsCents: number | null
  withdrawalsNotes: string
  smallExpensesCents: number | null
  smallExpensesNotes: string
  cashDepositCents: number | null
  checkDepositCents: number | null
  depositResponsible: string
  cashRemainingCents: number | null
  lunchResponsible: string
  warrantyRequests: string
  relevantNotes: string
  lostSales: LostSaleInput[]
}

export type CashboxMovementLinkInput = {
  link_bucket: CashboxLinkBucket
  caixa_movimentacao_id: number
  caixa_id: number
  movement_date: string
  movement_type: string
  payment_method: string | null
  amount_cents: number
  description_snapshot: string
  category_snapshot: string | null
  declared_purpose?: string | null
  operator_justification?: string | null
  movement_created_at_snapshot?: string | null
}

export type CashboxMovementCandidate = {
  id: number
  caixa_id: number
  movement_date: string
  tipo: string
  forma_pagamento: string | null
  valor_cents: number
  descricao: string
  categoria: string | null
  created_at: string
  already_linked_bucket?: CashboxLinkBucket | null
}

export type BucketConfrontationRow = {
  bucket: CashboxLinkBucket
  label: string
  manualAmountCents: number | null
  linkedMovementsCount: number
  linkedCashboxCents: number
  differenceCents: number | null
  isDivergent: boolean
  links: CashboxMovementLinkInput[]
  note: string
}

export type DrawerCashComparison = {
  manualAmountCents: number | null
  cashboxClosedCountCents: number | null
  cashboxCountSource:
    | 'manual_count'
    | 'auto_closed_on_opening'
    | 'inherited'
    | 'legacy_unknown'
    | 'no_closed_cashbox'
  countedAt: string | null
  countedByUserId: string | null
  countedByEmployeeId: number | null
  countedByEmployeeName: string | null
  differenceCents: number | null
  comparable: boolean
  isDivergent: boolean
  note: string
}

export type CashboxComparisonSnapshot = {
  buckets: BucketConfrontationRow[]
  unlinkedCashboxEntries: CashboxMovementCandidate[]
  drawerCashComparison: DrawerCashComparison
  hasAnyDivergence: boolean
  queryError: string | null
}

export type IndicatedByRankingItem = {
  name: string
  count: number
  netAmountCents: number
}

export type DailyClosingSalesSummary = {
  openedCount: number
  closedGrossAmount: MetricValue
  closedNetAmount: MetricValue
  reopenedCount: number
  reopenedAmountCents: number
  reclosedCount: number
  reclosedAmountCents: number
  cashSales: MetricValue
  installmentPlanSales: MetricValue & { downPaymentsCents: number | null; financedCents: number | null }
  cancelledSales: MetricValue
  returnedSales: MetricValue
  provisionalPixDiscardedCount: number
  averageTicket: MetricValue
  indicatedBy: {
    informedCount: number
    noneExplicitCount: number
    historicalAbsentCount: number
    topNames: IndicatedByRankingItem[]
    coverage?: CoverageStatus
    error?: string | null
  }
}

export type ReceiptsMethodBreakdown = {
  cash: MetricValue
  pixVerified: MetricValue
  pixUnverifiedSettlement: MetricValue
  debit: MetricValue
  creditCard: MetricValue
  other: MetricValue
}

export type ReversalsBreakdown = {
  directPaymentRemovalsCents: number
  directPaymentRemovalsCount: number
  installmentReversalsCents: number
  installmentReversalsCount: number
  saleReturnsCreditCents: number
  saleReturnsCreditCount: number
  walletReversalsCents: number
  walletReversalsCount: number
  monetaryOutflowsCents: number
  monetaryOutflowsCount: number
}

export type DailyClosingSaleDetailRow = {
  vendaId: number
  saleNumber: string
  customerName: string | null
  sellerName: string | null
  status: string
  eventTypes: string[]
  grossAmountCents: number
  netAmountCents: number | null
  cashComponentCents: number | null
  financingComponentCents: number | null
  indicatedByStatus: 'informed' | 'none_explicit' | null
  indicatedByName: string | null
  itemsSummary?: string | null
  installmentsSummary?: string | null
  paymentSummary: string
}

export type DailyClosingReceiptsSummary = {
  appliedPaymentsTotal: MetricValue
  monetaryCashInTotal: MetricValue
  storeCreditApplied: MetricValue
  byMethod: ReceiptsMethodBreakdown
  directByMethod?: ReceiptsMethodBreakdown
  installmentsByMethod?: ReceiptsMethodBreakdown
  installmentReceipts: {
    totalReceived: MetricValue
    principalCents: number | null
    interestCents: number | null
    operationsCount: number
  }
  pixPendingReconciliation: {
    count: number
    amountCents: number
    charges: Array<{ id: number; vendaId: number | null; amountCents: number; paidAt: string | null; dateUncertain?: boolean }>
    note: string | null
  }
  reversalsAndRefunds: MetricValue
  reversalsBreakdown: ReversalsBreakdown
}

export type ComparativeMetric = {
  key:
    | 'mtd_vs_prev_month'
    | 'mtd_vs_prev_year'
    | 'day_vs_prev_day'
    | 'day_vs_last_week_weekday'
    | 'cash_mtd_vs_prev_month'
    | 'cash_mtd_vs_prev_year'
  label: string
  currentLabel: string
  previousLabel: string
  current: MetricValue
  previous: MetricValue
  deltaCents: number | null
  deltaPercent: number | null
  comparable: boolean
  reason: string | null
}

export type DailyClosingSummary = {
  closingDate: string
  timezone: 'America/Sao_Paulo'
  calculatedAt: string
  salesOfDay: DailyClosingSalesSummary
  receiptsOfDay: DailyClosingReceiptsSummary
  salesDetails: DailyClosingSaleDetailRow[]
  comparatives: ComparativeMetric[]
  coverage: CoverageEntry[]
  overallCoverageStatus: CoverageStatus
  warnings: string[]
  sourceFingerprint: string
}

export type DailyClosingRevisionDto = {
  id: number
  daily_closing_id: number
  store_id: number
  closing_date: string
  revision_number: number
  base_revision_number: number
  preview_id: string
  preview_hash: string
  manualFields: ManualClosingFields
  systemSummary: DailyClosingSummary
  coverage: CoverageEntry[]
  cashboxComparison: CashboxComparisonSnapshot
  created_by_user_id: string
  created_by_employee_id: number
  created_by_employee_name: string
  created_at: string
}

export type DailyClosingRecipientDto = {
  store_id: number
  tenant_id: string
  recipient_email: string
  revision: number
  updated_by_employee_id: number
  updated_by_employee_name: string
  updated_at: string
}

export type DailyClosingRecipientHistoryDto = {
  id: number
  recipient_email: string
  revision: number
  updated_by_employee_name: string
  created_at: string
}

export type DailyClosingEmailAttemptDto = {
  id: number
  revision_id: number
  revision_number: number
  recipient_email: string
  recipient_revision: number
  attempt_key: string
  creation_identity: string
  generation: number
  dispatch_state: 'reserved' | 'job_bound' | 'transmission_started' | 'finished' | 'expired_unstarted'
  delivery_outcome: 'pending' | 'accepted' | 'failed_confirmed' | 'uncertain' | 'not_sent'
  executor_state: 'not_created' | 'creating' | 'bound' | 'running' | 'terminated_verified' | 'termination_unverified'
  blocks_new_send: boolean
  remote_job_id: string | null
  remote_execution_id: string | null
  remote_dedup_expires_at: string | null
  smtp_response: string | null
  error_message: string | null
  requested_by_employee_name: string
  reserved_at: string
  reservation_expires_at: string
  bound_at: string | null
  transmission_started_at: string | null
  finished_at: string | null
  executor_terminated_at: string | null
  created_at: string
}

export type RevisionDiffItem = {
  field: string
  previousValue: string
  currentValue: string
}

export type DailyClosingPreviewResult = {
  previewId: string
  previewHash: string
  sourceStateHash?: string
  expiresAt: string
  closingDate: string
  baseRevisionNumber: number
  summary: DailyClosingSummary
  cashboxComparison: CashboxComparisonSnapshot
  manualFields: ManualClosingFields
  availableMovements: CashboxMovementCandidate[]
  diffFromSaved: RevisionDiffItem[]
}
