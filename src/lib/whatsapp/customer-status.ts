import {
  BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS,
  buildBirthdayGreetingContextFromRow,
  readBirthdayGreetingContextFromMetadata,
  type BirthdayGreetingContext,
  type BirthdayGreetingHistoryRow,
} from './birthday-greeting'
import {
  buildPaymentReminderContextFromRow,
  INSTALLMENT_REMINDER_OPT_OUT_FALLBACK_MS,
  installmentReminderPreferenceCommand,
  type InstallmentReminderHistoryRow,
  type PaymentReminderContext,
} from './installment-reminder-optout'
export {
  buildPaymentReminderContextFromRow,
  installmentReminderPreferenceCommand,
  type InstallmentReminderHistoryRow,
  type PaymentReminderContext,
}
import { WHATSAPP_OPENAI_ORDER_STATUS_MODEL } from '@/lib/openai-models'
import { isClearPositiveAdaptationReply, postSaleFeedbackContinuation, needsPostSaleIaraIntroduction } from './post-sale-feedback-continuation'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { createAdminClient } from '@/lib/supabase/admin'
import { Database, Json } from '@/lib/database.types'
import { describeOpenOs, WhatsAppOsStatusCode } from './os-status'
import { digitsOnly, findUniqueCustomerPhoneMatch, getPhoneVariants, phonesMatch, phonesMatchLast8, toEvolutionNumber } from './phone'
import { orderPersonSearchPattern, uniqueExactOrderPerson } from './redesign/order-person-lookup'
import { shouldPersistCustomerLink } from './customer-link-policy'
import { resolveConversationStateCandidates } from './conversation-state-matching'
import {
  applyOperatorActivityPauseExpiry,
  isAutomatedHandoffMetadata,
  normalizeConversationStateForHumanControl,
} from './human-control-policy'
import type { StoreSettings } from '@/lib/store-modules'
import { evaluateStoreHours } from './store-hours-logic'
import {
  classifyWhatsAppIntent,
  resolveWhatsAppInstallmentReminderPreference,
  resolveWhatsAppPostSaleRating,
  generateWhatsAppRedesignReply,
  generateWhatsAppFallbackReply,
  humanizeWhatsAppReply,
  writeWhatsAppToolAgentReply,
  writeWhatsAppPostSaleActionReply,
  extractReceiptWithVision,
  detectWhatsAppConversationLanguage,
  type WhatsAppReceiptExtraction,
  type WhatsAppIntentClassification,
  type WhatsAppAiResult,
  type WhatsAppAiTokenUsage,
  type WhatsAppConversationLanguage,
} from './ai'
import {
  extractWhatsAppInboundPayloadMeta,
  isWhatsAppInboundReaction,
  isWhatsAppInboundPayloadFromMe,
  stripWhatsAppInboundMediaContent,
} from './inbound-payload'
import {
  buildWhatsAppCanonicalPayload,
  extractWhatsAppCanonicalReply,
} from './canonical'
import {
  continueExperimentalConversationAfterAutomatedHandoff,
  decidePreAiRoute,
  isRepeatedSilentInbound,
  shouldReleaseClosedTrapPause,
} from './routing-heuristics'
import { decidePostClassificationRoute, type WhatsAppPostClassificationDecision } from './flow-decisions'
import {
  applyWhatsAppHumanizationOutcome,
  decideWhatsAppHumanization,
} from './humanization'
import { findOpenInstallmentsByPhone } from '@/lib/actions/consultas.actions'
import {
  canClassifyPostSaleMessage,
  decidePostSaleTurnDisposition,
  resolvePostSaleContextualSignal,
  uniqueOpenConfirmedFollowup,
  extractPostSaleRatingForStage,
  getPostSaleForcedToolCall,
  postSaleRatingPromptText,
  postSaleRatingThanksText,
  readPostSaleContext,
  shouldUseStoreOnePilotDuringPostSale,
  transitionPostSaleContextAfterTurn,
  validatePostSaleActionReply,
  type PostSaleContext,
  type PostSaleTurnDisposition,
} from './post-sale-followup'
import { concludePostSaleFromWhatsApp, recordPostSaleInteraction } from './post-sales'
import {
  runWhatsAppToolAgent,
  type WhatsAppToolCall,
  type WhatsAppToolResult,
} from './tool-agent'
import {
  buildWhatsAppStatusContextLine,
  findWhatsAppStatusPublication,
} from './status-publications'
import {
  captureWhatsAppShadowInbound,
  captureWhatsAppShadowOutbound,
} from './redesign/shadow-ingestion'
import { WhatsAppRedesignConversationStore } from './redesign/store'
import { processWhatsAppRedesignShadowTurns } from './redesign/shadow-processor'
import { isWhatsAppFullRedesignEnabled, usesWhatsAppRedesignPolicies } from './redesign/rollout-policy'
import {
  enforceWhatsAppIntentEvidence,
  isExplicitHumanHandoffRequest,
  isExplicitOrderStatusOrReadinessQuestion,
} from './redesign/intent-guards'
import {
  WhatsAppRedesignClassificationSchema,
  WhatsAppSystemDecisionSchema,
  WHATSAPP_REDESIGN_HUMAN_ACTIVE_MS,
} from './redesign/contracts'
import {
  extractExplicitOrderNumber,
  isStoreOneSafeRepliesPilotEnabled,
  resolveStoreOnePilotReplyText,
  selectStoreOnePilotSafeReply,
} from './redesign/safe-replies-pilot'
import {
  prepareOpenOrdersForAgent,
  resolveToolAgentReplySemantics,
} from './order-status-agent'
import {
  planStoreOneOrderLookup,
  runStoreOneOrderStatusTurn,
  type StoreOneOrderLookupPlan,
} from './redesign/order-status-live'
import { recordWhatsAppInboundProcessingEvent } from './inbound-processing-trace'
import { deferWhatsAppRedesignReply, WhatsAppRedesignDecisionPending } from './redesign/deferred-replies'
import { shouldSuppressAttachmentHandoff } from './redesign/attachment-handoff-policy'

const SAME_STATUS_SILENCE_WINDOW_MS = 2 * 60 * 60 * 1000
const HUMAN_PAUSE_MS = 60 * 60 * 1000
const HUMAN_HANDOFF_PAUSE_MS = 12 * 60 * 60 * 1000
const HUMAN_ACTIVITY_PAUSE_MS = WHATSAPP_REDESIGN_HUMAN_ACTIVE_MS
const AWAITING_HUMAN_CONTEXT_MS = 48 * 60 * 60 * 1000
const AI_SESSION_MS = 2 * 60 * 60 * 1000
const MENU_WAIT_MS = 30 * 60 * 1000
const IDENTIFIER_WAIT_MS = 20 * 60 * 1000
const AFTER_STATUS_SILENCE_MS = 60 * 60 * 1000
const ATTACHMENT_HANDOFF_MS = 2 * 60 * 60 * 1000
const AI_AUTOMATION_MIN_CONFIDENCE = 0.78
const WHATSAPP_AI_FINAL_WRITER_ENABLED = process.env.WHATSAPP_AI_FINAL_WRITER_ENABLED !== 'false'
const POST_SALE_PERSISTENT_MEMORY_MS = 30 * 24 * 60 * 60 * 1000

const AI_SESSION_HISTORY_MAX = 8
const AI_SESSION_TEXT_MAX = 280
const AI_PERSISTED_HISTORY_MAX = 12
const AI_PERSISTED_HISTORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

type ConversationState = 'ai_session' | 'waiting_menu' | 'waiting_identifier' | 'awaiting_human' | 'human_pause' | 'silent' | 'waiting_human_after_attachment'
type AiSessionMessageRole = 'customer' | 'assistant' | 'human'
type AiSessionMessage = {
  role: AiSessionMessageRole
  text: string
  at: string
}

type ChannelRow = {
  id: number
  tenant_id: string
  store_id: number
  instance_key: string
  phone_number: string
  is_active: boolean
}

type CustomerRow = {
  id: number
  full_name: string
  cpf: string | null
  fone_movel?: string | null
  phone?: string | null
}

type ConversationStateRow = {
  id: number
  remote_phone: string
  state: ConversationState
  expires_at: string
  updated_at: string
  metadata: Json | null
  matchingIds?: number[]
}

type LastOutboundStatusRow = {
  created_at: string
  message_text: string
  payload: Json | null
}

type OpenOsRow = {
  id: number
  protocolo_fisico: string | null
  created_at: string
  dependente_name: string | null
  dt_pedido_em: string | null
  dt_lente_chegou: string | null
  dt_montado_em: string | null
  armacao_com_cliente: boolean
}

type StoreProfileRow = Pick<
  Database['public']['Tables']['stores']['Row'],
  'id' | 'name' | 'whatsapp' | 'phone' | 'street' | 'number' | 'neighborhood' | 'city' | 'state' | 'settings'
> & {
  razao_social?: string | null
  pix_key?: string | null
  pix_city?: string | null
}

type ConversationMetadataRecord = Record<string, Json | undefined>
type InboundSuppressionDiagnostic = {
  stage: string
  reason: string
  route?: string | null
  intent?: string | null
  action?: string | null
}
type CustomerControlMode = 'auto' | 'force_ai' | 'force_human'
type CustomerLinkSource = 'phone_match' | 'status_lookup' | 'identifier_lookup' | 'manual'
type PersistedConversationRole = 'customer' | 'assistant' | 'human' | 'system'
type PersistedConversationEntry = {
  role: PersistedConversationRole
  text: string
  at: string
}

type PaymentInstallmentMatch = {
  installment_id?: number | null
  customer_id?: number | null
  due_date?: string | null
  amount?: number | string | null
  customer_name?: string | null
}

type ExactReceiptInstallmentMatch = {
  installment_id: number
  customer_id: number | null
  due_date: string | null
  amount: number | null
  customer_name: string | null
}

type PostSaleRatingOutcome = {
  rating: number
  stage: 'awaiting_rating'
}

type PersistentPostSaleMemory = {
  context: PostSaleContext | null
  recentContextLines: string[]
  isRecoverableAutomationContext: boolean
}

type WhatsAppAiDiagnostic = {
  task: 'intent_classification' | 'redesign_reply_generation' | 'installment_reminder_preference_resolution' | 'post_sale_rating_resolution' | 'reply_humanization' | 'fallback_reply' | 'receipt_extraction' | 'tool_agent_plan' | 'tool_agent_reply'
  success: boolean
  provider: string
  model: string
  latencyMs: number
  intent?: string | null
  confidence?: number | null
  tokenUsage?: WhatsAppAiTokenUsage
  error?: string
}

export type CustomerStatusRequest = {
  instanceKey: string
  phone: string
  providerMessageId: string
  messageText?: string
  statusReferenceId?: string | null
  statusInteractionType?: 'reply' | 'reaction' | null
  providerCreatedAt?: string | null
  payload?: Json
}

export type CustomerStatusResponse = {
  shouldReply: boolean
  duplicate?: boolean
  phone?: string
  customerName?: string
  serviceOrderId?: number
  statusCode?: string
  replyText?: string
  outboundMessageId?: number
  aiDiagnostics?: WhatsAppAiDiagnostic[]
}

export type CustomerStatusSimulationResponse = CustomerStatusResponse & {
  debug: {
    overrideMode: CustomerControlMode
    preAiRoute: string | null
    postClassificationRoute: string | null
    action: string
    outboundType: string | null
    state: string | null
    intent: string | null
    confidence: number | null
    notes: string[]
  }
}

export type StoreInitiatedConversationRequest = {
  instanceKey: string
  phone: string
  providerMessageId?: string
  messageText?: string
  payload?: Json
  mirrorOutbound?: boolean
}

function expiresIn(ms: number) {
  return new Date(Date.now() + ms).toISOString()
}

function normalizeMessage(value: string | null | undefined) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

export function isInstallmentReminderPreferenceCandidate(value: string | null | undefined) {
  const normalized = normalizeMessage(value)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!normalized) return false

  return [
    /\bparar\b/,
    /\bparem\b/,
    /\bcancel(?:ar|e|em|a)?\b/,
    /\bnao quero (?:mais )?receber\b/,
    /\bnao quero mais lembretes?\b/,
    /\bnao receber\b/,
    /\bdeixar de receber\b/,
    /\bsuspender\b/,
  ].some((pattern) => pattern.test(normalized))
}

async function setBirthdayGreetingPreference(input: {
  channel: ChannelRow
  remotePhone: string
  enabled: boolean
  changedAt: string
}) {
  const supabase = createAdminClient()
  const phoneVariants = [...getPhoneVariants(input.remotePhone)]
  const { data: existingRows, error: loadError } = await (supabase.from('whatsapp_message_preferences') as any)
    .select('id, remote_phone')
    .eq('store_id', input.channel.store_id)
    .in('remote_phone', phoneVariants)

  if (loadError) throw loadError

  const matchingRows = (existingRows ?? [])
    .filter((row: { remote_phone?: string | null }) => phonesMatch(row.remote_phone, input.remotePhone))

  const values = {
    birthday_greetings_enabled: input.enabled,
    birthday_greetings_changed_at: input.changedAt,
    updated_at: input.changedAt,
  }

  if (matchingRows.length > 0) {
    for (const row of matchingRows as Array<{ id: number }>) {
      const { error } = await (supabase.from('whatsapp_message_preferences') as any)
        .update(values)
        .eq('id', row.id)
        .lte('birthday_greetings_changed_at', input.changedAt)

      if (error) throw error
    }
    return
  }

  const { error } = await (supabase.from('whatsapp_message_preferences') as any)
    .insert({
      tenant_id: input.channel.tenant_id,
      store_id: input.channel.store_id,
      remote_phone: input.remotePhone,
      ...values,
    })

  if (error) throw error
}

async function loadCustomerMessagePreferences(storeId: number, remotePhone: string): Promise<{
  installmentRemindersEnabled: boolean
  birthdayGreetingsEnabled: boolean
} | null> {
  const supabase = createAdminClient()
  const phoneVariants = [...getPhoneVariants(remotePhone)]
  if (!phoneVariants.length) return null

  const { data, error } = await (supabase.from('whatsapp_message_preferences') as any)
    .select('remote_phone, installment_reminders_enabled, birthday_greetings_enabled')
    .eq('store_id', storeId)
    .in('remote_phone', phoneVariants)

  if (error) {
    if (error.code === '42703') return null
    throw error
  }

  const match = (data ?? []).find((row: { remote_phone?: string | null }) => phonesMatch(row.remote_phone, remotePhone))
  if (!match) return null

  return {
    installmentRemindersEnabled: match.installment_reminders_enabled !== false,
    birthdayGreetingsEnabled: match.birthday_greetings_enabled !== false,
  }
}

async function findRecentSentBirthdayGreetingContext(
  channel: ChannelRow,
  phone: string,
  nowMs = Date.now()
): Promise<BirthdayGreetingContext | null> {
  const phoneVariants = [...getPhoneVariants(phone)]
  if (!phoneVariants.length) return null

  const supabase = createAdminClient()
  const cutoffIso = new Date(nowMs - BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS).toISOString()
  const { data, error } = await (supabase.from('whatsapp_birthday_greetings') as any)
    .select('id, customer_id, outbound_message_id, remote_phone, birthday_date, birthday_year, sent_at, status')
    .eq('channel_id', channel.id)
    .eq('store_id', channel.store_id)
    .eq('tenant_id', channel.tenant_id)
    .eq('status', 'sent')
    .in('remote_phone', phoneVariants)
    .gte('sent_at', cutoffIso)
    .order('sent_at', { ascending: false })
    .limit(5)

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return null
    throw error
  }

  const match = ((data ?? []) as BirthdayGreetingHistoryRow[]).find((row) =>
    phonesMatch(row.remote_phone, phone)
  )
  return buildBirthdayGreetingContextFromRow(match, nowMs)
}

async function setInstallmentReminderPreference(input: {
  channel: ChannelRow
  remotePhone: string
  enabled: boolean
  changedAt: string
}) {
  const supabase = createAdminClient()
  const phoneVariants = [...getPhoneVariants(input.remotePhone)]
  const { data: existingRows, error: loadError } = await (supabase.from('whatsapp_message_preferences') as any)
    .select('id, remote_phone')
    .eq('store_id', input.channel.store_id)
    .in('remote_phone', phoneVariants)

  if (loadError) throw loadError

  const matchingRows = (existingRows ?? [])
    .filter((row: { remote_phone?: string | null }) => phonesMatch(row.remote_phone, input.remotePhone))

  const values = {
    installment_reminders_enabled: input.enabled,
    installment_reminders_changed_at: input.changedAt,
    updated_at: input.changedAt,
  }

  if (matchingRows.length > 0) {
    for (const row of matchingRows as Array<{ id: number }>) {
      const { error } = await (supabase.from('whatsapp_message_preferences') as any)
        .update(values)
        .eq('id', row.id)
        .lte('installment_reminders_changed_at', input.changedAt)

      if (error) throw error
    }
    return
  }

  const { error } = await (supabase.from('whatsapp_message_preferences') as any)
    .insert({
      tenant_id: input.channel.tenant_id,
      store_id: input.channel.store_id,
      remote_phone: input.remotePhone,
      ...values,
    })

  if (error) throw error
}

function preferenceChangedAt(providerCreatedAt: string | null | undefined) {
  const parsed = providerCreatedAt ? new Date(providerCreatedAt) : null
  return parsed && Number.isFinite(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString()
}

function looksLikeOrderStatusQuestion(message: string | null | undefined) {
  const normalized = normalizeMessage(message || undefined)
  if (!normalized) return false

  return [
    /\bos\b/,
    /\boculos\b/,
    /\bpedido\b/,
    /\bpronto\b/,
    /\baberta\b/,
    /\bretirada\b/,
    /\blente\b/,
    /\bmontagem\b/,
  ].some((pattern) => pattern.test(normalized))
}

function looksLikeGenericGreeting(message: string | null | undefined) {
  const normalized = normalizeMessage(message || undefined)
  if (!normalized) return false

  return [
    'oi',
    'ola',
    'hola',
    'bom dia',
    'boa tarde',
    'boa noite',
    'opa',
    'e ai',
    'eae',
  ].includes(normalized)
}

function menuText() {
  return [
    'Olá! Sou o atendimento automático da ótica.',
    '',
    'Nossa equipe pode estar em atendimento no momento, mas consigo te ajudar com algumas coisas por aqui:',
    '',
    '1 - Ver se meu óculos está pronto',
    '2 - Falar com atendente',
    '',
    'Digite o número da opção desejada.',
  ].join('\n')
}

function identifierPromptText() {
  return [
    'Não encontrei um pedido em aberto ligado a este WhatsApp.',
    '',
    'Se quiser, posso tentar localizar de outra forma. Envie o CPF do titular, o número do pedido ou o nome completo.',
  ].join('\n')
}

function thirdPartyIdentifierPromptText() {
  return [
    'Para consultar o pedido de outra pessoa, preciso confirmar um identificador do titular.',
    '',
    'Envie o nome completo, CPF ou número do pedido para eu tentar localizar com segurança.',
  ].join('\n')
}

function humanHandoffText() {
  return 'Certo. Vou deixar a conversa para nossa equipe continuar o atendimento por aqui.'
}

function iaraHandoffText(
  storeName: string | null | undefined,
  introduce = true,
  language = detectWhatsAppConversationLanguage(null)
) {
  const storeLabel = normalizeDisplayText(storeName)

  if (language === 'es') {
    return introduce
      ? `Soy IAra, la asistente virtual de ${storeLabel || 'la óptica'}. Voy a derivar tu solicitud a nuestro equipo para continuar la atención por aquí.`
      : 'Tu solicitud sigue derivada a nuestro equipo. Voy a reforzar la atención para que puedan continuar.'
  }

  if (language === 'en') {
    return introduce
      ? `I am IAra, the virtual assistant for ${storeLabel || 'the optical store'}. I will forward your request to our team to continue assisting you here.`
      : 'Your request is still with our team. I will reinforce it so they can continue assisting you.'
  }

  if (!introduce) {
    return 'Sua solicitação continua encaminhada para nossa equipe. Vou reforçar o atendimento por aqui para darem continuidade.'
  }

  const identity = storeLabel
    ? `Eu sou a IAra, assistente virtual da ${storeLabel}.`
    : 'Eu sou a IAra, assistente virtual da ótica.'

  return `${identity} Vou encaminhar sua solicitação para nossa equipe continuar o atendimento por aqui.`
}

function notFoundHandoffText() {
  return [
    'Sou a IAra, assistente virtual. Não consegui encontrar um pedido em aberto com essas informações.',
    'Vou deixar a conversa para nossa equipe continuar o atendimento por aqui.',
  ].join('\n')
}

function attachmentReceivedText() {
  return [
    'Recebi seu arquivo direitinho.',
    'Vou encaminhar para nossa equipe continuar o atendimento por aqui.',
  ].join('\n')
}

function attachmentFollowupText() {
  return 'Perfeito. Vou deixar esse atendimento com nossa equipe para analisar o arquivo e continuar por aqui.'
}

function aiGreetingText() {
  return 'Oi! Sou a IAra, assistente virtual da ótica. Como posso te ajudar hoje?'
}

function aiClarificationText() {
  return 'Entendi. Para eu te ajudar melhor, me diga por favor se você quer falar sobre pedido, horário da loja, pagamento, orçamento ou atendimento com a equipe.'
}

function buildClosedStoreText(hoursFacts: ReturnType<typeof evaluateStoreHours>) {
  const nextOpen = hoursFacts.next_open_schedule?.trim()
  const todaySchedule = hoursFacts.today_schedule?.trim()
  const weeklySchedule = hoursFacts.full_weekly_schedule?.trim()
  const exceptionalReason = hoursFacts.exceptional_closure_reason?.trim()
  const lowerReason = (exceptionalReason || '').toLowerCase()
  const isLunchBreak = lowerReason.includes('almo') || lowerReason.includes('intervalo')
  const nextSentence = nextOpen ? ` Voltamos ${nextOpen}.` : ''
  const weeklySentence = weeklySchedule ? ` Nosso hor\u00e1rio normal de atendimento \u00e9: ${weeklySchedule}.` : ''

  if (hoursFacts.is_exceptional_closure && exceptionalReason) {
    return `Oi! No momento nossa loja est\u00e1 fechada por um motivo especial: ${exceptionalReason}.${nextSentence} Queremos te atender assim que retornarmos, ent\u00e3o pode deixar sua mensagem por aqui.${weeklySentence}`.trim()
  }

  if (isLunchBreak) {
    return `Oi! No momento estamos em ${exceptionalReason || 'intervalo'} e por isso a loja est\u00e1 temporariamente fechada.${nextSentence} Queremos te atender assim que voltarmos.${weeklySentence}`.trim()
  }

  if (nextOpen.startsWith('Segunda-feira')) {
    return `Oi! No momento nossa loja est\u00e1 fechada.${nextSentence} Se preferir, j\u00e1 pode deixar sua mensagem que atenderemos voc\u00ea assim que abrirmos.${weeklySentence}`.trim()
  }

  if (nextOpen.startsWith('Hoje')) {
    return `Oi! No momento nossa loja est\u00e1 fechada, mas abrimos novamente ${nextOpen.toLowerCase()}. Queremos te atender, ent\u00e3o se preferir j\u00e1 pode deixar sua mensagem por aqui.${weeklySentence}`.trim()
  }

  if (todaySchedule && todaySchedule !== 'Fechado') {
    return `Oi! No momento estamos fora do hor\u00e1rio de atendimento de hoje (${todaySchedule}).${nextSentence} Queremos te atender assim que retornarmos.${weeklySentence}`.trim()
  }

  return `Oi! No momento nossa loja est\u00e1 fechada.${nextSentence} Queremos te atender assim que abrirmos, ent\u00e3o pode deixar sua mensagem por aqui.${weeklySentence}`.trim()
}

function normalizeDisplayText(value: string | null | undefined) {
  const normalized = String(value || '').trim()
  return normalized || null
}

function asJsonRecord(value: Json | StoreSettings | null | undefined): Record<string, Json | undefined> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, Json | undefined>
}

function readFirstString(
  record: Record<string, Json | undefined> | null,
  keys: string[]
) {
  if (!record) return null

  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  return null
}

function formatStoreAddress(store: StoreProfileRow) {
  const line1 = [store.street, store.number].map(normalizeDisplayText).filter(Boolean).join(', ')
  const line2 = [store.neighborhood, store.city, store.state].map(normalizeDisplayText).filter(Boolean).join(' - ')
  return [line1, line2].filter(Boolean).join(', ')
}

function buildStoreLocationText(store: StoreProfileRow) {
  const address = formatStoreAddress(store)
  if (!address) return null

  const phone = normalizeDisplayText(store.whatsapp) || normalizeDisplayText(store.phone)
  const mapsUrl = buildStoreMapsUrl(store)
  const extra = phone ? ` Se precisar, nosso contato é ${phone}.` : ''
  const mapsText = mapsUrl ? ` Se preferir, aqui esta nossa localizacao no mapa: ${mapsUrl}` : ''
  return `Nossa loja fica em ${address}.${mapsText}${extra}`.trim()
}

function buildStoreMapsUrl(store: StoreProfileRow) {
  const address = formatStoreAddress(store)
  if (!address) return null

  const query = new URLSearchParams({ query: address }).toString()
  return `https://www.google.com/maps/search/?api=1&${query}`
}

function buildStoreLocationReply(store: StoreProfileRow) {
  const address = formatStoreAddress(store)
  if (!address) return null

  const phone = normalizeDisplayText(store.whatsapp) || normalizeDisplayText(store.phone)
  const mapsUrl = buildStoreMapsUrl(store)
  const extra = phone ? ` Se precisar, nosso contato \u00e9 ${phone}.` : ''
  const mapsText = mapsUrl ? ` Se preferir, aqui est\u00e1 nossa localiza\u00e7\u00e3o no mapa: ${mapsUrl}` : ''
  return `Nossa loja fica em ${address}.${mapsText}${extra}`.trim()
}

function extractStoreHoursText(settings: StoreSettings | undefined) {
  const root = asJsonRecord(settings)
  const whatsappAutomation = asJsonRecord(root?.whatsapp_automation as Json | undefined)
  const storeInfo = asJsonRecord(whatsappAutomation?.store_info as Json | undefined)

  return readFirstString(storeInfo, [
    'store_hours_text',
    'business_hours_text',
    'opening_hours_text',
    'hours_text',
    'horario_funcionamento',
    'horario_atendimento',
  ]) ?? readFirstString(whatsappAutomation, [
    'store_hours_text',
    'business_hours_text',
    'opening_hours_text',
    'hours_text',
    'horario_funcionamento',
    'horario_atendimento',
  ]) ?? readFirstString(root, [
    'store_hours_text',
    'business_hours_text',
    'opening_hours_text',
    'hours_text',
    'horario_funcionamento',
    'horario_atendimento',
  ])
}

function buildStoreHoursText(store: StoreProfileRow) {
  const settings = ((store.settings || {}) as StoreSettings) || {}
  
  if (settings.store_hours) {
    const facts = evaluateStoreHours(settings.store_hours)
    return `Nosso horário de atendimento é: ${facts.full_weekly_schedule}.`
  }

  const hours = extractStoreHoursText(settings)
  if (!hours) return null

  return `Nosso horário de atendimento é ${hours}.`
}

function canUseAiForFreeform(message: string | undefined) {
  return normalizeDisplayText(message)?.length ? true : false
}

function buildAiPayload(classification: WhatsAppIntentClassification): ConversationMetadataRecord {
  return {
    aiIntent: classification.intent,
    aiConfidence: classification.confidence,
    aiAutomationCandidate: classification.automation_candidate,
    aiReasoningTags: classification.reasoning_tags,
  }
}

function buildAiStateMetadata(reason: string, classification: WhatsAppIntentClassification): ConversationMetadataRecord {
  return {
    reason,
    aiIntent: classification.intent,
    aiConfidence: classification.confidence,
    aiAutomationCandidate: classification.automation_candidate,
    aiReasoningTags: classification.reasoning_tags,
  }
}

function buildDecisionMetadata(input: {
  intent: string | null
  confidence?: number | null
  action: string
  outboundType: string | null
}) {
  return {
    lastIntent: input.intent,
    lastIntentConfidence: input.confidence ?? null,
    lastAction: input.action,
    lastOutboundType: input.outboundType,
    lastDecisionAt: new Date().toISOString(),
  } satisfies ConversationMetadataRecord
}

function buildPaymentInstallmentMetadata(
  installments: PaymentInstallmentMatch[] | null | undefined,
  fallbackPhone: string
): ConversationMetadataRecord {
  if (!installments || installments.length === 0) {
    return {
      paymentInstallmentHint: null,
    }
  }

  const first = installments[0]
  const customerName = typeof first.customer_name === 'string' && first.customer_name.trim().length > 0
    ? first.customer_name.trim()
    : null

  return {
    paymentInstallmentHint: {
      count: installments.length,
      firstInstallmentId: typeof first.installment_id === 'number' ? first.installment_id : null,
      customerId: typeof first.customer_id === 'number' ? first.customer_id : null,
      customerName,
      dueDate: typeof first.due_date === 'string' ? first.due_date : null,
      amount: typeof first.amount === 'number' ? first.amount : Number(first.amount || 0) || null,
      searchQuery: customerName || fallbackPhone,
      exactMatch: installments.length === 1,
      source: 'phone_match',
    } as unknown as Json,
  }
}

function buildPaymentInstallmentMetadataFromReminderContext(
  context: PaymentReminderContext | null | undefined,
  fallbackPhone: string
): ConversationMetadataRecord {
  if (!context || !context.installmentId) {
    return {
      paymentInstallmentHint: null,
    }
  }

  return {
    paymentInstallmentHint: {
      count: 1,
      firstInstallmentId: context.installmentId,
      customerId: context.customerId ?? null,
      customerName: null,
      dueDate: context.dueDate ?? null,
      amount: context.amount ?? null,
      searchQuery: fallbackPhone,
      exactMatch: true,
      source: 'reminder_context',
    } as unknown as Json,
  }
}

function buildPaymentInstallmentMetadataFromExactReceiptMatch(
  match: ExactReceiptInstallmentMatch
): ConversationMetadataRecord {
  return {
    paymentInstallmentHint: {
      count: 1,
      firstInstallmentId: match.installment_id,
      customerId: match.customer_id,
      customerName: match.customer_name,
      dueDate: match.due_date,
      amount: match.amount,
      searchQuery: match.customer_name || null,
      exactMatch: true,
      source: 'receipt_exact_match',
    } as unknown as Json,
  }
}

function formatPaymentFollowupText(customerName: string, installments: PaymentInstallmentMatch[]) {
  if (!installments.length) {
    return 'Consegui localizar o cadastro, mas vou chamar nossa equipe para confirmar os detalhes financeiros com você.'
  }

  const first = installments[0]
  const amount = Number(first.amount || 0)
  const amountText = amount > 0
    ? amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : null

  let dueDateText: string | null = null
  if (typeof first.due_date === 'string' && first.due_date.trim()) {
    const [y, m, d] = first.due_date.split('T')[0].split('-')
    if (y && m && d) {
      dueDateText = `${d}/${m}/${y}`
    }
  }

  const countText = installments.length === 1
    ? 'Encontrei 1 parcela em aberto'
    : `Encontrei ${installments.length} parcelas em aberto`

  const details = [amountText, dueDateText ? `com vencimento em ${dueDateText}` : null]
    .filter(Boolean)
    .join(' ')

  const suffix = details ? `, sendo a primeira ${details}` : ''
  return `${countText} para ${customerName}${suffix}. Vou chamar um atendente para te ajudar com os valores certinhos por aqui.`
}

function readPaymentReminderContext(metadata: Json | null | undefined): PaymentReminderContext | null {
  const record = toMetadataRecord(metadata)
  const raw = record.paymentReminderContext
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const value = raw as Record<string, unknown>
  const toNumber = (input: unknown) => (typeof input === 'number' && Number.isFinite(input) ? input : null)
  const toString = (input: unknown) => (typeof input === 'string' && input.trim() ? input.trim() : null)
  const expiresAt = toString(value.expiresAt)
  if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) return null

  return {
    reminderId: toNumber(value.reminderId),
    installmentId: toNumber(value.installmentId),
    customerId: toNumber(value.customerId),
    outboundMessageId: toNumber(value.outboundMessageId),
    sentAt: toString(value.sentAt),
    expiresAt,
    dueDate: toString(value.dueDate),
    amount: toNumber(value.amount),
    installmentNumber: toNumber(value.installmentNumber),
    totalInstallments: toNumber(value.totalInstallments),
  }
}

async function findRecentSentInstallmentReminderContext(
  channel: ChannelRow,
  phone: string,
  nowMs = Date.now()
): Promise<PaymentReminderContext | null> {
  const phoneVariants = [...getPhoneVariants(phone)]
  if (!phoneVariants.length) return null

  const supabase = createAdminClient()
  const cutoffIso = new Date(nowMs - INSTALLMENT_REMINDER_OPT_OUT_FALLBACK_MS).toISOString()
  const { data, error } = await (supabase.from('whatsapp_installment_reminders') as any)
    .select('id, installment_id, customer_id, outbound_message_id, remote_phone, due_date, sent_at, status, payload')
    .eq('channel_id', channel.id)
    .eq('store_id', channel.store_id)
    .eq('tenant_id', channel.tenant_id)
    .eq('status', 'sent')
    .in('remote_phone', phoneVariants)
    .gte('sent_at', cutoffIso)
    .order('sent_at', { ascending: false })
    .limit(5)

  if (error) throw error

  const match = ((data ?? []) as InstallmentReminderHistoryRow[]).find((row) =>
    phonesMatch(row.remote_phone, phone)
  )
  return buildPaymentReminderContextFromRow(match, nowMs)
}

function formatPaymentDueDate(value: string | null | undefined) {
  if (!value) return null
  const [year, month, day] = value.split('T')[0].split('-')
  if (!year || !month || !day) return null
  return `${day}/${month}/${year}`
}

function formatCurrencyBr(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function buildInstallmentLabel(context: PaymentReminderContext) {
  if (context.installmentNumber && context.totalInstallments) {
    return `${context.installmentNumber}/${context.totalInstallments}`
  }
  if (context.installmentNumber) {
    return `${context.installmentNumber}`
  }
  return null
}

function isPaymentReminderAcknowledgement(message: string | null | undefined) {
  const normalized = normalizeMessage(message || undefined)
  if (!normalized) return false

  const reactionOnly = /^[\s\u2764\u2665\uFE0F\u{1F44D}\u{1F44F}\u{1F64F}\u{1F60A}\u{1F60D}\u{1F970}]+$/u
  if (reactionOnly.test(normalized)) return true

  const textWithoutReactionEmoji = normalized
    .replace(/[\u2764\u2665\uFE0F\u{1F44D}\u{1F44F}\u{1F64F}\u{1F60A}\u{1F60D}\u{1F970}]/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return [
    'ok',
    'okay',
    'certo',
    'ta bom',
    'tudo certo',
    'entendi',
    'recebi',
    'obrigada',
    'obrigado',
    'valeu',
    'beleza',
    'combinado',
    'vou providenciar',
    'pode deixar',
    'obrigado pelo aviso',
    'obrigada pelo aviso',
    'amanha vou passar ai',
    'amanha vou passar ai ok',
  ].includes(textWithoutReactionEmoji)
}

function paymentReminderAcknowledgementText() {
  return 'Combinado! Obrigado pelo retorno. Qualquer dúvida, estamos por aqui.'
}

export function shouldAcknowledgeLatestPaymentReminder(input: {
  message: string | null | undefined
  reminderOutboundId: number | null | undefined
  latestOutboundId: number | null | undefined
  latestOutboundType: string | null | undefined
  hasInterveningInbound: boolean
}) {
  return isPaymentReminderAcknowledgement(input.message)
    && typeof input.reminderOutboundId === 'number'
    && input.reminderOutboundId === input.latestOutboundId
    && input.latestOutboundType === 'installment_due_reminder'
    && !input.hasInterveningInbound
}

async function isImmediatePaymentReminderAcknowledgement(input: {
  channelId: number
  phone: string
  inboundMessageId: number
  message: string | null | undefined
  context: PaymentReminderContext
}) {
  if (!isPaymentReminderAcknowledgement(input.message) || !input.context.outboundMessageId) return false
  const supabase = createAdminClient()
  const variants = [...getPhoneVariants(input.phone)]
  const { data: latestOutbound, error: outboundError } = await (supabase.from('whatsapp_outbound_messages') as any)
    .select('id, message_type, sent_at, created_at')
    .eq('channel_id', input.channelId)
    .in('remote_phone', variants)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (outboundError) throw outboundError
  if (Number(latestOutbound?.id) !== input.context.outboundMessageId) return false
  const sentAt = latestOutbound.sent_at || input.context.sentAt || latestOutbound.created_at
  if (!sentAt) return false

  const { data: interveningInbound, error: inboundError } = await (supabase.from('whatsapp_inbound_messages') as any)
    .select('id')
    .eq('channel_id', input.channelId)
    .in('remote_phone', variants)
    .gte('created_at', sentAt)
    .lt('id', input.inboundMessageId)
    .limit(1)
    .maybeSingle()
  if (inboundError) throw inboundError

  return shouldAcknowledgeLatestPaymentReminder({
    message: input.message,
    reminderOutboundId: input.context.outboundMessageId,
    latestOutboundId: Number(latestOutbound.id),
    latestOutboundType: latestOutbound.message_type,
    hasInterveningInbound: Boolean(interveningInbound),
  })
}

function looksLikePixRequest(message: string | null | undefined) {
  const normalized = normalizeMessage(message || undefined)
  if (!normalized) return false

  return [
    'pix',
    'chave pix',
    'manda a chave',
    'manda o pix',
    'me passa o pix',
    'passa o pix',
    'copia e cola',
    'qr code',
    'qrcode',
  ].some((term) => normalized.includes(term))
}

function looksLikeAmountRequest(message: string | null | undefined) {
  const normalized = normalizeMessage(message || undefined)
  if (!normalized) return false

  return [
    'qual o valor',
    'valor da parcela',
    'quanto ficou',
    'quanto e',
    'quanto é',
    'quanto devo',
    'valor',
  ].some((term) => normalized.includes(term))
}

function buildPixKeyBaseText(store: StoreProfileRow) {
  const pixKey = normalizeDisplayText(store.pix_key)
  if (!pixKey) return null

  const holder = normalizeDisplayText(store.razao_social) || normalizeDisplayText(store.name)
  return holder
    ? `Nossa chave Pix e ${pixKey}. Favorecido: ${holder}.`
    : `Nossa chave Pix e ${pixKey}.`
}

function buildReminderPixReply(store: StoreProfileRow, context: PaymentReminderContext) {
  const pixBase = buildPixKeyBaseText(store)
  if (!pixBase) return null

  const amountText = formatCurrencyBr(context.amount)
  const dueDateText = formatPaymentDueDate(context.dueDate)
  const installmentLabel = buildInstallmentLabel(context)
  const details = [
    installmentLabel ? `da parcela ${installmentLabel}` : 'da sua parcela',
    amountText ? `no valor de ${amountText}` : null,
    dueDateText ? `com vencimento em ${dueDateText}` : null,
  ].filter(Boolean).join(' ')

  return `Claro! ${pixBase}${details ? ` ${details}.` : ''} Se fizer o pagamento, pode me enviar o comprovante por aqui.`
}

function buildReminderAmountReply(context: PaymentReminderContext) {
  const amountText = formatCurrencyBr(context.amount)
  const dueDateText = formatPaymentDueDate(context.dueDate)
  const installmentLabel = buildInstallmentLabel(context)

  if (!amountText && !dueDateText) {
    return 'Consigo te ajudar com essa parcela. Se quiser, tambem posso te passar a chave Pix por aqui.'
  }

  const subject = installmentLabel ? `A parcela ${installmentLabel}` : 'Essa parcela'
  const details = [
    amountText ? `tem o valor de ${amountText}` : null,
    dueDateText ? `e vence em ${dueDateText}` : null,
  ].filter(Boolean).join(' ')

  return `${subject} ${details}. Se quiser, tambem posso te passar a chave Pix por aqui.`
}

function buildGenericPixReply(store: StoreProfileRow) {
  const pixBase = buildPixKeyBaseText(store)
  if (!pixBase) return null

  return `${pixBase} Se for sobre uma parcela especifica, me envie o nome completo ou CPF do titular que eu tento localizar o valor certinho.`
}

function paymentMatchedHandoffText(input?: {
  storeName: string | null | undefined
  introduce: boolean
  language: WhatsAppConversationLanguage
}) {
  if (input) {
    const storeLabel = normalizeDisplayText(input.storeName)

    if (input.language === 'es') {
      return input.introduce
        ? `Soy IAra, la asistente virtual de ${storeLabel || 'la óptica'}. Encontré una consulta financiera relacionada con este número y voy a derivar esta parte a nuestro equipo. Mientras tanto, también puedo ayudarte con dudas sobre pedidos y gafas.`
        : 'La consulta financiera sigue derivada a nuestro equipo. Mientras tanto, también puedo ayudarte con dudas sobre pedidos y gafas.'
    }

    if (input.language === 'en') {
      return input.introduce
        ? `I am IAra, the virtual assistant for ${storeLabel || 'the optical store'}. I found a financial request related to this number and will forward that part to our team. In the meantime, I can still help with questions about orders and glasses.`
        : 'The financial request is still with our team. In the meantime, I can still help with questions about orders and glasses.'
    }

    const identity = storeLabel
      ? `Eu sou a IAra, assistente virtual da ${storeLabel}.`
      : 'Eu sou a IAra, assistente virtual da ótica.'

    return input.introduce
      ? `${identity} Encontrei uma solicitação financeira relacionada a este número e vou encaminhar essa parte para nossa equipe continuar o atendimento por aqui. Enquanto isso, também posso ajudar com dúvidas sobre pedidos e óculos.`
      : 'A solicitação financeira continua encaminhada para nossa equipe. Enquanto isso, também posso ajudar com dúvidas sobre pedidos e óculos.'
  }

  return 'Encontrei o financeiro relacionado a esse numero e vou chamar nossa equipe para continuar o atendimento por aqui.'
}

function postSaleComplaintHandoffText() {
  return 'Poxa, sinto muito por isso. Vou encaminhar agora mesmo para nossa equipe continuar seu atendimento por aqui com prioridade.'
}

function postSaleLowConfidenceHandoffNote() {
  return 'Resposta de pos-venda sem classificacao segura. Revisar manualmente.'
}

function readPostSaleRatingOutcome(
  message: string | null | undefined,
  context: PostSaleContext | null
): PostSaleRatingOutcome | null {
  const rating = extractPostSaleRatingForStage(message, context?.stage)
  if (!rating || !context?.stage) return null
  return { rating, stage: 'awaiting_rating' }
}

async function recordPostSaleInteractionIfPossible(input: {
  channel: ChannelRow
  postSaleContext: PostSaleContext | null
  summary: string
  dedupe?: boolean
}) {
  if (!input.postSaleContext?.postSalesId) return

  await recordPostSaleInteraction({
    tenantId: input.channel.tenant_id,
    storeId: input.channel.store_id,
    postSalesId: input.postSaleContext.postSalesId,
    summary: input.summary,
    interactionType: 'WhatsApp Automatico',
    dedupe: input.dedupe,
  })
}

function applyForceAiPostClassificationRoute(
  route: WhatsAppPostClassificationDecision,
  classification: WhatsAppIntentClassification | null,
  controlMode: CustomerControlMode
): WhatsAppPostClassificationDecision {
  if (controlMode !== 'force_ai' || route !== 'silent_handoff') return route
  if (!classification) return route

  if (
    classification.intent === 'budget_request'
    || classification.intent === 'complaint_or_adaptation'
    || classification.intent === 'payment_info'
    || classification.intent === 'pickup_or_scheduling'
  ) {
    return classification.intent
  }

  return route
}

function normalizeAiSessionText(value: string | null | undefined) {
  const normalized = normalizeDisplayText(value)
  if (!normalized) return null

  return normalized
    .replace(/\s+/g, ' ')
    .slice(0, AI_SESSION_TEXT_MAX)
}

function toMetadataRecord(value: Json | null | undefined): ConversationMetadataRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as ConversationMetadataRecord
}

function readAiSessionMessages(metadata: Json | null | undefined): AiSessionMessage[] {
  const record = toMetadataRecord(metadata)
  const raw = record.aiSessionMessages
  if (!Array.isArray(raw)) return []

  return raw
    .map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
      const row = entry as Record<string, unknown>
      const role = row.role === 'customer' || row.role === 'assistant' || row.role === 'human'
        ? row.role
        : null
      const text = typeof row.text === 'string' ? normalizeAiSessionText(row.text) : null
      const at = typeof row.at === 'string' && row.at.trim() ? row.at.trim() : null
      if (!role || !text || !at) return null

      return {
        role,
        text,
        at,
      } satisfies AiSessionMessage
    })
    .filter(Boolean) as AiSessionMessage[]
}

function appendAiSessionMessage(
  metadata: Json | null | undefined,
  role: AiSessionMessageRole,
  text: string | null | undefined
): Json {
  const normalizedText = normalizeAiSessionText(text)
  if (!normalizedText) return mergeMetadata(metadata, {})

  const nextMessages = [
    ...readAiSessionMessages(metadata),
    {
      role,
      text: normalizedText,
      at: new Date().toISOString(),
    } satisfies AiSessionMessage,
  ].slice(-AI_SESSION_HISTORY_MAX)

  return mergeMetadata(metadata, {
    aiSessionMessages: nextMessages as unknown as Json,
    aiSessionUpdatedAt: new Date().toISOString(),
  })
}

function clearAiSessionMessages(metadata: Json | null | undefined): Json {
  return mergeMetadata(metadata, {
    aiSessionMessages: [] as unknown as Json,
    aiSessionEndedAt: new Date().toISOString(),
  })
}

function buildAiConversationHistoryFromMetadata(metadata: Json | null | undefined) {
  return readAiSessionMessages(metadata)
    .slice(-AI_SESSION_HISTORY_MAX)
    .map((entry) => `${entry.role === 'customer' ? 'cliente' : entry.role === 'human' ? 'equipe' : 'ia'}: ${entry.text}`)
}

function conversationHistoryRoleLabel(role: PersistedConversationRole) {
  if (role === 'customer') return 'cliente'
  if (role === 'human') return 'equipe'
  if (role === 'system') return 'sistema'
  return 'ia'
}

export function formatWhatsAppPersistedConversationHistory(entries: PersistedConversationEntry[]) {
  return entries
    .filter((entry) => entry.text.trim() && entry.at.trim())
    .sort((left, right) => new Date(left.at).getTime() - new Date(right.at).getTime())
    .slice(-AI_PERSISTED_HISTORY_MAX)
    .map((entry) => `${conversationHistoryRoleLabel(entry.role)}: ${normalizeAiSessionText(entry.text)}`)
    .filter((entry): entry is string => Boolean(entry))
}

function mergeMetadata(
  base: Json | null | undefined,
  patch: ConversationMetadataRecord
): Json {
  return {
    ...toMetadataRecord(base),
    ...patch,
  }
}

function buildInboundContextMetadata(input: {
  providerMessageId: string
  effectiveMessageText: string | null
  hasAttachment: boolean
  attachmentKind: string | null
  mimeType: string | null
  fileName: string | null
  caption: string | null
  statusReferenceId?: string | null
  statusInteractionType?: string | null
}) {
  return {
    lastInboundAt: new Date().toISOString(),
    lastInboundProviderMessageId: input.providerMessageId,
    lastInboundText: input.effectiveMessageText,
    lastInboundHasAttachment: input.hasAttachment,
    lastInboundAttachmentKind: input.attachmentKind,
    lastInboundMimeType: input.mimeType,
    lastInboundFileName: input.fileName,
    lastInboundCaption: input.caption,
    lastInboundStatusReferenceId: input.statusReferenceId || null,
    lastInboundStatusInteractionType: input.statusInteractionType || null,
  } satisfies ConversationMetadataRecord
}

async function maybeHumanizeOutboundFromCanonical(
  payload: ConversationMetadataRecord,
  canonicalText: string,
  storeName?: string | null,
  context?: {
    userMessageText?: string | null
    conversationHistory?: string[]
  },
  enabled = false,
  failClosedOnError = false
) {
  const canonical = extractWhatsAppCanonicalReply(payload)
  const plan = decideWhatsAppHumanization(enabled, canonical)
  if (plan.decision !== 'apply' || !canonical || !plan.intent) {
    return { shouldSend: true as const, text: canonicalText, payload, aiResult: undefined as WhatsAppAiResult<any> | undefined }
  }

  const humanizationInput = {
    intent: plan.intent,
    action: canonical.action,
    outboundType: canonical.outboundType,
    canonicalReply: canonical.canonicalReply,
    userMessageText: context?.userMessageText || undefined,
    conversationHistory: context?.conversationHistory || [],
    storeName: storeName || null,
    facts: canonical.facts,
    tone: 'friendly' as const,
    policy: {
      mustKeepShort: true,
      mustNotAddInformation: true,
    },
  }
  let humanized = await humanizeWhatsAppReply(humanizationInput)

  function renderWithoutContingencyText(rendered: ReturnType<typeof applyWhatsAppHumanizationOutcome>) {
    if (!rendered.shouldSend) {
      const result = rendered.payload.humanization as unknown as { rejectionReason?: unknown; error?: unknown }
      const reason = typeof result?.rejectionReason === 'string'
        ? result.rejectionReason
        : result?.error ? 'provider_failure' : 'unsafe_generation'
      console.warn(`[WhatsApp IA] Resposta suprimida: ${reason}`)
    }
    return !rendered.shouldSend && !failClosedOnError
      ? { ...rendered, shouldSend: true as const, text: canonicalText }
      : rendered
  }

  if (humanized.success) {
    const firstRender = applyWhatsAppHumanizationOutcome(payload, {
      success: true,
      provider: humanized.provider,
      model: humanized.model,
      attempts: humanized.attempts,
      replyText: humanized.data.reply_text,
    }, { enforcePostSaleSemantics: failClosedOnError })
    const isIdentifierRequest = canonical.intent === 'order_status'
      && (canonical.action === 'request_identifier'
        || canonical.outboundType === 'identifier_prompt'
        || canonical.outboundType === 'order_disambiguation_prompt')
    const isOrderHandoff = canonical.intent === 'order_status'
      && (canonical.action === 'human_handoff' || canonical.action === 'repeat_handoff')
    if ((isIdentifierRequest || isOrderHandoff) && firstRender.payload.humanization?.success !== true) {
      humanized = await humanizeWhatsAppReply({
        ...humanizationInput,
        validationFeedback: isOrderHandoff
          ? 'Apresente-se como IAra e diga que um atendente ou a equipe continuará a verificação. Redija uma mensagem curta e natural com palavras próprias, contextualizada ao pedido do cliente; não copie a resposta canônica. Não afirme que a OS foi encontrada, está pronta ou em produção. Não peça novamente o mesmo identificador.'
          : 'Peça somente um identificador para localizar o pedido, sem mencionar horário ou status.',
      })
    } else {
      return { ...renderWithoutContingencyText(firstRender), aiResult: humanized }
    }
  }

  if (!humanized.success) {
    return {
      ...renderWithoutContingencyText(applyWhatsAppHumanizationOutcome(payload, {
      success: false,
      error: humanized.error,
      }, { enforcePostSaleSemantics: failClosedOnError })),
      aiResult: humanized,
    }
  }

  return {
    ...renderWithoutContingencyText(applyWhatsAppHumanizationOutcome(payload, {
      success: true,
      provider: humanized.provider,
      model: humanized.model,
      attempts: humanized.attempts,
      replyText: humanized.data.reply_text,
    }, { enforcePostSaleSemantics: failClosedOnError })),
    aiResult: humanized,
  }
}

type WhatsAppFinalWriterContext = {
  enabled: boolean
  storeName?: string | null
  userMessageText?: string | null
  conversationHistory?: string[]
  onResult?: (result: WhatsAppAiResult<any>) => Promise<void>
}

function hasRecentAttachmentContext(state: ConversationStateRow | null) {
  if (state?.state === 'waiting_human_after_attachment') return true

  const metadata = toMetadataRecord(state?.metadata)
  return metadata.lastInboundHasAttachment === true
}

function hasKnownOpenOrderContext(state: ConversationStateRow | null) {
  const metadata = toMetadataRecord(state?.metadata)
  return typeof metadata.lastKnownServiceOrderId === 'number' && metadata.lastKnownServiceOrderId > 0
}

function buildRecentContextFromMetadata(
  metadata: Json | null | undefined,
  currentMessageText: string | null
) {
  const record = toMetadataRecord(metadata)
  const lines: string[] = []

  const lastAction = normalizeDisplayText(typeof record.lastAction === 'string' ? record.lastAction : null)
  if (lastAction) {
    lines.push(`ultima_acao=${lastAction}`)
  }

  const lastIntent = normalizeDisplayText(typeof record.lastIntent === 'string' ? record.lastIntent : null)
  if (lastIntent) {
    const confidence = typeof record.lastIntentConfidence === 'number'
      ? record.lastIntentConfidence.toFixed(2)
      : null
    lines.push(confidence ? `ultima_intencao=${lastIntent} (${confidence})` : `ultima_intencao=${lastIntent}`)
  }

  const lastOutboundType = normalizeDisplayText(typeof record.lastOutboundType === 'string' ? record.lastOutboundType : null)
  if (lastOutboundType) {
    lines.push(`ultimo_outbound=${lastOutboundType}`)
  }

  const postSaleContext = readPostSaleContext(metadata)
  if (postSaleContext?.stage) {
    lines.push(`pos_venda_etapa=${postSaleContext.stage}`)
  }

  if (record.lastInboundHasAttachment === true) {
    const attachmentKind = normalizeDisplayText(typeof record.lastInboundAttachmentKind === 'string' ? record.lastInboundAttachmentKind : null)
    lines.push(attachmentKind ? `houve_anexo_recente=${attachmentKind}` : 'houve_anexo_recente=true')
  }

  const lastInboundText = normalizeDisplayText(typeof record.lastInboundText === 'string' ? record.lastInboundText : null)
  if (lastInboundText && lastInboundText !== currentMessageText) {
    lines.push(`ultima_msg_cliente=${lastInboundText.slice(0, 160)}`)
  }

  return lines.slice(0, 4)
}
function optionFromMessage(message: string | undefined): '1' | '2' | null {
  const normalized = normalizeMessage(message)
  if (/^\s*1\s*$/.test(normalized)) return '1'
  if (/^\s*2\s*$/.test(normalized)) return '2'
  if (normalized.includes('atendente') || normalized.includes('humano')) return '2'
  return null
}

function numberCandidates(message: string | undefined) {
  return Array.from(String(message || '').matchAll(/\d+/g))
    .map((match) => match[0])
    .filter(Boolean)
}

function meaningfulName(message: string | undefined) {
  const normalized = String(message || '')
    .trim()
    .replace(/\s+/g, ' ')
  return normalized.length >= 5 ? normalized : null
}

function normalizePersonName(value: string | null | undefined) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function namesLikelyReferToSamePerson(left: string | null | undefined, right: string | null | undefined) {
  const normalizedLeft = normalizePersonName(left)
  const normalizedRight = normalizePersonName(right)
  if (!normalizedLeft || !normalizedRight) return false
  if (normalizedLeft === normalizedRight) return true
  if (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)) return true

  const leftTokens = normalizedLeft.split(' ').filter((token) => token.length >= 3)
  const rightTokens = normalizedRight.split(' ').filter((token) => token.length >= 3)
  if (!leftTokens.length || !rightTokens.length) return false

  return leftTokens.some((token) => rightTokens.includes(token))
}

function getReferencedOrderStatusName(classification: WhatsAppIntentClassification) {
  return classification.entities.patient_name
    || classification.entities.customer_name
    || null
}

function shouldRequestThirdPartyIdentifier(
  classification: WhatsAppIntentClassification,
  customerByPhone: CustomerRow | null,
  serviceOrderByPhone: OpenOsRow | null
) {
  const referencedName = getReferencedOrderStatusName(classification)
  if (!referencedName || !customerByPhone) return false

  if (namesLikelyReferToSamePerson(referencedName, customerByPhone.full_name)) {
    return false
  }

  if (serviceOrderByPhone?.dependente_name && namesLikelyReferToSamePerson(referencedName, serviceOrderByPhone.dependente_name)) {
    return false
  }

  return true
}

function inferPersistentPostSaleStage(status: string | null, interactions: Array<{ resumo: string | null }>) {
  if (status === 'Concluido') return 'completed'

  const latestSummaries = interactions
    .map((interaction) => normalizeMessage(interaction.resumo || ''))
    .filter(Boolean)

  if (latestSummaries.some((summary) => summary.includes('handoff') || summary.includes('reclamacao') || summary.includes('adaptacao ruim'))) {
    return 'handoff'
  }

  if (latestSummaries.some((summary) => summary.includes('pedido de nota') || summary.includes('sem informar uma nota'))) {
    return 'awaiting_rating'
  }

  return 'awaiting_feedback'
}

async function hasRecentSentPostSaleFollowup(channel: ChannelRow, phone: string) {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_post_sale_followups') as any)
    .select('id')
    .eq('channel_id', channel.id)
    .eq('store_id', channel.store_id)
    .eq('tenant_id', channel.tenant_id)
    .in('remote_phone', [...getPhoneVariants(phone)])
    .eq('status', 'sent')
    .gte('sent_at', new Date(Date.now() - POST_SALE_PERSISTENT_MEMORY_MS).toISOString())
    .limit(1)
  if (error) throw error
  return Boolean(data?.length)
}

async function loadPersistentPostSaleMemory(channel: ChannelRow, phone: string): Promise<PersistentPostSaleMemory | null> {
  const customer = await findCustomerByPhone(channel.store_id, phone)
  if (!customer?.id) return null

  const supabase = createAdminClient()
  const { data: orders, error: ordersError } = await (supabase.from('service_orders') as any)
    .select(`
      id,
      customer_id,
      dt_entregue_em,
      dependentes ( full_name ),
      post_sales ( id, status, avaliacao_cliente, updated_at, created_at )
    `)
    .eq('store_id', channel.store_id)
    .eq('tenant_id', channel.tenant_id)
    .eq('customer_id', customer.id)
    .not('dt_entregue_em', 'is', null)
    .order('dt_entregue_em', { ascending: false })
    .limit(10)

  if (ordersError) throw ordersError

  const candidates = ((orders || []) as any[])
    .map((order) => ({
      order,
      postSale: Array.isArray(order.post_sales) ? order.post_sales[0] : order.post_sales,
    }))
    .filter((item) => item.postSale?.id)
    .sort((left, right) => {
      const leftOpen = left.postSale.status === 'Em Acompanhamento' ? 1 : 0
      const rightOpen = right.postSale.status === 'Em Acompanhamento' ? 1 : 0
      if (leftOpen !== rightOpen) return rightOpen - leftOpen
      return new Date(right.postSale.updated_at || right.postSale.created_at || 0).getTime()
        - new Date(left.postSale.updated_at || left.postSale.created_at || 0).getTime()
    })

  // Recover only a confirmed contact, never infer a follow-up from a sale alone.
  const { data: confirmedFollowups, error: followupsError } = await (supabase.from('whatsapp_post_sale_followups') as any)
    .select('id,service_order_id,covered_service_order_ids,sent_at')
    .eq('channel_id', channel.id)
    .eq('store_id', channel.store_id)
    .eq('tenant_id', channel.tenant_id)
    .eq('customer_id', customer.id)
    .in('remote_phone', [...getPhoneVariants(phone)])
    .eq('status', 'sent')
    .gte('sent_at', new Date(Date.now() - POST_SALE_PERSISTENT_MEMORY_MS).toISOString())
    .order('sent_at', { ascending: false })
  if (followupsError) throw followupsError
  const confirmedFollowup = uniqueOpenConfirmedFollowup(
    (confirmedFollowups || []) as Array<{ id: number; service_order_id: number; covered_service_order_ids: number[]; sent_at: string }>,
    candidates.filter(item => item.postSale.status === 'Em Acompanhamento').map(item => Number(item.order.id)))
  if (!confirmedFollowup) return null
  const selected = candidates.find(item => Number(item.order.id) === Number(confirmedFollowup.service_order_id))
  if (!selected) return null

  const postSaleId = Number(selected.postSale.id)
  const { data: interactions, error: interactionsError } = await (supabase.from('post_sales_interactions') as any)
    .select('tipo_contato, resumo, created_at')
    .eq('post_sales_id', postSaleId)
    .order('created_at', { ascending: false })
    .limit(6)

  if (interactionsError) throw interactionsError

  const postSaleStatus = typeof selected.postSale.status === 'string' ? selected.postSale.status : null
  const stage = inferPersistentPostSaleStage(postSaleStatus, interactions || [])
  const postSaleUpdatedAt = new Date(selected.postSale.updated_at || selected.postSale.created_at || 0).getTime()
  const lastInteractionAt = interactions?.[0]?.created_at
    ? new Date(interactions[0].created_at).getTime()
    : 0
  const lastMovementAt = Math.max(postSaleUpdatedAt, lastInteractionAt, Date.parse(confirmedFollowup.sent_at))
  if (!Number.isFinite(lastMovementAt) || Date.now() - lastMovementAt > POST_SALE_PERSISTENT_MEMORY_MS) {
    return null
  }

  const deliveryDate = typeof selected.order.dt_entregue_em === 'string'
    ? selected.order.dt_entregue_em.slice(0, 10)
    : null
  const lastInteraction = (interactions || [])[0]?.resumo || null
  const lastInteractionText = normalizeDisplayText(lastInteraction)
  const dependentName = selected.order.dependentes?.full_name || null
  const recentContextLines = [
    `pos_venda_persistente_status=${postSaleStatus || 'desconhecido'}`,
    `pos_venda_persistente_etapa=${stage}`,
    `pos_venda_persistente_os=${selected.order.id}`,
    deliveryDate ? `pos_venda_persistente_entrega=${deliveryDate}` : null,
    dependentName ? `pos_venda_persistente_paciente=${dependentName}` : null,
    lastInteractionText ? `pos_venda_ultima_interacao=${lastInteractionText.slice(0, 140)}` : null,
    stage === 'handoff' ? 'instrucao_pos_venda_handoff=se parecer continuacao deste caso, encaminhe para humano; nao reassuma o atendimento automatico' : null,
    'instrucao_pos_venda=se a mensagem atual nao for claramente resposta ao acompanhamento, trate como assunto novo',
  ].filter((line): line is string => Boolean(line))

  const context = stage === 'completed'
    ? null
    : {
        postSalesId: postSaleId,
        followupId: Number(confirmedFollowup.id),
        serviceOrderId: Number(selected.order.id),
        customerId: customer.id,
        deliveryDate,
        stage,
        ratingPromptCount: stage === 'awaiting_rating' ? 1 : 0,
      } satisfies PostSaleContext

  return {
    context,
    recentContextLines,
    isRecoverableAutomationContext: postSaleStatus === 'Em Acompanhamento' && Boolean(context),
  }
}

const ACTIVE_CHANNEL_CACHE_MS = 60_000
const activeChannelCache = new Map<string, { at: number, channel: ChannelRow | null }>()

async function findActiveChannel(instanceKey: string): Promise<ChannelRow | null> {
  const cached = activeChannelCache.get(instanceKey)
  if (cached && Date.now() - cached.at < ACTIVE_CHANNEL_CACHE_MS) return cached.channel

  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_store_channels') as any)
    .select('id, tenant_id, store_id, instance_key, phone_number, is_active')
    .eq('provider', 'evolution')
    .eq('instance_key', instanceKey)
    .eq('is_active', true)
    .maybeSingle()

  if (error) throw error
  const channel = data ?? null
  activeChannelCache.set(instanceKey, { at: Date.now(), channel })
  return channel
}

async function findCustomerByPhone(storeId: number, phone: string): Promise<CustomerRow | null> {
  const supabase = createAdminClient()
  const digits = digitsOnly(phone)
  const suffix = digits.slice(-8)
  if (suffix.length < 8) return null

  const { data, error } = await (supabase.from('customers') as any)
    .select('id, full_name, cpf, fone_movel, phone')
    .eq('store_id', storeId)
    .or(`fone_movel.ilike.%${suffix}%,phone.ilike.%${suffix}%`)
    .limit(100)

  if (error) throw error

  if (usesWhatsAppRedesignPolicies(storeId)) return findUniqueCustomerPhoneMatch(phone, (data ?? []) as CustomerRow[])

  const strictMatch = (data ?? []).find((customer: CustomerRow) =>
    phonesMatch(phone, customer.fone_movel) || phonesMatch(phone, customer.phone)
  ) ?? null
  if (strictMatch) return strictMatch

  const looseMatches = (data ?? []).filter((customer: CustomerRow) =>
    phonesMatchLast8(phone, customer.fone_movel) || phonesMatchLast8(phone, customer.phone)
  )
  return looseMatches.length === 1 ? looseMatches[0] : null
}

async function findCustomerByCpf(storeId: number, cpf: string): Promise<CustomerRow | null> {
  const supabase = createAdminClient()
  const digits = digitsOnly(cpf)
  if (digits.length !== 11) return null

  const { data, error } = await (supabase.from('customers') as any)
    .select('id, full_name, cpf')
    .eq('store_id', storeId)
    .eq('cpf', digits)
    .maybeSingle()

  if (error) throw error
  return data ?? null
}

async function findCustomersByName(storeId: number, name: string): Promise<CustomerRow[]> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('customers') as any)
    .select('id, full_name, cpf')
    .eq('store_id', storeId)
    .ilike('full_name', `%${name}%`)
    .limit(10)

  if (error) throw error
  return data ?? []
}

async function findOpenInstallmentsByCustomerIds(storeId: number, customerIds: number[]) {
  if (!customerIds.length) return []

  const supabase = createAdminClient()
  const uniqueIds = [...new Set(customerIds.filter((id) => Number.isFinite(id) && id > 0))]
  if (!uniqueIds.length) return []

  const { data: parcelas, error } = await (supabase.from('financiamento_parcelas') as any)
    .select(`
      id,
      data_vencimento,
      valor_parcela,
      status,
      customer_id
    `)
    .eq('store_id', storeId)
    .in('customer_id', uniqueIds)
    .is('data_pagamento', null)
    .neq('status', 'pago')

  if (error) throw error
  return (parcelas || []) as Array<{
    id: number
    data_vencimento: string | null
    valor_parcela: number | null
    status: string | null
    customer_id: number
  }>
}

async function findOpenInstallmentsByIdentifier(
  storeId: number,
  message: string | undefined
): Promise<{ customer: CustomerRow; installments: PaymentInstallmentMatch[] } | null> {
  const allDigits = digitsOnly(message)

  if (allDigits.length === 11) {
    const customer = await findCustomerByCpf(storeId, allDigits)
    if (customer) {
      const installments = await findOpenInstallmentsByCustomerIds(storeId, [customer.id])
      if (installments.length > 0) {
        return {
          customer,
          installments: installments.map((item) => ({
            installment_id: item.id,
            customer_id: item.customer_id,
            due_date: item.data_vencimento,
            amount: item.valor_parcela,
            customer_name: customer.full_name,
          })),
        }
      }
    }
  }

  const name = meaningfulName(message)
  if (!name) return null

  const customers = await findCustomersByName(storeId, name)
  if (!customers.length) return null

  for (const customer of customers) {
    const installments = await findOpenInstallmentsByCustomerIds(storeId, [customer.id])
    if (installments.length > 0) {
      return {
        customer,
        installments: installments.map((item) => ({
          installment_id: item.id,
          customer_id: item.customer_id,
          due_date: item.data_vencimento,
          amount: item.valor_parcela,
          customer_name: customer.full_name,
        })),
      }
    }
  }

  return null
}

async function findExactInstallmentMatchByReceipt(
  storeId: number,
  phone: string,
  receiptAmount: number | null | undefined
): Promise<ExactReceiptInstallmentMatch | null> {
  if (typeof receiptAmount !== 'number' || !Number.isFinite(receiptAmount) || receiptAmount <= 0) {
    return null
  }

  const installments = await findOpenInstallmentsByPhone(storeId, phone)
  if (!installments.length) return null

  const matches = installments.filter((item: PaymentInstallmentMatch) => {
    const amount = typeof item.amount === 'number' ? item.amount : Number(item.amount || 0)
    return Number.isFinite(amount) && Math.abs(amount - receiptAmount) < 0.01
  })

  if (matches.length !== 1) return null

  const match = matches[0]
  return {
    installment_id: Number(match.installment_id),
    customer_id: typeof match.customer_id === 'number' ? match.customer_id : null,
    due_date: typeof match.due_date === 'string' ? match.due_date : null,
    amount: typeof match.amount === 'number' ? match.amount : Number(match.amount || 0) || null,
    customer_name: typeof match.customer_name === 'string' ? match.customer_name : null,
  }
}

async function findLatestOpenOs(storeId: number, customerId: number): Promise<OpenOsRow | null> {
  const orders = await findOpenOsForCustomer(storeId, customerId, 1)
  return orders[0] ?? null
}

async function findOpenOsForCustomer(storeId: number, customerId: number, limit = 5): Promise<OpenOsRow[]> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('service_orders') as any)
    .select(`
      id,
      protocolo_fisico,
      created_at,
      dt_pedido_em,
      dt_lente_chegou,
      stores(own_lab:settings->has_own_lab),
      dt_montado_em,
      armacao_com_cliente,
      dependentes ( full_name )
    `)
    .eq('store_id', storeId)
    .eq('customer_id', customerId)
    .is('dt_entregue_em', null)
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(limit, 10)))

  if (error) throw error
  return (data || []).map((row: any) => ({
    id: row.id,
    protocolo_fisico: row.protocolo_fisico ?? null,
    created_at: row.created_at,
    dependente_name: row.dependentes?.full_name ?? null,
    dt_pedido_em: row.dt_pedido_em,
    dt_lente_chegou: row.stores?.own_lab === false ? null : row.dt_lente_chegou,
    dt_montado_em: row.dt_montado_em,
    armacao_com_cliente: row.armacao_com_cliente ?? false,
  }))
}

async function findOpenOsByNumber(storeId: number, value: string, customerId?: number): Promise<{ customer: CustomerRow; serviceOrder: OpenOsRow } | null> {
  const supabase = createAdminClient()
  const digits = digitsOnly(value)
  if (!digits) return null

  let query = (supabase.from('service_orders') as any)
    .select(`
      id,
      protocolo_fisico,
      created_at,
      dt_pedido_em,
      dt_lente_chegou,
      stores(own_lab:settings->has_own_lab),
      dt_montado_em,
      armacao_com_cliente,
      customers ( id, full_name, cpf ),
      dependentes ( full_name )
    `)
    .eq('store_id', storeId)
    .is('dt_entregue_em', null)
    .order('created_at', { ascending: false })
    .limit(1)

  if (customerId !== undefined) query = query.eq('customer_id', customerId)

  if (/^\d+$/.test(digits)) {
    query = query.or(`id.eq.${Number(digits)},protocolo_fisico.eq.${digits}`)
  }

  const { data, error } = await query.maybeSingle()
  if (error) throw error
  if (!data?.customers) return null

  return {
    customer: {
      id: data.customers.id,
      full_name: data.customers.full_name,
      cpf: data.customers.cpf ?? null,
    },
    serviceOrder: {
      id: data.id,
      protocolo_fisico: data.protocolo_fisico ?? null,
      created_at: data.created_at,
      dependente_name: data.dependentes?.full_name ?? null,
      dt_pedido_em: data.dt_pedido_em,
      dt_lente_chegou: data.stores?.own_lab === false ? null : data.dt_lente_chegou,
      dt_montado_em: data.dt_montado_em,
      armacao_com_cliente: data.armacao_com_cliente ?? false,
    },
  }
}

async function findOpenOsByOrderNumberOnly(storeId: number, message: string | undefined, customerId?: number) {
  const digits = digitsOnly(message)
  if (!digits || digits.length >= 11) return null

  for (const candidate of numberCandidates(message)) {
    const candidateDigits = digitsOnly(candidate)
    if (!candidateDigits || candidateDigits.length >= 11) continue
    const result = await findOpenOsByNumber(storeId, candidateDigits, customerId)
    if (result) return result
  }

  return null
}

async function findOpenOsByIdentifier(
  storeId: number,
  message: string | undefined
): Promise<{ customer: CustomerRow; serviceOrder: OpenOsRow } | null> {
  const allDigits = digitsOnly(message)
  const candidates = numberCandidates(message)
  if (allDigits.length === 11) {
    const customer = await findCustomerByCpf(storeId, allDigits)
    if (customer) {
      const serviceOrder = await findLatestOpenOs(storeId, customer.id)
      if (serviceOrder) return { customer, serviceOrder }
    }
  }

  for (const candidate of candidates) {
    const digits = digitsOnly(candidate)
    if (digits.length > 0 && digits.length < 11) {
      const result = await findOpenOsByNumber(storeId, digits)
      if (result) return result
    }
  }

  const name = meaningfulName(message)
  if (!name) return null

  const customers = await findCustomersByName(storeId, name)
  for (const customer of customers) {
    const serviceOrder = await findLatestOpenOs(storeId, customer.id)
    if (serviceOrder) return { customer, serviceOrder }
  }

  return null
}

async function findOpenOsBySenderIdentifier(
  storeId: number,
  phone: string,
  message: string | undefined
): Promise<{ customer: CustomerRow; serviceOrder: OpenOsRow } | null> {
  const customer = await findCustomerByPhone(storeId, phone)
  if (!customer) return null

  const explicitNumber = extractExplicitOrderNumber(message)
  const digits = digitsOnly(message)
  if (!explicitNumber && digits.length === 11) {
    if (digitsOnly(customer.cpf) !== digits) return null
    const serviceOrder = await findLatestOpenOs(storeId, customer.id)
    return serviceOrder ? { customer, serviceOrder } : null
  }

  return findOpenOsByOrderNumberOnly(storeId, explicitNumber ? `OS ${explicitNumber}` : message, customer.id)
}

const STORE_PROFILE_CACHE_MS = 60_000
const storeProfileCache = new Map<number, { at: number, profile: StoreProfileRow }>()

async function loadStoreProfile(storeId: number): Promise<StoreProfileRow> {
  const cached = storeProfileCache.get(storeId)
  if (cached && Date.now() - cached.at < STORE_PROFILE_CACHE_MS) return cached.profile

  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('stores') as any)
    .select('id, name, razao_social, whatsapp, phone, street, number, neighborhood, city, state, settings, pix_key, pix_city')
    .eq('id', storeId)
    .single()

  if (error) throw error
  const profile = data as StoreProfileRow
  storeProfileCache.set(storeId, { at: Date.now(), profile })
  return profile
}

async function loadStoreWhatsAppSettings(storeId: number) {
  const profile = await loadStoreProfile(storeId)
  const settings = ((profile.settings || {}) as StoreSettings) || {}
  return settings.whatsapp_automation
}

function isWhatsAppAutomationEnabled(settings: StoreSettings['whatsapp_automation'] | undefined) {
  return settings?.enabled !== false
}

function isWhatsAppAiResponderEnabled(settings: StoreSettings['whatsapp_automation'] | undefined) {
  return settings?.ai_responder?.enabled === true
}

function isWhatsAppToolAgentEnabled(settings: StoreSettings['whatsapp_automation'] | undefined) {
  return settings?.ai_responder?.enabled === true && settings.ai_responder?.tools_enabled === true
}

async function findLastOutboundStatus(channelId: number, phone: string): Promise<LastOutboundStatusRow | null> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_outbound_messages') as any)
    .select('created_at, message_text, payload')
    .eq('channel_id', channelId)
    .eq('remote_phone', phone)
    .eq('message_type', 'os_status')
    .in('status', ['pending', 'sent'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data ?? null
}

async function isKnownSystemOutbound(channelId: number, providerMessageId: string | undefined): Promise<boolean> {
  const normalizedProviderMessageId = String(providerMessageId || '').trim()
  if (!normalizedProviderMessageId) return false

  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_outbound_messages') as any)
    .select('id')
    .eq('channel_id', channelId)
    .eq('provider_message_id', normalizedProviderMessageId)
    .maybeSingle()

  if (error) throw error
  return Boolean(data?.id)
}

function extractStatusCode(payload: Json | null): WhatsAppOsStatusCode | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null

  const statusCode = payload.statusCode
  return typeof statusCode === 'string' ? (statusCode as WhatsAppOsStatusCode) : null
}

function inferStatusCodeFromText(messageText: string): WhatsAppOsStatusCode | null {
  const normalized = normalizeMessage(messageText)

  if (normalized.includes('pode vir retirar') || normalized.includes('ficou pronto')) return 'ready_for_pickup'
  if (normalized.includes('aguardando armacao') || normalized.includes('trazer na loja')) return 'lens_arrived_needs_frame'
  if (normalized.includes('fila da montagem') || normalized.includes('entrou na fila de montagem')) return 'lens_arrived_assembling'
  if (normalized.includes('em producao') || normalized.includes('no laboratorio') || normalized.includes('aberta e em preparacao')) {
    return 'lens_in_production'
  }

  return null
}

function shouldSilenceRepeatedStatus(
  lastOutbound: LastOutboundStatusRow | null,
  currentStatusCode: WhatsAppOsStatusCode
) {
  if (!lastOutbound) return false

  const lastStatusCode = extractStatusCode(lastOutbound.payload)
    ?? inferStatusCodeFromText(lastOutbound.message_text)
  if (!lastStatusCode || lastStatusCode !== currentStatusCode) return false

  const lastCreatedAt = new Date(lastOutbound.created_at).getTime()
  if (Number.isNaN(lastCreatedAt)) return false

  return Date.now() - lastCreatedAt < SAME_STATUS_SILENCE_WINDOW_MS
}

export function isSimpleRepeatedStatusQuestion(messageText: string | null | undefined) {
  const normalized = normalizeMessage(messageText)
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!normalized) return false

  const needsNewAnswer = [
    'quando', 'que dia', 'qual dia', 'previs', 'prazo', 'demora', 'demor',
    'atras', 'adiant', 'antecip', 'urgente', 'chega', 'retirar', 'retira',
    'buscar', 'horario', 'endereco', 'valor', 'parcela', 'outro oculos',
  ].some((term) => normalized.includes(term))
  if (needsNewAnswer) return false

  return [
    'meu oculos esta pronto',
    'meu oculos ta pronto',
    'como esta meu oculos',
    'como ta meu oculos',
    'qual o status do meu oculos',
    'status do meu oculos',
  ].includes(normalized)
}

async function findConversationState(channelId: number, phone: string): Promise<ConversationStateRow | null> {
  const supabase = createAdminClient()
  const phoneVariants = [...getPhoneVariants(phone)]
  if (!phoneVariants.length) return null
  const { data, error } = await (supabase.from('whatsapp_conversation_states') as any)
    .select('id, remote_phone, state, expires_at, updated_at, metadata')
    .eq('channel_id', channelId)
    .in('remote_phone', phoneVariants)

  if (error) throw error
  const candidates = ((data ?? []) as ConversationStateRow[]).map((row) =>
    applyOperatorActivityPauseExpiry(row, HUMAN_ACTIVITY_PAUSE_MS)
  )
  const resolution = resolveConversationStateCandidates({
    candidates,
    phone,
    nowMs: Date.now(),
  })
  const expiredIds = resolution.expiredIds
  if (expiredIds.length) {
    await (supabase.from('whatsapp_conversation_states') as any)
      .delete()
      .in('id', expiredIds)
  }

  if (!resolution.selected) return null
  return { ...resolution.selected, matchingIds: resolution.matchingIds }
}

async function normalizeLoadedHumanControlState(input: {
  channel: ChannelRow
  phone: string
  state: ConversationStateRow | null
  controlMode: CustomerControlMode
  inboundMessageId: number
}) {
  const current = input.state
  if (!current) return null

  const normalizedState = normalizeConversationStateForHumanControl(
    current.state,
    current.metadata,
    input.controlMode
  ) as ConversationState
  if (normalizedState === current.state) return current

  // Não deixa uma execução atrasada sobrescrever um estado humano mais recente.
  if (!(await isInboundStillLatest(input.channel.id, input.phone, input.inboundMessageId))) {
    return current
  }

  const now = new Date().toISOString()
  const ttl = normalizedState === 'awaiting_human'
    ? AWAITING_HUMAN_CONTEXT_MS
    : AI_SESSION_MS
  const metadataRecord = toMetadataRecord(current.metadata)
  const restorePendingHandoff = normalizedState === 'awaiting_human'
    && isAutomatedHandoffMetadata(current.metadata)
  const handoffAt = typeof metadataRecord.lastDecisionAt === 'string'
    ? metadataRecord.lastDecisionAt
    : now
  const stateUpdate = {
    state: normalizedState,
    expires_at: expiresIn(ttl),
    updated_at: now,
    ...(restorePendingHandoff ? {
      handoff_pending: true,
      handoff_origin: metadataRecord.reason === 'attachment_received'
        || metadataRecord.attachmentKind != null ? 'attachment' : 'general',
      handoff_at: handoffAt,
      operator_answered_at: null,
    } : {}),
  }
  const { data, error } = await (createAdminClient().from('whatsapp_conversation_states') as any)
    .update(stateUpdate)
    .in('id', current.matchingIds?.length ? current.matchingIds : [current.id])
    .eq('state', current.state)
    .eq('updated_at', current.updated_at)
    .select('id')

  if (error) throw error
  if (!data?.length) {
    // Um envio manual pode ter renovado a pausa entre a leitura e a atualização.
    return findConversationState(input.channel.id, input.phone)
  }

  console.info('[WhatsApp human control] Estado legado reclassificado sem mensagem manual confirmada.', {
    from: current.state,
    to: normalizedState,
    reason: toMetadataRecord(current.metadata).reason ?? null,
  })
  return {
    ...current,
    state: normalizedState,
    expires_at: expiresIn(ttl),
    updated_at: now,
  }
}

async function loadPersistedConversationHistory(
  channel: ChannelRow,
  phone: string,
  currentInboundMessageId?: number | null
) {
  const supabase = createAdminClient()
  const phoneVariants = [...getPhoneVariants(phone)]
  if (!phoneVariants.length) return []

  const since = new Date(Date.now() - AI_PERSISTED_HISTORY_WINDOW_MS).toISOString()
  const [inboundResult, outboundResult] = await Promise.all([
    (supabase.from('whatsapp_inbound_messages') as any)
      .select('id, message_text, created_at')
      .eq('channel_id', channel.id)
      .in('remote_phone', phoneVariants)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(AI_PERSISTED_HISTORY_MAX),
    (supabase.from('whatsapp_outbound_messages') as any)
      .select('message_text, message_type, payload, created_at, sent_at')
      .eq('channel_id', channel.id)
      .in('remote_phone', phoneVariants)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(AI_PERSISTED_HISTORY_MAX),
  ])

  if (inboundResult.error) throw inboundResult.error
  if (outboundResult.error) throw outboundResult.error

  const entries: PersistedConversationEntry[] = []
  for (const row of inboundResult.data ?? []) {
    if (currentInboundMessageId && Number(row.id) === currentInboundMessageId) continue
    const text = normalizeAiSessionText(row.message_text)
    if (!text || typeof row.created_at !== 'string') continue
    entries.push({ role: 'customer', text, at: row.created_at })
  }

  for (const row of outboundResult.data ?? []) {
    const at = typeof row.sent_at === 'string' ? row.sent_at : row.created_at
    if (typeof at !== 'string') continue

    const text = normalizeAiSessionText(row.message_text)
    if (text) {
      entries.push({
        role: row.message_type === 'operator_store_initiated' ? 'human' : 'assistant',
        text,
        at,
      })
    }

    const payload = toMetadataRecord(row.payload as Json | null)
    const receipt = toMetadataRecord(payload.ai_extracted_receipt as Json | null)
    if (receipt.is_receipt === true) {
      entries.push({
        role: 'system',
        text: 'Uma imagem enviada pelo cliente foi identificada como possivel comprovante de pagamento. A baixa precisa ser confirmada no sistema.',
        at,
      })
    }
  }

  return formatWhatsAppPersistedConversationHistory(entries)
}

async function clearConversationStateById(id: number, matchingIds: number[] = [id]) {
  const supabase = createAdminClient()
  const { error } = await (supabase.from('whatsapp_conversation_states') as any)
    .delete()
    .in('id', [...new Set([id, ...matchingIds])])

  if (error) throw error
}

async function loadCustomerControlMode(channelId: number, phone: string): Promise<CustomerControlMode> {
  // A entrada de uma mensagem precisa consultar o override mais recente. Sem
  // isso, um handoff humano recém-gravado pode ser ignorado por uma resposta
  // automática servida a partir de cache.
  const supabase = createAdminClient({ noStore: true })
  const { data, error } = await (supabase.from('whatsapp_customer_control') as any)
    .select('remote_phone, mode')
    .eq('channel_id', channelId)

  if (error) throw error

  const normalizedPhone = digitsOnly(phone)
  const exactControl = (data ?? []).find((row: { remote_phone?: string | null }) =>
    digitsOnly(row.remote_phone) === normalizedPhone
  )
  const control = exactControl || (data ?? []).find((row: { remote_phone?: string | null }) =>
    phonesMatch(row.remote_phone, phone)
  )
  const mode = typeof control?.mode === 'string' ? control.mode : 'auto'
  return mode === 'force_ai' || mode === 'force_human' ? mode : 'auto'
}

async function clearCustomerControlMode(channelId: number, phone: string) {
  const supabase = createAdminClient()
  const phoneVariants = [...getPhoneVariants(phone)]
  if (!phoneVariants.length) return
  const { error } = await (supabase.from('whatsapp_customer_control') as any)
    .delete()
    .eq('channel_id', channelId)
    .in('remote_phone', phoneVariants)

  if (error) throw error
}

async function upsertCustomerLink(
  channel: ChannelRow,
  phone: string,
  customerId: number,
  source: CustomerLinkSource,
  customerPhones: Array<string | null | undefined> = []
) {
  const hasCanonicalPhoneMatch = customerPhones.some((customerPhone) => phonesMatch(phone, customerPhone))
  if (!shouldPersistCustomerLink(channel.store_id, source, hasCanonicalPhoneMatch,
    isWhatsAppFullRedesignEnabled(channel.store_id))) return

  const supabase = createAdminClient()
  const values = {
    tenant_id: channel.tenant_id,
    store_id: channel.store_id,
    channel_id: channel.id,
    remote_phone: phone,
    customer_id: customerId,
    source,
    last_confirmed_at: new Date().toISOString(),
  }

  const phoneVariants = [...getPhoneVariants(phone)]
  const { data: existingLinks, error: existingLinksError } = await (supabase.from('whatsapp_customer_links') as any)
    .select('id, remote_phone')
    .eq('store_id', channel.store_id)
    .in('remote_phone', phoneVariants)

  if (existingLinksError) throw existingLinksError
  const existingLink = (existingLinks ?? []).find((item: { remote_phone?: string | null }) =>
    item.remote_phone === phone || phonesMatch(item.remote_phone, phone)
  )

  if (existingLink?.id) {
    const { error } = await (supabase.from('whatsapp_customer_links') as any)
      .update(values)
      .eq('id', existingLink.id)
    if (error) throw error
    return
  }

  const { error } = await (supabase.from('whatsapp_customer_links') as any)
    .upsert(values, { onConflict: 'store_id,remote_phone' })

  if (error) throw error
}

function effectiveStateForControl(state: ConversationStateRow | null, controlMode: CustomerControlMode): ConversationState | null {
  if (!state) return null
  if (controlMode === 'force_ai') return null
  return state.state
}

function buildAiDiagnostic(task: WhatsAppAiDiagnostic['task'], result: WhatsAppAiResult<any>): WhatsAppAiDiagnostic {
  return {
    task,
    success: result.success,
    provider: result.success ? result.provider : 'unknown',
    model: result.success ? result.model : 'unknown',
    latencyMs: result.latencyMs,
    intent: result.success && task === 'intent_classification' ? result.data.intent : null,
    confidence: result.success && task === 'intent_classification' ? result.data.confidence : null,
    tokenUsage: result.success ? result.tokenUsage : undefined,
    error: result.success ? undefined : result.error,
  }
}

async function setConversationState(
  channel: ChannelRow,
  phone: string,
  state: ConversationState,
  ms: number,
  metadata: Json = {},
  sourceInboundMessageId?: number | null
) {
  const supabase = createAdminClient()
  if (sourceInboundMessageId && !(await isInboundStillLatest(channel.id, phone, sourceInboundMessageId))) {
    return false
  }
  const preparedMetadata = state === 'human_pause' || state === 'waiting_human_after_attachment'
    ? clearAiSessionMessages(metadata)
    : metadata
  const metadataRecord = toMetadataRecord(preparedMetadata)
  const now = new Date().toISOString()
  const isNewHandoff = isAutomatedHandoffMetadata(preparedMetadata)
    || state === 'waiting_human_after_attachment'
  const resolvesHandoff = metadataRecord.handoffResolvedByOperator === true
  const handoffValues = isNewHandoff
    ? {
        handoff_pending: true,
        handoff_origin: state === 'waiting_human_after_attachment'
          || metadataRecord.reason === 'attachment_received'
          || metadataRecord.attachmentKind != null
          ? 'attachment' : 'general',
        handoff_at: now,
        operator_answered_at: null,
      }
    : resolvesHandoff
      ? {
          handoff_pending: false,
          operator_answered_at: now,
        }
      : {}
  const values = {
    tenant_id: channel.tenant_id,
    store_id: channel.store_id,
    channel_id: channel.id,
    state,
    metadata: preparedMetadata,
    expires_at: expiresIn(ms),
    updated_at: now,
    ...handoffValues,
  }

  // A Evolution pode alternar entre os formatos brasileiro com e sem o nono
  // dígito. Atualiza o estado equivalente existente para não criar duas
  // conversas e perder uma pausa humana já ativa.
  const existingState = await findConversationState(channel.id, phone)
  if (existingState?.id) {
    const { error } = await (supabase.from('whatsapp_conversation_states') as any)
      .update(values)
      .in('id', existingState.matchingIds?.length ? existingState.matchingIds : [existingState.id])
    if (error) throw error
    return true
  }

  const { error } = await (supabase.from('whatsapp_conversation_states') as any)
    .upsert({ ...values, remote_phone: phone }, { onConflict: 'channel_id,remote_phone' })

  if (error) throw error
  return true
}

async function createOutbound(
  channel: ChannelRow,
  inboundMessageId: number,
  phone: string,
  text: string,
  messageType: string,
  payload: Json = {},
  sourceInboundMessageId?: number | null
): Promise<CustomerStatusResponse> {
  const redesignPoliciesEnabled = usesWhatsAppRedesignPolicies(channel.store_id)
  const supabase = createAdminClient()
  if (sourceInboundMessageId && !(await isInboundStillLatest(channel.id, phone, sourceInboundMessageId))) {
    return ignoreInbound(inboundMessageId, {
      stage: 'outbound_guard',
      reason: 'superseded_by_newer_inbound',
      route: 'create_outbound',
      action: 'discard_stale_reply',
    })
  }

  const attachmentCanonical = extractWhatsAppCanonicalReply(payload)
  if (redesignPoliciesEnabled && attachmentCanonical?.intent === 'attachment'
    && ['human_handoff', 'repeat_handoff', 'acknowledge_attachment'].includes(attachmentCanonical.action)) {
    // The turn snapshot can precede confirmation of the previous reply. Check
    // the live queue as well, including a handoff that is still being sent.
    const { data: latestOutbound, error: latestError } = await (supabase.from('whatsapp_outbound_messages') as any)
      .select('message_type,status,created_at,inbound_message_id,payload')
      .eq('channel_id', channel.id)
      .in('remote_phone', [...getPhoneVariants(phone)])
      .in('status', ['pending', 'sending', 'sent'])
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (latestError) throw latestError
    if (shouldSuppressAttachmentHandoff({ latestOutbound, inboundId: inboundMessageId,
      forceAi: (await loadCustomerControlMode(channel.id, phone)) === 'force_ai', now: new Date().toISOString() })) {
      return ignoreInbound(inboundMessageId, {
        stage: 'outbound_guard', reason: 'attachment_handoff_already_notified',
        route: 'create_outbound', action: 'no_reply', intent: 'attachment',
      })
    }
  }

  // Webhooks repetidos podem voltar a processar um inbound antigo ainda marcado
  // como recebido. Reutilizar qualquer outbound já criado evita uma segunda
  // resposta; o índice único abaixo fecha também a corrida entre consultas.
  const { data: existingOutbound, error: existingOutboundError } = await (supabase
    .from('whatsapp_outbound_messages') as any)
    .select('id')
    .eq('inbound_message_id', inboundMessageId)
    .maybeSingle()
  if (existingOutboundError) throw existingOutboundError
  if (existingOutbound) {
    const { error: markProcessedError } = await (supabase.from('whatsapp_inbound_messages') as any)
      .update({ status: 'processed' })
      .eq('id', inboundMessageId)
    if (markProcessedError) throw markProcessedError
    const canonical = extractWhatsAppCanonicalReply(payload)
    await recordWhatsAppInboundProcessingEvent({
      tenantId: channel.tenant_id,
      storeId: channel.store_id,
      channelId: channel.id,
      inboundMessageId,
      stage: 'outbound_queue',
      outcome: 'reused_existing',
      details: { outboundId: existingOutbound.id, messageType },
    })
    await recordWhatsAppInboundProcessingEvent({
      tenantId: channel.tenant_id,
      storeId: channel.store_id,
      channelId: channel.id,
      inboundMessageId,
      stage: 'inbound_terminal',
      outcome: 'processed',
      details: { action: canonical?.action ?? null, intent: canonical?.intent ?? null },
    })
    return { shouldReply: false, duplicate: true }
  }

  const { data: outbound, error } = await (supabase.from('whatsapp_outbound_messages') as any)
    .insert({
      tenant_id: channel.tenant_id,
      store_id: channel.store_id,
      channel_id: channel.id,
      inbound_message_id: inboundMessageId,
      remote_phone: phone,
      message_text: text,
      message_type: messageType,
      status: 'pending',
      payload,
    })
    .select('id')
    .single()

  if (error?.code === '23505') {
    // Outra execução pode ter vencido depois da consulta acima.
    const { data: racedOutbound, error: racedLookupError } = await (supabase
      .from('whatsapp_outbound_messages') as any)
      .select('id')
      .eq('inbound_message_id', inboundMessageId)
      .maybeSingle()
    if (racedLookupError) throw racedLookupError
    if (racedOutbound) {
      const { error: markProcessedError } = await (supabase.from('whatsapp_inbound_messages') as any)
        .update({ status: 'processed' })
        .eq('id', inboundMessageId)
      if (markProcessedError) throw markProcessedError
      await recordWhatsAppInboundProcessingEvent({
        tenantId: channel.tenant_id,
        storeId: channel.store_id,
        channelId: channel.id,
        inboundMessageId,
        stage: 'outbound_queue',
        outcome: 'reused_existing',
        details: { outboundId: racedOutbound.id, messageType },
      })
      await recordWhatsAppInboundProcessingEvent({
        tenantId: channel.tenant_id,
        storeId: channel.store_id,
        channelId: channel.id,
        inboundMessageId,
        stage: 'inbound_terminal',
        outcome: 'processed',
      })
      return { shouldReply: false, duplicate: true }
    }
  }
  if (error) throw error

  const canonical = extractWhatsAppCanonicalReply(payload)
  await recordWhatsAppInboundProcessingEvent({
    tenantId: channel.tenant_id,
    storeId: channel.store_id,
    channelId: channel.id,
    inboundMessageId,
    stage: 'outbound_queue',
    outcome: 'created',
    details: {
      action: canonical?.action ?? null,
      intent: canonical?.intent ?? null,
      messageType,
      outboundId: outbound.id,
    },
  })

  const { error: markProcessedError } = await (supabase.from('whatsapp_inbound_messages') as any)
    .update({ status: 'processed' })
    .eq('id', inboundMessageId)
  if (markProcessedError) throw markProcessedError

  await recordWhatsAppInboundProcessingEvent({
    tenantId: channel.tenant_id,
    storeId: channel.store_id,
    channelId: channel.id,
    inboundMessageId,
    stage: 'inbound_terminal',
    outcome: 'processed',
    details: { outboundId: outbound.id },
  })

  return {
    shouldReply: true,
    phone,
    replyText: text,
    outboundMessageId: outbound.id,
  }
}

async function ignoreInbound(
  inboundMessageId: number,
  diagnostic?: InboundSuppressionDiagnostic
): Promise<CustomerStatusResponse> {
  const supabase = createAdminClient()
  const updates: Record<string, unknown> = { status: 'ignored' }
  if (diagnostic) {
    const { data, error: readError } = await (supabase.from('whatsapp_inbound_messages') as any)
      .select('payload')
      .eq('id', inboundMessageId)
      .maybeSingle()
    if (readError) throw readError
    const payload = toMetadataRecord(data?.payload as Json | null)
    updates.payload = {
      ...payload,
      _whatsappAutomationDiagnostic: {
        stage: diagnostic.stage,
        reason: diagnostic.reason,
        route: diagnostic.route ?? null,
        intent: diagnostic.intent ?? null,
        action: diagnostic.action ?? null,
        recordedAt: new Date().toISOString(),
      },
    } satisfies Json
  }
  const { error } = await (supabase.from('whatsapp_inbound_messages') as any)
    .update(updates)
    .eq('id', inboundMessageId)
  if (error) throw error

  const { data: inboundScope } = await (supabase.from('whatsapp_inbound_messages') as any)
    .select('tenant_id, store_id, channel_id')
    .eq('id', inboundMessageId)
    .maybeSingle()
  if (inboundScope) {
    await recordWhatsAppInboundProcessingEvent({
      tenantId: inboundScope.tenant_id,
      storeId: inboundScope.store_id,
      channelId: inboundScope.channel_id,
      inboundMessageId,
      stage: 'inbound_terminal',
      outcome: 'ignored',
      details: diagnostic ? {
        action: diagnostic.action ?? null,
        intent: diagnostic.intent ?? null,
        reason: diagnostic.reason,
        route: diagnostic.route ?? null,
      } : undefined,
    })
  }

  return { shouldReply: false }
}

async function isInboundStillLatest(
  channelId: number,
  phone: string,
  inboundMessageId: number
) {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_inbound_messages') as any)
    .select('id')
    .eq('channel_id', channelId)
    .eq('remote_phone', phone)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return Number(data?.id || 0) === inboundMessageId
}

async function createStatusReply(
  channel: ChannelRow,
  inboundMessageId: number,
  phone: string,
  customer: CustomerRow,
  serviceOrder: OpenOsRow,
  baseMetadata: Json = {},
  intentConfidence: number | null = null,
  finalWriter?: WhatsAppFinalWriterContext
): Promise<CustomerStatusResponse> {
  const redesignPoliciesEnabled = usesWhatsAppRedesignPolicies(channel.store_id)
  if (redesignPoliciesEnabled && finalWriter?.enabled !== true) {
    return ignoreInbound(inboundMessageId, {
      stage: 'final_reply_generation', reason: 'ai_final_writer_disabled',
      route: 'order_status', intent: 'order_status', action: 'suppress_reply',
    })
  }

  if (redesignPoliciesEnabled) {
    const phoneCustomer = await findCustomerByPhone(channel.store_id, phone)
    if (!phoneCustomer || phoneCustomer.id !== customer.id) {
      return ignoreInbound(inboundMessageId, {
        stage: 'order_status', reason: 'order_not_linked_to_sender_phone',
        route: 'order_status', intent: 'order_status', action: 'suppress_reply',
      })
    }
  }

  // No redesign, consultar uma OS nao vincula o remetente ao titular.
  // Lojas fora desse modo preservam o fluxo anterior.
  if (!redesignPoliciesEnabled) {
    await upsertCustomerLink(channel, phone, customer.id, 'status_lookup')
  }

  const automationSettings = await loadStoreWhatsAppSettings(channel.store_id)
  if (automationSettings?.os_on_demand?.enabled === false) {
    await setConversationState(channel, phone, 'silent', AFTER_STATUS_SILENCE_MS, mergeMetadata(baseMetadata, {
      reason: 'os_responder_disabled',
      ...buildDecisionMetadata({
        intent: 'order_status',
        confidence: intentConfidence,
        action: 'no_reply',
        outboundType: null,
      }),
    }), inboundMessageId)
    return ignoreInbound(inboundMessageId, {
      stage: 'order_status', reason: 'os_responder_disabled',
      route: 'order_status', intent: 'order_status', action: 'no_reply',
    })
  }

  const status = describeOpenOs(customer.full_name, serviceOrder, automationSettings?.os_on_demand?.templates)
  const lastOutbound = await findLastOutboundStatus(channel.id, phone)

  const lastInboundText = typeof toMetadataRecord(baseMetadata).lastInboundText === 'string'
    ? String(toMetadataRecord(baseMetadata).lastInboundText)
    : null
  if (shouldSilenceRepeatedStatus(lastOutbound, status.statusCode) && isSimpleRepeatedStatusQuestion(lastInboundText)) {
    await setConversationState(channel, phone, 'silent', AFTER_STATUS_SILENCE_MS, mergeMetadata(baseMetadata, {
      reason: 'repeated_status',
      ...buildDecisionMetadata({
        intent: 'order_status',
        confidence: intentConfidence,
        action: 'no_reply',
        outboundType: null,
      }),
    }), inboundMessageId)
    return ignoreInbound(inboundMessageId, {
      stage: 'order_status', reason: 'repeated_status_suppressed',
      route: 'order_status', intent: 'order_status', action: 'no_reply',
    })
  }

  const outboundPayload = {
    statusCode: status.statusCode,
    ...buildWhatsAppCanonicalPayload({
      intent: 'order_status',
      action: 'auto_reply',
      outboundType: 'os_status',
      canonicalReply: status.replyText,
      facts: {
        statusCode: status.statusCode,
        serviceOrderId: serviceOrder.id,
        customerId: customer.id,
      },
    }),
  } satisfies ConversationMetadataRecord
  const statusMetadata = appendAiSessionMessage(mergeMetadata(baseMetadata, {
    reason: 'status_sent',
    lastKnownCustomerId: customer.id,
    lastKnownServiceOrderId: serviceOrder.id,
    serviceOrderId: serviceOrder.id,
    statusCode: status.statusCode,
    ...buildDecisionMetadata({
      intent: 'order_status',
      confidence: intentConfidence,
      action: 'auto_reply',
      outboundType: 'os_status',
    }),
  }), 'assistant', status.replyText)
  if (!redesignPoliciesEnabled) {
    await setConversationState(channel, phone, 'silent', AFTER_STATUS_SILENCE_MS, statusMetadata, inboundMessageId)
  }
  const rendered = await maybeHumanizeOutboundFromCanonical(
    outboundPayload,
    status.replyText,
    finalWriter?.storeName,
    finalWriter,
    finalWriter?.enabled === true,
    redesignPoliciesEnabled
  )
  if (rendered.aiResult && finalWriter?.onResult) await finalWriter.onResult(rendered.aiResult)
  if (!rendered.shouldSend) {
    const humanization = toMetadataRecord(toMetadataRecord(rendered.payload).humanization as Json | undefined)
    const reason = typeof humanization.rejectionReason === 'string'
      ? humanization.rejectionReason
      : humanization.error ? 'provider_failure' : 'unsafe_generation'
    return ignoreInbound(inboundMessageId, {
      stage: 'final_reply_validation', reason,
      route: 'order_status', intent: 'order_status', action: 'auto_reply',
    })
  }

  if (redesignPoliciesEnabled) {
    await setConversationState(channel, phone, 'silent', AFTER_STATUS_SILENCE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
      reason: 'status_sent',
      lastKnownCustomerId: customer.id,
      lastKnownServiceOrderId: serviceOrder.id,
      serviceOrderId: serviceOrder.id,
      statusCode: status.statusCode,
      ...buildDecisionMetadata({
        intent: 'order_status',
        confidence: intentConfidence,
        action: 'auto_reply',
        outboundType: 'os_status',
      }),
    }), 'assistant', rendered.text), inboundMessageId)
  }
  const response = await createOutbound(channel, inboundMessageId, phone, rendered.text, 'os_status', rendered.payload)

  return {
    ...response,
    customerName: customer.full_name,
    serviceOrderId: serviceOrder.id,
    statusCode: status.statusCode,
  }
}

async function handleStatusByPhone(
  channel: ChannelRow,
  inboundMessageId: number,
  phone: string,
  baseMetadata: Json = {},
  intentConfidence: number | null = null,
  finalWriter?: WhatsAppFinalWriterContext
): Promise<CustomerStatusResponse> {
  const redesignPoliciesEnabled = usesWhatsAppRedesignPolicies(channel.store_id)
  async function createAutomatedStatusOutbound(
    text: string,
    messageType: string,
    payload: ConversationMetadataRecord,
    pendingState?: { state: ConversationState; timeoutMs: number; metadata: Json }
  ) {
    if (redesignPoliciesEnabled && finalWriter?.enabled !== true) {
      return ignoreInbound(inboundMessageId, {
        stage: 'final_reply_generation', reason: 'ai_final_writer_disabled',
        route: 'order_status', intent: 'order_status', action: 'suppress_reply',
      })
    }
    if (pendingState && !redesignPoliciesEnabled) {
      await setConversationState(channel, phone, pendingState.state, pendingState.timeoutMs, pendingState.metadata, inboundMessageId)
    }

    const rendered = await maybeHumanizeOutboundFromCanonical(
      payload,
      text,
      finalWriter?.storeName,
      finalWriter,
      finalWriter?.enabled === true,
      redesignPoliciesEnabled
    )
    if (rendered.aiResult && finalWriter?.onResult) await finalWriter.onResult(rendered.aiResult)
    if (!rendered.shouldSend) {
      const humanization = toMetadataRecord(toMetadataRecord(rendered.payload).humanization as Json | undefined)
      const reason = typeof humanization.rejectionReason === 'string'
        ? humanization.rejectionReason
        : humanization.error ? 'provider_failure' : 'unsafe_generation'
      return ignoreInbound(inboundMessageId, {
        stage: 'final_reply_validation', reason,
        route: 'order_status', intent: 'order_status', action: messageType,
      })
    }
    if (pendingState && redesignPoliciesEnabled) {
      await setConversationState(channel, phone, pendingState.state, pendingState.timeoutMs, pendingState.metadata, inboundMessageId)
    }
    return createOutbound(channel, inboundMessageId, phone, rendered.text, messageType, rendered.payload)
  }

  const customer = await findCustomerByPhone(channel.store_id, phone)
  if (!customer) {
    const text = identifierPromptText()
    const pendingState = appendAiSessionMessage(mergeMetadata(baseMetadata, {
      ...buildDecisionMetadata({
        intent: 'order_status',
        confidence: intentConfidence,
        action: 'request_identifier',
        outboundType: 'identifier_prompt',
      }),
    }), 'assistant', text)
    return createAutomatedStatusOutbound(text, 'identifier_prompt', {
      ...buildWhatsAppCanonicalPayload({
        intent: 'order_status',
        action: 'request_identifier',
        outboundType: 'identifier_prompt',
        canonicalReply: text,
      }),
    }, { state: 'waiting_identifier', timeoutMs: IDENTIFIER_WAIT_MS, metadata: pendingState })
  }

  await upsertCustomerLink(channel, phone, customer.id, 'phone_match', [customer.fone_movel, customer.phone])

  const openOrders = await findOpenOsForCustomer(channel.store_id, customer.id, 2)
  if (openOrders.length !== 1) {
    const hasMultipleOrders = openOrders.length > 1
    const text = hasMultipleOrders
      ? 'Encontrei mais de um pedido em aberto. Para eu consultar o correto sem confundir os pedidos, envie o numero da OS/pedido.'
      : identifierPromptText()
    const pendingState = appendAiSessionMessage(mergeMetadata(baseMetadata, {
      reason: hasMultipleOrders ? 'multiple_open_orders_identifier_requested' : 'order_identifier_requested',
      ...buildDecisionMetadata({
        intent: 'order_status',
        confidence: intentConfidence,
        action: 'request_identifier',
        outboundType: hasMultipleOrders ? 'order_disambiguation_prompt' : 'identifier_prompt',
      }),
    }), 'assistant', text)
    return createAutomatedStatusOutbound(text, 'identifier_prompt', {
      ...buildWhatsAppCanonicalPayload({
        intent: 'order_status',
        action: 'request_identifier',
        outboundType: hasMultipleOrders ? 'order_disambiguation_prompt' : 'identifier_prompt',
        canonicalReply: text,
        facts: { multipleOpenOrders: hasMultipleOrders },
      }),
    }, { state: 'waiting_identifier', timeoutMs: IDENTIFIER_WAIT_MS, metadata: pendingState })
  }

  return createStatusReply(channel, inboundMessageId, phone, customer, openOrders[0], baseMetadata, intentConfidence, finalWriter)
}

async function simulateStatusReply(
  channel: ChannelRow,
  phone: string
): Promise<CustomerStatusSimulationResponse> {
  const customer = await findCustomerByPhone(channel.store_id, phone)
  if (!customer) {
    const text = identifierPromptText()
    return {
      shouldReply: true,
      phone,
      replyText: text,
      debug: {
        overrideMode: 'auto',
        preAiRoute: 'explicit_status_option',
        postClassificationRoute: null,
        action: 'request_identifier',
        outboundType: 'identifier_prompt',
        state: null,
        intent: 'order_status',
        confidence: null,
        notes: ['Cliente nao encontrado pelo telefone.'],
      },
    }
  }

  const serviceOrder = await findLatestOpenOs(channel.store_id, customer.id)
  if (!serviceOrder) {
    const text = identifierPromptText()
    return {
      shouldReply: true,
      phone,
      customerName: customer.full_name,
      replyText: text,
      debug: {
        overrideMode: 'auto',
        preAiRoute: 'explicit_status_option',
        postClassificationRoute: null,
        action: 'request_identifier',
        outboundType: 'identifier_prompt',
        state: null,
        intent: 'order_status',
        confidence: null,
        notes: ['Cliente sem OS aberta vinculada ao telefone.'],
      },
    }
  }

  const automationSettings = await loadStoreWhatsAppSettings(channel.store_id)
  const status = describeOpenOs(customer.full_name, serviceOrder, automationSettings?.os_on_demand?.templates)

  return {
    shouldReply: true,
    phone,
    customerName: customer.full_name,
    serviceOrderId: serviceOrder.id,
    statusCode: status.statusCode,
    replyText: status.replyText,
    debug: {
      overrideMode: 'auto',
      preAiRoute: 'explicit_status_option',
      postClassificationRoute: null,
      action: 'auto_reply',
      outboundType: 'os_status',
      state: null,
      intent: 'order_status',
      confidence: null,
      notes: ['Status de OS simulado a partir do cadastro atual.'],
    },
  }
}

async function logAiResult(
  channel: ChannelRow,
  inboundId: number,
  task: WhatsAppAiDiagnostic['task'],
  result: WhatsAppAiResult<any>
): Promise<WhatsAppAiDiagnostic> {
  const diagnostic = buildAiDiagnostic(task, result)

  try {
    const supabase = createAdminClient()
    const { error } = await (supabase.from('whatsapp_ai_logs') as any).insert({
      store_id: channel.store_id,
      tenant_id: channel.tenant_id,
      inbound_message_id: inboundId,
      provider: result.success ? result.provider : 'unknown',
      model_name: result.success ? result.model : 'unknown',
      latency_ms: result.latencyMs,
      intent: result.success && task === 'intent_classification' ? result.data.intent : null,
      confidence: result.success && task === 'intent_classification' ? result.data.confidence : null,
      is_success: result.success,
      error_message: result.success ? null : result.error,
      raw_request: { prompt: result.promptText },
      raw_response: result.success
        ? { rawText: result.rawText, tokenUsage: result.tokenUsage ?? null }
        : { errors: result.providerErrors },
    })

    if (error) {
      console.error('Supabase AI log insert error:', error)
    }
  } catch (err) {
    console.error('Failed to log AI result', err)
  }

  await recordWhatsAppInboundProcessingEvent({
    tenantId: channel.tenant_id,
    storeId: channel.store_id,
    channelId: channel.id,
    inboundMessageId: inboundId,
    stage: 'ai_call',
    outcome: result.success ? 'succeeded' : 'failed',
    details: {
      task,
      provider: diagnostic.provider,
      model: diagnostic.model,
      latencyMs: diagnostic.latencyMs,
      success: diagnostic.success,
    },
  })

  return diagnostic
}

async function resolveCustomerStatusInternal(
  input: CustomerStatusRequest,
  recovery?: { deferredInboundId: number },
): Promise<CustomerStatusResponse> {
  if (isWhatsAppInboundReaction(input.payload)) return { shouldReply: false }

  const channel = await findActiveChannel(input.instanceKey)
  if (!channel) return { shouldReply: false }

  const supabase = createAdminClient()
  const normalizedPhone = toEvolutionNumber(input.phone)
  if (!normalizedPhone) return { shouldReply: false }
  const inboundPayloadMeta = extractWhatsAppInboundPayloadMeta(input.payload)
  const effectiveMessageText = normalizeDisplayText(input.messageText) || inboundPayloadMeta.caption || inboundPayloadMeta.text
  const inboundContextMetadata = buildInboundContextMetadata({
    providerMessageId: input.providerMessageId,
    effectiveMessageText,
    hasAttachment: inboundPayloadMeta.hasAttachment,
    attachmentKind: inboundPayloadMeta.attachmentKind,
    mimeType: inboundPayloadMeta.mimeType,
    fileName: inboundPayloadMeta.fileName,
    caption: inboundPayloadMeta.caption,
    statusReferenceId: input.statusReferenceId,
    statusInteractionType: input.statusInteractionType,
  })

  if (isWhatsAppInboundPayloadFromMe(input.payload)) {
    const isSystemOutbound = await isKnownSystemOutbound(channel.id, input.providerMessageId)

    if (!isSystemOutbound) {
      await markStoreInitiatedConversation({
        instanceKey: input.instanceKey,
        phone: normalizedPhone,
        providerMessageId: input.providerMessageId,
        messageText: effectiveMessageText || undefined,
        payload: input.payload,
      })
    }

    return { shouldReply: false }
  }

  const { data: insertedInbound, error: inboundError } = await (supabase.from('whatsapp_inbound_messages') as any)
    .insert({
      tenant_id: channel.tenant_id,
      store_id: channel.store_id,
      channel_id: channel.id,
      provider_message_id: input.providerMessageId,
      remote_phone: normalizedPhone,
      message_text: effectiveMessageText,
      payload: stripWhatsAppInboundMediaContent(input.payload),
      provider_created_at: input.providerCreatedAt || null,
      status: 'received',
    })
    .select('id')
    .single()

  let inbound = insertedInbound
  if (inboundError?.code === '23505') {
    const { data: existingInbound, error: existingInboundError } = await (supabase.from('whatsapp_inbound_messages') as any)
      .select('id, status, created_at, payload')
      .eq('channel_id', channel.id)
      .eq('provider_message_id', input.providerMessageId)
      .maybeSingle()
    if (existingInboundError) throw existingInboundError

    const oldEnoughToResume = existingInbound?.status === 'received'
      && (recovery?.deferredInboundId === existingInbound.id
        || (!toMetadataRecord(existingInbound.payload).redesignDeferred
          && new Date(existingInbound.created_at).getTime() < Date.now() - 90_000))
    if (!oldEnoughToResume) {
      if (existingInbound) {
        await recordWhatsAppInboundProcessingEvent({
          tenantId: channel.tenant_id,
          storeId: channel.store_id,
          channelId: channel.id,
          inboundMessageId: existingInbound.id,
          stage: 'dedupe',
          outcome: 'recent_duplicate_skipped',
          details: { duplicate: true, state: existingInbound.status },
        })
      }
      return { shouldReply: false, duplicate: true }
    }
    inbound = existingInbound
  }
  if (inboundError && inboundError.code !== '23505') throw inboundError
  if (!inbound) throw new Error('Inbound do WhatsApp nao foi criado nem recuperado.')

  await recordWhatsAppInboundProcessingEvent({
    tenantId: channel.tenant_id,
    storeId: channel.store_id,
    channelId: channel.id,
    inboundMessageId: inbound.id,
    stage: 'inbound',
    outcome: insertedInbound ? 'stored' : 'resumed_existing',
  })

  const preferenceCommand = installmentReminderPreferenceCommand(effectiveMessageText)
  const preferenceState = await findConversationState(channel.id, normalizedPhone)
  const liveReminderContext = readPaymentReminderContext(preferenceState?.metadata)
  const liveBirthdayContext = readBirthdayGreetingContextFromMetadata(preferenceState?.metadata)
  const needsReminderContextFallback = !liveReminderContext && (
    Boolean(preferenceCommand?.requiresReminderContext)
    || (!preferenceCommand && isInstallmentReminderPreferenceCandidate(effectiveMessageText))
  )
  const needsBirthdayContextFallback = !liveBirthdayContext && Boolean(preferenceCommand?.requiresReminderContext)
  const preferenceReminderContext = liveReminderContext ?? (
    needsReminderContextFallback
      ? await findRecentSentInstallmentReminderContext(channel, normalizedPhone)
      : null
  )
  const preferenceBirthdayContext = liveBirthdayContext ?? (
    needsBirthdayContextFallback
      ? await findRecentSentBirthdayGreetingContext(channel, normalizedPhone)
      : null
  )
  const hasReminderContext = Boolean(preferenceReminderContext)
  const hasBirthdayContext = Boolean(preferenceBirthdayContext)
  if (preferenceCommand) {
    if (preferenceCommand.action === 'opt_out' && (hasBirthdayContext || hasReminderContext)) {
      const birthdaySentMs = preferenceBirthdayContext?.sentAt ? Date.parse(preferenceBirthdayContext.sentAt) : 0
      const reminderSentMs = preferenceReminderContext?.sentAt ? Date.parse(preferenceReminderContext.sentAt) : 0
      const prefersBirthdayOptOut = hasBirthdayContext && (!hasReminderContext || birthdaySentMs >= reminderSentMs)

      if (prefersBirthdayOptOut) {
        await setBirthdayGreetingPreference({
          channel,
          remotePhone: normalizedPhone,
          enabled: false,
          changedAt: preferenceChangedAt(input.providerCreatedAt),
        })

        return createOutbound(
          channel,
          inbound.id,
          normalizedPhone,
          'Tudo certo. Você não receberá mais mensagens automáticas de aniversário por WhatsApp. Se quiser voltar a receber no futuro, envie VOLTAR a qualquer momento.',
          'birthday_greeting_opt_out',
          { birthdayGreetingsEnabled: false },
          inbound.id
        )
      }

      await setInstallmentReminderPreference({
        channel,
        remotePhone: normalizedPhone,
        enabled: false,
        changedAt: preferenceChangedAt(input.providerCreatedAt),
      })

      return createOutbound(
        channel,
        inbound.id,
        normalizedPhone,
        'Tudo certo. Você não receberá mais lembretes automáticos de vencimento por WhatsApp. Se quiser voltar a receber no futuro, envie VOLTAR a qualquer momento.',
        'installment_reminder_opt_out',
        { installmentRemindersEnabled: false },
        inbound.id
      )
    }

    if (preferenceCommand.action === 'opt_in') {
      const changedAt = preferenceChangedAt(input.providerCreatedAt)
      const currentPrefs = await loadCustomerMessagePreferences(channel.store_id, normalizedPhone)
      const birthdayOff = currentPrefs?.birthdayGreetingsEnabled === false
      const remindersOff = currentPrefs?.installmentRemindersEnabled === false

      if (birthdayOff && !remindersOff) {
        await setBirthdayGreetingPreference({
          channel,
          remotePhone: normalizedPhone,
          enabled: true,
          changedAt,
        })
        return createOutbound(
          channel,
          inbound.id,
          normalizedPhone,
          'Tudo certo. Você voltará a receber mensagens automáticas de aniversário por WhatsApp.',
          'birthday_greeting_opt_in',
          { birthdayGreetingsEnabled: true },
          inbound.id
        )
      }

      if (birthdayOff && remindersOff) {
        await Promise.all([
          setInstallmentReminderPreference({ channel, remotePhone: normalizedPhone, enabled: true, changedAt }),
          setBirthdayGreetingPreference({ channel, remotePhone: normalizedPhone, enabled: true, changedAt }),
        ])
        return createOutbound(
          channel,
          inbound.id,
          normalizedPhone,
          'Tudo certo. Você voltará a receber lembretes automáticos de vencimento e mensagens de aniversário por WhatsApp.',
          'installment_reminder_opt_in',
          { installmentRemindersEnabled: true, birthdayGreetingsEnabled: true },
          inbound.id
        )
      }

      await setInstallmentReminderPreference({
        channel,
        remotePhone: normalizedPhone,
        enabled: true,
        changedAt,
      })

      return createOutbound(
        channel,
        inbound.id,
        normalizedPhone,
        'Tudo certo. Você voltará a receber lembretes automáticos de vencimento por WhatsApp.',
        'installment_reminder_opt_in',
        { installmentRemindersEnabled: true },
        inbound.id
      )
    }
  }

  if (!preferenceCommand && hasReminderContext && isInstallmentReminderPreferenceCandidate(effectiveMessageText)) {
    const resolution = await resolveWhatsAppInstallmentReminderPreference({
      messageText: effectiveMessageText || '',
      reminderContext: {
        dueDate: preferenceReminderContext?.dueDate ?? null,
        installmentNumber: preferenceReminderContext?.installmentNumber ?? null,
        totalInstallments: preferenceReminderContext?.totalInstallments ?? null,
      },
    })
    const diagnostic = await logAiResult(channel, inbound.id, 'installment_reminder_preference_resolution', resolution)

    if (resolution.success && resolution.data.action === 'opt_out' && resolution.data.confidence >= AI_AUTOMATION_MIN_CONFIDENCE) {
      await setInstallmentReminderPreference({
        channel,
        remotePhone: normalizedPhone,
        enabled: false,
        changedAt: preferenceChangedAt(input.providerCreatedAt),
      })

      const response = await createOutbound(
        channel,
        inbound.id,
        normalizedPhone,
        'Tudo certo. Você não receberá mais lembretes automáticos de vencimento por WhatsApp. Se quiser voltar a receber no futuro, envie VOLTAR a qualquer momento.',
        'installment_reminder_opt_out',
        { installmentRemindersEnabled: false, resolvedBy: 'contextual_ai' },
        inbound.id
      )
      return { ...response, aiDiagnostics: [diagnostic] }
    }
  }

  const automationSettings = await loadStoreWhatsAppSettings(channel.store_id)
  const fullRedesignEnabled = isWhatsAppFullRedesignEnabled(channel.store_id, automationSettings)
  const redesignPoliciesEnabled = usesWhatsAppRedesignPolicies(channel.store_id, automationSettings)
  if (!isWhatsAppAutomationEnabled(automationSettings)) {
    return ignoreInbound(inbound.id)
  }
  if (fullRedesignEnabled && !isWhatsAppAiResponderEnabled(automationSettings)) {
    return ignoreInbound(inbound.id, {
      stage: 'control_gate', reason: 'ai_responder_disabled',
      route: 'whatsapp_redesign', action: 'no_reply',
    })
  }

  const openHoursProfile = await loadStoreProfile(channel.store_id)
  const openHoursSettings = ((openHoursProfile.settings || {}) as StoreSettings) || {}
  const openHoursFacts = openHoursSettings.store_hours
    ? evaluateStoreHours(openHoursSettings.store_hours)
    : null
  if (openHoursFacts?.is_open_now === true) {
    const liveOpenHoursPostSale = readPostSaleContext(preferenceState?.metadata)
    const pendingOpenHoursPostSale = liveOpenHoursPostSale?.stage === 'completed'
      ? null
      : liveOpenHoursPostSale
    if (!pendingOpenHoursPostSale && !(await hasRecentSentPostSaleFollowup(channel, normalizedPhone))) {
      return ignoreInbound(inbound.id, {
        stage: 'open_hours_reply_paused',
        reason: 'store_open_general_reply_paused',
        action: 'no_reply',
      })
    }
  }

  const shadowCapture = await captureWhatsAppShadowInbound({
    channel,
    remotePhone: normalizedPhone,
    providerMessageId: input.providerMessageId,
    messageText: effectiveMessageText,
    providerCreatedAt: input.providerCreatedAt || null,
    payload: input.payload,
  })

  const statusPublication = await findWhatsAppStatusPublication(channel.id, input.statusReferenceId)
  const statusContextLine = statusPublication
    ? buildWhatsAppStatusContextLine(statusPublication)
    : null
  const option = optionFromMessage(effectiveMessageText || undefined)
  let state = preferenceState
  const controlMode = await loadCustomerControlMode(channel.id, normalizedPhone)
  state = await normalizeLoadedHumanControlState({
    channel,
    phone: normalizedPhone,
    state,
    controlMode,
    inboundMessageId: inbound.id,
  })
  const humanControlBlocked = controlMode === 'force_human'
    || ['human_pause', 'waiting_human_after_attachment'].includes(state?.state ?? '')
  await recordWhatsAppInboundProcessingEvent({
    tenantId: channel.tenant_id,
    storeId: channel.store_id,
    channelId: channel.id,
    inboundMessageId: inbound.id,
    stage: 'control_gate',
    outcome: humanControlBlocked ? 'blocked' : 'allowed',
    details: {
      controlMode,
      reason: humanControlBlocked ? 'human_control_active' : null,
      state: state?.state ?? null,
    },
  })
  const storeProfile = await loadStoreProfile(channel.store_id)
  const settings = ((storeProfile.settings || {}) as StoreSettings) || {}
  const hoursFacts = settings.store_hours ? evaluateStoreHours(settings.store_hours) : null
  const shouldReleaseClosedTrap = shouldReleaseClosedTrapPause({
    state: state?.state ?? null,
    metadata: state?.metadata,
    isStoreOpenNow: hoursFacts?.is_open_now === true,
  })

  if (shouldReleaseClosedTrap && state?.id) {
    await clearConversationStateById(state.id, state.matchingIds)
    state = null
  }

  const immediateReminderContext = readPaymentReminderContext(state?.metadata)
  if (fullRedesignEnabled && statusPublication
    && (!statusPublication.contextualized_at || !statusPublication.auto_reply_enabled)) {
    if (!humanControlBlocked) {
      await setConversationState(channel, normalizedPhone, 'awaiting_human', AWAITING_HUMAN_CONTEXT_MS, {
        reason: 'status_requires_human', statusPublicationId: statusPublication.id,
      }, inbound.id)
    }
    return ignoreInbound(inbound.id, {
      stage: 'control_gate', reason: 'status_requires_human',
      route: 'whatsapp_redesign', action: 'no_reply',
    })
  }
  if (immediateReminderContext
    && !humanControlBlocked
    && await isImmediatePaymentReminderAcknowledgement({
      channelId: channel.id,
      phone: normalizedPhone,
      inboundMessageId: inbound.id,
      message: effectiveMessageText,
      context: immediateReminderContext,
    })) {
    const text = paymentReminderAcknowledgementText()
    if (controlMode === 'force_ai') await clearCustomerControlMode(channel.id, normalizedPhone)
    const response = await createOutbound(channel, inbound.id, normalizedPhone, text,
      'payment_reminder_acknowledgement', {
        ...buildWhatsAppCanonicalPayload({
          intent: 'payment_info',
          action: 'payment_reminder_acknowledged',
          outboundType: 'payment_reminder_acknowledgement',
          canonicalReply: text,
          facts: {
            reminderId: immediateReminderContext.reminderId ?? null,
            installmentId: immediateReminderContext.installmentId ?? null,
          },
        }),
        paymentReminderContext: immediateReminderContext,
      }, inbound.id)
    if (response.shouldReply) {
      const remainingMs = Date.parse(state!.expires_at) - Date.now()
      await setConversationState(channel, normalizedPhone, 'ai_session',
        Math.max(AI_SESSION_MS, Number.isFinite(remainingMs) ? remainingMs : 0),
        appendAiSessionMessage(mergeMetadata(
          appendAiSessionMessage(state!.metadata, 'customer', effectiveMessageText), {
            reason: 'payment_reminder_acknowledged',
            ...buildDecisionMetadata({
              intent: 'payment_info',
              action: 'payment_reminder_acknowledged',
              outboundType: 'payment_reminder_acknowledgement',
            }),
          }
        ), 'assistant', text), inbound.id)
    }
    return response
  }

  const storeOnePilotEnabled = isStoreOneSafeRepliesPilotEnabled(channel.store_id, automationSettings)
  const redesignRoute = fullRedesignEnabled ? 'whatsapp_redesign' : 'store_one_safe_reply_pilot'
  const livePostSaleContext = readPostSaleContext(state?.metadata)
  const prePilotPersistentPostSaleMemory = storeOnePilotEnabled && !livePostSaleContext
    ? await loadPersistentPostSaleMemory(channel, normalizedPhone)
    : null
  const prePilotPostSaleContext = livePostSaleContext
    ?? (prePilotPersistentPostSaleMemory?.isRecoverableAutomationContext
      ? prePilotPersistentPostSaleMemory.context : null)
  const pendingPrePilotPostSaleContext = prePilotPostSaleContext?.stage === 'completed'
    ? null : prePilotPostSaleContext
  const explicitPostSaleRating = extractPostSaleRatingForStage(
    effectiveMessageText, pendingPrePilotPostSaleContext?.stage
  )
  const explicitOrderRequest = isExplicitOrderStatusOrReadinessQuestion(effectiveMessageText)
    || Boolean(extractExplicitOrderNumber(effectiveMessageText))
  const isRepeatedMessageDuringSilentWindow = state?.state === 'silent'
    && isRepeatedSilentInbound(effectiveMessageText, state.metadata)
  if (fullRedesignEnabled && (humanControlBlocked || isRepeatedMessageDuringSilentWindow)) {
    return ignoreInbound(inbound.id, {
      stage: 'control_gate', route: redesignRoute, action: 'no_reply',
      reason: humanControlBlocked ? 'human_control_active' : 'repeated_message_during_silent_window',
    })
  }
  // No audio content or transcription is sent to the text models. Never infer
  // feedback from a pending follow-up when only an audio message was received.
  if (storeOnePilotEnabled && !humanControlBlocked && inboundPayloadMeta.attachmentKind === 'audio') {
    const text = 'Sou a IAra, assistente virtual da \u00f3tica. Recebi seu \u00e1udio e vou encaminhar para a equipe ouvir e continuar o atendimento.'
    const payload = buildWhatsAppCanonicalPayload({
      intent: 'attachment', action: 'human_handoff', outboundType: 'human_handoff',
      canonicalReply: text, facts: { attachmentKind: 'audio', audioTranscribed: false },
    })
    // Reuses the live-queue duplicate guard and only changes control after the
    // outbound is accepted. An additional audio keeps the existing handoff.
    const response = await createOutbound(channel, inbound.id, normalizedPhone, text,
      'human_handoff', payload, inbound.id)
    if (response.shouldReply) {
      await setConversationState(channel, normalizedPhone, 'awaiting_human', AWAITING_HUMAN_CONTEXT_MS,
        mergeMetadata(state?.metadata, {
          ...payload, reason: 'audio_requires_human_review', attachmentKind: 'audio',
          handoff_internal_note: 'Audio recebido sem transcricao; a equipe precisa ouvir para identificar o assunto.',
          ...(pendingPrePilotPostSaleContext ? {
            postSaleContext: transitionPostSaleContextAfterTurn(pendingPrePilotPostSaleContext, 'post_sale_handoff') as unknown as Json,
          } : {}),
        }), inbound.id)
      if (pendingPrePilotPostSaleContext) await recordPostSaleInteractionIfPossible({
        channel, postSaleContext: pendingPrePilotPostSaleContext,
        summary: 'Audio recebido sem transcricao no acompanhamento; handoff para a equipe ouvir, sem avaliacao automatica do conteudo.',
        dedupe: true,
      })
      if (controlMode === 'force_ai') await clearCustomerControlMode(channel.id, normalizedPhone)
    }
    return response
  }

  const feedbackContinuation = redesignPoliciesEnabled ? postSaleFeedbackContinuation({
    context: pendingPrePilotPostSaleContext, messageText: effectiveMessageText,
    hasAttachment: inboundPayloadMeta.hasAttachment,
    explicitHumanRequest: isExplicitHumanHandoffRequest(effectiveMessageText), explicitOrderRequest,
  }) : null
  if (feedbackContinuation === 'comment' && !humanControlBlocked) {
    return ignoreInbound(inbound.id, { stage: 'post_sale_context',
      reason: 'incidental_payment_comment_preserves_rating', action: 'no_reply' })
  }
  let postSaleTurnClassification: WhatsAppAiResult<WhatsAppIntentClassification> | null = null
  let prePilotPostSaleDiagnostic: WhatsAppAiDiagnostic | null = null
  if (storeOnePilotEnabled && pendingPrePilotPostSaleContext?.postSalesId
    && canClassifyPostSaleMessage({ messageText: effectiveMessageText, hasAttachment: inboundPayloadMeta.hasAttachment })
    && !explicitPostSaleRating && !explicitOrderRequest
    && !humanControlBlocked) {
    postSaleTurnClassification = await classifyWhatsAppIntent({
      messageText: effectiveMessageText || '',
      channelLabel: channel.instance_key,
      storeName: storeProfile.name,
      conversationState: state?.state ?? null,
      recentContext: [
        ...(statusContextLine ? [statusContextLine] : []),
        ...buildRecentContextFromMetadata(state?.metadata, effectiveMessageText),
        ...(prePilotPersistentPostSaleMemory?.recentContextLines || []),
      ].slice(0, 8),
      conversationHistory: buildAiConversationHistoryFromMetadata(state?.metadata),
      hasRecentAttachment: hasRecentAttachmentContext(state),
      hasOpenOrder: hasKnownOpenOrderContext(state),
      handoffActive: false,
    })
    prePilotPostSaleDiagnostic = await logAiResult(channel, inbound.id, 'intent_classification', postSaleTurnClassification)
  }
  const contextualPostSaleSignal = feedbackContinuation ? null : resolvePostSaleContextualSignal({
    messageText: effectiveMessageText,
    hasAttachment: inboundPayloadMeta.hasAttachment,
    context: pendingPrePilotPostSaleContext,
    signal: postSaleTurnClassification?.success ? postSaleTurnClassification.data.post_sale_signal : null,
    confidence: postSaleTurnClassification?.success ? postSaleTurnClassification.data.confidence : 0,
    minimumConfidence: AI_AUTOMATION_MIN_CONFIDENCE,
    explicitHumanRequest: isExplicitHumanHandoffRequest(effectiveMessageText),
    explicitOrderRequest,
  })
  const useStoreOnePilot = inboundPayloadMeta.hasAttachment || (!feedbackContinuation && !contextualPostSaleSignal && shouldUseStoreOnePilotDuringPostSale({
    fullRouting: fullRedesignEnabled,
    explicitHumanRequest: isExplicitHumanHandoffRequest(effectiveMessageText),
    context: pendingPrePilotPostSaleContext,
    explicitRating: explicitPostSaleRating,
    explicitOrderRequest,
    classificationSucceeded: postSaleTurnClassification?.success ?? false,
    intent: postSaleTurnClassification?.success ? postSaleTurnClassification.data.intent : null,
    confidence: postSaleTurnClassification?.success ? postSaleTurnClassification.data.confidence : 0,
    minimumConfidence: AI_AUTOMATION_MIN_CONFIDENCE,
  }))

  let orderLookupPlan: StoreOneOrderLookupPlan | null = null
  let referencedOrderPersonName: string | null = null
  let redesignConversationHistory: string[] = []
  if (hoursFacts?.is_open_now === true && useStoreOnePilot) {
    return ignoreInbound(inbound.id, {
      stage: 'open_hours_reply_paused',
      reason: 'store_open_general_reply_paused',
      action: 'no_reply',
    })
  }

  if (fullRedesignEnabled && useStoreOnePilot && !shadowCapture.captured) {
    return ignoreInbound(inbound.id, {
      stage: 'redesign_capture', reason: 'redesign_capture_unavailable',
      route: redesignRoute, action: 'suppress_reply',
    })
  }
  if (storeOnePilotEnabled && useStoreOnePilot
    && shadowCapture.captured && 'turnId' in shadowCapture
    && typeof shadowCapture.turnId === 'string'
    && controlMode !== 'force_human'
    && (fullRedesignEnabled || controlMode !== 'force_ai')
    && !['human_pause', 'waiting_human_after_attachment'].includes(state?.state ?? '')
    && !isRepeatedMessageDuringSilentWindow) {
    let pilotReply: ReturnType<typeof selectStoreOnePilotSafeReply> = null
    try {
      const redesignStore = new WhatsAppRedesignConversationStore()
      const existingTurn = await redesignStore.loadTurnContext(shadowCapture.turnId)
      const processing = existingTurn.turn.status === 'processed' ? { processed: 1, skipped: 0 }
        : await processWhatsAppRedesignShadowTurns({
          storeId: channel.store_id,
          turnId: shadowCapture.turnId,
          store: redesignStore,
        })
      let turnContext = processing.processed === 1
        ? await redesignStore.loadTurnContext(shadowCapture.turnId) : null
      // Se o cron já reivindicou exatamente este turno, reutiliza o resultado
      // dele em vez de cair no legado e produzir uma segunda decisão diferente.
      for (let attempt = 0; !turnContext && processing.skipped > 0 && attempt < 20; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 150))
        const latest = await redesignStore.loadTurnContext(shadowCapture.turnId)
        if (latest.turn.status === 'processed') turnContext = latest
        else if (latest.turn.status !== 'processing') break
      }
      if (!turnContext) {
        const latest = await redesignStore.loadTurnContext(shadowCapture.turnId)
        if (latest.turn.status === 'processed') turnContext = latest
        else if (fullRedesignEnabled && ['ready', 'processing'].includes(latest.turn.status)) {
          throw new WhatsAppRedesignDecisionPending('redesign_decision_pending')
        } else throw new Error('redesign_turn_decision_unavailable')
      }
      if (turnContext) {
        const turnMetadata = turnContext.turn.metadata && typeof turnContext.turn.metadata === 'object'
          && !Array.isArray(turnContext.turn.metadata)
          ? turnContext.turn.metadata as Record<string, unknown> : {}
        const shadowProcessing = turnMetadata.shadowProcessing && typeof turnMetadata.shadowProcessing === 'object'
          && !Array.isArray(turnMetadata.shadowProcessing)
          ? turnMetadata.shadowProcessing as Record<string, unknown> : {}
        const classification = WhatsAppRedesignClassificationSchema.parse(shadowProcessing.classification)
        referencedOrderPersonName = classification.entities.patientName
          || classification.entities.customerName
          || null
        const decision = WhatsAppSystemDecisionSchema.parse(shadowProcessing.decision)
        await recordWhatsAppInboundProcessingEvent({
          tenantId: channel.tenant_id,
          storeId: channel.store_id,
          channelId: channel.id,
          inboundMessageId: inbound.id,
          stage: 'decision',
          outcome: decision.action,
          details: {
            action: decision.action,
            intent: classification.intent,
            route: redesignRoute,
          },
        })
        const currentTurnMessageIds = new Set(turnContext.turnMessages.map((message) => message.id))
        redesignConversationHistory = turnContext.memory.messages
          .filter((message) => !currentTurnMessageIds.has(message.id))
          .map((message) => `${message.role === 'customer' ? 'Cliente' : message.role === 'human' ? 'Atendente' : 'IA'}: ${message.text || `[${message.kind}]`}`)
          .slice(-8)

        const awaitingIdentifier = turnContext.memory.summary.pendingAction === 'awaiting_identifier'
          && turnContext.memory.summary.activeTopic === 'order_status'
        orderLookupPlan = planStoreOneOrderLookup({
          storeId: channel.store_id,
          fullRouting: fullRedesignEnabled,
          enabled: isWhatsAppAiResponderEnabled(automationSettings)
            && automationSettings?.os_on_demand?.enabled !== false,
          classification,
          decision,
          messageText: effectiveMessageText,
          awaitingIdentifier,
          conversationHistory: redesignConversationHistory,
        })

        // O caminho ao vivo usa a mesma decisão já persistida para auditoria; não
        // faz uma segunda chamada de classificação nem espera o cron de sombra.
        if (decision.action === 'no_reply' && !orderLookupPlan) {
          return ignoreInbound(inbound.id, {
            stage: 'redesign_decision',
            reason: decision.facts.decisionReason === 'attachment_handoff_already_notified'
              ? 'attachment_handoff_already_notified' : 'redesign_decided_no_reply',
            route: redesignRoute,
            intent: classification.intent,
            action: decision.action,
          })
        }
        if (decision.action === 'lookup_order_status' && !orderLookupPlan) {
          return ignoreInbound(inbound.id, {
            stage: 'redesign_decision', reason: 'order_lookup_unavailable',
            route: 'redesign_order_status', intent: 'order_status', action: 'suppress_reply',
          })
        }
        if (!orderLookupPlan) {
          pilotReply = selectStoreOnePilotSafeReply({
            classification,
            decision,
            turnMessages: turnContext.turnMessages,
            officialPixKey: storeProfile.pix_key ?? null,
            officialPixHolder: storeProfile.razao_social || storeProfile.name,
            fullRouting: fullRedesignEnabled,
          })
        }
      }
    } catch (error) {
      if (error instanceof WhatsAppRedesignDecisionPending) {
        await deferWhatsAppRedesignReply(inbound.id, shadowCapture.turnId, {
          statusReferenceId: input.statusReferenceId || null,
          statusInteractionType: input.statusInteractionType || null,
        })
        return { shouldReply: false }
      }
      // Sem uma decisão utilizável, não cai no roteador legado nem envia um
      // texto de contingência potencialmente incompatível com a intenção.
      console.warn('[WhatsApp redesign pilot] Decisao indisponivel; resposta suprimida.')
      return ignoreInbound(inbound.id, {
        stage: 'redesign_decision',
        reason: 'redesign_decision_unavailable',
        route: redesignRoute,
        action: 'suppress_reply',
      })
    }

    if (pilotReply) {
      const isHandoff = pilotReply.action === 'human_handoff' || pilotReply.action === 'repeat_handoff'
      let generationResult: WhatsAppAiResult<{ reply_text: string }> | null = null
      try {
        generationResult = await generateWhatsAppRedesignReply({
          ...pilotReply.replyInput,
          conversationHistory: redesignConversationHistory,
          storeName: storeProfile.name,
        })
        await logAiResult(channel, inbound.id, 'redesign_reply_generation', generationResult)
      } catch {
        console.warn('[WhatsApp redesign pilot] Redacao por IA indisponivel; resposta suprimida.')
      }
      const renderedReply = resolveStoreOnePilotReplyText(
        pilotReply,
        generationResult ?? { success: false }
      )
      await recordWhatsAppInboundProcessingEvent({
        tenantId: channel.tenant_id,
        storeId: channel.store_id,
        channelId: channel.id,
        inboundMessageId: inbound.id,
        stage: 'reply_validation',
        outcome: renderedReply.shouldSend ? 'accepted' : 'suppressed',
        details: {
          action: pilotReply.action,
          intent: pilotReply.replyInput.intent,
          reason: renderedReply.reason ?? null,
          validation: renderedReply.generatedBy,
        },
      })
      if (!renderedReply.shouldSend) {
        console.warn(`[WhatsApp redesign pilot] Resposta suprimida: ${renderedReply.reason}`)
        return ignoreInbound(inbound.id, {
          stage: 'safe_reply_validation',
          reason: renderedReply.reason || 'safe_reply_validation_failed',
          route: redesignRoute,
          intent: pilotReply.replyInput.intent,
          action: pilotReply.action,
        })
      }
      const payload = buildWhatsAppCanonicalPayload({
        intent: pilotReply.replyInput.intent,
        action: pilotReply.action,
        outboundType: pilotReply.messageType,
        canonicalReply: renderedReply.text,
        facts: {
          replyGeneration: renderedReply.generatedBy,
        },
      })
      if (isHandoff) {
        await setConversationState(
          channel,
          normalizedPhone,
          'awaiting_human',
          AWAITING_HUMAN_CONTEXT_MS,
          mergeMetadata(state?.metadata, {
            ...payload, lastAction: 'human_handoff', reason: 'whatsapp_redesign_decision',
            ...(fullRedesignEnabled && pendingPrePilotPostSaleContext ? {
              postSaleContext: (['complaint_or_adaptation', 'human_agent_request'].includes(pilotReply.replyInput.intent)
                ? transitionPostSaleContextAfterTurn(pendingPrePilotPostSaleContext, 'post_sale_handoff')
                : pendingPrePilotPostSaleContext) as unknown as Json,
            } : {}),
          }),
          inbound.id
        )
      }
      const response = await createOutbound(channel, inbound.id, normalizedPhone, renderedReply.text, pilotReply.messageType,
        payload, inbound.id)
      if (fullRedesignEnabled && response.shouldReply && isHandoff && pendingPrePilotPostSaleContext
        && ['complaint_or_adaptation', 'human_agent_request'].includes(pilotReply.replyInput.intent)) {
        await recordPostSaleInteractionIfPossible({
          channel, postSaleContext: pendingPrePilotPostSaleContext,
          summary: 'Cliente solicitou atendimento humano no acompanhamento; handoff encaminhado pelo redesign.',
          dedupe: true,
        })
      }
      if (fullRedesignEnabled && response.shouldReply && controlMode === 'force_ai') {
        await clearCustomerControlMode(channel.id, normalizedPhone)
      }
      return response
    }
    if (fullRedesignEnabled && !orderLookupPlan) {
      return ignoreInbound(inbound.id, {
        stage: 'redesign_decision', reason: 'redesign_action_unavailable',
        route: redesignRoute, action: 'suppress_reply',
      })
    }
  }

  const effectiveState = effectiveStateForControl(state, controlMode)
  let baseMetadata = appendAiSessionMessage(
    mergeMetadata(state?.metadata, inboundContextMetadata),
    'customer',
    effectiveMessageText
  )
  const persistentPostSaleMemory = livePostSaleContext
    ? null
    : storeOnePilotEnabled ? prePilotPersistentPostSaleMemory
      : await loadPersistentPostSaleMemory(channel, normalizedPhone)
  let recoveredPostSaleContext = persistentPostSaleMemory?.isRecoverableAutomationContext
    ? persistentPostSaleMemory.context
    : null
  const postSaleContextWasRecovered = !livePostSaleContext && Boolean(recoveredPostSaleContext)
  const activePostSaleContext = livePostSaleContext ?? recoveredPostSaleContext
  const pendingPostSaleContext = activePostSaleContext?.stage === 'completed'
    ? null
    : activePostSaleContext
  if (redesignPoliciesEnabled && recoveredPostSaleContext) {
    baseMetadata = mergeMetadata(baseMetadata, {
      postSaleContext: recoveredPostSaleContext as unknown as Json,
    })
  }
  let recoveredPostSaleClassification: WhatsAppAiResult<WhatsAppIntentClassification> | null = null
  let postSaleTurnDisposition: PostSaleTurnDisposition | null = null
  let clearPositiveAdaptation = false
  const persistedConversationHistory = isWhatsAppToolAgentEnabled(automationSettings)
    ? await loadPersistedConversationHistory(channel, normalizedPhone, inbound.id)
    : []
  const recentContext = [
    ...(statusContextLine ? [statusContextLine] : []),
    ...buildRecentContextFromMetadata(state?.metadata, effectiveMessageText),
    ...(persistentPostSaleMemory?.recentContextLines || []),
  ].slice(0, 8)
  const conversationHistory = buildAiConversationHistoryFromMetadata(state?.metadata)
  const aiReplyContext = {
    userMessageText: effectiveMessageText,
    conversationHistory: [
      ...(statusContextLine ? [statusContextLine] : []),
      ...(persistedConversationHistory.length > 0
        ? persistedConversationHistory
        : buildAiConversationHistoryFromMetadata(baseMetadata)),
    ].slice(-AI_PERSISTED_HISTORY_MAX),
  }
  const aiDiagnostics: WhatsAppAiDiagnostic[] = prePilotPostSaleDiagnostic
    ? [prePilotPostSaleDiagnostic] : []

  async function recordAiResult(task: WhatsAppAiDiagnostic['task'], result: WhatsAppAiResult<any>) {
    aiDiagnostics.push(await logAiResult(channel!, inbound.id, task, result))
  }

  function withAiDiagnostics<T extends CustomerStatusResponse>(response: T): T {
    if (aiDiagnostics.length === 0) return response
    return {
      ...response,
      aiDiagnostics,
    }
  }

  function logRoute(stage: string, details: Record<string, string | number | boolean | null> = {}) {
    console.info('[whatsapp_route]', JSON.stringify({
      inboundMessageId: inbound.id,
      storeId: channel!.store_id,
      stage,
      ...details,
    }))
  }

  logRoute('context_loaded', {
    postSaleStage: pendingPostSaleContext?.stage ?? null,
    postSaleSource: livePostSaleContext ? 'state' : recoveredPostSaleContext ? 'memory' : 'none',
    explicitRatingDetected: explicitPostSaleRating !== null,
    storeOnePilotSelected: storeOnePilotEnabled && useStoreOnePilot,
  })

  async function consumeForceAiOverrideIfNeeded() {
    if (controlMode !== 'force_ai') return
    await clearCustomerControlMode(channel!.id, normalizedPhone)
  }

  async function sendStoreOneRatingConfirmation(input: {
    context: PostSaleContext
    rating: number
    source: 'legacy_explicit' | 'legacy_ai_resolution'
    suggestedReply?: string
  }): Promise<CustomerStatusResponse> {
    const postSalesId = input.context.postSalesId
    if (!postSalesId) return ignoreInbound(inbound.id, {
      stage: 'post_sale_rating', reason: 'missing_post_sale_id', route: input.source, action: 'suppress_reply',
    })

    let replyText: string | null = null
    let writer = 'rating_resolver'
    if (input.suggestedReply?.trim()) {
      const validation = validatePostSaleActionReply({
        text: input.suggestedReply, action: 'confirm_rating', rating: input.rating,
      })
      if (validation.valid) replyText = input.suggestedReply.trim()
      else logRoute('post_sale_rating_candidate_rejected', { route: input.source, reason: validation.reason })
    }
    if (!replyText) {
      writer = 'specialized_writer'
      const reply = await writeWhatsAppPostSaleActionReply({
        action: 'confirm_rating', rating: input.rating,
        messageText: effectiveMessageText || '', storeName: storeProfile.name,
      })
      await recordAiResult('tool_agent_reply', reply)
      if (reply.success) {
        const validation = validatePostSaleActionReply({
          text: reply.data.reply_text, action: 'confirm_rating', rating: input.rating,
        })
        if (validation.valid) replyText = reply.data.reply_text
        else logRoute('post_sale_rating_candidate_rejected', { route: input.source, reason: validation.reason })
      }
    }
    if (!replyText) {
      logRoute('post_sale_rating_suppressed', { route: input.source, reason: 'no_valid_confirmation' })
      return ignoreInbound(inbound.id, {
        stage: 'post_sale_rating', reason: 'no_valid_confirmation', route: input.source,
        intent: 'post_sale_positive', action: 'suppress_reply',
      })
    }

    await consumeForceAiOverrideIfNeeded()
    await concludePostSaleFromWhatsApp({
      tenantId: channel!.tenant_id, storeId: channel!.store_id,
      postSalesId, rating: input.rating,
    })
    const action = input.source === 'legacy_ai_resolution'
      ? 'post_sale_rating_received_by_ai' : 'post_sale_rating_received'
    const response = await createOutbound(
      channel!, inbound.id, normalizedPhone, replyText, 'post_sale_rating_received', {
        ...buildWhatsAppCanonicalPayload({
          intent: 'post_sale_positive', action, outboundType: 'post_sale_rating_received',
          canonicalReply: replyText,
          facts: {
            postSalesId, serviceOrderId: input.context.serviceOrderId ?? null,
            customerId: input.context.customerId ?? null, rating: input.rating,
          },
        }),
        automationTrace: {
          route: input.source, postSaleStage: input.context.stage ?? null,
          replyWriter: writer, semanticValidation: 'accepted',
        },
      }, inbound.id
    )
    logRoute('post_sale_rating_outcome', {
      route: input.source, replyWriter: writer, outboundCreated: response.shouldReply,
    })
    if (response.shouldReply) {
      await setCurrentConversationState('silent', AFTER_STATUS_SILENCE_MS,
        appendAiSessionMessage(mergeMetadata(baseMetadata, {
          reason: action,
          postSaleContext: { ...input.context, stage: 'completed' } as unknown as Json,
          ...buildDecisionMetadata({
            intent: 'post_sale_positive', confidence: null,
            action, outboundType: 'post_sale_rating_received',
          }),
        }), 'assistant', replyText))
    }
    return withAiDiagnostics(response)
  }

  async function setCurrentConversationState(
    nextState: ConversationState,
    ms: number,
    metadata: Json = {}
  ) {
    const resolvedState = normalizeConversationStateForHumanControl(
      nextState,
      metadata,
      controlMode
    ) as ConversationState
    const resolvedTtl = resolvedState === 'awaiting_human'
      ? AWAITING_HUMAN_CONTEXT_MS
      : resolvedState === 'ai_session' ? AI_SESSION_MS : ms

    return setConversationState(
      channel!,
      normalizedPhone,
      resolvedState,
      resolvedTtl,
      metadata,
      inbound.id
    )
  }

  const toolAgentEnabled = isWhatsAppToolAgentEnabled(automationSettings)
  async function setCurrentAutomatedHandoff(metadata: Json = {}) {
    return setCurrentConversationState(
      'awaiting_human',
      AWAITING_HUMAN_CONTEXT_MS,
      metadata
    )
  }

  async function createCurrentOutbound(
    text: string | null,
    messageType: string,
    payload: Json = {},
    afterSuccessfulSend?: (sentText: string) => Promise<void>
  ) {
    if (typeof text !== 'string' || !text.trim()) {
      return redesignPoliciesEnabled
        ? ignoreInbound(inbound.id, {
            stage: 'final_reply_validation', reason: 'empty_canonical_reply',
            route: messageType, action: 'suppress_reply',
          })
        : ignoreInbound(inbound.id)
    }

    async function send(textToSend: string, payloadToSend: ConversationMetadataRecord) {
      if (!redesignPoliciesEnabled && afterSuccessfulSend) await afterSuccessfulSend(textToSend)
      const response = await createOutbound(channel!, inbound.id, normalizedPhone, textToSend, messageType, payloadToSend, inbound.id)
      if (redesignPoliciesEnabled && response.shouldReply && afterSuccessfulSend) {
        await afterSuccessfulSend(textToSend)
      }
      return response
    }

    const payloadRecord = toMetadataRecord(payload)
    const previousHumanization = payloadRecord.humanization as unknown as { enabled?: boolean; success?: boolean } | undefined
    if (previousHumanization?.enabled === true) {
      if (previousHumanization.success !== true && redesignPoliciesEnabled) {
        return ignoreInbound(inbound.id, {
          stage: 'final_reply_validation',
          reason: 'canonical_humanization_failed',
          route: messageType,
          intent: typeof payloadRecord.lastIntent === 'string' ? payloadRecord.lastIntent : null,
          action: typeof payloadRecord.lastAction === 'string' ? payloadRecord.lastAction : null,
        })
      }
      return send(text, payloadRecord)
    }
    const canonicalPayload = extractWhatsAppCanonicalReply(payloadRecord)
      ? payloadRecord
      : {
          ...payloadRecord,
          ...buildWhatsAppCanonicalPayload({
            intent: typeof payloadRecord.lastIntent === 'string' ? payloadRecord.lastIntent : null,
            action: typeof payloadRecord.lastAction === 'string' ? payloadRecord.lastAction : 'auto_reply',
            outboundType: messageType,
            canonicalReply: text,
          }),
        } satisfies ConversationMetadataRecord
    const finalWriterEnabled = WHATSAPP_AI_FINAL_WRITER_ENABLED
      && isWhatsAppAiResponderEnabled(automationSettings)
    if (!finalWriterEnabled && redesignPoliciesEnabled) {
      console.warn('[WhatsApp IA] Resposta suprimida: redação por IA desativada.')
      return ignoreInbound(inbound.id, {
        stage: 'final_reply_generation', reason: 'ai_final_writer_disabled',
        route: messageType,
        intent: typeof payloadRecord.lastIntent === 'string' ? payloadRecord.lastIntent : null,
        action: typeof payloadRecord.lastAction === 'string' ? payloadRecord.lastAction : null,
      })
    }
    const rendered = await maybeHumanizeOutboundFromCanonical(
      canonicalPayload,
      text,
      storeProfile.name,
      aiReplyContext,
      finalWriterEnabled,
      redesignPoliciesEnabled
    )

    logRoute('outbound_humanization', {
      outboundType: messageType,
      action: extractWhatsAppCanonicalReply(canonicalPayload as Json)?.action ?? 'unknown',
      accepted: rendered.shouldSend,
      reason: rendered.shouldSend ? 'accepted' : 'semantic_or_provider_rejection',
    })

    if (rendered.aiResult) {
      await recordAiResult('reply_humanization', rendered.aiResult)
    }

    if (!rendered.shouldSend) {
      const humanization = toMetadataRecord(toMetadataRecord(rendered.payload as unknown as Json).humanization as Json | undefined)
      const reason = typeof humanization.rejectionReason === 'string'
        ? humanization.rejectionReason
        : humanization.error ? 'provider_failure' : 'unsafe_generation'
      return ignoreInbound(inbound.id, {
        stage: 'final_reply_validation', reason,
        route: messageType,
        intent: typeof payloadRecord.lastIntent === 'string' ? payloadRecord.lastIntent : null,
        action: typeof payloadRecord.lastAction === 'string' ? payloadRecord.lastAction : null,
      })
    }

    return send(rendered.text, rendered.payload)
  }

  const finalWriterContext: WhatsAppFinalWriterContext = {
    enabled: WHATSAPP_AI_FINAL_WRITER_ENABLED && isWhatsAppAiResponderEnabled(automationSettings),
    storeName: storeProfile.name,
    userMessageText: effectiveMessageText,
    conversationHistory: aiReplyContext.conversationHistory,
    onResult: async (result) => recordAiResult('reply_humanization', result),
  }

  if (controlMode === 'force_human') {
    await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
      overrideMode: controlMode,
      reason: 'force_human_override',
      ...buildDecisionMetadata({
        intent: null,
        action: 'force_human_override',
        outboundType: null,
      }),
    }))
    return ignoreInbound(inbound.id)
  }

  // Um numero de OS explicito e suficiente para a consulta, inclusive quando
  // o piloto nao foi elegivel por a conversa estar aguardando um atendente.
  // Pausa humana manual continua prevalecendo; force_human ja foi tratado acima.
  const explicitOrderNumber = extractExplicitOrderNumber(effectiveMessageText)
  if (explicitOrderNumber && !isStoreOneSafeRepliesPilotEnabled(channel.store_id, automationSettings)
    && state?.state !== 'human_pause'
    && !isWhatsAppToolAgentEnabled(automationSettings)
    && !orderLookupPlan) {
    const orderMatch = redesignPoliciesEnabled
      ? await findOpenOsBySenderIdentifier(channel.store_id, normalizedPhone, `OS ${explicitOrderNumber}`)
      : await findOpenOsByOrderNumberOnly(channel.store_id, `OS ${explicitOrderNumber}`)
    if (orderMatch) {
      return createStatusReply(
        channel,
        inbound.id,
        normalizedPhone,
        orderMatch.customer,
        orderMatch.serviceOrder,
        baseMetadata,
        null,
        finalWriterContext
      )
    }
  }
  
  async function continueWithoutHoursOverride(action: () => Promise<CustomerStatusResponse>): Promise<CustomerStatusResponse> {
    if (hoursFacts?.is_open_now === true) {
      return ignoreInbound(inbound.id, {
        stage: 'open_hours_reply_paused',
        reason: 'store_open_general_reply_paused',
        action: 'no_reply',
      })
    }

    // O redesign usa a decisao e a agenda da propria loja. Fora desse modo,
    // preserva-se o atalho operacional anterior de fechamento.
    if (!redesignPoliciesEnabled && hoursFacts && !hoursFacts.is_open_now) {
      const isExceptionalClosure = hoursFacts.is_exceptional_closure
      const text = buildClosedStoreText(hoursFacts)
      const outboundType = isExceptionalClosure ? 'exceptional_closure' : 'store_hours'
      const reason = isExceptionalClosure ? 'exceptional_closure_trap' : 'normal_closed_trap'
      const intent = isExceptionalClosure ? null : 'store_hours'
      await setCurrentConversationState('human_pause', HUMAN_PAUSE_MS, mergeMetadata(baseMetadata, {
        reason,
        ...buildDecisionMetadata({ intent, action: reason, outboundType }),
      }))
      const outboundPayload = buildWhatsAppCanonicalPayload({
        intent,
        action: reason,
        outboundType,
        canonicalReply: text,
        facts: {
          isOpenNow: false,
          isExceptionalClosure,
          closureReason: isExceptionalClosure ? hoursFacts.exceptional_closure_reason || null : null,
          nextOpenSchedule: hoursFacts.next_open_schedule || null,
        },
      }) satisfies ConversationMetadataRecord
      const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
      return createCurrentOutbound(maybeHumanized.text, outboundType, maybeHumanized.payload)
    }

    // O horário só altera o momento do handoff. A intenção recebida segue
    // para sua própria rota, sem ser substituída por um aviso de fechamento.
    return action()
  }

  if (!fullRedesignEnabled && statusPublication && (!statusPublication.contextualized_at || !statusPublication.auto_reply_enabled)) {
    await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
      reason: statusPublication.contextualized_at ? 'status_auto_reply_disabled' : 'status_awaiting_context',
      statusPublicationId: statusPublication.id,
      statusProviderMessageId: statusPublication.provider_message_id,
      statusInteractionType: input.statusInteractionType || 'reply',
      handoff_internal_note: statusPublication.contextualized_at
        ? 'Cliente interagiu com um Status configurado para atendimento humano.'
        : 'Cliente interagiu com um Status que ainda não foi contextualizado pela equipe.',
      ...buildDecisionMetadata({
        intent: 'status_interaction',
        action: 'human_handoff_status_without_automation',
        outboundType: null,
      }),
    }))
    return ignoreInbound(inbound.id)
  }

  if (!fullRedesignEnabled && statusPublication) {
    return continueWithoutHoursOverride(async () => {
      if (!redesignPoliciesEnabled) {
        const fallbackText = 'Que bom que você se interessou por essa publicação! O que você gostaria de saber sobre ela?'
        let text = fallbackText
        if (isWhatsAppAiResponderEnabled(automationSettings)) {
          const statusReply = await generateWhatsAppFallbackReply({
            userMessageText: effectiveMessageText || 'O cliente reagiu à publicação.',
            conversationHistory: aiReplyContext.conversationHistory,
            storeName: storeProfile.name,
          })
          await recordAiResult('fallback_reply', statusReply)
          if (statusReply.success) text = statusReply.data.reply_text
        }

        const statusMetadata = mergeMetadata(baseMetadata, {
          statusPublicationId: statusPublication.id,
          statusProviderMessageId: statusPublication.provider_message_id,
          statusInteractionType: input.statusInteractionType || 'reply',
          statusContext: statusContextLine,
          ...buildDecisionMetadata({
            intent: 'status_interaction',
            action: 'reply_to_status_interaction',
            outboundType: 'status_interaction',
          }),
        })
        await setCurrentConversationState('ai_session', AI_SESSION_MS, statusMetadata)
        return withAiDiagnostics(await createCurrentOutbound(text, 'status_interaction', {
          statusPublicationId: statusPublication.id,
          statusProviderMessageId: statusPublication.provider_message_id,
          statusInteractionType: input.statusInteractionType || 'reply',
          statusContext: statusContextLine,
        }))
      }

      if (!isWhatsAppAiResponderEnabled(automationSettings)) return ignoreInbound(inbound.id)
      const statusReply = await generateWhatsAppRedesignReply({
        action: 'recognize_continuation',
        intent: 'unknown',
        userMessages: [{ kind: 'text', text: effectiveMessageText || 'O cliente reagiu à publicação.' }],
        conversationHistory: [...(statusContextLine ? [statusContextLine] : []), ...aiReplyContext.conversationHistory],
        storeName: storeProfile.name,
        facts: { statusContext: statusContextLine },
      })
      await recordAiResult('redesign_reply_generation', statusReply)
      if (!statusReply.success) return withAiDiagnostics(await ignoreInbound(inbound.id))
      const text = statusReply.data.reply_text

      const statusMetadata = mergeMetadata(baseMetadata, {
        statusPublicationId: statusPublication.id,
        statusProviderMessageId: statusPublication.provider_message_id,
        statusInteractionType: input.statusInteractionType || 'reply',
        statusContext: statusContextLine,
        ...buildDecisionMetadata({
          intent: 'status_interaction',
          action: 'reply_to_status_interaction',
          outboundType: 'status_interaction',
        }),
      })
      await setCurrentConversationState('ai_session', AI_SESSION_MS, statusMetadata)

      return withAiDiagnostics(await createCurrentOutbound(text, 'status_interaction', {
        statusPublicationId: statusPublication.id,
        statusProviderMessageId: statusPublication.provider_message_id,
        statusInteractionType: input.statusInteractionType || 'reply',
        statusContext: statusContextLine,
      }))
    })
  }

  const preAiRoute = fullRedesignEnabled ? null : continueExperimentalConversationAfterAutomatedHandoff({
    route: decidePreAiRoute({
      option,
      state: effectiveState ?? null,
      hasAttachment: inboundPayloadMeta.hasAttachment,
      messageText: effectiveMessageText,
      metadata: state?.metadata,
      humanHandoffWindowMs: ATTACHMENT_HANDOFF_MS,
      identifierWindowMs: IDENTIFIER_WAIT_MS,
    }),
    messageText: effectiveMessageText,
    metadata: state?.metadata,
    toolAgentEnabled,
  })

  if (preAiRoute === 'explicit_human_option') {
    return continueWithoutHoursOverride(async () => {
      await consumeForceAiOverrideIfNeeded()
      await setCurrentConversationState(
        'awaiting_human',
        AWAITING_HUMAN_CONTEXT_MS,
        mergeMetadata(baseMetadata, {
          selectedOption: '2',
          ...buildDecisionMetadata({
            intent: 'human_agent_request',
            action: 'human_handoff',
            outboundType: 'human_handoff',
          }),
        })
      )
      const text = humanHandoffText()
      const outboundPayload = {
        ...buildWhatsAppCanonicalPayload({
          intent: 'human_agent_request',
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
        }),
      } satisfies ConversationMetadataRecord
      const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
      return createCurrentOutbound(maybeHumanized.text, 'human_handoff', maybeHumanized.payload)
    })
  }

  if (preAiRoute === 'ignore_human_pause') {
    return ignoreInbound(inbound.id, {
      stage: 'pre_ai_routing',
      reason: 'human_pause_active',
      route: preAiRoute,
      action: 'ignore_human_pause',
    })
  }

  if (preAiRoute === 'attachment_handoff') {
    if (inboundPayloadMeta.attachmentKind === 'audio') {
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
        reason: 'audio_received_silent_handoff',
        attachmentKind: inboundPayloadMeta.attachmentKind,
        mimeType: inboundPayloadMeta.mimeType,
        fileName: inboundPayloadMeta.fileName,
        caption: inboundPayloadMeta.caption,
        ...buildDecisionMetadata({
          intent: null,
          action: 'human_handoff',
          outboundType: null,
        }),
      }))
      return ignoreInbound(inbound.id)
    }

    let receiptExtraction: WhatsAppReceiptExtraction | null = null
    let intentOutcome = 'prescription_submission'
    let text = attachmentReceivedText()
    let exactReceiptInstallmentMatch: ExactReceiptInstallmentMatch | null = null

    if (inboundPayloadMeta.base64 && inboundPayloadMeta.mimeType) {
      try {
        const result = await extractReceiptWithVision(inboundPayloadMeta.base64, inboundPayloadMeta.mimeType)
        if (result.success && result.data.is_receipt) {
          receiptExtraction = result.data
          intentOutcome = 'payment_submission'
          text = 'Recebi seu comprovante. Vou repassar para nossa equipe dar baixa e continuar o atendimento por aqui.'
          exactReceiptInstallmentMatch = await findExactInstallmentMatchByReceipt(
            channel.store_id,
            normalizedPhone,
            result.data.amount
          )
        }
      } catch (err) {
        console.error('Vision extraction error:', err)
      }
    }

    return continueWithoutHoursOverride(async () => {
      await consumeForceAiOverrideIfNeeded()
      await setCurrentConversationState('waiting_human_after_attachment', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
        reason: 'attachment_received',
        attachmentKind: inboundPayloadMeta.attachmentKind,
        mimeType: inboundPayloadMeta.mimeType,
        fileName: inboundPayloadMeta.fileName,
        caption: inboundPayloadMeta.caption,
        ai_extracted_receipt: receiptExtraction,
        ...(exactReceiptInstallmentMatch
          ? buildPaymentInstallmentMetadataFromExactReceiptMatch(exactReceiptInstallmentMatch)
          : {}),
        ...buildDecisionMetadata({
          intent: intentOutcome,
          action: 'human_handoff',
          outboundType: 'attachment_handoff',
        }),
      }))
      return createCurrentOutbound(text, 'attachment_handoff', {
        attachmentKind: inboundPayloadMeta.attachmentKind,
        mimeType: inboundPayloadMeta.mimeType,
        fileName: inboundPayloadMeta.fileName,
        caption: inboundPayloadMeta.caption,
        ai_extracted_receipt: receiptExtraction,
        ...(exactReceiptInstallmentMatch
          ? buildPaymentInstallmentMetadataFromExactReceiptMatch(exactReceiptInstallmentMatch)
          : {}),
        ...buildWhatsAppCanonicalPayload({
          intent: intentOutcome,
          action: 'human_handoff',
          outboundType: 'attachment_handoff',
          canonicalReply: text,
          facts: {
            attachmentKind: inboundPayloadMeta.attachmentKind,
            mimeType: inboundPayloadMeta.mimeType,
            receiptIsReceipt: receiptExtraction?.is_receipt ?? null,
            receiptAmount: receiptExtraction?.amount ?? null,
            receiptPayerName: receiptExtraction?.payer_name ?? null,
            receiptReceiverName: receiptExtraction?.receiver_name ?? null,
          },
        }),
      })
    })
  }

  if (preAiRoute === 'attachment_followup_handoff') {
    await consumeForceAiOverrideIfNeeded()
    await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
      reason: 'attachment_followup_silent',
      ...buildDecisionMetadata({
        intent: null,
        action: 'ignore_human_pause',
        outboundType: null,
      }),
    }))
    return ignoreInbound(inbound.id)
  }

  if (preAiRoute === 'preserve_human_handoff') {
    return continueWithoutHoursOverride(async () => {
      await consumeForceAiOverrideIfNeeded()
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
        reason: 'recent_human_routing_preserved',
        ...buildDecisionMetadata({
          intent: null,
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }))
      const text = attachmentFollowupText()
      return createCurrentOutbound(text, 'human_handoff', {
        ...buildWhatsAppCanonicalPayload({
          intent: null,
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
        }),
      })
    })
  }

  async function executeOrderLookup(call: WhatsAppToolCall): Promise<WhatsAppToolResult> {
    if (fullRedesignEnabled && automationSettings?.os_on_demand?.enabled === false) {
      return { tool: call.name, ok: false, data: { code: 'os_responder_disabled' } }
    }
    if (redesignPoliciesEnabled && call.name === 'lookup_open_orders_by_identifier'
      && orderLookupPlan?.personName) {
      const name = orderLookupPlan.personName
      const limit = 10
      const { data, error } = await (createAdminClient().from('customers') as any)
        .select('id, full_name').eq('store_id', channel!.store_id)
        .ilike('full_name', orderPersonSearchPattern(name)).limit(limit)
      if (error) throw error
      const customer = uniqueExactOrderPerson(name, (data ?? []) as CustomerRow[], limit)
      if (!customer) return { tool: call.name, ok: false,
        data: { code: 'order_name_needs_identifier', lookupScope: 'customer_name', searchedName: name } }
      const orders = await findOpenOsForCustomer(channel!.store_id, customer.id, 3)
      if (!orders.length) return { tool: call.name, ok: false,
        data: { code: 'order_not_found_for_identifier', lookupScope: 'customer_name', searchedName: name } }
      const settings = await loadStoreWhatsAppSettings(channel!.store_id)
      return { tool: call.name, ok: true, data: { customerName: customer.full_name,
        lookupScope: 'customer_name', ...prepareOpenOrdersForAgent(orders.map((order) => {
          const status = describeOpenOs(customer.full_name, order, settings?.os_on_demand?.templates)
          return { orderNumber: order.protocolo_fisico || String(order.id),
            patientName: order.dependente_name, status: status.statusCode, statusText: status.replyText }
        })) } }
    }
    const phoneCustomer = redesignPoliciesEnabled
      ? await findCustomerByPhone(channel!.store_id, normalizedPhone) : null
    if (call.name === 'lookup_open_orders') {
      const customer = redesignPoliciesEnabled
        ? phoneCustomer : await findCustomerByPhone(channel!.store_id, normalizedPhone)
      if (!customer) return { tool: call.name, ok: false, data: { code: 'customer_not_found' } }

      const orders = await findOpenOsForCustomer(channel!.store_id, customer.id, 3)
      const settings = await loadStoreWhatsAppSettings(channel!.store_id)
      const orderFacts = orders.map((order) => {
        const status = describeOpenOs(customer.full_name, order, settings?.os_on_demand?.templates)
        return {
          orderNumber: order.protocolo_fisico || String(order.id),
          patientName: order.dependente_name,
          status: status.statusCode,
          statusText: status.replyText,
        }
      })
      return {
        tool: call.name,
        ok: true,
        data: { customerName: customer.full_name, ...prepareOpenOrdersForAgent(orderFacts) },
      }
    }

    if (redesignPoliciesEnabled && !phoneCustomer) {
      return { tool: call.name, ok: false, data: { code: 'order_not_found_for_identifier' } }
    }
    const explicitNumber = extractExplicitOrderNumber(effectiveMessageText)
    const cpfDigits = digitsOnly(effectiveMessageText)
    if (!explicitNumber && redesignPoliciesEnabled && cpfDigits.length === 11) {
      if (digitsOnly(phoneCustomer!.cpf) !== cpfDigits) {
        return { tool: call.name, ok: false, data: { code: 'order_not_found_for_identifier' } }
      }
      const customer = phoneCustomer!
      const orders = await findOpenOsForCustomer(channel!.store_id, customer.id, 3)
      if (orders.length === 0) {
        return { tool: call.name, ok: false, data: { code: 'order_not_found_for_identifier' } }
      }
      const settings = await loadStoreWhatsAppSettings(channel!.store_id)
      const orderFacts = orders.map((order) => {
        const status = describeOpenOs(customer.full_name, order, settings?.os_on_demand?.templates)
        return {
          orderNumber: order.protocolo_fisico || String(order.id),
          patientName: order.dependente_name,
          status: status.statusCode,
          statusText: status.replyText,
        }
      })
      return { tool: call.name, ok: true,
        data: { customerName: customer.full_name, ...prepareOpenOrdersForAgent(orderFacts) } }
    }
    const result = redesignPoliciesEnabled
      ? await findOpenOsByOrderNumberOnly(
        channel!.store_id, explicitNumber ? `OS ${explicitNumber}` : effectiveMessageText || undefined,
        phoneCustomer!.id
      )
      : explicitNumber
        ? await findOpenOsByOrderNumberOnly(channel!.store_id, `OS ${explicitNumber}`)
        : await findOpenOsByIdentifier(channel!.store_id, effectiveMessageText || undefined)
    if (!result) return { tool: call.name, ok: false, data: { code: 'order_not_found_for_identifier' } }

    const settings = await loadStoreWhatsAppSettings(channel!.store_id)
    const status = describeOpenOs(result.customer.full_name, result.serviceOrder, settings?.os_on_demand?.templates)
    return {
      tool: call.name,
      ok: true,
      data: {
        customerName: result.customer.full_name,
        orders: [{
          orderNumber: result.serviceOrder.protocolo_fisico || String(result.serviceOrder.id),
          patientName: result.serviceOrder.dependente_name,
          status: status.statusCode,
          statusText: status.replyText,
        }],
      },
    }
  }

  // A decisao do redesign ja escolheu o assunto. O sistema escolhe a consulta
  // aprovada e passa apenas os fatos encontrados para a redacao final da IA.
  if (orderLookupPlan) {
    if (!WHATSAPP_AI_FINAL_WRITER_ENABLED) {
      return ignoreInbound(inbound.id, {
        stage: 'order_status', reason: 'ai_final_writer_disabled',
        route: 'redesign_order_status', intent: 'order_status', action: 'suppress_reply',
      })
    }
    const { agent, disposition, replyValidationAttempts } = await runStoreOneOrderStatusTurn({
      plan: orderLookupPlan,
      assistant: {
        messageText: effectiveMessageText || '',
        referencedPersonName: referencedOrderPersonName,
        strictOrderFacts: true,
        conversationHistory: redesignConversationHistory,
        recentContext,
        storeName: storeProfile.name,
        basePrompt: automationSettings?.ai_responder?.prompt || null,
        pendingHumanHandoff: state?.state === 'awaiting_human',
      },
      executeLookup: executeOrderLookup,
      writeReply: (assistant, results, options) => writeWhatsAppToolAgentReply(
        assistant, results, { ...options, model: WHATSAPP_OPENAI_ORDER_STATUS_MODEL }
      ),
    })
    for (let index = 0; index < agent.aiResults.length; index += 1) {
      await recordAiResult(agent.aiResultTasks[index], agent.aiResults[index])
    }
    logRoute('order_lookup_disposition', {
      route: orderLookupPlan.tool,
      planSource: orderLookupPlan.source,
      outcome: disposition.kind,
      reason: disposition.reason,
      writerAttempts: agent.aiResults.length,
    })
    if (disposition.kind === 'suppress' || replyValidationAttempts.length > 1) {
      console.info('[whatsapp_order_status_reply_audit]', JSON.stringify({
        inboundMessageId: inbound.id,
        storeId: channel!.store_id,
        route: orderLookupPlan.tool,
        finalOutcome: disposition.kind,
        finalReason: disposition.kind === 'suppress' ? disposition.reason : null,
        attempts: replyValidationAttempts.map((attempt) => ({
          ...attempt,
          // Evita deixar telefone/CPF em logs de função; preserva protocolo e texto para diagnóstico.
          replyText: attempt.replyText
            ?.replace(/\+?\d[\d\s().-]{8,}\d/gu, '[identificador_redigido]')
            .slice(0, 2000) ?? null,
        })),
      }))
    }
    if (disposition.kind === 'suppress') {
      return withAiDiagnostics(await ignoreInbound(inbound.id, {
        stage: 'order_status', reason: disposition.reason,
        route: orderLookupPlan.tool, intent: 'order_status', action: 'suppress_reply',
      }))
    }

    const payload = {
      ...buildWhatsAppCanonicalPayload({
        intent: 'order_status',
        action: disposition.action,
        outboundType: disposition.outboundType,
        canonicalReply: disposition.text,
        facts: { usedTool: orderLookupPlan.tool, orderCount: disposition.orderCount },
      }),
      aiToolCalls: agent.toolCalls as unknown as Json,
      aiToolResults: agent.toolResults as unknown as Json,
      automationTrace: {
        route: 'redesign_order_lookup', lookupTool: orderLookupPlan.tool,
        planSource: orderLookupPlan.source, semanticValidation: 'accepted',
        writerAttempts: agent.aiResults.length,
      },
    } satisfies ConversationMetadataRecord
    const metadata = appendAiSessionMessage(mergeMetadata(baseMetadata, {
      reason: disposition.reason,
      aiToolCalls: agent.toolCalls as unknown as Json,
      aiToolResults: agent.toolResults as unknown as Json,
      ...buildDecisionMetadata({
        intent: 'order_status', action: disposition.action, outboundType: disposition.outboundType,
      }),
    }), 'assistant', disposition.text)
    const response = await createOutbound(
      channel, inbound.id, normalizedPhone, disposition.text, disposition.outboundType, payload, inbound.id
    )
    if (response.shouldReply) {
      await setCurrentConversationState(
        disposition.state,
        disposition.state === 'waiting_identifier' ? IDENTIFIER_WAIT_MS
          : disposition.state === 'awaiting_human' ? AWAITING_HUMAN_CONTEXT_MS : AI_SESSION_MS,
        metadata
      )
    }
    return withAiDiagnostics(response)
  }

  if (isStoreOneSafeRepliesPilotEnabled(channel.store_id, automationSettings)
    && (isExplicitOrderStatusOrReadinessQuestion(effectiveMessageText)
      || Boolean(extractExplicitOrderNumber(effectiveMessageText)))
    && !isExplicitHumanHandoffRequest(effectiveMessageText)) {
    return ignoreInbound(inbound.id, {
      stage: 'order_status', reason: 'redesign_order_decision_unavailable',
      route: 'redesign_order_status', intent: 'order_status', action: 'suppress_reply',
    })
  }

  if (redesignPoliciesEnabled && pendingPostSaleContext) {
    if (explicitPostSaleRating) {
      postSaleTurnDisposition = 'handle_post_sale'
    } else {
      postSaleTurnClassification ??= await classifyWhatsAppIntent({
        messageText: effectiveMessageText || '',
        channelLabel: channel.instance_key,
        storeName: storeProfile.name,
        conversationState: state?.state ?? null,
        recentContext,
        conversationHistory,
        hasRecentAttachment: hasRecentAttachmentContext(state),
        hasOpenOrder: hasKnownOpenOrderContext(state),
        handoffActive: false,
      })
      if (!prePilotPostSaleDiagnostic) await recordAiResult('intent_classification', postSaleTurnClassification)
      postSaleTurnDisposition = (feedbackContinuation || contextualPostSaleSignal) ? 'handle_post_sale' : decidePostSaleTurnDisposition({
        classificationSucceeded: postSaleTurnClassification.success,
        confidence: postSaleTurnClassification.success ? postSaleTurnClassification.data.confidence : 0,
        automationCandidate: postSaleTurnClassification.success
          ? postSaleTurnClassification.data.automation_candidate
          : false,
        intent: postSaleTurnClassification.success ? postSaleTurnClassification.data.intent : null,
        minimumConfidence: AI_AUTOMATION_MIN_CONFIDENCE,
      })
      recoveredPostSaleClassification = postSaleTurnClassification
    }

    clearPositiveAdaptation = postSaleTurnDisposition === 'suppress_preserving_context'
      && pendingPostSaleContext.stage === 'awaiting_feedback'
      && isClearPositiveAdaptationReply(effectiveMessageText)
    if (clearPositiveAdaptation) postSaleTurnDisposition = 'handle_post_sale'

    if (postSaleTurnDisposition === 'suppress_preserving_context') {
      await setCurrentConversationState('ai_session', AI_SESSION_MS, mergeMetadata(baseMetadata, {
        reason: 'post_sale_message_suppressed_without_clear_intent',
        postSaleContext: pendingPostSaleContext as unknown as Json,
        ...buildDecisionMetadata({
          intent: postSaleTurnClassification?.success ? postSaleTurnClassification.data.intent : null,
          confidence: postSaleTurnClassification?.success ? postSaleTurnClassification.data.confidence : null,
          action: 'suppress_reply',
          outboundType: null,
        }),
      }))
      return withAiDiagnostics(await ignoreInbound(inbound.id, {
        stage: 'post_sale_interleaving',
        reason: 'unclear_intent_preserved_pending_post_sale',
        route: 'post_sale_context',
        intent: postSaleTurnClassification?.success ? postSaleTurnClassification.data.intent : null,
        action: 'suppress_reply',
      }))
    }
  }

  if (redesignPoliciesEnabled && pendingPostSaleContext && contextualPostSaleSignal) {
    const isAdjustment = contextualPostSaleSignal === 'frame_adjustment'
    const action = isAdjustment ? 'human_handoff' as const : 'conservative_fallback' as const
    const replyInput = {
      action, intent: 'complaint_or_adaptation' as const,
      userMessages: [{ kind: 'text', text: effectiveMessageText }],
      conversationHistory: aiReplyContext.conversationHistory,
      storeName: storeProfile.name,
      facts: {
        frameAdjustment: isAdjustment, postSaleGreeting: !isAdjustment,
        postSaleStage: pendingPostSaleContext.stage ?? 'awaiting_feedback',
        mustIdentifyIara: isAdjustment, mustMentionHumanHandoff: isAdjustment,
      },
    }
    const reply = await generateWhatsAppRedesignReply(replyInput)
    await recordAiResult('redesign_reply_generation', reply)
    const rendered = resolveStoreOnePilotReplyText({
      action, replyInput, messageType: isAdjustment ? 'human_handoff' : 'ai_greeting',
    }, reply)
    if (!rendered.shouldSend) return withAiDiagnostics(await ignoreInbound(inbound.id, {
      stage: 'post_sale_reply_validation', reason: rendered.reason || 'unsafe_generation',
      route: 'post_sale_context', action: 'suppress_reply',
    }))
    const response = await createOutbound(channel, inbound.id, normalizedPhone, rendered.text,
      isAdjustment ? 'human_handoff' : 'ai_greeting', buildWhatsAppCanonicalPayload({
        intent: 'post_sale_positive', action, outboundType: isAdjustment ? 'human_handoff' : 'ai_greeting',
        canonicalReply: rendered.text, facts: { frameAdjustment: isAdjustment },
      }), inbound.id)
    if (response.shouldReply) {
      await consumeForceAiOverrideIfNeeded()
      await setCurrentConversationState(isAdjustment ? 'awaiting_human' : 'ai_session',
        isAdjustment ? AWAITING_HUMAN_CONTEXT_MS : AI_SESSION_MS,
        appendAiSessionMessage(mergeMetadata(baseMetadata, {
          postSaleContext: (isAdjustment
            ? transitionPostSaleContextAfterTurn(pendingPostSaleContext, 'post_sale_handoff')
            : pendingPostSaleContext) as unknown as Json,
          ...(isAdjustment ? { handoff_internal_note: 'Cliente relata boa adaptacao e solicita ajuste da armacao.' } : {}),
        }), 'assistant', rendered.text))
      if (isAdjustment) await recordPostSaleInteractionIfPossible({ channel,
        postSaleContext: pendingPostSaleContext,
        summary: 'Cliente relata boa adaptacao e solicita ajuste simples da armacao; handoff para ajuste, sem reclamacao visual.', dedupe: true })
    }
    return withAiDiagnostics(response)
  }

  const storeOnePostSaleAction = redesignPoliciesEnabled
    ? getPostSaleForcedToolCall({
      context: pendingPostSaleContext,
      disposition: postSaleTurnDisposition,
      intent: feedbackContinuation === 'positive' || clearPositiveAdaptation
        ? 'post_sale_positive'
        : postSaleTurnClassification?.success ? postSaleTurnClassification.data.intent : null,
      explicitRating: explicitPostSaleRating,
    })
    : null
  if (redesignPoliciesEnabled && pendingPostSaleContext) {
    logRoute('post_sale_disposition', {
      postSaleStage: pendingPostSaleContext.stage ?? null,
      disposition: postSaleTurnDisposition,
      forcedAction: storeOnePostSaleAction?.name ?? null,
    })
  }
  if (storeOnePostSaleAction && pendingPostSaleContext?.postSalesId) {
    const isRatingRequest = storeOnePostSaleAction.name === 'request_post_sale_rating'
    const rating = isRatingRequest ? null : storeOnePostSaleAction.rating
    const mustIdentifyIara = needsPostSaleIaraIntroduction(aiReplyContext.conversationHistory || [])
    const fixedRatingPrompt = clearPositiveAdaptation && isRatingRequest
    let replyText = fixedRatingPrompt ? postSaleRatingPromptText() : ''
    if (!fixedRatingPrompt) {
      const reply = await writeWhatsAppPostSaleActionReply({
        mustIdentifyIara,
        action: isRatingRequest ? 'request_rating' : 'confirm_rating',
        rating,
        messageText: effectiveMessageText || '',
        storeName: storeProfile.name,
      })
      await recordAiResult('tool_agent_reply', reply)
      if (!reply.success) {
        logRoute('post_sale_action_suppressed', { reason: 'ai_generation_failed', action: storeOnePostSaleAction.name })
        return withAiDiagnostics(await ignoreInbound(inbound.id, {
          stage: 'post_sale_reply_validation', reason: 'ai_generation_failed',
          route: 'post_sale_context', intent: 'post_sale_positive', action: 'suppress_reply',
        }))
      }
      replyText = reply.data.reply_text
    }
    const validation = validatePostSaleActionReply({
      text: replyText,
      mustIdentifyIara: fixedRatingPrompt ? false : mustIdentifyIara,
      action: isRatingRequest ? 'request_rating' : 'confirm_rating',
      rating,
    })
    if (!validation.valid) {
      logRoute('post_sale_action_suppressed', { reason: validation.reason, action: storeOnePostSaleAction.name })
      return withAiDiagnostics(await ignoreInbound(inbound.id, {
        stage: 'post_sale_reply_validation',
        reason: validation.reason,
        route: 'post_sale_context',
        intent: 'post_sale_positive',
        action: 'suppress_reply',
      }))
    }

    await consumeForceAiOverrideIfNeeded()
    if (!isRatingRequest && rating) {
      await concludePostSaleFromWhatsApp({
        tenantId: channel.tenant_id,
        storeId: channel.store_id,
        postSalesId: pendingPostSaleContext.postSalesId,
        rating,
      })
    }

    const outboundType = isRatingRequest ? 'post_sale_rating_prompt' : 'post_sale_rating_received'
    const action = isRatingRequest ? 'post_sale_request_rating' : 'post_sale_rating_received'
    const nextContext = transitionPostSaleContextAfterTurn(
      pendingPostSaleContext, isRatingRequest ? 'rating_requested' : 'rating_recorded'
    )
    const payload = buildWhatsAppCanonicalPayload({
      intent: 'post_sale_positive',
      action,
      outboundType,
      canonicalReply: replyText,
      facts: {
        postSalesId: pendingPostSaleContext.postSalesId,
        serviceOrderId: pendingPostSaleContext.serviceOrderId ?? null,
        customerId: pendingPostSaleContext.customerId ?? null,
        rating,
      },
    })
    logRoute('post_sale_action_accepted', {
      postSaleStage: pendingPostSaleContext.stage ?? null,
      action: storeOnePostSaleAction.name,
    })
    const response = await createOutbound(
      channel, inbound.id, normalizedPhone, replyText, outboundType, {
        ...payload,
        automationTrace: {
          route: 'redesign_post_sale_action', postSaleStage: pendingPostSaleContext.stage ?? null,
          forcedAction: storeOnePostSaleAction.name, replyWriter: 'specialized_writer',
          semanticValidation: 'accepted',
        },
      }, inbound.id
    )
    if (response.shouldReply) {
      await setCurrentConversationState(
        isRatingRequest ? 'ai_session' : 'silent',
        isRatingRequest ? AI_SESSION_MS : AFTER_STATUS_SILENCE_MS,
        appendAiSessionMessage(mergeMetadata(baseMetadata, {
          reason: isRatingRequest ? 'post_sale_rating_requested' : 'post_sale_rating_received',
          postSaleContext: nextContext as unknown as Json,
          ...buildDecisionMetadata({
            intent: 'post_sale_positive',
            confidence: postSaleTurnClassification?.success ? postSaleTurnClassification.data.confidence : null,
            action,
            outboundType,
          }),
        }), 'assistant', replyText)
      )
      if (isRatingRequest) {
        await recordPostSaleInteractionIfPossible({
          channel,
          postSaleContext: pendingPostSaleContext,
          summary: 'Cliente respondeu positivamente ao acompanhamento automatico e recebeu pedido de nota.',
          dedupe: true,
        })
      }
    }
    return withAiDiagnostics(response)
  }

  // Full routing may delegate to the approved domain actions above, but never
  // lets an unavailable decision enter the legacy menu or unrestricted tools.
  if (fullRedesignEnabled) {
    return withAiDiagnostics(await ignoreInbound(inbound.id, {
      stage: 'redesign_decision', reason: 'redesign_domain_action_unavailable',
      route: redesignRoute, action: 'suppress_reply',
    }))
  }

  // Assuntos fora do piloto de OS preservam o agente atual.
  if (toolAgentEnabled) {
    const toolPostSaleContext = channel.store_id === 1
      ? postSaleTurnDisposition === 'handle_post_sale' ? pendingPostSaleContext : null
      : activePostSaleContext
    const toolAgent = await runWhatsAppToolAgent({
      assistant: {
        messageText: effectiveMessageText || '',
        conversationHistory: redesignConversationHistory.length > 0
          ? redesignConversationHistory
          : aiReplyContext.conversationHistory,
        recentContext,
        storeName: storeProfile.name,
        basePrompt: automationSettings?.ai_responder?.prompt || null,
        pendingPostSale: toolPostSaleContext?.postSalesId
          ? { postSalesId: toolPostSaleContext.postSalesId, stage: toolPostSaleContext.stage }
          : null,
        pendingHumanHandoff: state?.state === 'awaiting_human',
      },
      executeTool: async (call: WhatsAppToolCall): Promise<WhatsAppToolResult> => {
        if (call.name === 'lookup_open_orders' || call.name === 'lookup_open_orders_by_identifier') {
          return executeOrderLookup(call)
        }

        if (call.name === 'lookup_open_installments') {
          const installments = await findOpenInstallmentsByPhone(channel.store_id, normalizedPhone)
          return {
            tool: call.name,
            ok: true,
            data: {
              installments: installments.slice(0, 6).map((installment: PaymentInstallmentMatch) => ({
                dueDate: installment.due_date || null,
                amount: installment.amount || null,
                customerName: installment.customer_name || null,
              })),
            },
          }
        }

        if (call.name === 'lookup_open_installments_by_identifier') {
          const result = await findOpenInstallmentsByIdentifier(channel.store_id, effectiveMessageText || undefined)
          if (!result) return { tool: call.name, ok: false, data: { code: 'installments_not_found_for_identifier' } }

          return {
            tool: call.name,
            ok: true,
            data: {
              installments: result.installments.slice(0, 6).map((installment: PaymentInstallmentMatch) => ({
                dueDate: installment.due_date || null,
                amount: installment.amount || null,
                customerName: installment.customer_name || result.customer.full_name,
              })),
            },
          }
        }

        if (call.name === 'lookup_store_information') {
          return {
            tool: call.name,
            ok: true,
            data: {
              hours: buildStoreHoursText(storeProfile),
              address: buildStoreLocationReply(storeProfile),
            },
          }
        }

        if (call.name === 'get_post_sale_status') {
          return {
            tool: call.name,
            ok: Boolean(toolPostSaleContext?.postSalesId),
            data: toolPostSaleContext?.postSalesId
              ? { status: toolPostSaleContext.stage || 'unknown', awaitingRating: toolPostSaleContext.stage === 'awaiting_rating' }
              : { code: 'no_active_post_sale' },
          }
        }

        if (call.name === 'request_post_sale_rating') {
          if (channel.store_id === 1) {
            return { tool: call.name, ok: false, data: { code: 'post_sale_action_requires_confirmed_turn' } }
          }
          if (!toolPostSaleContext?.postSalesId || toolPostSaleContext.stage !== 'awaiting_feedback') {
            return { tool: call.name, ok: false, data: { code: 'no_feedback_pending' } }
          }
          await recordPostSaleInteractionIfPossible({
            channel,
            postSaleContext: toolPostSaleContext,
            summary: 'Cliente respondeu positivamente ao acompanhamento automatico e recebeu pedido de nota.',
            dedupe: true,
          })
          return {
            tool: call.name,
            ok: true,
            data: { awaitingRating: true, ratingQuestion: postSaleRatingPromptText() },
          }
        }

        if (call.name === 'record_post_sale_rating') {
          if (channel.store_id === 1) {
            return { tool: call.name, ok: false, data: { code: 'post_sale_action_requires_confirmed_turn' } }
          }
          if (!toolPostSaleContext?.postSalesId || toolPostSaleContext.stage !== 'awaiting_rating' || !call.rating) {
            return { tool: call.name, ok: false, data: { code: 'no_rating_pending' } }
          }
          await concludePostSaleFromWhatsApp({
            tenantId: channel.tenant_id,
            storeId: channel.store_id,
            postSalesId: toolPostSaleContext.postSalesId,
            rating: call.rating,
          })
          return { tool: call.name, ok: true, data: { rating: call.rating, recorded: true } }
        }

        if (call.name === 'handoff_human') {
          return { tool: call.name, ok: true, data: { handedOff: true } }
        }

        return { tool: call.name, ok: false, data: { code: 'tool_not_available' } }
      },
    })

    for (let index = 0; index < toolAgent.aiResults.length; index += 1) {
      await recordAiResult(toolAgent.aiResultTasks[index], toolAgent.aiResults[index])
    }

    if (channel.store_id === 1 && toolAgent.toolCalls.some((call) =>
      call.name === 'lookup_open_orders' || call.name === 'lookup_open_orders_by_identifier'
    )) {
      return withAiDiagnostics(await ignoreInbound(inbound.id, {
        stage: 'order_status', reason: 'order_lookup_without_redesign_decision',
        route: 'tool_agent', intent: 'order_status', action: 'suppress_reply',
      }))
    }

    if (channel.store_id === 1 && toolAgent.toolCalls.some((call) =>
      call.name === 'request_post_sale_rating' || call.name === 'record_post_sale_rating'
    )) {
      return withAiDiagnostics(await ignoreInbound(inbound.id, {
        stage: 'post_sale_action', reason: 'post_sale_action_without_confirmed_turn',
        route: 'tool_agent', intent: 'post_sale_positive', action: 'suppress_reply',
      }))
    }

    if (toolAgent.success && toolAgent.replyText) {
      await consumeForceAiOverrideIfNeeded()
      const handedOff = toolAgent.toolCalls.some((call) => call.name === 'handoff_human')
        && toolAgent.toolResults.some((result) => result.tool === 'handoff_human' && result.ok)
      const ratingRecorded = toolAgent.toolCalls.some((call) => call.name === 'record_post_sale_rating')
        && toolAgent.toolResults.some((result) => result.tool === 'record_post_sale_rating' && result.ok)
      const ratingRequested = toolAgent.toolCalls.some((call) => call.name === 'request_post_sale_rating')
        && toolAgent.toolResults.some((result) => result.tool === 'request_post_sale_rating' && result.ok)
      const ratingRecordCall = toolAgent.toolCalls.find((call) => call.name === 'record_post_sale_rating')
      const confirmedRating = ratingRecorded
        ? Number(ratingRecordCall?.rating ?? explicitPostSaleRating)
        : null
      let replyText = ratingRequested
        ? postSaleRatingPromptText()
        : confirmedRating && confirmedRating >= 1 && confirmedRating <= 5
          ? postSaleRatingThanksText(confirmedRating)
          : handedOff && channel.store_id !== 1
          ? iaraHandoffText(
            storeProfile.name,
            state?.state !== 'awaiting_human',
            detectWhatsAppConversationLanguage(effectiveMessageText, aiReplyContext.conversationHistory)
          )
          : toolAgent.replyText
      const nextPostSaleContext = channel.store_id === 1
        ? transitionPostSaleContextAfterTurn(
          activePostSaleContext,
          ratingRecorded
            ? 'rating_recorded'
            : ratingRequested
              ? 'rating_requested'
              : handedOff && postSaleTurnDisposition === 'handle_post_sale'
                ? 'post_sale_handoff'
                : 'preserve'
        )
        : ratingRecorded && toolPostSaleContext
          ? { ...toolPostSaleContext, stage: 'completed' }
          : ratingRequested && toolPostSaleContext
            ? { ...toolPostSaleContext, stage: 'awaiting_rating', ratingPromptCount: 1 }
            : toolPostSaleContext
      const semantics = resolveToolAgentReplySemantics({
        handedOff,
        orderStatusAction: null,
        ratingRecorded,
        ratingRequested,
      })
      const nextState: ConversationState = semantics.state
      const timeout = handedOff
        ? AWAITING_HUMAN_CONTEXT_MS
        : semantics.state === 'waiting_identifier' ? IDENTIFIER_WAIT_MS : AI_SESSION_MS
      const decisionMetadata = mergeMetadata(baseMetadata, {
        reason: semantics.reason,
        postSaleContext: nextPostSaleContext as unknown as Json,
        aiToolCalls: toolAgent.toolCalls as unknown as Json,
        aiToolResults: toolAgent.toolResults as unknown as Json,
        ...buildDecisionMetadata({
          intent: semantics.intent,
          confidence: null,
          action: semantics.action,
          outboundType: semantics.outboundType,
        }),
      })
      let outboundPayload: ConversationMetadataRecord = {
        ...buildWhatsAppCanonicalPayload({
          intent: semantics.intent,
          action: semantics.action,
          outboundType: semantics.outboundType,
          canonicalReply: replyText,
          facts: {
            usedTools: toolAgent.toolCalls.map((call) => call.name).join(','),
            ratingRecorded,
          },
        }),
        aiToolCalls: toolAgent.toolCalls as unknown as Json,
        aiToolResults: toolAgent.toolResults as unknown as Json,
      }

      if (channel.store_id === 1 && handedOff) {
        const rendered = await maybeHumanizeOutboundFromCanonical(
          outboundPayload,
          replyText,
          storeProfile.name,
          aiReplyContext,
          true,
          true
        )
        if (rendered.aiResult) await recordAiResult('reply_humanization', rendered.aiResult)
        if (!rendered.shouldSend) {
          await setCurrentAutomatedHandoff(mergeMetadata(decisionMetadata, {
            reason: 'order_handoff_reply_rejected',
            ...buildDecisionMetadata({ intent: 'order_status', action: 'silent_handoff', outboundType: null }),
          }))
          return withAiDiagnostics(await ignoreInbound(inbound.id))
        }
        replyText = rendered.text
        outboundPayload = rendered.payload
      }

      const metadata = appendAiSessionMessage(decisionMetadata, 'assistant', replyText)
      // Handoff is an operational transfer, independent of whether its customer
      // acknowledgement can be sent. Other pilot states are written only after
      // the outbound has been accepted, so a failed generation cannot leave a
      // phantom pending question in conversation state.
      if (channel.store_id !== 1 || handedOff) {
        await setCurrentConversationState(nextState, timeout, metadata)
      }
      const response = await createOutbound(
        channel, inbound.id, normalizedPhone, replyText, semantics.outboundType, outboundPayload, inbound.id
      )
      if (channel.store_id === 1 && response.shouldReply && !handedOff) {
        await setCurrentConversationState(nextState, timeout, metadata)
      }
      return withAiDiagnostics(response)
    }
  }

  if (preAiRoute === 'retry_identifier_lookup' && !toolAgentEnabled) {
    const paymentLookup = await findOpenInstallmentsByIdentifier(channel.store_id, effectiveMessageText || undefined)
    if (paymentLookup) {
      await consumeForceAiOverrideIfNeeded()
      const text = formatPaymentFollowupText(paymentLookup.customer.full_name, paymentLookup.installments)
      await setCurrentAutomatedHandoff(mergeMetadata(baseMetadata, {
        selectedOption: 'ai_payment_identifier_resolved',
        aiConfidence: null,
        lastKnownCustomerId: paymentLookup.customer.id,
        ...buildPaymentInstallmentMetadata(paymentLookup.installments, normalizedPhone),
        ...buildDecisionMetadata({
          intent: 'payment_info',
          confidence: null,
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }))
      return createCurrentOutbound(text, 'human_handoff', {
        ...buildWhatsAppCanonicalPayload({
          intent: 'payment_info',
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
        }),
      })
    }

    const isDisambiguatingOpenOrders = toMetadataRecord(state?.metadata).reason === 'multiple_open_orders_identifier_requested'
    const result = channel.store_id === 1
      ? await findOpenOsBySenderIdentifier(channel.store_id, normalizedPhone, effectiveMessageText || undefined)
      : isDisambiguatingOpenOrders
        ? await findOpenOsByOrderNumberOnly(channel.store_id, effectiveMessageText || undefined)
        : await findOpenOsByIdentifier(channel.store_id, effectiveMessageText || undefined)
    if (result) {
      await consumeForceAiOverrideIfNeeded()
      return createStatusReply(channel, inbound.id, normalizedPhone, result.customer, result.serviceOrder, baseMetadata, null, finalWriterContext)
    }
  }

  if (preAiRoute === 'waiting_identifier_lookup' && !toolAgentEnabled) {
    const isDisambiguatingOpenOrders = toMetadataRecord(state?.metadata).reason === 'multiple_open_orders_identifier_requested'
    const paymentLookup = isDisambiguatingOpenOrders
      ? null
      : await findOpenInstallmentsByIdentifier(channel.store_id, effectiveMessageText || undefined)
    if (paymentLookup) {
      await consumeForceAiOverrideIfNeeded()
      const text = formatPaymentFollowupText(paymentLookup.customer.full_name, paymentLookup.installments)
      await setCurrentAutomatedHandoff(mergeMetadata(baseMetadata, {
        selectedOption: 'ai_payment_identifier_resolved',
        aiConfidence: null,
        lastKnownCustomerId: paymentLookup.customer.id,
        ...buildPaymentInstallmentMetadata(paymentLookup.installments, normalizedPhone),
        ...buildDecisionMetadata({
          intent: 'payment_info',
          confidence: null,
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }))
      return createCurrentOutbound(text, 'human_handoff', {
        ...buildWhatsAppCanonicalPayload({
          intent: 'payment_info',
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
        }),
      })
    }

    const result = channel.store_id === 1
      ? await findOpenOsBySenderIdentifier(channel.store_id, normalizedPhone, effectiveMessageText || undefined)
      : isDisambiguatingOpenOrders
        ? await findOpenOsByOrderNumberOnly(channel.store_id, effectiveMessageText || undefined)
        : await findOpenOsByIdentifier(channel.store_id, effectiveMessageText || undefined)
    if (result) {
      await consumeForceAiOverrideIfNeeded()
      return createStatusReply(channel, inbound.id, normalizedPhone, result.customer, result.serviceOrder, baseMetadata, null, finalWriterContext)
    }

    return continueWithoutHoursOverride(async () => {
      await consumeForceAiOverrideIfNeeded()
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
        reason: 'identifier_not_found',
        ...buildDecisionMetadata({
          intent: 'order_status',
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }))
      if (channel.store_id === 1) return ignoreInbound(inbound.id)

      const text = notFoundHandoffText()
      const outboundPayload = {
        ...buildWhatsAppCanonicalPayload({
          intent: 'order_status',
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
        }),
      } satisfies ConversationMetadataRecord
      const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
      return createCurrentOutbound(maybeHumanized.text, 'human_handoff', maybeHumanized.payload)
    })
  }

  if (preAiRoute === 'explicit_status_option') {
    await consumeForceAiOverrideIfNeeded()
    return handleStatusByPhone(channel, inbound.id, normalizedPhone, baseMetadata, null, finalWriterContext)
  }

  const paymentReminderContext = readPaymentReminderContext(state?.metadata)
  const reminderFinancialHandoff = paymentReminderContext && (looksLikePixRequest(effectiveMessageText) || looksLikeAmountRequest(effectiveMessageText))
    ? paymentMatchedHandoffText(toolAgentEnabled ? {
      storeName: storeProfile.name,
      introduce: state?.state !== 'awaiting_human',
      language: detectWhatsAppConversationLanguage(effectiveMessageText, aiReplyContext.conversationHistory),
    } : undefined)
    : null

  if (reminderFinancialHandoff && paymentReminderContext) {
    await consumeForceAiOverrideIfNeeded()
    await setCurrentAutomatedHandoff(appendAiSessionMessage(mergeMetadata(baseMetadata, {
      reason: 'payment_context_handoff',
      lastKnownCustomerId: paymentReminderContext.customerId ?? null,
      ...buildPaymentInstallmentMetadataFromReminderContext(paymentReminderContext, normalizedPhone),
      ...buildDecisionMetadata({
        intent: 'payment_info',
        action: 'human_handoff',
        outboundType: 'human_handoff',
      }),
    }), 'assistant', reminderFinancialHandoff))
    return createCurrentOutbound(reminderFinancialHandoff, 'human_handoff', {
      ...buildWhatsAppCanonicalPayload({
        intent: 'payment_info',
        action: 'human_handoff',
        outboundType: 'human_handoff',
        canonicalReply: reminderFinancialHandoff,
      }),
      paymentReminderContext,
    })
  }

  if (postSaleContextWasRecovered && recoveredPostSaleContext && channel.store_id !== 1) {
    const recoveredRating = extractPostSaleRatingForStage(effectiveMessageText, recoveredPostSaleContext.stage)
    let shouldResumePostSale = Boolean(recoveredRating)

    if (!shouldResumePostSale) {
      recoveredPostSaleClassification = await classifyWhatsAppIntent({
        messageText: effectiveMessageText || '',
        channelLabel: channel.instance_key,
        storeName: storeProfile.name,
        conversationState: 'post_sale_memory',
        recentContext,
        conversationHistory,
        hasRecentAttachment: hasRecentAttachmentContext(state),
        hasOpenOrder: hasKnownOpenOrderContext(state),
        handoffActive: false,
      })
      await recordAiResult('intent_classification', recoveredPostSaleClassification)

      const recoveredIntent = recoveredPostSaleClassification.success
        ? recoveredPostSaleClassification.data.intent
        : null
      shouldResumePostSale = recoveredPostSaleClassification.success
        && recoveredPostSaleClassification.data.confidence >= AI_AUTOMATION_MIN_CONFIDENCE
        && (
          recoveredIntent === 'post_sale_positive'
          || recoveredIntent === 'complaint_or_adaptation'
          || recoveredIntent === 'human_agent_request'
        )
    }

    if (!shouldResumePostSale) {
      recoveredPostSaleContext = null
      recoveredPostSaleClassification = null
    }
  }

  const postSaleContext = activePostSaleContext
  const postSaleRatingOutcome = readPostSaleRatingOutcome(effectiveMessageText, postSaleContext)

  if (postSaleContext && !(channel.store_id === 1 && postSaleTurnDisposition === 'route_other_topic')) {
    if (postSaleRatingOutcome?.rating && postSaleContext.postSalesId) {
      if (channel.store_id === 1) {
        logRoute('post_sale_legacy_entry', { route: 'legacy_explicit', postSaleStage: postSaleContext.stage ?? null })
        return sendStoreOneRatingConfirmation({
          context: postSaleContext, rating: postSaleRatingOutcome.rating, source: 'legacy_explicit',
        })
      }
      await consumeForceAiOverrideIfNeeded()
      await concludePostSaleFromWhatsApp({
        tenantId: channel.tenant_id,
        storeId: channel.store_id,
        postSalesId: postSaleContext.postSalesId,
        rating: postSaleRatingOutcome.rating,
      })

      const text = postSaleRatingThanksText(postSaleRatingOutcome.rating)
      return createCurrentOutbound(text, 'post_sale_rating_received', {
        ...buildWhatsAppCanonicalPayload({
          intent: 'post_sale_positive',
          action: 'post_sale_rating_received',
          outboundType: 'post_sale_rating_received',
          canonicalReply: text,
          facts: {
            postSalesId: postSaleContext.postSalesId,
            serviceOrderId: postSaleContext.serviceOrderId ?? null,
            customerId: postSaleContext.customerId ?? null,
            rating: postSaleRatingOutcome.rating,
          },
        }),
      }, async (sentText) => {
        await setCurrentConversationState('silent', AFTER_STATUS_SILENCE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
          reason: 'post_sale_rating_received',
          postSaleContext: {
            ...postSaleContext,
            stage: 'completed',
          } as unknown as Json,
          ...buildDecisionMetadata({
            intent: 'post_sale_positive',
            confidence: null,
            action: 'post_sale_rating_received',
            outboundType: 'post_sale_rating_received',
          }),
        }), 'assistant', sentText))
      })
    }

    if (postSaleContext.stage === 'awaiting_rating' && postSaleContext.postSalesId) {
      const ratingResolution = await resolveWhatsAppPostSaleRating({
        messageText: effectiveMessageText || '',
        conversationHistory,
        storeName: storeProfile.name,
      })
      await recordAiResult('post_sale_rating_resolution', ratingResolution)

      if (ratingResolution.success) {
        logRoute('post_sale_legacy_resolution', {
          postSaleStage: postSaleContext.stage ?? null,
          resolvedAction: ratingResolution.data.action,
        })
        await consumeForceAiOverrideIfNeeded()

        if (ratingResolution.data.action === 'record_rating') {
          if (channel.store_id === 1) {
            return sendStoreOneRatingConfirmation({
              context: postSaleContext,
              rating: ratingResolution.data.rating,
              source: 'legacy_ai_resolution',
              suggestedReply: ratingResolution.data.reply_text,
            })
          }
          await concludePostSaleFromWhatsApp({
            tenantId: channel.tenant_id,
            storeId: channel.store_id,
            postSalesId: postSaleContext.postSalesId,
            rating: ratingResolution.data.rating,
          })

          const text = ratingResolution.data.reply_text
          return withAiDiagnostics(await createCurrentOutbound(text, 'post_sale_rating_received', {
            ...buildWhatsAppCanonicalPayload({
              intent: 'post_sale_positive',
              action: 'post_sale_rating_received_by_ai',
              outboundType: 'post_sale_rating_received',
              canonicalReply: text,
              facts: {
                postSalesId: postSaleContext.postSalesId,
                serviceOrderId: postSaleContext.serviceOrderId ?? null,
                customerId: postSaleContext.customerId ?? null,
                rating: ratingResolution.data.rating,
              },
            }),
          }, async (sentText) => {
            await setCurrentConversationState('silent', AFTER_STATUS_SILENCE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
              reason: 'post_sale_rating_received_by_ai',
              postSaleContext: {
                ...postSaleContext,
                stage: 'completed',
              } as unknown as Json,
              ...buildDecisionMetadata({
                intent: 'post_sale_positive',
                confidence: null,
                action: 'post_sale_rating_received_by_ai',
                outboundType: 'post_sale_rating_received',
              }),
            }), 'assistant', sentText))
          }))
        }

        if (ratingResolution.data.action === 'defer'
          || (channel.store_id === 1 && postSaleContext.stage === 'awaiting_rating'
            && ratingResolution.data.action === 'ask_rating')) {
          logRoute('post_sale_rating_preserved', {
            postSaleStage: postSaleContext.stage ?? null,
            resolvedAction: ratingResolution.data.action,
            reason: ratingResolution.data.action === 'defer' ? 'unrelated_or_social_turn' : 'rating_already_requested',
          })
          await setCurrentConversationState('ai_session', AI_SESSION_MS, mergeMetadata(baseMetadata, {
            reason: ratingResolution.data.action === 'defer'
              ? 'post_sale_rating_waiting_after_other_topic' : 'post_sale_rating_not_repeated',
            postSaleContext: postSaleContext as unknown as Json,
            ...buildDecisionMetadata({
              intent: 'post_sale_positive', confidence: null,
              action: 'suppress_reply', outboundType: null,
            }),
          }))
          return withAiDiagnostics(await ignoreInbound(inbound.id, {
            stage: 'post_sale_rating', reason: ratingResolution.data.action === 'defer'
              ? 'unrelated_or_social_turn' : 'rating_already_requested',
            route: 'legacy_ai_resolution', intent: 'post_sale_positive', action: 'suppress_reply',
          }))
        }

        if (ratingResolution.data.action === 'ask_rating') {
          const text = ratingResolution.data.reply_text
          await recordPostSaleInteractionIfPossible({
            channel,
            postSaleContext,
            summary: 'IA solicitou esclarecimento da nota de pos-venda.',
            dedupe: true,
          })
          await setCurrentConversationState('ai_session', AI_SESSION_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
            reason: 'post_sale_rating_clarification_requested_by_ai',
            postSaleContext: {
              ...postSaleContext,
              stage: 'awaiting_rating',
              ratingPromptCount: Math.max(1, Number(postSaleContext.ratingPromptCount || 0)) + 1,
            } as unknown as Json,
            ...buildDecisionMetadata({
              intent: 'post_sale_positive',
              confidence: null,
              action: 'post_sale_request_rating_clarification',
              outboundType: 'post_sale_rating_prompt',
            }),
          }), 'assistant', text))

          return withAiDiagnostics(await createCurrentOutbound(text, 'post_sale_rating_prompt', {
            ...buildWhatsAppCanonicalPayload({
              intent: 'post_sale_positive',
              action: 'post_sale_request_rating_clarification',
              outboundType: 'post_sale_rating_prompt',
              canonicalReply: text,
              facts: {
                postSalesId: postSaleContext.postSalesId,
                serviceOrderId: postSaleContext.serviceOrderId ?? null,
                customerId: postSaleContext.customerId ?? null,
              },
            }),
          }))
        }

        const text = ratingResolution.data.reply_text
        await recordPostSaleInteractionIfPossible({
          channel,
          postSaleContext,
          summary: 'IA encaminhou a resposta de pos-venda para atendimento humano.',
          dedupe: true,
        })
        await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
          reason: 'post_sale_rating_handoff_by_ai',
          handoff_internal_note: 'IA identificou que a resposta ao pedido de nota precisa de atendimento humano.',
          postSaleContext: {
            ...postSaleContext,
            stage: 'handoff',
          } as unknown as Json,
          ...buildDecisionMetadata({
            intent: 'human_agent_request',
            confidence: null,
            action: 'human_handoff',
            outboundType: 'human_handoff',
          }),
        }), 'assistant', text))

        return withAiDiagnostics(await createCurrentOutbound(text, 'human_handoff', {
          ...buildWhatsAppCanonicalPayload({
            intent: 'human_agent_request',
            action: 'post_sale_rating_handoff_by_ai',
            outboundType: 'human_handoff',
            canonicalReply: text,
          }),
        }))
      }

      if (channel.store_id === 1) return withAiDiagnostics(await ignoreInbound(inbound.id))

      const text = postSaleRatingPromptText()
      await recordPostSaleInteractionIfPossible({
        channel,
        postSaleContext,
        summary: 'IA indisponivel ao interpretar a nota; solicitado esclarecimento numerico.',
        dedupe: true,
      })
      await setCurrentConversationState('ai_session', AI_SESSION_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
        reason: 'post_sale_rating_clarification_fallback',
        postSaleContext: {
          ...postSaleContext,
          stage: 'awaiting_rating',
          ratingPromptCount: Math.max(1, Number(postSaleContext.ratingPromptCount || 0)) + 1,
        } as unknown as Json,
        ...buildDecisionMetadata({
          intent: 'post_sale_positive',
          confidence: null,
          action: 'post_sale_request_rating_clarification_fallback',
          outboundType: 'post_sale_rating_prompt',
        }),
      }), 'assistant', text))
      return withAiDiagnostics(await createCurrentOutbound(text, 'post_sale_rating_prompt', {
        ...buildWhatsAppCanonicalPayload({
          intent: 'post_sale_positive',
          action: 'post_sale_request_rating_clarification_fallback',
          outboundType: 'post_sale_rating_prompt',
          canonicalReply: text,
          facts: {
            postSalesId: postSaleContext.postSalesId,
            serviceOrderId: postSaleContext.serviceOrderId ?? null,
            customerId: postSaleContext.customerId ?? null,
          },
        }),
      }))
    }

    // Uma saudacao isolada nao e motivo para abandonar o pos-venda. Isso
    // acontece quando o cliente envia algo como "Boa tarde" e completa a
    // resposta alguns segundos depois. Mantemos o contexto para que a proxima
    // mensagem ainda possa disparar a pergunta da nota.
    if (postSaleContext.stage === 'awaiting_feedback' && looksLikeGenericGreeting(effectiveMessageText)) {
      await setCurrentConversationState('ai_session', AI_SESSION_MS, mergeMetadata(baseMetadata, {
        reason: 'post_sale_waiting_feedback_fragment',
        postSaleContext: {
          ...postSaleContext,
          stage: 'awaiting_feedback',
        } as unknown as Json,
        ...buildDecisionMetadata({
          intent: null,
          confidence: null,
          action: 'no_reply_waiting_post_sale_feedback',
          outboundType: null,
        }),
      }))
      return withAiDiagnostics(await ignoreInbound(inbound.id))
    }

    const postSaleClassification = recoveredPostSaleClassification ?? await classifyWhatsAppIntent({
      messageText: effectiveMessageText || '',
      channelLabel: channel.instance_key,
      storeName: storeProfile.name,
      conversationState: state?.state ?? null,
      recentContext,
      conversationHistory,
      hasRecentAttachment: hasRecentAttachmentContext(state),
      hasOpenOrder: hasKnownOpenOrderContext(state),
      handoffActive: false,
    })

    if (!recoveredPostSaleClassification) {
      await recordAiResult('intent_classification', postSaleClassification)
    }

    if (
      postSaleContext.stage === 'handoff'
      && postSaleClassification.success
      && (
        postSaleClassification.data.intent === 'complaint_or_adaptation'
        || postSaleClassification.data.intent === 'human_agent_request'
        || postSaleClassification.data.intent === 'post_sale_positive'
      )
    ) {
      await consumeForceAiOverrideIfNeeded()
      const text = postSaleClassification.data.intent === 'complaint_or_adaptation'
        ? postSaleComplaintHandoffText()
        : humanHandoffText()
      await recordPostSaleInteractionIfPossible({
        channel,
        postSaleContext,
        summary: 'Cliente retomou um pos-venda que ja estava em atendimento humano.',
        dedupe: true,
      })
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
        reason: 'post_sale_reopened_after_handoff',
        handoff_internal_note: 'Cliente voltou a falar sobre pos-venda que ja estava em atendimento humano.',
        postSaleContext: {
          ...postSaleContext,
          stage: 'handoff',
        } as unknown as Json,
        ...buildDecisionMetadata({
          intent: postSaleClassification.data.intent,
          confidence: postSaleClassification.data.confidence,
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }), 'assistant', text))

      return withAiDiagnostics(await createCurrentOutbound(text, 'human_handoff', {
        ...buildWhatsAppCanonicalPayload({
          intent: postSaleClassification.data.intent,
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
          facts: {
            postSalesId: postSaleContext.postSalesId ?? null,
            serviceOrderId: postSaleContext.serviceOrderId ?? null,
            customerId: postSaleContext.customerId ?? null,
          },
        }),
      }))
    }

    if (
      postSaleClassification.success
      && postSaleClassification.data.intent === 'complaint_or_adaptation'
    ) {
      await consumeForceAiOverrideIfNeeded()
      const text = postSaleComplaintHandoffText()
      await recordPostSaleInteractionIfPossible({
        channel,
        postSaleContext,
        summary: 'Cliente sinalizou reclamacao ou adaptacao ruim no pos-venda automatico.',
        dedupe: true,
      })
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
        reason: 'post_sale_complaint_handoff',
        handoff_internal_note: 'Cliente sinalizou reclamacao/adaptacao ruim no pos-venda automatico.',
        postSaleContext: {
          ...postSaleContext,
          stage: 'handoff',
        } as unknown as Json,
        ...buildDecisionMetadata({
          intent: postSaleClassification.data.intent,
          confidence: postSaleClassification.data.confidence,
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }), 'assistant', text))

      return withAiDiagnostics(await createCurrentOutbound(text, 'human_handoff', {
        ...buildWhatsAppCanonicalPayload({
          intent: postSaleClassification.data.intent,
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
          facts: {
            postSalesId: postSaleContext.postSalesId ?? null,
            serviceOrderId: postSaleContext.serviceOrderId ?? null,
            customerId: postSaleContext.customerId ?? null,
          },
        }),
      }))
    }

    if (
      postSaleClassification.success
      && postSaleClassification.data.intent === 'human_agent_request'
    ) {
      await consumeForceAiOverrideIfNeeded()
      const text = humanHandoffText()
      await recordPostSaleInteractionIfPossible({
        channel,
        postSaleContext,
        summary: 'Cliente pediu atendimento humano durante o pos-venda automatico.',
        dedupe: true,
      })
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
        reason: 'post_sale_requested_human',
        handoff_internal_note: 'Cliente pediu atendente humano durante o pos-venda automatico.',
        postSaleContext: {
          ...postSaleContext,
          stage: 'handoff',
        } as unknown as Json,
        ...buildDecisionMetadata({
          intent: postSaleClassification.data.intent,
          confidence: postSaleClassification.data.confidence,
          action: 'human_handoff',
          outboundType: 'human_handoff',
        }),
      }), 'assistant', text))

      return withAiDiagnostics(await createCurrentOutbound(text, 'human_handoff', {
        ...buildWhatsAppCanonicalPayload({
          intent: postSaleClassification.data.intent,
          action: 'human_handoff',
          outboundType: 'human_handoff',
          canonicalReply: text,
        }),
      }))
    }

    if (
      postSaleClassification.success
      && postSaleClassification.data.intent === 'post_sale_positive'
    ) {
      if (postSaleContext.stage === 'awaiting_feedback') {
        await consumeForceAiOverrideIfNeeded()
        const text = postSaleRatingPromptText()
        await recordPostSaleInteractionIfPossible({
          channel,
          postSaleContext,
          summary: 'Cliente respondeu positivamente ao acompanhamento automatico e recebeu pedido de nota.',
          dedupe: true,
        })
        await setCurrentConversationState('ai_session', AI_SESSION_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
          reason: 'post_sale_rating_requested',
          postSaleContext: {
            ...postSaleContext,
            stage: 'awaiting_rating',
            ratingPromptCount: 1,
          } as unknown as Json,
          ...buildDecisionMetadata({
            intent: postSaleClassification.data.intent,
            confidence: postSaleClassification.data.confidence,
            action: 'post_sale_request_rating',
            outboundType: 'post_sale_rating_prompt',
          }),
        }), 'assistant', text))

        return withAiDiagnostics(await createCurrentOutbound(text, 'post_sale_rating_prompt', {
          ...buildWhatsAppCanonicalPayload({
            intent: postSaleClassification.data.intent,
            action: 'post_sale_request_rating',
            outboundType: 'post_sale_rating_prompt',
            canonicalReply: text,
            facts: {
              postSalesId: postSaleContext.postSalesId ?? null,
              serviceOrderId: postSaleContext.serviceOrderId ?? null,
              customerId: postSaleContext.customerId ?? null,
            },
          }),
        }))
      }

      if (postSaleContext.stage === 'awaiting_rating') {
        await consumeForceAiOverrideIfNeeded()
        await recordPostSaleInteractionIfPossible({
          channel,
          postSaleContext,
          summary: 'Cliente respondeu ao pedido de nota sem informar uma nota numerica valida.',
          dedupe: true,
        })
        await setCurrentConversationState('ai_session', AI_SESSION_MS, mergeMetadata(baseMetadata, {
          reason: 'post_sale_waiting_numeric_rating',
          postSaleContext: {
            ...postSaleContext,
            stage: 'awaiting_rating',
            ratingPromptCount: Math.max(1, Number(postSaleContext.ratingPromptCount || 0)),
          } as unknown as Json,
          ...buildDecisionMetadata({
            intent: postSaleClassification.data.intent,
            confidence: postSaleClassification.data.confidence,
            action: 'no_reply',
            outboundType: null,
          }),
        }))
        return withAiDiagnostics(await ignoreInbound(inbound.id))
      }
    }

    await consumeForceAiOverrideIfNeeded()
    await recordPostSaleInteractionIfPossible({
      channel,
      postSaleContext,
      summary: 'Pos-venda automatico entrou em handoff silencioso por baixa confianca na classificacao.',
      dedupe: true,
    })
    await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
      reason: 'post_sale_low_confidence_handoff',
      handoff_internal_note: postSaleLowConfidenceHandoffNote(),
      postSaleContext: {
        ...postSaleContext,
        stage: 'handoff',
      } as unknown as Json,
      ...buildDecisionMetadata({
        intent: postSaleClassification.success ? postSaleClassification.data.intent : null,
        confidence: postSaleClassification.success ? postSaleClassification.data.confidence : null,
        action: 'silent_handoff',
        outboundType: null,
      }),
    }))
    return withAiDiagnostics(await ignoreInbound(inbound.id))
  }

  const genericPixReply = !paymentReminderContext && looksLikePixRequest(effectiveMessageText)
    ? buildGenericPixReply(storeProfile)
    : null

  if (genericPixReply) {
    await consumeForceAiOverrideIfNeeded()
    await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
      reason: 'pix_sent_handoff',
      handoff_internal_note: 'Chave Pix enviada automaticamente; conversa transferida para atendimento humano.',
      ...buildDecisionMetadata({
        intent: 'payment_info',
        action: 'payment_pix_info',
        outboundType: 'payment_pix_info',
      }),
    }), 'assistant', genericPixReply))
    return createCurrentOutbound(genericPixReply, 'payment_pix_info', {
      ...buildWhatsAppCanonicalPayload({
        intent: 'payment_info',
        action: 'payment_pix_info',
        outboundType: 'payment_pix_info',
        canonicalReply: genericPixReply,
      }),
    })
  }

  if (preAiRoute === 'ignore_silent') {
    return ignoreInbound(inbound.id)
  }

  if (canUseAiForFreeform(effectiveMessageText || undefined)) {
    const storeProfile = await loadStoreProfile(channel.store_id)
    const classification = postSaleTurnClassification ?? await classifyWhatsAppIntent({
      messageText: effectiveMessageText!,
      channelLabel: channel.instance_key,
      storeName: storeProfile.name,
      conversationState: state?.state ?? null,
      recentContext,
      conversationHistory,
      hasRecentAttachment: hasRecentAttachmentContext(state),
      hasOpenOrder: hasKnownOpenOrderContext(state),
      handoffActive: false,
    })

    // Log the AI classification
    if (!postSaleTurnClassification) await recordAiResult('intent_classification', classification)

    const storeHoursText = buildStoreHoursText(storeProfile)
    const storeLocationText = buildStoreLocationReply(storeProfile)
    const routedClassification = decidePostClassificationRoute({
        classificationSuccess: classification.success,
        confidence: classification.success ? classification.data.confidence : 0,
        automationCandidate: classification.success ? classification.data.automation_candidate : false,
        intent: classification.success ? classification.data.intent : null,
        minConfidence: AI_AUTOMATION_MIN_CONFIDENCE,
        hasStoreHoursText: Boolean(storeHoursText),
        hasStoreLocationText: Boolean(storeLocationText),
      })
    const evidenceGuardedClassification = channel.store_id === 1
      ? enforceWhatsAppIntentEvidence({
        route: routedClassification,
        intent: classification.success ? classification.data.intent : null,
        messageText: effectiveMessageText,
      }) as WhatsAppPostClassificationDecision
      : routedClassification
    const postClassificationRoute = applyForceAiPostClassificationRoute(
      evidenceGuardedClassification,
      classification.success ? classification.data : null,
      controlMode
    )

    if (classification.success && postClassificationRoute === 'silent_handoff') {
      await consumeForceAiOverrideIfNeeded()
      const paymentInstallmentMetadata = classification.data.intent === 'payment_info'
        ? buildPaymentInstallmentMetadata(
          await findOpenInstallmentsByPhone(channel.store_id, normalizedPhone),
          normalizedPhone
        )
        : {}
      await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
        selectedOption: 'ai_silent_handoff',
        aiConfidence: classification.data.confidence,
        ...paymentInstallmentMetadata,
        ...buildDecisionMetadata({
          intent: classification.data.intent,
          confidence: classification.data.confidence,
          action: 'silent_handoff',
          outboundType: null,
        }),
      }))

      return withAiDiagnostics(await ignoreInbound(inbound.id))
    }

    if (classification.success && postClassificationRoute !== 'fallback') {
      if (postClassificationRoute === 'post_sale_positive') {
        return withAiDiagnostics(await ignoreInbound(inbound.id))
      }

      if (postClassificationRoute === 'human_handoff') {
        await consumeForceAiOverrideIfNeeded()
        await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
          selectedOption: 'ai_human_handoff',
          aiConfidence: classification.data.confidence,
          ...buildDecisionMetadata({
            intent: classification.data.intent,
            confidence: classification.data.confidence,
            action: 'human_handoff',
            outboundType: 'human_handoff',
          }),
        }))
        const text = humanHandoffText()
        const outboundPayload = {
          ...buildAiPayload(classification.data),
          ...buildWhatsAppCanonicalPayload({
            intent: classification.data.intent,
            action: 'human_handoff',
            outboundType: 'human_handoff',
            canonicalReply: text,
          }),
        } satisfies ConversationMetadataRecord
        const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
        const aiResult = (maybeHumanized as any).aiResult
        if (aiResult) {
          await recordAiResult('reply_humanization', aiResult)
        }
        return withAiDiagnostics(await createCurrentOutbound(
          maybeHumanized.text,
          'human_handoff',
          maybeHumanized.payload
        ))
      }

      if (postClassificationRoute === 'pickup_or_scheduling') {
        await consumeForceAiOverrideIfNeeded()
        const customer = await findCustomerByPhone(channel.store_id, normalizedPhone)
        if (customer) {
          await upsertCustomerLink(channel, normalizedPhone, customer.id, 'phone_match', [customer.fone_movel, customer.phone])
          const serviceOrder = await findLatestOpenOs(channel.store_id, customer.id)
          if (serviceOrder) {
            const automationSettings = await loadStoreWhatsAppSettings(channel.store_id)
            const status = describeOpenOs(customer.full_name, serviceOrder, automationSettings?.os_on_demand?.templates)
            const lastOutbound = await findLastOutboundStatus(channel.id, normalizedPhone)

            if (shouldSilenceRepeatedStatus(lastOutbound, status.statusCode)) {
              // FOLLOW-UP question: It's a handoff!
              const text = 'Vou acionar a equipe para verificar a sua retirada/agendamento no detalhe. Um momento.'
              await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
                selectedOption: 'ai_specific_handoff',
                aiConfidence: classification.data.confidence,
                ...buildDecisionMetadata({
                  intent: classification.data.intent,
                  confidence: classification.data.confidence,
                  action: 'human_handoff',
                  outboundType: 'human_handoff',
                }),
              }))
              const outboundPayload = {
                ...buildAiPayload(classification.data),
                ...buildWhatsAppCanonicalPayload({
                  intent: classification.data.intent,
                  action: 'human_handoff',
                  outboundType: 'human_handoff',
                  canonicalReply: text,
                }),
              } satisfies ConversationMetadataRecord
              const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
              const aiResult = (maybeHumanized as any).aiResult
              if (aiResult) {
                await recordAiResult('reply_humanization', aiResult)
              }
              return withAiDiagnostics(await createCurrentOutbound(
                maybeHumanized.text,
                'human_handoff',
                maybeHumanized.payload
              ))
            } else {
              // New status update for pickup
              const storeHoursAppend = storeHoursText ? ` Nosso horário de atendimento é ${storeHoursText}.` : ''
              const finalCanonicalReply = `${status.replyText}${storeHoursAppend}`
              
              const outboundPayload = {
                statusCode: status.statusCode,
                ...buildAiPayload(classification.data),
                ...buildWhatsAppCanonicalPayload({
                  intent: 'pickup_or_scheduling',
                  action: 'auto_reply',
                  outboundType: 'os_status',
                  canonicalReply: finalCanonicalReply,
                  facts: {
                    statusCode: status.statusCode,
                    serviceOrderId: serviceOrder.id,
                    customerId: customer.id,
                  },
                }),
              } satisfies ConversationMetadataRecord

              return withAiDiagnostics(await createCurrentOutbound(finalCanonicalReply, 'os_status', outboundPayload, async (sentText) => {
                await setCurrentConversationState('silent', AFTER_STATUS_SILENCE_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
                  reason: 'status_sent_pickup',
                  lastKnownCustomerId: customer.id,
                  lastKnownServiceOrderId: serviceOrder.id,
                  serviceOrderId: serviceOrder.id,
                  statusCode: status.statusCode,
                  ...buildDecisionMetadata({
                    intent: 'pickup_or_scheduling',
                    confidence: classification.data.confidence,
                    action: 'auto_reply',
                    outboundType: 'os_status',
                  }),
                }), 'assistant', sentText))
              }))
            }
          }
        }

        // Se não achou OS, handoff
        const text = 'Vou acionar a equipe para verificar a sua retirada/agendamento. Um momento.'
        await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
          selectedOption: 'ai_specific_handoff',
          aiConfidence: classification.data.confidence,
          ...buildDecisionMetadata({
            intent: classification.data.intent,
            confidence: classification.data.confidence,
            action: 'human_handoff',
            outboundType: 'human_handoff',
          }),
        }))
        const outboundPayload = {
          ...buildAiPayload(classification.data),
          ...buildWhatsAppCanonicalPayload({
            intent: classification.data.intent,
            action: 'human_handoff',
            outboundType: 'human_handoff',
            canonicalReply: text,
          }),
        } satisfies ConversationMetadataRecord
        const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
        const aiResult = (maybeHumanized as any).aiResult
        if (aiResult) {
          await recordAiResult('reply_humanization', aiResult)
        }
        return withAiDiagnostics(await createCurrentOutbound(
          maybeHumanized.text,
          'human_handoff',
          maybeHumanized.payload
        ))
      }

      if (postClassificationRoute === 'budget_request' || postClassificationRoute === 'complaint_or_adaptation') {
        await consumeForceAiOverrideIfNeeded()
        const textMap: Record<string, string> = {
          budget_request: 'Vou chamar um consultor para te ajudar com esse orçamento agora mesmo!',
          complaint_or_adaptation: 'Entendi a situação. Vou chamar um especialista da nossa equipe para dar prioridade ao seu caso.',
        }
        const text = textMap[postClassificationRoute] || humanHandoffText()
        await setCurrentConversationState('human_pause', HUMAN_HANDOFF_PAUSE_MS, mergeMetadata(baseMetadata, {
          selectedOption: 'ai_specific_handoff',
          aiConfidence: classification.data.confidence,
          ...buildDecisionMetadata({
            intent: classification.data.intent,
            confidence: classification.data.confidence,
            action: 'human_handoff',
            outboundType: 'human_handoff',
          }),
        }))
        const outboundPayload = {
          ...buildAiPayload(classification.data),
          ...buildWhatsAppCanonicalPayload({
            intent: classification.data.intent,
            action: 'human_handoff',
            outboundType: 'human_handoff',
            canonicalReply: text,
          }),
        } satisfies ConversationMetadataRecord
        const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
        const aiResult = (maybeHumanized as any).aiResult
        if (aiResult) {
          await recordAiResult('reply_humanization', aiResult)
        }
        return withAiDiagnostics(await createCurrentOutbound(
          maybeHumanized.text,
          'human_handoff',
          maybeHumanized.payload
        ))
      }

      if (postClassificationRoute === 'payment_info') {
        const installments = await findOpenInstallmentsByPhone(channel.store_id, normalizedPhone)
        if (installments && installments.length > 0) {
          await consumeForceAiOverrideIfNeeded()
          const paymentInstallmentMetadata = buildPaymentInstallmentMetadata(installments, normalizedPhone)
          const text = paymentMatchedHandoffText(toolAgentEnabled ? {
            storeName: storeProfile.name,
            introduce: state?.state !== 'awaiting_human',
            language: detectWhatsAppConversationLanguage(effectiveMessageText, aiReplyContext.conversationHistory),
          } : undefined)
          await setCurrentAutomatedHandoff(mergeMetadata(baseMetadata, {
            reason: 'payment_match_handoff',
            selectedOption: 'ai_specific_handoff',
            aiConfidence: classification.data.confidence,
            ...paymentInstallmentMetadata,
            ...buildDecisionMetadata({
              intent: classification.data.intent,
              confidence: classification.data.confidence,
              action: 'human_handoff',
              outboundType: 'human_handoff',
            }),
          }))
          const outboundPayload = {
            ...buildAiPayload(classification.data),
            ...buildWhatsAppCanonicalPayload({
              intent: classification.data.intent,
              action: 'human_handoff',
              outboundType: 'human_handoff',
              canonicalReply: text,
            }),
          } satisfies ConversationMetadataRecord

          const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
          const aiResult = (maybeHumanized as any).aiResult
          if (aiResult) {
            await recordAiResult('reply_humanization', aiResult)
          }
          return withAiDiagnostics(await createCurrentOutbound(
            maybeHumanized.text,
            'human_handoff',
            maybeHumanized.payload
          ))
        }
      }

      if (postClassificationRoute === 'payment_info') {
        await consumeForceAiOverrideIfNeeded()
        const installments = await findOpenInstallmentsByPhone(channel.store_id, normalizedPhone)
        const paymentInstallmentMetadata = buildPaymentInstallmentMetadata(installments, normalizedPhone)
        let text = ''
        if (installments && installments.length > 0) {
          const first = installments[0]
          // Format date from YYYY-MM-DD
          let dataFormatada = first.due_date
          if (dataFormatada) {
            const [y, m, d] = dataFormatada.split('T')[0].split('-')
            dataFormatada = `${d}/${m}/${y}`
          }
          text = `Achei um cadastro em aberto referente a uma compra que vence/venceu no dia ${dataFormatada}. É sobre essa compra que você quer falar? Por questões de segurança, poderia me confirmar o nome completo do titular ou o CPF?`
        } else {
          text = `Não consegui localizar nenhuma fatura em aberto cadastrada direto no seu número. Você poderia me informar o nome de quem fez a compra ou o CPF?`
        }

        await setCurrentConversationState('waiting_identifier', IDENTIFIER_WAIT_MS, mergeMetadata(baseMetadata, {
          reason: 'payment_identifier_requested',
          selectedOption: 'ai_specific_handoff',
          aiConfidence: classification.data.confidence,
          ...paymentInstallmentMetadata,
          ...buildDecisionMetadata({
            intent: classification.data.intent,
            confidence: classification.data.confidence,
            action: 'request_identifier',
            outboundType: 'payment_identifier_prompt',
          }),
        }))

        const outboundPayload = {
          ...buildAiPayload(classification.data),
          ...buildWhatsAppCanonicalPayload({
            intent: classification.data.intent,
            action: 'request_identifier',
            outboundType: 'payment_identifier_prompt',
            canonicalReply: text,
          }),
        } satisfies ConversationMetadataRecord

        const maybeHumanized = await maybeHumanizeOutboundFromCanonical(outboundPayload, text, storeProfile.name, aiReplyContext)
        const aiResult = (maybeHumanized as any).aiResult
        if (aiResult) {
          await recordAiResult('reply_humanization', aiResult)
        }
        return withAiDiagnostics(await createCurrentOutbound(
          maybeHumanized.text,
          'payment_identifier_prompt',
          maybeHumanized.payload
        ))
      }

      if (postClassificationRoute === 'order_status') {
        await consumeForceAiOverrideIfNeeded()
        const customerByPhone = await findCustomerByPhone(channel.store_id, normalizedPhone)
        const serviceOrderByPhone = customerByPhone
          ? await findLatestOpenOs(channel.store_id, customerByPhone.id)
          : null

        if (channel.store_id !== 1
          && shouldRequestThirdPartyIdentifier(classification.data, customerByPhone, serviceOrderByPhone)) {
          const text = thirdPartyIdentifierPromptText()
          await setCurrentConversationState('waiting_identifier', IDENTIFIER_WAIT_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
            reason: 'third_party_identifier_requested',
            aiConfidence: classification.data.confidence,
            ...buildAiPayload(classification.data),
            ...buildDecisionMetadata({
              intent: classification.data.intent,
              confidence: classification.data.confidence,
              action: 'request_identifier',
              outboundType: 'identifier_prompt',
            }),
          }), 'assistant', text))

          return withAiDiagnostics(await createCurrentOutbound(text, 'identifier_prompt', {
            ...buildAiPayload(classification.data),
            ...buildWhatsAppCanonicalPayload({
              intent: classification.data.intent,
              action: 'request_identifier',
              outboundType: 'identifier_prompt',
              canonicalReply: text,
              facts: {
                referencedName: getReferencedOrderStatusName(classification.data),
              },
            }),
          }))
        }

        return withAiDiagnostics(await handleStatusByPhone(
          channel,
          inbound.id,
          normalizedPhone,
          baseMetadata,
          classification.data.confidence,
          finalWriterContext
        ))
      }

      if (postClassificationRoute === 'store_hours') {
        const text = storeHoursText
        if (text) {
          await consumeForceAiOverrideIfNeeded()
          const outboundPayload = {
            ...buildAiPayload(classification.data),
            ...buildWhatsAppCanonicalPayload({
              intent: classification.data.intent,
              action: 'auto_reply',
              outboundType: 'store_hours',
              canonicalReply: text,
              facts: {
                storeName: storeProfile.name,
              },
            }),
          } satisfies ConversationMetadataRecord
          return withAiDiagnostics(await createCurrentOutbound(text, 'store_hours', outboundPayload, async (sentText) => {
            await setCurrentConversationState('silent', AFTER_STATUS_SILENCE_MS, appendAiSessionMessage(
              mergeMetadata(
                mergeMetadata(baseMetadata, toMetadataRecord(buildAiStateMetadata('store_hours_sent', classification.data))),
                buildDecisionMetadata({
                  intent: classification.data.intent,
                  confidence: classification.data.confidence,
                  action: 'auto_reply',
                  outboundType: 'store_hours',
                })
              ),
              'assistant',
              sentText
            ))
          }))
        }
      }

      if (postClassificationRoute === 'store_location') {
        const text = storeLocationText
        if (text) {
          await consumeForceAiOverrideIfNeeded()
          const outboundPayload = {
            ...buildAiPayload(classification.data),
            ...buildWhatsAppCanonicalPayload({
              intent: classification.data.intent,
              action: 'auto_reply',
              outboundType: 'store_location',
              canonicalReply: text,
              facts: {
                storeName: storeProfile.name,
              },
            }),
          } satisfies ConversationMetadataRecord
          return withAiDiagnostics(await createCurrentOutbound(text, 'store_location', outboundPayload, async (sentText) => {
            await setCurrentConversationState('silent', AFTER_STATUS_SILENCE_MS, appendAiSessionMessage(
              mergeMetadata(
                mergeMetadata(baseMetadata, toMetadataRecord(buildAiStateMetadata('store_location_sent', classification.data))),
                buildDecisionMetadata({
                  intent: classification.data.intent,
                  confidence: classification.data.confidence,
                  action: 'auto_reply',
                  outboundType: 'store_location',
                })
              ),
              'assistant',
              sentText
            ))
          }))
        }
      }
    }

    if (isWhatsAppAiResponderEnabled(automationSettings)) {
      if (channel.store_id === 1) return withAiDiagnostics(await ignoreInbound(inbound.id))

      const isGreeting = looksLikeGenericGreeting(effectiveMessageText)
      return continueWithoutHoursOverride(async () => {
        let text = isGreeting ? aiGreetingText() : aiClarificationText()
        const fallbackReply = await generateWhatsAppFallbackReply({
          userMessageText: effectiveMessageText || '',
          conversationHistory: aiReplyContext.conversationHistory,
          storeName: storeProfile.name,
        })
        await recordAiResult('fallback_reply', fallbackReply)
        if (fallbackReply.success) text = fallbackReply.data.reply_text

        await consumeForceAiOverrideIfNeeded()
        await setCurrentConversationState('ai_session', AI_SESSION_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
          ...(classification.success ? buildAiPayload(classification.data) : {}),
          ...buildDecisionMetadata({
            intent: classification.success ? classification.data.intent : null,
            confidence: classification.success ? classification.data.confidence : null,
            action: isGreeting ? 'ai_greeting' : 'ai_clarification',
            outboundType: isGreeting ? 'ai_greeting' : 'ai_clarification',
          }),
        }), 'assistant', text))
        return withAiDiagnostics(await createCurrentOutbound(text, isGreeting ? 'ai_greeting' : 'ai_clarification', {
          ...(classification.success ? buildAiPayload(classification.data) : {}),
          ...buildWhatsAppCanonicalPayload({
            intent: classification.success ? classification.data.intent : null,
            action: isGreeting ? 'ai_greeting' : 'ai_clarification',
            outboundType: isGreeting ? 'ai_greeting' : 'ai_clarification',
            canonicalReply: text,
          }),
        }))
      })
    }
  }

  if (state?.state === 'waiting_menu') {
    return ignoreInbound(inbound.id)
  }

  if (!isWhatsAppAiResponderEnabled(automationSettings) && looksLikeOrderStatusQuestion(effectiveMessageText || undefined)) {
    await consumeForceAiOverrideIfNeeded()
    return handleStatusByPhone(channel, inbound.id, normalizedPhone, baseMetadata, null, finalWriterContext)
  }

  if (channel.store_id === 1) return withAiDiagnostics(await ignoreInbound(inbound.id))

  const menu = menuText()
  return continueWithoutHoursOverride(async () => {
    await consumeForceAiOverrideIfNeeded()
    await setCurrentConversationState('waiting_menu', MENU_WAIT_MS, appendAiSessionMessage(mergeMetadata(baseMetadata, {
      reason: 'menu_sent',
      ...buildDecisionMetadata({
        intent: null,
        action: 'show_menu',
        outboundType: 'menu',
      }),
    }), 'assistant', menu))
    return withAiDiagnostics(await createCurrentOutbound(menu, 'menu', {
      ...buildWhatsAppCanonicalPayload({
        intent: null,
        action: 'show_menu',
        outboundType: 'menu',
        canonicalReply: menu,
      }),
    }))
  })
}

export async function resolveCustomerStatus(
  input: CustomerStatusRequest,
  recovery?: { deferredInboundId: number },
): Promise<CustomerStatusResponse> {
  try {
    return await resolveCustomerStatusInternal(input, recovery)
  } catch (error) {
    try {
      const channel = await findActiveChannel(input.instanceKey)
      if (channel && input.providerMessageId) {
        const supabase = createAdminClient()
        const { data: inbound } = await (supabase.from('whatsapp_inbound_messages') as any)
          .select('id')
          .eq('channel_id', channel.id)
          .eq('provider_message_id', input.providerMessageId)
          .maybeSingle()

        if (inbound) {
          await recordWhatsAppInboundProcessingEvent({
            tenantId: channel.tenant_id,
            storeId: channel.store_id,
            channelId: channel.id,
            inboundMessageId: inbound.id,
            stage: 'processing_error',
            outcome: 'failed',
            details: { errorName: error instanceof Error ? error.name : 'UnknownError' },
          })
        }
      }
    } catch {
      console.warn('[whatsapp_trace] failure_persist_failed')
    }
    throw error
  }
}

export async function simulateCustomerStatus(
  input: Omit<CustomerStatusRequest, 'providerMessageId'> & { providerMessageId?: string }
): Promise<CustomerStatusSimulationResponse> {
  const channel = await findActiveChannel(input.instanceKey)
  if (!channel) {
    return {
      shouldReply: false,
      debug: {
        overrideMode: 'auto',
        preAiRoute: null,
        postClassificationRoute: null,
        action: 'channel_not_found',
        outboundType: null,
        state: null,
        intent: null,
        confidence: null,
        notes: ['Canal nao encontrado ou inativo.'],
      },
    }
  }

  const normalizedPhone = toEvolutionNumber(input.phone)
  if (!normalizedPhone) {
    return {
      shouldReply: false,
      debug: {
        overrideMode: 'auto',
        preAiRoute: null,
        postClassificationRoute: null,
        action: 'invalid_phone',
        outboundType: null,
        state: null,
        intent: null,
        confidence: null,
        notes: ['Telefone invalido para simulacao.'],
      },
    }
  }

  const inboundPayloadMeta = extractWhatsAppInboundPayloadMeta(input.payload)
  const effectiveMessageText = normalizeDisplayText(input.messageText) || inboundPayloadMeta.caption || inboundPayloadMeta.text
  const automationSettings = await loadStoreWhatsAppSettings(channel.store_id)
  const redesignPoliciesEnabled = usesWhatsAppRedesignPolicies(channel.store_id, automationSettings)
  const persistedState = await findConversationState(channel.id, normalizedPhone)
  const controlMode = await loadCustomerControlMode(channel.id, normalizedPhone)
  const aiDiagnostics: WhatsAppAiDiagnostic[] = []
  const storeProfile = await loadStoreProfile(channel.store_id)
  const settings = ((storeProfile.settings || {}) as StoreSettings) || {}
  const option = optionFromMessage(effectiveMessageText || undefined)
  const hoursFacts = settings.store_hours ? evaluateStoreHours(settings.store_hours) : null
  const releasedClosedTrapPause = shouldReleaseClosedTrapPause({
    state: persistedState?.state ?? null,
    metadata: persistedState?.metadata,
    isStoreOpenNow: hoursFacts?.is_open_now === true,
  })
  const normalizedState = releasedClosedTrapPause || !persistedState
    ? null
    : {
      ...persistedState,
      state: normalizeConversationStateForHumanControl(
        persistedState.state,
        persistedState.metadata,
        controlMode
      ) as ConversationState,
    }
  const routingState = normalizedState
  const state = routingState
  const debugState = routingState?.state ?? null
  const effectiveState = effectiveStateForControl(routingState, controlMode)
  const recentContext = buildRecentContextFromMetadata(routingState?.metadata, effectiveMessageText)
  const conversationHistory = buildAiConversationHistoryFromMetadata(routingState?.metadata)

  function buildResult(partial: Partial<CustomerStatusSimulationResponse>, debug: CustomerStatusSimulationResponse['debug']) {
    return {
      shouldReply: false,
      ...partial,
      ...(aiDiagnostics.length ? { aiDiagnostics } : {}),
      debug,
    } satisfies CustomerStatusSimulationResponse
  }

  if (!isWhatsAppAutomationEnabled(automationSettings)) {
    return buildResult({}, {
      overrideMode: controlMode,
      preAiRoute: null,
      postClassificationRoute: null,
      action: 'automation_disabled',
      outboundType: null,
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Automacao geral do WhatsApp esta desligada.'],
    })
  }

  if (controlMode === 'force_human') {
    return buildResult({}, {
      overrideMode: controlMode,
      preAiRoute: null,
      postClassificationRoute: null,
      action: 'force_human_override',
      outboundType: null,
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Cliente fixado em atendimento humano.'],
    })
  }

  let isExceptionalClosure = false
  let isNormalClosed = false
  if (hoursFacts) {
    if (hoursFacts.is_exceptional_closure) isExceptionalClosure = true
    else if (!hoursFacts.is_open_now) isNormalClosed = true
  }

  const preAiRoute = continueExperimentalConversationAfterAutomatedHandoff({
    route: decidePreAiRoute({
      option,
      state: effectiveState ?? null,
      hasAttachment: inboundPayloadMeta.hasAttachment,
      messageText: effectiveMessageText,
      metadata: routingState?.metadata,
      isStoreOpenNow: hoursFacts?.is_open_now === true,
      humanHandoffWindowMs: ATTACHMENT_HANDOFF_MS,
      identifierWindowMs: IDENTIFIER_WAIT_MS,
    }),
    messageText: effectiveMessageText,
    metadata: routingState?.metadata,
    toolAgentEnabled: isWhatsAppToolAgentEnabled(automationSettings),
  })

  if (!redesignPoliciesEnabled && isExceptionalClosure) {
    const text = buildClosedStoreText(hoursFacts!)
    return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'exceptional_closure_trap',
      outboundType: 'exceptional_closure',
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Loja em fechamento excepcional.'],
    })
  }

  if (!redesignPoliciesEnabled && isNormalClosed) {
    const text = buildClosedStoreText(hoursFacts!)
    return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'normal_closed_trap',
      outboundType: 'store_hours',
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Loja fechada fora do horario normal responde com aviso dinamico de atendimento.'],
    })
  }

  if (preAiRoute === 'explicit_human_option') {
    const text = humanHandoffText()
    return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'human_handoff',
      outboundType: 'human_handoff',
      state: state?.state ?? null,
      intent: 'human_agent_request',
      confidence: null,
      notes: ['Cliente pediu atendimento humano explicitamente.'],
    })
  }

  if (preAiRoute === 'ignore_human_pause') {
    return buildResult({}, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'ignore_human_pause',
      outboundType: null,
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Conversa em pausa humana.'],
    })
  }

  if (preAiRoute === 'attachment_handoff') {
    const text = inboundPayloadMeta.attachmentKind === 'audio'
      ? null
      : attachmentReceivedText()
    return buildResult({ shouldReply: Boolean(text), phone: normalizedPhone, replyText: text || undefined }, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'attachment_handoff',
      outboundType: text ? 'attachment_handoff' : null,
      state: state?.state ?? null,
      intent: inboundPayloadMeta.attachmentKind === 'audio' ? null : 'prescription_submission',
      confidence: null,
      notes: ['Simulacao com anexo entra em handoff humano.'],
    })
  }

  if (preAiRoute === 'attachment_followup_handoff' || preAiRoute === 'preserve_human_handoff') {
    return buildResult({}, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'ignore_human_pause',
      outboundType: null,
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Anexo recente preserva handoff humano sem nova resposta automatica.'],
    })
  }

  if (preAiRoute === 'explicit_status_option') {
    const statusResult = await simulateStatusReply(channel, normalizedPhone)
    return {
      ...statusResult,
      debug: {
        ...statusResult.debug,
        overrideMode: controlMode,
        state: state?.state ?? null,
      },
    }
  }

  if (preAiRoute === 'retry_identifier_lookup' || preAiRoute === 'waiting_identifier_lookup') {
    const paymentLookup = await findOpenInstallmentsByIdentifier(channel.store_id, effectiveMessageText || undefined)
    if (paymentLookup) {
      const text = formatPaymentFollowupText(paymentLookup.customer.full_name, paymentLookup.installments)
      return buildResult({
        shouldReply: true,
        phone: normalizedPhone,
        customerName: paymentLookup.customer.full_name,
        replyText: text,
      }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute: null,
        action: 'human_handoff',
        outboundType: 'human_handoff',
        state: state?.state ?? null,
        intent: 'payment_info',
        confidence: null,
        notes: ['Identificador permitiu localizar parcelas pendentes do cliente.'],
      })
    }

    const result = redesignPoliciesEnabled
      ? await findOpenOsBySenderIdentifier(channel.store_id, normalizedPhone, effectiveMessageText || undefined)
      : await findOpenOsByIdentifier(channel.store_id, effectiveMessageText || undefined)
    if (result) {
      const automationSettingsForStatus = await loadStoreWhatsAppSettings(channel.store_id)
      const status = describeOpenOs(result.customer.full_name, result.serviceOrder, automationSettingsForStatus?.os_on_demand?.templates)
      return buildResult({
        shouldReply: true,
        phone: normalizedPhone,
        customerName: result.customer.full_name,
        serviceOrderId: result.serviceOrder.id,
        statusCode: status.statusCode,
        replyText: status.replyText,
      }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute: null,
        action: 'auto_reply',
        outboundType: 'os_status',
        state: state?.state ?? null,
        intent: 'order_status',
        confidence: null,
        notes: ['Identificador permitiu localizar uma OS aberta.'],
      })
    }

    if (preAiRoute === 'waiting_identifier_lookup') {
      if (!redesignPoliciesEnabled) {
        const text = notFoundHandoffText()
        return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
          overrideMode: controlMode,
          preAiRoute,
          postClassificationRoute: null,
          action: 'human_handoff',
          outboundType: 'human_handoff',
          state: state?.state ?? null,
          intent: 'order_status',
          confidence: null,
          notes: ['Identificador nao encontrou OS; fluxo legado faria handoff.'],
        })
      }
      return buildResult({}, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute: null,
        action: 'no_reply',
        outboundType: null,
        state: state?.state ?? null,
        intent: 'order_status',
        confidence: null,
        notes: ['Identificador nao encontrou OS; sem resposta padrao de contingencia.'],
      })
    }
  }

  if (preAiRoute === 'ignore_silent') {
    return buildResult({}, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: null,
      action: 'ignore_silent',
      outboundType: null,
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Janela de silencio ativa.'],
    })
  }

  if (canUseAiForFreeform(effectiveMessageText || undefined)) {
    const classification = await classifyWhatsAppIntent({
      messageText: effectiveMessageText!,
      channelLabel: channel.instance_key,
      storeName: storeProfile.name,
      conversationState: effectiveState ?? null,
      recentContext,
      conversationHistory,
      hasRecentAttachment: hasRecentAttachmentContext(state),
      hasOpenOrder: hasKnownOpenOrderContext(state),
      handoffActive: false,
    })

    aiDiagnostics.push(buildAiDiagnostic('intent_classification', classification))

    const storeHoursText = buildStoreHoursText(storeProfile)
    const storeLocationText = buildStoreLocationReply(storeProfile)
    const routedClassification = decidePostClassificationRoute({
        classificationSuccess: classification.success,
        confidence: classification.success ? classification.data.confidence : 0,
        automationCandidate: classification.success ? classification.data.automation_candidate : false,
        intent: classification.success ? classification.data.intent : null,
        minConfidence: AI_AUTOMATION_MIN_CONFIDENCE,
        hasStoreHoursText: Boolean(storeHoursText),
        hasStoreLocationText: Boolean(storeLocationText),
      })
    const evidenceGuardedClassification = redesignPoliciesEnabled
      ? enforceWhatsAppIntentEvidence({
        route: routedClassification,
        intent: classification.success ? classification.data.intent : null,
        messageText: effectiveMessageText,
      }) as WhatsAppPostClassificationDecision
      : routedClassification
    const postClassificationRoute = applyForceAiPostClassificationRoute(
      evidenceGuardedClassification,
      classification.success ? classification.data : null,
      controlMode
    )

    if (classification.success && postClassificationRoute === 'silent_handoff') {
      return buildResult({}, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute,
        action: 'silent_handoff',
        outboundType: null,
        state: state?.state ?? null,
        intent: classification.data.intent,
        confidence: classification.data.confidence,
        notes: ['Fluxo real classificaria e faria handoff sem resposta automatica.'],
      })
    }

    if (classification.success && postClassificationRoute === 'human_handoff') {
      const text = humanHandoffText()
      return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute,
        action: 'human_handoff',
        outboundType: 'human_handoff',
        state: state?.state ?? null,
        intent: classification.data.intent,
        confidence: classification.data.confidence,
        notes: ['Classificacao pediu transferir para humano.'],
      })
    }

    if (classification.success && postClassificationRoute === 'order_status') {
      const customerByPhone = await findCustomerByPhone(channel.store_id, normalizedPhone)
      const serviceOrderByPhone = customerByPhone
        ? await findLatestOpenOs(channel.store_id, customerByPhone.id)
        : null

      if (!redesignPoliciesEnabled
        && shouldRequestThirdPartyIdentifier(classification.data, customerByPhone, serviceOrderByPhone)) {
        const text = thirdPartyIdentifierPromptText()
        return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
          overrideMode: controlMode,
          preAiRoute,
          postClassificationRoute,
          action: 'request_identifier',
          outboundType: 'identifier_prompt',
          state: state?.state ?? null,
          intent: classification.data.intent,
          confidence: classification.data.confidence,
          notes: ['Mensagem parece consultar o pedido de outra pessoa; pediu identificador antes de responder status automatico.'],
        })
      }

      const statusResult = await simulateStatusReply(channel, normalizedPhone)
      return {
        ...statusResult,
        aiDiagnostics,
        debug: {
          ...statusResult.debug,
          overrideMode: controlMode,
          preAiRoute,
          postClassificationRoute,
          state: state?.state ?? null,
          intent: classification.data.intent,
          confidence: classification.data.confidence,
        },
      }
    }

    if (classification.success && postClassificationRoute === 'pickup_or_scheduling') {
      const customer = await findCustomerByPhone(channel.store_id, normalizedPhone)
      if (customer) {
        const serviceOrder = await findLatestOpenOs(channel.store_id, customer.id)
        if (serviceOrder) {
          const automationSettingsForStatus = await loadStoreWhatsAppSettings(channel.store_id)
          const status = describeOpenOs(customer.full_name, serviceOrder, automationSettingsForStatus?.os_on_demand?.templates)
          const storeHoursAppend = buildStoreHoursText(storeProfile) ? ` Nosso horario de atendimento e ${buildStoreHoursText(storeProfile)}.` : ''
          return buildResult({
            shouldReply: true,
            phone: normalizedPhone,
            customerName: customer.full_name,
            serviceOrderId: serviceOrder.id,
            statusCode: status.statusCode,
            replyText: `${status.replyText}${storeHoursAppend}`,
          }, {
            overrideMode: controlMode,
            preAiRoute,
            postClassificationRoute,
            action: 'auto_reply',
            outboundType: 'os_status',
            state: state?.state ?? null,
            intent: classification.data.intent,
            confidence: classification.data.confidence,
            notes: ['Pickup/scheduling resolveu via status da OS.'],
          })
        }
      }

      const text = 'Vou acionar a equipe para verificar a sua retirada/agendamento. Um momento.'
      return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute,
        action: 'human_handoff',
        outboundType: 'human_handoff',
        state: state?.state ?? null,
        intent: classification.data.intent,
        confidence: classification.data.confidence,
        notes: ['Pickup/scheduling sem OS encontrada cai em handoff.'],
      })
    }

    if (classification.success && postClassificationRoute === 'payment_info') {
      const installments = await findOpenInstallmentsByPhone(channel.store_id, normalizedPhone)
      if (installments && installments.length > 0) {
        const text = paymentMatchedHandoffText(isWhatsAppToolAgentEnabled(automationSettings) ? {
          storeName: storeProfile.name,
          introduce: state?.state !== 'awaiting_human',
          language: detectWhatsAppConversationLanguage(effectiveMessageText, conversationHistory),
        } : undefined)
        return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
          overrideMode: controlMode,
          preAiRoute,
          postClassificationRoute,
          action: 'human_handoff',
          outboundType: 'human_handoff',
          state: state?.state ?? null,
          intent: classification.data.intent,
          confidence: classification.data.confidence,
          notes: ['Pagamento com parcela encontrada entra em handoff seguro sem expor dados financeiros.'],
        })
      }
    }

    if (classification.success && postClassificationRoute === 'payment_info') {
      const installments = await findOpenInstallmentsByPhone(channel.store_id, normalizedPhone)
      let text = ''
      if (installments && installments.length > 0) {
        const first = installments[0]
        let dueDateText = first.due_date || ''
        if (dueDateText) {
          const [y, m, d] = dueDateText.split('T')[0].split('-')
          dueDateText = `${d}/${m}/${y}`
        }
        text = `Achei um cadastro em aberto referente a uma compra que vence/venceu no dia ${dueDateText}. É sobre essa compra que você quer falar? Por questões de segurança, poderia me confirmar o nome completo do titular ou o CPF?`
      } else {
        text = 'Não consegui localizar nenhuma fatura em aberto cadastrada direto no seu número. Você poderia me informar o nome de quem fez a compra ou o CPF?'
      }

      return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute,
        action: 'request_identifier',
        outboundType: 'payment_identifier_prompt',
        state: state?.state ?? null,
        intent: classification.data.intent,
        confidence: classification.data.confidence,
        notes: ['Fluxo financeiro pede identificador e aguarda a resposta antes do handoff humano.'],
      })
    }

    if (classification.success && postClassificationRoute === 'store_hours' && storeHoursText) {
      return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: storeHoursText }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute,
        action: 'auto_reply',
        outboundType: 'store_hours',
        state: state?.state ?? null,
        intent: classification.data.intent,
        confidence: classification.data.confidence,
        notes: ['Resposta automatica com horario da loja.'],
      })
    }

    if (classification.success && postClassificationRoute === 'store_location' && storeLocationText) {
      return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: storeLocationText }, {
        overrideMode: controlMode,
        preAiRoute,
        postClassificationRoute,
        action: 'auto_reply',
        outboundType: 'store_location',
        state: state?.state ?? null,
        intent: classification.data.intent,
        confidence: classification.data.confidence,
        notes: ['Resposta automatica com localizacao da loja.'],
      })
    }
  }

  if (redesignPoliciesEnabled) return buildResult({}, {
    overrideMode: controlMode,
    preAiRoute,
    postClassificationRoute: 'fallback',
    action: 'no_reply',
    outboundType: null,
    state: state?.state ?? null,
    intent: null,
    confidence: null,
    notes: ['Sem intencao reconhecida ou rota segura; nenhuma resposta de contingencia foi simulada.'],
  })

  if (!isWhatsAppAiResponderEnabled(automationSettings) && looksLikeOrderStatusQuestion(effectiveMessageText || undefined)) {
    const statusResult = await simulateStatusReply(channel, normalizedPhone)
    return {
      ...statusResult,
      debug: {
        ...statusResult.debug,
        overrideMode: controlMode,
        preAiRoute,
        state: state?.state ?? null,
      },
    }
  }

  if (isWhatsAppAiResponderEnabled(automationSettings)) {
    const isGreeting = looksLikeGenericGreeting(effectiveMessageText)
    let text = isGreeting ? aiGreetingText() : aiClarificationText()
    const fallbackReply = await generateWhatsAppFallbackReply({
      userMessageText: effectiveMessageText || '',
      conversationHistory,
      storeName: storeProfile.name,
    })
    aiDiagnostics.push(buildAiDiagnostic('fallback_reply', fallbackReply))
    if (fallbackReply.success) text = fallbackReply.data.reply_text

    return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: text }, {
      overrideMode: controlMode,
      preAiRoute,
      postClassificationRoute: 'fallback',
      action: isGreeting ? 'ai_greeting' : 'ai_clarification',
      outboundType: isGreeting ? 'ai_greeting' : 'ai_clarification',
      state: state?.state ?? null,
      intent: null,
      confidence: null,
      notes: ['Fluxo legado de fallback da IA para lojas fora do piloto.'],
    })
  }

  const menu = menuText()
  return buildResult({ shouldReply: true, phone: normalizedPhone, replyText: menu }, {
    overrideMode: controlMode,
    preAiRoute,
    postClassificationRoute: null,
    action: 'show_menu',
    outboundType: 'menu',
    state: state?.state ?? null,
    intent: null,
    confidence: null,
    notes: ['Fluxo classico de menu.'],
  })
}

export async function markStoreInitiatedConversation(
  input: StoreInitiatedConversationRequest
) {
  if (isWhatsAppInboundReaction(input.payload)) return { success: true, skipped: 'reaction' as const }

  const channel = await findActiveChannel(input.instanceKey)
  if (!channel) return { success: false, reason: 'channel_not_found' as const }

  const normalizedPhone = toEvolutionNumber(input.phone)
  if (!normalizedPhone) return { success: false, reason: 'invalid_phone' as const }

  const mirrorOutbound = input.mirrorOutbound !== false
  const providerMessageId = String(input.providerMessageId || '').trim()
  const messageText = String(input.messageText || '').trim()
  const supabase = createAdminClient()
  if (mirrorOutbound && providerMessageId) {
    const { data, error } = await (supabase.from('whatsapp_outbound_messages') as any)
      .select('id')
      .eq('channel_id', channel.id)
      .eq('provider_message_id', providerMessageId)
      .maybeSingle()

    if (error) throw error
    if (data?.id) {
      return { success: true, skipped: 'system_outbound' as const }
    }
  }

  // Uma nova mensagem enviada pela propria loja sempre retoma o atendimento
  // humano. Ela deve prevalecer sobre um "force_ai" deixado para a proxima
  // mensagem do cliente, evitando que a IA entre no meio da conversa.
  const { error: forceAiClearError } = await (supabase.from('whatsapp_customer_control') as any)
    .delete()
    .eq('channel_id', channel.id)
    .in('remote_phone', [...getPhoneVariants(normalizedPhone)])
    .eq('mode', 'force_ai')

  if (forceAiClearError) throw forceAiClearError

  const humanActivityAt = new Date().toISOString()
  if (mirrorOutbound) {
    const { data: mirroredOutbound, error: outboundInsertError } = await (supabase.from('whatsapp_outbound_messages') as any)
      .insert({
        tenant_id: channel.tenant_id,
        store_id: channel.store_id,
        channel_id: channel.id,
        inbound_message_id: null,
        provider_message_id: providerMessageId || null,
        remote_phone: normalizedPhone,
        message_text: messageText || '[mensagem enviada pela loja sem texto legivel]',
        message_type: 'operator_store_initiated',
        status: 'sent',
        sent_at: humanActivityAt,
        payload: {
          source: 'store_device',
          sentBy: 'operator',
          fromMe: true,
          mirroredFromWebhook: true,
          rawPayload: input.payload ?? null,
        },
      })
      .select('id')
      .single()
    if (outboundInsertError) throw outboundInsertError

    await captureWhatsAppShadowOutbound({
      channel,
      outboundMessageId: mirroredOutbound.id,
      remotePhone: normalizedPhone,
      providerMessageId: providerMessageId || null,
      messageText: messageText || '[mensagem enviada pela loja sem texto legivel]',
      messageType: 'operator_store_initiated',
      payload: {
        source: 'store_device',
        sentBy: 'operator',
        fromMe: true,
      },
      sentAt: humanActivityAt,
    })
  }

  await setConversationState(channel, normalizedPhone, 'human_pause', HUMAN_ACTIVITY_PAUSE_MS, {
    reason: mirrorOutbound ? 'store_initiated' : 'app_manual_send',
    providerMessageId: providerMessageId || null,
    humanActivityAt,
    preview: messageText.slice(0, 160) || null,
    handoffResolvedByOperator: true,
    ...buildDecisionMetadata({
      intent: null,
      action: mirrorOutbound ? 'human_pause_store_initiated' : 'human_pause_app_manual_send',
      outboundType: null,
    }),
  })

  return { success: true, paused: true as const }
}
