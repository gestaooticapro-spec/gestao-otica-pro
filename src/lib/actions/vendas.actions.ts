
'use server'
import { assignmentInput } from '@/lib/laboratories'
import { customerSearchName } from '@/lib/customer-search-name'
import { externalTrackingPatch, type StageDates } from '@/lib/lab-stages'
import { startPreSale } from '@/lib/server/pre-sales'
import type { ImportedReceipt } from '@/lib/imported-receipt'
import { importedPrescription, linkedOrder, mergeOrderNotes, orderHistoryDate } from '@/lib/imported-prescription'
import { operationalAccess } from '@/lib/server/operational-store'
import { generateSmartBarcode } from '@/lib/actions/catalog.actions'
import { catalogSaleUnit } from '@/lib/server/catalog-sale-unit'


import { createClient } from '@/lib/supabase/server'
import { Database } from '@/lib/database.types'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { calcularERegistrarComissao, cancelarComissao, calcularComissaoMedico } from '@/lib/server/commission-calculation'
import { checkLensStock, confirmReservations, cancelReservations, getLensReservationForOsSlot, releaseReservationsForServiceOrder, reopenReservations, reserveLensByAdmin, type LensReservationSlot } from './stock.actions'
import { isStoreModuleEnabledForStore } from '@/lib/store-modules.server'
import { getNewSaleBillingGuard } from '@/lib/billing/billing-guard'
import {
  issueEmployeeAuthorization,
  verifyEmployeeAuthorization,
  type EmployeeAuthorizationPurpose,
} from '@/lib/server/employee-authorization'
import { getReceiptReversalMetadata } from '@/lib/installment-reversal.server'
import { closeOpenServiceOrdersForVenda } from '@/lib/actions/service-order-cancellation.actions'
import { getInstallmentOutstanding } from '@/lib/installment-balance'
import { shouldStampGroupedReceipt } from '@/lib/receipt-reprint'
import { isSicrediPilotStoreCnpj } from '@/lib/pix/sicredi-availability'
import {
  BONUSCRED_PAYMENT_METHOD,
  isBonusCredEnabledForStore,
  isParcelablePaymentMethod,
} from '@/lib/payment-methods'
import { documentDigits } from '@/lib/customer-document'
import { getExpressPaymentError } from '@/lib/express-payment'
import { formatExpressCpfNote } from '@/lib/express-attempt-body'
import { parseIndicatedByInlineValue, validateIndicatedByInput, type IndicatedByInput } from '@/lib/tenant-features'
import { getTenantFeatureSettingsForStore } from '@/lib/actions/tenant-features.actions'
import { randomUUID, createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { createDailyHealthGrant, dailyHealthCookieName, dailyHealthGrantMaxAge } from '@/lib/daily-health-access'

// ================================================================
// --- TIPOS GLOBAIS ---
// ================================================================

type Customer = Database['public']['Tables']['customers']['Row']
type Dependente = Database['public']['Tables']['dependentes']['Row']
type Venda = Database['public']['Tables']['vendas']['Row']
export type VendaItem = Database['public']['Tables']['venda_itens']['Row'] & { unidade?: string | null }
type ServiceOrder = Database['public']['Tables']['service_orders']['Row']
type Oftalmologista = Database['public']['Tables']['oftalmologistas']['Row']
type Pagamento = Database['public']['Tables']['pagamentos']['Row']
type Financiamento = Database['public']['Tables']['financiamento_loja']['Row']
type FinanciamentoParcela = Database['public']['Tables']['financiamento_parcelas']['Row']
type Employee = Database['public']['Tables']['employees']['Row']
type StoreSettings = {
  pre_sale_analysis_enabled?: boolean
  service_order_mode?: 'single' | 'multiple'
  lens_sale_unit_mode?: boolean
  local_protocol_enabled?: boolean
  local_protocol_initial?: number
}

type ServiceOrderWithLinks = ServiceOrder & {
  links?: { venda_item_id: number; uso_na_os: string }[]
}
export type CreateFinanciamentoResult = {
  success: boolean
  message: string
  errors?: Record<string, string[]>
}

export type OSPageData = {
  customer: Customer | null
  venda: Venda | null
  dependentes: Dependente[]
  oftalmologistas: Oftalmologista[]
  employees: Employee[]
  vendaItens: VendaItem[]
  existingOrders: ServiceOrderWithLinks[]
  preSaleAnalysisEnabled: boolean
  localProtocolEnabled: boolean
}

export type GetOSPageDataResult = {
  success: boolean
  message?: string
  data?: OSPageData
}

export type SaveSOResult = {
  success: boolean
  message: string
  data?: ServiceOrder
  errors?: Record<string, string[]>
  timestamp?: number
}

// ==============================================================================
// SCHEMAS E TIPOS
// ==============================================================================

export type VendaPageData = {
  composicaoSsotica?: { meio: string; valor: number; entrada: boolean; carne: number }
  venda: Venda
  customer: Customer | null
  employee: Employee | null
  vendaItens: VendaItem[]
  serviceOrders: ServiceOrderWithLinks[]
  pagamentos: Pagamento[]
  // Um recebimento pode ser distribuído entre várias parcelas. Esta lista
  // preserva o valor efetivamente entregue pelo cliente, antes da distribuição.
  receiptOperations: any[]
  financiamento: (Financiamento & { financiamento_parcelas: Array<FinanciamentoParcela & { reversible_receipt_operation?: any; imported_receipt?: ImportedReceipt | null }> }) | null
  storeSettings: StoreSettings
  dependentes: Dependente[]
  oftalmologistas: Oftalmologista[]
  employees: Employee[]
}

export type GetVendaPageDataResult = {
  success: boolean
  message?: string
  data?: VendaPageData
}

// ================================================================
// 1. ACTION: BUSCAR DADOS DA PÃGINA DE OS
// ================================================================
export async function getOSPageData(
  vendaId: number,
  storeId: number,
  customerId: number
): Promise<GetOSPageDataResult> {
  const supabase = createAdminClient()

  try {
    const [
      customerRes,
      vendaRes,
      dependentesRes,
      oftalmosRes,
      employeesRes,
      itensRes,
      osRes,
      storeRes,
    ] = await Promise.all([
      supabase.from('customers').select('*').eq('id', customerId).single(),
      supabase.from('vendas').select('*').eq('id', vendaId).single(),
      supabase.from('dependentes').select('*').eq('customer_id', customerId).order('full_name'),
      supabase.from('oftalmologistas').select('*').eq('store_id', storeId).order('nome_completo'),
      supabase.from('employees').select('*').eq('store_id', storeId).eq('is_active', true).order('full_name'),
      supabase.from('venda_itens').select('*').eq('venda_id', vendaId).order('id'),
      supabase.from('service_orders')
        .select('*, links:venda_itens_os_links(venda_item_id, uso_na_os)')
        .eq('venda_id', vendaId)
        .order('created_at'),
      supabase.from('stores').select('settings').eq('id', storeId).single(),
    ])

    if (customerRes.error) throw new Error(`Cliente: ${customerRes.error.message}`)
    const storeSettings = (storeRes.data as { settings?: unknown } | null)?.settings
    const typedStoreSettings = (storeSettings || {}) as StoreSettings
    const preSaleAnalysisEnabled = typedStoreSettings.pre_sale_analysis_enabled === true
    const localProtocolEnabled = typedStoreSettings.local_protocol_enabled === true

    const data: OSPageData = {
      customer: customerRes.data,
      venda: vendaRes.data,
      dependentes: dependentesRes.data || [],
      oftalmologistas: oftalmosRes.data || [],
      employees: employeesRes.data || [],
      vendaItens: itensRes.data || [],
      existingOrders: osRes.data || [],
      preSaleAnalysisEnabled,
      localProtocolEnabled,
    }

    return { success: true, data }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ================================================================
// 2. ACTION: SALVAR OS (CORRIGIDA E COMPLETA)
// ================================================================
const ServiceOrderSchema = z.object({
  id: z.coerce.number().optional(),
  store_id: z.coerce.number(),
  venda_id: z.coerce.number(),
  customer_id: z.coerce.number(),
  dependente_id: z.coerce.number().optional().nullable(),
  oftalmologista_id: z.coerce.number().optional().nullable(),
  // Receita
  receita_longe_od_esferico: z.string().nullable(),
  receita_longe_od_cilindrico: z.string().nullable(),
  receita_longe_od_eixo: z.string().nullable(),
  receita_longe_oe_esferico: z.string().nullable(),
  receita_longe_oe_cilindrico: z.string().nullable(),
  receita_longe_oe_eixo: z.string().nullable(),
  receita_perto_od_esferico: z.string().nullable(),
  receita_perto_od_cilindrico: z.string().nullable(),
  receita_perto_od_eixo: z.string().nullable(),
  receita_perto_oe_esferico: z.string().nullable(),
  receita_perto_oe_cilindrico: z.string().nullable(),
  receita_perto_oe_eixo: z.string().nullable(),
  receita_adicao: z.string().nullable(),
  // Medidas
  medida_horizontal: z.string().nullable(),
  medida_vertical: z.string().nullable(),
  medida_diagonal: z.string().nullable(),
  medida_ponte: z.string().nullable(),
  medida_dnp_od: z.string().nullable(),
  medida_dnp_oe: z.string().nullable(),
  medida_altura_od: z.string().nullable(),
  medida_altura_oe: z.string().nullable(),
  medida_diametro: z.string().nullable(),
  medida_diametro_od: z.string().nullable(),
  medida_diametro_oe: z.string().nullable(),
  medida_palpebra_od: z.string().nullable(),
  medida_palpebra_oe: z.string().nullable(),
  medida_tipo_lente: z.string().nullable(),
  foto_medicao_url: z.string().nullable(),
  // Lab
  armacao_com_cliente: z.boolean().optional(),
  os_enviada_ao_lab: z.boolean().optional(),
  lab_nome: z.string().nullable(),
  lab_pedido_por_id: z.coerce.number().optional().nullable(),
  dt_pedido_em: z.string().nullable(),
  dt_lente_chegou: z.string().nullable(),
  dt_montado_em: z.string().nullable(),
  dt_entregue_em: z.string().nullable(),
  dt_prometido_para: z.string().nullable(),
  obs_os: z.string().nullable(),
  protocolo_fisico: z.string().optional().nullable(),
  source_optical_evaluation_id: z.coerce.number().optional().nullable(),
})

const ItemLinkSchema = z.object({
  item_id: z.coerce.number(),
  uso: z.enum(['lente_od', 'lente_oe', 'armacao']),
})

const PendingReservationSchema = z.object({
  slot: z.enum(['OD', 'OE']),
  variantId: z.coerce.number(),
  productId: z.coerce.number(),
  productName: z.string().optional(),
  variantName: z.string().optional(),
})

const parseDegreeValue = (value: string | null | undefined, fallback?: number) => {
  if (!value || !value.trim()) return fallback ?? null
  const parsed = parseFloat(value.replace(',', '.').replace('+', ''))
  return Number.isNaN(parsed) ? fallback ?? null : parsed
}

const parseAxisValue = (value: string | null | undefined) => {
  if (!value || !value.trim()) return null
  const parsed = parseInt(value.replace(/\D/g, ''), 10)
  return Number.isNaN(parsed) ? null : parsed
}

export async function saveServiceOrder(
  prevState: SaveSOResult,
  formData: FormData
): Promise<SaveSOResult> {
  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()

  if (!user) return { success: false, message: 'Usuário não autenticado.', timestamp: Date.now() }
  const { data: profile } = await supabaseAdmin.from('profiles').select('tenant_id, store_id, role').eq('id', user.id).single()
  if (!profile) return { success: false, message: 'Perfil não encontrado.', timestamp: Date.now() }

  const profileRow = profile as Database['public']['Tables']['profiles']['Row']
  const { tenant_id } = profileRow
  if (!tenant_id) {
    return { success: false, message: 'Perfil sem empresa vinculada.', timestamp: Date.now() }
  }

  const nullIfEmpty = (val: unknown) => (val === '' ? null : val)
  const parseDate = (val: unknown) => (val && val !== '') ? new Date(val as string).toISOString() : null

  const validated = ServiceOrderSchema.safeParse({
    id: nullIfEmpty(formData.get('id')),

    // âœ… CORREÃ‡ÃƒO 1: Pegamos o store_id do FORMULÃRIO (Contexto Real), não do Perfil
    store_id: formData.get('store_id'),

    venda_id: formData.get('venda_id'),
    customer_id: formData.get('customer_id'),
    dependente_id: nullIfEmpty(formData.get('dependente_id')),
    oftalmologista_id: nullIfEmpty(formData.get('oftalmologista_id')),
    receita_longe_od_esferico: nullIfEmpty(formData.get('receita_longe_od_esferico')),
    receita_longe_od_cilindrico: nullIfEmpty(formData.get('receita_longe_od_cilindrico')),
    receita_longe_od_eixo: nullIfEmpty(formData.get('receita_longe_od_eixo')),
    receita_longe_oe_esferico: nullIfEmpty(formData.get('receita_longe_oe_esferico')),
    receita_longe_oe_cilindrico: nullIfEmpty(formData.get('receita_longe_oe_cilindrico')),
    receita_longe_oe_eixo: nullIfEmpty(formData.get('receita_longe_oe_eixo')),
    receita_perto_od_esferico: nullIfEmpty(formData.get('receita_perto_od_esferico')),
    receita_perto_od_cilindrico: nullIfEmpty(formData.get('receita_perto_od_cilindrico')),
    receita_perto_od_eixo: nullIfEmpty(formData.get('receita_perto_od_eixo')),
    receita_perto_oe_esferico: nullIfEmpty(formData.get('receita_perto_oe_esferico')),
    receita_perto_oe_cilindrico: nullIfEmpty(formData.get('receita_perto_oe_cilindrico')),
    receita_perto_oe_eixo: nullIfEmpty(formData.get('receita_perto_oe_eixo')),
    receita_adicao: nullIfEmpty(formData.get('receita_adicao')),
    medida_horizontal: nullIfEmpty(formData.get('medida_horizontal')),
    medida_vertical: nullIfEmpty(formData.get('medida_vertical')),
    medida_diagonal: nullIfEmpty(formData.get('medida_diagonal')),
    medida_ponte: nullIfEmpty(formData.get('medida_ponte')),
    medida_dnp_od: nullIfEmpty(formData.get('medida_dnp_od')),
    medida_dnp_oe: nullIfEmpty(formData.get('medida_dnp_oe')),
    medida_altura_od: nullIfEmpty(formData.get('medida_altura_od')),
    medida_altura_oe: nullIfEmpty(formData.get('medida_altura_oe')),
    medida_diametro: nullIfEmpty(formData.get('medida_diametro')),
    medida_diametro_od: nullIfEmpty(formData.get('medida_diametro_od')),
    medida_diametro_oe: nullIfEmpty(formData.get('medida_diametro_oe')),
    medida_palpebra_od: nullIfEmpty(formData.get('medida_palpebra_od')),
    medida_palpebra_oe: nullIfEmpty(formData.get('medida_palpebra_oe')),
    medida_tipo_lente: nullIfEmpty(formData.get('medida_tipo_lente')),
    foto_medicao_url: nullIfEmpty(formData.get('foto_medicao_url')),
    armacao_com_cliente: formData.get('armacao_com_cliente') === 'on',
    os_enviada_ao_lab: formData.get('os_enviada_ao_lab') === 'on',
    lab_nome: nullIfEmpty(formData.get('lab_nome')),
    lab_pedido_por_id: nullIfEmpty(formData.get('lab_pedido_por_id')),
    dt_pedido_em: parseDate(formData.get('dt_pedido_em')),
    dt_lente_chegou: parseDate(formData.get('dt_lente_chegou')),
    dt_montado_em: parseDate(formData.get('dt_montado_em')),
    dt_entregue_em: parseDate(formData.get('dt_entregue_em')),
    dt_prometido_para: parseDate(formData.get('dt_prometido_para')),
    obs_os: nullIfEmpty(formData.get('obs_os')),
    protocolo_fisico: nullIfEmpty(formData.get('protocolo_fisico')),
    source_optical_evaluation_id: nullIfEmpty(formData.get('source_optical_evaluation_id')),
  })

  if (!validated.success) {
    return { success: false, message: 'Erro de validação.', errors: validated.error.flatten().fieldErrors, timestamp: Date.now() }
  }

  const { id, ...osData } = validated.data
  const rawPrescriptionDate = formData.get('data_receita')
  const prescriptionDate = z.string().date().nullable().safeParse(nullIfEmpty(rawPrescriptionDate))
  if (!prescriptionDate.success) {
    return { success: false, message: 'Confira a data da receita.', timestamp: Date.now() }
  }
  const importedPrescriptionId = Number(formData.get('manual_prescription_id'))
  const { data: vendaDaOS } = await (supabaseAdmin.from('vendas') as any)
    .select('is_historical_import')
    .eq('id', osData.venda_id)
    .eq('store_id', osData.store_id)
    .maybeSingle()

  if (vendaDaOS?.is_historical_import === true) {
    return { success: false, message: 'Não é permitido criar ou alterar OS em venda histórica importada.', timestamp: Date.now() }
  }
  const { data: authorizedStore } = await (supabaseAdmin.from('stores') as any)
    .select('id,settings')
    .eq('id', osData.store_id)
    .eq('tenant_id', tenant_id)
    .maybeSingle()

  const canAccessStore =
    Boolean(authorizedStore)
    && profileRow.role !== 'tower_user'
    && profileRow.role !== 'platform_admin'
    && (profileRow.role === 'admin' || Number(profileRow.store_id) === osData.store_id)

  if (!canAccessStore) {
    return {
      success: false,
      message: 'Voce nao tem permissao para salvar OS nesta loja.',
      timestamp: Date.now(),
    }
  }

  const boardEnabled = authorizedStore.settings?.lab_board === true
  const assignment = boardEnabled ? assignmentInput(formData) : null
  let previousTracking: StageDates | null = null
  let previousSourceEvaluationId: number | null = null
  let sameOrderPatient = false

  if (id) {
    const { data: existingOrderLink } = await (supabaseAdmin.from('service_orders') as any)
      .select('venda_id,customer_id,dependente_id,source_optical_evaluation_id,dt_pedido_em,dt_montado_em,dt_lente_chegou,dt_montado_no_lab,dt_recebido_na_loja,os_enviada_ao_lab')
      .eq('id', id)
      .eq('store_id', osData.store_id)
      .eq('tenant_id', tenant_id)
      .maybeSingle()

    if (!existingOrderLink) {
      return { success: false, message: 'OS nao encontrada nesta loja.', timestamp: Date.now() }
    }

    if (existingOrderLink.venda_id !== osData.venda_id || existingOrderLink.customer_id !== osData.customer_id) {
      return { success: false, message: 'A venda ou o titular da OS mudou. Atualize a tela.', timestamp: Date.now() }
    }
    sameOrderPatient = existingOrderLink.dependente_id === (osData.dependente_id ?? null)
    previousTracking = existingOrderLink
    previousSourceEvaluationId = existingOrderLink?.source_optical_evaluation_id ?? null
  }

  const requestedSourceEvaluationId = validated.data.source_optical_evaluation_id ?? null
  let evaluationUnlinkAuthorizerId: number | null = null
  const isRemovingOrReplacingEvaluation =
    previousSourceEvaluationId !== null
    && previousSourceEvaluationId !== requestedSourceEvaluationId

  if (isRemovingOrReplacingEvaluation) {
    const authorization = verifyEmployeeAuthorization(
      String(formData.get('evaluation_unlink_authorization') || ''),
      {
        userId: user.id,
        tenantId: tenant_id,
        storeId: osData.store_id,
        purpose: 'evaluation_unlink',
        context: `${id}:${previousSourceEvaluationId}`,
      },
    )

    if (!authorization) {
      return {
        success: false,
        message: 'Autorizacao de gerente ausente, invalida ou expirada.',
        timestamp: Date.now(),
      }
    }

    const { data: authorizer } = await (supabaseAdmin.from('employees') as any)
      .select('id, full_name, role, is_active')
      .eq('id', authorization.employeeId)
      .eq('store_id', osData.store_id)
      .maybeSingle()

    if (!authorizer || authorizer.is_active !== true || authorizer.role !== 'gerente') {
      return {
        success: false,
        message: 'Desvinculacao nao autorizada. Apenas um gerente pode remover o vinculo com a avaliacao.',
        timestamp: Date.now(),
      }
    }

    evaluationUnlinkAuthorizerId = authorizer.id
  }

  if (requestedSourceEvaluationId) {
    const { data: requestedEvaluation, error: requestedEvaluationError } = await (supabaseAdmin.from('optical_evaluations') as any)
      .select('id, evaluated_customer_id, evaluated_dependente_id, exported_service_order_id')
      .eq('id', requestedSourceEvaluationId)
      .eq('store_id', osData.store_id)
      .eq('tenant_id', tenant_id)
      .maybeSingle()

    if (requestedEvaluationError || !requestedEvaluation) {
      return { success: false, message: 'Avaliacao vinculada nao encontrada para esta loja.', timestamp: Date.now() }
    }

    const matchesSubject =
      (osData.dependente_id && requestedEvaluation.evaluated_dependente_id === osData.dependente_id)
      || (!osData.dependente_id && requestedEvaluation.evaluated_customer_id === osData.customer_id)

    // A avaliação preserva o cadastro de origem mesmo se o paciente mudou de papel.
    const unchangedLink = sameOrderPatient && previousSourceEvaluationId === requestedSourceEvaluationId
    if (!matchesSubject && !unchangedLink) {
      return { success: false, message: 'A avaliacao selecionada nao pertence ao paciente desta OS.', timestamp: Date.now() }
    }

    if (requestedEvaluation.exported_service_order_id && requestedEvaluation.exported_service_order_id !== id) {
      return { success: false, message: 'A avaliacao selecionada ja esta vinculada a outra OS.', timestamp: Date.now() }
    }
  }

  let itemLinks: z.infer<typeof ItemLinkSchema>[] = []
  try {
    const json = formData.get('item_links_json') as string
    if (json) {
      const parsed = JSON.parse(json)
      const validatedLinks = z.array(ItemLinkSchema).safeParse(parsed)
      if (!validatedLinks.success) {
        return { success: false, message: 'Erro nos vÃ­nculos de itens.', timestamp: Date.now() }
      }
      itemLinks = validatedLinks.data
    }
  } catch (e) {
    return { success: false, message: 'Erro nos vínculos de itens.', timestamp: Date.now() }
  }

  const lensItemIds = [...new Set(
    itemLinks
      .filter((link) => link.uso === 'lente_od' || link.uso === 'lente_oe')
      .map((link) => link.item_id)
  )]

  if (lensItemIds.length > 0) {
    const { data: saleOrders, error: saleOrdersError } = await (supabaseAdmin.from('service_orders') as any)
      .select('id')
      .eq('venda_id', osData.venda_id)
      .eq('store_id', osData.store_id)

    if (saleOrdersError) {
      return { success: false, message: 'Nao foi possivel validar as lentes vinculadas a esta venda.', timestamp: Date.now() }
    }

    const currentOrderLensItemIds = new Set<number>()
    if (id) {
      const { data: currentOrderLinks, error: currentOrderLinksError } = await (supabaseAdmin.from('venda_itens_os_links') as any)
        .select('venda_item_id, uso_na_os')
        .eq('service_order_id', id)

      if (currentOrderLinksError) {
        return { success: false, message: 'Nao foi possivel validar os itens desta OS.', timestamp: Date.now() }
      }

      ;(currentOrderLinks || [])
        .filter((link: { uso_na_os: string }) => link.uso_na_os === 'lente_od' || link.uso_na_os === 'lente_oe')
        .forEach((link: { venda_item_id: number }) => currentOrderLensItemIds.add(Number(link.venda_item_id)))
    }

    const otherOrderIds = (saleOrders || [])
      .map((order: { id: number }) => Number(order.id))
      .filter((orderId: number) => orderId !== id)

    if (otherOrderIds.length > 0) {
      const { data: otherOrderLinks, error: otherOrderLinksError } = await (supabaseAdmin.from('venda_itens_os_links') as any)
        .select('venda_item_id, uso_na_os')
        .in('service_order_id', otherOrderIds)
        .in('venda_item_id', lensItemIds)

      if (otherOrderLinksError) {
        return { success: false, message: 'Nao foi possivel validar as lentes usadas nas outras OSs.', timestamp: Date.now() }
      }

      const unavailableLensItemIds = [...new Set(
        (otherOrderLinks || [])
          .filter((link: { uso_na_os: string }) => link.uso_na_os === 'lente_od' || link.uso_na_os === 'lente_oe')
          .map((link: { venda_item_id: number }) => Number(link.venda_item_id))
          .filter((itemId: number) => !currentOrderLensItemIds.has(itemId))
      )]

      if (unavailableLensItemIds.length > 0) {
        return {
          success: false,
          message: 'Esta lente ja esta vinculada a outra OS desta venda. Inclua outro par de lentes para usa-la em uma segunda OS.',
          timestamp: Date.now(),
        }
      }
    }
  }

  let pendingReservations: z.infer<typeof PendingReservationSchema>[] = []
  try {
    const json = formData.get('pending_reservations_json') as string
    if (json) {
      const parsed = JSON.parse(json)
      const validatedPending = z.array(PendingReservationSchema).safeParse(parsed)
      if (validatedPending.success) {
        pendingReservations = validatedPending.data
      }
    }
  } catch (e) {
    console.error('Erro ao ler reservas pendentes da OS:', e)
  }

  try {
    const {
      source_optical_evaluation_id: _requestedEvaluationId,
      ...orderDataWithoutEvaluationLink
    } = osData
    const payload: any = { ...orderDataWithoutEvaluationLink, tenant_id }
    if (boardEnabled) {
      delete payload.lab_nome
      if (assignment) payload.laboratorio_id = assignment.id
    }
    // Preserve os campos de rastreio omitidos pela ficha compacta.
    if (id) {
      for (const key of ['lab_nome','dt_pedido_em','dt_lente_chegou','dt_montado_em','dt_entregue_em','dt_prometido_para']) {
        if (!formData.has(key)) delete payload[key]
      }
      if (!formData.has('dt_pedido_em')) delete payload.lab_pedido_por_id
    }
    if (authorizedStore.settings?.has_own_lab === false) {
      delete payload.armacao_com_cliente
      delete payload.os_enviada_ao_lab
      delete payload.dt_lente_chegou
      if (formData.has('dt_montado_em')) {
        Object.assign(payload, externalTrackingPatch(previousTracking, payload.dt_pedido_em, payload.dt_montado_em, payload.dt_entregue_em))
      } else {
        delete payload.dt_pedido_em
        delete payload.dt_entregue_em
      }
    }
    if (rawPrescriptionDate !== null) payload.data_receita = prescriptionDate.data
    let savedId: number

    if (typeof payload.protocolo_fisico === 'string') {
      payload.protocolo_fisico = payload.protocolo_fisico.trim() || null
    }

    if (!payload.protocolo_fisico) {
      const { data: storeConfig, error: storeConfigError } = await (supabaseAdmin.from('stores') as any)
        .select('settings')
        .eq('id', osData.store_id)
        .maybeSingle()

      if (storeConfigError || !storeConfig) {
        throw new Error('Não foi possível carregar a configuração de protocolo da loja.')
      }

      const settings = (storeConfig.settings || {}) as StoreSettings
      if (settings.local_protocol_enabled === true) {
        const initialNumber = Number(settings.local_protocol_initial)
        if (!Number.isInteger(initialNumber) || initialNumber <= 0) {
          throw new Error('Configure uma numeração inicial válida para o protocolo local automático.')
        }

        const { data: reservedProtocol, error: protocolError } = await (supabaseAdmin as any).rpc(
          'reserve_next_store_local_protocol',
          {
            p_store_id: osData.store_id,
            p_initial_number: initialNumber,
          }
        )

        if (protocolError) {
          throw new Error(`Não foi possível gerar o protocolo local: ${protocolError.message}`)
        }

        const protocolNumber = Number(reservedProtocol)
        if (!Number.isSafeInteger(protocolNumber) || protocolNumber <= 0) {
          throw new Error('O gerador de protocolo local retornou um número inválido.')
        }

        payload.protocolo_fisico = String(protocolNumber)
      }
    }

    if (id) {
      if (!payload.protocolo_fisico) payload.protocolo_fisico = id.toString();
      let updateOrder = (supabaseAdmin.from('service_orders') as any)
        .update(payload)
        .eq('id', id)
        .eq('store_id', osData.store_id)
        .eq('tenant_id', tenant_id)
      if (assignment) updateOrder = updateOrder.eq('lab_revision',assignment.revision)
      const { error } = await updateOrder.select().single()
      if (assignment && error?.code === 'PGRST116') throw new Error('O laboratório foi alterado. Reabra a OS.')
      if (error?.code === '23505') {
        throw new Error('Este protocolo ja esta sendo usado por outra OS desta loja.')
      }
      if (error) throw error
      savedId = id
    } else {
      const { data, error } = await (supabaseAdmin.from('service_orders') as any).insert(payload).select('id').single()
      if (error?.code === '23505') {
        throw new Error('Este protocolo ja esta sendo usado por outra OS desta loja.')
      }
      if (error) throw error
      savedId = data.id
      if (!payload.protocolo_fisico) {
        const { error: fallbackProtocolError } = await (supabaseAdmin.from('service_orders') as any)
          .update({ protocolo_fisico: savedId.toString() })
          .eq('id', savedId)
          .eq('store_id', osData.store_id)
          .eq('tenant_id', tenant_id)

        if (fallbackProtocolError) {
          await (supabaseAdmin.from('service_orders') as any)
            .delete()
            .eq('id', savedId)
            .eq('store_id', osData.store_id)
            .eq('tenant_id', tenant_id)

          if (fallbackProtocolError.code === '23505') {
            throw new Error('O protocolo automatico baseado no numero da OS ja esta em uso nesta loja.')
          }
          throw fallbackProtocolError
        }
      }
    }

    if (previousSourceEvaluationId !== requestedSourceEvaluationId) {
      const { error: evaluationLinkError } = await (supabaseAdmin as any).rpc(
        'apply_service_order_evaluation_link_change',
        {
          p_service_order_id: savedId,
          p_store_id: osData.store_id,
          p_expected_previous_evaluation_id: previousSourceEvaluationId,
          p_next_evaluation_id: requestedSourceEvaluationId,
          p_authorizer_employee_id: evaluationUnlinkAuthorizerId,
        },
      )

      if (evaluationLinkError) {
        if (!id) {
          await (supabaseAdmin.from('service_orders') as any)
            .delete()
            .eq('id', savedId)
            .eq('store_id', osData.store_id)
            .eq('tenant_id', tenant_id)
        }
        throw new Error(`Nao foi possivel atualizar o vinculo com a avaliacao: ${evaluationLinkError.message}`)
      }
    }

    // Entrega e liberacao do envelope NFC sao confirmadas pelo trigger no banco.

    const { data: previousItemLinks, error: previousItemLinksError } = await (supabaseAdmin
      .from('venda_itens_os_links') as any)
      .select('venda_item_id, uso_na_os')
      .eq('service_order_id', savedId)

    if (previousItemLinksError) {
      throw new Error('Nao foi possivel preparar a atualizacao dos vinculos de itens da OS.')
    }

    const buildItemLinksPayload = (links: Array<{ venda_item_id: number; uso_na_os: string }>) =>
      links.map((link) => ({
        tenant_id,
        store_id: osData.store_id,
        service_order_id: savedId,
        venda_item_id: link.venda_item_id,
        uso_na_os: link.uso_na_os,
      }))

    const { error: deleteLinksError } = await (supabaseAdmin
      .from('venda_itens_os_links') as any)
      .delete()
      .eq('service_order_id', savedId)

    if (deleteLinksError) {
      throw new Error('Nao foi possivel substituir os vinculos de itens da OS.')
    }

    // Insere novos vínculos
    if (itemLinks.length > 0) {
      const linksToInsert = buildItemLinksPayload(
        itemLinks.map((link) => ({ venda_item_id: link.item_id, uso_na_os: link.uso }))
      )

      const { error: linkError } = await (supabaseAdmin.from('venda_itens_os_links') as any).insert(linksToInsert as any)
      if (linkError) {
        const { error: cleanupLinksError } = await (supabaseAdmin
          .from('venda_itens_os_links') as any)
          .delete()
          .eq('service_order_id', savedId)

        const { error: restoreLinksError } = previousItemLinks?.length
          ? await (supabaseAdmin.from('venda_itens_os_links') as any)
              .insert(buildItemLinksPayload(previousItemLinks) as any)
          : { error: null }

        if (cleanupLinksError || restoreLinksError) {
          console.error('Falha ao restaurar vinculos anteriores da OS:', {
            cleanupLinksError,
            restoreLinksError,
            originalError: linkError,
          })
          throw new Error('Nao foi possivel salvar nem restaurar os vinculos de itens da OS. Verifique a OS antes de tentar novamente.')
        }

        console.error('Falha ao salvar vinculos de itens da OS; vinculos anteriores restaurados:', linkError)
        throw new Error('Nao foi possivel salvar os vinculos de itens da OS. Nenhuma alteracao de vinculo foi mantida.')
      }
    }

    const reservationErrors: string[] = []
    const reservationDebug: string[] = []
    const pendingReservationBySlot = new Map<LensReservationSlot, z.infer<typeof PendingReservationSchema>>()
    pendingReservations.forEach((reservation) => {
      pendingReservationBySlot.set(reservation.slot, reservation)
    })

    const linkedLensItemIds = itemLinks
      .filter((link) => link.uso === 'lente_od' || link.uso === 'lente_oe')
      .map((link) => link.item_id)

    const linkedLensItemsById = new Map<number, { id: number; product_id: number | null }>()
    if (linkedLensItemIds.length > 0) {
      const { data: linkedLensItems } = await (supabaseAdmin.from('venda_itens') as any)
        .select('id, product_id')
        .in('id', linkedLensItemIds)

      ;(linkedLensItems || []).forEach((item: any) => {
        linkedLensItemsById.set(item.id, item)
      })
    }

    const { data: vendaForReservation } = await (supabaseAdmin.from('vendas') as any)
      .select('employee_id')
      .eq('id', osData.venda_id)
      .maybeSingle()

    let reservationEmployeeId = vendaForReservation?.employee_id || null
    if (!reservationEmployeeId) {
      const { data: firstEmployee } = await (supabaseAdmin.from('employees') as any)
        .select('id')
        .eq('store_id', osData.store_id)
        .eq('is_active', true)
        .order('id', { ascending: true })
        .limit(1)
        .maybeSingle()

      reservationEmployeeId = firstEmployee?.id || null
    }

    const reservationSlots: Array<{
      slot: LensReservationSlot
      itemUso: 'lente_od' | 'lente_oe'
      esferico: string | null
      cilindrico: string | null
      eixo: string | null
    }> = [
      {
        slot: 'OD',
        itemUso: 'lente_od',
        esferico: osData.receita_longe_od_esferico,
        cilindrico: osData.receita_longe_od_cilindrico,
        eixo: osData.receita_longe_od_eixo,
      },
      {
        slot: 'OE',
        itemUso: 'lente_oe',
        esferico: osData.receita_longe_oe_esferico,
        cilindrico: osData.receita_longe_oe_cilindrico,
        eixo: osData.receita_longe_oe_eixo,
      },
    ]

    for (const reservationSlot of reservationSlots) {
      const pendingReservation = pendingReservationBySlot.get(reservationSlot.slot)

      if (!reservationEmployeeId && pendingReservation) {
        reservationDebug.push(`${reservationSlot.slot}=sem-funcionario-manual`)
        reservationErrors.push(`Olho ${reservationSlot.slot}: nenhum funcionÃ¡rio ativo disponÃ­vel para registrar a reserva.`)
        continue
      }

      if (pendingReservation && reservationEmployeeId) {
        const manualResult = await reserveLensByAdmin(
          osData.store_id,
          pendingReservation.variantId,
          pendingReservation.productId,
          savedId,
          reservationEmployeeId,
          user.id,
          tenant_id,
          { slot: reservationSlot.slot, source: 'manual' }
        )

        if (!manualResult.success) {
          reservationErrors.push(`Olho ${reservationSlot.slot}: ${manualResult.message}`)
          reservationDebug.push(`${reservationSlot.slot}=manual-erro:${manualResult.message}`)
        } else {
          reservationDebug.push(`${reservationSlot.slot}=manual-ok:${pendingReservation.variantId}`)
        }
        continue
      }

      const itemLink = itemLinks.find((link) => link.uso === reservationSlot.itemUso)
      const linkedItem = itemLink ? linkedLensItemsById.get(itemLink.item_id) : null
      const esferico = parseDegreeValue(reservationSlot.esferico)
      const cilindrico = parseDegreeValue(reservationSlot.cilindrico, 0)

      if (!linkedItem?.product_id || esferico === null || cilindrico === null) {
        reservationDebug.push(`${reservationSlot.slot}=sem-dados`)
        continue
      }
      if (!reservationEmployeeId) {
        reservationDebug.push(`${reservationSlot.slot}=sem-funcionario-auto`)
        reservationErrors.push(`Olho ${reservationSlot.slot}: nenhum funcionÃ¡rio ativo disponÃ­vel para registrar a reserva.`)
        continue
      }

      const currentReservation = await getLensReservationForOsSlot(savedId, reservationSlot.slot)
      if (currentReservation?.tipo === 'Saida') {
        reservationDebug.push(`${reservationSlot.slot}=ja-saida`)
        continue
      }
      if (
        currentReservation?.tipo === 'Reserva' &&
        typeof currentReservation.motivo === 'string' &&
        currentReservation.motivo.includes('Reserva manual')
      ) {
        reservationDebug.push(`${reservationSlot.slot}=mantida-manual`)
        continue
      }

      const stockMatches = await checkLensStock(
        osData.store_id,
        esferico,
        cilindrico,
        linkedItem.product_id,
        parseDegreeValue(osData.receita_adicao),
        reservationSlot.slot,
        parseAxisValue(reservationSlot.eixo)
      )

      if (!stockMatches.targetProductHasGrid || !stockMatches.autoReserveCandidate) {
        reservationDebug.push(`${reservationSlot.slot}=sem-candidato-auto`)
        continue
      }

      const autoReserveResult = await reserveLensByAdmin(
        osData.store_id,
        stockMatches.autoReserveCandidate.variant_id,
        stockMatches.autoReserveCandidate.product_id,
        savedId,
        reservationEmployeeId,
        user.id,
        tenant_id,
        { slot: reservationSlot.slot, source: 'automatic' }
      )

      if (!autoReserveResult.success) {
        reservationErrors.push(`Olho ${reservationSlot.slot}: ${autoReserveResult.message}`)
        reservationDebug.push(`${reservationSlot.slot}=auto-erro:${autoReserveResult.message}`)
      } else {
        reservationDebug.push(`${reservationSlot.slot}=auto-ok:${stockMatches.autoReserveCandidate.variant_id}`)
      }
    }

    revalidatePath(`/dashboard/loja/${osData.store_id}/vendas/${osData.venda_id}/os`)
    revalidatePath(`/dashboard/loja/${osData.store_id}/vendas/${osData.venda_id}`)
    revalidatePath(`/dashboard/loja/${osData.store_id}/vendas/${osData.venda_id}/experimental`)
    revalidatePath(`/dashboard/loja/${osData.store_id}/avaliacao`)

    const { data: finalOS } = await supabaseAdmin
      .from('service_orders')
      .select('*, links:venda_itens_os_links(venda_item_id, uso_na_os)')
      .eq('id', savedId)
      .single()

    if (!id && Number.isSafeInteger(importedPrescriptionId) && importedPrescriptionId > 0) {
      const { error } = await (supabaseAdmin as any).rpc('consume_manual_prescription', {
        p_prescription_id: importedPrescriptionId,
        p_order_id: savedId,
        p_store_id: osData.store_id,
        p_tenant_id: tenant_id,
      })
      if (error) {
        console.error('Erro ao marcar receita avulsa como utilizada:', error.code)
        reservationErrors.push('Não foi possível confirmar o uso da receita avulsa.')
      }
    }

    const saveMessage = reservationErrors.length > 0
      ? `OS salva com sucesso! Atenção: ${reservationErrors.join(' ')}`
      : `OS salva com sucesso!`

    return { success: true, message: saveMessage, data: finalOS as any, timestamp: Date.now() }
  } catch (error: any) {
    return { success: false, message: `Erro no banco: ${error.message}`, timestamp: Date.now() }
  }
}

// ================================================================
// 3. ACTION: DELETAR OS
// ================================================================
export async function deleteServiceOrder(id: number, storeId: number, vendaId: number): Promise<SaveSOResult> {
  const supabaseAdmin = createAdminClient()
  try {
    if(process.env.FISCAL_RECOVERY_PILOT_ENABLED==='true'&&storeId===1){
      const session=createClient();const {data:{user},error:authError}=await session.auth.getUser();
      if(authError||!user)return {success:false,message:'Usuario nao autenticado.',timestamp:Date.now()};
      const {data,error}=await (supabaseAdmin as any).rpc('gop_recovery_delete_order_v1',
        {p_sale:vendaId,p_order:id,p_store:storeId,p_actor:user.id});
      if(error||data!==true){
        const message=String(error?.message??'');
        return {success:false,message:message.includes('RECOVERY_FISCAL_ORIGIN_OWNED')?
          'Esta venda possui tentativa fiscal registrada. Preserve a OS e o vinculo da nota.':
          message.includes('RECOVERY_DELETE_STOCK_BLOCKED')?'Esta OS possui movimentacao de estoque que impede exclusao automatica.':
          message.includes('RECOVERY_DELETE_POST_SALE')?'Esta OS possui pos-venda vinculado.':
          'Nao foi possivel excluir a OS. Nenhuma alteracao dessa operacao foi salva.',timestamp:Date.now()};
      }
      revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/os`)
      revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`)
      revalidatePath(`/dashboard/loja/${storeId}/avaliacao`)
      return {success:true,message:'OS excluida.',timestamp:Date.now()};
    }
    const { data: venda } = await (supabaseAdmin.from('vendas') as any)
      .select('is_historical_import')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .maybeSingle()
    if (venda?.is_historical_import === true) {
      return { success: false, message: 'Não é permitido excluir OS de venda histórica importada.', timestamp: Date.now() }
    }

    const { data: orderToDelete } = await (supabaseAdmin.from('service_orders') as any)
      .select('source_optical_evaluation_id')
      .eq('id', id)
      .maybeSingle()

    const { count: osCount, error: osCountError } = await (supabaseAdmin.from('service_orders') as any)
      .select('id', { count: 'exact', head: true })
      .eq('venda_id', vendaId)

    if (osCountError) throw osCountError

    const { data: linkedPostSale } = await (supabaseAdmin.from('post_sales') as any)
      .select('id')
      .eq('service_order_id', id)
      .limit(1)

    if (linkedPostSale && linkedPostSale.length > 0) {
      return {
        success: false,
        message: 'Esta OS possui registro de pos-venda vinculado e nao pode ser excluida automaticamente.',
        timestamp: Date.now()
      }
    }

    // The fiscal source is a venda in the emission UI, while older records may
    // refer to the service order. Check both before releasing any stock.
    const { data: managedFiscal, error: managedFiscalError } = await (supabaseAdmin.from('fiscal_invoices') as any)
      .select('id')
      .eq('store_id', storeId)
      .in('work_order_id', [id, vendaId])
      .like('nuvemfiscal_uuid', 'rv1\\_%')
      .limit(1)
    if (managedFiscalError) throw managedFiscalError
    if (managedFiscal?.length) {
      return { success: false, message: 'Esta OS pertence a uma venda com tentativa fiscal registrada. Preserve o vinculo fiscal.', timestamp: Date.now() }
    }

    const reservationRelease = await releaseReservationsForServiceOrder(id, vendaId)
    if (!reservationRelease.success) {
      return { success: false, message: reservationRelease.message, timestamp: Date.now() }
    }

    const { data: linkedFiscalInvoice } = await (supabaseAdmin.from('fiscal_invoices') as any)
      .select('id, status, tipo_documento, work_order_id')
      .eq('work_order_id', id)
      .limit(1)

    if (linkedFiscalInvoice && linkedFiscalInvoice.length > 0) {
      if ((osCount ?? 0) <= 1) {
        return {
          success: false,
          message: 'Esta OS possui documento fiscal vinculado e nao pode ser excluida automaticamente.',
          timestamp: Date.now()
        }
      }

      const invoiceIds = linkedFiscalInvoice.map((invoice: { id: number }) => invoice.id)
      const { error: unlinkFiscalError } = await (supabaseAdmin.from('fiscal_invoices') as any)
        .update({ work_order_id: null })
        .in('id', invoiceIds)

      if (unlinkFiscalError) throw unlinkFiscalError
    }

    if (orderToDelete?.source_optical_evaluation_id) {
      const { error: unlinkError } = await (supabaseAdmin.from('optical_evaluations') as any)
        .update({ exported_service_order_id: null, updated_at: new Date().toISOString() })
        .eq('id', orderToDelete.source_optical_evaluation_id)
        .eq('store_id', storeId)

      if (unlinkError) throw unlinkError
    }

    const { error: linksDeleteError } = await (supabaseAdmin.from('venda_itens_os_links') as any)
      .delete()
      .eq('service_order_id', id)

    if (linksDeleteError) throw linksDeleteError

    const { error } = await supabaseAdmin.from('service_orders').delete().eq('id', id)
    if (error) throw error

    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/os`)
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`)
    revalidatePath(`/dashboard/loja/${storeId}/avaliacao`)

    return { success: true, message: 'OS excluída.', timestamp: Date.now() }
  } catch (e: any) {
    if (e?.code === '23503') {
      return {
        success: false,
        message: 'Nao foi possivel excluir a OS porque ainda existem registros vinculados a ela. Verifique estoque, pos-venda ou documentos fiscais.',
        timestamp: Date.now()
      }
    }

    return { success: false, message: e.message, timestamp: Date.now() }
  }
}

// ================================================================
// 4. ACTIONS: BUSCAR CLIENTES (COM VERIFICAÃ‡ÃƒO DE DÃVIDA)
// ================================================================

export type CustomerSearchResult = Pick<Customer, 'id' | 'full_name' | 'cpf' | 'fone_movel' | 'obs_debito'> & { person_type?: 'PF' | 'PJ'; cnpj?: string | null; razao_social?: string | null; nome_fantasia?: string | null
  birth_date?: string | null
  tem_pendencia?: boolean
}

export type SearchCustomersResult = {
  success: boolean
  message?: string
  data?: CustomerSearchResult[]
}

export type GetCustomerResult = {
  success: boolean
  message?: string
  data?: Customer
}

// Função auxiliar para checar dívidas dos clientes listados
async function verificarPendenciasEmMassa(clientes: any[], storeId: number) {
  if (!clientes || clientes.length === 0) return clientes;

  const supabaseAdmin = createAdminClient();
  const ids = clientes.map(c => c.id);
  const hoje = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

  // Busca quem tem parcela pendente e vencida
  const { data: devedores } = await supabaseAdmin
    .from('financiamento_parcelas')
    .select('customer_id')
    .eq('store_id', storeId)
    .in('customer_id', ids)
    .eq('status', 'Pendente')
    .gt('valor_parcela', 0.01)
    .lt('data_vencimento', hoje); // Vencimento MENOR que hoje (Atrasado)

  // Cria um Set para busca rápida
  const idsDevedores = new Set(devedores?.map(d => (d as any).customer_id));

  // Retorna clientes com a flag true/false
  return clientes.map(c => ({
    ...c,
    tem_pendencia: idsDevedores.has(c.id)
  }));
}

// 1. Busca Padrão (Lista Inicial)
export async function fetchDefaultCustomers(storeId: number): Promise<SearchCustomersResult> {
  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('customers')
    .select('id, full_name, razao_social, nome_fantasia, person_type, cpf, cnpj, fone_movel, obs_debito, birth_date')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    return { success: false, message: error.message }
  }

  // Injeta a verificação de dívida
  const dataComPendencia = await verificarPendenciasEmMassa(data, storeId);

  return { success: true, data: dataComPendencia as any }
}

// 2. Busca por nome, documento ou telefone na loja autorizada.
export async function searchCustomersByName(
  query: string,
  storeId: number
): Promise<SearchCustomersResult> {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return { success: false, message: 'Sessão inválida.' }
  const profile = await getProfileByAdmin(user.id) as any
  if (!Number.isSafeInteger(storeId) || storeId <= 0 || !profile?.tenant_id ||
      profile.role === 'tower_user' || profile.role === 'platform_admin' ||
      (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) {
    return { success: false, message: 'Sem acesso a esta loja.' }
  }
  const supabaseAdmin = createAdminClient()
  const termo = query.trim()
  if (!termo) return { success: true, data: [] }
  const documentTerm = documentDigits(termo)
  // Aspas protegem os separadores do filtro PostgREST em nomes digitados.
  const pattern = (value: string) => `"%${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}%"`
  const normalizedName = customerSearchName(termo)
  const searchTerms = [
    ...(normalizedName ? [`receivable_search_name.ilike.${pattern(normalizedName)}`] : []),
    `full_name.ilike.${pattern(termo)}`,
    `razao_social.ilike.${pattern(termo)}`,
    `nome_fantasia.ilike.${pattern(termo)}`,
    `cpf.ilike.${pattern(documentTerm || termo)}`,
    `cnpj.ilike.${pattern(documentTerm || termo)}`,
  ]
  if (/^[+\d\s().-]+$/.test(termo) && documentTerm.length >= 3) {
    const phoneTerms = [documentTerm]
    if (documentTerm.startsWith('55') && [12, 13].includes(documentTerm.length)) phoneTerms.push(documentTerm.slice(2))
    for (const digits of phoneTerms) {
      searchTerms.push(`search_mobile_digits.ilike.%${digits}%`, `search_phone_digits.ilike.%${digits}%`)
    }
  }

  const { data, error } = await supabaseAdmin
    .from('customers')
    .select('id, full_name, razao_social, nome_fantasia, person_type, cpf, cnpj, fone_movel, obs_debito')
    .eq('store_id', storeId)
    .eq('tenant_id', profile.tenant_id)
    .or(searchTerms.join(','))
    .order('full_name')
    .limit(50)

  if (error) {
    return { success: false, message: error.message }
  }

  // Injeta a verificação de dívida
  const dataComPendencia = await verificarPendenciasEmMassa(data, storeId);

  return { success: true, data: dataComPendencia as any }
}

// 3. Busca por ID (Detalhes) - Mantida igual, pois é detalhe único
export async function getCustomerById(
  customerId: number
): Promise<GetCustomerResult> {
  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .single()

  if (error) {
    return { success: false, message: error.message }
  }
  return { success: true, data }
}

// ================================================================
// 5. ACTION: CRIAR NOVA VENDA (COM RANKING AUTOMÃTICO)
// ================================================================

export async function createNewVenda(
  customerId: number,
  employeeId: number | null,
  storeId: number,
  indicatedBy?: IndicatedByInput | null
): Promise<Omit<CreateVendaResult, 'data'> & {data?: Venda | {id:number}}> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) { return { success: false, message: 'Usuário não autenticado.' } }

  const profile: any = await getProfileByAdmin(user.id)
  if (!profile?.tenant_id) {
    return { success: false, message: 'Perfil do usuário não encontrado.' }
  }

  if (!Number.isSafeInteger(storeId) || storeId <= 0 || !Number.isSafeInteger(customerId) || customerId <= 0 ||
      profile.role === 'tower_user' || profile.role === 'platform_admin' ||
      (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) {
    return { success: false, message: 'Sem acesso à loja informada.' }
  }
  const supabaseAdmin = createAdminClient()
  const { data: store, error: storeError } = await (supabaseAdmin.from('stores') as any)
    .select('id,settings').eq('id', storeId).eq('tenant_id', profile.tenant_id).maybeSingle()
  if (storeError || !store) return { success: false, message: 'Loja não encontrada nesta empresa.' }
  const { data: customer, error: customerError } = await (supabaseAdmin.from('customers') as any)
    .select('id').eq('id', customerId).eq('store_id', storeId).eq('tenant_id', profile.tenant_id).maybeSingle()
  if (customerError || !customer) return { success: false, message: 'Cliente não encontrado nesta loja.' }
  if (employeeId != null) {
    if (!Number.isSafeInteger(employeeId) || employeeId <= 0) return { success: false, message: 'Vendedor inválido.' }
    const { data: employee, error: employeeError } = await (supabaseAdmin.from('employees') as any)
      .select('id').eq('id', employeeId).eq('store_id', storeId).eq('tenant_id', profile.tenant_id).eq('is_active', true).maybeSingle()
    if (employeeError || !employee) return { success: false, message: 'Vendedor não autorizado nesta loja.' }
  }
  const billingGuard = await getNewSaleBillingGuard(storeId)
  if (billingGuard.blocked) {
    return { success: false, message: billingGuard.message || 'Novas vendas estao bloqueadas para esta loja.' }
  }

  let indicatedByStatus: 'informed' | 'none_explicit' | null = null
  let indicatedByName: string | null = null
  if (typeof getTenantFeatureSettingsForStore === 'function' && typeof validateIndicatedByInput === 'function') {
    const featureRes = await getTenantFeatureSettingsForStore(storeId)
    if (!featureRes.success) {
      return { success: false, message: featureRes.message }
    }
    const validation = validateIndicatedByInput(featureRes.data.indicated_by_enabled, indicatedBy)
    if (!validation.ok) {
      return { success: false, message: validation.message }
    }
    indicatedByStatus = validation.status
    indicatedByName = validation.name
  }

  const vendaData = {
    tenant_id: profile.tenant_id,
    store_id: storeId,
    customer_id: customerId,
    employee_id: (employeeId ?? null) as number | null,
    created_by_user_id: user.id,
    status: 'Em Aberto',
    valor_total: 0,
    valor_desconto: 0,
    valor_final: 0,
    ...(indicatedByStatus !== null ? { indicado_por_status: indicatedByStatus, indicado_por: indicatedByName } : {}),
  }

  try {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - 7)

    const { data: recentOpenEvaluation, error: recentEvaluationError } = await (supabaseAdmin.from('optical_evaluations') as any)
      .select('id, updated_at')
      .eq('store_id', storeId)
      .eq('tenant_id', profile.tenant_id)
      .is('exported_venda_id', null)
      .is('outcome_status', null)
      .gte('updated_at', cutoff.toISOString())
      .or(`evaluated_customer_id.eq.${customerId},responsible_customer_id.eq.${customerId}`)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (recentEvaluationError) throw recentEvaluationError

    if (recentOpenEvaluation) {
      return {
        success: false,
        message: 'Este cliente possui uma avaliacao aberta nos ultimos 7 dias. Continue pela tela de avaliacao para manter venda, OS e grau vinculados.',
        blockedEvaluationId: recentOpenEvaluation.id,
        blockedEvaluationUpdatedAt: recentOpenEvaluation.updated_at,
      }
    }

    if (store.settings?.pre_attendance_enabled === true) {
      const id = await startPreSale(storeId,user.id,employeeId,{
        action:'save',customer_id:customerId,items:[],orders:[],
        indicado_por_status:indicatedByStatus,indicado_por:indicatedByName
      })
      return { success:true, message:'Pré-atendimento iniciado.', data:{id} }
    }

    const { data, error } = await (supabaseAdmin.from('vendas') as any)
      .insert(vendaData)
      .select()
      .single()

    if (error) throw error

    // --- NOVO: ATUALIZA RANKING ---
    // Assim que cria a venda, já recalculamos o cliente
    if (data && data.customer_id) {
      await atualizarRankingCliente(data.customer_id)
    }
    // ------------------------------

    return { success: true, message: 'Venda iniciada.', data }
  }
  catch (error: any) {
    return { success: false, message: `Erro ao criar venda: ${error.message}` }
  }
}

// ================================================================
// 6. ACTION: BUSCAR DADOS DA PÃGINA DE VENDA (ATUALIZADO PARA UNIFICAÃ‡ÃƒO)
// ================================================================
export async function getVendaPageData(
  vendaId: number,
  storeId: number
): Promise<GetVendaPageDataResult> {
  const supabaseAdmin = createAdminClient({ noStore: true })

  try {
    const { data: venda, error: vendaError } = await supabaseAdmin
      .from('vendas')
      .select('*')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .single()

    if (vendaError || !venda) {
      return { success: false, message: `Venda não encontrada: ${vendaError?.message}`, }
    }

    const { customer_id, employee_id } = venda

    const [
      customerRes,
      employeeRes,
      itensRes,
      osRes,
      pagamentosRes,
      receiptOperationsRes,
      financiamentoRes,
      storeRes,
      dependentesRes,
      oftalmosRes,
      employeesRes,
    ] = await Promise.all([
      supabaseAdmin.from('customers').select('*').eq('id', customer_id).single(),
      employee_id ? supabaseAdmin.from('employees').select('*').eq('id', employee_id).single() : Promise.resolve({ data: null }),
      supabaseAdmin.from('venda_itens').select('*').eq('venda_id', vendaId).order('id'),
      supabaseAdmin.from('service_orders')
        .select('*, links:venda_itens_os_links(venda_item_id, uso_na_os)')
        .eq('venda_id', vendaId)
        .order('created_at'),
      // CORREÇÃO: Cast 'as any' para buscar relacionamento com employees
      (supabaseAdmin.from('pagamentos') as any).select('*, employee:employees(full_name)').eq('venda_id', vendaId).order('data_pagamento'),
      (supabaseAdmin.from('installment_receipt_operations') as any)
        .select('id, venda_id, origin_installment_id, received_amount, interest_amount, payment_method, received_on, state, reversed_at, created_at, strategy, transferred_amount, destination_installment_id, installments_before')
        .eq('venda_id', vendaId)
        .order('id', { ascending: false }),
      supabaseAdmin.from('financiamento_loja').select('*, financiamento_parcelas(*), employee:employees(full_name)').eq('venda_id', vendaId).maybeSingle(),
      supabaseAdmin.from('stores').select('settings').eq('id', storeId).single(),
      supabaseAdmin.from('dependentes').select('*').eq('customer_id', customer_id).order('full_name'),
      supabaseAdmin.from('oftalmologistas').select('*').eq('store_id', storeId).order('nome_completo'),
      supabaseAdmin.from('employees').select('*').eq('store_id', storeId).eq('is_active', true).order('full_name'),
    ])

    console.log('[DEBUG] VendaID:', vendaId)
    console.log('[DEBUG] FinanciamentoRes:', financiamentoRes.data ? 'ENCONTRADO' : 'NULO')
    if (financiamentoRes.error) console.error('[DEBUG] Erro Financiamento:', financiamentoRes.error)
    if (pagamentosRes.error) console.error('[DEBUG] Erro Pagamentos:', pagamentosRes.error)

    let financiamentoData: any = financiamentoRes.data as any

    // Fallback defensivo: em alguns cenários o embed `financiamento_parcelas(*)`
    // pode vir vazio mesmo havendo parcelas. Nessa situação, busca direto pela tabela.
    if (
      financiamentoData?.id &&
      (!Array.isArray(financiamentoData.financiamento_parcelas) || financiamentoData.financiamento_parcelas.length === 0)
    ) {
      const { data: parcelasDiretas, error: parcelasDiretasError } = await (supabaseAdmin
        .from('financiamento_parcelas') as any)
        .select('*')
        .eq('financiamento_id', financiamentoData.id)
        .order('numero_parcela', { ascending: true })

      if (!parcelasDiretasError && Array.isArray(parcelasDiretas)) {
        financiamentoData = {
          ...financiamentoData,
          financiamento_parcelas: parcelasDiretas
        }
      }
    }

    if (financiamentoData?.id && Array.isArray(financiamentoData.financiamento_parcelas)) {
      const reversalMetadata = await getReceiptReversalMetadata(supabaseAdmin, [financiamentoData.id])
      const importedById = new Map<number, ImportedReceipt>()
      const sale = venda as Venda
      if (sale.import_source_system === 'ssotica' && sale.tenant_id) {
        const { data: receipts, error: receiptError } = await supabaseAdmin
          .from('ssotica_recebimentos_importados' as never)
          .select('parcela_id, recebido, recebido_em, forma, acrescimo, desconto, multa, juros')
          .eq('tenant_id', sale.tenant_id)
          .eq('store_id', storeId)
          .eq('venda_id', sale.id)
          .eq('financiamento_id', financiamentoData.id)
        if (receiptError) console.error('Detalhes de baixa do SSÓtica indisponíveis', receiptError.code)
        for (const receipt of (receipts || []) as ImportedReceipt[]) {
          importedById.set(Number(receipt.parcela_id), receipt)
        }
      }

      financiamentoData = {
        ...financiamentoData,
        financiamento_parcelas: financiamentoData.financiamento_parcelas.map((parcela: any) => ({
          ...parcela,
          imported_receipt: importedById.get(Number(parcela.id)) || null,
          reversible_receipt_operation: reversalMetadata.get(Number(parcela.id)) || null,
        })),
      }
    }

    // Espelho informativo apenas para as vendas conciliadas da Discovery.
    let composicaoSsotica: VendaPageData['composicaoSsotica']
    const historica = venda as Venda
    if (historica.is_historical_import && historica.import_source_system === 'ssotica'
      && historica.import_batch_id === '56128039-84f2-7c55-7555-362bef57e4a1'
      && historica.tenant_id && historica.import_source_record_key && [14, 15].includes(storeId)) {
      const { data: original, error } = await supabaseAdmin
        .from('ssotica_composicao_venda' as never)
        .select('meio,valor,entrada,carne')
        .eq('tenant_id', historica.tenant_id)
        .eq('store_id', storeId)
        .eq('lote', historica.import_batch_id)
        .eq('origem', historica.import_source_record_key)
        .eq('venda_id', vendaId)
        .maybeSingle()
      if (error) console.error('Falha ao consultar composição do SSÓtica', error.code)
      const resumo = original as VendaPageData['composicaoSsotica'] | null
      if (resumo && Math.round((resumo.valor + resumo.carne) * 100) === Math.round(historica.valor_final * 100)) {
        composicaoSsotica = resumo
      }
    }

    const data: VendaPageData = {
      composicaoSsotica,
      venda,
      customer: customerRes.data,
      employee: employeeRes.data,
      vendaItens: itensRes.data || [],
      serviceOrders: osRes.data || [],
      pagamentos: pagamentosRes.data as any || [], // Cast as any para aceitar o campo employee extra
      receiptOperations: receiptOperationsRes.data || [],
      financiamento: financiamentoData,
      storeSettings: ((storeRes.data as { settings?: unknown } | null)?.settings || {}) as StoreSettings,
      dependentes: dependentesRes.data || [],
      oftalmologistas: oftalmosRes.data || [],
      employees: employeesRes.data || [],
    }

    return { success: true, data }
  } catch (error: any) {
    console.error("ERRO FATAL NA BUSCA DE VENDA:", error);
    return { success: false, message: 'Falha na busca interna de dados.' }
  }
}

// ================================================================
// 7. ACTION: ADICIONAR ITEM Ã€ VENDA (CORRIGIDO COM 'AS ANY')
// ================================================================
const VendaItemSchema = z.object({
  outro_id: z.coerce.number().int().positive().nullish(),
  venda_id: z.coerce.number(),
  item_tipo: z.enum(['Lente', 'Armacao', 'Tratamento', 'Servico', 'Outro', 'Solar']),
  descricao: z.string().min(1, { message: 'Descrição é obrigatória.' }),
  lente_id: z.coerce.number().optional().nullable(),
  armacao_id: z.coerce.number().optional().nullable(),
  tratamento_id: z.coerce.number().optional().nullable(),
  quantidade: z.coerce.number().min(1),
  valor_unitario: z.coerce.number(),
  unidade: z.string().optional().default('Unidade'),
})

const CatalogOfferSnapshotSchema = z.object({
  globalOfferId: z.string().min(1),
  displayName: z.string().min(1),
  originalPrice: z.coerce.number().nonnegative(),
  laboratorio: z.string().nullable().optional(),
  versao: z.string().nullable().optional(),
})

export type SaveVendaItemResult = {
  success: boolean
  message: string
  data?: VendaItem
  errors?: Record<string, string[]>
  timestamp?: number
}

export async function addVendaItem(
  prevState: SaveVendaItemResult,
  formData: FormData
): Promise<SaveVendaItemResult> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Usuário não autenticado.' }

  const profile = await getProfileByAdmin(user.id)
  if (!(profile as any)?.tenant_id || (profile as any)?.role === 'tower_user' || (profile as any)?.role === 'platform_admin') return { success: false, message: 'Perfil não encontrado ou sem acesso.' }

  const nullIfEmpty = (val: unknown) => (val === '' ? null : val)

  const validatedFields = VendaItemSchema.safeParse({
    outro_id: nullIfEmpty(formData.get('outro_id')),
    venda_id: formData.get('venda_id'),
    item_tipo: formData.get('item_tipo'),
    descricao: formData.get('descricao'),
    lente_id: nullIfEmpty(formData.get('lente_id')),
    armacao_id: nullIfEmpty(formData.get('armacao_id')),
    tratamento_id: nullIfEmpty(formData.get('tratamento_id')),
    quantidade: formData.get('quantidade'),
    valor_unitario: formData.get('valor_unitario'),
    unidade: formData.get('unidade'),
  })

  if (!validatedFields.success) {
    return {
      success: false,
      message: 'Erro de validação.',
      errors: validatedFields.error.flatten().fieldErrors,
    }
  }

  const data = validatedFields.data

  const rawCatalogOfferSnapshot = formData.get('catalog_offer_snapshot')
  let catalogOfferSnapshot: z.infer<typeof CatalogOfferSnapshotSchema> | null = null
  if (typeof rawCatalogOfferSnapshot === 'string' && rawCatalogOfferSnapshot.trim()) {
    try {
      const parsedSnapshot = JSON.parse(rawCatalogOfferSnapshot)
      const validation = CatalogOfferSnapshotSchema.safeParse(parsedSnapshot)
      if (!validation.success) {
        return { success: false, message: 'A lente carregada da tabela é inválida.', timestamp: Date.now() }
      }
      catalogOfferSnapshot = validation.data
    } catch {
      return { success: false, message: 'Não foi possível ler a lente carregada da tabela.', timestamp: Date.now() }
    }
  }

  // Validação: Exigir Produto do Banco para tipos específicos
  const requiresProductId = ['Lente', 'Armacao', 'Solar', 'Tratamento'].includes(data.item_tipo);
  const isCatalogLens = data.item_tipo === 'Lente' && catalogOfferSnapshot !== null
  if (requiresProductId && !data.lente_id && !data.armacao_id && !data.tratamento_id && !isCatalogLens) {
    return {
      success: false,
      message: 'Você precisa selecionar um produto válido do catálogo para este tipo de item.',
      timestamp: Date.now()
    }
  }

  const valor_total_item = data.quantidade * data.valor_unitario

  // Definimos o ID do produto unificado
  const productId = data.lente_id || data.armacao_id || data.tratamento_id || (data.item_tipo === 'Outro' ? data.outro_id : null);

  const supabaseAdmin = createAdminClient()
  const { data: saleContext, error: saleContextError } = await (supabaseAdmin.from('vendas') as any)
    .select('store_id, tenant_id, status')
    .eq('id', data.venda_id)
    .eq('tenant_id', (profile as any).tenant_id)
    .maybeSingle()
  if (saleContextError || !saleContext) {
    return { success: false, message: 'Venda não encontrada para adicionar o item.', timestamp: Date.now() }
  }
  if ((profile as any).role !== 'admin' && Number((profile as any).store_id) !== Number(saleContext.store_id)) {
    return { success: false, message: 'Sem acesso à loja desta venda.', timestamp: Date.now() }
  }
  if (saleContext.status !== 'Em Aberto') {
    return { success: false, message: 'Só é possível adicionar itens em vendas abertas.', timestamp: Date.now() }
  }
  if (productId) {
    const { data: product, error: productError } = await (supabaseAdmin.from('products') as any)
      .select('id').eq('id', productId).eq('store_id', saleContext.store_id).eq('tenant_id', saleContext.tenant_id).maybeSingle()
    if (productError || !product) return { success: false, message: 'Produto não encontrado nesta loja.', timestamp: Date.now() }
  }

  // Montamos o objeto (sem tipagem estrita para evitar o erro 'never')
  const itemToInsert = {
    venda_id: data.venda_id,
    product_id: productId,
    variant_id: null,
    item_tipo: data.item_tipo,
    descricao: data.descricao,
    quantidade: data.quantidade,
    valor_unitario: data.valor_unitario,
    valor_total_item: valor_total_item,
    unidade: data.unidade,
    tenant_id: saleContext.tenant_id,
    store_id: saleContext.store_id,
    detalhes_avulsos: {
      original_price: catalogOfferSnapshot?.originalPrice ?? data.valor_unitario,
      ...(catalogOfferSnapshot
        ? {
            catalog_offer: {
              source: 'price_table',
              global_offer_id: catalogOfferSnapshot.globalOfferId,
              display_name: catalogOfferSnapshot.displayName,
              laboratorio: catalogOfferSnapshot.laboratorio || null,
              versao: catalogOfferSnapshot.versao || null,
              original_price: catalogOfferSnapshot.originalPrice,
              applied_price: data.valor_unitario,
            },
          }
        : {}),
    },
  }

  if (catalogOfferSnapshot) {
    const unit = await catalogSaleUnit(saleContext.store_id, catalogOfferSnapshot.globalOfferId)
    if (unit === 'pair_only' && (data.unidade !== 'Par' || !Number.isSafeInteger(data.quantidade))) {
      return { success: false, message: 'O laboratório fornece esta lente somente em pares completos.', timestamp: Date.now() }
    }
    if (!unit) {
      return {
        success: false,
        message: 'Esta lente não está mais disponível nas tabelas ativas da loja.',
        timestamp: Date.now(),
      }
    }
  }

  const { data: storeContext, error: storeContextError } = await (supabaseAdmin.from('stores') as any)
    .select('settings')
    .eq('id', saleContext.store_id)
    .eq('tenant_id', saleContext.tenant_id)
    .maybeSingle()

  if (storeContextError || !storeContext) {
    return {
      success: false,
      message: 'Não foi possível carregar a configuração da loja.',
      timestamp: Date.now(),
    }
  }

  const storeSettings = (storeContext.settings || {}) as StoreSettings
  const shouldRegisterLensAsUnits =
    data.item_tipo === 'Lente' && storeSettings.lens_sale_unit_mode === true && !catalogOfferSnapshot

  if (shouldRegisterLensAsUnits) {
    const pairPrice = data.valor_unitario
    Object.assign(itemToInsert, {
      quantidade: 2,
      unidade: 'Unidade',
      valor_unitario: pairPrice / 2,
      valor_total_item: pairPrice,
      tenant_id: saleContext.tenant_id,
      store_id: saleContext.store_id,
      detalhes_avulsos: {
        original_price: pairPrice / 2,
        lens_sale_unit_mode: true,
        pair_price: pairPrice,
      },
    })
  }

  try {
    // CORREÃ‡ÃƒO 1: Usamos (as any) na chamada da tabela
    const { data: newItem, error: itemError } = await (supabaseAdmin.from('venda_itens') as any)
      .insert(itemToInsert)
      .select()
      .single()

    if (itemError) throw itemError
    if (!newItem) throw new Error('Falha ao inserir item.')

    // CORREÃ‡ÃƒO 2: Cast no supabaseAdmin para o RPC funcionar sem reclamar
    const { error: rpcError } = await (supabaseAdmin as any).rpc('update_venda_financeiro', {
      p_venda_id: data.venda_id,
    })

    if (rpcError) throw new Error(`Erro ao recalcular total: ${rpcError.message}`)

    await calcularERegistrarComissao(data.venda_id)

    revalidatePath(`/dashboard/loja/${saleContext.store_id}/vendas`)
    revalidatePath(`/dashboard/loja/${saleContext.store_id}/vendas/${data.venda_id}`)
    revalidatePath(`/dashboard/loja/${saleContext.store_id}/vendas/${data.venda_id}/experimental`)
    revalidatePath(`/dashboard/loja/${saleContext.store_id}/financeiro/comissoes`)

    return { success: true, message: 'Item adicionado!', data: newItem as any }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

const HistoricalVendaItemSchema = z.object({
  venda_id: z.coerce.number().int().positive(),
  store_id: z.coerce.number().int().positive(),
  product_id: z.preprocess(
    (value) => value === '' || value === null || value === undefined ? null : Number(value),
    z.number().int().positive().nullable()
  ),
  item_tipo: z.enum(['Lente', 'Armacao', 'Solar', 'Tratamento', 'Servico', 'Outro']),
  descricao: z.string().trim().min(2, 'Informe a descrição do produto.'),
  quantidade: z.coerce.number().int('A quantidade deve ser inteira.').positive('A quantidade deve ser maior que zero.'),
  valor_unitario: z.coerce.number().nonnegative('O valor não pode ser negativo.'),
  unidade: z.string().trim().min(1).default('Unidade'),
})

export type SaveHistoricalVendaItemResult = {
  success: boolean
  message: string
  timestamp?: number
}

export async function addHistoricalVendaItem(
  prevState: SaveHistoricalVendaItemResult,
  formData: FormData
): Promise<SaveHistoricalVendaItemResult> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Usuário não autenticado.', timestamp: Date.now() }

  const profile = await getProfileByAdmin(user.id)
  if (!profile) return { success: false, message: 'Perfil não encontrado.', timestamp: Date.now() }

  const parsed = HistoricalVendaItemSchema.safeParse({
    venda_id: formData.get('venda_id'),
    store_id: formData.get('store_id'),
    product_id: formData.get('product_id'),
    item_tipo: formData.get('item_tipo'),
    descricao: formData.get('descricao'),
    quantidade: formData.get('quantidade'),
    valor_unitario: formData.get('valor_unitario'),
    unidade: formData.get('unidade'),
  })

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || 'Dados do produto inválidos.',
      timestamp: Date.now(),
    }
  }

  const input = parsed.data
  const supabaseAdmin = createAdminClient()
  const { data: venda, error: vendaError } = await (supabaseAdmin.from('vendas') as any)
    .select('id, customer_id, tenant_id, store_id, is_historical_import')
    .eq('id', input.venda_id)
    .eq('store_id', input.store_id)
    .eq('tenant_id', (profile as any).tenant_id)
    .maybeSingle()

  if (vendaError || !venda) {
    return { success: false, message: 'Venda não encontrada nesta loja.', timestamp: Date.now() }
  }
  if (venda.is_historical_import !== true) {
    return { success: false, message: 'Esta ação é exclusiva para vendas históricas importadas.', timestamp: Date.now() }
  }

  if (input.product_id) {
    const { data: product, error: productError } = await (supabaseAdmin.from('products') as any)
      .select('id')
      .eq('id', input.product_id)
      .eq('store_id', input.store_id)
      .maybeSingle()

    if (productError || !product) {
      return { success: false, message: 'O produto selecionado não pertence a esta loja.', timestamp: Date.now() }
    }
  }

  const { error: insertError } = await (supabaseAdmin.from('venda_itens') as any).insert({
    tenant_id: venda.tenant_id,
    store_id: venda.store_id,
    venda_id: venda.id,
    product_id: input.product_id,
    variant_id: null,
    item_tipo: input.item_tipo,
    descricao: input.descricao,
    quantidade: input.quantidade,
    valor_unitario: input.valor_unitario,
    valor_total_item: Number((input.quantidade * input.valor_unitario).toFixed(2)),
    unidade: input.unidade,
    detalhes_avulsos: {
      historical_manual_entry: true,
      source: 'manual_history_completion',
      added_at: new Date().toISOString(),
      added_by_user_id: user.id,
    },
  })

  if (insertError) {
    return { success: false, message: `Não foi possível adicionar o produto: ${insertError.message}`, timestamp: Date.now() }
  }

  revalidatePath(`/dashboard/loja/${input.store_id}/vendas/${input.venda_id}/historico-importado`)
  revalidatePath(`/dashboard/loja/${input.store_id}/cliente/${venda.customer_id}/historico`)
  return { success: true, message: 'Produto incluído no histórico.', timestamp: Date.now() }
}

export async function deleteHistoricalVendaItem(
  itemId: number,
  vendaId: number,
  storeId: number
): Promise<SaveHistoricalVendaItemResult> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Usuário não autenticado.', timestamp: Date.now() }

  const profile = await getProfileByAdmin(user.id)
  if (!profile) return { success: false, message: 'Perfil não encontrado.', timestamp: Date.now() }

  const supabaseAdmin = createAdminClient()
  const { data: venda } = await (supabaseAdmin.from('vendas') as any)
    .select('id, customer_id, tenant_id, is_historical_import')
    .eq('id', vendaId)
    .eq('store_id', storeId)
    .eq('tenant_id', (profile as any).tenant_id)
    .maybeSingle()

  if (!venda || venda.is_historical_import !== true) {
    return { success: false, message: 'Venda histórica não encontrada.', timestamp: Date.now() }
  }

  const { data: item } = await (supabaseAdmin.from('venda_itens') as any)
    .select('id, detalhes_avulsos')
    .eq('id', itemId)
    .eq('venda_id', vendaId)
    .eq('store_id', storeId)
    .maybeSingle()

  const details = item?.detalhes_avulsos && typeof item.detalhes_avulsos === 'object'
    ? item.detalhes_avulsos as Record<string, unknown>
    : null

  if (!item || details?.historical_manual_entry !== true) {
    return { success: false, message: 'Somente produtos acrescentados manualmente podem ser removidos.', timestamp: Date.now() }
  }

  const { error: deleteError } = await (supabaseAdmin.from('venda_itens') as any)
    .delete()
    .eq('id', itemId)
    .eq('venda_id', vendaId)
    .eq('store_id', storeId)

  if (deleteError) {
    return { success: false, message: `Não foi possível remover o produto: ${deleteError.message}`, timestamp: Date.now() }
  }

  revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/historico-importado`)
  revalidatePath(`/dashboard/loja/${storeId}/cliente/${venda.customer_id}/historico`)
  return { success: true, message: 'Produto removido do histórico.', timestamp: Date.now() }
}

// ================================================================
// 8. ACTION: DELETAR ITEM DA VENDA
// ================================================================
export type DeleteVendaItemResult = {
  success: boolean
  message: string
}

export async function deleteVendaItem(
  itemId: number,
  vendaId: number,
  storeId: number
): Promise<DeleteVendaItemResult> {
  const supabaseAdmin = createAdminClient()

  try {
    const { data: venda } = await (supabaseAdmin.from('vendas') as any)
      .select('is_historical_import')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .maybeSingle()
    if (venda?.is_historical_import === true) {
      return { success: false, message: 'Itens de venda histórica importada não podem ser alterados por este fluxo.' }
    }

    const { error: deleteError } = await supabaseAdmin
      .from('venda_itens')
      .delete()
      .eq('id', itemId)

    if (deleteError) throw deleteError

    // CORREÃ‡ÃƒO: Usamos (as any) para o RPC funcionar sem erro de tipagem
    const { error: rpcError } = await (supabaseAdmin as any).rpc('update_venda_financeiro', {
      p_venda_id: vendaId,
    })

    if (rpcError) throw new Error(`Erro ao recalcular total: ${rpcError.message} `)

    await calcularERegistrarComissao(vendaId)

    revalidatePath(`/ dashboard / loja / ${storeId}/vendas`)
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`)
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)

    return { success: true, message: 'Item removido.' }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ================================================================
// 9. ACTION: ADICIONAR PAGAMENTO (CORRIGIDA: ARREDONDAMENTO)
// ================================================================

// MANTENHA O SCHEMA AQUI FORA (Se já tiver no arquivo, não precisa duplicar, mas certifique-se que ele existe)
const PagamentoSchema = z.object({
  venda_id: z.coerce.number(),
  customer_id: z.coerce.number(),
  employee_id: z.coerce.number(),
  idempotency_key: z.string().uuid().optional(),
  forma_pagamento: z.string().min(1, { message: 'Forma de pagamento é obrigatória.' }),
  valor_pago: z.coerce.number().min(0.01, { message: 'Valor deve ser positivo.' }),
  parcelas: z.coerce.number().min(1),
  data_pagamento: z.string(),
  obs: z.string().optional().nullable(),
})

export type SavePagamentoResult = {
  success: boolean
  message: string
  data?: Pagamento
  errors?: Record<string, string[]>
  timestamp?: number
}

export async function addPagamento(
  prevState: SavePagamentoResult,
  formData: FormData
): Promise<SavePagamentoResult> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Usuário não autenticado.' }

  const profile = await getProfileByAdmin(user.id)
  if (!profile || (profile as any).role === 'tower_user' || (profile as any).role === 'platform_admin') return { success: false, message: 'Perfil não encontrado ou sem acesso.' }

  const { tenant_id, store_id } = profile

  const valorRaw = formData.get('valor_pago') as string;
  const valorLimpo = valorRaw
    ? parseFloat(valorRaw.replace(/\./g, '').replace(',', '.'))
    : 0;

  const validatedFields = PagamentoSchema.safeParse({
    venda_id: formData.get('venda_id'),
    customer_id: formData.get('customer_id'),
    employee_id: formData.get('employee_id'),
    forma_pagamento: formData.get('forma_pagamento'),
    valor_pago: valorLimpo,
    parcelas: formData.get('parcelas'),
    data_pagamento: formData.get('data_pagamento'),
    obs: formData.get('obs'),
    idempotency_key: formData.get('idempotency_key') || undefined,
  })

  if (!validatedFields.success) {
    return {
      success: false,
      message: 'Erro de validação. Verifique o valor e campos.',
      errors: validatedFields.error.flatten().fieldErrors,
    }
  }

  const { venda_id, idempotency_key, ...pagamentoData } = validatedFields.data
  if (pagamentoData.forma_pagamento === BONUSCRED_PAYMENT_METHOD && !isBonusCredEnabledForStore(store_id)) {
    return { success: false, message: 'Forma de pagamento indisponível para esta loja.' }
  }
  const isWalletPayment = pagamentoData.forma_pagamento === 'Crédito em Loja'
  if (isWalletPayment && !idempotency_key) {
    return { success: false, message: 'Reabra o pagamento para iniciar uma tentativa identificada.' }
  }

  const supabaseAdmin = createAdminClient();

  const { data: vendaParaPagamento, error: vendaParaPagamentoError } = await (supabaseAdmin.from('vendas') as any)
    .select('status, valor_restante, financiamento_id')
    .eq('id', venda_id)
    .eq('store_id', store_id)
    .eq('tenant_id', tenant_id)
    .maybeSingle()

  if (vendaParaPagamentoError || !vendaParaPagamento) {
    return { success: false, message: 'Venda não encontrada para registrar o pagamento.' }
  }

  if (!isWalletPayment) {
    const saldoEmCentavos = Math.round(Number(vendaParaPagamento.valor_restante || 0) * 100)
    const pagamentoEmCentavos = Math.round(pagamentoData.valor_pago * 100)
    if (vendaParaPagamento.status !== 'Em Aberto' || !Number.isSafeInteger(saldoEmCentavos) || saldoEmCentavos <= 0) {
      return { success: false, message: vendaParaPagamento.financiamento_id
        ? 'Renegocie o carnê de uma venda em aberto para liberar saldo antes de registrar um pagamento direto.'
        : 'A venda precisa estar em aberto e ter saldo a receber para registrar um pagamento direto.' }
    }
    if (pagamentoEmCentavos > saldoEmCentavos) {
      return { success: false, message: 'O pagamento não pode superar o saldo disponível da venda. Registre somente o valor líquido, após devolver o troco.' }
    }
  }

  // --- CORREÇÃO DA DATA: Forçamos o created_at a seguir a data escolhida ---
  // Adicionamos T12:00:00Z para garantir que caia no dia correto em qualquer fuso (Brasil é UTC-3)
  const paymentDate = new Date(`${pagamentoData.data_pagamento}T12:00:00Z`)
  if (!Number.isFinite(paymentDate.getTime())) return { success: false, message: 'Data do pagamento inválida.' }
  const dataIso = paymentDate.toISOString();

  const pagToInsert = {
    ...pagamentoData,
    venda_id,
    tenant_id,
    store_id,
    created_by_user_id: user.id,
    created_at: dataIso, // Sobrescreve o default now() do banco
  }

  let committedCreditPayment: Pagamento | null = null
  try {
    // O crédito só é debitado na mesma transação que cria o pagamento e o extrato.
    const { data: newPagamento, error: pagError } = isWalletPayment
      ? await (supabaseAdmin as any).rpc('pay_sale_with_store_credit', {
        p_sale_id: venda_id, p_store_id: store_id, p_customer_id: pagamentoData.customer_id,
        p_employee_id: pagamentoData.employee_id, p_amount: pagamentoData.valor_pago,
        p_date: pagamentoData.data_pagamento, p_obs: pagamentoData.obs ?? null,
        p_tenant_id: tenant_id, p_user_id: user.id, p_key: idempotency_key,
      })
      : await (supabaseAdmin.from('pagamentos') as any).insert(pagToInsert).select().single()

    if (pagError) throw pagError
    if (!newPagamento) throw new Error('Falha ao registrar pagamento.')
    if (isWalletPayment) committedCreditPayment = newPagamento

    // 2. NOVO: Se for Cartão Crédito ou Cheque-Pré, lançar no Contas a Receber
    const forma = pagamentoData.forma_pagamento;
    if (isParcelablePaymentMethod(forma)) {
      const qtdParcelas = pagamentoData.parcelas;
      const valorTotal = pagamentoData.valor_pago;

      // --- CÃLCULO DE CENTAVOS (CORREÃ‡ÃƒO) ---
      const valorParcelaBase = Math.floor((valorTotal / qtdParcelas) * 100) / 100;
      const diferenca = parseFloat((valorTotal - (valorParcelaBase * qtdParcelas)).toFixed(2));

      const receivables = [];
      const dataBase = new Date(pagamentoData.data_pagamento);

      for (let i = 0; i < qtdParcelas; i++) {
        const vencimento = new Date(dataBase);
        vencimento.setDate(vencimento.getDate() + (i * 30));

        // Adiciona a diferença na primeira parcela para fechar a conta exata
        let valorDestaParcela = valorParcelaBase;
        if (i === 0) {
          valorDestaParcela += diferenca;
        }

        receivables.push({
          tenant_id: tenant_id,
          store_id: store_id,
          description: `Venda #${venda_id} - ${forma} (${i + 1}/${qtdParcelas})`,
          amount: parseFloat(valorDestaParcela.toFixed(2)),
          due_date: vencimento.toISOString().split('T')[0],
          status: 'Pendente',
          type: forma,
          origin_payment_id: newPagamento.id
        });
      }

      await (supabaseAdmin.from('accounts_receivable') as any).insert(receivables);
    }

    // 3. Atualiza saldo da venda
    if (!isWalletPayment) {
      const { error: rpcError } = await (supabaseAdmin as any).rpc('update_venda_financeiro', {
        p_venda_id: venda_id,
      })
      if (rpcError) throw new Error(`Erro ao recalcular total: ${rpcError.message}`)
    }

    // 4. Recalcula comissão (caso tenha % por recebimento ou % garantida mudada pelo pagamento)
    const { data: vendaAtual } = await (supabaseAdmin.from('vendas') as any)
      .select('status, valor_restante, financiamento_id')
      .eq('id', venda_id)
      .single()

    const deveFecharAutomaticamente =
      vendaAtual?.status === 'Em Aberto' &&
      !vendaAtual?.financiamento_id &&
      Math.round(Number(vendaAtual?.valor_restante || 0) * 100) <= 0

    if (deveFecharAutomaticamente) {
      const fechamento = await updateVendaStatus(venda_id, store_id, 'Fechada', pagamentoData.employee_id)
      if (!fechamento.success) throw new Error(fechamento.message || 'Não foi possível finalizar a venda quitada.')
    } else {
      await calcularERegistrarComissao(venda_id)
      await calcularComissaoMedico(venda_id)
    }

    revalidatePath(`/dashboard/loja/${store_id}/vendas`)
    revalidatePath(`/dashboard/loja/${store_id}/vendas/${venda_id}`)
    revalidatePath(`/dashboard/loja/${store_id}/financeiro/comissoes`)

    revalidatePath(`/dashboard/loja/${store_id}/vendas/${venda_id}/experimental`)

    return { success: true, message: 'Pagamento registrado!', data: newPagamento as any, timestamp: Date.now() }
  } catch (error: any) {
    if (committedCreditPayment) {
      return { success: true, message: 'Crédito debitado e pagamento registrado. O fechamento ou a comissão precisa de revisão: ' + error.message,
        data: committedCreditPayment, timestamp: Date.now() }
    }
    return { success: false, message: error.message }
  }
}

// ================================================================
// 10. ACTION: DELETAR PAGAMENTO (CORRIGIDA: LIMPA RECEBÃVEIS)
// ================================================================
export type DeletePagamentoResult = {
  success: boolean
  message: string
}

export async function deletePagamento(
  pagamentoId: number,
  vendaId: number,
  storeId: number
): Promise<DeletePagamentoResult> {
  if (![pagamentoId, vendaId, storeId].every((value) => Number.isSafeInteger(value) && value > 0)) {
    return { success: false, message: 'Identificadores de pagamento invalidos.' }
  }

  const supabaseAuth = createClient()
  const { data: { user }, error: authError } = await supabaseAuth.auth.getUser()
  if (authError || !user) return { success: false, message: 'Usuario nao autenticado.' }

  const profile = await getProfileByAdmin(user.id) as any
  if (!profile?.tenant_id) return { success: false, message: 'Perfil sem empresa vinculada.' }
  if (profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) {
    return { success: false, message: 'Usuario sem acesso a esta loja.' }
  }

  // CORREÃ‡ÃƒO: Usamos AdminClient para evitar Loop de RLS
  const supabaseAdmin = createAdminClient()

  try {
    const { data: venda, error: saleError } = await (supabaseAdmin.from('vendas') as any)
      .select('is_historical_import, status')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .eq('tenant_id', profile.tenant_id)
      .maybeSingle()

    if (saleError || !venda) return { success: false, message: 'Venda não encontrada para remover o pagamento.' }
    if (venda?.status === 'Devolvida') {
      return { success: false, message: 'Pagamentos de venda devolvida devem ser preservados.' }
    }
    if (venda?.is_historical_import === true) {
      return { success: false, message: 'Pagamentos de venda histórica não podem ser estornados por este fluxo.' }
    }

    // 1. NOVO: Antes de apagar o pagamento, apaga os recebíveis (Cartão/Cheque) vinculados a ele
    const { data: pagamento, error: paymentError } = await (supabaseAdmin
      .from('pagamentos') as any)
      .select('id, venda_id, store_id, tenant_id, parcela_id, forma_pagamento')
      .eq('id', pagamentoId)
      .eq('venda_id', vendaId)
      .eq('store_id', storeId)
      .eq('tenant_id', profile.tenant_id)
      .maybeSingle()

    if (paymentError || !pagamento) {
      return { success: false, message: 'Pagamento nao encontrado para esta venda.' }
    }
    if (pagamento.parcela_id != null) {
      return { success: false, message: 'Pagamento de parcela deve ser estornado pelo fluxo de recebimento do carne.' }
    }

    if (pagamento.forma_pagamento === 'Crédito em Loja') {
      const { error: reversalError } = await (supabaseAdmin as any).rpc('reverse_store_credit_payment', {
        p_payment_id: pagamentoId,
        p_sale_id: vendaId,
        p_store_id: storeId,
        p_tenant_id: profile.tenant_id,
        p_user_id: user.id,
      })
      // Não usar a exclusão comum se a transação falhar ou a migration faltar.
      if (reversalError) throw new Error(reversalError.message)

      let message = 'Pagamento removido e crédito devolvido à carteira.'
      try {
        await calcularERegistrarComissao(vendaId)
      } catch (error) {
        console.error('Crédito devolvido, mas a comissão não foi recalculada:', error)
        message += ' A comissão precisa ser revisada, pois seu recálculo falhou.'
      }
      revalidatePath(`/dashboard/loja/${storeId}/vendas`)
      revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`)
      revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/experimental`)
      revalidatePath(`/dashboard/loja/${storeId}/clientes`)
      revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)
      return { success: true, message }
    }

    const { error: removalError } = await (supabaseAdmin as any).rpc('remove_direct_sale_payment', {
      p_payment_id: pagamentoId,
      p_sale_id: vendaId,
      p_store_id: storeId,
      p_tenant_id: profile.tenant_id,
      p_user_id: user.id,
    })
    // Falha ou migration ausente nunca libera a exclusão em chamadas separadas.
    if (removalError) throw new Error(removalError.message)

    let message = 'Pagamento removido e saldo da venda atualizado.'
    try {
      await calcularERegistrarComissao(vendaId)
    } catch (error) {
      console.error('Pagamento removido, mas a comissão não foi recalculada:', error)
      message += ' A comissão precisa ser revisada, pois seu recálculo falhou.'
    }

    revalidatePath(`/dashboard/loja/${storeId}/vendas`)
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`)
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/experimental`)
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)

    return { success: true, message }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
// ================================================================
// HELPER: REGISTRAR SAÍDA DE ESTOQUE AO FECHAR VENDA
// Centraliza a baixa de estoque + log em stock_movements
// ================================================================
export async function registrarSaidaVenda(vendaId: number, storeId: string | number, userId: string, tenantId: string) {
  const supabaseAdmin = createAdminClient()

  // Busca itens da venda que têm product_id (itens reais de estoque)
  const { data: itens } = await (supabaseAdmin.from('venda_itens') as any)
    .select('id, product_id, quantidade, unidade, descricao, detalhes_avulsos, item_tipo')
    .eq('venda_id', vendaId)
    .not('product_id', 'is', null)

  if (!itens || itens.length === 0) return

  // Produtos já reservados por uma OS tiveram o estoque abatido no ato da
  // reserva. No fechamento, a reserva é apenas confirmada e não pode receber
  // uma segunda saída.
  const { data: osList } = await (supabaseAdmin.from('service_orders') as any)
    .select('id')
    .eq('venda_id', vendaId)
  const osIds = (osList || []).map((os: any) => os.id)
  const reservedProductIds = new Set<number>()

  if (osIds.length > 0) {
    const { data: reservationMovements } = await (supabaseAdmin.from('stock_movements') as any)
      .select('product_id, motivo')
      .in('related_os_id', osIds)
      .in('tipo', ['Reserva', 'Saida'])

    for (const movement of reservationMovements || []) {
      const reason = String(movement.motivo || '').toLowerCase()
      if (
        reason.startsWith('reserva automatica') ||
        reason.startsWith('reserva manual') ||
        reason.startsWith(`venda #${vendaId} finalizada (era reserva)`)
      ) {
        reservedProductIds.add(Number(movement.product_id))
      }
    }
  }

  for (const item of itens) {
    // As unidades já separadas na promoção têm movimento próprio por item e olho.
    if (item.detalhes_avulsos?.pre_sale_key && ['Armacao','Solar','Lente'].includes(item.item_tipo)) continue
    if (reservedProductIds.has(Number(item.product_id))) continue
    const { data: existingMovement } = await (supabaseAdmin.from('stock_movements') as any)
      .select('id')
      .eq('store_id', storeId)
      .eq('product_id', item.product_id)
      .eq('tipo', 'Saida')
      .eq('related_venda_id', vendaId)
      .limit(1)
      .maybeSingle()
    if (existingMovement) continue
    const { data: legacyMovement } = await (supabaseAdmin.from('stock_movements') as any)
      .select('id')
      .eq('store_id', storeId)
      .eq('product_id', item.product_id)
      .eq('tipo', 'Saida')
      .ilike('motivo', `Venda #${vendaId} %`)
      .limit(1)
      .maybeSingle()
    if (legacyMovement) continue
    // Par = 2 unidades reais de lente, Unidade = 1
    const multiplicador = item.unidade === 'Par' ? 2 : 1
    const qtdReal = (item.quantidade || 1) * multiplicador

    // 1. Decrementa estoque físico
    const { data: produto } = await (supabaseAdmin.from('products') as any)
      .select('estoque_atual, preco_custo')
      .eq('id', item.product_id)
      .eq('store_id', storeId)
      .eq('tenant_id', tenantId)
      .single()

    if (produto) {
      await (supabaseAdmin.from('products') as any)
        .update({ estoque_atual: Math.max(0, (produto.estoque_atual || 0) - qtdReal) })
        .eq('id', item.product_id)
      .eq('store_id', storeId)
      .eq('tenant_id', tenantId)

      // 2. Log na stock_movements
      await (supabaseAdmin.from('stock_movements') as any).insert({
        tenant_id: tenantId,
        store_id: storeId,
        product_id: item.product_id,
        tipo: 'Saida',
        quantidade: qtdReal,
        motivo: `Venda #${vendaId} — ${item.descricao}`,
        custo_unitario_momento: produto.preco_custo || 0,
        related_venda_id: vendaId,
        registrado_por_id: userId,
        created_at: new Date().toISOString()
      })
    }
  }
}

// Helper reverso: estorna saídas de venda no cancelamento/reabertura
async function estornarSaidaVenda(vendaId: number, storeId: string | number, userId: string, tenantId: string, includeConfirmedReservations = false) {
  const supabaseAdmin = createAdminClient()

  // Busca as saídas que foram geradas por esta venda
  const { data: movimentos } = await (supabaseAdmin.from('stock_movements') as any)
    .select('id, product_id, quantidade, custo_unitario_momento, motivo')
    .eq('store_id', storeId)
    .eq('tipo', 'Saida')
    .ilike('motivo', `Venda #${vendaId} %`)

  const saidasParaEstornar = (movimentos || []).filter((mov: any) => {
    const reason = String(mov.motivo || '').toLowerCase()
    const isConfirmedReservation = reason.startsWith(`venda #${vendaId} finalizada (era reserva)`)
    return includeConfirmedReservations || !isConfirmedReservation
  })

  if (saidasParaEstornar.length === 0) return

  for (const mov of saidasParaEstornar) {
    // 1. Devolve ao estoque
    const { data: produto } = await (supabaseAdmin.from('products') as any)
      .select('estoque_atual')
      .eq('id', mov.product_id)
      .single()

    if (produto) {
      await (supabaseAdmin.from('products') as any)
        .update({ estoque_atual: (produto.estoque_atual || 0) + mov.quantidade })
        .eq('id', mov.product_id)
    }

    // 2. Registra a devolução
    await (supabaseAdmin.from('stock_movements') as any).insert({
      tenant_id: tenantId,
      store_id: storeId,
      product_id: mov.product_id,
      tipo: 'Devolucao',
      quantidade: mov.quantidade,
      motivo: `Estorno — Venda #${vendaId} cancelada/reaberta`,
      custo_unitario_momento: mov.custo_unitario_momento || 0,
      registrado_por_id: userId,
      created_at: new Date().toISOString()
    })

    // Marca a saída original como revertida para que ciclos sucessivos de
    // fechar/reabrir não devolvam a mesma unidade duas vezes.
    await (supabaseAdmin.from('stock_movements') as any)
      .update({ tipo: 'Devolucao' })
      .eq('id', mov.id)
  }
}

// ================================================================
// 11. ACTION: ATUALIZAR STATUS DA VENDA (COM TIMESTAMP E RANKING)
// ================================================================
export type CreateVendaResult = {
  success: boolean
  message?: string
  data?: Venda
  blockedEvaluationId?: number
  blockedEvaluationUpdatedAt?: string
  timestamp?: number
}

export async function updateVendaStatus(
  vendaId: number,
  storeId: number,
  newStatus: 'Fechada' | 'Cancelada' | 'Em Aberto',
  acting_employee_id?: number // NOVO: Quem realizou a ação
): Promise<CreateVendaResult> {

  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()
  const profile = (user ? await getProfileByAdmin(user.id) : null) as {
    tenant_id: string; store_id: number; role: string
  } | null

  try {
    if (!user || !profile?.tenant_id || profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && profile.store_id !== storeId)) {
      return { success: false, message: 'Sem acesso a esta loja.', timestamp: Date.now() }
    }
    const { data: statusStore } = await supabaseAdmin.from('stores')
      .select('id').eq('id', storeId).eq('tenant_id', profile.tenant_id).maybeSingle()
    if (!statusStore) return { success: false, message: 'Sem acesso a esta loja.', timestamp: Date.now() }
    const { data: vendaAtual } = await (supabaseAdmin.from('vendas') as any)
      .select('is_historical_import, status')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .eq('tenant_id', profile.tenant_id)
      .maybeSingle()
    if (!vendaAtual) return { success: false, message: 'Venda não encontrada.', timestamp: Date.now() }
    const isHistoricalImport = vendaAtual?.is_historical_import === true

    if (vendaAtual?.status === 'Devolvida') {
      return { success: false, message: 'Venda devolvida não pode ser reaberta ou cancelada por este fluxo.', timestamp: Date.now() }
    }

    if (isHistoricalImport) {
      return {
        success: false,
        message: 'O status de uma venda histórica importada não pode ser alterado.',
        timestamp: Date.now(),
      }
    }

    const updatePayload: any = { status: newStatus };

    if (newStatus === 'Em Aberto') {
      // REABERTURA:
      // 1. Remove o vínculo com financiamento (se houver, para permitir recriar)
      // 2. Limpa data de fechamento
      updatePayload.data_fechamento = null;

      // 2. IMPORTANTE: Estorna a comissão gerada anteriormente para evitar duplicidade
      if (!isHistoricalImport) await cancelarComissao(vendaId)

      // 3. Cancela reservas de estoque
      if (!isHistoricalImport) await reopenReservations(vendaId)

      // 4. Estorna saídas de estoque geradas pelo fechamento anterior
      if (!isHistoricalImport && user && profile) {
        await estornarSaidaVenda(vendaId, storeId, user.id, (profile as any).tenant_id)
      }
    }

    // --- GATILHO DE FECHAMENTO ---
    if (newStatus === 'Fechada') {
      // Define a data de fechamento AGORA
      updatePayload.data_fechamento = new Date().toISOString();
    }

    // O fechamento confere saldo e muda status na mesma transacao no banco.
    // Reabertura e cancelamento tambem usam RPCs com contexto de origem comprovado quando disponiveis.
    let data: any = null
    let error: any = null
    if (newStatus === 'Fechada') {
      const rpcRes = await (supabaseAdmin as any).rpc('close_sale_with_balance_check', {
        p_sale_id: vendaId, p_store_id: storeId,
        p_tenant_id: profile.tenant_id, p_user_id: user.id,
      })
      data = rpcRes.data
      error = rpcRes.error
    } else if (newStatus === 'Em Aberto') {
      const reopenRes = await (supabaseAdmin as any).rpc('reopen_sale_with_event', {
        p_sale_id: vendaId, p_store_id: storeId,
        p_tenant_id: profile.tenant_id, p_user_id: user.id,
        p_origin: 'manual_reopen',
        p_actor_employee_id: acting_employee_id ?? null,
      })
      if (reopenRes.error && /Could not find the function|does not exist/i.test(String(reopenRes.error.message || ''))) {
        const fallback = await (supabaseAdmin.from('vendas') as any)
          .update(updatePayload)
          .eq('id', vendaId)
          .eq('store_id', storeId)
          .eq('tenant_id', profile.tenant_id)
          .select()
          .single()
        data = fallback.data
        error = fallback.error
      } else {
        error = reopenRes.error
        if (!error) {
          const reloaded = await (supabaseAdmin.from('vendas') as any)
            .select()
            .eq('id', vendaId)
            .eq('store_id', storeId)
            .eq('tenant_id', profile.tenant_id)
            .single()
          data = reloaded.data
          error = reloaded.error
        }
      }
    } else {
      const cancelRes = await (supabaseAdmin as any).rpc('cancel_sale_with_event', {
        p_sale_id: vendaId, p_store_id: storeId,
        p_tenant_id: profile.tenant_id, p_user_id: user.id,
        p_origin: 'manual_cancel',
        p_actor_employee_id: acting_employee_id ?? null,
      })
      if (cancelRes.error && /Could not find the function|does not exist/i.test(String(cancelRes.error.message || ''))) {
        const fallback = await (supabaseAdmin.from('vendas') as any)
          .update(updatePayload)
          .eq('id', vendaId)
          .eq('store_id', storeId)
          .eq('tenant_id', profile.tenant_id)
          .select()
          .single()
        data = fallback.data
        error = fallback.error
      } else {
        error = cancelRes.error
        if (!error) {
          const reloaded = await (supabaseAdmin.from('vendas') as any)
            .select()
            .eq('id', vendaId)
            .eq('store_id', storeId)
            .eq('tenant_id', profile.tenant_id)
            .single()
          data = reloaded.data
          error = reloaded.error
        }
      }
    }

    if (error) throw error

    // --- NOVO: GATILHO DE RANKING ---
    // Se cancelou, o cliente pode cair de nível. Se reabriu, pode subir.
    if (!isHistoricalImport && data && data.customer_id) {
      await atualizarRankingCliente(data.customer_id)
    }
    // --------------------------------

    if (newStatus === 'Fechada' && !isHistoricalImport) {
      // Calcula comissão nova
      await calcularERegistrarComissao(vendaId)
      await calcularComissaoMedico(vendaId)

      // Confirma reservas de estoque
      await confirmReservations(vendaId)

      // Registra saídas de estoque para itens não-reservados (armações, etc)
      if (user && profile) {
        await registrarSaidaVenda(vendaId, storeId, user.id, (profile as any).tenant_id)
      }
    } else if (newStatus === 'Cancelada' && !isHistoricalImport) {
      await cancelarComissao(vendaId)
      await cancelReservations(vendaId)

      await closeOpenServiceOrdersForVenda({
        vendaId,
        storeId,
        kind: 'cancelamento',
        reason: 'Venda cancelada pelo operador.',
        userId: user?.id,
      })

      // Estorna saídas de estoque
      if (user && profile) {
        await estornarSaidaVenda(vendaId, storeId, user.id, (profile as any).tenant_id, true)
      }
    }
    // ---------------------------

    revalidatePath(`/dashboard/loja/${storeId}/vendas`)
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`)
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`) // Cache Buster

    return {
      success: true,
      message: `Venda ${newStatus}!`,
      data,
      timestamp: Date.now()
    }

  } catch (error: any) {
    return { success: false, message: error.message, timestamp: Date.now() }
  }
}

// ================================================================
// 12. ACTION: ATUALIZAR DESCONTO DA VENDA
// ================================================================
const DescontoSchema = z.object({
  venda_id: z.coerce.number(),
  store_id: z.coerce.number(),
  valor_desconto: z.coerce.number().min(0, 'Desconto não pode ser negativo.'),
})

export type UpdateDescontoResult = {
  success: boolean
  message: string
  errors?: Record<string, string[]>
}

// --- HELPER: Rateio Inteligente (Inteiro) ---
function distributeDiscount(
  totalTarget: number,
  items: { id: number; valor_original_total: number; quantidade: number }[]
) {
  if (items.length === 0) return []

  const totalOriginal = items.reduce((acc, item) => acc + item.valor_original_total, 0)
  if (totalOriginal === 0) return items.map(i => ({ id: i.id, valor_total_item: 0, valor_unitario: 0 }))

  let currentSum = 0
  const distributed = items.map((item) => {
    // Peso do item no total original
    const weight = item.valor_original_total / totalOriginal
    // Valor alvo proporcional
    const rawTarget = totalTarget * weight
    // Arredonda para o inteiro mais próximo
    const roundedTarget = Math.round(rawTarget)

    currentSum += roundedTarget

    return {
      id: item.id,
      novo_total: roundedTarget,
      quantidade: item.quantidade
    }
  })

  // Ajuste de diferença (rounding error)
  let difference = totalTarget - currentSum

  if (difference !== 0) {
    // Encontra o item de maior valor para absorver a diferença
    // (Ordena por valor decrescente)
    distributed.sort((a, b) => b.novo_total - a.novo_total)

    // Aplica a diferença no primeiro (maior valor)
    distributed[0].novo_total += difference
  }

  // Calcula novos unitários e retorna
  return distributed.map(d => ({
    id: d.id,
    valor_total_item: d.novo_total,
    valor_unitario: d.novo_total / d.quantidade // Pode ter casas decimais aqui, o importante é o total bater
  }))
}

export async function updateVendaDesconto(
  prevState: UpdateDescontoResult,
  formData: FormData
): Promise<UpdateDescontoResult> {
  const supabase: any = createAdminClient() // Muda para AdminClient para ter permissão de update em tudo

  const validatedFields = DescontoSchema.safeParse({
    venda_id: formData.get('venda_id'),
    store_id: formData.get('store_id'),
    valor_desconto: formData.get('valor_desconto'),
  })

  if (!validatedFields.success) {
    return {
      success: false,
      message: 'Erro de validação.',
      errors: validatedFields.error.flatten().fieldErrors,
    }
  }

  const { venda_id, store_id, valor_desconto } = validatedFields.data

  try {
    // 1. Busca venda e itens atuais
    const { data: venda, error: vendaError } = await supabase
      .from('vendas')
      .select('valor_total')
      .eq('id', venda_id)
      .single()

    if (vendaError || !venda) throw new Error('Venda não encontrada.')

    const { data: itensRaw, error: itensError } = await supabase
      .from('venda_itens')
      .select('id, quantidade, valor_unitario, valor_total_item, detalhes_avulsos')
      .eq('venda_id', venda_id)

    if (itensError) throw new Error('Erro ao buscar itens.')
    if (!itensRaw) throw new Error('Itens não encontrados.')

    const itens = itensRaw as {
      id: number
      quantidade: number
      valor_unitario: number
      valor_total_item: number
      detalhes_avulsos: any
    }[]

    // 2. Calcula Rateio Inteligente
    // O "valor_original_total" deve ser (qtd * unitario_original) ou o valor_total_item ATUAL se não tivermos o histórico.
    // ASSUMINDO: O valor_total da venda é a soma dos itens SEM desconto ( bruto ).
    // Mas se já aplicamos desconto antes, o valor_total_item no banco já está reduzido? 
    // R: O sistema atual parece não guardar o "valor de tabela" separado.
    // SOLUÇÃO: Vamos recalcular o "Original" baseando-se que (Valor Total Venda + Desconto Anterior) = Bruto.
    // PORÉM, para simplificar e ser robusto: O usuário digita o desconto TOTAL sobre o valor BRUTO da venda.
    // O valor_total na tabela 'vendas' costuma ser o BRUTO. O 'valor_final' é o Líquido.
    // Vamos usar o valor_total (Bruto) da venda como base para validação.

    // Recalcula o total bruto real somando os itens (para garantir, caso o da venda esteja defasado)
    // Mas espere! Se a gente já rodou o rateio antes, os itens no banco já estão com preço menor?
    // SE o sistema ALTERA o valor do item no banco, perdemos a referência do preço original.
    // ISSO É UM PROBLEMA DO MODELO ATUAL (Sem tabela 'preco_tabela').
    // CONTORNO: Vamos assumir que o usuário está dando o desconto sobre o que está LÁ AGORA.
    // MAS O USUÁRIO DISSE: "Venda de 860. Desconto 60. Final 800."
    // Se ele mudar o desconto para 100, a venda é 860 -> 760.
    // Se a gente já salvou os itens como 800, e ele muda o desconto, ferrou.

    // CORREÇÃO CRÍTICA:
    // O 'valor_total' na tabela VENDAS deve ser mantido como o BRUTO (Soma dos preços de tabela/originais).
    // O 'valor_final' é que muda.
    // O 'venda_itens' tem 'valor_unitario' e 'valor_total_item'.
    // Se alterarmos 'venda_itens', o 'valor_total' da venda (que é soma dos itens) vai cair?
    // Se a trigger 'update_venda_financeiro' somar 'valor_total_item' para compor o 'valor_total' da venda,
    // então ao dar desconto, o 'valor_total' da venda CAI também. Isso faz o desconto virar "Preço".

    // VERIFICANDO A TRIGGER (Mentalmente ou via suposição segura):
    // Se 'valor_total' cai, o desconto vira zero na próxima iteração?
    // NÃO. O campo 'valor_desconto' fica na venda.

    // ESTRATÉGIA SEGURA (Rateio DESTRUTIVO mas REVERSÍVEL SE TIVERMOS TOTAL):
    // Se não temos coluna "valor_tabela" nos itens, o rateio destrói o preço original.
    // Se o usuário remover o desconto (zerar), como voltamos ao preço original?
    // NÃO VOLTAMOS se não tiver salvo.
    // PERGUNTA DO USUÁRIO: "Possível fazer o rateio...?" -> SIM.
    // CONTEXTO: Ele quer que o relatório de produtos bata.
    // Se ele tirar o desconto, ele teria que reajustar o preço na mão ou cancelar e refazer?
    // DADO QUE o usuário aprovou "Rateio", ele aceita que o valor do item MUDARÁ.
    // PARA EVITAR PERDAS IRREVERSÍVEIS IMEDIATAS:
    // O ideal seria calcular o rateio SEMPRE sobre o (Valor Atual + Desconto Velho).
    // Mas se o desconto velho já foi diluído, não sabemos quanto era de cada item.
    // TENTATIVA DE RECUPERAÇÃO:
    // Se todos itens sofreram redução uniforme, a proporção se mantém.
    // Então: (Item Atual / Total Atual) * (Total Atual + Desconto Novo(??) não, Desconto Diferença).

    // LÓGICA FINAL ADOTADA:
    // 1. Calculamos o valor LÍQUIDO DESEJADO da venda: (Venda.valor_total_BRUTO - NovoDesconto).
    //    Mas espere, se Venda.valor_total já caiu por causa de descontos anteriores (devido a trigger), 
    //    então Venda.valor_total É o líquido atual.
    //    Isso seria confuso: "Desconto de 60" num total de "800"?

    //    SE A TRIGGER ATUALIZA O TOTAL DA VENDA COM A SOMA DOS ITENS:
    //    Então quando salvarmos os itens reduzidos, o 'valor_total' da venda vai cair para 800.
    //    E o 'valor_desconto' vai ficar 60.
    //    O 'valor_final' será 800 - 60 = 740? NÃO!
    //    Isso duplicaria o desconto.

    //    SOLUÇÃO: O campo 'valor_desconto' na venda deve ser APENAS INFORMATIVO/MEMORIAL se fizermos rateio nos itens.
    //    OU
    //    Ao fazer rateio, o 'valor_total' da venda cai, e devemos ZERAR o 'valor_desconto' real para não duplicar,
    //    mas talvez guardar em 'obs' ou outro campo?
    //    OU
    //    O sistema deve considerar 'valor_total' como SOMA DOS ITENS (que agora são 800).
    //    E 'valor_final' = 'valor_total' (800) - 'valor_desconto' (0).

    //    VAMOS ASSUMIR O SEGUINTE COMPORTAMENTO PARA ATENDER O USUÁRIO:
    //    O usuário digita "60,00" no campo de desconto.
    //    Nós pegamos os itens atuais (soma 860).
    //    Calculamos meta 800.
    //    Atualizamos itens para somar 800.
    //    Atualizamos a venda: valor_desconto = 60 (apenas visual?), valor_total = 800 (pela soma).
    //    SE o sistema subtrair desconto de novo, vira 740.
    //    ENTÃO: Se fizermos rateio nos itens, o 'valor_desconto' funcional da venda deve ser ZERO ou 
    //    a lógica de 'valor_final' deve mudar.

    //    COMO O USUÁRIO PEDIU "RATEIO PARA RELATÓRIO BATER":
    //    Ele quer que o item na tabela custe menos.
    //    Então, tecnicamente, estamos dando um "Desconto no Item".
    //    Se alterarmos o item, a venda reflete isso.
    //    Para o usuário não ficar confuso vendo "Desconto: R$ 0,00" lá em cima depois de ter digitado 60:
    //    Vamos salvar os itens reduzidos E manter o 'valor_desconto' como REGISTRO VISUAL mas não matemático?
    //    Isso exige mudar a trigger ou a lógica de cálculo do 'valor_final'.

    //    SUPOSIÇÃO MAIS SEGURA (MENOR RISCO DE BUG):
    //    O 'valor_desconto' hoje é matemático. (Total - Desconto = Final).
    //    Se mudarmos os itens, o Total cai. 
    //    Se mantivermos o Desconto, o Final cai duplamente.
    //    Então, se aplicarmos rateio, devemos ZERAR o campo 'valor_desconto' da venda e instruir o usuário?
    //    Melhor: Vamos salvar o desconto no campo 'valor_desconto' MAS
    //    na verdade, se o usuário quer rateio, ele está mudando o PREÇO PRATICADO.

    //    DECISÃO DE IMPLEMENTAÇÃO:
    //    Ao aplicar o desconto (ex: 60,00), vamos:
    //    1. Calcular o novo total líquido (SomaAtual - 60).
    //    2. Ratear esse líquido nos itens.
    //    3. Atualizar os itens.
    //    4. ZERAR o 'valor_desconto' na tabela Vendas (pois o desconto já foi incorporado no preço).
    //    5. O usuário verá o total da venda diminuir (de 860 para 800).
    //    6. O campo de desconto voltará a zero ou mostrará o que foi aplicado?
    //    Se voltar a zero, o usuário pode achar que não aplicou.
    //    Mas se o total mudou de 860 para 800, está claro.

    //    Vou seguir por este caminho: Rateio real, alteração de preço, zera desconto explícito.
    //    É o único jeito da "Soma dos Produtos" bater com o "Caixa" e não duplicar desconto.

    // 1. Calcula Total Original (Baseado no Metadata) para manter a base fixa
    let totalOriginal = 0
    const itemsWithOriginal = itens.map((item) => {
      const detalhes = (item.detalhes_avulsos as any) || {}
      let originalPrice = detalhes.original_price

      // Migration: Se não tem original, assume o atual (unitario) como original
      if (originalPrice === undefined || originalPrice === null) {
        originalPrice = item.valor_unitario
      }

      const originalTotalItem = originalPrice * item.quantidade
      totalOriginal += originalTotalItem

      return {
        ...item,
        originalPrice,
        originalTotalItem,
        detalhes,
      }
    })

    // Se o desconto for maior que o total original, erro.
    if (valor_desconto >= totalOriginal) {
      throw new Error(
        `Desconto (R$ ${valor_desconto}) não pode ser maior ou igual ao subtotal original (R$ ${totalOriginal}).`
      )
    }

    const totalLiquidoAlvo = totalOriginal - valor_desconto

    // 2. Distribui (Usando o TOTAL ORIGINAL do item como peso)
    const itemsForDistribution = itemsWithOriginal.map((i) => ({
      id: i.id,
      valor_original_total: i.originalTotalItem,
      quantidade: i.quantidade,
    }))

    const distribuicao = distributeDiscount(totalLiquidoAlvo, itemsForDistribution)

    // 3. Atualiza Itens no Banco
    await Promise.all(
      distribuicao.map((d) => {
        const originalItem = itemsWithOriginal.find((i) => i.id === d.id)!

        // Garante que o metadata tenha o original_price salvo
        const newDetalhes = {
          ...originalItem.detalhes,
          original_price: originalItem.originalPrice,
        }

        return supabase
          .from('venda_itens')
          .update({
            valor_total_item: d.valor_total_item,
            valor_unitario: d.valor_unitario,
            detalhes_avulsos: newDetalhes,
          })
          .eq('id', d.id)
      })
    )

    // 4. Atualiza Venda (Zera desconto explícito, pois já foi aplicado nos itens)
    // Mantemos o valor_desconto como 0 para não duplicar.
    // O 'valor_total' da venda será atualizado pela trigger 'update_venda_financeiro' ou podemos forçar.
    // Vamos chamar o RPC padrão para garantir sincronia.

    const { error: rpcError } = await supabase.rpc('update_venda_financeiro', {
      p_venda_id: venda_id,
    })

    if (rpcError) throw new Error(`Erro RPC: ${rpcError.message}`)

    // Adicionalmente, garantimos que valor_desconto seja 0 na venda
    const { error: zeroError } = await supabase
      .from('vendas')
      .update({ valor_desconto: 0 }) // ZERA O DESCONTO EXPLÍCITO
      .eq('id', venda_id)

    if (zeroError) throw zeroError

    const { error: finalRpcError } = await supabase.rpc('update_venda_financeiro', {
      p_venda_id: venda_id,
    })

    if (finalRpcError) throw new Error(`Erro RPC: ${finalRpcError.message}`)

    await calcularERegistrarComissao(venda_id)

    revalidatePath(`/dashboard/loja/${store_id}/vendas`)
    revalidatePath(`/dashboard/loja/${store_id}/vendas/${venda_id}`)
    revalidatePath(`/dashboard/loja/${store_id}/financeiro/comissoes`)

    return { success: true, message: 'Desconto aplicado e rateado nos itens!' }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ==============================================================================
// 13. ACTION: CRIAR FINANCIAMENTO DE LOJA (FINAL: SEGURA + ADMIN MODE)
// ==============================================================================
export async function saveFinanciamentoLoja(...args: any[]) {
  // 1. Normalização de dados (Suporta chamada via Form ou Objeto JS)
  let data: any = args[1] || args[0];
  if (data instanceof FormData) data = Object.fromEntries(data);

  const { venda_id, valor_total, qtd_parcelas, data_primeiro_vencimento, customer_id, employee_id, obs } = data || {};

  if (!venda_id || !qtd_parcelas) {
    return { success: false, message: 'Erro: Dados incompletos.' };
  }

  // 2. Autenticação
  const supabaseAuth = createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) return { success: false, message: 'Sessão expirada.' };

  // 3. Verificação de Perfil e Segurança
  const profile = await getProfileByAdmin(user.id) as any;
  if (!profile) return { success: false, message: 'Perfil não encontrado.' };

  // 4. Inicia Modo Admin (Para evitar Loop RLS)
  const supabaseAdmin = createAdminClient();

  // 5. Busca dados da Venda para validar Loja
  const { data: vendaReal, error: erroVenda } = await (supabaseAdmin
    .from('vendas') as any)
    .select('id, tenant_id, store_id, valor_final, valor_total, is_historical_import')
    .eq('id', venda_id)
    .single();

  if (vendaReal?.store_id && !(await isStoreModuleEnabledForStore(vendaReal.store_id, 'installments'))) {
    return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' };
  }

  if (erroVenda || !vendaReal) return { success: false, message: 'Venda não encontrada.' };

  // --- TRAVA DE SEGURANÃ‡A ---
  // Se não for Admin, só pode mexer se a loja do usuário for igual Ã  da venda
  if (profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && profile.store_id !== vendaReal.store_id)) {
    return { success: false, message: 'Acesso Negado: Loja inválida.' };
  }

  // 6. Verificar duplicidade
  const { data: existente } = await (supabaseAdmin
    .from('financiamento_loja') as any)
    .select('id')
    .eq('venda_id', venda_id)
    .single();

  if (existente) return { success: false, message: 'Já existe um carnê ativo.' };

  // 7. Criar Capa
  const { data: capa, error: erroCapa } = await (supabaseAdmin
    .from('financiamento_loja') as any)
    .insert({
      tenant_id: vendaReal.tenant_id,
      store_id: vendaReal.store_id,
      venda_id: venda_id,
      customer_id: customer_id,
      employee_id: employee_id,
      valor_total_financiado: valor_total,
      quantidade_parcelas: Number(qtd_parcelas),
      data_inicio: data_primeiro_vencimento,
      obs: obs || '',
      created_by_user_id: user.id
    })
    .select()
    .single();

  if (erroCapa) return { success: false, message: `Erro ao criar contrato: ${erroCapa.message}` };

  const capaCriada: any = capa;
  const desfazerCarneCriado = async () => {
    await (supabaseAdmin.from('financiamento_parcelas') as any)
      .delete()
      .eq('financiamento_id', capaCriada.id);
    await (supabaseAdmin.from('financiamento_loja') as any)
      .delete()
      .eq('id', capaCriada.id);
  };

  // 8. Gerar Parcelas
  // NOVO: Se parcelas_customizadas foi enviado, usa os valores editados pelo usuário
  const parcelasCustomizadas = data.parcelas_customizadas; // Array com { numero_parcela, data_vencimento, valor_parcela }

  const parcelas = [];

  if (parcelasCustomizadas && Array.isArray(parcelasCustomizadas) && parcelasCustomizadas.length > 0) {
    // Usa as parcelas customizadas (editadas manualmente pelo usuário)
    for (const pc of parcelasCustomizadas) {
      parcelas.push({
        tenant_id: vendaReal.tenant_id,
        store_id: vendaReal.store_id,
        financiamento_id: capaCriada.id,
        customer_id: customer_id,
        numero_parcela: pc.numero_parcela,
        data_vencimento: pc.data_vencimento,
        valor_parcela: Number(pc.valor_parcela),
        valor_pago: 0,
        status: 'Pendente'
      });
    }
  } else {
    // Fallback: Calcula automaticamente (comportamento antigo)
    const valorParcela = Number((Number(valor_total) / Number(qtd_parcelas)).toFixed(2));
    const diferenca = Number((Number(valor_total) - (valorParcela * Number(qtd_parcelas))).toFixed(2));
    const dataBase = new Date(data_primeiro_vencimento);

    for (let i = 1; i <= Number(qtd_parcelas); i++) {
      const valorReal = i === 1 ? valorParcela + diferenca : valorParcela;
      const vencimento = new Date(dataBase);
      if (i > 1) vencimento.setMonth(vencimento.getMonth() + (i - 1));

      parcelas.push({
        tenant_id: vendaReal.tenant_id,
        store_id: vendaReal.store_id,
        financiamento_id: capaCriada.id,
        customer_id: customer_id,
        numero_parcela: i,
        data_vencimento: vencimento.toISOString().split('T')[0],
        valor_parcela: valorReal,
        valor_pago: 0,
        status: 'Pendente'
      });
    }
  }

  const { error: erroParcelas } = await (supabaseAdmin.from('financiamento_parcelas') as any).insert(parcelas);

  if (erroParcelas) {
    await desfazerCarneCriado();
    return { success: false, message: `Erro ao gerar parcelas: ${erroParcelas.message}` };
  }

  // 9. Atualizar Venda
  const { data: pagamentosExistentes } = await (supabaseAdmin.from('pagamentos') as any)
    .select('valor_pago')
    .eq('venda_id', venda_id)
    .is('parcela_id', null);

  const totalJaPagoNoCaixa = pagamentosExistentes?.reduce((acc: number, p: any) => acc + Number(p.valor_pago), 0) || 0;
  const valorTotalVenda = Number(vendaReal.valor_final || vendaReal.valor_total);
  const isHistoricalImport = vendaReal.is_historical_import === true;
  const totalCoberto = totalJaPagoNoCaixa + Number(valor_total);

  // Na venda historica, o valor do carnÃª e exatamente o saldo trazido em
  // aberto. A diferenca para a venda original e entrada anterior e nao deve
  // virar pagamento nem movimentar o caixa atual.
  let novoValorRestante = isHistoricalImport
    ? Number(valor_total)
    : valorTotalVenda - totalCoberto;
  novoValorRestante = Math.round(novoValorRestante * 100) / 100;
  const novoStatus = isHistoricalImport ? 'Fechada' : (novoValorRestante <= 0 ? 'Fechada' : 'Em Aberto');

  const { error: erroUpdate } = await (supabaseAdmin.from('vendas') as any)
    .update({
      financiamento_id: capaCriada.id,
      valor_restante: novoValorRestante,
      ...(isHistoricalImport
        ? { status: 'Fechada' }
        : novoStatus === 'Em Aberto'
          ? { status: 'Em Aberto', data_fechamento: null }
          : {})
    })
    .eq('id', venda_id);

  if (erroUpdate) {
    await desfazerCarneCriado();
    return { success: false, message: `Erro ao atualizar venda: ${erroUpdate.message}` };
  }

  if (novoStatus === 'Fechada' && !isHistoricalImport) {
    // Usa a mesma rotina do botão "Finalizar Venda": comissão, reservas,
    // estoque, ranking e demais efeitos operacionais ficam consistentes.
    const fechamento = await updateVendaStatus(
      venda_id,
      vendaReal.store_id,
      'Fechada',
      employee_id
    )
    if (!fechamento.success) {
      return { success: false, message: fechamento.message || 'Não foi possível finalizar a venda após gerar o carnê.' }
    }
  } else if (!isHistoricalImport) {
    await calcularERegistrarComissao(venda_id);
    await calcularComissaoMedico(venda_id);
  }

  revalidatePath(`/vendas/${venda_id}`);
  revalidatePath(`/dashboard/loja/${vendaReal.store_id}/financeiro/comissoes`);
  return { success: true, message: 'Carnê gerado com sucesso!', data: { id: capaCriada.id } };
}

export async function getFinanciamentoById(id: number) {
  const { db: supabase } = await operationalAccess({table: 'financiamento_loja', id});
  const { data, error } = await supabase
    .from('financiamento_loja')
    .select(`
      *,
      financiamento_parcelas (*),
      customers (*),
      store:stores (*, pix_key, pix_city)
    `)
    .eq('id', id)
    .single();

  if (error) return null;
  return data;
}


// ================================================================
// 14. ACTION: LISTAR VENDAS (COM FILTROS: PENDÃŠNCIAS OU PERÃODO)
// ================================================================
export type SalesFilterOptions = {
  mode?: 'pendencias' | 'historico'
  startDate?: string
  endDate?: string
  search?: string
}

export async function getSalesList(storeId: number, options?: SalesFilterOptions) {
  const supabaseAdmin = createAdminClient({ noStore: true })

  const mode = options?.mode || 'pendencias'
  const term = options?.search?.trim()
  const search = term?.replace(/^#\s*(?=\d+$)/, '')
  const saleNumber = mode === 'historico' && search && /^\d+$/.test(search) ? search : null

  try {
    // 1. Buscar IDs de clientes que batem com a busca e OSs antes do loop paginado
    let searchConditions: string[] | null = null
    if (search) {
      const isNumeric = /^\d+$/.test(search)
      
      const { data: customersData } = await supabaseAdmin
        .from('customers')
        .select('id')
        .eq('store_id', storeId)
        .ilike('receivable_search_name', `%${customerSearchName(search) || search}%`)
      
      const customerIds = customersData?.map((c: any) => c.id) || []

      let osQuery = supabaseAdmin
        .from('service_orders')
        .select('venda_id')
        .eq('store_id', storeId)
      
      if (isNumeric) {
        osQuery = osQuery.or(`id.eq.${search},protocolo_fisico.ilike.%${search}%`)
      } else {
        osQuery = osQuery.ilike('protocolo_fisico', `%${search}%`)
      }

      const { data: osData } = await osQuery
      const vendaIdsFromOS = osData?.map((os: any) => os.venda_id).filter((id: any) => id != null) || []

      const conditions: string[] = []
      
      if (isNumeric) {
        conditions.push(`id.eq.${search}`)
        if (saleNumber) {
          conditions.push(`and(import_source_system.eq.ssotica,import_source_record_key.eq.${saleNumber})`)
        }
      }
      
      if (customerIds.length > 0) {
        conditions.push(`customer_id.in.(${customerIds.join(',')})`)
      }
      
      if (vendaIdsFromOS.length > 0) {
        const uniqueVendaIds = Array.from(new Set(vendaIdsFromOS))
        conditions.push(`id.in.(${uniqueVendaIds.join(',')})`)
      }

      if (conditions.length === 0) {
        return { success: true, data: [] }
      }

      searchConditions = conditions
    }

    const buildQuery = () => {
      let query = supabaseAdmin
        .from('vendas')
        .select(`
          *,
          customers ( full_name ),
          service_orders ( id, protocolo_fisico )
        `)
        .eq('store_id', storeId)

      if (searchConditions) {
        query = query.or(searchConditions.join(','))
      }

      if (mode === 'pendencias') {
        // MODO PENDÊNCIAS: Traz tudo que está aberto, ignorando data (Prioridade Total)
        query = query
          .eq('status', 'Em Aberto')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
      } else {
        // MODO HISTÓRICO: Traz tudo (Aberto, Fechada, Cancelada, Devolvida) dentro do prazo
        if (!search && options?.startDate) {
          const start = `${options.startDate}T00:00:00`
          query = query.gte('created_at', start)
        }
        if (!search && options?.endDate) {
          const end = `${options.endDate}T23:59:59`
          query = query.lte('created_at', end)
        }
        query = query
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
      }

      return query
    }

    const PAGE_SIZE = 1000
    const MAX_PAGES = 10
    const allRows: any[] = []

    for (let page = 0; page < MAX_PAGES; page++) {
      const from = page * PAGE_SIZE
      const to = from + PAGE_SIZE - 1
      const { data: chunk, error } = await buildQuery().range(from, to)
      if (error) throw error
      if (!chunk || chunk.length === 0) break
      allRows.push(...chunk)
      if (chunk.length < PAGE_SIZE) break
    }

    if (saleNumber && allRows.length > 0) {
      const exactMatch = (sale: { id: number; import_source_system: string | null; import_source_record_key: string | null }) =>
        String(sale.id) === saleNumber ||
        (sale.import_source_system === 'ssotica' && sale.import_source_record_key === saleNumber)
      allRows.sort((a, b) => Number(exactMatch(b)) - Number(exactMatch(a)))
    }

    return { success: true, data: allRows }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ================================================================
// 15. ACTION: BUSCA UNIFICADA DE PRODUTOS (ATUALIZADO)
// ================================================================
export type ProductSearchResult = {
  id: number
  tipo: 'Lente' | 'Armacao' | 'Tratamento' | 'Servico' | 'Outro' | 'Solar'
  descricao: string
  marca?: string
  detalhes: string
  preco_venda: number
  estoque?: number
}

export type SearchProductResult = {
  success: boolean
  message?: string
  data?: ProductSearchResult[]
}

const quickProductSchema = z.object({
  tipo: z.enum(['Armacao', 'Solar', 'Lente', 'Tratamento', 'Outro', 'Servico']),
  nome: z.string().trim().min(2, 'Informe o nome ou modelo.').max(150),
  marca: z.string().trim().max(80).default(''),
  codigo: z.string().trim().max(80).default(''),
  preco: z.string().regex(/^\d{1,8}([.,]\d{1,2})?$/, 'Informe o preço com até duas casas decimais.')
    .transform(value => Number(value.replace(',', '.'))),
})

export async function createSaleProduct(storeId: number, saleId: number, form: FormData):
  Promise<{ product: ProductSearchResult } | { error: string }> {
  const parsed = quickProductSchema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const { tipo, nome, marca, preco, codigo } = parsed.data
  const frame = tipo === 'Armacao' || tipo === 'Solar'
  if (frame && marca.length < 2) return { error: 'Informe a marca.' }
  const { db, tenantId } = await operationalAccess({ storeId })
  const { data: sale } = await db.from('vendas').select('id')
    .eq('id', saleId).eq('store_id', storeId).eq('tenant_id', tenantId).eq('status', 'Em Aberto').maybeSingle()
  if (!sale) return { error: 'Confira se a venda está aberta nesta loja.' }

  const stock = frame || tipo === 'Outro'
  const barcode = codigo || (stock ? await generateSmartBarcode(storeId, null) : null)
  if (barcode) {
    const check = await db.from('products').select('id').eq('store_id', storeId).eq('codigo_barras', barcode).limit(1)
    if (check.error) return { error: 'Não foi possível conferir o código.' }
    if (check.data?.length) return { error: 'Código já cadastrado. Busque o produto pelo código.' }
  }
  const categories = { Armacao: 'Armação', Solar: 'Solar', Lente: 'Lente Oftálmica',
    Tratamento: 'Tratamento de Lente', Outro: 'Outros', Servico: 'Serviço' }
  const { data, error } = await (db.from('products') as any).insert({
    store_id: storeId, tenant_id: tenantId, nome: frame ? `${marca} ${nome}` : nome,
    tipo_produto: tipo, categoria: categories[tipo], marca: marca || null, preco_venda: preco,
    codigo_barras: barcode, detalhes: frame ? { modelo: nome } : {},
    estoque_atual: 0, gerencia_estoque: stock, tem_grade: false,
  }).select('id,nome,preco_venda').single()
  if (error || !data) return { error: 'Não foi possível cadastrar. Confira os dados e o código do produto.' }
  revalidatePath(`/dashboard/loja/${storeId}/cadastros`)
  return { product: { id: data.id, tipo, descricao: data.nome, marca, preco_venda: data.preco_venda, detalhes: '' } }
}

// ATUALIZAÃ‡ÃƒO: Adicionado 'Todos' na assinatura para permitir busca global
export async function searchProductCatalog(
  query: string,
  storeId: number,
  type: 'Lente' | 'Armacao' | 'Tratamento' | 'Servico' | 'Outro' | 'Solar' | 'Todos'
): Promise<SearchProductResult> {

  const supabaseAdmin = createAdminClient()
  let results: ProductSearchResult[] = []

  try {
    let q = supabaseAdmin
      .from('products')
      .select('*')
      .eq('store_id', storeId)

    // ATUALIZAÃ‡ÃƒO: Se for 'Todos', não filtra por tipo no banco
    if (type !== 'Todos') {
      let dbType = type
      if (type === 'Armacao') dbType = 'Armacao'
      if (type === 'Lente') dbType = 'Lente'
      if (type === 'Tratamento') dbType = 'Tratamento'
      if (type === 'Servico') dbType = 'Servico'
      if (type === 'Outro') dbType = 'Outro'
      if (type === 'Solar') dbType = 'Solar'

      q = q.eq('tipo_produto', dbType)
    }

    // Aplica a busca por texto (Multi-termo + Marca)
    const terms = query.split(/\s+/).filter(t => t.length > 0);

    terms.forEach(term => {
      // Para cada termo digitado, ele deve aparecer em pelo menos UM dos campos
      // Adicionamos 'marca', 'referencia' e campos JSON ('modelo' e 'cor') na busca
      q = q.or(`nome.ilike.%${term}%,codigo_barras.ilike.%${term}%,referencia.ilike.%${term}%,marca.ilike.%${term}%,detalhes->>modelo.ilike.%${term}%,detalhes->>cor.ilike.%${term}%`)
    });

    q = q.order('nome').limit(50)

    const { data } = await q

    if (data) {
      results = data.map((p: any) => {
        const d = p.detalhes || {}
        let detalhesStr = ''

        // ATUALIZAÇÃO: Mapeia o tipo do banco de volta para o tipo do Front
        let tipoFront: ProductSearchResult['tipo'] = 'Outro'
        if (p.tipo_produto === 'Lente') tipoFront = 'Lente'
        else if (p.tipo_produto === 'Armacao') tipoFront = 'Armacao'
        else if (p.tipo_produto === 'Receituario') tipoFront = 'Armacao' // Legacy support
        else if (p.tipo_produto === 'Solar') tipoFront = 'Solar'
        else if (p.tipo_produto === 'Tratamento') tipoFront = 'Tratamento'
        else if (p.tipo_produto === 'Servico') tipoFront = 'Servico'

        if (tipoFront === 'Lente') detalhesStr = `${p.marca || ''} ${d.material || ''}`
        if (tipoFront === 'Armacao') detalhesStr = `Ref: ${p.referencia || '-'} | Cor: ${d.cor || '-'}`
        if (tipoFront === 'Solar') detalhesStr = `Solar | Ref: ${p.referencia || '-'} | Cor: ${d.cor || '-'}`
        if (tipoFront === 'Tratamento') detalhesStr = d.descricao || ''

        return {
          id: p.id,
          tipo: tipoFront,
          descricao: p.nome,
          marca: p.marca,
          detalhes: detalhesStr,
          preco_venda: p.preco_venda,
          estoque: p.estoque_atual
        }
      })

      // Ordenação: Produtos com estoque > 0 primeiro.
      results.sort((a, b) => {
        const temEstoqueA = (a.estoque || 0) > 0;
        const temEstoqueB = (b.estoque || 0) > 0;
        if (temEstoqueA && !temEstoqueB) return -1;
        if (!temEstoqueA && temEstoqueB) return 1;
        return 0; // Mantém a ordenação original (por nome) entre itens do mesmo status de estoque
      })
    }

    return { success: true, data: results }

  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ... (Mantenha o restante do arquivo inalterado)

// ================================================================
// 16. ACTION: BUSCA EXPRESS (CORRIGIDO COM 'ANY')
// ================================================================
export type ProdutoExpressResult = {
  id: number
  tipo_origem: 'produtos_gerais' | 'armacoes'
  descricao: string
  preco: number
  estoque: number
  codigo_barras: string | null
  tem_grade?: boolean
}

export async function buscarProdutoExpress(query: string, storeId: number) {
  const supabaseAdmin = createAdminClient()
  const termo = query.trim()
  const resultados: ProdutoExpressResult[] = []

  if (!termo) return []

  try {
    let queryBuilder = supabaseAdmin
      .from('products')
      .select('*, tem_grade')
      .eq('store_id', storeId)

    // Lógica de busca refinada: quebra em palavras para busca AND
    const terms = termo.split(/\s+/).filter(t => t.length > 0)

    if (terms.length > 0) {
      terms.forEach(t => {
        // PostgREST exige aspas para valores com espaços ou caracteres especiais dentro do .or()
        // O Supabase escapa automaticamente se usarmos filtros separados, mas no .or() é manual.
        // Usamos ilike em vários campos por termo (Lógica: (Campo1 ~ t OR Campo2 ~ t) AND (Campo1 ~ t2 OR ...))
        const escaped = `"%${t}%"`
        const eqEscaped = `"${t}"`
        queryBuilder = queryBuilder.or(`codigo_barras.eq.${eqEscaped},nome.ilike.${escaped},marca.ilike.${escaped},referencia.ilike.${escaped},detalhes->>modelo.ilike.${escaped},detalhes->>cor.ilike.${escaped}`)
      })
    }

    const { data, error } = await queryBuilder.limit(15)

    if (error) {
      console.error("❌ [SUPABASE SEARCH ERROR]:", error.message, error.details)
      return []
    }

    data?.forEach((p: any) => {
      resultados.push({
        id: p.id,
        tipo_origem: p.tipo_produto === 'Armacao' ? 'armacoes' : 'produtos_gerais',
        descricao: p.nome,
        preco: p.preco_venda,
        estoque: p.estoque_atual,
        codigo_barras: p.codigo_barras,
        tem_grade: p.tem_grade
      })
    })

    return resultados

  } catch (e: any) {
    console.error("🔥 [CRITICAL SEARCH EXCEPTION]:", e.message)
    return []
  }
}

// ================================================================
// 17. ACTION: ATUALIZAR VENDEDOR DA VENDA
// ================================================================
export async function updateVendaEmployee(
  vendaId: number,
  storeId: number,
  employeeId: number | null
) {
  const supabaseAdmin = createAdminClient()
  try {
    // CORREÃ‡ÃƒO: Adicionado (as any) para destravar o update
    const { error } = await (supabaseAdmin.from('vendas') as any)
      .update({ employee_id: employeeId })
      .eq('id', vendaId)
      .eq('store_id', storeId)

    if (error) throw error

    revalidatePath(`/dashboard/loja/${storeId}/pdv-express`)
    return { success: true, message: 'Vendedor atualizado.' }
  } catch (e: any) {
    return { success: false, message: e.message }
  }
}
// ================================================================
// 18. ACTION: RECEBER PARCELA (VERSÃO SEGURA E REVISADA)
// ================================================================

// --- 1. MANTENHA O SCHEMA IGUAL ---
const ReceberParcelaSchema = z.object({
  parcela_id: z.coerce.number(),
  venda_id: z.coerce.number(),
  store_id: z.coerce.number(),
  employee_id: z.coerce.number(),
  idempotency_key: z.string().uuid().optional(),
  valor_pago_total: z.coerce.number().min(0.01),
  valor_juros: z.coerce.number().default(0),
  forma_pagamento: z.string().min(1),
  recebimentos: z.array(z.object({
    forma_pagamento: z.string().min(1),
    valor: z.coerce.number().min(0.01),
  })).min(1).optional(),
  data_pagamento: z.string(),
  estrategia: z.enum(['quitacao_total', 'baixa_parcial', 'somar_proxima']).default('quitacao_total'),
})

// --- 2. NOVA FUNÇÃO DE SEGURANÇA (Adicione isso antes da função principal) ---
// Essa função impede que 207.00 vire 20700
function parseMoneySeguro(val: string | null) {
  if (!val) return 0
  // Se tem vírgula, é formato Brasileiro (ex: 200,50 ou 1.000,00) -> Remove ponto, troca vírgula.
  if (val.includes(',')) {
    return parseFloat(val.replace(/\./g, '').replace(',', '.'))
  }
  // Se NÃO tem vírgula, é formato Input/Americano (ex: 207.00) -> Aceita direto.
  // O seu código antigo removia o ponto aqui, causando o erro.
  return parseFloat(val)
}

async function quitarParcelasZeradasPendentes(financiamentoId: number, dataPagamento: string) {
  const supabaseAdmin = createAdminClient()
  const dataPagamentoIso = new Date(`${dataPagamento}T12:00:00Z`).toISOString()

  const { error } = await (supabaseAdmin.from('financiamento_parcelas') as any)
    .update({
      status: 'Pago',
      data_pagamento: dataPagamentoIso,
      valor_parcela: 0
    })
    .eq('financiamento_id', financiamentoId)
    .eq('status', 'Pendente')
    .lte('valor_parcela', 0.01)

  if (error) throw new Error(`Erro ao quitar parcelas zeradas: ${error.message}`)
}

// O saldo de uma venda historica nao e recalculado pelos itens ou pelos
// pagamentos antigos: ele e a soma das parcelas que ainda podem ser cobradas.
async function sincronizarSaldoVendaHistorica(financiamentoId: number) {
  const supabaseAdmin = createAdminClient()

  const { data: financiamento, error: financiamentoError } = await (supabaseAdmin
    .from('financiamento_loja') as any)
    .select('venda_id')
    .eq('id', financiamentoId)
    .maybeSingle()

  if (financiamentoError) {
    throw new Error(`Erro ao localizar o carnÃª para atualizar saldo: ${financiamentoError.message}`)
  }
  if (!financiamento?.venda_id) return

  const { data: venda, error: vendaError } = await (supabaseAdmin.from('vendas') as any)
    .select('is_historical_import')
    .eq('id', financiamento.venda_id)
    .maybeSingle()

  if (vendaError) {
    throw new Error(`Erro ao localizar venda para atualizar saldo: ${vendaError.message}`)
  }
  if (venda?.is_historical_import !== true) return

  const { data: parcelas, error: parcelasError } = await (supabaseAdmin
    .from('financiamento_parcelas') as any)
    .select('status, data_pagamento, valor_parcela, valor_pago, valor_transferido_entrada, valor_transferido_saida')
    .eq('financiamento_id', financiamentoId)

  if (parcelasError) {
    throw new Error(`Erro ao recalcular saldo historico: ${parcelasError.message}`)
  }

  const saldoAberto = (parcelas || []).reduce((total: number, parcela: any) => {
    return total + getInstallmentOutstanding(parcela)
  }, 0)

  const { error: updateError } = await (supabaseAdmin.from('vendas') as any)
    .update({ valor_restante: Number(saldoAberto.toFixed(2)), status: 'Fechada' })
    .eq('id', financiamento.venda_id)

  if (updateError) {
    throw new Error(`Erro ao salvar saldo historico: ${updateError.message}`)
  }
}

export async function receberParcela(prevState: any, formData: FormData) {
  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return { success: false, message: 'Usuario nao autenticado.' }

  const profile = await getProfileByAdmin(user.id) as any
  if (!profile?.tenant_id) return { success: false, message: 'Perfil nao encontrado.' }

  const valorPagoTotal = parseMoneySeguro(formData.get('valor_pago_total') as string)
  const valorJuros = parseMoneySeguro(formData.get('valor_juros') as string)
  const inputData = {
    parcela_id: formData.get('parcela_id'),
    venda_id: formData.get('venda_id'),
    store_id: formData.get('store_id'),
    employee_id: formData.get('employee_id'),
    idempotency_key: formData.get('idempotency_key') || undefined,
    valor_pago_total: valorPagoTotal,
    valor_juros: valorJuros,
    forma_pagamento: formData.get('forma_pagamento'),
    data_pagamento: formData.get('data_pagamento'),
    estrategia: formData.get('estrategia'),
    recebimentos: (() => {
      const raw = formData.get('recebimentos')
      if (!raw || typeof raw !== 'string') return undefined
      try { return JSON.parse(raw) } catch { return undefined }
    })(),
  }

  const validated = ReceberParcelaSchema.safeParse(inputData)
  if (!validated.success) return { success: false, message: 'Dados invalidos.' }
  const data = validated.data
  if (!(await isStoreModuleEnabledForStore(data.store_id, 'installments'))) {
    return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
  }
  if (profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && Number(profile.store_id) !== data.store_id)) {
    return { success: false, message: 'Acesso negado para esta loja.' }
  }

  const recebimentos = data.recebimentos || [{ forma_pagamento: data.forma_pagamento, valor: data.valor_pago_total }]
  if (recebimentos.some((r) => r.forma_pagamento === BONUSCRED_PAYMENT_METHOD) && !isBonusCredEnabledForStore(data.store_id)) {
    return { success: false, message: 'Forma de pagamento indisponível para esta loja.' }
  }
  const idempotencyKey = data.idempotency_key || randomUUID()
  const totalRecebimentos = recebimentos.reduce((total, recebimento) => total + recebimento.valor, 0)
  if (Math.abs(totalRecebimentos - data.valor_pago_total) > 0.01) {
    return { success: false, message: 'A soma das formas de recebimento difere do total informado.' }
  }

  const { data: result, error } = await (supabaseAdmin.rpc as any)('receive_installment_payment', {
    p_installment_id: data.parcela_id,
    p_sale_id: data.venda_id,
    p_store_id: data.store_id,
    p_employee_id: data.employee_id,
    p_user_id: user.id,
    p_tenant_id: profile.tenant_id,
    p_received_amount: data.valor_pago_total,
    p_interest_amount: data.valor_juros,
    p_received_on: data.data_pagamento,
    p_strategy: data.estrategia,
    p_receipts: { idempotency_key: idempotencyKey, items: recebimentos },
  })

  if (error) return { success: false, message: `Erro: ${error.message}` }

  revalidatePath(`/dashboard/loja/${data.store_id}/vendas/${data.venda_id}`)
  revalidatePath(`/dashboard/loja/${data.store_id}/vendas/${data.venda_id}/experimental`)
  revalidatePath(`/dashboard/loja/${data.store_id}/cobranca`)
  revalidatePath(`/dashboard/loja/${data.store_id}/financeiro/parcelas`)
  revalidatePath(`/dashboard/loja/${data.store_id}/reports/parcelamento`)
  revalidatePath(`/dashboard/loja/${data.store_id}`)

  return {
    success: true,
    message: data.estrategia === 'somar_proxima' && Number(result?.transferred_amount || 0) > 0
      ? `Pagamento recebido. R$ ${Number(result.transferred_amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} transferidos para a proxima parcela.`
      : 'Pagamento recebido com sucesso!',
    payment_ids: Array.isArray(result?.payment_ids) ? result.payment_ids.map(Number) : [],
    receipt_operation_id: result?.operation_id ? Number(result.operation_id) : null,
    receipt_installment_ids: Array.isArray(result?.receipt_installment_ids) ? result.receipt_installment_ids.map(Number) : [],
    transferred_amount: Number(result?.transferred_amount || 0),
    destination_installment_id: result?.destination_installment_id ? Number(result.destination_installment_id) : null,
  }
}

/*
 * Referencia historica da regra anterior, mantida comentada durante a
 * estabilizacao da operacao atomica. Nao e compilada nem chamada pelas UIs.
async function receberParcelaLegacy(prevState: any, formData: FormData) {
  const supabaseAdmin = createAdminClient()
  let receiptOperationId: number | null = null
  const { data: { user } } = await createClient().auth.getUser()

  if (!user) return { success: false, message: 'Usuário não autenticado.' }

  const profile = await getProfileByAdmin(user.id)
  if (!profile || (profile as any).role === 'tower_user' || (profile as any).role === 'platform_admin') return { success: false, message: 'Perfil não encontrado ou sem acesso.' }

  // --- 3. A ÚNICA ALTERAÇÃO LÓGICA ESTÁ AQUI ---
  // Usamos a função segura em vez do replace direto
  const valorRaw = formData.get('valor_pago_total') as string
  const valorPagoTotal = parseMoneySeguro(valorRaw)

  const jurosRaw = formData.get('valor_juros') as string
  const valorJuros = parseMoneySeguro(jurosRaw)
  // ----------------------------------------------

  const inputData = {
    parcela_id: formData.get('parcela_id'),
    venda_id: formData.get('venda_id'),
    store_id: formData.get('store_id'),
    employee_id: formData.get('employee_id'),
    valor_original: formData.get('valor_original'),
    valor_pago_total: valorPagoTotal, // Passamos o valor já corrigido
    valor_juros: valorJuros,          // Passamos o juros já corrigido
    forma_pagamento: formData.get('forma_pagamento'),
    data_pagamento: formData.get('data_pagamento'),
    estrategia: formData.get('estrategia'),
    recebimentos: (() => {
      const raw = formData.get('recebimentos')
      if (!raw || typeof raw !== 'string') return undefined
      try { return JSON.parse(raw) } catch { return undefined }
    })()
  }

  const validated = ReceberParcelaSchema.safeParse(inputData)
  if (!validated.success) return { success: false, message: 'Dados inválidos.' }

  // Mantive os nomes originais das suas variáveis aqui para não mudar a lógica abaixo
  const { parcela_id, venda_id, store_id, employee_id, valor_original, valor_pago_total, valor_juros, forma_pagamento, estrategia, data_pagamento } = validated.data
  const recebimentos = validated.data.recebimentos || [{ forma_pagamento, valor: valor_pago_total }]
  if (recebimentos.some((r) => r.forma_pagamento === BONUSCRED_PAYMENT_METHOD) && !isBonusCredEnabledForStore(store_id)) {
    return { success: false, message: 'Forma de pagamento indisponível para esta loja.' }
  }
  const totalRecebimentos = recebimentos.reduce((total, recebimento) => total + recebimento.valor, 0)
  if (Math.abs(totalRecebimentos - valor_pago_total) > 0.01) {
    return { success: false, message: 'A soma das formas de recebimento difere do total informado.' }
  }
  if (!(await isStoreModuleEnabledForStore(store_id, 'installments'))) {
    return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
  }

  const principalAbatido = valor_pago_total - valor_juros

  try {
    const { data: parcelaRaw } = await supabaseAdmin
      .from('financiamento_parcelas')
      .select('*, customers(full_name)')
      .eq('id', parcela_id)
      .single()

    if (!parcelaRaw) throw new Error('Parcela não encontrada.')
    const parcelaAtual = parcelaRaw as any;
    const valorNominalParcelaAtual = Number(parcelaAtual.valor_parcela || 0)
    const valorJaPagoParcelaAtual = Number(parcelaAtual.valor_pago || 0)
    const saldoParcelaAtual = Math.max(0, valorNominalParcelaAtual - valorJaPagoParcelaAtual)
    const diferencaDivida = saldoParcelaAtual - principalAbatido

    const [{ data: installmentsBefore, error: installmentsBeforeError }, { data: saleBefore, error: saleBeforeError }] = await Promise.all([
      (supabaseAdmin.from('financiamento_parcelas') as any)
        .select('id, tenant_id, store_id, financiamento_id, numero_parcela, data_vencimento, valor_parcela, valor_pago, data_pagamento, status, customer_id, obs')
        .eq('financiamento_id', parcelaAtual.financiamento_id)
        .order('id'),
      (supabaseAdmin.from('vendas') as any)
        .select('id, valor_restante, status, financiamento_id')
        .eq('id', venda_id)
        .eq('store_id', store_id)
        .single(),
    ])

    if (installmentsBeforeError || saleBeforeError || !saleBefore) {
      throw new Error('Nao foi possivel preparar o historico seguro deste recebimento.')
    }

    const { data: receiptOperation, error: receiptOperationError } = await (supabaseAdmin
      .from('installment_receipt_operations') as any)
      .insert({
        tenant_id: (profile as any).tenant_id,
        store_id,
        financiamento_id: parcelaAtual.financiamento_id,
        venda_id,
        customer_id: parcelaAtual.customer_id,
        origin_installment_id: parcela_id,
        received_amount: valor_pago_total,
        interest_amount: valor_juros,
        payment_method: recebimentos.map((item) => item.forma_pagamento).join(' + '),
        strategy: estrategia,
        received_on: data_pagamento,
        received_by_employee_id: employee_id,
        created_by_user_id: user.id,
        installments_before: installmentsBefore || [],
        sale_before: saleBefore,
      })
      .select('id')
      .single()

    if (receiptOperationError || !receiptOperation) {
      throw new Error(`Nao foi possivel iniciar o registro auditavel: ${receiptOperationError?.message || 'erro desconhecido'}`)
    }
    receiptOperationId = Number(receiptOperation.id)

    // Em pagamentos maiores que uma parcela, cada parcela quitada precisa ter seu
    // próprio registro de pagamento. Assim o caixa preserva a forma correta e não
    // cria recebimentos de contingência em dinheiro.
    const parcelasQuitadas = [{
      id: parcelaAtual.id,
      numero_parcela: parcelaAtual.numero_parcela,
      valor: Math.min(principalAbatido, saldoParcelaAtual) + valor_juros
    }]

    let proximasParcelasQuitacao: any[] = []
    if (diferencaDivida < -0.01) {
      const { data: proximasParcelas, error: errorProximasParcelas } = await supabaseAdmin
        .from('financiamento_parcelas')
        .select('*')
        .eq('financiamento_id', parcelaAtual.financiamento_id)
        .gt('numero_parcela', parcelaAtual.numero_parcela)
        .eq('status', 'Pendente')
        .gt('valor_parcela', 0.01)
        .order('numero_parcela', { ascending: true })

      if (errorProximasParcelas) throw new Error(`Erro ao buscar próximas parcelas: ${errorProximasParcelas.message}`)

      let excedenteParaDistribuir = Math.abs(diferencaDivida)
      proximasParcelasQuitacao = (proximasParcelas || []) as any[]
      for (const prox of proximasParcelasQuitacao) {
        if (excedenteParaDistribuir <= 0.01) break
        const saldoParcela = Math.max(0, Number(prox.valor_parcela) - Number(prox.valor_pago || 0))
        if (saldoParcela <= 0.01) continue
        const valorQuitado = Math.min(excedenteParaDistribuir, saldoParcela)
        parcelasQuitadas.push({ id: prox.id, numero_parcela: prox.numero_parcela, valor: valorQuitado })
        excedenteParaDistribuir -= valorQuitado
      }
    }

    const pagamentosPorParcela: any[] = []
    let indiceRecebimento = 0
    let saldoRecebimento = recebimentos[0]?.valor || 0
    for (const parcelaQuitada of parcelasQuitadas) {
      let saldoParcela = parcelaQuitada.valor
      while (saldoParcela > 0.01 && indiceRecebimento < recebimentos.length) {
        const recebimento = recebimentos[indiceRecebimento]
        const valorAlocado = Math.min(saldoParcela, saldoRecebimento)
        pagamentosPorParcela.push({
          ...parcelaQuitada,
          valor: Number(valorAlocado.toFixed(2)),
          forma_pagamento: recebimento.forma_pagamento
        })
        saldoParcela -= valorAlocado
        saldoRecebimento -= valorAlocado
        if (saldoRecebimento <= 0.01) {
          indiceRecebimento += 1
          saldoRecebimento = recebimentos[indiceRecebimento]?.valor || 0
        }
      }
    }

    const { data: pagamentosCriados, error: errorPagto } = await (supabaseAdmin.from('pagamentos') as any)
      .insert(pagamentosPorParcela.map((pagamento) => ({
      tenant_id: (profile as any).tenant_id,
      store_id: store_id,
      venda_id: venda_id,
      parcela_id: pagamento.id,
      customer_id: parcelaAtual.customer_id,
      employee_id: employee_id,
      created_by_user_id: user.id,
      valor_pago: pagamento.valor,
      forma_pagamento: pagamento.forma_pagamento,
      data_pagamento: data_pagamento,
      created_at: new Date(`${data_pagamento}T12:00:00Z`).toISOString(),
      parcelas: 1,
      receipt_operation_id: receiptOperationId,
      obs: `Ref. Venda #${venda_id} - Parc. ${pagamento.numero_parcela} - Cliente: ${parcelaAtual.customers?.full_name}`
      })))
      .select('*')

    if (errorPagto) throw new Error(`Erro ao registrar pagamento: ${errorPagto.message}`)

    // Baixa a parcela
    // O valor da parcela é o valor contratado e nunca deve ser reduzido por
    // uma baixa parcial. O que muda é somente o quanto dela já foi pago.
    const principalNaParcelaAtual = Math.min(principalAbatido, saldoParcelaAtual)
    const novoValorPagoParcelaAtual = Number((valorJaPagoParcelaAtual + principalNaParcelaAtual).toFixed(2))
    const parcelaAtualQuitada = novoValorPagoParcelaAtual >= valorNominalParcelaAtual - 0.01
    const { error: errBaixa } = await (supabaseAdmin.from('financiamento_parcelas') as any).update({
      status: parcelaAtualQuitada ? 'Pago' : 'Pendente',
      data_pagamento: parcelaAtualQuitada ? new Date(`${data_pagamento}T12:00:00Z`).toISOString() : null,
      valor_pago: parcelaAtualQuitada ? valorNominalParcelaAtual : novoValorPagoParcelaAtual
    }).eq('id', parcela_id)
    if (errBaixa) throw new Error(`Erro ao baixar a parcela original: ${errBaixa.message}`)

    // Quando o valor não quita a parcela atual, a baixa fica nela como parcial.
    // Somente o excedente é distribuído pelas parcelas seguintes.
    if (diferencaDivida < -0.01) {
      // Excedente: quita parcelas seguintes em cascata até o dinheiro acabar
      let excedente = Math.abs(diferencaDivida)

      if (proximasParcelasQuitacao.length > 0) {
        for (const prox of proximasParcelasQuitacao) {
          if (excedente <= 0.01) break

          const saldoParcela = Math.max(0, Number(prox.valor_parcela) - Number(prox.valor_pago || 0))
          if (excedente >= saldoParcela - 0.01) {
            // Quita essa parcela inteira
            const { error: errQuita } = await (supabaseAdmin.from('financiamento_parcelas') as any)
            .update({ status: 'Pago', data_pagamento: new Date(`${data_pagamento}T12:00:00Z`).toISOString(), valor_pago: prox.valor_parcela })
              .eq('id', prox.id)
            if (errQuita) throw new Error(`Erro ao quitar parcela ${prox.numero_parcela}: ${errQuita.message}`)
            excedente -= saldoParcela
          } else {
            const valorPagoAnterior = Number(prox.valor_pago || 0)
            const novoValorPago = Number((valorPagoAnterior + excedente).toFixed(2))
            const updateParcela = novoValorPago >= Number(prox.valor_parcela) - 0.01
              ? { status: 'Pago', data_pagamento: new Date(`${data_pagamento}T12:00:00Z`).toISOString(), valor_pago: Number(prox.valor_parcela) }
              : { status: 'Pendente', valor_pago: novoValorPago }

            const { error: errAbate } = await (supabaseAdmin.from('financiamento_parcelas') as any)
              .update(updateParcela)
              .eq('id', prox.id)
            if (errAbate) throw new Error(`Erro ao abater parcela ${prox.numero_parcela}: ${errAbate.message}`)
            excedente = 0
          }
        }
      }
    }

    await quitarParcelasZeradasPendentes(parcelaAtual.financiamento_id, data_pagamento)
    await sincronizarSaldoVendaHistorica(parcelaAtual.financiamento_id)

    const [{ data: installmentsAfter, error: installmentsAfterError }, { data: saleAfter, error: saleAfterError }] = await Promise.all([
      (supabaseAdmin.from('financiamento_parcelas') as any)
        .select('id, tenant_id, store_id, financiamento_id, numero_parcela, data_vencimento, valor_parcela, valor_pago, data_pagamento, status, customer_id, obs')
        .eq('financiamento_id', parcelaAtual.financiamento_id)
        .order('id'),
      (supabaseAdmin.from('vendas') as any)
        .select('id, valor_restante, status, financiamento_id')
        .eq('id', venda_id)
        .eq('store_id', store_id)
        .single(),
    ])

    if (installmentsAfterError || saleAfterError || !saleAfter) {
      throw new Error('Recebimento concluido, mas houve falha ao finalizar seu historico auditavel.')
    }

    const installmentsBeforeById = new Map(
      (installmentsBefore || []).map((installment: any) => [Number(installment.id), JSON.stringify(installment)])
    )
    const affectedInstallmentCount = Math.max(1, (installmentsAfter || []).filter((installment: any) => (
      installmentsBeforeById.get(Number(installment.id)) !== JSON.stringify(installment)
    )).length)

    const { error: completeOperationError } = await (supabaseAdmin
      .from('installment_receipt_operations') as any)
      .update({
        installments_after: installmentsAfter || [],
        sale_after: saleAfter,
        payments_created: pagamentosCriados || [],
        affected_installment_count: affectedInstallmentCount,
        state: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', receiptOperationId)

    if (completeOperationError) {
      throw new Error(`Recebimento concluido, mas houve falha ao finalizar a auditoria: ${completeOperationError.message}`)
    }

    revalidatePath(`/dashboard/loja/${store_id}/vendas/${venda_id}`)
    revalidatePath(`/dashboard/loja/${store_id}/vendas/${venda_id}/experimental`)
    revalidatePath(`/dashboard/loja/${store_id}/cobranca`)
    revalidatePath(`/dashboard/loja/${store_id}/financeiro/parcelas`)
    revalidatePath(`/dashboard/loja/${store_id}/reports/parcelamento`)
    revalidatePath(`/dashboard/loja/${store_id}`)

    return {
      success: true,
      message: 'Pagamento recebido com sucesso!',
      payment_ids: (pagamentosCriados || []).map((pagamento: any) => pagamento.id),
      receipt_installment_ids: Array.from(new Set(pagamentosPorParcela.map((pagamento) => pagamento.id))),
    }

  } catch (e: any) {
    if (receiptOperationId) {
      await (supabaseAdmin.from('installment_receipt_operations') as any)
        .update({ state: 'failed', failure_message: String(e?.message || e).slice(0, 1000) })
        .eq('id', receiptOperationId)
        .eq('state', 'pending')
    }
    return { success: false, message: `Erro: ${e.message}` }
  }
}
*/

const RenegociarFinanciamentoSchema = z.object({
  financiamento_id: z.coerce.number().int().positive(),
  venda_id: z.coerce.number().int().positive(),
  store_id: z.coerce.number().int().positive(),
  employee_id: z.coerce.number().int().positive(),
  obs: z.string().trim().max(2000).optional(),
  parcelas: z.array(z.object({
    data_vencimento: z.string().min(10),
    valor_parcela: z.coerce.number().positive(),
  })).min(1),
})

// ============================================================================
// 19. ACTION: RENEGOCIAR FINANCIAMENTO (ATÔMICA, PRESERVA RECEBIMENTOS)
// ============================================================================
export async function renegociarFinanciamentoLoja(input: unknown) {
  const parsed = RenegociarFinanciamentoSchema.safeParse(input)
  if (!parsed.success) return { success: false, message: 'Dados da renegociação inválidos.' }

  const data = parsed.data
  const supabaseAuth = createClient()
  const { data: { user } } = await supabaseAuth.auth.getUser()
  if (!user) return { success: false, message: 'Sessão inválida.' }

  const profile = await getProfileByAdmin(user.id) as any
  if (!profile?.tenant_id) return { success: false, message: 'Perfil não encontrado.' }
  if (!(await isStoreModuleEnabledForStore(data.store_id, 'installments'))) {
    return { success: false, message: 'Módulo de parcelamento desativado para esta loja.' }
  }
  if (profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && profile.store_id !== data.store_id)) {
    return { success: false, message: 'Acesso negado: loja inválida.' }
  }

  const supabaseAdmin = createAdminClient()
  const { data: financing, error: financingError } = await (supabaseAdmin
    .from('financiamento_loja') as any)
    .select('id, venda_id, store_id, tenant_id')
    .eq('id', data.financiamento_id)
    .maybeSingle()

  if (financingError || !financing || Number(financing.venda_id) !== data.venda_id || Number(financing.store_id) !== data.store_id) {
    return { success: false, message: 'Carnê não encontrado para esta venda.' }
  }

  const { data: result, error } = await (supabaseAdmin.rpc as any)('renegotiate_store_financing_with_note', {
    p_financing_id: data.financiamento_id,
    p_sale_id: data.venda_id,
    p_store_id: data.store_id,
    p_employee_id: data.employee_id,
    p_user_id: user.id,
    p_tenant_id: profile.tenant_id,
    p_installments: data.parcelas,
    p_note: data.obs || null,
  })

  if (error) return { success: false, message: error.message }

  revalidatePath(`/dashboard/loja/${data.store_id}/vendas/${data.venda_id}`)
  revalidatePath(`/dashboard/loja/${data.store_id}/vendas/${data.venda_id}/experimental`)
  revalidatePath(`/dashboard/loja/${data.store_id}/cobranca`)
  revalidatePath(`/dashboard/loja/${data.store_id}/financeiro/parcelas`)
  revalidatePath(`/dashboard/loja/${data.store_id}/reports/parcelamento`)
  revalidatePath(`/dashboard/loja/${data.store_id}`)

  const valorDevolvido = Number(result?.amount_returned_to_sale || 0)
  const message = valorDevolvido > 0
    ? `Carnê renegociado. R$ ${valorDevolvido.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} voltaram ao saldo da venda. Receba em Novo pagamento.`
    : 'Carnê renegociado com sucesso.'
  return { success: true, message, data: result }
}

// ==============================================================================
// 20. ACTION: EXCLUIR FINANCIAMENTO (FINAL: SEGURA + ADMIN MODE)
// ==============================================================================
export async function deleteFinanciamentoLoja(vendaId: number, storeId: number) {
  const supabaseAuth = createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) return { success: false, message: 'Sessão inválida.' };

  const profile = await getProfileByAdmin(user.id) as any;
  if (!profile) return { success: false, message: 'Perfil não encontrado.' };

  // --- TRAVA DE SEGURANÃ‡A ---
  if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) {
    return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' };
  }

  if (profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && profile.store_id !== storeId)) {
    return { success: false, message: 'Acesso Negado: Loja inválida.' };
  }

  const supabaseAdmin = createAdminClient();

  try {
    const { data: financRaw, error: errFinanc } = await (supabaseAdmin
      .from('financiamento_loja') as any)
      .select('id')
      .eq('venda_id', vendaId)
      .maybeSingle();

    if (errFinanc) return { success: false, message: 'Erro técnico ao buscar carnê.' };
    const financ = financRaw as any;

    // Recalcular dívida
    const { data: vendaReal } = await (supabaseAdmin.from('vendas') as any)
      .select('valor_final, valor_total, is_historical_import, status, store_id, tenant_id')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .eq('tenant_id', profile.tenant_id)
      .single();

    if (!vendaReal) {
      return { success: false, message: 'Venda não encontrada nesta loja.' };
    }

    if (vendaReal?.is_historical_import === true) {
      return { success: false, message: 'O carnÃª de uma venda histÃ³rica importada nÃ£o pode ser excluÃ­do.' };
    }

    const { data: pagamentos } = await (supabaseAdmin.from('pagamentos') as any)
      .select('valor_pago')
      .eq('venda_id', vendaId)
      .is('parcela_id', null);

    const totalPagoDinheiro = pagamentos?.reduce((acc: number, p: any) => acc + Number(p.valor_pago), 0) || 0;
    const valorVenda = Number(vendaReal?.valor_final || vendaReal?.valor_total || 0);
    const dividaRestaurada = valorVenda - totalPagoDinheiro;

    if (vendaReal.status === 'Fechada') {
      await (supabaseAdmin as any).rpc('reopen_sale_with_event', {
        p_sale_id: vendaId,
        p_store_id: storeId,
        p_tenant_id: profile.tenant_id,
        p_user_id: user.id,
        p_origin: 'financing_deleted_reopen',
      });
    }

    // Soltar Venda
    const { error: erroUpdate } = await (supabaseAdmin.from('vendas') as any)
      .update({
        financiamento_id: null,
        valor_restante: dividaRestaurada,
        status: 'Em Aberto'
      })
      .eq('id', vendaId);

    if (erroUpdate) return { success: false, message: `Erro ao atualizar venda: ${erroUpdate.message}` };

    // Limpar tabelas
    if (financ?.id) {
      await (supabaseAdmin.from('financiamento_parcelas') as any).delete().eq('financiamento_id', financ.id);
      await (supabaseAdmin.from('financiamento_loja') as any).delete().eq('id', financ.id);
    }

    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}`);
    return { success: true, message: 'Carnê excluído. Saldo restaurado.' };

  } catch (e: any) {
    return { success: false, message: `Erro de sistema: ${e.message}` };
  }
}

// ================================================================
// 20. ACTION: SALVAR OBSERVAÃ‡ÃƒO (CPF NA NOTA)
// ================================================================
export async function updateVendaObs(
  vendaId: number,
  storeId: number,
  obs: string
) {
  // Placeholder por enquanto
  return { success: true, message: 'CPF registrado (Simulado).' }
}

// ================================================================
// 21. ACTION: FINALIZAR VENDA EXPRESS (ATÃ”MICA) - CORRIGIDO FINAL
// ================================================================
export async function criarVendaExpressPixPendente(input: {
  storeId: number
  amount: number
  items: Array<{ originalId: number; type: 'produtos_gerais' | 'armacoes'; description: string; price: number; quantity: number }>
  authorizationToken: string
  sellerEmployeeId?: number
  attemptKey?: string
  indicatedBy?: IndicatedByInput | null
}) {
  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return { success: false, message: 'Sem permissao.' }
  const profile = await getProfileByAdmin(user.id) as any
  const storeId = Number(input.storeId)
  const amount = Number(input.amount)
  const authorization = verifyEmployeeAuthorization(input.authorizationToken, {
    userId: user.id,
    tenantId: profile?.tenant_id,
    storeId,
    purpose: 'pix_charge_create',
    context: `express:${amount.toFixed(2)}`,
  })
  if (!authorization) return { success: false, message: 'Autorizacao expirada ou invalida. Informe novamente o PIN.' }
  if (!Array.isArray(input.items) || input.items.length === 0 || !Number.isFinite(amount) || amount <= 0) return { success: false, message: 'Venda expressa invalida.' }

  const total = input.items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0)
  const paymentError = getExpressPaymentError(total, amount)
  if (paymentError) return { success: false, message: paymentError }
  if (!Number.isFinite(total) || Math.abs(total - amount) > 0.01) return { success: false, message: 'O total da venda mudou. Confira a cesta e tente novamente.' }

  const billingGuard = await getNewSaleBillingGuard(storeId)
  if (billingGuard.blocked) return { success: false, message: billingGuard.message || 'Novas vendas estao bloqueadas para esta loja.' }
  if (!(await isStoreModuleEnabledForStore(storeId, 'quickSale'))) return { success: false, message: 'Modulo de venda rapida desativado para esta loja.' }
  const { data: pixStore } = await (supabaseAdmin.from('stores') as any).select('cnpj, settings').eq('id', storeId).eq('tenant_id', profile.tenant_id).maybeSingle()
  if (!pixStore || !isSicrediPilotStoreCnpj(pixStore.cnpj) || (pixStore.settings as any)?.pix_provider !== 'sicredi') {
    return { success: false, message: 'A integracao Pix Sicredi nao esta habilitada para esta loja.' }
  }

  let indicatedByStatus: 'informed' | 'none_explicit' | null = null
  let indicatedByName: string | null = null
  if (typeof getTenantFeatureSettingsForStore === 'function' && typeof validateIndicatedByInput === 'function') {
    const featureRes = await getTenantFeatureSettingsForStore(storeId)
    if (!featureRes.success) return { success: false, message: featureRes.message }
    const indValidation = validateIndicatedByInput(featureRes.data.indicated_by_enabled, input.indicatedBy)
    if (!indValidation.ok) return { success: false, message: indValidation.message }
    indicatedByStatus = indValidation.status
    indicatedByName = indValidation.name
  }

  if (typeof input.attemptKey !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.attemptKey)) {
    return { success: false, message: 'Reserve a tentativa Pix antes de gerar a cobrança.' }
  }

  const sellerEmployeeId =
    Number.isSafeInteger(Number(input.sellerEmployeeId)) && Number(input.sellerEmployeeId) > 0
      ? Number(input.sellerEmployeeId)
      : authorization.employeeId

  const { data: atomicPix, error: atomicPixError } = await (supabaseAdmin as any).rpc('create_express_pix_sale_atomic', {
    p_store_id: storeId,
    p_tenant_id: profile.tenant_id,
    p_user_id: user.id,
    p_employee_id: sellerEmployeeId,
    p_items: input.items,
    p_amount: amount,
    p_attempt_key: input.attemptKey,
    p_indicated_by_status: indicatedByStatus,
    p_indicated_by: indicatedByName,
    p_authorized_by_employee_id: authorization.employeeId,
  })
  if (atomicPix?.outcome === 'expired' || atomicPix?.expired === true) {
    return {
      success: false,
      expired: true,
      message: String(atomicPix.message || 'A reserva Pix expirou. Inicie uma nova tentativa.'),
    }
  }
  if (atomicPixError || !atomicPix?.sale_id) {
    const errMsg = String(atomicPixError?.message || '')
    if (/INDICATED_BY_REQUIRED|Informe quem indicou/i.test(errMsg)) {
      return { success: false, indicatedByRequired: true, message: 'Informe quem indicou ou marque “Não houve indicação” para salvar a venda.' }
    }
    return { success: false, message: errMsg || 'Nao foi possivel registrar a venda expressa Pix.' }
  }
  revalidatePath(`/dashboard/loja/${storeId}/vendas`)
  return { success: true, vendaId: Number(atomicPix.sale_id), replayed: Boolean(atomicPix.replayed) }
}

// A venda expressa e criada provisoriamente antes da emissao do Pix. Depois do
// cancelamento confirmado pelo Sicredi, ela deixa de representar uma venda ativa
// e o operador pode voltar ao carrinho para escolher outra forma de pagamento.
export async function descartarVendaExpressPixCancelado(input: {
  storeId: number
  vendaId: number
  chargeId: number
}) {
  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return { success: false, message: 'Sem permissao.' }

  const profile = await getProfileByAdmin(user.id) as any
  const storeId = Number(input.storeId)
  const vendaId = Number(input.vendaId)
  const chargeId = Number(input.chargeId)
  if (!profile?.tenant_id || !Number.isSafeInteger(storeId) || !Number.isSafeInteger(vendaId) || !Number.isSafeInteger(chargeId) || chargeId <= 0) {
    return { success: false, message: 'Dados da venda expressa invalidos.' }
  }
  if (profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) {
    return { success: false, message: 'Sem permissao para esta loja.' }
  }

  const { data: charge } = await (supabaseAdmin.from('pix_sale_charges') as any)
    .select('id, venda_id, status')
    .eq('id', chargeId)
    .eq('store_id', storeId)
    .maybeSingle()
  if (!charge || Number(charge.venda_id) !== vendaId || charge.status !== 'CANCELLED') {
    return { success: false, message: 'A cobranca Pix precisa estar cancelada antes de voltar ao carrinho.' }
  }

  const { count: paymentsCount, error: paymentsError } = await (supabaseAdmin.from('pagamentos') as any)
    .select('id', { count: 'exact', head: true })
    .eq('venda_id', vendaId)
  if (paymentsError || Number(paymentsCount || 0) > 0) {
    return { success: false, message: 'Esta venda ja possui pagamento e nao pode voltar ao carrinho.' }
  }

  const atomicDiscard = await (supabaseAdmin as any).rpc('discard_express_pix_sale_atomic', {
    p_store_id: storeId,
    p_tenant_id: profile.tenant_id,
    p_user_id: user.id,
    p_venda_id: vendaId,
    p_charge_id: chargeId,
  })
  if (atomicDiscard.error) {
    return { success: false, message: atomicDiscard.error.message || 'Nao foi possivel descartar a venda provisoria.' }
  }

  revalidatePath(`/dashboard/loja/${storeId}/pdv-express`)
  return { success: true, message: 'Pix cancelado. O carrinho foi liberado.' }
}

export async function finalizarVendaExpress(formData: FormData) {
  const supabaseAdmin = createAdminClient()

  const { data: { user } } = await createClient().auth.getUser()

  if (!user) return { success: false, message: 'Sem permissão.' }
  const profile = await getProfileByAdmin(user.id)

  let rawItens: any
  let rawPagamento: any
  try {
    rawItens = JSON.parse(formData.get('itens') as string)
    rawPagamento = JSON.parse(formData.get('pagamento') as string)
  } catch {
    return { success: false, message: 'Dados da venda inválidos. Confira a cesta e o pagamento.' }
  }
  if (!Array.isArray(rawItens) || rawItens.length === 0 || !rawPagamento ||
      rawItens.some((item: any) => !item || !Number.isFinite(item.price) || item.price < 0 ||
        !Number.isFinite(item.quantity) || item.quantity <= 0)) {
    return { success: false, message: 'Dados da venda inválidos. Confira a cesta e o pagamento.' }
  }
  const totalVenda = rawItens.reduce((acc: number, item: any) => acc + (item.price * item.quantity), 0)
  const paymentError = getExpressPaymentError(totalVenda, rawPagamento.valor)
  if (paymentError) return { success: false, message: paymentError }

  // CORREÃ‡ÃƒO 1: Conversão explícita para Number
  const storeId = parseInt(formData.get('store_id') as string)
  const billingGuard = await getNewSaleBillingGuard(storeId)
  if (billingGuard.blocked) {
    return { success: false, message: billingGuard.message || 'Novas vendas estao bloqueadas para esta loja.' }
  }
  if (!(await isStoreModuleEnabledForStore(storeId, 'quickSale'))) {
    return { success: false, message: 'Modulo de venda rapida desativado para esta loja.' }
  }
  if (rawPagamento?.forma === BONUSCRED_PAYMENT_METHOD && !isBonusCredEnabledForStore(storeId)) {
    return { success: false, message: 'Forma de pagamento indisponível para esta loja.' }
  }

  const tenantId = (profile as { tenant_id?: string } | null)?.tenant_id
  if (!tenantId) return { success: false, message: 'Sem permissão.' }
  const requestId = formData.get('request_id')
  const token = formData.get('authorization_token')
  if (typeof requestId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId)) {
    return { success: false, message: 'Tentativa da venda inválida.' }
  }
  const authorization = verifyEmployeeAuthorization(typeof token === 'string' ? token : null, {
    userId: user.id, tenantId, storeId, purpose: 'express_payment',
    context: requestId + ':' + Number(rawPagamento.valor).toFixed(2),
  })
  if (!authorization) return { success: false, message: 'Autorização inválida ou expirada. Informe o PIN.' }
  const cpfNota = formData.get('cpf_nota')
  const rawSellerEmployeeId = Number(formData.get('seller_employee_id'))
  const sellerEmployeeId =
    Number.isSafeInteger(rawSellerEmployeeId) && rawSellerEmployeeId > 0
      ? rawSellerEmployeeId
      : authorization.employeeId
  const formattedNote = typeof formatExpressCpfNote === 'function'
    ? formatExpressCpfNote(typeof cpfNota === 'string' ? cpfNota : null)
    : (typeof cpfNota === 'string' && cpfNota.trim() ? 'CPF Nota: ' + cpfNota.trim() : null)
  const attemptReserved = formData.get('attempt_reserved') === '1'
  const rawIndStatus = formData.get('indicated_by_status')
  const rawIndName = formData.get('indicated_by_name')
  const hasIndicatedFields = rawIndStatus === 'informed' || rawIndStatus === 'none_explicit'

  let indicatedByStatus: 'informed' | 'none_explicit' | null = null
  let indicatedByName: string | null = null
  if (hasIndicatedFields || attemptReserved) {
    const parsedIndicated: IndicatedByInput | null =
      rawIndStatus === 'none_explicit'
        ? { status: 'none_explicit', name: null }
        : rawIndStatus === 'informed'
          ? { status: 'informed', name: typeof rawIndName === 'string' ? rawIndName : '' }
          : null

    if (typeof getTenantFeatureSettingsForStore === 'function' && typeof validateIndicatedByInput === 'function') {
      const featureRes = await getTenantFeatureSettingsForStore(storeId)
      if (!featureRes.success) {
        return { success: false, message: featureRes.message }
      }
      const indValidation = validateIndicatedByInput(featureRes.data.indicated_by_enabled, parsedIndicated)
      if (!indValidation.ok) {
        return { success: false, message: indValidation.message }
      }
      indicatedByStatus = indValidation.status
      indicatedByName = indValidation.name
    } else if (parsedIndicated) {
      indicatedByStatus = parsedIndicated.status
      indicatedByName = parsedIndicated.name ?? null
    }
  }

  const rpcName = attemptReserved || hasIndicatedFields ? 'create_paid_express_sale_v2' : 'create_paid_express_sale'
  const rpcPayload = rpcName === 'create_paid_express_sale_v2'
    ? {
        p_store_id: storeId, p_tenant_id: tenantId, p_user_id: user.id, p_employee_id: sellerEmployeeId,
        p_authorized_by_employee_id: authorization.employeeId,
        p_request_id: requestId,
        p_items: rawItens, p_amount: rawPagamento.valor, p_method: rawPagamento.forma,
        p_installments: rawPagamento.parcelas, p_paid_on: rawPagamento.data,
        p_note: formattedNote,
        p_indicated_by_status: indicatedByStatus,
        p_indicated_by: indicatedByName,
      }
    : {
        p_store_id: storeId, p_tenant_id: tenantId, p_user_id: user.id, p_employee_id: authorization.employeeId,
        p_request_id: requestId,
        p_items: rawItens, p_amount: rawPagamento.valor, p_method: rawPagamento.forma,
        p_installments: rawPagamento.parcelas, p_paid_on: rawPagamento.data,
        p_note: cpfNota ? 'CPF Nota: ' + cpfNota : null,
      }

  const { data: result, error } = await (supabaseAdmin as any).rpc(rpcName, rpcPayload)
  if (result?.outcome === 'expired' || result?.expired === true) {
    return {
      success: false,
      expired: true,
      message: String(result.message || 'A reserva desta tentativa expirou. Inicie uma nova tentativa.'),
    }
  }
  if (error || !result?.sale_id || !result?.payment_id) {
    const errMsg = String(error?.message || '')
    if (/INDICATED_BY_REQUIRED|Informe quem indicou/i.test(errMsg)) {
      return { success: false, indicatedByRequired: true, message: 'Informe quem indicou ou marque “Não houve indicação” para salvar a venda.' }
    }
    if (/ATTEMPT_TERMINAL|ATTEMPT_EXPIRED|ATTEMPT_BODY_CONFLICT/i.test(errMsg)) {
      return { success: false, message: errMsg }
    }
    return { success: false, message: 'Não foi possível confirmar o pagamento. Confira a venda na Busca antes de tentar novamente.' }
  }

  const vendaId = Number(result.sale_id)
  let followupPending = Boolean(result.replayed)
  if (!result.replayed) {
    const outcomes = await Promise.allSettled([
      calcularERegistrarComissao(vendaId), calcularComissaoMedico(vendaId),
      registrarSaidaVenda(vendaId, storeId, user.id, tenantId),
    ])
    followupPending = outcomes.some(outcome => outcome.status === 'rejected')
  }

  revalidatePath(`/dashboard/loja/${storeId}/vendas`)
  revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)
  return { success: true, message: followupPending ? 'Pagamento confirmado. Confira estoque e comissões da venda.' : 'Venda finalizada!', followupPending, vendaId, pagamentoId: Number(result.payment_id) }
}

// ================================================================
// 22. ACTION: CRIAR PARCIAL PARA CARNÃŠ (CORRIGIDO FINAL)
// ================================================================
export async function criarVendaParcialCarnê(formData: FormData) {
  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return { success: false, message: 'Usuário não autenticado.' }
  const profile = await getProfileByAdmin(user.id) as any
  if (!profile?.tenant_id) return { success: false, message: 'Perfil sem empresa vinculada.' }

  // CORREÇÃO 1: Conversão explícita para Number
  const storeId = parseInt(formData.get('store_id') as string, 10)
  const customerId = parseInt(formData.get('customer_id') as string, 10)
  const employeeId = parseInt(formData.get('employee_id') as string, 10)
  if (!Number.isSafeInteger(storeId) || storeId <= 0 || !Number.isSafeInteger(customerId) || customerId <= 0 || !Number.isSafeInteger(employeeId) || employeeId <= 0) {
    return { success: false, message: 'Dados inválidos para iniciar carnê.' }
  }
  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) {
    return { success: false, message: 'Sem acesso à loja informada.' }
  }

  const billingGuard = await getNewSaleBillingGuard(storeId)
  if (billingGuard.blocked) {
    return { success: false, message: billingGuard.message || 'Novas vendas estao bloqueadas para esta loja.' }
  }
  if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) {
    return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
  }

  let rawItens: any
  try {
    rawItens = JSON.parse(formData.get('itens') as string)
  } catch {
    return { success: false, message: 'Cesta inválida.' }
  }
  if (!Array.isArray(rawItens) || rawItens.length === 0) {
    return { success: false, message: 'Cesta vazia.' }
  }

  const rawIndStatus = formData.get('indicated_by_status')
  const rawIndName = formData.get('indicated_by_name')
  const parsedIndicated: IndicatedByInput | null =
    rawIndStatus === 'none_explicit'
      ? { status: 'none_explicit', name: null }
      : rawIndStatus === 'informed'
        ? { status: 'informed', name: typeof rawIndName === 'string' ? rawIndName : '' }
        : null

  let indicatedByStatus: 'informed' | 'none_explicit' | null = null
  let indicatedByName: string | null = null
  if (typeof getTenantFeatureSettingsForStore === 'function' && typeof validateIndicatedByInput === 'function') {
    const featureRes = await getTenantFeatureSettingsForStore(storeId)
    if (!featureRes.success) return { success: false, message: featureRes.message }
    const indValidation = validateIndicatedByInput(featureRes.data.indicated_by_enabled, parsedIndicated)
    if (!indValidation.ok) return { success: false, message: indValidation.message }
    indicatedByStatus = indValidation.status
    indicatedByName = indValidation.name
  }

  const attemptKey = formData.get('attempt_key')
  if (typeof attemptKey !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(attemptKey)) {
    return { success: false, message: 'Reserve a tentativa do carnê antes de criar a venda.' }
  }

  const { data: atomicCarne, error: atomicCarneError } = await (supabaseAdmin as any).rpc('create_express_carne_sale_atomic', {
    p_store_id: storeId,
    p_tenant_id: profile.tenant_id,
    p_user_id: user.id,
    p_employee_id: employeeId,
    p_customer_id: customerId,
    p_items: rawItens,
    p_attempt_key: attemptKey,
    p_indicated_by_status: indicatedByStatus,
    p_indicated_by: indicatedByName,
  })
  if (atomicCarne?.outcome === 'expired' || atomicCarne?.expired === true) {
    return {
      success: false,
      expired: true,
      message: String(atomicCarne.message || 'A reserva desta tentativa expirou. Inicie uma nova tentativa.'),
    }
  }
  if (atomicCarneError || !atomicCarne?.sale_id) {
    const errMsg = String(atomicCarneError?.message || '')
    if (/INDICATED_BY_REQUIRED|Informe quem indicou/i.test(errMsg)) {
      return { success: false, indicatedByRequired: true, message: 'Informe quem indicou ou marque “Não houve indicação” para salvar a venda.' }
    }
    return { success: false, message: errMsg || 'Não foi possível criar a venda do carnê.' }
  }
  const novaVendaId = Number(atomicCarne.sale_id)
  const isReplayed = Boolean(atomicCarne.replayed)

  if (!isReplayed && novaVendaId) {
    // Registra saídas de estoque (itens saem da loja mesmo com pagamento pendente)
    await registrarSaidaVenda(novaVendaId, storeId, user.id, profile.tenant_id)
    await calcularERegistrarComissao(novaVendaId)
  }

  revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)

  return { success: true, vendaId: novaVendaId, replayed: isReplayed }
}

// ================================================================
// 23. ACTION: AUTENTICAR FUNCIONÃRIO POR PIN (FALTAVA ISSO)
// ================================================================
export type AuthEmployeeResult = {
  success: boolean
  message: string
  employee?: {
    id: number
    full_name: string
    role: 'vendedor' | 'gerente' | 'tecnico'
    authorization_token?: string
  }
}

export async function autenticarFuncionarioPorPin(
  prevState: AuthEmployeeResult,
  formData: FormData
): Promise<AuthEmployeeResult> {
  const storeId = parseInt(formData.get('store_id') as string)
  const pin = formData.get('pin') as string
  const requestedPurpose = String(formData.get('authorization_purpose') || '')
  const authorizationContext = String(formData.get('authorization_context') || '')
  const authorizationPurpose: EmployeeAuthorizationPurpose | null =
    requestedPurpose === 'evaluation_unlink'
      || requestedPurpose === 'installment_receipt_reversal'
      || requestedPurpose === 'express_payment'
      || requestedPurpose === 'pix_charge_create'
      || requestedPurpose === 'pix_charge_cancel'
      || requestedPurpose === 'pix_charge_recover'
      || requestedPurpose === 'daily_health_access'
      || requestedPurpose === 'sale_return'
      || requestedPurpose === 'sale_transfer'
      || requestedPurpose === 'immediate_assistance'
      || requestedPurpose === 'daily_closing_access'
      || requestedPurpose === 'daily_closing_save'
      || requestedPurpose === 'daily_closing_recipient'
      || requestedPurpose === 'daily_closing_send'
      ? requestedPurpose
      : null

  // Usamos AdminClient para ler o PIN (que é um dado sensível/interno)
  const supabaseAdmin = createAdminClient()

  try {
    const { data: { user } } = await createClient().auth.getUser()
    if (!user) {
      return { success: false, message: 'Usuario nao autenticado.' }
    }

    const { data: profile } = await (supabaseAdmin.from('profiles') as any)
      .select('tenant_id, store_id, role')
      .eq('id', user.id)
      .maybeSingle()

    if (!profile?.tenant_id) {
      return { success: false, message: 'Perfil sem empresa vinculada.' }
    }

    const { data: store } = await (supabaseAdmin.from('stores') as any)
      .select('id')
      .eq('id', storeId)
      .eq('tenant_id', profile.tenant_id)
      .maybeSingle()

    const canAccessStore =
      Boolean(store)
      && profile.role !== 'tower_user'
      && profile.role !== 'platform_admin'
      && (profile.role === 'admin' || Number(profile.store_id) === storeId)

    if (!canAccessStore) {
      return { success: false, message: 'Usuario sem acesso a esta loja.' }
    }

    const hasValidAuthorizationContext =
      authorizationPurpose === 'immediate_assistance'
        ? /^immediate:[1-9]\d*:[1-9]\d*:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(authorizationContext)
        : authorizationPurpose === 'sale_transfer'
        ? /^transfer:[1-9]\d*:[1-9]\d*:[1-9]\d*:[a-f0-9]{32}$/.test(authorizationContext)
        : authorizationPurpose === 'sale_return'
        ? /^return:[1-9]\d*:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(authorizationContext)
        : authorizationPurpose === 'evaluation_unlink'
        ? /^\d+:\d+$/.test(authorizationContext)
        : authorizationPurpose === 'installment_receipt_reversal'
          ? /^(?:\d+|legacy:\d+)$/.test(authorizationContext)
          : authorizationPurpose === 'express_payment'
            ? /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}:\d+\.\d{2}$/i.test(authorizationContext)
          : authorizationPurpose === 'pix_charge_create'
            ? (/^\d+:\d+\.\d{2}:\d+\.\d{2}:(?:quitacao_total|baixa_parcial|somar_proxima)$/.test(authorizationContext) || /^express:\d+\.\d{2}$/.test(authorizationContext) || /^sale:\d+:\d+\.\d{2}$/.test(authorizationContext))
            : authorizationPurpose === 'pix_charge_cancel' || authorizationPurpose === 'pix_charge_recover'
              ? /^\d+$/.test(authorizationContext)
              : authorizationPurpose === 'daily_closing_access'
                ? /^daily_closing:access:\d+$/.test(authorizationContext)
                : authorizationPurpose === 'daily_closing_save'
                  ? /^daily_closing:save:\d+:\d{4}-\d{2}-\d{2}:[0-9a-f-]{36}$/i.test(authorizationContext)
                  : authorizationPurpose === 'daily_closing_recipient'
                    ? /^daily_closing:recipient:\d+:\d+:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(authorizationContext)
                    : authorizationPurpose === 'daily_closing_send'
                      ? /^daily_closing:send:\d+:\d{4}-\d{2}-\d{2}:\d+:\d+:[0-9a-f-]{36}$/i.test(authorizationContext)
                      : true

    if (!hasValidAuthorizationContext) {
      return { success: false, message: 'Contexto de autorizacao invalido.' }
    }

    const { data: employee } = await supabaseAdmin
      .from('employees')
      .select('id, full_name, role, is_active')
      .eq('store_id', storeId)
      .eq('pin', pin)
      .eq('is_active', true) // Só aceita ativos
      .maybeSingle()

    if (employee) {
      const emp: any = employee
      if ((authorizationPurpose === 'installment_receipt_reversal' || authorizationPurpose === 'daily_health_access') && emp.role !== 'gerente') {
        return { success: false, message: 'Esta acao exige o PIN de um gerente ativo.' }
      }
      if (authorizationPurpose === 'daily_health_access') {
        cookies().set(dailyHealthCookieName(storeId), createDailyHealthGrant(storeId, emp.id), {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
          maxAge: dailyHealthGrantMaxAge,
        })
      }
      const authorizationToken = authorizationPurpose
        ? issueEmployeeAuthorization({
            userId: user.id,
            tenantId: profile.tenant_id,
            storeId,
            employeeId: emp.id,
            purpose: authorizationPurpose,
            context: authorizationContext,
          })
        : undefined

      return {
        success: true,
        message: 'Autenticado com sucesso.',
        employee: {
          id: emp.id,
          full_name: emp.full_name,
          role: emp.role as 'vendedor' | 'gerente' | 'tecnico' || 'vendedor',
          authorization_token: authorizationToken,
        }
      }
    }


    return { success: false, message: 'PIN incorreto ou funcionário inativo.' }

  } catch (error) {
    console.error("Erro auth pin:", error)
    return { success: false, message: 'Erro ao validar PIN.' }
  }
}
// ================================================================
// 24. ACTION: BUSCAR HISTÃ“RICO DE VENDAS (DOSSIÃŠ DO CLIENTE) - V3 (FINAL)
// ================================================================
export type CustomerSaleHistory = {
  venda_id: number
  data: string
  valor_total: number
  status_venda: string
  paciente_nome: string
  itens: {
    id: number
    product_id: number | null
    variant_id: number | null
    item_tipo: string | null
    descricao: string
    quantidade: number
    valor_unitario: number
    valor_total: number
  }[]
  financeiro: {
    tem_carne: boolean
    status_geral: 'Quitado' | 'Em dia' | 'Atrasado'
    resumo_parcelas: string
    parcelas_detalhes: {
      numero: number
      valor: number
      vencimento: string
      status: string
    }[]
    forma_pagamento_resumo: string // NOVO CAMPO
  }
  tecnico: {
    tem_os: boolean
    os_id?: number
    longe_od: string
    longe_oe: string
    adicao: string
    medico: string
  } | null
}

export async function getLastSalesForCustomer(storeId: number, customerId: number): Promise<{ success: boolean, data?: CustomerSaleHistory[] }> {
  const supabaseAdmin = createAdminClient()

  try {
    // 1. Busca as vendas
    const { data: vendas, error: errVendas } = await supabaseAdmin
      .from('vendas')
      .select('id, created_at, valor_final, status, customer_id')
      .eq('store_id', storeId)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(2)

    if (errVendas || !vendas || vendas.length === 0) return { success: true, data: [] }

    const vendasIds = (vendas as any[]).map(v => v.id)


    // 2. Busca dados relacionados
    const [itensRes, osRes, financRes, clienteRes, pagtosRes] = await Promise.all([
      supabaseAdmin.from('venda_itens').select('id, venda_id, product_id, variant_id, item_tipo, descricao, detalhes_avulsos, quantity:quantidade, unit_price:valor_unitario, total:valor_total_item').in('venda_id', vendasIds),
      supabaseAdmin.from('service_orders').select('*, dependentes(full_name), oftalmologistas(nome_completo)').in('venda_id', vendasIds),
      supabaseAdmin.from('financiamento_loja').select('*, financiamento_parcelas(numero_parcela, valor_parcela, data_vencimento, status)').in('venda_id', vendasIds),
      supabaseAdmin.from('customers').select('full_name').eq('id', customerId).single(),
      supabaseAdmin.from('pagamentos').select('venda_id, forma_pagamento, parcelas').in('venda_id', vendasIds)
    ])


    const clienteNome = (clienteRes.data as any)?.full_name || 'Cliente'


    // 3. Monta o Dossiê
    const history: CustomerSaleHistory[] = vendas.map((v: any) => {

      // A. Itens

      const rawItens = (itensRes.data as any[])?.filter(i => i.venda_id === v.id) || []

      const itensFormatados = rawItens.map((i: any) => ({
        id: i.id,
        product_id: i.product_id ?? null,
        variant_id: i.variant_id ?? null,
        item_tipo: i.item_tipo ?? null,
        descricao: i.descricao,
        quantidade: i.quantity,
        valor_unitario: i.unit_price,
        valor_total: i.total
      }))

      // B. OS / Paciente
      const os = (osRes.data as any[])?.find(o => o.venda_id === v.id)

      let paciente = clienteNome
      if (os?.dependentes?.full_name) paciente = os.dependentes.full_name
      else if (os && !os.dependente_id) paciente = clienteNome

      // C. Financeiro & Forma de Pagamento

      const financ = (financRes.data as any[])?.find(f => f.venda_id === v.id)
      const pagamentosDaVenda = (pagtosRes.data as any[])?.filter(p => p.venda_id === v.id) || []


      let finStatus: 'Quitado' | 'Em dia' | 'Atrasado' = 'Quitado'
      let finResumo = '' // Ex: "3/5 Parc."
      let formaResumo = '' // Ex: "Pix", "Cartão 3x"
      let parcelasDetalhadas: any[] = []

      if (financ) {
        // Lógica Carnê
        const parcelas = financ.financiamento_parcelas || []
        parcelas.sort((a: any, b: any) => {
          const dateOrder = String(a.data_vencimento || '').localeCompare(String(b.data_vencimento || ''))
          return dateOrder || (Number(a.id) - Number(b.id))
        })

        parcelasDetalhadas = parcelas.map((p: any) => ({
          numero: p.numero_parcela,
          valor: p.valor_parcela,
          vencimento: p.data_vencimento,
          status: p.status
        }))

        const totalP = parcelas.length
        const pagas = parcelas.filter((p: any) => p.status === 'Pago').length
        const atrasadas = parcelas.filter((p: any) => p.status === 'Pendente' && new Date(p.data_vencimento) < new Date(new Date().setHours(0, 0, 0, 0))).length

        finResumo = `${pagas}/${totalP} Parc.`

        if (atrasadas > 0) finStatus = 'Atrasado'
        else if (pagas < totalP) finStatus = 'Em dia'
        else finStatus = 'Quitado'

        formaResumo = `Carnê (${totalP}x)`
      } else {
        // Lógica Pagamento Comum
        if (pagamentosDaVenda.length > 0) {
          // Pega a forma principal (ou concatena se tiver várias)
          const formasUnicas = Array.from(new Set(pagamentosDaVenda.map((p: any) => {
            const parc = p.parcelas > 1 ? ` ${p.parcelas}x` : ''
            return `${p.forma_pagamento}${parc}`
          })))
          formaResumo = formasUnicas.join(' + ')
        } else {
          formaResumo = 'Pendente'
        }
      }

      // D. Dados Técnicos (Mantido igual)
      let tecnicoData = null
      if (os) {
        tecnicoData = {
          tem_os: true,
          os_id: os.id,
          longe_od: `${os.receita_longe_od_esferico || ''} ${os.receita_longe_od_cilindrico || ''}`.trim() || '-',
          longe_oe: `${os.receita_longe_oe_esferico || ''} ${os.receita_longe_oe_cilindrico || ''}`.trim() || '-',
          adicao: os.receita_adicao || '-',
          medico: os.oftalmologistas?.nome_completo || 'Não informado'
        }
      }

      return {
        venda_id: v.id,
        data: v.created_at,
        valor_total: v.valor_final,
        status_venda: v.status,
        paciente_nome: paciente,
        itens: itensFormatados,
        financeiro: {
          tem_carne: !!financ,
          status_geral: finStatus,
          resumo_parcelas: finResumo,
          parcelas_detalhes: parcelasDetalhadas,
          forma_pagamento_resumo: formaResumo // Enviando pro front
        },
        tecnico: tecnicoData
      }
    })

    return { success: true, data: history }

  } catch (e: any) {
    console.error("Erro ao buscar histórico:", e)
    return { success: false, data: [] }
  }
}

// ================================================================
// 25. ACTION: BUSCAR HISTÃ“RICO DE RECEITAS (MODAL DE IMPORTAÃ‡ÃƒO)
// ================================================================
export type PrescriptionHistoryItem = {
  id: number
  source: 'service_order' | 'legacy_import'
  source_label: string
  created_at: string
  receita_longe_od_esferico: string | null
  receita_longe_od_cilindrico: string | null
  receita_longe_od_eixo: string | null
  receita_longe_oe_esferico: string | null
  receita_longe_oe_cilindrico: string | null
  receita_longe_oe_eixo: string | null
  receita_perto_od_esferico: string | null
  receita_perto_od_cilindrico: string | null
  receita_perto_od_eixo: string | null
  receita_perto_oe_esferico: string | null
  receita_perto_oe_cilindrico: string | null
  receita_perto_oe_eixo: string | null
  receita_adicao: string | null
  medida_dnp_od: string | null
  medida_dnp_oe: string | null
  service_description: string | null
  oftalmologistas: {
    nome_completo: string
  } | null
}

export async function getCustomerPrescriptionHistory(
  customerId: number,
  storeId: number,
  dependenteId: number | null
): Promise<PrescriptionHistoryItem[]> {
  const supabaseAdmin = createAdminClient()

  try {
    let query = supabaseAdmin
      .from('service_orders')
      .select(`
            id, created_at, venda_id, obs_os, data_receita, protocolo_fisico, venda_origem:vendas!service_orders_venda_id_fkey(import_source_system),
            receita_longe_od_esferico, receita_longe_od_cilindrico, receita_longe_od_eixo,
            receita_longe_oe_esferico, receita_longe_oe_cilindrico, receita_longe_oe_eixo,
            receita_perto_od_esferico, receita_perto_od_cilindrico, receita_perto_od_eixo,
            receita_perto_oe_esferico, receita_perto_oe_cilindrico, receita_perto_oe_eixo,
            receita_adicao, medida_dnp_od, medida_dnp_oe,
            oftalmologistas ( nome_completo )
        `)
      .eq('store_id', storeId)
      .eq('customer_id', customerId)
      // Inclui qualquer OS que tenha ao menos um campo óptico preenchido.
      .or([
        'receita_longe_od_esferico.not.is.null',
        'receita_longe_od_cilindrico.not.is.null',
        'receita_longe_oe_esferico.not.is.null',
        'receita_longe_oe_cilindrico.not.is.null',
        'receita_perto_od_esferico.not.is.null',
        'receita_perto_oe_esferico.not.is.null',
        'receita_adicao.not.is.null',
      ].join(','))
      .order('created_at', { ascending: false })

    // Se um dependente específico estiver selecionado, filtra por ele.
    // Se não (dependenteId é null), busca as receitas do Titular (onde dependente_id é null)
    if (dependenteId) {
      query = query.eq('dependente_id', dependenteId)
    } else {
      query = query.is('dependente_id', null)
    }

    const { data, error } = await query

    if (error) {
      console.error('Erro ao buscar histórico de receitas:', error)
      return []
    }

    const serviceOrderHistory = (data || []).map((item: any) => ({
      ...item,
      created_at: orderHistoryDate(item),
      source: 'service_order' as const,
      source_label: item.venda_origem?.import_source_system === 'ssotica' ? 'OS ' + item.protocolo_fisico + ' · SSÓtica' : 'OS anterior',
      service_description: item.venda_origem?.import_source_system === 'ssotica' ? item.obs_os : null,
    }))

    // Receitas migradas pertencem apenas ao titular: dependentes nao existiam no sistema legado.
    if (dependenteId) return serviceOrderHistory

    const { data: legacyData, error: legacyError } = await (supabaseAdmin
      .from('customer_prescription_history') as any)
      .select(`
        id, source_system, historical_sale_id, source_service_order_id, created_at, prescription_date, service_description,
        receita_longe_od_esferico, receita_longe_od_cilindrico, receita_longe_od_eixo,
        receita_longe_oe_esferico, receita_longe_oe_cilindrico, receita_longe_oe_eixo,
        receita_perto_od_esferico, receita_perto_od_cilindrico, receita_perto_od_eixo,
        receita_perto_oe_esferico, receita_perto_oe_cilindrico, receita_perto_oe_eixo,
        receita_adicao_od, receita_adicao_oe, medida_dnp_od, medida_dnp_oe
      `)
      .eq('store_id', storeId)
      .eq('customer_id', customerId)
      .order('prescription_date', { ascending: false })

    if (legacyError) {
      // A tabela ainda nao existe ate a migracao ser aplicada. O historico normal continua funcional.
      return serviceOrderHistory
    }

    const legacyHistory = (legacyData || []).filter((item: any) => {
      const order = linkedOrder(serviceOrderHistory, item)
      if (!order) return true
      order.service_description = mergeOrderNotes(order.service_description, importedPrescription(item).description)
      return false
    }).map((item: any) => {
      const imported = importedPrescription(item)
      return {
        ...item,
        created_at: imported.date,
        service_description: imported.description,
        receita_adicao: item.receita_adicao_od || item.receita_adicao_oe || null,
        oftalmologistas: null,
        source: 'legacy_import' as const,
        source_label: 'Sistema anterior',
      }
    })

    return [...serviceOrderHistory, ...legacyHistory]
      .sort((left, right) => (Date.parse(right.created_at) || 0) - (Date.parse(left.created_at) || 0)) as PrescriptionHistoryItem[]
  } catch (e) {
    return []
  }
}

// ... (imports)

// ================================================================
// 26. ACTION: BUSCAR PENDÃŠNCIAS (VERSÃƒO CORRIGIDA E LIMPA)
// ================================================================
// 27. ACTION: MARCAR PAGAMENTOS COMO IMPRESSOS
// ================================================================
export async function shouldStampReceiptReprint(paymentIds: number[]): Promise<boolean> {
  const ids = paymentIds.filter((id) => Number.isInteger(id) && id > 0)
  if (ids.length === 0) return false
  const supabaseAdmin = createAdminClient()
  const { data, error } = await (supabaseAdmin.from('pagamentos') as any)
    .select('parcela_id, receipt_printed_at')
    .in('id', ids)
  if (error) throw error
  return shouldStampGroupedReceipt(data || [])
}

export async function markPaymentsAsPrinted(
  paymentIds: number[]
): Promise<{ success: boolean }> {
  const supabaseAdmin = createAdminClient()
  try {
    await (supabaseAdmin.from('pagamentos') as any)
      .update({ receipt_printed_at: new Date().toISOString() })
      .in('id', paymentIds)

    return { success: true }
  } catch (e) {
    console.error("Erro ao marcar impressão:", e)
    return { success: false }
  }
}

// ... (mantenha o restante do arquivo como está)

// ================================================================
// 28. ACTION: BUSCAR ITENS COMPRADOS (PARA ASSISTÃŠNCIA)
// ================================================================
export type ItemComprado = {
  venda_item_id: number
  venda_id: number
  data_venda: string
  descricao: string
  product_id: number | null
  valor: number
}

export async function getItensCompradosPorCliente(storeId: number, customerId: number): Promise<ItemComprado[]> {
  const supabaseAdmin = createAdminClient()

  try {
    // Busca itens das últimas 20 vendas do cliente
    // Cast 'as any' para garantir os joins
    const { data, error } = await (supabaseAdmin.from('venda_itens') as any)
      .select(`
                id,
                descricao,
                product_id,
                valor_total_item,
                vendas!inner ( id, created_at, status )
            `)
      .eq('store_id', storeId)
      .eq('vendas.customer_id', customerId)
      .neq('vendas.status', 'Cancelada') // Ignora canceladas
      .order('id', { ascending: false })
      .limit(50)

    if (error) throw error

    return (data || []).map((i: any) => ({
      venda_item_id: i.id,
      venda_id: i.vendas.id,
      data_venda: i.vendas.created_at,
      descricao: i.descricao,
      product_id: i.product_id,
      valor: i.valor_total_item
    }))

  } catch (e) {
    console.error("Erro ao buscar compras:", e)
    return []
  }
}

// ================================================================
// 29. INTERNAL: ATUALIZAR RANKING DO CLIENTE (SILENCIOSO)
// ================================================================

export async function atualizarRankingCliente(clienteId: string) {
  const supabase = createClient()

  // 1. Soma o valor total das vendas fechadas desse cliente
  const { data: vendas, error } = await supabase
    .from('vendas')
    .select('valor_final')
    .eq('customer_id', clienteId)
    .eq('status', 'Fechada')
    .eq('is_historical_import', false)

  if (error) {
    console.error('Erro ao calcular ranking:', error)
    return
  }

  const totalGasto = vendas?.reduce((acc, v) => acc + (v.valor_final || 0), 0) || 0

  // 2. Define a nova classificação baseada no valor gasto
  let novoRanking = 'Bronze'
  if (totalGasto >= 5000) {
    novoRanking = 'Diamante'
  } else if (totalGasto >= 2500) {
    novoRanking = 'Ouro'
  } else if (totalGasto >= 1000) {
    novoRanking = 'Prata'
  }

  // 3. Atualiza o cliente na tabela 'customers'
  await supabase
    .from('customers')
    .update({ ranking: novoRanking })
    .eq('id', clienteId)
}

// ================================================================
// 30. ACTION: ATUALIZAR CAMPOS EXPERIMENTAIS (OBS E NF)
// ================================================================
export async function updateVendaExperimentalFields(
  vendaId: number,
  storeId: number,
  fields: { obs_geral?: string | null; nf_emitida?: boolean }
): Promise<{ success: boolean; message: string }> {
  const supabaseAdmin = createAdminClient()
  try {
    const { error } = await (supabaseAdmin.from('vendas') as any)
      .update(fields)
      .eq('id', vendaId)
      .eq('store_id', storeId)

    if (error) throw error

    revalidatePath(`/dashboard/loja/${storeId}/vendas`)
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/relatorios`, 'layout')
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/experimental`)
    
    return { success: true, message: 'Dados atualizados com sucesso.' }
  } catch (e: any) {
    console.error("Erro ao atualizar campos experimentais:", e)
    return { success: false, message: e.message }
  }
}

export async function updateVendaIndicatedBy(
  vendaId: number,
  storeId: number,
  rawName: string | null
): Promise<{
  success: boolean
  message: string
  data?: { indicado_por_status: 'informed' | 'none_explicit'; indicado_por: string | null }
}> {
  if (!Number.isSafeInteger(vendaId) || vendaId <= 0 || !Number.isSafeInteger(storeId) || storeId <= 0) {
    return { success: false, message: 'Venda ou loja inválida.' }
  }

  try {
    const { db, tenantId } = await operationalAccess({ storeId })

    const { data: featureSettings, error: featureError } = await (db.from('tenant_feature_settings') as any)
      .select('indicated_by_enabled')
      .eq('tenant_id', tenantId)
      .maybeSingle()

    if (featureError) {
      return { success: false, message: 'Não foi possível verificar as configurações da empresa.' }
    }
    if (featureSettings?.indicated_by_enabled !== true) {
      return { success: false, message: 'O campo "Indicado por" está desativado para esta empresa.' }
    }

    const { data: sale, error: saleError } = await (db.from('vendas') as any)
      .select('id, status, is_historical_import, indicado_por_status, indicado_por')
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .eq('tenant_id', tenantId)
      .maybeSingle()

    if (saleError) {
      return { success: false, message: 'Não foi possível consultar a venda.' }
    }
    if (!sale) {
      return { success: false, message: 'Venda não encontrada nesta loja.' }
    }
    if (sale.is_historical_import === true) {
      return { success: false, message: 'Não é possível alterar "Indicado por" em venda histórica importada.' }
    }
    if (sale.status !== 'Em Aberto') {
      return { success: false, message: 'Só é possível alterar "Indicado por" enquanto a venda estiver Em Aberto.' }
    }

    const candidate = parseIndicatedByInlineValue(rawName)
    const validation = validateIndicatedByInput(true, candidate)
    if (!validation.ok) {
      return { success: false, message: validation.message }
    }

    if (
      sale.indicado_por_status === validation.status &&
      (sale.indicado_por ?? null) === (validation.name ?? null)
    ) {
      return {
        success: true,
        message: 'Indicado por mantido.',
        data: {
          indicado_por_status: validation.status!,
          indicado_por: validation.name,
        },
      }
    }

    const { data: updated, error: updateError } = await (db.from('vendas') as any)
      .update({
        indicado_por_status: validation.status,
        indicado_por: validation.name,
      })
      .eq('id', vendaId)
      .eq('store_id', storeId)
      .eq('tenant_id', tenantId)
      .eq('status', 'Em Aberto')
      .select('id, indicado_por_status, indicado_por')
      .maybeSingle()

    if (updateError) {
      return { success: false, message: updateError.message || 'Erro ao atualizar "Indicado por".' }
    }
    if (!updated) {
      return { success: false, message: 'A venda não está mais Em Aberto para alterar "Indicado por".' }
    }

    revalidatePath(`/dashboard/loja/${storeId}/vendas`)
    revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/experimental`)
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/relatorios`, 'layout')
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/fechamento-diario`)

    return {
      success: true,
      message: validation.status === 'informed' ? 'Indicado por salvo.' : 'Marcado como "Não houve indicação".',
      data: {
        indicado_por_status: updated.indicado_por_status,
        indicado_por: updated.indicado_por,
      },
    }
  } catch (e: unknown) {
    console.error('Erro ao atualizar Indicado por:', e)
    return {
      success: false,
      message: e instanceof Error ? e.message : 'Erro ao atualizar "Indicado por".',
    }
  }
}


// ================================================================
// 31. ACTION: TRANSFERIR TITULARIDADE DA VENDA
// ================================================================
type TransferPerson = { id: number; name: string; birth: string | null }
export type TransferPreview = {
  revision: string
  patients: (TransferPerson & { orders: number[]; matches: number[] })[]
  targets: TransferPerson[]
}

type TransferInput = { vendaId: number; storeId: number; oldId: number; newId: number }
type TransferConfirmation = {
  revision: string
  choices: Record<string, string>
  reason: string
  token: string
}

async function runSaleTransfer(input: TransferInput, confirmation?: TransferConfirmation) {
  const { vendaId, storeId, oldId, newId } = input
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) throw new Error('Sessão expirada.')
  const profile = await getProfileByAdmin(user.id) as { tenant_id: string } | null
  if (!profile?.tenant_id) throw new Error('Perfil sem empresa vinculada.')
  const auth = confirmation && verifyEmployeeAuthorization(confirmation.token, {
    userId: user.id, tenantId: profile.tenant_id, storeId, purpose: 'sale_transfer',
    context: `transfer:${vendaId}:${oldId}:${newId}:${confirmation.revision}`,
  })
  if (confirmation && !auth) throw new Error('Autorização inválida ou expirada. Informe o PIN novamente.')
  const { data, error } = await (createAdminClient() as any).rpc('transfer_sale_holder', {
    p_user: user.id, p_store: storeId, p_sale: vendaId, p_old: oldId, p_new: newId,
    p_employee: auth?.employeeId ?? null, p_revision: confirmation?.revision ?? null,
    p_choices: confirmation?.choices ?? null, p_reason: confirmation?.reason ?? null,
  })
  if (error || !data) throw new Error(error?.code === 'P0001' ? error.message : 'Não foi possível validar a transferência. Confira a venda antes de tentar novamente.')
  return data
}

export async function previewSaleTransfer(input: TransferInput): Promise<{ preview: TransferPreview } | { error: string }> {
  try {
    return { preview: await runSaleTransfer(input) }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Erro ao consultar as OSs.' }
  }
}

export async function transferirTitularidadeVenda(input: TransferInput, confirmation: TransferConfirmation) {
  try {
    const result = await runSaleTransfer(input, confirmation)
    if (result.success !== true) throw new Error('Transferência não confirmada.')
    const { vendaId, storeId, oldId, newId } = input
    const base = `/dashboard/loja/${storeId}`
    revalidatePath(`${base}/vendas/${vendaId}`)
    revalidatePath(`${base}/vendas/${vendaId}/experimental`)
    revalidatePath(`${base}/vendas`)
    for (const id of [oldId, newId]) revalidatePath(`${base}/cliente/${id}/historico`)
    return { success: true, message: 'Titularidade transferida com sucesso!' }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Erro ao transferir a venda.' }
  }
}
