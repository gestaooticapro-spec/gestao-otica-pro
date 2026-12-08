'use server'

import { reportSchema, type OperationalReport } from '@/lib/daily-closing/operational-report'
import { buildOperationalReportText } from '@/lib/daily-closing/operational-report-text'
import { createSmtpMailer } from '@/lib/server/smtp-mail'
import { getResumoCaixaPorData } from '@/lib/actions/cashflow.actions'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createAsyncClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { verifyEmployeeAuthorization, type EmployeeAuthorizationPurpose } from '@/lib/server/employee-authorization'
import { getTenantFeatureSettingsForStore } from '@/lib/actions/tenant-features.actions'
import {
  calculateDailyClosing,
  isIntegratedPixPaymentMethod,
  stableStringify,
  toCents,
  type CashboxSessionRecord,
  type CoverageMarkerRecord,
  type DirectPaymentRecord,
  type FinancialReversalRecord,
  type InstallmentReceiptOperationRecord,
  type PeriodSourceData,
  type PixPendingChargeRecord,
  type SaleIndicationRecord,
  type SaleLifecycleEventRecord,
} from '@/lib/daily-closing/calculator'
import type {
  CashboxComparisonSnapshot,
  CashboxLinkBucket,
  CashboxMovementCandidate,
  CashboxMovementLinkInput,
  DailyClosingEmailAttemptDto,
  DailyClosingPreviewResult,
  DailyClosingRecipientDto,
  DailyClosingRecipientHistoryDto,
  DailyClosingRevisionDto,
  DailyClosingSaleDetailRow,
  DailyClosingSummary,
  LostSaleInput,
  ManualClosingFields,
  RevisionDiffItem,
} from '@/lib/daily-closing/types'
import {
  formatIsoDateToBr,
  getComparativePeriodRanges,
  getSaoPauloDayBoundsUtc,
  getSaoPauloRangeBoundsUtc,
  getTodaySaoPauloIsoDate,
  isValidIsoDate,
  toSaoPauloIsoDate,
} from '@/lib/daily-closing/dates'
import { normalizeSingleRecipientEmail } from '@/lib/daily-closing/email-validation'
import {
  dispatchDailyClosingEmailAttempt,
  getConfiguredDailyClosingSupervisor,
  reconcileDailyClosingEmailAttempt,
  type EmailAttemptRpcAdapter,
} from '@/lib/daily-closing/email-supervisor'
import { renderDailyClosingEmailHtml, renderDailyClosingEmailSubject, renderOperationalClosingEmailHtml } from '@/lib/daily-closing/html-renderer'

type VerifiedSessionActor = {
  userId: string
  tenantId: string
  storeId: number
  storeName: string
  role: string
}

async function authenticateDailyClosingSession(storeId: number): Promise<
  { ok: true; actor: VerifiedSessionActor; admin: any } | { ok: false; message: string }
> {
  if (!Number.isSafeInteger(storeId) || storeId <= 0) {
    return { ok: false, message: 'Loja inválida.' }
  }

  const supabase = await createAsyncClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { ok: false, message: 'Sessão expirada. Faça login novamente.' }
  }

  const profile = (await getProfileByAdmin(user.id)) as {
    tenant_id?: string | null
    store_id?: number | null
    role?: string | null
  } | null

  if (!profile?.tenant_id || !profile.role) {
    return { ok: false, message: 'Perfil sem acesso configurado.' }
  }

  if (!['admin', 'manager', 'store_operator'].includes(profile.role)) {
    return { ok: false, message: 'Perfil sem permissão operacional para o Fechamento Diário.' }
  }

  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) {
    return { ok: false, message: 'Acesso negado: loja fora da autorização do usuário.' }
  }

  const admin = createAdminClient() as any
  const { data: storeRow } = await admin
    .from('stores')
    .select('id, tenant_id, name')
    .eq('id', storeId)
    .maybeSingle()

  if (!storeRow || storeRow.tenant_id !== profile.tenant_id) {
    return { ok: false, message: 'Acesso negado: loja não pertence à empresa.' }
  }

  const featureRes = await getTenantFeatureSettingsForStore(storeId)
  if (!featureRes.success || !featureRes.data.daily_closing_email_enabled) {
    return { ok: false, message: 'O módulo Fechamento Diário está desativado nas opções da empresa.' }
  }

  return {
    ok: true,
    actor: {
      userId: user.id,
      tenantId: profile.tenant_id,
      storeId,
      storeName: storeRow.name || `Loja ${storeId}`,
      role: profile.role,
    },
    admin,
  }
}

type VerifiedActor = {
  userId: string
  tenantId: string
  storeId: number
  storeName: string
  role: string
  employeeId: number
  employeeName: string
}

async function authorizeDailyClosingActor(params: {
  storeId: number
  authToken: string | null
  purpose: EmployeeAuthorizationPurpose
  context: string
}): Promise<{ ok: true; actor: VerifiedActor; admin: any } | { ok: false; message: string }> {
  const session = await authenticateDailyClosingSession(params.storeId)
  if (!session.ok) return session
  const { actor: baseActor, admin } = session

  const verifiedAuth = verifyEmployeeAuthorization(params.authToken, {
    userId: baseActor.userId,
    tenantId: baseActor.tenantId,
    storeId: params.storeId,
    purpose: params.purpose,
    context: params.context,
  })

  if (!verifiedAuth) {
    return { ok: false, message: 'Autorização por PIN ausente, expirada ou inválida para esta operação.' }
  }

  const { data: empRow } = await admin
    .from('employees')
    .select('id, full_name, is_active, store_id, tenant_id')
    .eq('id', verifiedAuth.employeeId)
    .eq('store_id', params.storeId)
    .eq('tenant_id', baseActor.tenantId)
    .maybeSingle()

  if (!empRow || empRow.is_active !== true) {
    return { ok: false, message: 'Funcionário autorizador inativo ou não vinculado a esta loja.' }
  }

  return {
    ok: true,
    admin,
    actor: {
      userId: baseActor.userId,
      tenantId: baseActor.tenantId,
      storeId: params.storeId,
      storeName: baseActor.storeName,
      role: baseActor.role,
      employeeId: Number(empRow.id),
      employeeName: String(empRow.full_name || 'Funcionário'),
    },
  }
}

function emptyManualFields(): ManualClosingFields {
  return {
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
}

function sanitizeManualFields(input: Partial<ManualClosingFields> | null | undefined): {
  ok: true
  fields: ManualClosingFields
} | {
  ok: false
  message: string
} {
  const safeCents = (val: unknown): number | null => {
    if (val === null || val === undefined || val === '') return null
    const num = Number(val)
    if (!Number.isSafeInteger(num) || num < 0) return -1
    return num
  }

  const withdrawalsCents = safeCents(input?.withdrawalsCents)
  const smallExpensesCents = safeCents(input?.smallExpensesCents)
  const cashDepositCents = safeCents(input?.cashDepositCents)
  const checkDepositCents = safeCents(input?.checkDepositCents)
  const cashRemainingCents = safeCents(input?.cashRemainingCents)

  if (
    withdrawalsCents === -1
    || smallExpensesCents === -1
    || cashDepositCents === -1
    || checkDepositCents === -1
    || cashRemainingCents === -1
  ) {
    return { ok: false, message: 'Valores manuais devem ser maiores ou iguais a zero.' }
  }

  const rawLostSales = Array.isArray(input?.lostSales) ? input!.lostSales : []
  const lostSales: LostSaleInput[] = []
  for (const item of rawLostSales) {
    const description = String(item?.description || '').trim()
    if (!description) {
      return { ok: false, message: 'Toda compra perdida registrada exige uma descrição do que foi perdido.' }
    }
    const est = item?.estimated_value_cents === null || item?.estimated_value_cents === undefined
      ? null
      : Number(item.estimated_value_cents)
    if (est !== null && (!Number.isSafeInteger(est) || est < 0)) {
      return { ok: false, message: 'Valor estimado inválido em compra perdida.' }
    }
    lostSales.push({
      description,
      customer_name: item?.customer_name ? String(item.customer_name).trim() : null,
      customer_type: item?.customer_type ? String(item.customer_type).trim() : null,
      attendant_name: item?.attendant_name ? String(item.attendant_name).trim() : null,
      prescription_notes: item?.prescription_notes ? String(item.prescription_notes).trim() : null,
      lens_notes: item?.lens_notes ? String(item.lens_notes).trim() : null,
      estimated_value_cents: est,
      notes: item?.notes ? String(item.notes).trim() : null,
    })
  }

  return {
    ok: true,
    fields: {
      withdrawalsCents,
      withdrawalsNotes: String(input?.withdrawalsNotes || '').trim(),
      smallExpensesCents,
      smallExpensesNotes: String(input?.smallExpensesNotes || '').trim(),
      cashDepositCents,
      checkDepositCents,
      depositResponsible: String(input?.depositResponsible || '').trim(),
      cashRemainingCents,
      lunchResponsible: String(input?.lunchResponsible || '').trim(),
      warrantyRequests: String(input?.warrantyRequests || '').trim(),
      relevantNotes: String(input?.relevantNotes || '').trim(),
      lostSales,
    },
  }
}

function normalizeMethodForCashbox(method: string | null | undefined): string {
  return String(method || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function isMovementCompatibleWithBucket(bucket: CashboxLinkBucket, paymentMethod: string | null | undefined): boolean {
  const norm = normalizeMethodForCashbox(paymentMethod)
  if (!norm) return false
  if (bucket === 'check_deposit') return norm.includes('cheque')
  return norm.includes('dinheiro')
}

async function fetchAllPages<T = any>(
  queryFactory: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>,
  pageSize = 1000
): Promise<{ data: T[]; error: string | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryFactory(from, from + pageSize - 1)
    if (error) {
      return { data: [], error: error.message || 'Falha de paginação ao consultar registros.' }
    }
    const page = data || []
    rows.push(...page)
    if (page.length < pageSize) break
  }
  return { data: rows, error: null }
}

async function fetchInChunks<T = any>(
  ids: number[],
  chunkQuery: (
    chunk: number[],
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>,
  chunkSize = 200
): Promise<{ data: T[]; error: string | null }> {
  if (!ids.length) return { data: [], error: null }
  const rows: T[] = []
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const paged = await fetchAllPages<T>((from, to) => chunkQuery(chunk, from, to))
    if (paged.error) return { data: [], error: paged.error }
    if (paged.data.length) rows.push(...paged.data)
  }
  return { data: rows, error: null }
}

function isStructuredCashboxCategoryForBucket(
  bucket: CashboxLinkBucket,
  category: string | null | undefined
): boolean {
  const norm = normalizeMethodForCashbox(category)
  if (!norm) return false
  switch (bucket) {
    case 'withdrawals':
      return (
        norm === 'sangria' ||
        norm === 'sangrias' ||
        norm === 'retirada' ||
        norm === 'retiradas' ||
        norm === 'retirada / sangria' ||
        norm === 'retirada/sangria' ||
        norm === 'sangria / quebra'
      )
    case 'small_expenses':
      return (
        norm === 'pequena despesa' ||
        norm === 'pequenas despesas' ||
        norm === 'despesa' ||
        norm === 'despesas' ||
        norm === 'despesa de caixa'
      )
    case 'cash_deposit':
      return (
        norm === 'deposito' ||
        norm === 'deposito em dinheiro' ||
        norm === 'deposito dinheiro' ||
        norm === 'deposito bancario'
      )
    case 'check_deposit':
      return (
        norm === 'deposito em cheque' ||
        norm === 'deposito de cheque' ||
        norm === 'deposito cheque' ||
        norm === 'cheque'
      )
    default:
      return false
  }
}

async function fetchPeriodSources(
  admin: any,
  tenantId: string,
  storeId: number,
  startDate: string,
  endDate: string,
  mode: 'day' | 'cash_comparative' | 'sales_comparative'
): Promise<PeriodSourceData> {
  const { startUtc, endUtc } = getSaoPauloRangeBoundsUtc(startDate, endDate)
  const queryErrors: PeriodSourceData['queryErrors'] = {}
  const includeReceipts = mode === 'day' || mode === 'cash_comparative'
  const includeFullDayDetails = mode === 'day'

  const [eventsRes, paymentsRes, instOpsRes, pixSaleRes, pixInstRes] = await Promise.all([
    fetchAllPages<any>((from, to) =>
      admin
        .from('sale_lifecycle_events')
        .select('id, venda_id, event_type, business_date, occurred_at, origin_context, signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents, composition_proven, reverses_event_id, metadata')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('business_date', startDate)
        .lte('business_date', endDate)
        .order('id', { ascending: true })
        .range(from, to)
    ),
    includeReceipts
      ? fetchAllPages<any>((from, to) =>
          admin
            .from('pagamentos')
            .select('id, venda_id, parcela_id, receipt_operation_id, valor_pago, forma_pagamento, data_pagamento, created_at')
            .eq('tenant_id', tenantId)
            .eq('store_id', storeId)
            .gte('data_pagamento', startDate)
            .lte('data_pagamento', endDate)
            .order('id', { ascending: true })
            .range(from, to)
        )
      : Promise.resolve({ data: [], error: null }),
    includeReceipts
      ? fetchAllPages<any>((from, to) =>
          admin
            .from('installment_receipt_operations')
            .select('id, received_on, received_amount, interest_amount, payment_method, reversed_at')
            .eq('tenant_id', tenantId)
            .eq('store_id', storeId)
            .gte('received_on', startDate)
            .lte('received_on', endDate)
            .order('id', { ascending: true })
            .range(from, to)
        )
      : Promise.resolve({ data: [], error: null }),
    includeReceipts
      ? fetchAllPages<any>((from, to) =>
          admin
            .from('pix_sale_charges')
            .select('id, venda_id, settlement_pagamento_id, txid, amount, status, settlement_status, paid_at, provider_settled_at, provider_end_to_end_id, provider_settlement_amount, settlement_date_origin, created_at')
            .eq('tenant_id', tenantId)
            .eq('store_id', storeId)
            .or(`and(created_at.gte.${startUtc},created_at.lt.${endUtc}),and(paid_at.gte.${startUtc},paid_at.lt.${endUtc})`)
            .order('id', { ascending: true })
            .range(from, to)
        )
      : Promise.resolve({ data: [], error: null }),
    includeReceipts
      ? fetchAllPages<any>((from, to) =>
          admin
            .from('pix_installment_charges')
            .select('id, venda_id, settlement_operation_id, txid, amount, status, settlement_status, paid_at, provider_settled_at, provider_end_to_end_id, provider_settlement_amount, settlement_date_origin, created_at')
            .eq('tenant_id', tenantId)
            .eq('store_id', storeId)
            .or(`and(created_at.gte.${startUtc},created_at.lt.${endUtc}),and(paid_at.gte.${startUtc},paid_at.lt.${endUtc})`)
            .order('id', { ascending: true })
            .range(from, to)
        )
      : Promise.resolve({ data: [], error: null }),
  ])

  if (eventsRes.error) queryErrors.events = eventsRes.error
  if (paymentsRes.error) queryErrors.payments = paymentsRes.error
  if (instOpsRes.error) queryErrors.installmentOps = instOpsRes.error
  if (pixSaleRes.error || pixInstRes.error) {
    queryErrors.pixPending = pixSaleRes.error || pixInstRes.error || 'Erro Pix'
  }

  let saleIndications: SaleIndicationRecord[] = []
  const reversals: FinancialReversalRecord[] = []
  let payments: DirectPaymentRecord[] = []
  let reconstructedPayments: DirectPaymentRecord[] = []
  let installmentOps: InstallmentReceiptOperationRecord[] = []
  const pixPendingCharges: PixPendingChargeRecord[] = []
  const salesDetails: DailyClosingSaleDetailRow[] = []

  if (includeReceipts) {
    const [
      pixSaleSettledRes,
      pixInstSettledRes,
      removedOriginalRes,
      walletUsageRes,
      returnsRes,
      removalsDayRes,
      instReversedDayRes,
      walletRevDayRes,
      openedVendasRes,
    ] = await Promise.all([
      fetchAllPages<any>((from, to) =>
        admin
          .from('pix_sale_charges')
          .select('id, venda_id, settlement_pagamento_id, txid, amount, status, settlement_status, paid_at, provider_settled_at, provider_end_to_end_id, provider_settlement_amount, settlement_date_origin, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('provider_settled_at', startUtc)
          .lt('provider_settled_at', endUtc)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllPages<any>((from, to) =>
        admin
          .from('pix_installment_charges')
          .select('id, venda_id, settlement_operation_id, txid, amount, status, settlement_status, paid_at, provider_settled_at, provider_end_to_end_id, provider_settlement_amount, settlement_date_origin, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('provider_settled_at', startUtc)
          .lt('provider_settled_at', endUtc)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllPages<any>((from, to) =>
        admin
          .from('direct_payment_removals')
          .select('id, venda_id, payment_id, payment_snapshot, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('payment_snapshot->>data_pagamento', startDate)
          .lte('payment_snapshot->>data_pagamento', endDate)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllPages<any>((from, to) =>
        admin
          .from('wallet_transactions')
          .select('id, related_venda_id, payment_id, amount, operation_type, operation_payload, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .eq('operation_type', 'Uso_Venda')
          .not('payment_id', 'is', null)
          .or(
            `and(operation_payload->>date.gte.${startDate},operation_payload->>date.lte.${endDate}),and(operation_payload->>date.is.null,created_at.gte.${startUtc},created_at.lt.${endUtc})`
          )
          .order('id', { ascending: true })
          .range(from, to)
      ),
      includeFullDayDetails
        ? fetchAllPages<any>((from, to) =>
            admin
              .from('sale_return_operations')
              .select('id, result, created_at')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .gte('created_at', startUtc)
              .lt('created_at', endUtc)
              .order('id', { ascending: true })
              .range(from, to)
          )
        : Promise.resolve({ data: [], error: null }),
      includeFullDayDetails
        ? fetchAllPages<any>((from, to) =>
            admin
              .from('direct_payment_removals')
              .select('id, venda_id, payment_id, payment_snapshot, created_at')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .gte('created_at', startUtc)
              .lt('created_at', endUtc)
              .order('id', { ascending: true })
              .range(from, to)
          )
        : Promise.resolve({ data: [], error: null }),
      includeFullDayDetails
        ? fetchAllPages<any>((from, to) =>
            admin
              .from('installment_receipt_operations')
              .select('id, received_amount, reversed_at')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .gte('reversed_at', startUtc)
              .lt('reversed_at', endUtc)
              .order('id', { ascending: true })
              .range(from, to)
          )
        : Promise.resolve({ data: [], error: null }),
      includeFullDayDetails
        ? fetchAllPages<any>((from, to) =>
            admin
              .from('wallet_transactions')
              .select('id, amount, reversed_payment_id, created_at')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .not('reversed_payment_id', 'is', null)
              .gte('created_at', startUtc)
              .lt('created_at', endUtc)
              .order('id', { ascending: true })
              .range(from, to)
          )
        : Promise.resolve({ data: [], error: null }),
      includeFullDayDetails
        ? fetchAllPages<any>((from, to) =>
            admin
              .from('vendas')
              .select('id, indicado_por_status, indicado_por, valor_final')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .gte('created_at', startUtc)
              .lt('created_at', endUtc)
              .order('id', { ascending: true })
              .range(from, to)
          )
        : Promise.resolve({ data: [], error: null }),
    ])

    if (pixSaleSettledRes.error || pixInstSettledRes.error) {
      queryErrors.pixPending = pixSaleSettledRes.error || pixInstSettledRes.error
    }
    if (removedOriginalRes.error || walletUsageRes.error || returnsRes.error || removalsDayRes.error || instReversedDayRes.error || walletRevDayRes.error) {
      queryErrors.reversals =
        returnsRes.error ||
        removalsDayRes.error ||
        instReversedDayRes.error ||
        walletRevDayRes.error ||
        removedOriginalRes.error ||
        walletUsageRes.error
    }
    if (openedVendasRes.error) {
      queryErrors.indications = openedVendasRes.error
    }

    const activePaymentIds = paymentsRes.data.map((p: any) => Number(p.id)).filter(Number.isSafeInteger)
    const reconstructedRemovedList: Array<{ raw: any; snap: any }> = []
    for (const rm of removedOriginalRes.data) {
      const snap = (rm.payment_snapshot || {}) as Record<string, any>
      const pid = Number(rm.payment_id || snap.id || 0)
      if (!pid || activePaymentIds.includes(pid)) continue
      reconstructedRemovedList.push({ raw: rm, snap })
    }

    const allCandidatePaymentIds = Array.from(
      new Set([
        ...activePaymentIds,
        ...reconstructedRemovedList.map((item) => Number(item.raw.payment_id || item.snap.id)),
      ])
    )
    const allCandidateOpIds = Array.from(
      new Set(instOpsRes.data.map((o: any) => Number(o.id)).filter(Number.isSafeInteger))
    )

    // Batch lookup Pix charges by canonical settlement IDs so charges created/settled outside the window still link cleanly
    const [linkedSaleChargesRes, linkedInstChargesRes] = await Promise.all([
      fetchInChunks<any>(allCandidatePaymentIds, (chunk, from, to) =>
        admin
          .from('pix_sale_charges')
          .select('id, venda_id, settlement_pagamento_id, txid, amount, status, settlement_status, paid_at, provider_settled_at, provider_end_to_end_id, provider_settlement_amount, settlement_date_origin, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .in('settlement_pagamento_id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchInChunks<any>(allCandidateOpIds, (chunk, from, to) =>
        admin
          .from('pix_installment_charges')
          .select('id, venda_id, settlement_operation_id, txid, amount, status, settlement_status, paid_at, provider_settled_at, provider_end_to_end_id, provider_settlement_amount, settlement_date_origin, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .in('settlement_operation_id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ])

    if (linkedSaleChargesRes.error || linkedInstChargesRes.error) {
      queryErrors.pixPending = linkedSaleChargesRes.error || linkedInstChargesRes.error
    }

    const pixSaleByPaymentId = new Map<number, any>()
    for (const c of [...pixSaleRes.data, ...pixSaleSettledRes.data, ...linkedSaleChargesRes.data]) {
      const settlementPid = c.settlement_pagamento_id != null ? Number(c.settlement_pagamento_id) : null
      if (settlementPid) pixSaleByPaymentId.set(settlementPid, c)
      if (c.status === 'PAID' && c.settlement_status !== 'COMPLETED') {
        const refTs = c.provider_settled_at || c.paid_at || c.created_at || null
        const refDate = refTs ? toSaoPauloIsoDate(refTs) : null
        if ((!refDate || (refDate >= startDate && refDate <= endDate)) && !pixPendingCharges.some((x) => x.id === Number(c.id))) {
          pixPendingCharges.push({
            id: Number(c.id),
            venda_id: c.venda_id ? Number(c.venda_id) : null,
            amount: c.amount,
            paid_at: c.paid_at || null,
            provider_settled_at: c.provider_settled_at || null,
            created_at: c.created_at || null,
            date_uncertain: !c.provider_settled_at,
            settlement_status: c.settlement_status || null,
            status: c.status,
          })
        }
      }
    }

    const pixInstByOpId = new Map<number, any>()
    for (const c of [...pixInstRes.data, ...pixInstSettledRes.data, ...linkedInstChargesRes.data]) {
      if (c.settlement_operation_id) pixInstByOpId.set(Number(c.settlement_operation_id), c)
      if (c.status === 'PAID' && c.settlement_status !== 'COMPLETED') {
        const refTs = c.provider_settled_at || c.paid_at || c.created_at || null
        const refDate = refTs ? toSaoPauloIsoDate(refTs) : null
        if ((!refDate || (refDate >= startDate && refDate <= endDate)) && !pixPendingCharges.some((x) => x.id === Number(c.id) + 1000000000)) {
          pixPendingCharges.push({
            id: Number(c.id) + 1000000000,
            venda_id: c.venda_id ? Number(c.venda_id) : null,
            amount: c.amount,
            paid_at: c.paid_at || null,
            provider_settled_at: c.provider_settled_at || null,
            created_at: c.created_at || null,
            date_uncertain: !c.provider_settled_at,
            settlement_status: c.settlement_status || null,
            status: c.status,
          })
        }
      }
    }

    const extraPaymentIds = Array.from(pixSaleByPaymentId.keys())
    const existingPaymentIds = new Set(activePaymentIds)
    const reconstructedPaymentIds = new Set(
      reconstructedRemovedList.map((item) => Number(item.raw.payment_id || item.snap.id))
    )
    const missingPaymentIds = extraPaymentIds.filter(
      (id) => !existingPaymentIds.has(id) && !reconstructedPaymentIds.has(id)
    )
    let allPaymentRows = [...paymentsRes.data]
    if (missingPaymentIds.length > 0) {
      const extraRowsRes = await fetchInChunks<any>(missingPaymentIds, (chunk, from, to) =>
        admin
          .from('pagamentos')
          .select('id, venda_id, parcela_id, receipt_operation_id, valor_pago, forma_pagamento, data_pagamento, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .in('id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
      )
      if (extraRowsRes.error) queryErrors.payments = extraRowsRes.error
      if (extraRowsRes.data.length) allPaymentRows = [...allPaymentRows, ...extraRowsRes.data]
    }

    const toDirectRecord = (p: any, fromRemoval = false): DirectPaymentRecord => {
      const pid = Number(p.id)
      const linkedPix = pixSaleByPaymentId.get(pid)
      return {
        id: pid,
        venda_id: p.venda_id ? Number(p.venda_id) : null,
        parcela_id: p.parcela_id ? Number(p.parcela_id) : null,
        receipt_operation_id: p.receipt_operation_id ? Number(p.receipt_operation_id) : null,
        valor_pago: p.valor_pago,
        forma_pagamento: p.forma_pagamento || null,
        data_pagamento: p.data_pagamento || null,
        created_at: p.created_at,
        is_pix_integrated: Boolean(linkedPix) || isIntegratedPixPaymentMethod(p.forma_pagamento),
        pix_settlement_origin: linkedPix?.settlement_date_origin || null,
        pix_provider_settled_at: linkedPix?.provider_settled_at || null,
        pix_end_to_end_id: linkedPix?.provider_end_to_end_id || null,
        pix_settlement_amount_cents:
          linkedPix?.provider_settlement_amount != null
            ? toCents(linkedPix.provider_settlement_amount)
            : null,
        reconstructed_from_removal: fromRemoval,
      }
    }

    payments = allPaymentRows.map((p: any) => toDirectRecord(p, false))
    const seenPaymentIds = new Set(payments.map((p) => p.id))

    reconstructedPayments = reconstructedRemovedList
      .filter(({ raw, snap }) => !seenPaymentIds.has(Number(raw.payment_id || snap.id)))
      .map(({ raw, snap }) => {
        const pid = Number(raw.payment_id || snap.id)
        seenPaymentIds.add(pid)
        return toDirectRecord(
          {
            id: pid,
            venda_id: raw.venda_id ?? snap.venda_id ?? null,
            parcela_id: snap.parcela_id ?? null,
            receipt_operation_id: snap.receipt_operation_id ?? null,
            valor_pago: snap.valor_pago,
            forma_pagamento: snap.forma_pagamento ?? null,
            data_pagamento: snap.data_pagamento ?? null,
            created_at: snap.created_at ?? raw.created_at,
          },
          true
        )
      })

    for (const wt of walletUsageRes.data) {
      const pid = Number(wt.payment_id || 0)
      if (!pid || seenPaymentIds.has(pid)) continue
      const opDate = String(wt.operation_payload?.date || toSaoPauloIsoDate(wt.created_at))
      if (opDate < startDate || opDate > endDate) continue
      seenPaymentIds.add(pid)
      reconstructedPayments.push(
        toDirectRecord(
          {
            id: pid,
            venda_id: wt.related_venda_id ?? wt.operation_payload?.sale ?? null,
            parcela_id: null,
            receipt_operation_id: null,
            valor_pago: Math.abs(Number(wt.amount || 0)),
            forma_pagamento: 'Crédito em Loja',
            data_pagamento: opDate,
            created_at: wt.created_at,
          },
          true
        )
      )
    }

    const extraOpIds = Array.from(pixInstByOpId.keys())
    const existingOpIds = new Set(activePaymentIds.length >= 0 ? allCandidateOpIds : [])
    const missingOpIds = extraOpIds.filter((id) => !existingOpIds.has(id))
    let allInstOps = [...instOpsRes.data]
    if (missingOpIds.length > 0) {
      const extraOpsRes = await fetchInChunks<any>(missingOpIds, (chunk, from, to) =>
        admin
          .from('installment_receipt_operations')
          .select('id, received_on, received_amount, interest_amount, payment_method, reversed_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .in('id', chunk)
          .order('id', { ascending: true })
          .range(from, to)
      )
      if (extraOpsRes.error) queryErrors.installmentOps = extraOpsRes.error
      if (extraOpsRes.data.length) allInstOps = [...allInstOps, ...extraOpsRes.data]
    }

    installmentOps = allInstOps.map((op: any) => {
      const linkedPix = pixInstByOpId.get(Number(op.id))
      return {
        id: Number(op.id),
        received_on: op.received_on,
        received_amount: op.received_amount,
        interest_amount: op.interest_amount,
        payment_methods: op.payment_method || null,
        reversed_at: op.reversed_at || null,
        is_pix_integrated: Boolean(linkedPix) || isIntegratedPixPaymentMethod(op.payment_method),
        pix_settlement_origin: linkedPix?.settlement_date_origin || null,
        pix_provider_settled_at: linkedPix?.provider_settled_at || null,
        pix_end_to_end_id: linkedPix?.provider_end_to_end_id || null,
        pix_settlement_amount_cents:
          linkedPix?.provider_settlement_amount != null
            ? toCents(linkedPix.provider_settlement_amount)
            : null,
      }
    })

    if (includeFullDayDetails) {
      for (const r of returnsRes.data) {
        const resObj = (r.result || {}) as Record<string, any>
        const returnAmount = toCents(resObj.amount ?? resObj.credit_amount ?? resObj.refunded_amount ?? 0)
        if (returnAmount > 0) {
          reversals.push({
            id: Number(r.id),
            kind: 'sale_return_credit',
            amount_cents: returnAmount,
            business_date: toSaoPauloIsoDate(r.created_at),
            is_monetary_refund: false,
          })
        }
      }
      for (const rm of removalsDayRes.data) {
        const amt = toCents((rm.payment_snapshot as any)?.valor_pago ?? 0)
        if (amt > 0) {
          reversals.push({
            id: Number(rm.id),
            kind: 'direct_payment_removal',
            amount_cents: amt,
            business_date: toSaoPauloIsoDate(rm.created_at),
            is_monetary_refund: false,
          })
        }
      }
      for (const revOp of instReversedDayRes.data) {
        const amt = toCents(revOp.received_amount ?? 0)
        if (amt > 0 && revOp.reversed_at) {
          reversals.push({
            id: Number(revOp.id),
            kind: 'installment_reversal',
            amount_cents: amt,
            business_date: toSaoPauloIsoDate(revOp.reversed_at),
            is_monetary_refund: false,
          })
        }
      }
      for (const wtRev of walletRevDayRes.data) {
        const amt = Math.abs(toCents(wtRev.amount ?? 0))
        if (amt > 0) {
          reversals.push({
            id: Number(wtRev.id),
            kind: 'wallet_reversal',
            amount_cents: amt,
            business_date: toSaoPauloIsoDate(wtRev.created_at),
            is_monetary_refund: false,
          })
        }
      }

      saleIndications = openedVendasRes.data.map((v: any) => ({
        id: Number(v.id),
        indicado_por_status: v.indicado_por_status || null,
        indicado_por: v.indicado_por || null,
        net_amount_cents: toCents(v.valor_final || 0),
      }))

      // Build per-sale details rows for all vendas touched in today's events
      const dayVendaIds = Array.from(
        new Set(eventsRes.data.map((e: any) => Number(e.venda_id)).filter(Number.isSafeInteger))
      )
      if (dayVendaIds.length > 0) {
        const vendasRes = await fetchInChunks<any>(dayVendaIds, (chunk, from, to) =>
          admin
            .from('vendas')
            .select('id, customer_id, employee_id, status, valor_total, valor_final, indicado_por_status, indicado_por')
            .eq('tenant_id', tenantId)
            .eq('store_id', storeId)
            .in('id', chunk)
            .order('id', { ascending: true })
            .range(from, to)
        )
        const customerIds = Array.from(
          new Set(vendasRes.data.map((v: any) => Number(v.customer_id)).filter(Number.isSafeInteger))
        )
        const employeeIds = Array.from(
          new Set(vendasRes.data.map((v: any) => Number(v.employee_id)).filter(Number.isSafeInteger))
        )
        const [customersRes, employeesRes, itensRes, finRes] = await Promise.all([
          fetchInChunks<any>(customerIds, (chunk, from, to) =>
            admin.from('customers').select('id, full_name').in('id', chunk).order('id', { ascending: true }).range(from, to)
          ),
          fetchInChunks<any>(employeeIds, (chunk, from, to) =>
            admin.from('employees').select('id, full_name').in('id', chunk).order('id', { ascending: true }).range(from, to)
          ),
          fetchInChunks<any>(dayVendaIds, (chunk, from, to) =>
            admin
              .from('venda_itens')
              .select('id, venda_id, item_tipo, descricao, quantidade, valor_total_item')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .in('venda_id', chunk)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchInChunks<any>(dayVendaIds, (chunk, from, to) =>
            admin
              .from('financiamento_loja')
              .select('id, venda_id, quantidade_parcelas, valor_total_financiado')
              .eq('tenant_id', tenantId)
              .eq('store_id', storeId)
              .in('venda_id', chunk)
              .order('id', { ascending: true })
              .range(from, to)
          ),
        ])
        const salesDetailsErrors = [
          vendasRes.error,
          customersRes.error,
          employeesRes.error,
          itensRes.error,
          finRes.error,
        ].filter(Boolean)
        if (salesDetailsErrors.length > 0) {
          queryErrors.salesDetails = salesDetailsErrors.join(' | ')
        }
        const customerNameById = new Map(customersRes.data.map((c: any) => [Number(c.id), String(c.full_name || '')]))
        const employeeNameById = new Map(employeesRes.data.map((e: any) => [Number(e.id), String(e.full_name || '')]))
        const vendaMap = new Map(vendasRes.data.map((v: any) => [Number(v.id), v]))
        const itemsByVenda = new Map<number, any[]>()
        for (const it of itensRes.data) {
          const vid = Number(it.venda_id)
          const list = itemsByVenda.get(vid) || []
          list.push(it)
          itemsByVenda.set(vid, list)
        }
        const financingByVenda = new Map<number, any>()
        for (const fin of finRes.data) {
          financingByVenda.set(Number(fin.venda_id), fin)
        }

        const eventsByVenda = new Map<number, any[]>()
        for (const ev of eventsRes.data) {
          const vid = Number(ev.venda_id)
          const list = eventsByVenda.get(vid) || []
          list.push(ev)
          eventsByVenda.set(vid, list)
        }

        const paymentsByVenda = new Map<number, DirectPaymentRecord[]>()
        for (const p of [...payments, ...reconstructedPayments]) {
          if (!p.venda_id) continue
          const list = paymentsByVenda.get(p.venda_id) || []
          if (!list.some((x) => x.id === p.id)) list.push(p)
          paymentsByVenda.set(p.venda_id, list)
        }

        for (const vid of dayVendaIds.sort((a, b) => a - b)) {
          const v = vendaMap.get(vid)
          const vEvents = eventsByVenda.get(vid) || []
          const vPays = paymentsByVenda.get(vid) || []
          const vItems = itemsByVenda.get(vid) || []
          const fin = financingByVenda.get(vid)
          const closedEv =
            [...vEvents]
              .reverse()
              .find((e) => e.event_type === 'reclosed' || e.event_type === 'closed') || null
          const fallbackEv = vEvents[vEvents.length - 1] || null
          const grossCents = vEvents
            .filter((e) => e.event_type === 'closed')
            .reduce((acc, e) => acc + Number(e.signed_amount_cents || 0), 0)
          const netCents =
            closedEv?.net_amount_cents != null
              ? Number(closedEv.net_amount_cents)
              : closedEv?.signed_amount_cents != null
                ? Number(closedEv.signed_amount_cents)
                : null
          const meta =
            closedEv?.metadata && typeof closedEv.metadata === 'object'
              ? (closedEv.metadata as Record<string, unknown>)
              : null
          const hasFrozenItems = Boolean(
            meta && Object.prototype.hasOwnProperty.call(meta, 'items_summary')
          )
          const hasFrozenInstallments = Boolean(
            meta && Object.prototype.hasOwnProperty.call(meta, 'installments_summary')
          )
          const frozenItemsSummary =
            hasFrozenItems && typeof meta?.items_summary === 'string' && meta.items_summary.trim()
              ? meta.items_summary.trim()
              : null
          const frozenInstallmentsSummary =
            hasFrozenInstallments &&
            typeof meta?.installments_summary === 'string' &&
            meta.installments_summary.trim()
              ? meta.installments_summary.trim()
              : null
          const itemsSummary = hasFrozenItems
            ? frozenItemsSummary
            : itensRes.error
              ? 'Indisponível (falha de leitura)'
              : vItems.length
                ? vItems
                    .slice(0, 3)
                    .map((it: any) => `${Number(it.quantidade || 1)}x ${String(it.descricao || it.item_tipo || 'Item').trim()}`)
                    .join(', ') + (vItems.length > 3 ? ` (+${vItems.length - 3})` : '')
                : null
          const installmentsSummary = hasFrozenInstallments
            ? frozenInstallmentsSummary
            : finRes.error
              ? 'Indisponível (falha de leitura)'
              : fin
                ? `${Number(fin.quantidade_parcelas || 0)}x — R$ ${(toCents(fin.valor_total_financiado) / 100).toFixed(2)}`
                : null
          const paymentSummary = vPays.length
            ? vPays.map((p) => `${p.forma_pagamento || 'Não informado'}: R$ ${(toCents(p.valor_pago) / 100).toFixed(2)}`).join(', ')
            : 'Sem pagamento direto no dia'
          salesDetails.push({
            vendaId: vid,
            saleNumber: `#${vid}`,
            customerName: vendasRes.error || customersRes.error
              ? 'Indisponível (falha de leitura)'
              : v?.customer_id
                ? customerNameById.get(Number(v.customer_id)) || null
                : null,
            sellerName: vendasRes.error || employeesRes.error
              ? 'Indisponível (falha de leitura)'
              : v?.employee_id
                ? employeeNameById.get(Number(v.employee_id)) || null
                : null,
            status: v?.status || fallbackEv?.event_type || '—',
            eventTypes: Array.from(new Set(vEvents.map((e) => String(e.event_type)))),
            grossAmountCents: grossCents,
            netAmountCents: netCents,
            cashComponentCents: closedEv?.cash_component_cents != null ? Number(closedEv.cash_component_cents) : null,
            financingComponentCents: closedEv?.financing_component_cents != null ? Number(closedEv.financing_component_cents) : null,
            indicatedByStatus: v?.indicado_por_status || null,
            indicatedByName: v?.indicado_por || null,
            itemsSummary,
            installmentsSummary,
            paymentSummary,
          })
        }
      }
    }
  }

  const events: SaleLifecycleEventRecord[] = eventsRes.data.map((e: any) => ({
    id: Number(e.id),
    venda_id: Number(e.venda_id),
    event_type: e.event_type,
    business_date: e.business_date,
    occurred_at: e.occurred_at,
    origin_context: e.origin_context,
    signed_amount_cents: Number(e.signed_amount_cents || 0),
    net_amount_cents: e.net_amount_cents !== null ? Number(e.net_amount_cents) : null,
    cash_component_cents: e.cash_component_cents !== null ? Number(e.cash_component_cents) : null,
    financing_component_cents: e.financing_component_cents !== null ? Number(e.financing_component_cents) : null,
    composition_proven: e.composition_proven === true,
    reverses_event_id: e.reverses_event_id !== null ? Number(e.reverses_event_id) : null,
  }))

  return {
    startDate,
    endDate,
    events,
    payments,
    reconstructedPayments,
    installmentOps,
    pixPendingCharges,
    reversals,
    saleIndications,
    salesDetails,
    queryErrors,
  }
}

async function fetchCashboxForDate(
  admin: any,
  tenantId: string,
  storeId: number,
  closingDate: string
): Promise<{
  availableMovements: CashboxMovementCandidate[]
  closedCashboxSession: CashboxSessionRecord | null
  validCaixaIds: Set<number>
  cashboxQueryError: string | null
}> {
  const { startUtc, endUtc } = getSaoPauloDayBoundsUtc(closingDate)

  const [caixasRes, movesRes] = await Promise.all([
    fetchAllPages<any>((from, to) =>
      admin
        .from('caixa_diario')
        .select('id, status, data_abertura, data_fechamento, saldo_final, closing_count_source, closing_counted_at, closing_counted_by_user_id, closing_counted_by_employee_id')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('data_abertura', startUtc)
        .lt('data_abertura', endUtc)
        .order('id', { ascending: false })
        .range(from, to)
    ),
    fetchAllPages<any>((from, to) =>
      admin
        .from('caixa_movimentacoes')
        .select('id, caixa_id, tipo, forma_pagamento, valor, descricao, categoria, created_at')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .eq('tipo', 'Saida')
        .gte('created_at', startUtc)
        .lt('created_at', endUtc)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ])

  if (caixasRes.error || movesRes.error) {
    return {
      availableMovements: [],
      closedCashboxSession: null,
      validCaixaIds: new Set<number>(),
      cashboxQueryError: caixasRes.error || movesRes.error || 'Erro ao ler Livro Caixa.',
    }
  }

  const validCaixaIds = new Set<number>((caixasRes.data || []).map((c: any) => Number(c.id)))
  const closedRow = (caixasRes.data || []).find((c: any) => c.status === 'Fechado') || null
  let employeeName: string | null = null
  let employeeLookupError: string | null = null
  if (closedRow?.closing_counted_by_employee_id) {
    const { data: emp, error: empErr } = await admin
      .from('employees')
      .select('full_name')
      .eq('id', closedRow.closing_counted_by_employee_id)
      .maybeSingle()
    if (empErr) {
      employeeLookupError = empErr.message || 'Falha ao consultar funcionário responsável pela contagem.'
      employeeName = 'Indisponível (falha de leitura)'
    } else {
      employeeName = emp?.full_name || null
    }
  }

  const closedCashboxSession: CashboxSessionRecord | null = closedRow
    ? {
        id: Number(closedRow.id),
        status: closedRow.status,
        data_abertura: closedRow.data_abertura,
        data_fechamento: closedRow.data_fechamento,
        saldo_final: closedRow.saldo_final,
        closing_count_source: closedRow.closing_count_source || null,
        closing_counted_at: closedRow.closing_counted_at || null,
        closing_counted_by_user_id: closedRow.closing_counted_by_user_id || null,
        closing_counted_by_employee_id: closedRow.closing_counted_by_employee_id
          ? Number(closedRow.closing_counted_by_employee_id)
          : null,
        closing_counted_by_employee_name: employeeName,
      }
    : null

  const seenMoveIds = new Set<number>()
  const availableMovements: CashboxMovementCandidate[] = []
  for (const m of movesRes.data) {
    const id = Number(m.id)
    if (!validCaixaIds.has(Number(m.caixa_id)) || seenMoveIds.has(id)) continue
    seenMoveIds.add(id)
    availableMovements.push({
      id,
      caixa_id: Number(m.caixa_id),
      movement_date: toSaoPauloIsoDate(m.created_at),
      tipo: m.tipo,
      forma_pagamento: m.forma_pagamento ? String(m.forma_pagamento).trim() || null : null,
      valor_cents: toCents(m.valor),
      descricao: m.descricao || '',
      categoria: m.categoria || null,
      created_at: m.created_at,
    })
  }

  return {
    availableMovements,
    closedCashboxSession,
    validCaixaIds,
    cashboxQueryError: employeeLookupError,
  }
}

async function fetchCashboxForDateSummary(
  admin: any,
  tenantId: string,
  storeId: number,
  closingDate: string
): Promise<{
  availableMovements: CashboxMovementCandidate[]
  closedCashboxSession: CashboxSessionRecord | null
  validCaixaIds: Set<number>
  cashboxQueryError: string | null
}> {
  return fetchCashboxForDate(admin, tenantId, storeId, closingDate) as any
}

async function computeLiveCalculationForDate(params: {
  admin: any
  tenantId: string
  storeId: number
  closingDate: string
  manualFields: ManualClosingFields
  requestedLinks: Array<{
    link_bucket: CashboxLinkBucket
    caixa_movimentacao_id: number
    declared_purpose?: string | null
    operator_justification?: string | null
  }>
  allowMissingSavedLinks?: boolean
}) {
  const ranges = getComparativePeriodRanges(params.closingDate)

  const [
    markersRes,
    day,
    currentMonth,
    previousMonth,
    previousYearMonth,
    previousDay,
    previousWeekWeekday,
    cashbox,
  ] = await Promise.all([
    fetchAllPages<any>((from, to) =>
      params.admin
        .from('daily_closing_coverage_markers')
        .select('id, metric_key, source_key, coverage_started_at, is_active, suspended_from, suspended_until, reason, contract_version')
        .eq('tenant_id', params.tenantId)
        .eq('store_id', params.storeId)
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, params.closingDate, params.closingDate, 'day'),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.currentMonth.startDate, ranges.currentMonth.endDate, 'cash_comparative'),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousMonth.startDate, ranges.previousMonth.endDate, 'cash_comparative'),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousYearMonth.startDate, ranges.previousYearMonth.endDate, 'cash_comparative'),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousDay.date, ranges.previousDay.date, 'sales_comparative'),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousWeekSameWeekday.date, ranges.previousWeekSameWeekday.date, 'sales_comparative'),
    fetchCashboxForDateSummary(params.admin, params.tenantId, params.storeId, params.closingDate),
  ])

  const coverageMarkers: CoverageMarkerRecord[] = markersRes.error ? [] : (markersRes.data || [])
  if (markersRes.error) {
    day.queryErrors.coverage = markersRes.error
  }

  // Validate cashbox links strictly against loaded availableMovements (same store/tenant/date/Saida/method, no duplicates)
  const movementById = new Map(cashbox.availableMovements.map((m) => [m.id, m]))
  const seenMovementIds = new Set<number>()
  const validatedLinks: CashboxMovementLinkInput[] = []

  for (const link of params.requestedLinks) {
    const movId = Number(link.caixa_movimentacao_id)
    if (!Number.isSafeInteger(movId) || seenMovementIds.has(movId)) {
      if (params.allowMissingSavedLinks) continue
      throw new Error('Movimentação do Livro Caixa duplicada ou inválida na vinculação.')
    }
    const mov = movementById.get(movId)
    if (!mov || mov.tipo !== 'Saida' || mov.movement_date !== params.closingDate || !cashbox.validCaixaIds.has(mov.caixa_id)) {
      if (params.allowMissingSavedLinks) continue
      throw new Error(`A movimentação #${movId} não pertence a um caixa desta loja/data ou não é uma saída válida.`)
    }
    if (!isMovementCompatibleWithBucket(link.link_bucket, mov.forma_pagamento)) {
      if (params.allowMissingSavedLinks) continue
      throw new Error(`A forma de pagamento da movimentação #${movId} (${mov.forma_pagamento || 'Não informado'}) não é compatível com esta categoria.`)
    }
    const declaredPurpose = link.declared_purpose ? String(link.declared_purpose).trim() : null
    const operatorJustification = link.operator_justification ? String(link.operator_justification).trim() : null
    if (!isStructuredCashboxCategoryForBucket(link.link_bucket, mov.categoria) && (!declaredPurpose || !operatorJustification || operatorJustification.length < 3)) {
      if (params.allowMissingSavedLinks) continue
      throw new Error(`A movimentação #${movId} possui categoria não estruturada (${mov.categoria || 'sem categoria'}) e exige finalidade declarada e justificativa do operador para vinculação.`)
    }
    seenMovementIds.add(movId)
    validatedLinks.push({
      link_bucket: link.link_bucket,
      caixa_movimentacao_id: mov.id,
      caixa_id: mov.caixa_id,
      movement_date: mov.movement_date,
      movement_type: mov.tipo,
      payment_method: mov.forma_pagamento,
      amount_cents: mov.valor_cents,
      description_snapshot: mov.descricao,
      category_snapshot: mov.categoria,
      declared_purpose: declaredPurpose,
      operator_justification: operatorJustification,
      movement_created_at_snapshot: mov.created_at,
    })
  }

  const calc = calculateDailyClosing({
    closingDate: params.closingDate,
    coverageMarkers,
    day,
    currentMonth,
    previousMonth,
    previousYearMonth,
    previousDay,
    previousWeekWeekday,
    manualFields: params.manualFields,
    cashboxLinks: validatedLinks,
    availableMovements: cashbox.availableMovements,
    closedCashboxSession: cashbox.closedCashboxSession,
    cashboxQueryError: cashbox.cashboxQueryError,
  })

  return {
    receipts: day.payments.map(p => ({
      id: p.id,
      method: p.forma_pagamento,
      cents: toCents(p.valor_pago),
      installment: p.parcela_id != null || p.receipt_operation_id != null,
    })),
    summary: calc.summary,
    monthSales: calc.monthSales,
    cashboxComparison: calc.cashboxComparison,
    validatedLinks,
    availableMovements: cashbox.availableMovements,
  }
}

function hydrateRevisionRow(
  row: any,
  lostSales: any[]
): DailyClosingRevisionDto {
  return {
    id: Number(row.id),
    daily_closing_id: Number(row.daily_closing_id),
    store_id: Number(row.store_id),
    closing_date: row.closing_date,
    revision_number: Number(row.revision_number),
    base_revision_number: Number(row.base_revision_number),
    preview_id: row.preview_id,
    preview_hash: row.preview_hash,
    manualFields: {
      withdrawalsCents: row.manual_withdrawals_cents !== null ? Number(row.manual_withdrawals_cents) : null,
      withdrawalsNotes: row.manual_withdrawals_notes || '',
      smallExpensesCents: row.manual_small_expenses_cents !== null ? Number(row.manual_small_expenses_cents) : null,
      smallExpensesNotes: row.manual_small_expenses_notes || '',
      cashDepositCents: row.manual_cash_deposit_cents !== null ? Number(row.manual_cash_deposit_cents) : null,
      checkDepositCents: row.manual_check_deposit_cents !== null ? Number(row.manual_check_deposit_cents) : null,
      depositResponsible: row.manual_deposit_responsible || '',
      cashRemainingCents: row.manual_cash_remaining_cents !== null ? Number(row.manual_cash_remaining_cents) : null,
      lunchResponsible: row.manual_lunch_responsible || '',
      warrantyRequests: row.manual_warranty_requests || '',
      relevantNotes: row.manual_relevant_notes || '',
      lostSales: lostSales.map((ls) => ({
        description: ls.description,
        customer_name: ls.customer_name || null,
        customer_type: ls.customer_type || null,
        attendant_name: ls.attendant_name || null,
        prescription_notes: ls.prescription_notes || null,
        lens_notes: ls.lens_notes || null,
        estimated_value_cents: ls.estimated_value_cents !== null ? Number(ls.estimated_value_cents) : null,
        notes: ls.notes || null,
      })),
    },
    systemSummary: row.system_summary_snapshot as DailyClosingSummary,
    coverage: (row.coverage_snapshot || []) as DailyClosingSummary['coverage'],
    cashboxComparison: row.cashbox_comparison_snapshot as CashboxComparisonSnapshot,
    created_by_user_id: row.created_by_user_id,
    created_by_employee_id: Number(row.created_by_employee_id),
    created_by_employee_name: row.created_by_employee_name,
    created_at: row.created_at,
  }
}

function buildRevisionDiffs(
  previous: DailyClosingRevisionDto | null,
  current: {
    summary: DailyClosingSummary
    manualFields: ManualClosingFields
    cashboxComparison?: CashboxComparisonSnapshot | null
  }
): RevisionDiffItem[] {
  if (!previous) return []
  const diffs: RevisionDiffItem[] = []
  const fmtCents = (v: number | null) =>
    v === null ? 'Não informado' : (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  const compareField = (label: string, prevVal: string, currVal: string) => {
    if (prevVal !== currVal) {
      diffs.push({ field: label, previousValue: prevVal, currentValue: currVal })
    }
  }

  compareField(
    'Saldo líquido de vendas',
    fmtCents(previous.systemSummary.salesOfDay.closedNetAmount.amountCents),
    fmtCents(current.summary.salesOfDay.closedNetAmount.amountCents)
  )
  compareField(
    'Caixa monetário recebido',
    fmtCents(previous.systemSummary.receiptsOfDay.monetaryCashInTotal.amountCents),
    fmtCents(current.summary.receiptsOfDay.monetaryCashInTotal.amountCents)
  )
  compareField(
    'Retiradas manuais',
    fmtCents(previous.manualFields.withdrawalsCents),
    fmtCents(current.manualFields.withdrawalsCents)
  )
  compareField(
    'Pequenos gastos manuais',
    fmtCents(previous.manualFields.smallExpensesCents),
    fmtCents(current.manualFields.smallExpensesCents)
  )
  compareField(
    'Depósito em dinheiro',
    fmtCents(previous.manualFields.cashDepositCents),
    fmtCents(current.manualFields.cashDepositCents)
  )
  compareField(
    'Depósito em cheque',
    fmtCents(previous.manualFields.checkDepositCents),
    fmtCents(current.manualFields.checkDepositCents)
  )
  compareField(
    'Dinheiro que ficou na gaveta',
    fmtCents(previous.manualFields.cashRemainingCents),
    fmtCents(current.manualFields.cashRemainingCents)
  )
  if (current.cashboxComparison && previous.cashboxComparison) {
    for (const prevBucket of previous.cashboxComparison.buckets) {
      const currBucket = current.cashboxComparison.buckets.find((b) => b.bucket === prevBucket.bucket)
      if (!currBucket) continue
      const formatLinksSig = (links: typeof prevBucket.links) =>
        links
          .map((l) =>
            stableStringify({
              link_bucket: l.link_bucket,
              caixa_movimentacao_id: l.caixa_movimentacao_id,
              caixa_id: l.caixa_id,
              movement_date: l.movement_date,
              movement_type: l.movement_type,
              payment_method: l.payment_method ?? null,
              amount_cents: l.amount_cents,
              description_snapshot: l.description_snapshot || '',
              category_snapshot: l.category_snapshot ?? null,
              declared_purpose: l.declared_purpose ?? null,
              operator_justification: l.operator_justification ?? null,
              movement_created_at_snapshot: l.movement_created_at_snapshot ?? null,
            })
          )
          .sort()
          .join(' | ') || 'sem vínculos'
      compareField(
        `Livro Caixa vinculado (${prevBucket.label})`,
        `${fmtCents(prevBucket.linkedCashboxCents)} (${prevBucket.linkedMovementsCount} lanç.: ${formatLinksSig(prevBucket.links)})`,
        `${fmtCents(currBucket.linkedCashboxCents)} (${currBucket.linkedMovementsCount} lanç.: ${formatLinksSig(currBucket.links)})`
      )
    }
    const formatDrawerSig = (d: DailyClosingRevisionDto['cashboxComparison']['drawerCashComparison']) =>
      `${fmtCents(d.cashboxClosedCountCents)} [${d.cashboxCountSource} | comparable=${d.comparable} | user=${d.countedByUserId || 'sem-user'} | emp=${d.countedByEmployeeId ?? 'sem-emp'}:${d.countedByEmployeeName || 'sem-nome'} | at=${d.countedAt || 'sem-hora'}]`
    compareField(
      'Contagem física no Livro Caixa (gaveta)',
      formatDrawerSig(previous.cashboxComparison.drawerCashComparison),
      formatDrawerSig(current.cashboxComparison.drawerCashComparison)
    )
  }
  const formatMetricSig = (m?: { state?: string; amountCents?: number | null; count?: number; coverage?: string }) =>
    `${m?.state || 'missing'}:${m?.coverage || 'unknown'}:${fmtCents(m?.amountCents ?? null)} (${m?.count ?? 0})`
  const methodPairs: Array<[string, keyof DailyClosingSummary['receiptsOfDay']['byMethod']]> = [
    ['Dinheiro recebido (total)', 'cash'],
    ['Pix verificado (total)', 'pixVerified'],
    ['Pix sem prova do provedor', 'pixUnverifiedSettlement'],
    ['Cartão de Débito (total)', 'debit'],
    ['Cartão de Crédito (total)', 'creditCard'],
    ['Outros meios (total)', 'other'],
  ]
  for (const [label, key] of methodPairs) {
    compareField(
      label,
      formatMetricSig(previous.systemSummary.receiptsOfDay.byMethod[key]),
      formatMetricSig(current.summary.receiptsOfDay.byMethod[key])
    )
  }
  const compareChannelBreakdown = (
    prefix: string,
    prevMap?: DailyClosingSummary['receiptsOfDay']['byMethod'],
    currMap?: DailyClosingSummary['receiptsOfDay']['byMethod']
  ) => {
    if (!prevMap && !currMap) return
    for (const [label, key] of methodPairs) {
      compareField(
        `${prefix} — ${label}`,
        formatMetricSig(prevMap?.[key]),
        formatMetricSig(currMap?.[key])
      )
    }
  }
  compareChannelBreakdown(
    'Recebimentos diretos',
    previous.systemSummary.receiptsOfDay.directByMethod,
    current.summary.receiptsOfDay.directByMethod
  )
  compareChannelBreakdown(
    'Recebimentos de carnê',
    previous.systemSummary.receiptsOfDay.installmentsByMethod,
    current.summary.receiptsOfDay.installmentsByMethod
  )
  compareField(
    'Total de pagamentos aplicados',
    formatMetricSig(previous.systemSummary.receiptsOfDay.appliedPaymentsTotal),
    formatMetricSig(current.summary.receiptsOfDay.appliedPaymentsTotal)
  )
  compareField(
    'Caixa monetário do dia',
    formatMetricSig(previous.systemSummary.receiptsOfDay.monetaryCashInTotal),
    formatMetricSig(current.summary.receiptsOfDay.monetaryCashInTotal)
  )
  compareField(
    'Crédito em Loja utilizado',
    formatMetricSig(previous.systemSummary.receiptsOfDay.storeCreditApplied),
    formatMetricSig(current.summary.receiptsOfDay.storeCreditApplied)
  )
  const normalizePixPending = (
    p?: DailyClosingSummary['receiptsOfDay']['pixPendingReconciliation']
  ) =>
    p
      ? {
          count: p.count,
          amountCents: p.amountCents,
          note: p.note ?? null,
          charges: [...(p.charges || [])]
            .map((c) => ({
              id: c.id,
              vendaId: c.vendaId ?? null,
              amountCents: c.amountCents,
              paidAt: c.paidAt ?? null,
              dateUncertain: Boolean(c.dateUncertain),
            }))
            .sort((a, b) => a.id - b.id),
        }
      : null
  compareField(
    'Pix confirmado em conciliação pendente',
    stableStringify(normalizePixPending(previous.systemSummary.receiptsOfDay.pixPendingReconciliation)),
    stableStringify(normalizePixPending(current.summary.receiptsOfDay.pixPendingReconciliation))
  )
  compareField(
    'Estornos e devoluções',
    formatMetricSig(previous.systemSummary.receiptsOfDay.reversalsAndRefunds),
    formatMetricSig(current.summary.receiptsOfDay.reversalsAndRefunds)
  )
  compareField(
    'Indicado Por (resumo e ranking)',
    stableStringify(previous.systemSummary.salesOfDay.indicatedBy),
    stableStringify(current.summary.salesOfDay.indicatedBy)
  )
  const formatSalesSig = (rows: DailyClosingSummary['salesDetails']) =>
    [...(rows || [])]
      .sort((a, b) => a.vendaId - b.vendaId)
      .map((r) =>
        stableStringify({
          vendaId: r.vendaId,
          saleNumber: r.saleNumber,
          customerName: r.customerName ?? null,
          sellerName: r.sellerName ?? null,
          status: r.status,
          eventTypes: [...(r.eventTypes || [])].sort(),
          grossAmountCents: r.grossAmountCents,
          netAmountCents: r.netAmountCents ?? null,
          cashComponentCents: r.cashComponentCents ?? null,
          financingComponentCents: r.financingComponentCents ?? null,
          indicatedByStatus: r.indicatedByStatus ?? null,
          indicatedByName: r.indicatedByName ?? null,
          itemsSummary: r.itemsSummary ?? null,
          installmentsSummary: r.installmentsSummary ?? null,
          paymentSummary: r.paymentSummary || '',
        })
      )
      .join(' | ') || 'nenhuma'
  compareField(
    'Detalhamento por venda',
    formatSalesSig(previous.systemSummary.salesDetails || []),
    formatSalesSig(current.summary.salesDetails || [])
  )
  compareField(
    'Compras perdidas (qtd)',
    String(previous.manualFields.lostSales.length),
    String(current.manualFields.lostSales.length)
  )
  compareField(
    'Cobertura geral',
    previous.systemSummary.overallCoverageStatus,
    current.summary.overallCoverageStatus
  )
  return diffs
}

async function loadSavedRevisionBundle(
  admin: any,
  tenantId: string,
  storeId: number,
  closingDate: string
): Promise<{
  currentRevision: DailyClosingRevisionDto | null
  revisions: DailyClosingRevisionDto[]
  attempts: DailyClosingEmailAttemptDto[]
}> {
  const { data: revRows } = await admin
    .from('daily_closing_revisions')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('store_id', storeId)
    .eq('closing_date', closingDate)
    .order('revision_number', { ascending: false })

  const revisionIds = (revRows || []).map((r: any) => Number(r.id))
  const lostByRev = new Map<number, any[]>()
  if (revisionIds.length > 0) {
    const { data: lostRows } = await admin
      .from('daily_closing_lost_sales')
      .select('*')
      .in('revision_id', revisionIds)
      .order('position_index', { ascending: true })
    for (const ls of lostRows || []) {
      const rid = Number(ls.revision_id)
      const list = lostByRev.get(rid) || []
      list.push(ls)
      lostByRev.set(rid, list)
    }
  }

  const revisions = (revRows || []).map((r: any) =>
    hydrateRevisionRow(r, lostByRev.get(Number(r.id)) || [])
  )

  const { data: attempts } = await admin
    .from('daily_closing_email_attempts')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('store_id', storeId)
    .eq('closing_date', closingDate)
    .order('created_at', { ascending: false })

  return {
    currentRevision: revisions[0] || null,
    revisions,
    attempts: (attempts || []) as DailyClosingEmailAttemptDto[],
  }
}

export async function getDailyClosingWorkspaceState(
  storeId: number,
  authToken: string | null
) {
  const auth = await authorizeDailyClosingActor({
    storeId,
    authToken,
    purpose: 'daily_closing_access',
    context: `daily_closing:access:${storeId}`,
  })
  if (!auth.ok) {
    return { success: false as const, message: auth.message }
  }

  const { admin, actor } = auth
  const todayDate = getTodaySaoPauloIsoDate()
  const supervisor = getConfiguredDailyClosingSupervisor()

  const [recipientRes, recipientHistoryRes, recentClosingsRes] = await Promise.all([
    admin
      .from('daily_closing_recipients')
      .select('store_id, tenant_id, recipient_email, revision, updated_by_employee_id, updated_by_employee_name, updated_at')
      .eq('store_id', storeId)
      .eq('tenant_id', actor.tenantId)
      .maybeSingle(),
    admin
      .from('daily_closing_recipient_history')
      .select('id, recipient_email, revision, updated_by_employee_name, created_at')
      .eq('store_id', storeId)
      .eq('tenant_id', actor.tenantId)
      .order('revision', { ascending: false })
      .limit(10),
    admin
      .from('daily_closings')
      .select('closing_date, current_revision, updated_at')
      .eq('store_id', storeId)
      .eq('tenant_id', actor.tenantId)
      .order('closing_date', { ascending: false })
      .limit(15),
  ])

  return {
    success: true as const,
    data: {
      todayDate,
      authorizedEmployee: {
        id: actor.employeeId,
        full_name: actor.employeeName,
      },
      recipient: (recipientRes.data || null) as DailyClosingRecipientDto | null,
      recipientHistory: (recipientHistoryRes.data || []) as DailyClosingRecipientHistoryDto[],
      recentClosings: (recentClosingsRes.data || []) as Array<{
        closing_date: string
        current_revision: number
        updated_at: string
      }>,
      emailSendingAvailable: supervisor.isRealProductionSupervisor,
      emailUnavailableReason: supervisor.unavailableReason,
    },
  }
}

export async function searchSavedDailyClosing(
  storeId: number,
  closingDate: string,
  authToken: string | null
) {
  if (!isValidIsoDate(closingDate)) {
    return { success: false as const, message: 'Data inválida para consulta do fechamento.' }
  }

  const auth = await authorizeDailyClosingActor({
    storeId,
    authToken,
    purpose: 'daily_closing_access',
    context: `daily_closing:access:${storeId}`,
  })
  if (!auth.ok) {
    return { success: false as const, message: auth.message }
  }

  const bundle = await loadSavedRevisionBundle(auth.admin, auth.actor.tenantId, storeId, closingDate)
  const diffsWithPrevious = bundle.revisions.map((rev, idx) => {
    const prev = bundle.revisions[idx + 1] || null
    return {
      revisionNumber: rev.revision_number,
      diffs: buildRevisionDiffs(prev, {
        summary: rev.systemSummary,
        manualFields: rev.manualFields,
        cashboxComparison: rev.cashboxComparison,
      }),
    }
  })

  let liveRecalculation: DailyClosingSummary | null = null
  let diffFromLive: RevisionDiffItem[] = []
  if (bundle.currentRevision) {
    try {
      const existingLinks = bundle.currentRevision.cashboxComparison.buckets.flatMap((b) => b.links)
      const live = await computeLiveCalculationForDate({
        admin: auth.admin,
        tenantId: auth.actor.tenantId,
        storeId,
        closingDate,
        manualFields: bundle.currentRevision.manualFields,
        requestedLinks: existingLinks,
        allowMissingSavedLinks: true,
      })
      liveRecalculation = live.summary
      diffFromLive = buildRevisionDiffs(bundle.currentRevision, {
        summary: live.summary,
        manualFields: bundle.currentRevision.manualFields,
        cashboxComparison: live.cashboxComparison,
      })
    } catch {
      // Keep saved revision viewable even if live recalculation fails
    }
  }

  return {
    success: true as const,
    data: {
      closingDate,
      currentRevision: bundle.currentRevision,
      revisions: bundle.revisions,
      attempts: bundle.attempts,
      diffsWithPrevious,
      liveRecalculation,
      diffFromLive,
    },
  }
}

async function createDailyClosingPreviewRecord(params: {
  admin: any
  tenantId: string
  userId: string
  storeId: number
  closingDate: string
  manualFields: ManualClosingFields
  cashboxLinks: Array<{
    link_bucket: CashboxLinkBucket
    caixa_movimentacao_id: number
    declared_purpose?: string | null
    operator_justification?: string | null
  }>
}): Promise<{ ok: true; data: DailyClosingPreviewResult } | { ok: false; message: string }> {
  const fetchHash = () =>
    params.admin.rpc('compute_daily_closing_source_state_hash', {
      p_tenant_id: params.tenantId,
      p_store_id: params.storeId,
      p_closing_date: params.closingDate,
    })

  const [bundle, hashBeforeRes] = await Promise.all([
    loadSavedRevisionBundle(params.admin, params.tenantId, params.storeId, params.closingDate),
    fetchHash(),
  ])
  if (hashBeforeRes.error || !hashBeforeRes.data) {
    return {
      ok: false,
      message: hashBeforeRes.error?.message || 'Não foi possível calcular o hash transacional das fontes do fechamento.',
    }
  }

  let calc = await computeLiveCalculationForDate({
    admin: params.admin,
    tenantId: params.tenantId,
    storeId: params.storeId,
    closingDate: params.closingDate,
    manualFields: params.manualFields,
    requestedLinks: params.cashboxLinks,
  })
  let hashAfterRes = await fetchHash()
  if (hashAfterRes.error || !hashAfterRes.data) {
    return {
      ok: false,
      message: hashAfterRes.error?.message || 'Não foi possível confirmar o hash transacional das fontes do fechamento.',
    }
  }

  if (String(hashBeforeRes.data) !== String(hashAfterRes.data)) {
    const hashRetryBefore = await fetchHash()
    calc = await computeLiveCalculationForDate({
      admin: params.admin,
      tenantId: params.tenantId,
      storeId: params.storeId,
      closingDate: params.closingDate,
      manualFields: params.manualFields,
      requestedLinks: params.cashboxLinks,
    })
    hashAfterRes = await fetchHash()
    if (
      hashRetryBefore.error ||
      !hashRetryBefore.data ||
      hashAfterRes.error ||
      !hashAfterRes.data ||
      String(hashRetryBefore.data) !== String(hashAfterRes.data)
    ) {
      return {
        ok: false,
        message: 'Os dados financeiros foram modificados durante o cálculo da prévia. Recalcule antes de confirmar.',
      }
    }
  }

  const savedBaseRev = bundle.currentRevision?.revision_number ?? 0
  const previewId = randomUUID()
  const previewHash = calc.summary.sourceFingerprint
  const sourceStateHash = String(hashAfterRes.data)
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()

  const { error: insertError } = await params.admin
    .from('daily_closing_previews')
    .insert({
      preview_id: previewId,
      tenant_id: params.tenantId,
      store_id: params.storeId,
      closing_date: params.closingDate,
      base_revision_number: savedBaseRev,
      preview_hash: previewHash,
      source_state_hash: sourceStateHash,
      payload: {
        summary: calc.summary,
        cashboxComparison: calc.cashboxComparison,
        manualFields: params.manualFields,
        validatedLinks: calc.validatedLinks,
      },
      created_by_user_id: params.userId,
      expires_at: expiresAt,
    })

  if (insertError) {
    return { ok: false, message: `Não foi possível registrar a prévia do fechamento: ${insertError.message}` }
  }

  const diffFromSaved = buildRevisionDiffs(bundle.currentRevision, {
    summary: calc.summary,
    manualFields: params.manualFields,
    cashboxComparison: calc.cashboxComparison,
  })

  return {
    ok: true,
    data: {
      previewId,
      previewHash,
      sourceStateHash,
      expiresAt,
      closingDate: params.closingDate,
      baseRevisionNumber: savedBaseRev,
      summary: calc.summary,
      cashboxComparison: calc.cashboxComparison,
      manualFields: params.manualFields,
      availableMovements: calc.availableMovements,
      diffFromSaved,
    },
  }
}

export async function prepareDailyClosingPreview(params: {
  storeId: number
  closingDate: string
  manualFields?: Partial<ManualClosingFields> | null
  cashboxLinks?: Array<{
    link_bucket: CashboxLinkBucket
    caixa_movimentacao_id: number
    declared_purpose?: string | null
    operator_justification?: string | null
  }>
  authToken: string | null
  baseRevisionNumber?: number
}): Promise<{ success: true; data: DailyClosingPreviewResult } | { success: false; message: string }> {
  if (!isValidIsoDate(params.closingDate)) {
    return { success: false, message: 'Informe uma data civil válida (YYYY-MM-DD).' }
  }

  const auth = await authorizeDailyClosingActor({
    storeId: params.storeId,
    authToken: params.authToken,
    purpose: 'daily_closing_access',
    context: `daily_closing:access:${params.storeId}`,
  })
  if (!auth.ok) {
    return { success: false, message: auth.message }
  }

  const sanitized = sanitizeManualFields(params.manualFields || emptyManualFields())
  if (!sanitized.ok) {
    return { success: false, message: sanitized.message }
  }

  try {
    const preview = await createDailyClosingPreviewRecord({
      admin: auth.admin,
      tenantId: auth.actor.tenantId,
      userId: auth.actor.userId,
      storeId: params.storeId,
      closingDate: params.closingDate,
      manualFields: sanitized.fields,
      cashboxLinks: Array.isArray(params.cashboxLinks) ? params.cashboxLinks : [],
    })
    if (!preview.ok) {
      return { success: false, message: preview.message }
    }
    return { success: true, data: preview.data }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Não foi possível preparar a prévia do fechamento.',
    }
  }
}

export async function saveDailyClosingRevisionAction(params: {
  storeId: number
  closingDate: string
  previewId: string
  previewHash: string
  baseRevisionNumber: number
  manualFields: Partial<ManualClosingFields>
  cashboxLinks?: Array<{
    link_bucket: CashboxLinkBucket
    caixa_movimentacao_id: number
    declared_purpose?: string | null
    operator_justification?: string | null
  }>
  authToken: string | null
}): Promise<{
  success: boolean
  code?: 'PREVIEW_BASE_CHANGED' | 'CONFLICT_REVISION'
  message: string
  revision?: DailyClosingRevisionDto
  freshPreview?: DailyClosingPreviewResult
}> {
  if (!isValidIsoDate(params.closingDate) || !params.previewId || !params.previewHash) {
    return { success: false, message: 'Dados da prévia do fechamento inválidos.' }
  }

  const auth = await authorizeDailyClosingActor({
    storeId: params.storeId,
    authToken: params.authToken,
    purpose: 'daily_closing_save',
    context: `daily_closing:save:${params.storeId}:${params.closingDate}:${params.previewId}`,
  })
  if (!auth.ok) {
    return { success: false, message: auth.message }
  }

  const sanitized = sanitizeManualFields(params.manualFields)
  if (!sanitized.ok) {
    return { success: false, message: sanitized.message }
  }

  const requestedLinks = Array.isArray(params.cashboxLinks) ? params.cashboxLinks : []

  try {
    // Recalculate live sources under consistent server read: if underlying base changed, reject and return freshPreview!
    const liveCalc = await computeLiveCalculationForDate({
      admin: auth.admin,
      tenantId: auth.actor.tenantId,
      storeId: params.storeId,
      closingDate: params.closingDate,
      manualFields: sanitized.fields,
      requestedLinks,
    })

    if (liveCalc.summary.sourceFingerprint !== params.previewHash) {
      const fresh = await createDailyClosingPreviewRecord({
        admin: auth.admin,
        tenantId: auth.actor.tenantId,
        userId: auth.actor.userId,
        storeId: params.storeId,
        closingDate: params.closingDate,
        manualFields: sanitized.fields,
        cashboxLinks: requestedLinks,
      })
      return {
        success: false,
        code: 'PREVIEW_BASE_CHANGED',
        message: 'Os dados do dia, o Livro Caixa ou os valores informados mudaram após gerar a prévia. Confira a prévia atualizada antes de confirmar.',
        ...(fresh.ok ? { freshPreview: fresh.data } : {}),
      }
    }

    const { data: rpcRes, error: rpcErr } = await auth.admin.rpc('save_daily_closing_revision', {
      p_tenant_id: auth.actor.tenantId,
      p_store_id: params.storeId,
      p_closing_date: params.closingDate,
      p_user_id: auth.actor.userId,
      p_employee_id: auth.actor.employeeId,
      p_base_revision_number: params.baseRevisionNumber,
      p_preview_id: params.previewId,
      p_preview_hash: params.previewHash,
      p_manual_fields: {
        withdrawalsCents: sanitized.fields.withdrawalsCents,
        withdrawalsNotes: sanitized.fields.withdrawalsNotes,
        smallExpensesCents: sanitized.fields.smallExpensesCents,
        smallExpensesNotes: sanitized.fields.smallExpensesNotes,
        cashDepositCents: sanitized.fields.cashDepositCents,
        checkDepositCents: sanitized.fields.checkDepositCents,
        depositResponsible: sanitized.fields.depositResponsible,
        cashRemainingCents: sanitized.fields.cashRemainingCents,
        lunchResponsible: sanitized.fields.lunchResponsible,
        warrantyRequests: sanitized.fields.warrantyRequests,
        relevantNotes: sanitized.fields.relevantNotes,
      },
      p_system_summary_snapshot: liveCalc.summary,
      p_coverage_snapshot: liveCalc.summary.coverage,
      p_cashbox_comparison_snapshot: liveCalc.cashboxComparison,
      p_lost_sales: sanitized.fields.lostSales,
      p_cashbox_links: liveCalc.validatedLinks,
    })

    if (rpcErr || !rpcRes) {
      const msg = rpcErr?.message || 'Não foi possível salvar a revisão do Fechamento Diário.'
      if (/PREVIEW_BASE_CHANGED/i.test(msg)) {
        const fresh = await createDailyClosingPreviewRecord({
          admin: auth.admin,
          tenantId: auth.actor.tenantId,
          userId: auth.actor.userId,
          storeId: params.storeId,
          closingDate: params.closingDate,
          manualFields: sanitized.fields,
          cashboxLinks: requestedLinks,
        })
        return {
          success: false,
          code: 'PREVIEW_BASE_CHANGED',
          message: msg,
          ...(fresh.ok ? { freshPreview: fresh.data } : {}),
        }
      }
      return {
        success: false,
        code: /CONFLICT_REVISION/i.test(msg) ? 'CONFLICT_REVISION' : undefined,
        message: msg,
      }
    }

    const bundle = await loadSavedRevisionBundle(auth.admin, auth.actor.tenantId, params.storeId, params.closingDate)
    revalidatePath(`/dashboard/loja/${params.storeId}/financeiro/fechamento-diario`)

    return {
      success: true,
      message: `Revisão #${rpcRes.revision_number} salva com sucesso para ${formatIsoDateToBr(params.closingDate)}.`,
      revision: bundle.currentRevision || undefined,
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Erro ao confirmar revisão do fechamento.',
    }
  }
}

export async function saveDailyClosingRecipientAction(params: {
  storeId: number
  email: string
  expectedRevision: number
  authToken: string | null
}) {
  const emailCheck = normalizeSingleRecipientEmail(params.email)
  if (!emailCheck.ok) {
    return { success: false as const, message: emailCheck.message }
  }

  const auth = await authorizeDailyClosingActor({
    storeId: params.storeId,
    authToken: params.authToken,
    purpose: 'daily_closing_recipient',
    context: `daily_closing:recipient:${params.storeId}:${params.expectedRevision}:${emailCheck.email}`,
  })
  if (!auth.ok) {
    return { success: false as const, message: auth.message }
  }

  const { data, error } = await auth.admin.rpc('save_daily_closing_recipient', {
    p_tenant_id: auth.actor.tenantId,
    p_store_id: params.storeId,
    p_user_id: auth.actor.userId,
    p_employee_id: auth.actor.employeeId,
    p_email: emailCheck.email,
    p_expected_revision: params.expectedRevision,
  })

  if (error || !data) {
    return {
      success: false as const,
      message: error?.message || 'Não foi possível salvar o destinatário do Fechamento Diário.',
    }
  }

  revalidatePath(`/dashboard/loja/${params.storeId}/financeiro/fechamento-diario`)
  return {
    success: true as const,
    message: 'Destinatário do Fechamento Diário atualizado com sucesso.',
    data: data as DailyClosingRecipientDto,
  }
}

function buildSupabaseEmailAttemptRpcAdapter(admin: any, tenantId: string, storeId: number): EmailAttemptRpcAdapter {
  return {
    async reserveAttempt(input) {
      const { data, error } = await admin.rpc('reserve_daily_closing_email_attempt', {
        p_tenant_id: input.tenantId,
        p_store_id: input.storeId,
        p_closing_date: input.closingDate,
        p_revision_id: input.revisionId,
        p_recipient_email: input.recipientEmail,
        p_recipient_revision: input.recipientRevision,
        p_user_id: input.userId,
        p_employee_id: input.employeeId,
        p_attempt_key: input.attemptKey,
        p_creation_identity: input.creationIdentity,
        p_reservation_ttl_seconds: input.reservationTtlSeconds ?? 300,
      })
      if (error || !data) throw new Error(error?.message || 'Falha ao reservar tentativa de envio.')
      return data
    },
    async bindJob(input) {
      const { data, error } = await admin.rpc('bind_daily_closing_email_job', {
        p_attempt_id: input.attemptId,
        p_creation_identity: input.creationIdentity,
        p_generation: input.generation,
        p_remote_job_id: input.remoteJobId,
        p_remote_execution_id: input.remoteExecutionId,
        p_remote_dedup_expires_at: input.remoteDedupExpiresAt || null,
      })
      if (error || !data) throw new Error(error?.message || 'Falha ao vincular job remoto.')
      return data
    },
    async beginTransmission(input) {
      const { data, error } = await admin.rpc('begin_daily_closing_email_transmission', {
        p_attempt_id: input.attemptId,
        p_creation_identity: input.creationIdentity,
        p_generation: input.generation,
        p_remote_job_id: input.remoteJobId,
        p_remote_execution_id: input.remoteExecutionId,
      })
      if (error || !data) throw new Error(error?.message || 'Falha ao iniciar transmissão.')
      return data
    },
    async recordOutcome(input) {
      const { data, error } = await admin.rpc('record_daily_closing_email_outcome', {
        p_attempt_id: input.attemptId,
        p_creation_identity: input.creationIdentity,
        p_generation: input.generation,
        p_remote_job_id: input.remoteJobId,
        p_remote_execution_id: input.remoteExecutionId,
        p_outcome: input.outcome,
        p_smtp_response: input.smtpResponse || null,
        p_error_message: input.errorMessage || null,
        p_executor_terminated: Boolean(input.executorTerminated),
        p_termination_proof: input.terminationProof || null,
      })
      if (error || !data) throw new Error(error?.message || 'Falha ao gravar resultado do envio.')
      return data
    },
    async confirmExecutorTerminated(input) {
      const { data, error } = await admin.rpc('confirm_daily_closing_executor_terminated', {
        p_attempt_id: input.attemptId,
        p_creation_identity: input.creationIdentity,
        p_generation: input.generation,
        p_remote_job_id: input.remoteJobId,
        p_remote_execution_id: input.remoteExecutionId,
        p_proof: input.proof,
      })
      if (error || !data) throw new Error(error?.message || 'Falha ao comprovar término do executor.')
      return data
    },
    async expireUnstarted(input) {
      const { data, error } = await admin.rpc('expire_unstarted_daily_closing_attempt', {
        p_attempt_id: input.attemptId,
        p_creation_identity: input.creationIdentity,
        p_generation: input.generation,
        p_reason: input.reason || 'Expirado antes do início.',
      })
      if (error || !data) throw new Error(error?.message || 'Falha ao expirar reserva.')
      return data
    },
    async getAttemptById(attemptId) {
      const { data } = await admin
        .from('daily_closing_email_attempts')
        .select('*')
        .eq('id', attemptId)
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .maybeSingle()
      return (data || null) as DailyClosingEmailAttemptDto | null
    },
    async loadSavedRevision(revisionId) {
      const { data: revRow } = await admin
        .from('daily_closing_revisions')
        .select('*')
        .eq('id', revisionId)
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .maybeSingle()
      if (!revRow) return null
      const [{ data: lostRows }, { data: storeRow }] = await Promise.all([
        admin
          .from('daily_closing_lost_sales')
          .select('*')
          .eq('revision_id', revisionId)
          .order('position_index', { ascending: true }),
        admin
          .from('stores')
          .select('name')
          .eq('id', storeId)
          .maybeSingle(),
      ])
      return {
        storeName: storeRow?.name || `Loja ${storeId}`,
        revision: hydrateRevisionRow(revRow, lostRows || []),
      }
    },
  }
}

export async function sendDailyClosingEmailAction(params: {
  storeId: number
  closingDate: string
  revisionId: number
  attemptKey: string
  authToken: string | null
}) {
  if (!isValidIsoDate(params.closingDate) || !Number.isSafeInteger(params.revisionId) || params.revisionId <= 0) {
    return { success: false, message: 'Revisão do fechamento inválida para envio.' }
  }

  const session = await authenticateDailyClosingSession(params.storeId)
  if (!session.ok) {
    return { success: false, message: session.message }
  }

  const { data: recipientRow } = await session.admin
    .from('daily_closing_recipients')
    .select('store_id, tenant_id, recipient_email, revision')
    .eq('store_id', params.storeId)
    .eq('tenant_id', session.actor.tenantId)
    .maybeSingle()

  if (!recipientRow) {
    return {
      success: false,
      message: 'Nenhum destinatário cadastrado para esta loja. Cadastre um e-mail dedicado antes de enviar (sem fallback).',
    }
  }

  const recipientRevision = Number(recipientRow.revision)
  const auth = await authorizeDailyClosingActor({
    storeId: params.storeId,
    authToken: params.authToken,
    purpose: 'daily_closing_send',
    context: `daily_closing:send:${params.storeId}:${params.closingDate}:${params.revisionId}:${recipientRevision}:${params.attemptKey}`,
  })
  if (!auth.ok) {
    return { success: false, message: auth.message }
  }

  const supervisor = getConfiguredDailyClosingSupervisor()
  if (!supervisor.isRealProductionSupervisor) {
    return {
      success: false,
      unavailable: true,
      message:
        supervisor.unavailableReason
        || 'Envio de e-mail indisponível até homologação de supervisor real de jobs isolados.',
    }
  }

  const { data: revRow } = await auth.admin
    .from('daily_closing_revisions')
    .select('id, revision_number, closing_date')
    .eq('id', params.revisionId)
    .eq('tenant_id', auth.actor.tenantId)
    .eq('store_id', params.storeId)
    .eq('closing_date', params.closingDate)
    .maybeSingle()

  if (!revRow) {
    return { success: false, message: 'Revisão salva não encontrada para envio.' }
  }

  const rpc = buildSupabaseEmailAttemptRpcAdapter(auth.admin, auth.actor.tenantId, params.storeId)
  return dispatchDailyClosingEmailAttempt({
    supervisor,
    rpc,
    tenantId: auth.actor.tenantId,
    storeId: params.storeId,
    storeName: auth.actor.storeName,
    closingDate: params.closingDate,
    revisionId: Number(revRow.id),
    revisionNumber: Number(revRow.revision_number),
    recipientEmail: recipientRow.recipient_email,
    recipientRevision,
    userId: auth.actor.userId,
    employeeId: auth.actor.employeeId,
    attemptKey: params.attemptKey,
  })
}

export async function reconcileDailyClosingEmailAction(params: {
  storeId: number
  attemptId: number
  authToken: string | null
}) {
  const auth = await authorizeDailyClosingActor({
    storeId: params.storeId,
    authToken: params.authToken,
    purpose: 'daily_closing_access',
    context: `daily_closing:access:${params.storeId}`,
  })
  if (!auth.ok) {
    return { success: false, message: auth.message }
  }

  const supervisor = getConfiguredDailyClosingSupervisor()
  const rpc = buildSupabaseEmailAttemptRpcAdapter(auth.admin, auth.actor.tenantId, params.storeId)
  return reconcileDailyClosingEmailAttempt({
    supervisor,
    rpc,
    attemptId: params.attemptId,
  })
}

export async function getDailyClosingHtmlPreviewAction(params: {
  storeId: number
  revisionId: number
  authToken: string | null
}) {
  const auth = await authorizeDailyClosingActor({
    storeId: params.storeId,
    authToken: params.authToken,
    purpose: 'daily_closing_access',
    context: `daily_closing:access:${params.storeId}`,
  })
  if (!auth.ok) {
    return { success: false as const, message: auth.message }
  }

  const { data: revRow } = await auth.admin
    .from('daily_closing_revisions')
    .select('*')
    .eq('id', params.revisionId)
    .eq('tenant_id', auth.actor.tenantId)
    .eq('store_id', params.storeId)
    .maybeSingle()

  if (!revRow) {
    return { success: false as const, message: 'Revisão salva não encontrada.' }
  }

  const { data: lostRows } = await auth.admin
    .from('daily_closing_lost_sales')
    .select('*')
    .eq('revision_id', params.revisionId)
    .order('position_index', { ascending: true })

  const revision = hydrateRevisionRow(revRow, lostRows || [])
  const subject = renderDailyClosingEmailSubject(auth.actor.storeName, revision.closing_date, revision.revision_number)
  const html = renderDailyClosingEmailHtml({
    storeName: auth.actor.storeName,
    revision,
  })

  return {
    success: true as const,
    data: { subject, html },
  }
}


export async function readOperationalClosing(storeId: number, date: string) {
  const auth = await authenticateDailyClosingSession(storeId)
  if (!auth.ok) throw new Error(auth.message)
  if (!isValidIsoDate(date)) throw new Error('Data inválida.')
  const { data, error } = await auth.admin.from('daily_closings')
    .select('operational_report,updated_at,current_revision_id')
    .eq('tenant_id', auth.actor.tenantId).eq('store_id', storeId).eq('closing_date', date).maybeSingle()
  if (error) throw new Error('Não foi possível consultar o fechamento. Confira a migration do relatório operacional.')
  const legacy = data?.current_revision_id && !data.operational_report
    ? (await loadSavedRevisionBundle(auth.admin, auth.actor.tenantId, storeId, date)).currentRevision
    : null
  const fields = legacy?.manualFields
  const amount = (v: number | null | undefined) => v == null ? '' : (v / 100).toFixed(2).replace('.', ',')
  const report = reportSchema.parse(data?.operational_report ?? (fields ? {
    withdrawalAmount1: amount(fields.withdrawalsCents), withdrawalObservations: fields.withdrawalsNotes,
    smallExpenses: amount(fields.smallExpensesCents), smallExpensesObservations: fields.smallExpensesNotes,
    depositAmountCash: amount(fields.cashDepositCents), depositAmountCheck: amount(fields.checkDepositCents),
    finalCashAmount: amount(fields.cashRemainingCents), depositedBy: fields.depositResponsible,
    lunchCoveredBy: fields.lunchResponsible, warrantyDetails: fields.warrantyRequests,
    hadWarranty: fields.warrantyRequests ? true : null, observations: fields.relevantNotes,
    revisedBy: legacy?.created_by_employee_name,
    lostSales: fields.lostSales.map(ls => ({client_type: ls.customer_type ?? '', approached_by: ls.attendant_name ?? '',
      prescription_info: ls.prescription_notes ?? '', requested_lens: ls.lens_notes ?? '',
      total_value: amount(ls.estimated_value_cents), observations: [ls.customer_name, ls.description, ls.notes].filter(Boolean).join(' — ')}))
  } : {}))
  const {data: recipient, error: recipientError} = await auth.admin.from('daily_closing_recipients').select('recipient_email, revision')
    .eq('tenant_id', auth.actor.tenantId).eq('store_id', storeId).maybeSingle()
  return {
    report,
    email: String(recipient?.recipient_email || ''),
    recipientRevision: recipientError ? null : Number(recipient?.revision ?? 0),
    version: data?.updated_at as string | undefined,
  }
}

async function readCashTotalsForDay(storeId: number, date: string) {
  const caixa = await getResumoCaixaPorData(storeId, date, { requireReceipts: true })
  if (!caixa) return null
  const byMethod = {
    Dinheiro: toCents(caixa.vendas.total_dinheiro),
    Pix: toCents(caixa.vendas.total_pix),
    Cartão: toCents(caixa.vendas.total_cartao),
    Outros: toCents(caixa.vendas.total_outros),
  }
  return {
    byMethod,
    amountCents: Object.values(byMethod).reduce((sum, cents) => sum + cents, 0),
    count: caixa.movimentacoes_detalhadas.filter(row => row.tipo === 'Venda' || row.tipo === 'Recebimento').length,
  }
}

async function readCashTotalsThroughDate(storeId: number, date: string) {
  const lastDay = Number(date.slice(8))
  const dates = Array.from({ length: lastDay }, (_, index) =>
    date.slice(0, 8) + String(index + 1).padStart(2, '0')
  )
  const monthCash = {
    byMethod: { Dinheiro: 0, Pix: 0, Cartão: 0, Outros: 0 },
    amountCents: 0,
    count: 0,
  }
  let dayCash: Awaited<ReturnType<typeof readCashTotalsForDay>> = null
  const batchSize = 5
  for (let start = 0; start < dates.length; start += batchSize) {
    const batch = dates.slice(start, start + batchSize)
    const totals = await Promise.all(batch.map(day => readCashTotalsForDay(storeId, day)))
    if (start + batch.length === dates.length) dayCash = totals[totals.length - 1]
    for (const daily of totals) {
      if (!daily) continue
      monthCash.byMethod.Dinheiro += daily.byMethod.Dinheiro
      monthCash.byMethod.Pix += daily.byMethod.Pix
      monthCash.byMethod.Cartão += daily.byMethod.Cartão
      monthCash.byMethod.Outros += daily.byMethod.Outros
      monthCash.amountCents += daily.amountCents
      monthCash.count += daily.count
    }
  }
  return {dayCash, monthCash}
}

export async function readOperationalNumbers(storeId: number, date: string) {
  const auth = await authenticateDailyClosingSession(storeId)
  if (!auth.ok) throw new Error(auth.message)
  if (!isValidIsoDate(date)) throw new Error('Data inválida.')
  const [{summary, receipts, monthSales}, cashTotals] = await Promise.all([
    computeLiveCalculationForDate({
      admin: auth.admin, tenantId: auth.actor.tenantId, storeId, closingDate: date,
      manualFields: emptyManualFields(), requestedLinks: [],
    }),
    readCashTotalsThroughDate(storeId, date),
  ])
  return {summary, receipts, monthSales, ...cashTotals}
}

export async function saveOperationalClosing(storeId: number, date: string, input: OperationalReport, version?: string) {
  const auth = await authenticateDailyClosingSession(storeId)
  if (!auth.ok) throw new Error(auth.message)
  if (!isValidIsoDate(date)) throw new Error('Data inválida.')
  const report = reportSchema.parse(input)
  if (!report.revisedBy.trim()) throw new Error('Informe quem revisou o relatório.')
  const scope = { tenant_id: auth.actor.tenantId, store_id: storeId, closing_date: date }
  const lastSaved = version ? Date.parse(version) : 0
  if (!Number.isFinite(lastSaved)) throw new Error('Busque a data novamente antes de salvar.')
  const values = {
    operational_report: report,
    updated_at: new Date(Math.max(Date.now(), lastSaved + 1)).toISOString(),
  }
  const table = auth.admin.from('daily_closings')
  const query = version ? table.update(values).match(scope).eq('updated_at', version) : table.insert({...scope, ...values})
  const {data, error} = await query.select('updated_at').maybeSingle()
  if (error?.code === '23505' || (!data && !error)) throw new Error('Outra pessoa salvou este dia. Busque a data novamente antes de salvar.')
  if (error) throw new Error('Não foi possível salvar o fechamento.')
  return data.updated_at as string
}

export async function sendOperationalClosingEmail(storeId: number, date: string, version: string, recipientRevision: number) {
  const auth = await authenticateDailyClosingSession(storeId)
  if (!auth.ok) throw new Error(auth.message)
  const saved = await readOperationalClosing(storeId, date)
  if (!saved.version || saved.version !== version || !saved.report.revisedBy.trim()) {
    throw new Error('Busque a data e salve o fechamento antes de enviar.')
  }
  const recipient = normalizeSingleRecipientEmail(saved.email)
  if (!recipient.ok || saved.recipientRevision !== recipientRevision) {
    throw new Error('Confira o e-mail do destinatário e busque a data novamente antes de enviar.')
  }
  const numbers = await readOperationalNumbers(storeId, date)
  const { transporter, from } = createSmtpMailer()
  const storeName = auth.actor.storeName
  const displayDate = date.split('-').reverse().join('/')
  const text = buildOperationalReportText(storeName, date, saved.report, numbers)
  const html = renderOperationalClosingEmailHtml(storeName, date, saved.report, numbers)
  try {
    const result = await transporter.sendMail({
      from,
      to: recipient.email,
      subject: `Fechamento Diário — ${storeName.replace(/[\r\n]/g, ' ')} — ${displayDate}`,
      html,
      text,
    })
    if (!result.accepted.length) throw new Error('Destinatário recusado pelo servidor SMTP.')
  } catch (error) {
    console.error('Falha no envio SMTP do fechamento diário', {storeId, date, code: (error as {code?: string})?.code})
    throw new Error('Não foi possível confirmar o envio do relatório pelo servidor de e-mail.')
  }
}
