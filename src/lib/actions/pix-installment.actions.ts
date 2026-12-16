'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getInstallmentOutstanding } from '@/lib/installment-balance'
import { getStoreProfile } from '@/lib/actions/store.actions'
import {
  cancelSicrediImmediateCharge,
  createSicrediImmediateCharge,
  getSicrediPixAccessToken,
  getSicrediImmediateCharge,
  SicrediPixHttpError,
  type SicrediImmediateCharge,
} from '@/lib/pix/sicredi-client.server'
import type { StoreSettings } from '@/lib/store-modules'
import { sendManualWhatsApp } from '@/lib/actions/manual-whatsapp.actions'
import { isSicrediPilotStoreCnpj } from '@/lib/pix/sicredi-availability'
import { verifyEmployeeAuthorization } from '@/lib/server/employee-authorization'
import { extractVerifiedSicrediSettlement, formatSaoPauloDateKey } from '@/lib/pix/sicredi-settlement'

type PixChargeStatus = 'CREATING' | 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'DIVERGENT' | 'ERROR'

export type PixInstallmentCharge = {
  id: number
  installmentId: number
  txid: string
  status: PixChargeStatus
  amount: number
  interestAmount: number
  strategy: 'quitacao_total' | 'baixa_parcial' | 'somar_proxima'
  pixCopyPaste: string | null
  location: string | null
  expiresAt: string | null
  createdAt: string
  paidAt: string | null
  settlementStatus: 'PENDING' | 'COMPLETED' | 'ERROR'
  settledAt: string | null
  settlementPaymentIds?: number[]
}

type ActionResult<T = undefined> = { success: true; data: T } | { success: false; message: string }
type AccessProfile = { role: string; store_id: number | null; tenant_id: string | null }
const CREATION_RECOVERY_DELAY_MS = 2 * 60 * 1000
const NOT_FOUND_CONFIRMATION_DELAY_MS = 30 * 1000

const CreateChargeSchema = z.object({
  storeId: z.number().int().positive(),
  installmentId: z.number().int().positive(),
  amount: z.number().positive().finite(),
  interestAmount: z.number().min(0).finite().default(0),
  strategy: z.enum(['quitacao_total', 'baixa_parcial', 'somar_proxima']),
  authorizationToken: z.string().min(20),
})

const ChargeActionSchema = z.object({
  storeId: z.number().int().positive(),
  chargeId: z.number().int().positive(),
})

const AuthorizedChargeActionSchema = ChargeActionSchema.extend({
  authorizationToken: z.string().min(20),
})

function toNumber(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function serializeCharge(row: any): PixInstallmentCharge {
  return {
    id: Number(row.id),
    installmentId: Number(row.installment_id),
    txid: String(row.txid),
    status: row.status as PixChargeStatus,
    amount: toNumber(row.amount),
    interestAmount: toNumber(row.interest_amount),
    strategy: row.strategy as PixInstallmentCharge['strategy'],
    pixCopyPaste: typeof row.pix_copy_paste === 'string' ? row.pix_copy_paste : null,
    location: typeof row.location === 'string' ? row.location : null,
    expiresAt: typeof row.expires_at === 'string' ? row.expires_at : null,
    createdAt: String(row.created_at),
    paidAt: typeof row.paid_at === 'string' ? row.paid_at : null,
    settlementStatus: (row.settlement_status || 'PENDING') as PixInstallmentCharge['settlementStatus'],
    settledAt: typeof row.settled_at === 'string' ? row.settled_at : null,
    settlementPaymentIds: Array.isArray(row.settlement_payment_ids)
      ? row.settlement_payment_ids.map(Number).filter(Number.isSafeInteger)
      : undefined,
  }
}

async function getSettlementPaymentIds(admin: any, row: any) {
  const operationId = Number(row.settlement_operation_id)
  if (!Number.isSafeInteger(operationId) || operationId <= 0) return []

  const { data, error } = await admin
    .from('pagamentos')
    .select('id')
    .eq('receipt_operation_id', operationId)
    .order('id', { ascending: true })
  if (error) {
    // A baixa ja foi confirmada pela transacao idempotente. A indisponibilidade
    // desta consulta nao pode fazer a interface tratar a cobranca como pendente.
    console.error('Baixa Pix concluida, mas o recibo nao foi localizado.', error)
    return []
  }
  return (data || []).map((payment: { id: unknown }) => Number(payment.id)).filter(Number.isSafeInteger)
}

function pixChargesTable(admin: any) {
  return admin.from('pix_installment_charges') as any
}

function isRetryableSicrediAvailabilityError(message: string) {
  const httpStatus = Number(message.match(/\(HTTP (\d{3})\)/)?.[1])
  return /tempo limite|falha de conexao mTLS/i.test(message)
    || httpStatus === 408
    || httpStatus === 429
    || httpStatus >= 500
}

async function ensureSicrediIsAvailableBeforeChargeCreation() {
  try {
    await getSicrediPixAccessToken()
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (isRetryableSicrediAvailabilityError(message)) {
      throw new Error('Nao foi possivel conectar ao Sicredi agora. Nenhuma cobranca foi criada; tente novamente em alguns instantes.')
    }
    throw new Error('Nao foi possivel autenticar no Sicredi. A configuracao da integracao precisa ser verificada antes de uma nova tentativa.')
  }
}

function createAuthorizationContext(input: {
  installmentId: number
  amount: number
  interestAmount: number
  strategy: 'quitacao_total' | 'baixa_parcial' | 'somar_proxima'
}) {
  return `${input.installmentId}:${input.amount.toFixed(2)}:${input.interestAmount.toFixed(2)}:${input.strategy}`
}

function mapSicrediStatus(status: string, expiresAt: string | null, remoteStatusIsAuthoritative = false): PixChargeStatus {
  if (status === 'CONCLUIDA') return 'PAID'
  if (status === 'REMOVIDA_PELO_USUARIO_RECEBEDOR') return 'CANCELLED'
  if (remoteStatusIsAuthoritative && status === 'ATIVA') return 'PENDING'
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return 'EXPIRED'
  return 'PENDING'
}

async function requireStoreAccess(storeId: number) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuario nao autenticado.')

  const profile = await getProfileByAdmin(user.id) as AccessProfile | null
  const admin = createAdminClient()
  const { data: store, error: storeError } = await (admin.from('stores') as any)
    .select('id, tenant_id')
    .eq('id', storeId)
    .maybeSingle()
  if (
    !profile?.tenant_id
    || storeError
    || !store
    || store.tenant_id !== profile.tenant_id
    || (profile.role !== 'admin' && profile.store_id !== storeId)
  ) {
    throw new Error('Acesso negado para esta loja.')
  }

  return { userId: user.id, profile, admin }
}

async function assertEmployeeBelongsToStore(admin: any, employeeId: number, storeId: number) {
  const { data: employee, error } = await admin
    .from('employees')
    .select('id, store_id, is_active')
    .eq('id', employeeId)
    .eq('store_id', storeId)
    .maybeSingle()
  if (error || !employee?.is_active) throw new Error('Funcionário autorizador invalido para esta loja.')
}

async function getInstallmentContext(admin: any, storeId: number, installmentId: number) {
  const { data: installment, error: installmentError } = await admin
    .from('financiamento_parcelas')
    .select('id, tenant_id, store_id, financiamento_id, numero_parcela, data_vencimento, valor_parcela, valor_pago, valor_transferido_entrada, valor_transferido_saida, valor_renegociado_saida, status, customer_id')
    .eq('id', installmentId)
    .eq('store_id', storeId)
    .maybeSingle()
  if (installmentError || !installment) throw new Error('Parcela nao encontrada para esta loja.')
  if (String(installment.status).toLowerCase() === 'pago') throw new Error('Esta parcela ja esta paga.')

  const { data: financing, error: financingError } = await admin
    .from('financiamento_loja')
    .select('id, venda_id, customer_id')
    .eq('id', installment.financiamento_id)
    .maybeSingle()
  if (financingError || !financing) throw new Error('Financiamento da parcela nao encontrado.')

  const { data: financingInstallments, error: financingInstallmentsError } = await admin
    .from('financiamento_parcelas')
    .select('id, numero_parcela, valor_parcela, valor_pago, valor_transferido_entrada, valor_transferido_saida, valor_renegociado_saida, status')
    .eq('financiamento_id', installment.financiamento_id)
    .eq('store_id', storeId)
    .order('numero_parcela', { ascending: true })
    .order('id', { ascending: true })
  if (financingInstallmentsError) throw new Error('Nao foi possivel conferir o saldo das parcelas deste carne.')

  return { installment, financing, financingInstallments: financingInstallments || [] }
}

function revalidateInstallmentPaths(storeId: number) {
  revalidatePath(`/dashboard/loja/${storeId}`)
  revalidatePath(`/dashboard/loja/${storeId}/cobranca`)
  revalidatePath(`/dashboard/loja/${storeId}/financeiro/parcelas`)
  revalidatePath(`/dashboard/loja/${storeId}/reports/parcelamento`)
}

async function expireLocalChargeIfNeeded(admin: any, row: any) {
  if (row.status === 'PENDING' && row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    const { data, error } = await pixChargesTable(admin)
      .update({ status: 'EXPIRED', updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('status', 'PENDING')
      .select('*')
      .maybeSingle()
    if (!error && data) return data

    // O webhook pode ter confirmado o pagamento entre a leitura e o UPDATE.
    // Nesse caso, devolvemos o estado atual em vez de sobrescrever PAID.
    const { data: current, error: currentError } = await pixChargesTable(admin)
      .select('*')
      .eq('id', row.id)
      .maybeSingle()
    if (!currentError && current) return current
  }
  return row
}

async function reconcileChargeWithSicredi(admin: any, row: any) {
  const remote = await getSicrediImmediateCharge(row.txid)
  const status = mapSicrediStatus(remote.status, row.expires_at || null, true)
  const verifiedSettlement = status === 'PAID' ? extractVerifiedSicrediSettlement(remote.raw, row.amount, row.txid) : null
  const { data: updated, error } = await pixChargesTable(admin)
    .update({
      status,
      pix_copy_paste: remote.pixCopyPaste || row.pix_copy_paste,
      location: remote.location || row.location,
      paid_at: status === 'PAID' ? verifiedSettlement?.settledAtIso || row.paid_at || new Date().toISOString() : row.paid_at,
      provider_settled_at: verifiedSettlement?.settledAtIso || row.provider_settled_at || null,
      provider_end_to_end_id: verifiedSettlement?.endToEndId || row.provider_end_to_end_id || null,
      provider_settlement_amount: verifiedSettlement?.settlementAmount ?? row.provider_settlement_amount ?? null,
      settlement_date_origin: verifiedSettlement?.dateOrigin || row.settlement_date_origin || null,
      provider_response: remote.raw,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .select('*')
    .single()
  if (error || !updated) throw new Error('Nao foi possivel atualizar o status da cobranca Pix.')
  if (status === 'PAID') return settleConfirmedPixCharge(admin, updated)
  return updated
}

async function settleConfirmedPixCharge(admin: any, row: any) {
  if (row.status !== 'PAID' || row.settlement_status === 'COMPLETED') return row
  if (!row.created_by_employee_id) {
    throw new Error('A cobranca Pix nao possui funcionario responsavel para registrar a baixa.')
  }

  const receivedAmount = Number(row.amount)
  const interestAmount = Number(row.interest_amount || 0)
  const idempotencyKey = String(row.settlement_idempotency_key || '')
  if (!idempotencyKey) throw new Error('A cobranca Pix nao possui chave de idempotencia para a baixa.')

  const { data: result, error: settlementError } = await admin.rpc('receive_installment_payment', {
    p_installment_id: Number(row.installment_id),
    p_sale_id: Number(row.venda_id),
    p_store_id: Number(row.store_id),
    p_employee_id: Number(row.created_by_employee_id),
    p_user_id: row.created_by_user_id || null,
    p_tenant_id: row.tenant_id,
    p_received_amount: receivedAmount,
    p_interest_amount: interestAmount,
    p_received_on: (() => {
      const verified = extractVerifiedSicrediSettlement(row.provider_response, receivedAmount, row.txid)
      if (verified) return verified.businessDateSaoPaulo
      return formatSaoPauloDateKey(row.paid_at || new Date())
    })(),
    p_strategy: row.strategy,
    p_receipts: {
      idempotency_key: idempotencyKey,
      items: [{ forma_pagamento: 'Pix Sicredi', valor: receivedAmount }],
    },
  })

  if (settlementError || !result) {
    const safeError = String(settlementError?.message || 'Nao foi possivel registrar a baixa automatica.').slice(0, 500)
    // Webhook e consulta manual podem alcançar a mesma chave de idempotência.
    // Enquanto a primeira transação ainda não gravou o resultado, a segunda
    // recebe este retorno transitório e não deve marcar a baixa como erro.
    if (/ainda esta sendo processado/i.test(safeError)) return row
    await pixChargesTable(admin)
      .update({
        settlement_status: 'ERROR',
        provider_response: { ...(row.provider_response || {}), settlement_error: safeError },
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)
    throw new Error('Pagamento confirmado, mas nao foi possivel concluir a baixa automatica. A cobranca ficou marcada para reprocessamento.')
  }

  const operationId = result.operation_id ? Number(result.operation_id) : null
  const { data: settled, error: settledError } = await pixChargesTable(admin)
    .update({
      settlement_status: 'COMPLETED',
      settlement_operation_id: operationId,
      settled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .in('settlement_status', ['PENDING', 'ERROR'])
    .select('*')
    .maybeSingle()
  if (settledError) throw new Error('Baixa concluida, mas nao foi possivel finalizar o controle da cobranca Pix.')
  if (!settled) {
    const { data: latest, error: latestError } = await pixChargesTable(admin)
      .select('*')
      .eq('id', row.id)
      .maybeSingle()
    if (latestError || !latest) throw new Error('Baixa concluida, mas nao foi possivel finalizar o controle da cobranca Pix.')
    return latest
  }
  return settled
}

function extractWebhookTxids(payload: unknown) {
  const candidates = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { pix?: unknown[] }).pix)
      ? (payload as { pix: unknown[] }).pix
      : [payload]

  return Array.from(new Set(candidates
    .map((item) => item && typeof item === 'object' ? String((item as { txid?: unknown }).txid || '').trim() : '')
    .filter((txid) => /^[A-Za-z0-9]{26,35}$/.test(txid))
  )).slice(0, 20)
}

export async function processSicrediPixWebhookPayload(payload: unknown) {
  const txids = extractWebhookTxids(payload)
  if (txids.length === 0) return { processed: 0, ignored: 0 }

  const admin = createAdminClient()
  let processed = 0
  let ignored = 0
  for (const txid of txids) {
    const { data: row, error } = await pixChargesTable(admin)
      .select('*')
      .eq('txid', txid)
      .maybeSingle()
    if (error) throw error
    if (!row) {
      const { processSicrediPixSaleWebhook } = await import('@/lib/actions/pix-sale.actions')
      if (await processSicrediPixSaleWebhook(txid)) processed += 1
      else ignored += 1
      continue
    }
    await reconcileChargeWithSicredi(admin, row)
    processed += 1
  }
  return { processed, ignored }
}

function getSicrediPixKey() {
  const pixKey = process.env.SICREDI_PIX_PROD_PIX_KEY?.trim()
  if (!pixKey) throw new Error('Configuracao Sicredi ausente: SICREDI_PIX_PROD_PIX_KEY.')
  return pixKey
}

async function finalizeCreatingCharge(admin: any, row: any, charge: SicrediImmediateCharge) {
  if (charge.txid !== row.txid) {
    throw new Error('O Sicredi retornou um txid diferente da reserva local.')
  }
  const createdAt = charge.createdAt ? new Date(charge.createdAt) : new Date()
  const expiresAt = charge.expirationSeconds
    ? new Date(createdAt.getTime() + charge.expirationSeconds * 1000).toISOString()
    : row.expires_at || null
  const { data: updated, error } = await pixChargesTable(admin)
    .update({
      status: mapSicrediStatus(charge.status, expiresAt),
      pix_copy_paste: charge.pixCopyPaste,
      location: charge.location,
      expires_at: expiresAt,
      provider_response: charge.raw,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('status', 'CREATING')
    .select('*')
    .single()
  if (error || !updated) throw new Error('Falha ao registrar a cobranca no sistema.')
  return updated
}

async function recoverCreatingCharge(admin: any, row: any) {
  const createdAt = new Date(row.created_at).getTime()
  if (!Number.isFinite(createdAt) || Date.now() - createdAt < CREATION_RECOVERY_DELAY_MS) {
    throw new Error('A geracao ainda esta em andamento. Aguarde dois minutos antes de tentar recuperar.')
  }
  if (!/^[A-Za-z0-9]{26,35}$/.test(String(row.txid))) {
    throw new Error('Esta reserva antiga nao possui um txid recuperavel. Solicite suporte para analisar a cobranca antes de liberar a parcela.')
  }

  try {
    const remote = await getSicrediImmediateCharge(row.txid)
    return finalizeCreatingCharge(admin, row, remote)
  } catch (error) {
    if (!(error instanceof SicrediPixHttpError) || error.statusCode !== 404) throw error
  }

  const remainingSeconds = Math.floor((new Date(row.expires_at || 0).getTime() - Date.now()) / 1000)
  if (!Number.isFinite(remainingSeconds) || remainingSeconds < 60) {
    await pixChargesTable(admin)
      .update({ status: 'ERROR', updated_at: new Date().toISOString(), provider_response: { reservation: false, error: 'Reserva expirada antes da criacao remota.' } })
      .eq('id', row.id)
      .eq('status', 'CREATING')
    throw new Error('A reserva expirou antes de concluir a geracao. Verifique se nao existe cobranca no Sicredi antes de iniciar uma nova.')
  }

  const remote = await createSicrediImmediateCharge({
    txid: row.txid,
    pixKey: getSicrediPixKey(),
    amount: Number(row.amount),
    expirationSeconds: remainingSeconds,
    payerRequest: `Parcela da venda ${row.venda_id}`,
    additionalInfo: [
      { name: 'Venda', value: String(row.venda_id) },
      { name: 'Parcela', value: String(row.installment_id) },
    ],
  })
  return finalizeCreatingCharge(admin, row, remote)
}

export async function getPixProviderForStore(storeId: number): Promise<'manual' | 'sicredi'> {
  try {
    await requireStoreAccess(storeId)
    const store = await getStoreProfile(storeId)
    if (!isSicrediPilotStoreCnpj(store?.cnpj)) return 'manual'
    const provider = (store?.settings as StoreSettings | null)?.pix_provider
    return provider === 'sicredi' ? 'sicredi' : 'manual'
  } catch {
    return 'manual'
  }
}

export async function getPixChargesForInstallments(
  storeId: number,
  installmentIds: number[],
): Promise<Record<number, PixInstallmentCharge>> {
  if (!installmentIds.length) return {}
  try {
    const { admin } = await requireStoreAccess(storeId)
    const { data, error } = await pixChargesTable(admin)
      .select('*')
      .eq('store_id', storeId)
      .in('installment_id', installmentIds)
      .order('created_at', { ascending: false })
    if (error) throw error

    const byInstallment: Record<number, PixInstallmentCharge> = {}
    for (const row of data || []) {
      const current = await expireLocalChargeIfNeeded(admin, row)
      const installmentId = Number(current.installment_id)
      if (!byInstallment[installmentId]) byInstallment[installmentId] = serializeCharge(current)
    }
    return byInstallment
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : 'Nao foi possivel consultar as cobrancas Pix.')
  }
}

export async function getPixInstallmentCharge(
  storeId: number,
  chargeId: number,
): Promise<ActionResult<PixInstallmentCharge | null>> {
  try {
    const { admin } = await requireStoreAccess(storeId)
    const { data: row, error } = await pixChargesTable(admin)
      .select('*')
      .eq('id', chargeId)
      .eq('store_id', storeId)
      .maybeSingle()
    if (error) throw error
    if (!row) return { success: true, data: null }

    const serialized = serializeCharge(row)
    if (serialized.status === 'PAID' && serialized.settlementStatus === 'COMPLETED') {
      serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, row)
    }
    return { success: true, data: serialized }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Nao foi possivel consultar a cobranca Pix.',
    }
  }
}

export async function createPixInstallmentCharge(input: z.input<typeof CreateChargeSchema>): Promise<ActionResult<PixInstallmentCharge>> {
  try {
    const data = CreateChargeSchema.parse(input)
    const { admin, userId, profile } = await requireStoreAccess(data.storeId)

    const store = await getStoreProfile(data.storeId)
    if (!isSicrediPilotStoreCnpj(store?.cnpj)) {
      throw new Error('A integração Sicredi está liberada somente para a Ótica Ocular.')
    }
    const settings = (store?.settings as StoreSettings | null)
    if (settings?.pix_provider !== 'sicredi') {
      throw new Error('A integração Pix Sicredi não está habilitada para esta loja.')
    }

    const { installment, financing, financingInstallments } = await getInstallmentContext(admin, data.storeId, data.installmentId)
    const authorizationTenantId = profile.tenant_id
    if (!authorizationTenantId) throw new Error('Perfil sem empresa vinculada.')
    const authorization = verifyEmployeeAuthorization(data.authorizationToken, {
      userId,
      tenantId: authorizationTenantId,
      storeId: data.storeId,
      purpose: 'pix_charge_create',
      context: createAuthorizationContext(data),
    })
    if (!authorization) throw new Error('Autorizacao expirada ou invalida. Informe novamente o PIN para gerar o Pix.')
    await assertEmployeeBelongsToStore(admin, authorization.employeeId, data.storeId)
    const tenantId = installment.tenant_id || store?.tenant_id
    if (!tenantId) throw new Error('Tenant da loja não encontrado para registrar a cobrança Pix.')
    const outstanding = getInstallmentOutstanding(installment)
    const principalAmount = data.amount - data.interestAmount
    if (principalAmount <= 0) throw new Error('Os juros nao podem ser iguais ou maiores que o valor cobrado.')
    if (principalAmount < outstanding - 0.01 && data.strategy === 'quitacao_total') {
      throw new Error('Escolha como tratar o saldo restante da parcela.')
    }
    const subsequentInstallments = financingInstallments.filter((candidate: any) => (
      Number(candidate.numero_parcela) > Number(installment.numero_parcela)
      && String(candidate.status || '').toLocaleLowerCase('pt-BR') === 'pendente'
      && getInstallmentOutstanding(candidate) > 0
    ))
    if (principalAmount < outstanding - 0.01 && data.strategy === 'somar_proxima' && subsequentInstallments.length === 0) {
      throw new Error('Nao existe uma proxima parcela pendente para receber o saldo restante.')
    }
    const allocatableBalance = outstanding + subsequentInstallments.reduce(
      (total: number, candidate: any) => total + getInstallmentOutstanding(candidate),
      0,
    )
    if (principalAmount > allocatableBalance + 0.01) {
      throw new Error('O valor do Pix ultrapassa o saldo total desta parcela e das parcelas seguintes.')
    }
    const resolvedStrategy = principalAmount < outstanding - 0.01 ? data.strategy : 'quitacao_total'

    const { data: latestRows, error: latestError } = await pixChargesTable(admin)
      .select('*')
      .eq('installment_id', data.installmentId)
      .order('created_at', { ascending: false })
      .limit(1)
    if (latestError) throw new Error('Nao foi possivel verificar cobrancas Pix anteriores.')
    const latest = latestRows?.[0] || null
    if (latest?.status === 'CREATING') {
      const recovered = await recoverCreatingCharge(admin, latest)
      revalidateInstallmentPaths(data.storeId)
      return { success: true, data: serializeCharge(recovered) }
    }
    if (latest?.status === 'PAID' && latest.settlement_status !== 'COMPLETED') {
      const settled = await settleConfirmedPixCharge(admin, latest)
      const serialized = serializeCharge(settled)
      if (serialized.settlementStatus === 'COMPLETED') {
        serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, settled)
      }
      revalidateInstallmentPaths(data.storeId)
      return { success: true, data: serialized }
    }
    if (latest?.status === 'ERROR' || latest?.status === 'DIVERGENT') {
      throw new Error('Existe uma cobranca Pix anterior que precisa ser conferida antes de gerar outro QR Code. Use "Conferir situacao".')
    }
    if (latest?.status === 'PENDING' || latest?.status === 'EXPIRED') {
      // Uma cobranca que ja venceu localmente nao pode voltar a ficar ativa.
      // Nao dependemos de uma nova consulta ao Sicredi para liberar a proxima
      // emissao: em HML o QR vencido pode deixar de ser consultavel.
      const locallyExpired = await expireLocalChargeIfNeeded(admin, latest)
      const current = locallyExpired.status === 'EXPIRED'
        ? locallyExpired
        : locallyExpired.status === 'PENDING'
          ? await reconcileChargeWithSicredi(admin, locallyExpired)
          : locallyExpired
      if (current.status === 'PENDING') return { success: true, data: serializeCharge(current) }
      if (current.status === 'PAID') {
        const serialized = serializeCharge(current)
        if (serialized.settlementStatus === 'COMPLETED') {
          serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, current)
        }
        return { success: true, data: serialized }
      }
    }

    const pixKey = getSicrediPixKey()
    // A autenticacao e conferida antes da reserva. Assim, timeout ou falha de
    // conexao aqui ainda nao podem ter criado uma cobranca remota e a proxima
    // tentativa pode ser orientada com seguranca.
    await ensureSicrediIsAvailableBeforeChargeCreation()

    const configuredExpiration = Number(process.env.SICREDI_PIX_PROD_CHARGE_EXPIRATION_SECONDS || 86_400)
    const expirationSeconds = Number.isInteger(configuredExpiration) && configuredExpiration >= 60 ? configuredExpiration : 86_400
    const reservationExpiresAt = new Date(Date.now() + expirationSeconds * 1000).toISOString()
    const reservationTxid = randomUUID().replace(/-/g, '')
    const { data: reservation, error: reservationError } = await pixChargesTable(admin)
      .insert({
        tenant_id: tenantId,
        store_id: data.storeId,
        customer_id: installment.customer_id || financing.customer_id || null,
        venda_id: financing.venda_id,
        financiamento_id: installment.financiamento_id,
        installment_id: installment.id,
        provider: 'sicredi',
        txid: reservationTxid,
        status: 'CREATING',
        settlement_idempotency_key: randomUUID(),
        amount: data.amount.toFixed(2),
        interest_amount: data.interestAmount.toFixed(2),
        strategy: resolvedStrategy,
        expires_at: reservationExpiresAt,
        created_by_employee_id: authorization.employeeId,
        created_by_user_id: userId,
        provider_response: { reservation: true },
      })
      .select('*')
      .single()
    if (reservationError || !reservation) {
      if (reservationError?.code === '23505') {
        throw new Error('Outra geracao de Pix ja esta em andamento para esta parcela. Atualize a tela antes de tentar novamente.')
      }
      throw new Error('Nao foi possivel reservar a geracao da cobranca Pix.')
    }

    let charge: SicrediImmediateCharge | null = null
    try {
      charge = await createSicrediImmediateCharge({
        txid: reservation.txid,
        pixKey,
        amount: data.amount,
        expirationSeconds,
        payerRequest: `Parcela ${installment.numero_parcela} da venda ${financing.venda_id}`,
        additionalInfo: [
          { name: 'Venda', value: String(financing.venda_id) },
          { name: 'Parcela', value: String(installment.numero_parcela) },
        ],
      })
      if (!charge.pixCopyPaste) throw new Error('O Sicredi nao retornou o codigo Pix copia e cola.')

      const inserted = await finalizeCreatingCharge(admin, reservation, charge)

      revalidateInstallmentPaths(data.storeId)
      return { success: true, data: serializeCharge(inserted) }
    } catch (error) {
      try {
        if (charge) await cancelSicrediImmediateCharge(charge.txid)
      } catch {
        // A cobranca remota pode precisar ser cancelada manualmente pelo suporte.
      }
      const safeError = error instanceof Error
        ? error.message.slice(0, 500)
        : 'Erro desconhecido durante a geracao da cobranca Pix.'
      await pixChargesTable(admin)
        .update({
          status: 'ERROR',
          updated_at: new Date().toISOString(),
          provider_response: { reservation: false, error: safeError },
        })
        .eq('id', reservation.id)
      throw new Error('Nao foi possivel concluir a geracao da cobranca Pix. Se uma cobranca remota foi criada, tentamos cancela-la automaticamente; confira o status antes de tentar novamente.')
    }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Nao foi possivel gerar a cobrança Pix.' }
  }
}

export async function refreshPixInstallmentCharge(input: z.input<typeof ChargeActionSchema>): Promise<ActionResult<PixInstallmentCharge>> {
  try {
    const data = ChargeActionSchema.parse(input)
    const { admin } = await requireStoreAccess(data.storeId)
    const { data: row, error } = await pixChargesTable(admin)
      .select('*')
      .eq('id', data.chargeId)
      .eq('store_id', data.storeId)
      .maybeSingle()
    if (error || !row) throw new Error('Cobrança Pix não encontrada.')

    if (row.status === 'PAID') {
      const settled = row.settlement_status === 'COMPLETED'
        ? row
        : await settleConfirmedPixCharge(admin, row)
      revalidateInstallmentPaths(data.storeId)
      const serialized = serializeCharge(settled)
      if (serialized.settlementStatus === 'COMPLETED') {
        serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, settled)
      }
      return { success: true, data: serialized }
    }

    const locallyExpired = await expireLocalChargeIfNeeded(admin, row)
    if (locallyExpired.status === 'PAID') {
      const settled = locallyExpired.settlement_status === 'COMPLETED'
        ? locallyExpired
        : await settleConfirmedPixCharge(admin, locallyExpired)
      revalidateInstallmentPaths(data.storeId)
      const serialized = serializeCharge(settled)
      if (serialized.settlementStatus === 'COMPLETED') {
        serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, settled)
      }
      return { success: true, data: serialized }
    }
    if (locallyExpired.status === 'EXPIRED') {
      revalidateInstallmentPaths(data.storeId)
      return { success: true, data: serializeCharge(locallyExpired) }
    }

    let updated: any
    try {
      updated = await reconcileChargeWithSicredi(admin, locallyExpired)
    } catch (error) {
      // Uma reserva que falhou pode nunca ter chegado ao Sicredi. So liberamos
      // nova emissao depois de duas confirmacoes separadas de que o txid nao existe.
      if (locallyExpired.status !== 'ERROR' || !(error instanceof SicrediPixHttpError) || error.statusCode !== 404) throw error

      const now = new Date()
      const previousNotFoundAt = Date.parse(String(locallyExpired.provider_response?.recovery_not_found_at || ''))
      if (!Number.isFinite(previousNotFoundAt) || now.getTime() - previousNotFoundAt < NOT_FOUND_CONFIRMATION_DELAY_MS) {
        const { data: awaitingConfirmation, error: confirmationError } = await pixChargesTable(admin)
          .update({
            provider_response: {
              ...(locallyExpired.provider_response || {}),
              recovery_not_found_at: now.toISOString(),
              recovery: 'Primeira consulta nao localizou a cobranca; aguardando nova confirmacao.',
            },
            updated_at: now.toISOString(),
          })
          .eq('id', locallyExpired.id)
          .eq('status', 'ERROR')
          .select('*')
          .single()
        if (confirmationError || !awaitingConfirmation) throw new Error('Nao foi possivel registrar a conferencia da cobranca com erro.')
        revalidateInstallmentPaths(data.storeId)
        return { success: true, data: serializeCharge(awaitingConfirmation) }
      }

      const { data: cancelled, error: cancelError } = await pixChargesTable(admin)
        .update({
          status: 'CANCELLED',
          cancelled_at: new Date().toISOString(),
          provider_response: {
            ...(locallyExpired.provider_response || {}),
            recovery: 'Cobrança não localizada no Sicredi; reserva local liberada para nova emissão.',
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', locallyExpired.id)
        .eq('status', 'ERROR')
        .select('*')
        .single()
      if (cancelError || !cancelled) throw new Error('Não foi possível liberar a reserva local da cobrança com erro.')
      updated = cancelled
    }

    revalidateInstallmentPaths(data.storeId)
    const serialized = serializeCharge(updated)
    if (serialized.status === 'PAID' && serialized.settlementStatus === 'COMPLETED') {
      serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, updated)
    }
    return { success: true, data: serialized }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Nao foi possivel consultar a cobrança Pix.' }
  }
}

export async function recoverPixInstallmentCharge(input: z.input<typeof AuthorizedChargeActionSchema>): Promise<ActionResult<PixInstallmentCharge>> {
  try {
    const data = AuthorizedChargeActionSchema.parse(input)
    const { admin, userId, profile } = await requireStoreAccess(data.storeId)
    const authorizationTenantId = profile.tenant_id
    if (!authorizationTenantId) throw new Error('Perfil sem empresa vinculada.')
    const authorization = verifyEmployeeAuthorization(data.authorizationToken, {
      userId,
      tenantId: authorizationTenantId,
      storeId: data.storeId,
      purpose: 'pix_charge_recover',
      context: String(data.chargeId),
    })
    if (!authorization) throw new Error('Autorizacao expirada ou invalida. Informe novamente o PIN para recuperar a geracao.')
    await assertEmployeeBelongsToStore(admin, authorization.employeeId, data.storeId)

    const { data: row, error } = await pixChargesTable(admin)
      .select('*')
      .eq('id', data.chargeId)
      .eq('store_id', data.storeId)
      .maybeSingle()
    if (error || !row) throw new Error('Cobrança Pix não encontrada.')
    if (row.status !== 'CREATING') throw new Error('Esta cobrança não está aguardando recuperação.')

    const recovered = await recoverCreatingCharge(admin, row)
    revalidateInstallmentPaths(data.storeId)
    return { success: true, data: serializeCharge(recovered) }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Nao foi possivel recuperar a geracao da cobranca Pix.' }
  }
}

export async function cancelPixInstallmentCharge(input: z.input<typeof AuthorizedChargeActionSchema>): Promise<ActionResult<PixInstallmentCharge>> {
  try {
    const data = AuthorizedChargeActionSchema.parse(input)
    const { admin, userId, profile } = await requireStoreAccess(data.storeId)
    const authorizationTenantId = profile.tenant_id
    if (!authorizationTenantId) throw new Error('Perfil sem empresa vinculada.')
    const authorization = verifyEmployeeAuthorization(data.authorizationToken, {
      userId,
      tenantId: authorizationTenantId,
      storeId: data.storeId,
      purpose: 'pix_charge_cancel',
      context: String(data.chargeId),
    })
    if (!authorization) throw new Error('Autorizacao expirada ou invalida. Informe novamente o PIN para cancelar o Pix.')
    await assertEmployeeBelongsToStore(admin, authorization.employeeId, data.storeId)
    const { data: row, error } = await pixChargesTable(admin)
      .select('*')
      .eq('id', data.chargeId)
      .eq('store_id', data.storeId)
      .maybeSingle()
    if (error || !row) throw new Error('Cobrança Pix não encontrada.')
    if (row.status !== 'PENDING') throw new Error('Apenas cobranças Pix pendentes podem ser canceladas.')

    const remoteBeforeCancellation = await getSicrediImmediateCharge(row.txid)
    if (remoteBeforeCancellation.status === 'CONCLUIDA') {
      const { data: paid, error: paidError } = await pixChargesTable(admin)
        .update({ status: 'PAID', paid_at: new Date().toISOString(), provider_response: remoteBeforeCancellation.raw, updated_at: new Date().toISOString() })
        .eq('id', row.id)
        .select('*')
        .single()
      if (paidError || !paid) throw new Error('Nao foi possivel registrar que a cobranca Pix ja foi paga.')

      // O Sicredi pode confirmar o pagamento entre a abertura do modal e o
      // clique de cancelar. Nesse caso, cancelar deixaria uma cobranca paga
      // sem baixa: conciliamos o recebimento antes de devolver o estado atual.
      const settled = await settleConfirmedPixCharge(admin, paid)
      revalidateInstallmentPaths(data.storeId)
      const serialized = serializeCharge(settled)
      if (serialized.status === 'PAID' && serialized.settlementStatus === 'COMPLETED') {
        serialized.settlementPaymentIds = await getSettlementPaymentIds(admin, settled)
      }
      return { success: true, data: serialized }
    }

    const cancelled = await cancelSicrediImmediateCharge(row.txid)
    const { data: updated, error: updateError } = await pixChargesTable(admin)
      .update({ status: 'CANCELLED', cancelled_at: new Date().toISOString(), provider_response: cancelled.raw, updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .select('*')
      .single()
    if (updateError || !updated) throw new Error('Nao foi possivel registrar o cancelamento da cobrança Pix.')

    revalidateInstallmentPaths(data.storeId)
    return { success: true, data: serializeCharge(updated) }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Nao foi possivel cancelar a cobrança Pix.' }
  }
}

export async function sendPixInstallmentChargeWhatsApp(input: z.input<typeof ChargeActionSchema>): Promise<ActionResult<{ externalUrl?: string; shouldOpenExternal?: boolean }>> {
  try {
    const data = ChargeActionSchema.parse(input)
    const { admin } = await requireStoreAccess(data.storeId)
    const { data: charge, error } = await pixChargesTable(admin)
      .select('*')
      .eq('id', data.chargeId)
      .eq('store_id', data.storeId)
      .maybeSingle()
    if (error || !charge) throw new Error('Cobrança Pix não encontrada.')
    if (charge.status !== 'PENDING') throw new Error('A cobrança Pix não está pendente para envio.')
    if (!charge.pix_copy_paste) throw new Error('Código Pix copia e cola indisponível.')

    const { data: customer } = await (admin.from('customers') as any)
      .select('full_name, fone_movel, phone')
      .eq('id', charge.customer_id)
      .maybeSingle()
    const phone = String(customer?.fone_movel || customer?.phone || '').trim()
    if (!phone) throw new Error('O cliente não possui telefone cadastrado para WhatsApp.')

    const message = [
      `Olá${customer?.full_name ? `, ${customer.full_name}` : ''}.`,
      `Segue o Pix referente à parcela da venda #${charge.venda_id}: R$ ${Number(charge.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`,
      'Copie e cole o código abaixo no aplicativo do seu banco:',
      String(charge.pix_copy_paste),
    ].join('\n\n')
    const result = await sendManualWhatsApp({
      storeId: data.storeId,
      remotePhone: phone,
      messageText: message,
      messageType: 'pix_charge',
      source: 'pix.installment_charge',
      metadata: { pixChargeId: charge.id, txid: charge.txid },
    })
    if (!result.success) throw new Error(result.message)
    return { success: true, data: { externalUrl: result.externalUrl, shouldOpenExternal: result.shouldOpenExternal } }
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Não foi possível enviar a cobrança Pix.' }
  }
}
