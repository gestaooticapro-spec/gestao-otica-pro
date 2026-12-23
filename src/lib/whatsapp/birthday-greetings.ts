/* eslint-disable @typescript-eslint/no-explicit-any */

import { Json } from '@/lib/database.types'
import { createAdminClient } from '@/lib/supabase/admin'
import { StoreSettings } from '@/lib/store-modules'
import {
  BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS,
  buildBirthdayGreetingSettings,
  matchesBirthdayMonthDay,
  renderBirthdayGreetingMessage,
} from '@/lib/whatsapp/birthday-greeting'
import { evaluateStoreHours } from '@/lib/whatsapp/store-hours-logic'
import { phonesMatch, toEvolutionNumber } from '@/lib/whatsapp/phone'
import { recordAutomatedOutboundConversationContext } from '@/lib/whatsapp/automated-conversation-context'

const SAO_PAULO_TIME_ZONE = 'America/Sao_Paulo'
const BUSINESS_START_HOUR = 9
const BUSINESS_END_HOUR = 18
const SCHEDULE_SPACING_MINUTES = 5
const DEFAULT_DISPATCH_LIMIT = 1

type ChannelRow = {
  id: number
  tenant_id: string
  store_id: number
  instance_key: string
  phone_number: string
  is_active: boolean
  connection_status: string
  stores?: {
    settings: Json | null
  } | null
}

type BirthdayCustomerRow = {
  id: number
  full_name: string
  phone: string | null
  fone_movel: string | null
  birth_date: string | null
}

type GreetingRow = {
  id: number
  tenant_id: string
  store_id: number
  channel_id: number
  customer_id: number
  remote_phone: string
  birthday_year: number
  birthday_date: string
  message_text: string
  status: 'scheduled' | 'sending' | 'sent' | 'failed' | 'cancelled'
  scheduled_for: string
  outbound_message_id: number | null
  payload: Json | null
  whatsapp_store_channels?: {
    instance_key: string
  } | null
  stores?: {
    settings: Json | null
  } | null
}

export type BirthdayGreetingJobResult = {
  ok: true
  skipped?: string
  targetDate?: string
  scheduled: number
  alreadyScheduled: number
  dispatch: {
    attempted: number
    sent: number
    failed: number
  }
}

function zonedParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(date)

  const get = (type: string) => parts.find((part) => part.type === type)?.value || ''
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    year: Number(get('year')),
    monthDay: `${get('month')}-${get('day')}`,
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: get('weekday'),
  }
}

function isStoreOpenForBirthdayGreeting(settings: StoreSettings, now: Date) {
  if (settings.store_hours) {
    return evaluateStoreHours(settings.store_hours, now).is_open_now === true
  }
  const parts = zonedParts(now)
  const weekend = parts.weekday === 'Sat' || parts.weekday === 'Sun'
  return !weekend && parts.hour >= BUSINESS_START_HOUR && parts.hour < BUSINESS_END_HOUR
}

function birthdayEnabledFromStoreSettings(settingsJson: Json | null | undefined) {
  const settings = ((settingsJson || {}) as StoreSettings) || {}
  if (settings.whatsapp_automation?.enabled === false) return false
  return buildBirthdayGreetingSettings(settings.whatsapp_automation?.birthday_greeting).enabled
}

async function loadActiveChannels() {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_store_channels') as any)
    .select('id, tenant_id, store_id, instance_key, phone_number, is_active, connection_status, stores(settings)')
    .eq('provider', 'evolution')
    .eq('is_active', true)
    .eq('connection_status', 'connected')

  if (error) throw error
  return (data ?? []) as ChannelRow[]
}

async function loadForcedHumanPhones(channelId: number): Promise<string[]> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_customer_control') as any)
    .select('remote_phone')
    .eq('channel_id', channelId)
    .eq('mode', 'force_human')

  if (error) throw error

  return (data ?? [])
    .map((row: { remote_phone?: string | null }) => row.remote_phone)
    .filter((phone: string | null | undefined): phone is string => Boolean(phone))
}

async function loadBirthdayOptOutPhones(storeId: number): Promise<string[]> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_message_preferences') as any)
    .select('remote_phone')
    .eq('store_id', storeId)
    .eq('birthday_greetings_enabled', false)

  if (error) throw error

  return (data ?? [])
    .map((row: { remote_phone?: string | null }) => row.remote_phone)
    .filter((phone: string | null | undefined): phone is string => Boolean(phone))
}

async function loadBirthdayCustomers(storeId: number, targetMonthDay: string): Promise<BirthdayCustomerRow[]> {
  const supabase = createAdminClient()
  const pageSize = 1000
  const matches: BirthdayCustomerRow[] = []

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await (supabase.from('customers') as any)
      .select('id, full_name, phone, fone_movel, birth_date')
      .eq('store_id', storeId)
      .not('birth_date', 'is', null)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)

    if (error) throw error
    const rows = (data ?? []) as BirthdayCustomerRow[]
    for (const row of rows) {
      if (matchesBirthdayMonthDay(row.birth_date, targetMonthDay)) {
        matches.push(row)
      }
    }
    if (rows.length < pageSize) break
  }

  return matches
}

async function loadCustomerForDispatch(storeId: number, customerId: number) {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('customers') as any)
    .select('id, full_name, phone, fone_movel, birth_date')
    .eq('id', customerId)
    .eq('store_id', storeId)
    .maybeSingle()

  if (error) throw error
  return data as BirthdayCustomerRow | null
}

async function isCustomerForcedToHuman(channelId: number, phone: string) {
  const forcedHumanPhones = await loadForcedHumanPhones(channelId)
  return forcedHumanPhones.some((forcedPhone) => phonesMatch(forcedPhone, phone))
}

async function automationSendRequest(payload: {
  instanceKey: string
  phone: string
  text: string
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

async function markBirthdayConversationContext(
  greeting: GreetingRow,
  outboundMessageId: number,
  sentAtIso: string,
  messageText: string
) {
  await recordAutomatedOutboundConversationContext({
    tenantId: greeting.tenant_id,
    storeId: greeting.store_id,
    channelId: greeting.channel_id,
    remotePhone: greeting.remote_phone,
    sentAtIso,
    retentionMs: BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS,
    messageText,
    metadata: {
      reason: 'birthday_greeting_sent',
      greetingId: greeting.id,
      lastAction: 'birthday_greeting',
      lastOutboundType: 'birthday_greeting',
      lastDecisionAt: sentAtIso,
      birthdayGreetingContext: {
        greetingId: greeting.id,
        customerId: greeting.customer_id,
        outboundMessageId,
        sentAt: sentAtIso,
        expiresAt: new Date(Date.parse(sentAtIso) + BIRTHDAY_GREETING_OPT_OUT_FALLBACK_MS).toISOString(),
        birthdayDate: greeting.birthday_date.slice(0, 10),
        birthdayYear: greeting.birthday_year,
      },
    },
  })
}

async function scheduleBirthdayGreetings(now: Date, dryRun: boolean) {
  const supabase = createAdminClient()
  const channels = await loadActiveChannels()
  const parts = zonedParts(now)
  let scheduled = 0
  let alreadyScheduled = 0

  for (const channel of channels) {
    const storeSettings = ((channel.stores?.settings || {}) as StoreSettings) || {}
    if (storeSettings.whatsapp_automation?.enabled === false) continue

    const birthdaySettings = buildBirthdayGreetingSettings(storeSettings.whatsapp_automation?.birthday_greeting)
    if (!birthdaySettings.enabled) continue
    if (!isStoreOpenForBirthdayGreeting(storeSettings, now)) continue

    const [forcedHumanPhones, optedOutPhones, customers] = await Promise.all([
      loadForcedHumanPhones(channel.id),
      loadBirthdayOptOutPhones(channel.store_id),
      loadBirthdayCustomers(channel.store_id, parts.monthDay),
    ])

    const seenPhones: string[] = []
    let channelSequence = 0

    for (const customer of customers) {
      const phone = toEvolutionNumber(customer.fone_movel || customer.phone)
      if (!phone) continue
      if (seenPhones.some((seen) => phonesMatch(seen, phone))) continue
      if (forcedHumanPhones.some((forced) => phonesMatch(forced, phone))) continue
      if (optedOutPhones.some((optedOut) => phonesMatch(optedOut, phone))) continue

      seenPhones.push(phone)

      if (dryRun) {
        scheduled += 1
        continue
      }

      const scheduledFor = new Date(now.getTime() + channelSequence * SCHEDULE_SPACING_MINUTES * 60 * 1000)
      const messageText = renderBirthdayGreetingMessage(birthdaySettings.template, {
        customerName: customer.full_name,
      })

      const { error } = await (supabase.from('whatsapp_birthday_greetings') as any)
        .insert({
          tenant_id: channel.tenant_id,
          store_id: channel.store_id,
          channel_id: channel.id,
          customer_id: customer.id,
          remote_phone: phone,
          birthday_year: parts.year,
          birthday_date: parts.date,
          scheduled_for: scheduledFor.toISOString(),
          status: 'scheduled',
          message_text: messageText,
          payload: {
            customerName: customer.full_name,
            birthdayYear: parts.year,
            birthdayDate: parts.date,
          },
        })

      if (error?.code === '23505') {
        alreadyScheduled += 1
        continue
      }
      if (error) throw error

      scheduled += 1
      channelSequence += 1
    }
  }

  return {
    targetDate: parts.date,
    scheduled,
    alreadyScheduled,
  }
}

async function dispatchDueBirthdayGreetings(now: Date, limit = DEFAULT_DISPATCH_LIMIT) {
  const supabase = createAdminClient()
  const parts = zonedParts(now)
  const { data, error } = await (supabase.from('whatsapp_birthday_greetings') as any)
    .select('id, tenant_id, store_id, channel_id, customer_id, remote_phone, birthday_year, birthday_date, message_text, status, scheduled_for, outbound_message_id, payload, whatsapp_store_channels(instance_key), stores(settings)')
    .eq('status', 'scheduled')
    .eq('birthday_date', parts.date)
    .lte('scheduled_for', now.toISOString())
    .order('scheduled_for', { ascending: true })
    .limit(limit)

  if (error) throw error

  let attempted = 0
  let sent = 0
  let failed = 0

  for (const greeting of (data ?? []) as GreetingRow[]) {
    const storeSettings = ((greeting.stores?.settings || {}) as StoreSettings) || {}
    if (!isStoreOpenForBirthdayGreeting(storeSettings, now)) {
      continue
    }

    const { data: claimed, error: claimError } = await (supabase.from('whatsapp_birthday_greetings') as any)
      .update({
        status: 'sending',
        updated_at: new Date().toISOString(),
        error_message: null,
      })
      .eq('id', greeting.id)
      .eq('status', 'scheduled')
      .select('id')
      .maybeSingle()

    if (claimError) throw claimError
    if (!claimed?.id) continue

    attempted += 1

    if (!birthdayEnabledFromStoreSettings(greeting.stores?.settings)) {
      await (supabase.from('whatsapp_birthday_greetings') as any)
        .update({
          status: 'cancelled',
          error_message: 'Automação de aniversário desativada antes do envio.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', greeting.id)
      continue
    }

    if (await isCustomerForcedToHuman(greeting.channel_id, greeting.remote_phone)) {
      await (supabase.from('whatsapp_birthday_greetings') as any)
        .update({
          status: 'cancelled',
          error_message: 'Cliente em atendimento manual no momento do envio.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', greeting.id)
      continue
    }

    const optedOutPhones = await loadBirthdayOptOutPhones(greeting.store_id)
    if (optedOutPhones.some((optedOutPhone) => phonesMatch(optedOutPhone, greeting.remote_phone))) {
      await (supabase.from('whatsapp_birthday_greetings') as any)
        .update({
          status: 'cancelled',
          error_message: 'Cliente solicitou não receber mensagens de aniversário por WhatsApp.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', greeting.id)
      continue
    }

    const instanceKey = greeting.whatsapp_store_channels?.instance_key
    if (!instanceKey) {
      await (supabase.from('whatsapp_birthday_greetings') as any)
        .update({
          status: 'failed',
          error_message: 'Canal WhatsApp sem instance_key.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', greeting.id)
      failed += 1
      continue
    }

    const currentCustomer = await loadCustomerForDispatch(greeting.store_id, greeting.customer_id)
    const currentBirthdaySettings = buildBirthdayGreetingSettings(storeSettings.whatsapp_automation?.birthday_greeting)
    const currentMessageText = renderBirthdayGreetingMessage(currentBirthdaySettings.template, {
      customerName: currentCustomer?.full_name || String((greeting.payload as any)?.customerName || 'cliente'),
    })

    await (supabase.from('whatsapp_birthday_greetings') as any)
      .update({
        message_text: currentMessageText,
        updated_at: new Date().toISOString(),
      })
      .eq('id', greeting.id)

    const { data: outbound, error: outboundError } = await (supabase.from('whatsapp_outbound_messages') as any)
      .insert({
        tenant_id: greeting.tenant_id,
        store_id: greeting.store_id,
        channel_id: greeting.channel_id,
        inbound_message_id: null,
        remote_phone: greeting.remote_phone,
        message_text: currentMessageText,
        message_type: 'birthday_greeting',
        status: 'pending',
        payload: {
          greetingId: greeting.id,
          customerId: greeting.customer_id,
          birthdayYear: greeting.birthday_year,
          birthdayDate: greeting.birthday_date,
        },
      })
      .select('id')
      .single()

    if (outboundError) throw outboundError

    await (supabase.from('whatsapp_birthday_greetings') as any)
      .update({
        outbound_message_id: outbound.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', greeting.id)

    try {
      await automationSendRequest({
        instanceKey,
        phone: greeting.remote_phone,
        text: currentMessageText,
        outboundMessageId: outbound.id,
      })

      const sentAtIso = new Date().toISOString()
      await (supabase.from('whatsapp_birthday_greetings') as any)
        .update({
          status: 'sent',
          sent_at: sentAtIso,
          updated_at: sentAtIso,
        })
        .eq('id', greeting.id)

      try {
        await markBirthdayConversationContext(greeting, outbound.id, sentAtIso, currentMessageText)
      } catch (contextError) {
        console.error('[WhatsApp] Aniversário enviado, mas o contexto da conversa não foi salvo.', {
          greetingId: greeting.id,
          reason: contextError instanceof Error ? contextError.name : 'unknown',
        })
      }

      sent += 1
    } catch (sendError) {
      await (supabase.from('whatsapp_birthday_greetings') as any)
        .update({
          status: 'failed',
          error_message: sendError instanceof Error ? sendError.message : String(sendError),
          updated_at: new Date().toISOString(),
        })
        .eq('id', greeting.id)

      failed += 1
    }
  }

  return { attempted, sent, failed }
}

export async function runBirthdayGreetingJob(options?: {
  now?: Date
  dryRun?: boolean
  limit?: number
}): Promise<BirthdayGreetingJobResult> {
  const now = options?.now ?? new Date()
  const dryRun = options?.dryRun === true
  const limit = Math.max(1, Math.min(20, Number(options?.limit || DEFAULT_DISPATCH_LIMIT)))

  const scheduledResult = await scheduleBirthdayGreetings(now, dryRun)
  if (dryRun) {
    return {
      ok: true,
      skipped: 'dry_run',
      targetDate: scheduledResult.targetDate,
      scheduled: scheduledResult.scheduled,
      alreadyScheduled: scheduledResult.alreadyScheduled,
      dispatch: { attempted: 0, sent: 0, failed: 0 },
    }
  }

  const dispatch = await dispatchDueBirthdayGreetings(now, limit)
  return {
    ok: true,
    targetDate: scheduledResult.targetDate,
    scheduled: scheduledResult.scheduled,
    alreadyScheduled: scheduledResult.alreadyScheduled,
    dispatch,
  }
}
