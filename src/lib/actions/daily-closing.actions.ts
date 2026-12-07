'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createAsyncClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { verifyEmployeeAuthorization, type EmployeeAuthorizationPurpose } from '@/lib/server/employee-authorization'
import { getTenantFeatureSettingsForStore } from '@/lib/actions/tenant-features.actions'
import {
  calculateDailyClosing,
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
import { renderDailyClosingEmailHtml, renderDailyClosingEmailSubject } from '@/lib/daily-closing/html-renderer'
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
  DailyClosingSummary,
  LostSaleInput,
  ManualClosingFields,
  RevisionDiffItem,
} from '@/lib/daily-closing/types'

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
  if (!Number.isSafeInteger(params.storeId) || params.storeId <= 0) {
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

  if (profile.role !== 'admin' && Number(profile.store_id) !== params.storeId) {
    return { ok: false, message: 'Acesso negado: loja fora da autorização do usuário.' }
  }

  const admin = createAdminClient() as any
  const { data: storeRow } = await admin
    .from('stores')
    .select('id, tenant_id, name')
    .eq('id', params.storeId)
    .maybeSingle()

  if (!storeRow || storeRow.tenant_id !== profile.tenant_id) {
    return { ok: false, message: 'Acesso negado: loja não pertence à empresa.' }
  }

  const featureRes = await getTenantFeatureSettingsForStore(params.storeId)
  if (!featureRes.success || !featureRes.data.daily_closing_email_enabled) {
    return { ok: false, message: 'O módulo Fechamento Diário está desativado nas opções da empresa.' }
  }

  const verifiedAuth = verifyEmployeeAuthorization(params.authToken, {
    userId: user.id,
    tenantId: profile.tenant_id,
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
    .eq('tenant_id', profile.tenant_id)
    .maybeSingle()

  if (!empRow || empRow.is_active !== true) {
    return { ok: false, message: 'Funcionário autorizador inativo ou não vinculado a esta loja.' }
  }

  return {
    ok: true,
    admin,
    actor: {
      userId: user.id,
      tenantId: profile.tenant_id,
      storeId: params.storeId,
      storeName: storeRow.name || `Loja ${params.storeId}`,
      role: profile.role,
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

async function fetchPeriodSources(
  admin: any,
  tenantId: string,
  storeId: number,
  startDate: string,
  endDate: string,
  includeDetails: boolean
): Promise<PeriodSourceData> {
  const { startUtc, endUtc } = getSaoPauloRangeBoundsUtc(startDate, endDate)
  const queryErrors: PeriodSourceData['queryErrors'] = {}

  const [eventsRes, paymentsRes, instOpsRes, pixSaleRes, pixInstRes] = await Promise.all([
    admin
      .from('sale_lifecycle_events')
      .select('id, venda_id, event_type, business_date, occurred_at, origin_context, signed_amount_cents, net_amount_cents, cash_component_cents, financing_component_cents, composition_proven, reverses_event_id')
      .eq('tenant_id', tenantId)
      .eq('store_id', storeId)
      .gte('business_date', startDate)
      .lte('business_date', endDate),
    includeDetails
      ? admin
          .from('pagamentos')
          .select('id, venda_id, parcela_id, receipt_operation_id, valor_pago, forma_pagamento, data_pagamento, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('data_pagamento', startDate)
          .lte('data_pagamento', endDate)
      : Promise.resolve({ data: [], error: null }),
    includeDetails
      ? admin
          .from('installment_receipt_operations')
          .select('id, received_on, received_amount, interest_amount, payment_method, reversed_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('received_on', startDate)
          .lte('received_on', endDate)
      : Promise.resolve({ data: [], error: null }),
    includeDetails
      ? admin
          .from('pix_sale_charges')
          .select('id, venda_id, pagamento_id, amount, status, settlement_status, paid_at, provider_settled_at, settlement_date_origin, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('created_at', startUtc)
          .lt('created_at', endUtc)
      : Promise.resolve({ data: [], error: null }),
    includeDetails
      ? admin
          .from('pix_installment_charges')
          .select('id, venda_id, settlement_operation_id, amount, status, settlement_status, paid_at, provider_settled_at, settlement_date_origin, created_at')
          .eq('tenant_id', tenantId)
          .eq('store_id', storeId)
          .gte('created_at', startUtc)
          .lt('created_at', endUtc)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (eventsRes.error) queryErrors.events = eventsRes.error.message
  if (paymentsRes.error) queryErrors.payments = paymentsRes.error.message
  if (instOpsRes.error) queryErrors.installmentOps = instOpsRes.error.message
  if (pixSaleRes.error || pixInstRes.error) {
    queryErrors.pixPending = pixSaleRes.error?.message || pixInstRes.error?.message || 'Erro Pix'
  }

  let saleIndications: SaleIndicationRecord[] = []
  let reversals: FinancialReversalRecord[] = []
  let payments: DirectPaymentRecord[] = []
  let installmentOps: InstallmentReceiptOperationRecord[] = []
  const pixPendingCharges: PixPendingChargeRecord[] = []

  if (includeDetails) {
    // Also fetch any Pix charges whose provider_settled_at falls inside [startUtc, endUtc) even if created earlier!
    const [pixSaleSettledRes, pixInstSettledRes, returnsRes, removalsRes, openedVendasRes] = await Promise.all([
      admin
        .from('pix_sale_charges')
        .select('id, venda_id, pagamento_id, amount, status, settlement_status, paid_at, provider_settled_at, settlement_date_origin')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('provider_settled_at', startUtc)
        .lt('provider_settled_at', endUtc),
      admin
        .from('pix_installment_charges')
        .select('id, venda_id, settlement_operation_id, amount, status, settlement_status, paid_at, provider_settled_at, settlement_date_origin')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('provider_settled_at', startUtc)
        .lt('provider_settled_at', endUtc),
      admin
        .from('sale_return_operations')
        .select('id, result, created_at')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('created_at', startUtc)
        .lt('created_at', endUtc),
      admin
        .from('direct_payment_removals')
        .select('id, payment_snapshot, created_at')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('created_at', startUtc)
        .lt('created_at', endUtc),
      admin
        .from('vendas')
        .select('id, indicado_por_status, indicado_por, valor_final')
        .eq('tenant_id', tenantId)
        .eq('store_id', storeId)
        .gte('created_at', startUtc)
        .lt('created_at', endUtc),
    ])

    if (pixSaleSettledRes.error || pixInstSettledRes.error) {
      queryErrors.pixPending = pixSaleSettledRes.error?.message || pixInstSettledRes.error?.message
    }
    if (returnsRes.error || removalsRes.error) {
      queryErrors.reversals = returnsRes.error?.message || removalsRes.error?.message
    }
    if (openedVendasRes.error) {
      queryErrors.indications = openedVendasRes.error.message
    }

    const pixSaleByPaymentId = new Map<number, any>()
    for (const c of [...(pixSaleRes.data || []), ...(pixSaleSettledRes.data || [])]) {
      if (c.pagamento_id) pixSaleByPaymentId.set(Number(c.pagamento_id), c)
      if (c.status === 'PAID' && c.settlement_status !== 'COMPLETED') {
        if (!pixPendingCharges.some((x) => x.id === Number(c.id))) {
          pixPendingCharges.push({
            id: Number(c.id),
            venda_id: c.venda_id ? Number(c.venda_id) : null,
            amount: c.amount,
            paid_at: c.paid_at || null,
            provider_settled_at: c.provider_settled_at || null,
            settlement_status: c.settlement_status || null,
            status: c.status,
          })
        }
      }
    }

    const pixInstByOpId = new Map<number, any>()
    for (const c of [...(pixInstRes.data || []), ...(pixInstSettledRes.data || [])]) {
      if (c.settlement_operation_id) pixInstByOpId.set(Number(c.settlement_operation_id), c)
      if (c.status === 'PAID' && c.settlement_status !== 'COMPLETED') {
        if (!pixPendingCharges.some((x) => x.id === Number(c.id) + 1000000000)) {
          pixPendingCharges.push({
            id: Number(c.id) + 1000000000,
            venda_id: c.venda_id ? Number(c.venda_id) : null,
            amount: c.amount,
            paid_at: c.paid_at || null,
            provider_settled_at: c.provider_settled_at || null,
            settlement_status: c.settlement_status || null,
            status: c.status,
          })
        }
      }
    }

    // Also include settled Pix charges whose provider_settled_at is today even if data_pagamento differed
    const extraPaymentIds = Array.from(pixSaleByPaymentId.keys())
    const existingPaymentIds = new Set((paymentsRes.data || []).map((p: any) => Number(p.id)))
    const missingPaymentIds = extraPaymentIds.filter((id) => !existingPaymentIds.has(id))
    let allPaymentRows = [...(paymentsRes.data || [])]
    if (missingPaymentIds.length > 0) {
      const { data: extraRows } = await admin
        .from('pagamentos')
        .select('id, venda_id, parcela_id, receipt_operation_id, valor_pago, forma_pagamento, data_pagamento, created_at')
        .in('id', missingPaymentIds)
      if (extraRows?.length) allPaymentRows = [...allPaymentRows, ...extraRows]
    }

    payments = allPaymentRows.map((p: any) => {
      const linkedPix = pixSaleByPaymentId.get(Number(p.id))
      return {
        id: Number(p.id),
        venda_id: p.venda_id ? Number(p.venda_id) : null,
        parcela_id: p.parcela_id ? Number(p.parcela_id) : null,
        receipt_operation_id: p.receipt_operation_id ? Number(p.receipt_operation_id) : null,
        valor_pago: p.valor_pago,
        forma_pagamento: p.forma_pagamento || null,
        data_pagamento: p.data_pagamento || null,
        created_at: p.created_at,
        is_pix_integrated: Boolean(linkedPix),
        pix_settlement_origin: linkedPix?.settlement_date_origin || null,
        pix_provider_settled_at: linkedPix?.provider_settled_at || null,
      }
    })

    const extraOpIds = Array.from(pixInstByOpId.keys())
    const existingOpIds = new Set((instOpsRes.data || []).map((o: any) => Number(o.id)))
    const missingOpIds = extraOpIds.filter((id) => !existingOpIds.has(id))
    let allInstOps = [...(instOpsRes.data || [])]
    if (missingOpIds.length > 0) {
      const { data: extraOps } = await admin
        .from('installment_receipt_operations')
        .select('id, received_on, received_amount, interest_amount, payment_method, reversed_at')
        .in('id', missingOpIds)
      if (extraOps?.length) allInstOps = [...allInstOps, ...extraOps]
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
        is_pix_integrated: Boolean(linkedPix),
        pix_settlement_origin: linkedPix?.settlement_date_origin || null,
        pix_provider_settled_at: linkedPix?.provider_settled_at || null,
      }
    })

    for (const r of returnsRes.data || []) {
      const creditAmount = toCents((r.result as any)?.credit_amount ?? (r.result as any)?.refunded_amount ?? 0)
      if (creditAmount > 0) {
        reversals.push({
          id: Number(r.id),
          amount_cents: creditAmount,
          business_date: toSaoPauloIsoDate(r.created_at),
          is_monetary_refund: false,
        })
      }
    }
    for (const rm of removalsRes.data || []) {
      const amt = toCents((rm.payment_snapshot as any)?.valor_pago ?? 0)
      if (amt > 0) {
        reversals.push({
          id: Number(rm.id) + 1000000,
          amount_cents: amt,
          business_date: toSaoPauloIsoDate(rm.created_at),
          is_monetary_refund: false,
        })
      }
    }

    saleIndications = (openedVendasRes.data || []).map((v: any) => ({
      id: Number(v.id),
      indicado_por_status: v.indicado_por_status || null,
      indicado_por: v.indicado_por || null,
      net_amount_cents: toCents(v.valor_final || 0),
    }))
  }

  const events: SaleLifecycleEventRecord[] = (eventsRes.data || []).map((e: any) => ({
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
    installmentOps,
    pixPendingCharges,
    reversals,
    saleIndications,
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
  cashboxQueryError: string | null
}> {
  const { startUtc, endUtc } = getSaoPauloDayBoundsUtc(closingDate)

  const [caixasRes, movesRes] = await Promise.all([
    admin
      .from('caixa_diario')
      .select('id, status, data_abertura, data_fechamento, saldo_final, closing_count_source, closing_counted_at, closing_counted_by_user_id, closing_counted_by_employee_id')
      .eq('tenant_id', tenantId)
      .eq('store_id', storeId)
      .gte('data_abertura', startUtc)
      .lt('data_abertura', endUtc)
      .order('id', { ascending: false }),
    admin
      .from('caixa_movimentacoes')
      .select('id, caixa_id, tipo, forma_pagamento, valor, descricao, categoria, created_at')
      .eq('tenant_id', tenantId)
      .eq('store_id', storeId)
      .eq('tipo', 'Saida')
      .gte('created_at', startUtc)
      .lt('created_at', endUtc)
      .order('created_at', { ascending: true }),
  ])

  if (caixasRes.error || movesRes.error) {
    return {
      availableMovements: [],
      closedCashboxSession: null,
      cashboxQueryError: caixasRes.error?.message || movesRes.error?.message || 'Erro ao ler Livro Caixa.',
    }
  }

  const closedRow = (caixasRes.data || []).find((c: any) => c.status === 'Fechado') || null
  let employeeName: string | null = null
  if (closedRow?.closing_counted_by_employee_id) {
    const { data: emp } = await admin
      .from('employees')
      .select('full_name')
      .eq('id', closedRow.closing_counted_by_employee_id)
      .maybeSingle()
    employeeName = emp?.full_name || null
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

  const availableMovements: CashboxMovementCandidate[] = (movesRes.data || []).map((m: any) => ({
    id: Number(m.id),
    caixa_id: Number(m.caixa_id),
    movement_date: toSaoPauloIsoDate(m.created_at),
    tipo: m.tipo,
    forma_pagamento: m.forma_pagamento || 'Dinheiro',
    valor_cents: toCents(m.valor),
    descricao: m.descricao || '',
    categoria: m.categoria || null,
    created_at: m.created_at,
  }))

  return {
    availableMovements,
    closedCashboxSession,
    cashboxQueryError: null,
  }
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
    params.admin
      .from('daily_closing_coverage_markers')
      .select('metric_key, source_key, coverage_started_at, is_active, suspended_from, suspended_until, reason')
      .eq('tenant_id', params.tenantId)
      .eq('store_id', params.storeId),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, params.closingDate, params.closingDate, true),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.currentMonth.startDate, ranges.currentMonth.endDate, false),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousMonth.startDate, ranges.previousMonth.endDate, false),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousYearMonth.startDate, ranges.previousYearMonth.endDate, false),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousDay.date, ranges.previousDay.date, false),
    fetchPeriodSources(params.admin, params.tenantId, params.storeId, ranges.previousWeekSameWeekday.date, ranges.previousWeekSameWeekday.date, false),
    fetchCashboxForDate(params.admin, params.tenantId, params.storeId, params.closingDate),
  ])

  const coverageMarkers: CoverageMarkerRecord[] = markersRes.error ? [] : (markersRes.data || [])
  if (markersRes.error) {
    day.queryErrors.coverage = markersRes.error.message
  }

  // Validate cashbox links strictly against loaded availableMovements (same store/tenant/date/Saida/method, no duplicates)
  const movementById = new Map(cashbox.availableMovements.map((m) => [m.id, m]))
  const seenMovementIds = new Set<number>()
  const validatedLinks: CashboxMovementLinkInput[] = []

  for (const link of params.requestedLinks) {
    const movId = Number(link.caixa_movimentacao_id)
    if (!Number.isSafeInteger(movId) || seenMovementIds.has(movId)) {
      throw new Error('Movimentação do Livro Caixa duplicada ou inválida na vinculação.')
    }
    const mov = movementById.get(movId)
    if (!mov || mov.tipo !== 'Saida' || mov.movement_date !== params.closingDate) {
      throw new Error(`A movimentação #${movId} não pertence ao Livro Caixa desta loja/data ou não é uma saída válida.`)
    }
    if (!isMovementCompatibleWithBucket(link.link_bucket, mov.forma_pagamento)) {
      throw new Error(`A forma de pagamento da movimentação #${movId} (${mov.forma_pagamento}) não é compatível com esta categoria.`)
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
      declared_purpose: link.declared_purpose ? String(link.declared_purpose).trim() : null,
      operator_justification: link.operator_justification ? String(link.operator_justification).trim() : null,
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
    summary: calc.summary,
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

export function buildRevisionDiffs(
  previous: DailyClosingRevisionDto | null,
  current: {
    summary: DailyClosingSummary
    manualFields: ManualClosingFields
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
      diffs: buildRevisionDiffs(prev, { summary: rev.systemSummary, manualFields: rev.manualFields }),
    }
  })

  return {
    success: true as const,
    data: {
      closingDate,
      currentRevision: bundle.currentRevision,
      revisions: bundle.revisions,
      attempts: bundle.attempts,
      diffsWithPrevious,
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
    const bundle = await loadSavedRevisionBundle(auth.admin, auth.actor.tenantId, params.storeId, params.closingDate)
    const savedBaseRev = bundle.currentRevision?.revision_number ?? 0

    const calc = await computeLiveCalculationForDate({
      admin: auth.admin,
      tenantId: auth.actor.tenantId,
      storeId: params.storeId,
      closingDate: params.closingDate,
      manualFields: sanitized.fields,
      requestedLinks: Array.isArray(params.cashboxLinks) ? params.cashboxLinks : [],
    })

    const previewId = randomUUID()
    const previewHash = calc.summary.sourceFingerprint
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()

    const { error: insertError } = await auth.admin
      .from('daily_closing_previews')
      .insert({
        preview_id: previewId,
        tenant_id: auth.actor.tenantId,
        store_id: params.storeId,
        closing_date: params.closingDate,
        base_revision_number: savedBaseRev,
        preview_hash: previewHash,
        payload: {
          summary: calc.summary,
          cashboxComparison: calc.cashboxComparison,
          manualFields: sanitized.fields,
          validatedLinks: calc.validatedLinks,
        },
        created_by_user_id: auth.actor.userId,
        expires_at: expiresAt,
      })

    if (insertError) {
      return { success: false, message: `Não foi possível registrar a prévia do fechamento: ${insertError.message}` }
    }

    const diffFromSaved = buildRevisionDiffs(bundle.currentRevision, {
      summary: calc.summary,
      manualFields: sanitized.fields,
    })

    return {
      success: true,
      data: {
        previewId,
        previewHash,
        expiresAt,
        closingDate: params.closingDate,
        baseRevisionNumber: savedBaseRev,
        summary: calc.summary,
        cashboxComparison: calc.cashboxComparison,
        manualFields: sanitized.fields,
        availableMovements: calc.availableMovements,
        diffFromSaved,
      },
    }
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

  try {
    // Recalculate live sources under consistent server read: if underlying base changed, reject and force new preview!
    const liveCalc = await computeLiveCalculationForDate({
      admin: auth.admin,
      tenantId: auth.actor.tenantId,
      storeId: params.storeId,
      closingDate: params.closingDate,
      manualFields: sanitized.fields,
      requestedLinks: Array.isArray(params.cashboxLinks) ? params.cashboxLinks : [],
    })

    if (liveCalc.summary.sourceFingerprint !== params.previewHash) {
      return {
        success: false,
        code: 'PREVIEW_BASE_CHANGED',
        message: 'Os dados do dia, o Livro Caixa ou os valores informados mudaram após gerar a prévia. Gere e confira uma nova prévia antes de confirmar.',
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

  const adminPre = createAdminClient() as any
  const { data: recipientRow } = await adminPre
    .from('daily_closing_recipients')
    .select('store_id, tenant_id, recipient_email, revision')
    .eq('store_id', params.storeId)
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

  if (recipientRow.tenant_id !== auth.actor.tenantId) {
    return { success: false, message: 'Destinatário inconsistente com a empresa da loja.' }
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
