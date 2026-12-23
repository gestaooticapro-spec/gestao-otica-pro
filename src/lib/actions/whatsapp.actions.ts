'use server'

/* eslint-disable @typescript-eslint/no-explicit-any */

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { toEvolutionNumber } from '@/lib/whatsapp/phone'
import { updateStoreSettings } from '@/lib/actions/store.actions'
import {
  DEFAULT_WHATSAPP_OS_REPLY_TEMPLATES,
  WhatsAppOsStatusCode,
} from '@/lib/whatsapp/os-status'
import {
  buildInstallmentDueReminderSettings,
  DEFAULT_INSTALLMENT_DUE_REMINDER_TEMPLATE,
} from '@/lib/whatsapp/installment-reminders'
import {
  buildPostSaleFollowupSettings,
  DEFAULT_POST_SALE_FOLLOWUP_TEMPLATE,
} from '@/lib/whatsapp/post-sale-followup'
import {
  buildManualWhatsAppMessagesSettings,
  type WhatsAppManualMessagesConfig,
} from '@/lib/whatsapp/manual-messages'
import {
  buildBirthdayGreetingSettings,
  DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
} from '@/lib/whatsapp/birthday-greeting'
import type {
  StoreSettings,
  WhatsAppAiResponderSettings,
  WhatsAppBirthdayGreetingSettings,
  WhatsAppInstallmentDueReminderSettings,
  WhatsAppAutomationOsOnDemandSettings,
  WhatsAppManualMessagesSettings,
  WhatsAppOsReplyTemplates,
  WhatsAppPostSaleFollowupSettings,
} from '@/lib/store-modules'

export type WhatsAppChannel = {
  id: number
  store_id: number
  instance_key: string
  phone_number: string
  is_active: boolean
  connection_status: 'unknown' | 'connecting' | 'connected' | 'disconnected'
  last_connection_at: string | null
  updated_at: string
}

export type WhatsAppChannelResult = {
  success: boolean
  message: string
  channel?: WhatsAppChannel | null
}

export type WhatsAppActivationResult = WhatsAppChannelResult & {
  qrCodeBase64?: string | null
}

export type DashboardWhatsAppWakePingResult = {
  success: boolean
  status: 'connected' | 'connecting' | 'disconnected' | 'automation_disabled' | 'not_configured' | 'unreachable'
  message: string
  channel?: WhatsAppChannel | null
}

export type WhatsAppOsResponderSettings = {
  enabled: boolean
  templates: WhatsAppOsReplyTemplates
}

export type WhatsAppAutomationControlSettings = {
  enabled: boolean
}

export type WhatsAppAutomationControlSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppAutomationControlSettings
}

export type WhatsAppOsResponderSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppOsResponderSettings
}

export type WhatsAppInstallmentReminderSettings = Required<WhatsAppInstallmentDueReminderSettings>
export type WhatsAppPostSaleFollowupControlSettings = Required<WhatsAppPostSaleFollowupSettings>
export type WhatsAppBirthdayGreetingControlSettings = Required<WhatsAppBirthdayGreetingSettings>

export type WhatsAppInstallmentReminderSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppInstallmentReminderSettings
}

export type WhatsAppPostSaleFollowupSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppPostSaleFollowupControlSettings
}

export type WhatsAppBirthdayGreetingSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppBirthdayGreetingControlSettings
}

export type WhatsAppAiResponderControlSettings = Required<WhatsAppAiResponderSettings>

export type WhatsAppAiResponderSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppAiResponderControlSettings
}

export type WhatsAppManualMessagesControlSettings = WhatsAppManualMessagesConfig

export type WhatsAppManualMessagesSettingsResult = {
  success: boolean
  message: string
  settings?: WhatsAppManualMessagesControlSettings
}

const DEFAULT_AI_RESPONDER_PROMPT = 'Responda de forma educada, objetiva e com foco no atendimento da loja, sem inventar informacoes.'

const ChannelSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  instanceKey: z.string()
    .trim()
    .min(2, 'Informe o identificador da instância.')
    .max(120)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Use apenas letras, números, hífen e sublinhado.'),
  phoneNumber: z.string().trim().min(10, 'Informe o número do WhatsApp.'),
  isActive: z.boolean(),
})

const ActivationSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  phoneNumber: z.string().trim().min(10, 'Informe o número do WhatsApp.'),
  acceptedRisk: z.boolean().refine(Boolean, 'Confirme que entendeu o risco antes de continuar.'),
})

const StatusSchema = z.object({
  storeId: z.coerce.number().int().positive(),
})

const OsResponderSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  enabled: z.boolean(),
  templates: z.object({
    lens_in_production: z.string().trim().min(8, 'Informe um texto para lente em producao.').max(1000),
    lens_arrived_needs_frame: z.string().trim().min(8, 'Informe um texto para lente aguardando armacao.').max(1000),
    lens_arrived_assembling: z.string().trim().min(8, 'Informe um texto para fila de montagem.').max(1000),
    ready_for_pickup: z.string().trim().min(8, 'Informe um texto para oculos pronto.').max(1000),
  }),
})

const InstallmentReminderSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  enabled: z.boolean(),
  template: z.string().trim().min(20, 'Informe um texto para o lembrete.').max(1200),
})

const PostSaleFollowupSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  enabled: z.boolean(),
  template: z.string().trim().min(20, 'Informe um texto para o pos-venda.').max(1200),
  daysAfterDelivery: z.coerce.number().int().min(1).max(60),
  businessHoursOnly: z.boolean(),
})

const BirthdayGreetingSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  enabled: z.boolean(),
  template: z.string().trim().min(10, 'Informe um texto para a mensagem de aniversário.').max(1200),
})

const AutomationControlSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  enabled: z.boolean(),
})

const AiResponderSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  enabled: z.boolean(),
  prompt: z.string().trim().min(20, 'Informe um texto base para a IA.').max(1200),
  toolsEnabled: z.boolean().optional().default(false),
})

const ManualMessagesSettingsSchema = z.object({
  storeId: z.coerce.number().int().positive(),
  readyForPickup: z
    .string()
    .trim()
    .min(8, 'Informe um texto para o aviso de óculos pronto.')
    .max(1000, 'O texto pode ter no máximo 1000 caracteres.'),
})

async function getAuthorizedProfile(storeId: number) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const profile = await getProfileByAdmin(user.id) as any
  if (!profile || !['admin', 'manager'].includes(profile.role)) return null
  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) return null

  return profile
}

async function getAuthorizedOperationalProfile(storeId: number) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const profile = await getProfileByAdmin(user.id) as any
  const allowedRoles = ['admin', 'manager', 'store_operator', 'vendedor', 'tecnico']
  if (!profile || !allowedRoles.includes(profile.role)) return null
  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) return null

  return profile
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

function buildInstanceKey(storeId: number, storeName: string) {
  const slug = slugify(storeName) || 'loja'
  return `loja-${storeId}-${slug}`
}

async function automationRequest<T>(
  path: '/admin/instances/setup' | '/admin/instances/connect' | '/admin/instances/disconnect' | '/admin/instances/status',
  payload: { instanceKey: string }
): Promise<T> {
  const baseUrl = process.env.WHATSAPP_AUTOMATION_ADMIN_URL?.replace(/\/$/, '')
  const secret = process.env.WHATSAPP_INTERNAL_SECRET

  if (!baseUrl || !secret) {
    throw new Error('WhatsApp automation admin environment is not configured.')
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${secret}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  })

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(`WhatsApp automation admin failed (${response.status}): ${JSON.stringify(result)}`)
  }

  return result as T
}

async function loadStoreForWhatsApp(storeId: number) {
  const supabase = createAdminClient()
  const { data: store, error } = await (supabase.from('stores') as any)
    .select('id, tenant_id, name')
    .eq('id', storeId)
    .single()

  if (error || !store) throw error || new Error('Loja não encontrada.')
  return store as { id: number; tenant_id: string; name: string }
}

async function loadStoreSettings(storeId: number): Promise<StoreSettings> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('stores') as any)
    .select('settings')
    .eq('id', storeId)
    .single()

  if (error) throw error
  return ((data?.settings || {}) as StoreSettings) || {}
}

function buildOsResponderSettings(
  saved: WhatsAppAutomationOsOnDemandSettings | undefined
): WhatsAppOsResponderSettings {
  const templates = {
    ...DEFAULT_WHATSAPP_OS_REPLY_TEMPLATES,
    ...(saved?.templates || {}),
  }

  return {
    enabled: saved?.enabled !== false,
    templates,
  }
}

function buildReminderSettings(
  saved: WhatsAppInstallmentDueReminderSettings | undefined
): WhatsAppInstallmentReminderSettings {
  return buildInstallmentDueReminderSettings(saved)
}

function buildPostSaleSettings(
  saved: WhatsAppPostSaleFollowupSettings | undefined
): WhatsAppPostSaleFollowupControlSettings {
  return buildPostSaleFollowupSettings(saved)
}

function buildAutomationControlSettings(saved: StoreSettings['whatsapp_automation'] | undefined): WhatsAppAutomationControlSettings {
  return {
    enabled: saved?.enabled !== false,
  }
}

function buildAiResponderSettings(saved: WhatsAppAiResponderSettings | undefined): WhatsAppAiResponderControlSettings {
  return {
    enabled: saved?.enabled === true,
    prompt: saved?.prompt?.trim() || DEFAULT_AI_RESPONDER_PROMPT,
    tools_enabled: saved?.tools_enabled === true,
  }
}

function buildManualMessagesSettings(
  saved: WhatsAppManualMessagesSettings | undefined
): WhatsAppManualMessagesControlSettings {
  return buildManualWhatsAppMessagesSettings(saved)
}

async function upsertWhatsAppChannel(input: {
  tenantId: string
  storeId: number
  instanceKey: string
  phoneNumber: string
  isActive: boolean
  connectionStatus: WhatsAppChannel['connection_status']
}) {
  const supabase = createAdminClient()
  const { data: existing } = await (supabase.from('whatsapp_store_channels') as any)
    .select('id')
    .eq('store_id', input.storeId)
    .eq('provider', 'evolution')
    .maybeSingle()

  const values = {
    tenant_id: input.tenantId,
    store_id: input.storeId,
    provider: 'evolution',
    instance_key: input.instanceKey,
    phone_number: input.phoneNumber,
    is_active: input.isActive,
    connection_status: input.connectionStatus,
    last_connection_at: input.connectionStatus === 'connected' ? new Date().toISOString() : undefined,
    updated_at: new Date().toISOString(),
  }

  const query = existing
    ? (supabase.from('whatsapp_store_channels') as any).update(values).eq('id', existing.id)
    : (supabase.from('whatsapp_store_channels') as any).insert(values)

  const { data, error } = await query
    .select('id, store_id, instance_key, phone_number, is_active, connection_status, last_connection_at, updated_at')
    .single()

  if (error) throw error
  return data as WhatsAppChannel
}

export async function getWhatsAppChannel(storeId: number): Promise<WhatsAppChannelResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const supabase = createAdminClient()
    const { data, error } = await (supabase.from('whatsapp_store_channels') as any)
      .select('id, store_id, instance_key, phone_number, is_active, connection_status, last_connection_at, updated_at')
      .eq('store_id', storeId)
      .eq('provider', 'evolution')
      .maybeSingle()

    if (error) throw error
    return { success: true, message: '', channel: data ?? null }
  } catch (error) {
    console.error('[WhatsApp] Failed to load channel:', error)
    return {
      success: false,
      message: 'Não foi possível carregar o canal. Verifique se a migração do WhatsApp foi aplicada.',
    }
  }
}

export async function getWhatsAppOsResponderSettings(storeId: number): Promise<WhatsAppOsResponderSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildOsResponderSettings(settings.whatsapp_automation?.os_on_demand),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load OS responder settings:', error)
    return { success: false, message: 'Nao foi possivel carregar as respostas da OS.' }
  }
}

export async function getWhatsAppAutomationControlSettings(storeId: number): Promise<WhatsAppAutomationControlSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildAutomationControlSettings(settings.whatsapp_automation),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load automation control settings:', error)
    return { success: false, message: 'Nao foi possivel carregar o controle geral do WhatsApp.' }
  }
}

export async function getWhatsAppInstallmentReminderSettings(storeId: number): Promise<WhatsAppInstallmentReminderSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildReminderSettings(settings.whatsapp_automation?.installment_due_reminder),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load installment reminder settings:', error)
    return { success: false, message: 'Nao foi possivel carregar os lembretes de vencimento.' }
  }
}

export async function getWhatsAppPostSaleFollowupSettings(storeId: number): Promise<WhatsAppPostSaleFollowupSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildPostSaleSettings(settings.whatsapp_automation?.post_sale_followup),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load post-sale follow-up settings:', error)
    return { success: false, message: 'Nao foi possivel carregar o pos-venda automatico.' }
  }
}

export async function getWhatsAppBirthdayGreetingSettings(storeId: number): Promise<WhatsAppBirthdayGreetingSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildBirthdayGreetingSettings(settings.whatsapp_automation?.birthday_greeting),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load birthday greeting settings:', error)
    return { success: false, message: 'Não foi possível carregar as mensagens de aniversário.' }
  }
}

export async function getWhatsAppAiResponderSettings(storeId: number): Promise<WhatsAppAiResponderSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildAiResponderSettings(settings.whatsapp_automation?.ai_responder),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load AI responder settings:', error)
    return { success: false, message: 'Nao foi possivel carregar a configuracao de IA.' }
  }
}

export async function getWhatsAppManualMessagesSettings(storeId: number): Promise<WhatsAppManualMessagesSettingsResult> {
  if (!await getAuthorizedProfile(storeId)) {
    return { success: false, message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(storeId)
    return {
      success: true,
      message: '',
      settings: buildManualMessagesSettings(settings.whatsapp_manual_messages),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to load manual WhatsApp message settings:', error)
    return { success: false, message: 'Não foi possível carregar as mensagens manuais.' }
  }
}

export async function saveWhatsAppAutomationControlSettings(input: {
  storeId: number
  enabled: boolean
}): Promise<WhatsAppAutomationControlSettingsResult> {
  const parsed = AutomationControlSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados invalidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_automation: {
        ...(currentSettings.whatsapp_automation || {}),
        enabled: parsed.data.enabled,
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: parsed.data.enabled
        ? 'Fluxo do WhatsApp reativado.'
        : 'Fluxo do WhatsApp pausado.',
      settings: buildAutomationControlSettings(nextSettings.whatsapp_automation),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save automation control settings:', error)
    return { success: false, message: 'Nao foi possivel atualizar o controle geral do WhatsApp.' }
  }
}

export async function saveWhatsAppOsResponderSettings(input: {
  storeId: number
  enabled: boolean
  templates: Record<WhatsAppOsStatusCode, string>
}): Promise<WhatsAppOsResponderSettingsResult> {
  const parsed = OsResponderSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados invalidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_automation: {
        ...(currentSettings.whatsapp_automation || {}),
        os_on_demand: {
          enabled: parsed.data.enabled,
          templates: parsed.data.templates,
        },
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: 'Respostas da OS atualizadas.',
      settings: {
        enabled: parsed.data.enabled,
        templates: parsed.data.templates,
      },
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save OS responder settings:', error)
    return { success: false, message: 'Nao foi possivel salvar as respostas da OS.' }
  }
}

export async function saveWhatsAppInstallmentReminderSettings(input: {
  storeId: number
  enabled: boolean
  template: string
}): Promise<WhatsAppInstallmentReminderSettingsResult> {
  const parsed = InstallmentReminderSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados invalidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_automation: {
        ...(currentSettings.whatsapp_automation || {}),
        installment_due_reminder: {
          enabled: parsed.data.enabled,
          template: parsed.data.template || DEFAULT_INSTALLMENT_DUE_REMINDER_TEMPLATE,
          days_before_due: 2,
        },
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: 'Lembretes de vencimento atualizados.',
      settings: buildReminderSettings(nextSettings.whatsapp_automation?.installment_due_reminder),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save installment reminder settings:', error)
    return { success: false, message: 'Nao foi possivel salvar os lembretes de vencimento.' }
  }
}

export async function saveWhatsAppPostSaleFollowupSettings(input: {
  storeId: number
  enabled: boolean
  template: string
  daysAfterDelivery: number
  businessHoursOnly: boolean
}): Promise<WhatsAppPostSaleFollowupSettingsResult> {
  const parsed = PostSaleFollowupSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados invalidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_automation: {
        ...(currentSettings.whatsapp_automation || {}),
        post_sale_followup: {
          enabled: parsed.data.enabled,
          template: parsed.data.template || DEFAULT_POST_SALE_FOLLOWUP_TEMPLATE,
          days_after_delivery: parsed.data.daysAfterDelivery,
          business_hours_only: true,
        },
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: 'Pos-venda automatico atualizado.',
      settings: buildPostSaleSettings(nextSettings.whatsapp_automation?.post_sale_followup),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save post-sale follow-up settings:', error)
    return { success: false, message: 'Nao foi possivel salvar o pos-venda automatico.' }
  }
}

export async function saveWhatsAppBirthdayGreetingSettings(input: {
  storeId: number
  enabled: boolean
  template: string
}): Promise<WhatsAppBirthdayGreetingSettingsResult> {
  const parsed = BirthdayGreetingSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados inválidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_automation: {
        ...(currentSettings.whatsapp_automation || {}),
        birthday_greeting: {
          enabled: parsed.data.enabled,
          template: parsed.data.template || DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
        },
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: parsed.data.enabled
        ? 'Mensagem de aniversário ativada para esta loja.'
        : 'Mensagem de aniversário salva (desativada para esta loja).',
      settings: buildBirthdayGreetingSettings(nextSettings.whatsapp_automation?.birthday_greeting),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save birthday greeting settings:', error)
    return { success: false, message: 'Não foi possível salvar a mensagem de aniversário.' }
  }
}

export async function saveWhatsAppAiResponderSettings(input: {
  storeId: number
  enabled: boolean
  prompt: string
  toolsEnabled?: boolean
}): Promise<WhatsAppAiResponderSettingsResult> {
  const parsed = AiResponderSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados invalidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_automation: {
        ...(currentSettings.whatsapp_automation || {}),
        ai_responder: {
          enabled: parsed.data.enabled,
          prompt: parsed.data.prompt || DEFAULT_AI_RESPONDER_PROMPT,
          tools_enabled: parsed.data.toolsEnabled,
        },
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: parsed.data.enabled
        ? 'Atendimento com IA ativado.'
        : 'Atendimento com IA desativado.',
      settings: buildAiResponderSettings(nextSettings.whatsapp_automation?.ai_responder),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save AI responder settings:', error)
    return { success: false, message: 'Nao foi possivel salvar a configuracao de IA.' }
  }
}

export async function saveWhatsAppManualMessagesSettings(input: {
  storeId: number
  readyForPickup: string
}): Promise<WhatsAppManualMessagesSettingsResult> {
  const parsed = ManualMessagesSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados inválidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const currentSettings = await loadStoreSettings(parsed.data.storeId)
    const nextSettings: Partial<StoreSettings> = {
      whatsapp_manual_messages: {
        ...(currentSettings.whatsapp_manual_messages || {}),
        ready_for_pickup: parsed.data.readyForPickup,
      },
    }

    const result = await updateStoreSettings(parsed.data.storeId, nextSettings)
    if (!result.success) {
      return { success: false, message: result.message }
    }

    return {
      success: true,
      message: 'Mensagem de óculos pronto atualizada.',
      settings: buildManualMessagesSettings(nextSettings.whatsapp_manual_messages),
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to save manual WhatsApp message settings:', error)
    return { success: false, message: 'Não foi possível salvar a mensagem de óculos pronto.' }
  }
}

export async function startWhatsAppActivation(input: {
  storeId: number
  phoneNumber: string
  acceptedRisk: boolean
}): Promise<WhatsAppActivationResult> {
  const parsed = ActivationSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados inválidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  const normalizedPhone = toEvolutionNumber(parsed.data.phoneNumber)
  // Aceita BR (55 + 10-11 dígitos) ou PY (595 + 9 dígitos)
  const isValidBR = normalizedPhone.startsWith('55') && (normalizedPhone.length === 12 || normalizedPhone.length === 13)
  const isValidPY = normalizedPhone.startsWith('595') && normalizedPhone.length === 12
  if (!isValidBR && !isValidPY) {
    return { success: false, message: 'Informe um telefone válido (Brasil com DDD ou Paraguai).' }
  }

  try {
    const store = await loadStoreForWhatsApp(parsed.data.storeId)
    const instanceKey = buildInstanceKey(store.id, store.name)
    const result = await automationRequest<{
      connectionStatus: WhatsAppChannel['connection_status']
      qrCodeBase64?: string | null
    }>('/admin/instances/setup', { instanceKey })

    const connectionStatus = result.connectionStatus === 'connected' ? 'connected' : 'connecting'
    const channel = await upsertWhatsAppChannel({
      tenantId: store.tenant_id,
      storeId: store.id,
      instanceKey,
      phoneNumber: normalizedPhone,
      isActive: connectionStatus === 'connected',
      connectionStatus,
    })

    revalidatePath(`/dashboard/loja/${store.id}/config`)
    return {
      success: true,
      message: connectionStatus === 'connected'
        ? 'WhatsApp conectado e respostas ativadas.'
        : 'Escaneie o QR Code para concluir a conexão.',
      channel,
      qrCodeBase64: result.qrCodeBase64 ?? null,
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to start activation:', error)
    return { success: false, message: 'Não foi possível iniciar a ativação do WhatsApp.' }
  }
}

export async function refreshWhatsAppConnection(storeId: number): Promise<WhatsAppActivationResult> {
  const parsed = StatusSchema.safeParse({ storeId })
  if (!parsed.success) return { success: false, message: 'Loja invÃ¡lida.' }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const current = await getWhatsAppChannel(parsed.data.storeId)
    if (!current.success || !current.channel) {
      return { success: false, message: 'Nenhum canal configurado para esta loja.' }
    }

    const result = await automationRequest<{
      connectionStatus: WhatsAppChannel['connection_status']
    }>('/admin/instances/status', { instanceKey: current.channel.instance_key })

    const store = await loadStoreForWhatsApp(parsed.data.storeId)
    const connectionStatus = result.connectionStatus === 'connected' ? 'connected' : 'connecting'
    const channel = await upsertWhatsAppChannel({
      tenantId: store.tenant_id,
      storeId: store.id,
      instanceKey: current.channel.instance_key,
      phoneNumber: current.channel.phone_number,
      isActive: current.channel.is_active || connectionStatus === 'connected',
      connectionStatus,
    })

    revalidatePath(`/dashboard/loja/${store.id}/config`)
    return {
      success: true,
      message: connectionStatus === 'connected'
        ? 'Conexão confirmada. As respostas estão ativadas.'
        : 'Ainda aguardando a conexão do WhatsApp.',
      channel,
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to refresh connection:', error)
    return { success: false, message: 'Não foi possível verificar a conexão.' }
  }
}

export async function runDashboardWhatsAppWakePing(storeId: number): Promise<DashboardWhatsAppWakePingResult> {
  const parsed = StatusSchema.safeParse({ storeId })
  if (!parsed.success) {
    return { success: false, status: 'unreachable', message: 'Loja invalida.' }
  }

  const profile = await getAuthorizedOperationalProfile(parsed.data.storeId)
  if (!profile) {
    return { success: false, status: 'unreachable', message: 'Acesso negado.' }
  }

  try {
    const settings = await loadStoreSettings(parsed.data.storeId)
    if (settings.whatsapp_automation?.enabled === false) {
      return {
        success: true,
        status: 'automation_disabled',
        message: 'Automacao do WhatsApp desativada para esta loja.',
      }
    }

    const supabase = createAdminClient()
    const { data: current, error: channelError } = await (supabase.from('whatsapp_store_channels') as any)
      .select('id, store_id, instance_key, phone_number, is_active, connection_status, last_connection_at, updated_at')
      .eq('store_id', parsed.data.storeId)
      .eq('provider', 'evolution')
      .maybeSingle()

    if (channelError) throw channelError

    if (!current?.instance_key) {
      return {
        success: true,
        status: 'not_configured',
        message: 'WhatsApp da loja ainda nao foi configurado na VPS.',
        channel: null,
      }
    }

    const result = await automationRequest<{
      connectionStatus: WhatsAppChannel['connection_status']
    }>('/admin/instances/status', { instanceKey: current.instance_key })

    const store = await loadStoreForWhatsApp(parsed.data.storeId)
    const connectionStatus: WhatsAppChannel['connection_status'] =
      result.connectionStatus === 'connected'
        ? 'connected'
        : result.connectionStatus === 'connecting'
          ? 'connecting'
          : 'disconnected'

    const channel = await upsertWhatsAppChannel({
      tenantId: store.tenant_id,
      storeId: store.id,
      instanceKey: current.instance_key,
      phoneNumber: current.phone_number,
      isActive: current.is_active || connectionStatus === 'connected',
      connectionStatus,
    })

    revalidatePath(`/dashboard/loja/${store.id}`)
    revalidatePath(`/dashboard/loja/${store.id}/config`)

    return {
      success: connectionStatus === 'connected',
      status: connectionStatus,
      message: connectionStatus === 'connected'
        ? 'WhatsApp da VPS respondeu normalmente.'
        : 'WhatsApp da loja nao respondeu como conectado.',
      channel,
    }
  } catch (error) {
    console.error('[WhatsApp] Dashboard wake ping failed:', error)
    return {
      success: false,
      status: 'unreachable',
      message: 'Nao foi possivel consultar a VPS do WhatsApp.',
    }
  }
}

export async function requestWhatsAppQrCode(storeId: number): Promise<WhatsAppActivationResult> {
  const parsed = StatusSchema.safeParse({ storeId })
  if (!parsed.success) return { success: false, message: 'Loja invÃ¡lida.' }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const current = await getWhatsAppChannel(parsed.data.storeId)
    if (!current.success || !current.channel) {
      return { success: false, message: 'Inicie a ativação antes de gerar o QR Code.' }
    }

    const result = await automationRequest<{
      connectionStatus: WhatsAppChannel['connection_status']
      qrCodeBase64?: string | null
    }>('/admin/instances/connect', { instanceKey: current.channel.instance_key })

    const store = await loadStoreForWhatsApp(parsed.data.storeId)
    const channel = await upsertWhatsAppChannel({
      tenantId: store.tenant_id,
      storeId: store.id,
      instanceKey: current.channel.instance_key,
      phoneNumber: current.channel.phone_number,
      isActive: false,
      connectionStatus: result.connectionStatus === 'connected' ? 'connected' : 'connecting',
    })

    return {
      success: true,
      message: 'QR Code atualizado.',
      channel,
      qrCodeBase64: result.qrCodeBase64 ?? null,
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to request QR code:', error)
    return { success: false, message: 'Não foi possível gerar um novo QR Code.' }
  }
}

export async function disconnectWhatsAppChannel(storeId: number): Promise<WhatsAppActivationResult> {
  const parsed = StatusSchema.safeParse({ storeId })
  if (!parsed.success) return { success: false, message: 'Loja invalida.' }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  try {
    const current = await getWhatsAppChannel(parsed.data.storeId)
    if (!current.success || !current.channel) {
      return { success: false, message: 'Nenhum canal configurado para esta loja.' }
    }

    await automationRequest<{ connectionStatus: WhatsAppChannel['connection_status'] }>(
      '/admin/instances/disconnect',
      { instanceKey: current.channel.instance_key }
    )

    const store = await loadStoreForWhatsApp(parsed.data.storeId)
    const channel = await upsertWhatsAppChannel({
      tenantId: store.tenant_id,
      storeId: store.id,
      instanceKey: current.channel.instance_key,
      phoneNumber: current.channel.phone_number,
      isActive: false,
      connectionStatus: 'disconnected',
    })

    revalidatePath(`/dashboard/loja/${store.id}/config`)
    return {
      success: true,
      message: 'WhatsApp desconectado. Gere um novo QR Code para conectar novamente.',
      channel,
    }
  } catch (error) {
    console.error('[WhatsApp] Failed to disconnect channel:', error)
    return { success: false, message: 'Não foi possível desconectar o WhatsApp.' }
  }
}

export async function saveWhatsAppChannel(input: {
  storeId: number
  instanceKey: string
  phoneNumber: string
  isActive: boolean
}): Promise<WhatsAppChannelResult> {
  const parsed = ChannelSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Dados inválidos.' }
  }

  const profile = await getAuthorizedProfile(parsed.data.storeId)
  if (!profile) return { success: false, message: 'Acesso negado.' }

  const normalizedPhone = toEvolutionNumber(parsed.data.phoneNumber)
  // Aceita BR (55 + 10-11 dígitos) ou PY (595 + 9 dígitos)
  const isValidBR = normalizedPhone.startsWith('55') && (normalizedPhone.length === 12 || normalizedPhone.length === 13)
  const isValidPY = normalizedPhone.startsWith('595') && normalizedPhone.length === 12
  if (!isValidBR && !isValidPY) {
    return { success: false, message: 'Informe um telefone válido (Brasil com DDD ou Paraguai).' }
  }

  try {
    const supabase = createAdminClient()
    const { data: store, error: storeError } = await (supabase.from('stores') as any)
      .select('tenant_id')
      .eq('id', parsed.data.storeId)
      .single()

    if (storeError || !store) throw storeError || new Error('Loja não encontrada.')

    const { data: existing } = await (supabase.from('whatsapp_store_channels') as any)
      .select('id, instance_key')
      .eq('store_id', parsed.data.storeId)
      .eq('provider', 'evolution')
      .maybeSingle()

    const instanceChanged = existing && existing.instance_key !== parsed.data.instanceKey
    const values = {
      tenant_id: store.tenant_id,
      store_id: parsed.data.storeId,
      provider: 'evolution',
      instance_key: parsed.data.instanceKey,
      phone_number: normalizedPhone,
      is_active: parsed.data.isActive,
      connection_status: instanceChanged ? 'unknown' : undefined,
      updated_at: new Date().toISOString(),
    }

    const query = existing
      ? (supabase.from('whatsapp_store_channels') as any)
        .update(values)
        .eq('id', existing.id)
      : (supabase.from('whatsapp_store_channels') as any)
        .insert({ ...values, connection_status: 'unknown' })

    const { data, error } = await query
      .select('id, store_id, instance_key, phone_number, is_active, connection_status, last_connection_at, updated_at')
      .single()

    if (error) {
      if (error.code === '23505') {
        return { success: false, message: 'Essa instância já está vinculada a outra loja.' }
      }
      throw error
    }

    revalidatePath(`/dashboard/loja/${parsed.data.storeId}/config`)
    return { success: true, message: 'Canal do WhatsApp atualizado.', channel: data }
  } catch (error) {
    console.error('[WhatsApp] Failed to save channel:', error)
    return { success: false, message: 'Não foi possível salvar o canal do WhatsApp.' }
  }
}
