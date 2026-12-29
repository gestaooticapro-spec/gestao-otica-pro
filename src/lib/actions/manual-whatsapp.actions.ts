'use server'

import { buildInstallmentReceiptAllocation } from '@/lib/installment-receipt-allocation'

/* eslint-disable @typescript-eslint/no-explicit-any */

import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/database.types'
import { getWhatsAppLink } from '@/lib/utils'
import { digitsOnly, toEvolutionNumber } from '@/lib/whatsapp/phone'
import { currentCollection } from '@/lib/whatsapp/collection-message'
import { isStoreModuleEnabledForStore } from '@/lib/store-modules.server'
import { markStoreInitiatedConversation } from '@/lib/whatsapp/customer-status'
import {
  generateInstallmentReceiptPDF,
} from '@/lib/pdf-generator'
import {
  generateCustomerFinancialSummaryImage,
  generateCustomerFinancialSummaryImages,
  generateCustomerPrescriptionSummaryImage,
} from '@/lib/whatsapp-summary-image'
import {
  getCustomerFinancialSummary,
  getCustomerPrescriptionSummary,
} from '@/lib/actions/customer-history.actions'
import { installmentReceiptAmount } from '@/lib/installment-receipt-amount'
import { buildCarneReceiptSummary } from '@/lib/carne-receipt-summary'
import {
  extractReadyPickupOsId,
  isReadyPickupWhatsAppSource,
  type ReadyPickupNoticeState,
} from '@/lib/whatsapp/ready-pickup-notice'

const ALLOWED_ROLES = ['admin', 'manager', 'store_operator', 'vendedor', 'tecnico']

export type ManualWhatsAppMessageType =
  | 'operator_manual'
  | 'billing_reminder'
  | 'post_sale_followup'
  | 'relationship'
  | 'assistance_update'
  | 'service_order'
  | 'customer_history'
  | 'pix_charge'
  | 'document_link'
  | 'document_attachment'

export type ManualWhatsAppRouteUsed = 'vps' | 'external_fallback'

export type SendManualWhatsAppInput = {
  storeId: number
  remotePhone: string
  messageText: string
  messageType: ManualWhatsAppMessageType
  source: string
  metadata?: Json
}

export type SendManualWhatsAppResult = {
  success: boolean
  message: string
  routeUsed: ManualWhatsAppRouteUsed
  outboundMessageId?: number
  providerMessageId?: string
  externalUrl?: string
  fallbackReason?: string
  shouldOpenExternal?: boolean
  readyPickupNotice?: ReadyPickupNoticeState
}

export type SendManualWhatsAppMediaInput = {
  storeId: number
  remotePhone: string
  mediaType: 'pdf' | 'image'
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp'
  fileName: string
  fileBase64: string
  caption: string
  messageType: ManualWhatsAppMessageType
  source: string
  metadata?: Json
}

export type SendInstallmentReceiptWhatsAppInput = {
  storeId: number
  installmentId: number
  receiptOperationId?: number
}

export type SendSalePaymentReceiptWhatsAppInput = {
  storeId: number
  paymentId: number
}

export type SendCustomerFinancialSummaryWhatsAppInput = {
  storeId: number
  customerId: number
  financingIds?: number[]
}

export type SendCustomerPrescriptionSummaryWhatsAppInput = {
  storeId: number
  customerId: number
  prescriptionGroupId?: string | null
}

type AccessProfile = {
  role: string
  store_id: number | null
  tenant_id?: string | null
}

function formatActionError(error: unknown, fallback: string) {
  if (!error) return fallback
  if (error instanceof Error && error.message) return error.message

  if (typeof error === 'object' && error !== null) {
    const candidate = error as { message?: unknown; details?: unknown; code?: unknown }
    const parts = [candidate.message, candidate.details, candidate.code]
      .filter((value) => typeof value === 'string' && value.trim().length > 0)
      .map((value) => String(value).trim())

    if (parts.length > 0) return parts.join(' | ')
  }

  return fallback
}

function formatMediaSendFailure(errorMessage: string) {
  const normalized = errorMessage.toLowerCase()

  if (
    normalized.includes('"exists":false')
    || normalized.includes('exists:false')
    || normalized.includes('number exists false')
  ) {
    return 'Nao foi possivel enviar a imagem porque o telefone cadastrado nao existe no WhatsApp. Confira o numero do cliente.'
  }

  if (normalized.includes('invalid media payload')) {
    return 'Nao foi possivel enviar a imagem porque o anexo foi recusado antes do envio.'
  }

    if (normalized.includes('connection closed')) {
    return 'Falha temporaria no canal de arquivos do WhatsApp da loja. Nao e um problema no numero do cliente. O caso foi registrado e sera corrigido na manutencao fora do horario comercial. Nenhum arquivo foi enviado.'
  }

  if (normalized.includes('evolution media send failed')) {
    return 'Nao foi possivel enviar a imagem pelo WhatsApp da loja. Tente novamente em alguns instantes.'
  }

  return 'Nao foi possivel enviar o arquivo. Nenhum anexo foi enviado.'
}

function normalizeRemotePhone(value: string) {
  const digits = digitsOnly(value)
  if (!digits) return value.trim()

  if (digits.startsWith('55') && digits.length >= 12) return digits

  const evolution = toEvolutionNumber(digits)
  return evolution || digits
}

function fallbackResult(input: {
  phone: string
  messageText: string
  reason: string
  outboundMessageId?: number
  readyPickupNotice?: ReadyPickupNoticeState
}): SendManualWhatsAppResult {
  return {
    success: true,
    routeUsed: 'external_fallback',
    message: 'Abrimos o WhatsApp externo porque a VPS nao concluiu o envio.',
    externalUrl: getWhatsAppLink(input.phone, input.messageText),
    outboundMessageId: input.outboundMessageId,
    fallbackReason: input.reason,
    shouldOpenExternal: true,
    ...(input.readyPickupNotice ? { readyPickupNotice: input.readyPickupNotice } : {}),
  }
}

async function recordReadyPickupNoticeIfApplicable(input: {
  supabaseAdmin: ReturnType<typeof createAdminClient>
  source: string
  metadata: Json | null
  storeId: number
  tenantId?: string | null
}): Promise<ReadyPickupNoticeState | undefined> {
  if (!isReadyPickupWhatsAppSource(input.source)) return undefined

  const osId = extractReadyPickupOsId(input.metadata)
  const tenantId = typeof input.tenantId === 'string' ? input.tenantId.trim() : ''
  if (!osId || !tenantId) return undefined

  try {
    const { data, error } = await (input.supabaseAdmin.rpc as any)(
      'record_service_order_ready_pickup_notice',
      {
        p_os_id: osId,
        p_store_id: input.storeId,
        p_tenant_id: tenantId,
      }
    )

    if (error) {
      console.error('[Manual WhatsApp] Could not record ready pickup notice:', error)
      return undefined
    }

    const row = Array.isArray(data) ? data[0] : data
    if (!row?.dt_aviso_pronto_em) return undefined

    return {
      notifiedAt: String(row.dt_aviso_pronto_em),
      notifiedCount: Number(row.aviso_pronto_count ?? 1),
    }
  } catch (error) {
    console.error('[Manual WhatsApp] Could not record ready pickup notice:', error)
    return undefined
  }
}

async function getSendContext(storeId: number) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Usuario nao autenticado.')
  }

  const profile = (await getProfileByAdmin(user.id)) as AccessProfile | null
  if (!profile) {
    throw new Error('Perfil invalido.')
  }

  const isAllowed = ALLOWED_ROLES.includes(profile.role)
  const hasStoreAccess = profile.role === 'admin' || profile.store_id === storeId

  if (!isAllowed || !hasStoreAccess) {
    throw new Error('Acesso negado.')
  }

  return {
    profile,
    supabaseAdmin: createAdminClient(),
  }
}

async function sendAutomationMessage(payload: {
  instanceKey: string
  phone: string
  text?: string
  media?: {
    type: 'document' | 'image'
    mimeType: string
    fileName: string
    caption: string
    base64: string
  }
  outboundMessageId: number
}) {
  const baseUrl = process.env.WHATSAPP_AUTOMATION_ADMIN_URL?.replace(/\/$/, '')
  const secret = process.env.WHATSAPP_INTERNAL_SECRET
  if (!baseUrl || !secret) throw new Error('WhatsApp automation admin environment is not configured.')

  const response = await fetch(`${baseUrl}/admin/messages/send`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${secret}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  })

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(`WhatsApp send failed (${response.status}): ${JSON.stringify(result)}`)
  }

  return result
}

async function markManualConversationActivity(input: Parameters<typeof markStoreInitiatedConversation>[0]) {
  try {
    await markStoreInitiatedConversation(input)
  } catch (error) {
    // A pausa humana e o estado da conversa são auxiliares; uma falha ao gravá-los
    // não deve impedir o envio da mensagem pelo canal Evolution conectado.
    console.error('[Manual WhatsApp] Could not update conversation activity:', error)
  }
}

export async function sendManualWhatsApp(input: SendManualWhatsAppInput): Promise<SendManualWhatsAppResult> {
  const storeId = Number(input.storeId)
  let remotePhone = normalizeRemotePhone(String(input.remotePhone || ''))
  let messageText = String(input.messageText || '').trim()
  const source = String(input.source || '').trim() || 'unknown'
  let metadata = input.metadata ?? null

  try {
    if (!Number.isFinite(storeId) || storeId <= 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Loja invalida.',
        shouldOpenExternal: false,
      }
    }

    if (!remotePhone) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Telefone invalido.',
        shouldOpenExternal: false,
      }
    }

    const { profile, supabaseAdmin } = await getSendContext(storeId)
    if (source === 'cobranca.quick_action') {
      const customer = Number((metadata as { customerId?: number } | null)?.customerId)
      if (!profile.tenant_id || !Number.isSafeInteger(customer) || !await isStoreModuleEnabledForStore(storeId, 'installments')) {
        throw new Error('Cobrança indisponível.')
      }
      const quote = await currentCollection({ store: storeId, tenant: profile.tenant_id, customer, phone: remotePhone })
      if (!quote) throw new Error('Sem saldo vencido ou telefone alterado. Atualize a cobrança.')
      remotePhone = quote.phone
      messageText = quote.text
      metadata = { customerId: customer, totalAtrasado: quote.total, parcelas: quote.ids, data: quote.day }
    }
    if (!messageText) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Mensagem vazia.',
        externalUrl: getWhatsAppLink(remotePhone),
        shouldOpenExternal: false,
      }
    }

    if (messageText.length > 5000) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Mensagem muito longa.',
        externalUrl: getWhatsAppLink(remotePhone, messageText),
        shouldOpenExternal: false,
      }
    }

    const { data: channel, error: channelError } = await (supabaseAdmin.from('whatsapp_store_channels') as any)
      .select('id, tenant_id, store_id, instance_key, is_active, connection_status')
      .eq('store_id', storeId)
      .eq('provider', 'evolution')
      .order('is_active', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (channelError) throw channelError

    const basePayload = {
      source,
      manual: true,
      sentBy: 'operator',
      routePolicy: 'automatic',
      fallbackMode: 'external',
      metadata,
    }

    if (!channel?.id || !channel?.instance_key) {
      const readyPickupNotice = await recordReadyPickupNoticeIfApplicable({
        supabaseAdmin,
        source,
        metadata,
        storeId,
        tenantId: profile.tenant_id,
      })

      return fallbackResult({
        phone: remotePhone,
        messageText,
        reason: 'channel_not_configured',
        readyPickupNotice,
      })
    }

    if (!channel.is_active || channel.connection_status !== 'connected') {
      const { data: outbound, error: outboundError } = await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
        .insert({
          tenant_id: channel.tenant_id,
          store_id: storeId,
          channel_id: channel.id,
          inbound_message_id: null,
          remote_phone: remotePhone,
          message_text: messageText,
          message_type: input.messageType,
          status: 'failed',
          error_message: 'WhatsApp da loja nao esta conectado.',
          payload: {
            ...basePayload,
            routeUsed: 'external_fallback',
            fallbackReason: 'channel_disconnected',
          },
        })
        .select('id')
        .single()

      if (outboundError) throw outboundError

      const readyPickupNotice = await recordReadyPickupNoticeIfApplicable({
        supabaseAdmin,
        source,
        metadata,
        storeId,
        tenantId: channel.tenant_id || profile.tenant_id,
      })

      return fallbackResult({
        phone: remotePhone,
        messageText,
        reason: 'channel_disconnected',
        outboundMessageId: outbound.id,
        readyPickupNotice,
      })
    }

    await markManualConversationActivity({
      instanceKey: channel.instance_key,
      phone: remotePhone,
      messageText,
      mirrorOutbound: false,
      payload: {
        source,
        manual: true,
        messageType: input.messageType,
        metadata,
      },
    })

    const { data: outbound, error: outboundError } = await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
      .insert({
        tenant_id: channel.tenant_id,
        store_id: storeId,
        channel_id: channel.id,
        inbound_message_id: null,
        remote_phone: remotePhone,
        message_text: messageText,
        message_type: input.messageType,
        status: 'pending',
        payload: {
          ...basePayload,
          routeUsed: 'vps',
        },
      })
      .select('id')
      .single()

    if (outboundError) throw outboundError

    try {
      await sendAutomationMessage({
        instanceKey: channel.instance_key,
        phone: remotePhone,
        text: messageText,
        outboundMessageId: outbound.id,
      })
    } catch (sendError) {
      const errorMessage = formatActionError(sendError, 'Falha ao enviar mensagem real.')
      await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
        .update({
          status: 'failed',
          error_message: errorMessage,
          payload: {
            ...basePayload,
            routeUsed: 'external_fallback',
            fallbackReason: 'send_failed',
            vpsError: errorMessage,
          },
        })
        .eq('id', outbound.id)

      const readyPickupNotice = await recordReadyPickupNoticeIfApplicable({
        supabaseAdmin,
        source,
        metadata,
        storeId,
        tenantId: channel.tenant_id || profile.tenant_id,
      })

      return fallbackResult({
        phone: remotePhone,
        messageText,
        reason: 'send_failed',
        outboundMessageId: outbound.id,
        readyPickupNotice,
      })
    }

    await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
      .update({
        status: 'sent',
        sent_at: new Date().toISOString(),
      })
      .eq('id', outbound.id)

    const readyPickupNotice = await recordReadyPickupNoticeIfApplicable({
      supabaseAdmin,
      source,
      metadata,
      storeId,
      tenantId: channel.tenant_id || profile.tenant_id,
    })

    return {
      success: true,
      routeUsed: 'vps',
      message: 'Mensagem enviada via WhatsApp da loja.',
      outboundMessageId: outbound.id,
      ...(readyPickupNotice ? { readyPickupNotice } : {}),
    }
  } catch (error) {
    console.error('[Manual WhatsApp] Failed to send manual message:', error)
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatActionError(error, 'Nao foi possivel preparar o envio manual.'),
      fallbackReason: 'unexpected_error',
      shouldOpenExternal: false,
    }
  }
}

type ValidatedMedia =
  | { ok: false; error: string }
  | {
      ok: true
      fileName: string
      fileBase64: string
      caption: string
      decodedBytes: number
    }

function validateMediaInput(input: SendManualWhatsAppMediaInput): ValidatedMedia {
  const fileName = String(input.fileName || '').trim()
  const fileBase64 = String(input.fileBase64 || '').replace(/^data:[^;]+;base64,/, '').trim()
  const caption = String(input.caption || '').trim()
  const validMime = input.mediaType === 'pdf'
    ? input.mimeType === 'application/pdf'
    : ['image/jpeg', 'image/png', 'image/webp'].includes(input.mimeType)
  const validFileName = /^[a-zA-Z0-9._-]{1,160}$/.test(fileName)
  const validBase64 = fileBase64.length > 0
    && fileBase64.length % 4 === 0
    && /^[a-zA-Z0-9+/]+={0,2}$/.test(fileBase64)
  const decodedBytes = validBase64
    ? Math.floor((fileBase64.length * 3) / 4) - (fileBase64.endsWith('==') ? 2 : fileBase64.endsWith('=') ? 1 : 0)
    : 0

  if (!validMime) return { ok: false, error: 'Tipo de arquivo nao permitido.' }
  if (!validFileName) return { ok: false, error: 'Nome de arquivo invalido.' }
  if (!validBase64 || decodedBytes <= 0) return { ok: false, error: 'Arquivo invalido.' }
  if (decodedBytes > 10 * 1024 * 1024) return { ok: false, error: 'O arquivo excede o limite de 10 MB.' }
  if (!caption || caption.length > 1024) return { ok: false, error: 'Legenda invalida.' }

  return { ok: true, fileName, fileBase64, caption, decodedBytes }
}

async function sendManualWhatsAppMediaWithContext(
  input: SendManualWhatsAppMediaInput,
  supabaseAdmin: ReturnType<typeof createAdminClient>
): Promise<SendManualWhatsAppResult> {
  const storeId = Number(input.storeId)
  const remotePhone = normalizeRemotePhone(String(input.remotePhone || ''))
  const source = String(input.source || '').trim() || 'unknown'
  const metadata = input.metadata ?? null
  const media = validateMediaInput(input)

  if (!remotePhone) {
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: 'Cliente sem telefone valido para WhatsApp.',
      shouldOpenExternal: false,
    }
  }

  if (!media.ok) {
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: media.error,
      shouldOpenExternal: false,
    }
  }

  const { data: channel, error: channelError } = await (supabaseAdmin.from('whatsapp_store_channels') as any)
    .select('id, tenant_id, store_id, instance_key, is_active, connection_status')
    .eq('store_id', storeId)
    .eq('provider', 'evolution')
    .order('is_active', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (channelError) throw channelError

  const mediaMetadata = {
    type: input.mediaType,
    mimeType: input.mimeType,
    fileName: media.fileName,
    sizeBytes: media.decodedBytes,
  }
  const basePayload = {
    source,
    manual: true,
    sentBy: 'operator',
    routePolicy: 'connected_channel_only',
    fallbackMode: 'none_for_attachments',
    media: mediaMetadata,
    metadata,
  }

  if (!channel?.id || !channel?.instance_key || !channel.is_active || channel.connection_status !== 'connected') {
    if (channel?.id) {
      await (supabaseAdmin.from('whatsapp_outbound_messages') as any).insert({
        tenant_id: channel.tenant_id,
        store_id: storeId,
        channel_id: channel.id,
        inbound_message_id: null,
        remote_phone: remotePhone,
        message_text: media.caption,
        message_type: input.messageType,
        status: 'failed',
        error_message: 'WhatsApp da loja nao esta conectado; anexo nao enviado.',
        payload: {
          ...basePayload,
          routeUsed: 'external_fallback',
          fallbackReason: channel.instance_key ? 'channel_disconnected' : 'channel_not_configured',
        },
      })
    }

    return {
      success: false,
      routeUsed: 'external_fallback',
      message: 'A imagem nao foi enviada porque o WhatsApp da loja nao esta conectado.',
      fallbackReason: channel?.id ? 'channel_disconnected' : 'channel_not_configured',
      shouldOpenExternal: false,
    }
  }

  await markManualConversationActivity({
    instanceKey: channel.instance_key,
    phone: remotePhone,
    messageText: media.caption,
    mirrorOutbound: false,
    payload: {
      source,
      manual: true,
      messageType: input.messageType,
      media: mediaMetadata,
      metadata,
    },
  })

  const { data: outbound, error: outboundError } = await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
    .insert({
      tenant_id: channel.tenant_id,
      store_id: storeId,
      channel_id: channel.id,
      inbound_message_id: null,
      remote_phone: remotePhone,
      message_text: media.caption,
      message_type: input.messageType,
      status: 'pending',
      payload: {
        ...basePayload,
        routeUsed: 'vps',
      },
    })
    .select('id')
    .single()

  if (outboundError) throw outboundError

  try {
    const automationResult = await sendAutomationMessage({
      instanceKey: channel.instance_key,
      phone: remotePhone,
      media: {
        type: input.mediaType === 'pdf' ? 'document' : 'image',
        mimeType: input.mimeType,
        fileName: media.fileName,
        caption: media.caption,
        base64: media.fileBase64,
      },
      outboundMessageId: outbound.id,
    })

    await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
      .update({ status: 'sent', sent_at: new Date().toISOString() })
      .eq('id', outbound.id)

    return {
      success: true,
      routeUsed: 'vps',
      message: 'Arquivo enviado via WhatsApp da loja.',
      outboundMessageId: outbound.id,
      providerMessageId: automationResult.providerMessageId,
      shouldOpenExternal: false,
    }
  } catch (sendError) {
    const errorMessage = formatActionError(sendError, 'Falha ao enviar arquivo real.')
    await (supabaseAdmin.from('whatsapp_outbound_messages') as any)
      .update({
        status: 'failed',
        error_message: errorMessage,
        payload: {
          ...basePayload,
          routeUsed: 'external_fallback',
          fallbackReason: 'send_failed',
          vpsError: errorMessage,
        },
      })
      .eq('id', outbound.id)

    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatMediaSendFailure(errorMessage),
      outboundMessageId: outbound.id,
      fallbackReason: 'send_failed',
      shouldOpenExternal: false,
    }
  }
}

export async function sendManualWhatsAppMedia(input: SendManualWhatsAppMediaInput): Promise<SendManualWhatsAppResult> {
  try {
    const storeId = Number(input.storeId)
    if (!Number.isFinite(storeId) || storeId <= 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Loja invalida.',
        shouldOpenExternal: false,
      }
    }

    const { supabaseAdmin } = await getSendContext(storeId)
    return await sendManualWhatsAppMediaWithContext(input, supabaseAdmin)
  } catch (error) {
    console.error('[Manual WhatsApp] Failed to send media:', error)
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatActionError(error, 'Nao foi possivel preparar o envio do arquivo.'),
      fallbackReason: 'unexpected_error',
      shouldOpenExternal: false,
    }
  }
}

async function getStoreDocumentProfile(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  storeId: number
) {
  const { data: store, error: storeError } = await (supabaseAdmin.from('stores') as any)
    .select('name, razao_social, phone, whatsapp, email, cep, street, number, neighborhood, city, state, settings')
    .eq('id', storeId)
    .maybeSingle()

  if (storeError) throw storeError
  if (!store?.name) {
    throw new Error('Loja nao encontrada para montar o documento.')
  }

  const storeSettings = (store.settings && typeof store.settings === 'object')
    ? (store.settings as { logo?: unknown })
    : null

  return {
    name: store.name,
    legalName: store.razao_social,
    phone: store.phone,
    whatsapp: store.whatsapp,
    email: store.email,
    cep: store.cep,
    street: store.street,
    number: store.number,
    neighborhood: store.neighborhood,
    city: store.city,
    state: store.state,
    logoFile: typeof storeSettings?.logo === 'string' ? storeSettings.logo : null,
  }
}

export async function sendCustomerFinancialSummaryWhatsApp(
  input: SendCustomerFinancialSummaryWhatsAppInput
): Promise<SendManualWhatsAppResult> {
  const storeId = Number(input.storeId)
  const customerId = Number(input.customerId)

  try {
    if (!Number.isInteger(storeId) || storeId <= 0 || !Number.isInteger(customerId) || customerId <= 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Loja ou cliente invalido.',
        shouldOpenExternal: false,
      }
    }

    const { supabaseAdmin } = await getSendContext(storeId)
    const { data: customer, error: customerError } = await (supabaseAdmin.from('customers') as any)
      .select('id, store_id, full_name, phone, fone_movel')
      .eq('id', customerId)
      .eq('store_id', storeId)
      .maybeSingle()

    if (customerError) throw customerError
    if (!customer) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Cliente nao encontrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const remotePhone = customer.fone_movel || customer.phone
    if (!remotePhone) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'O cliente nao possui telefone cadastrado.',
        shouldOpenExternal: false,
      }
    }

    const financialData = await getCustomerFinancialSummary(customerId, storeId, input.financingIds)
    if (!financialData || financialData.totais.totalParcelas === 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Nenhum financiamento encontrado para este cliente.',
        shouldOpenExternal: false,
      }
    }

    const storeProfile = await getStoreDocumentProfile(supabaseAdmin, storeId)
    const imageBuffers = await generateCustomerFinancialSummaryImages({
      customerName: customer.full_name || 'Cliente',
      store: storeProfile,
      totals: financialData.totais,
      nextDue: financialData.proximoVencimento,
      financiamentos: financialData.financiamentos,
    })
    const firstName = String(customer.full_name || '').trim().split(/\s+/)[0] || 'cliente'
    let lastResult: SendManualWhatsAppResult | null = null

    for (let index = 0; index < imageBuffers.length; index += 1) {
      const isMultiPage = imageBuffers.length > 1
      const pageSuffix = isMultiPage ? ` (${index + 1}/${imageBuffers.length})` : ''
      const result = await sendManualWhatsAppMediaWithContext({
        storeId,
        remotePhone,
        mediaType: 'image',
        mimeType: 'image/png',
        fileName: `financeiro-cliente-${customerId}-${index + 1}.png`,
        fileBase64: imageBuffers[index].toString('base64'),
        caption: `Ola, ${firstName}! Segue o detalhamento financeiro atualizado${pageSuffix}.`,
        messageType: 'document_attachment',
        source: 'customer_history.financial_image_button',
        metadata: {
          customerId,
          documentType: 'customer_financial_summary',
          mediaFormat: 'png',
          pageIndex: index + 1,
          pageCount: imageBuffers.length,
        },
      }, supabaseAdmin)

      if (!result.success) {
        return result
      }

      lastResult = result
    }

    return lastResult || {
      success: false,
      routeUsed: 'external_fallback',
      message: 'Nao foi possivel gerar a imagem financeira.',
      shouldOpenExternal: false,
    }
  } catch (error) {
    console.error('[Manual WhatsApp] Failed to send customer financial summary:', error)
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatActionError(error, 'Nao foi possivel gerar ou enviar a imagem financeira.'),
      fallbackReason: 'unexpected_error',
      shouldOpenExternal: false,
    }
  }
}

export async function sendCustomerPrescriptionSummaryWhatsApp(
  input: SendCustomerPrescriptionSummaryWhatsAppInput
): Promise<SendManualWhatsAppResult> {
  const storeId = Number(input.storeId)
  const customerId = Number(input.customerId)
  const requestedGroupId = String(input.prescriptionGroupId || 'titular').trim() || 'titular'

  try {
    if (!Number.isInteger(storeId) || storeId <= 0 || !Number.isInteger(customerId) || customerId <= 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Loja ou cliente invalido.',
        shouldOpenExternal: false,
      }
    }

    const { supabaseAdmin } = await getSendContext(storeId)
    const { data: customer, error: customerError } = await (supabaseAdmin.from('customers') as any)
      .select('id, store_id, full_name, phone, fone_movel')
      .eq('id', customerId)
      .eq('store_id', storeId)
      .maybeSingle()

    if (customerError) throw customerError
    if (!customer) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Cliente nao encontrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const remotePhone = customer.fone_movel || customer.phone
    if (!remotePhone) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'O cliente nao possui telefone cadastrado.',
        shouldOpenExternal: false,
      }
    }

    const groups = await getCustomerPrescriptionSummary(customerId, storeId)
    const selectedGroup = groups.find((group) => group.id === requestedGroupId) || groups[0] || null
    if (!selectedGroup || selectedGroup.receitas.length === 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Nenhuma receita encontrada para esta selecao.',
        shouldOpenExternal: false,
      }
    }

    const storeProfile = await getStoreDocumentProfile(supabaseAdmin, storeId)
    const imageBuffer = await generateCustomerPrescriptionSummaryImage({
      customerName: customer.full_name || 'Cliente',
      subjectLabel: selectedGroup.dependenteId === null
        ? customer.full_name || 'Titular'
        : selectedGroup.label || 'Dependente',
      store: storeProfile,
      prescriptions: selectedGroup.receitas,
    })
    const firstName = String(customer.full_name || '').trim().split(/\s+/)[0] || 'cliente'

    return await sendManualWhatsAppMediaWithContext({
      storeId,
      remotePhone,
      mediaType: 'image',
      mimeType: 'image/png',
      fileName: `receitas-cliente-${customerId}-${selectedGroup.id}.png`,
      fileBase64: imageBuffer.toString('base64'),
      caption: `Ola, ${firstName}! Segue o detalhamento das receitas registradas.`,
      messageType: 'document_attachment',
      source: 'customer_history.prescription_image_button',
      metadata: {
        customerId,
        prescriptionGroupId: selectedGroup.id,
        documentType: 'customer_prescription_summary',
        mediaFormat: 'png',
      },
    }, supabaseAdmin)
  } catch (error) {
    console.error('[Manual WhatsApp] Failed to send customer prescription summary:', error)
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatActionError(error, 'Nao foi possivel gerar ou enviar a imagem das receitas.'),
      fallbackReason: 'unexpected_error',
      shouldOpenExternal: false,
    }
  }
}

export async function sendInstallmentReceiptWhatsApp(input: SendInstallmentReceiptWhatsAppInput): Promise<SendManualWhatsAppResult> {
  const storeId = Number(input.storeId)
  const installmentId = Number(input.installmentId)
  const requestedOperationId = input.receiptOperationId == null ? null : Number(input.receiptOperationId)

  try {
    if (!Number.isInteger(storeId) || storeId <= 0 || !Number.isInteger(installmentId) || installmentId <= 0
      || (requestedOperationId !== null && (!Number.isSafeInteger(requestedOperationId) || requestedOperationId <= 0))) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Loja ou parcela invalida.',
        shouldOpenExternal: false,
      }
    }

    const { supabaseAdmin } = await getSendContext(storeId)
    const { data: installment, error: installmentError } = await (supabaseAdmin.from('financiamento_parcelas') as any)
      .select('*')
      .eq('id', installmentId)
      .eq('store_id', storeId)
      .maybeSingle()

    if (installmentError) throw installmentError
    if (!installment?.financiamento_id) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Parcela paga nao encontrada nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const [{ data: financing, error: financingError }, { count: totalInstallments, error: countError }] = await Promise.all([
      (supabaseAdmin.from('financiamento_loja') as any)
        .select('id, venda_id, customer_id, valor_total_financiado')
        .eq('id', installment.financiamento_id)
        .eq('store_id', storeId)
        .maybeSingle(),
      (supabaseAdmin.from('financiamento_parcelas') as any)
        .select('id', { count: 'exact', head: true })
        .eq('financiamento_id', installment.financiamento_id)
        .eq('store_id', storeId),
    ])

    if (financingError) throw financingError
    if (countError) throw countError
    if (!financing?.customer_id) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Financiamento sem cliente cadastrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const { data: customer, error: customerError } = await (supabaseAdmin.from('customers') as any)
      .select('id, store_id, full_name, phone, fone_movel')
      .eq('id', financing.customer_id)
      .eq('store_id', storeId)
      .maybeSingle()

    if (customerError) throw customerError
    if (!customer) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Cliente da parcela nao encontrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    let paymentsQuery = (supabaseAdmin.from('pagamentos') as any)
      .select('id, valor_pago, created_at, data_pagamento, receipt_operation_id')
      .eq('parcela_id', installmentId)
      .eq('store_id', storeId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
    if (requestedOperationId !== null) paymentsQuery = paymentsQuery.eq('receipt_operation_id', requestedOperationId)
    const { data: installmentPayments, error: paymentsError } = await paymentsQuery

    if (paymentsError) throw paymentsError
    if (requestedOperationId !== null && !installmentPayments?.length) {
      throw new Error('O recebimento solicitado nao possui pagamentos ativos nesta parcela.')
    }
    if (installment.status !== 'Pago' && (!installmentPayments || installmentPayments.length === 0)) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Parcela paga nao encontrada nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const latestInstallmentPayment = installmentPayments?.[installmentPayments.length - 1]
    const latestReceiptOperationId = requestedOperationId ?? (latestInstallmentPayment?.receipt_operation_id == null
      ? null
      : Number(latestInstallmentPayment.receipt_operation_id))
    let allocation: ReturnType<typeof buildInstallmentReceiptAllocation> | undefined
    let operationDate: string | undefined
    let operationPayments: Array<{ parcela_id: number | null; valor_pago: number | null, data_pagamento?: string | null, created_at?: string | null }> | null = null
    if (latestReceiptOperationId) {
      const { data, error: operationPaymentsError } = await (supabaseAdmin.from('pagamentos') as any)
        .select('id, parcela_id, valor_pago, created_at, data_pagamento, receipt_operation_id')
        .eq('venda_id', financing.venda_id)
        .eq('store_id', storeId)
        .eq('receipt_operation_id', latestReceiptOperationId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
      if (operationPaymentsError) throw operationPaymentsError
      operationPayments = data || []
      const { data: operation, error: operationError } = await (supabaseAdmin.from('installment_receipt_operations') as any)
        .select('origin_installment_id, received_amount, interest_amount, received_on, installments_after')
        .eq('id', latestReceiptOperationId).eq('store_id', storeId)
        .eq('financiamento_id', financing.id).eq('venda_id', financing.venda_id)
        .eq('state', 'completed').is('reversed_at', null).maybeSingle()
      if (operationError) throw operationError
      if (!operation) throw new Error('Recebimento ativo não encontrado neste carnê.')
      allocation = buildInstallmentReceiptAllocation(operation, operationPayments || [])
      operationDate = operation.received_on
    }
    const receiptPayments = operationPayments && operationPayments.length > 0
      ? operationPayments
      : (latestReceiptOperationId
        ? (installmentPayments || []).filter((payment: any) => Number(payment.receipt_operation_id) === latestReceiptOperationId)
        : installmentPayments || [])
    const receiptAmount = allocation?.total ?? installmentReceiptAmount({
      installmentPayments: receiptPayments,
      operationPayments,
      installmentFallbackAmount: Number(installment.valor_pago || 0),
    })
    if (receiptAmount <= 0) {
      throw new Error('Esta parcela nao possui valor recebido para emitir um recibo.')
    }
    const latestReceiptPayment = receiptPayments[receiptPayments.length - 1]

    const remotePhone = customer.fone_movel || customer.phone
    if (!remotePhone) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'O cliente nao possui telefone cadastrado.',
        shouldOpenExternal: false,
      }
    }

    const { data: parcelasDoCarne, error: parcelasDoCarneError } = await (supabaseAdmin.from('financiamento_parcelas') as any)
      .select('valor_parcela, valor_pago, valor_transferido_entrada, valor_transferido_saida, valor_renegociado_saida, status')
      .eq('financiamento_id', financing.id)
      .eq('store_id', storeId)
    if (parcelasDoCarneError) throw parcelasDoCarneError
    const contractSummary = buildCarneReceiptSummary({
      contractAmount: Number(financing.valor_total_financiado || 0),
      installments: parcelasDoCarne || [],
    })

    const storeProfile = await getStoreDocumentProfile(supabaseAdmin, storeId)
    const pdfBuffer = await generateInstallmentReceiptPDF({
      customerName: customer.full_name,
      installmentNumber: installment.numero_parcela,
      totalInstallments: totalInstallments || 1,
      amount: Number(receiptAmount.toFixed(2)),
      dueDate: installment.data_vencimento,
      paymentDate: operationDate || latestReceiptPayment?.data_pagamento || latestReceiptPayment?.created_at || installment.data_pagamento || new Date().toISOString(),
      isReprint: Boolean(installment.receipt_printed_at),
      contractSummary,
      allocation,
      store: storeProfile,
    })
    const firstName = String(customer.full_name || '').trim().split(/\s+/)[0] || 'cliente'

    return await sendManualWhatsAppMediaWithContext({
      storeId,
      remotePhone,
      mediaType: 'pdf',
      mimeType: 'application/pdf',
      fileName: `recibo-parcela-${installmentId}.pdf`,
      fileBase64: pdfBuffer.toString('base64'),
      caption: allocation && allocation.installments.length > 1
        ? `Olá, ${firstName}! Segue o recibo do pagamento das parcelas ${allocation.installments.map(row => row.number).join(', ')}.`
        : `Olá, ${firstName}! Segue o recibo da parcela ${allocation?.installments[0].number ?? installment.numero_parcela}/${totalInstallments || 1}.`,
      messageType: 'document_attachment',
      source: 'installment_modal.receipt_button',
      metadata: {
        installmentId,
        financingId: financing.id,
        saleId: financing.venda_id,
        customerId: customer.id,
        receiptOperationId: latestReceiptOperationId,
        receiptAmount: Number(receiptAmount.toFixed(2)),
        documentType: 'installment_receipt',
      },
    }, supabaseAdmin)
  } catch (error) {
    console.error('[Manual WhatsApp] Failed to send installment receipt:', error)
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatActionError(error, 'Nao foi possivel gerar ou enviar o recibo.'),
      fallbackReason: 'unexpected_error',
      shouldOpenExternal: false,
    }
  }
}

export async function sendSalePaymentReceiptWhatsApp(
  input: SendSalePaymentReceiptWhatsAppInput
): Promise<SendManualWhatsAppResult> {
  const storeId = Number(input.storeId)
  const paymentId = Number(input.paymentId)

  try {
    if (!Number.isInteger(storeId) || storeId <= 0 || !Number.isInteger(paymentId) || paymentId <= 0) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Loja ou pagamento invalido.',
        shouldOpenExternal: false,
      }
    }

    const { supabaseAdmin } = await getSendContext(storeId)
    const { data: payment, error: paymentError } = await (supabaseAdmin.from('pagamentos') as any)
      .select('*')
      .eq('id', paymentId)
      .eq('store_id', storeId)
      .maybeSingle()

    if (paymentError) throw paymentError
    if (!payment?.venda_id) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Pagamento nao encontrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const [{ data: sale, error: saleError }, { data: payments, error: paymentsError }] = await Promise.all([
      (supabaseAdmin.from('vendas') as any)
        .select('id, store_id, customer_id')
        .eq('id', payment.venda_id)
        .eq('store_id', storeId)
        .maybeSingle(),
      (supabaseAdmin.from('pagamentos') as any)
        .select('id, created_at, data_pagamento')
        .eq('venda_id', payment.venda_id)
        .eq('store_id', storeId)
        .order('data_pagamento', { ascending: true })
        .order('created_at', { ascending: true }),
    ])

    if (saleError) throw saleError
    if (paymentsError) throw paymentsError
    if (!sale?.customer_id) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Venda sem cliente cadastrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const { data: customer, error: customerError } = await (supabaseAdmin.from('customers') as any)
      .select('id, store_id, full_name, phone, fone_movel')
      .eq('id', sale.customer_id)
      .eq('store_id', storeId)
      .maybeSingle()

    if (customerError) throw customerError
    if (!customer) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'Cliente do pagamento nao encontrado nesta loja.',
        shouldOpenExternal: false,
      }
    }

    const remotePhone = customer.fone_movel || customer.phone
    if (!remotePhone) {
      return {
        success: false,
        routeUsed: 'external_fallback',
        message: 'O cliente nao possui telefone cadastrado.',
        shouldOpenExternal: false,
      }
    }

    const orderedPayments = Array.isArray(payments) ? payments : []
    const paymentIndex = orderedPayments.findIndex((item) => item.id === paymentId)
    const paymentOrdinal = paymentIndex >= 0 ? paymentIndex + 1 : 1
    const totalPayments = orderedPayments.length || 1
    const paymentDate = payment.data_pagamento || payment.created_at || new Date().toISOString()
    const paymentDateLabel = paymentDate ? new Date(paymentDate).toLocaleDateString('pt-BR') : '-'

    const storeProfile = await getStoreDocumentProfile(supabaseAdmin, storeId)
    const pdfBuffer = await generateInstallmentReceiptPDF({
      customerName: customer.full_name,
      installmentNumber: paymentOrdinal,
      totalInstallments: totalPayments,
      amount: payment.valor_pago,
      dueDate: paymentDate,
      paymentDate,
      isReprint: Boolean(payment.receipt_printed_at),
      receiptTitle: 'RECIBO DE PAGAMENTO',
      referenceLabel: 'PAGAMENTO',
      referenceValue: `${paymentOrdinal} de ${totalPayments}`,
      declarationText: `Recebemos de ${customer.full_name || 'Consumidor Final'} a importancia de ${Number(payment.valor_pago || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}, referente ao pagamento registrado em ${paymentDateLabel} para a venda #${payment.venda_id}.`,
      footerNote: 'Documento nao fiscal emitido para comprovacao deste pagamento.',
      store: storeProfile,
    })
    const firstName = String(customer.full_name || '').trim().split(/\s+/)[0] || 'cliente'

    return await sendManualWhatsAppMediaWithContext({
      storeId,
      remotePhone,
      mediaType: 'pdf',
      mimeType: 'application/pdf',
      fileName: `recibo-pagamento-${paymentId}.pdf`,
      fileBase64: pdfBuffer.toString('base64'),
      caption: `Ola, ${firstName}! Segue o recibo deste pagamento.`,
      messageType: 'document_attachment',
      source: 'sale_payment.receipt_button',
      metadata: {
        paymentId,
        saleId: payment.venda_id,
        customerId: customer.id,
        documentType: 'sale_payment_receipt',
      },
    }, supabaseAdmin)
  } catch (error) {
    console.error('[Manual WhatsApp] Failed to send sale payment receipt:', error)
    return {
      success: false,
      routeUsed: 'external_fallback',
      message: formatActionError(error, 'Nao foi possivel gerar ou enviar o recibo do pagamento.'),
      fallbackReason: 'unexpected_error',
      shouldOpenExternal: false,
    }
  }
}
