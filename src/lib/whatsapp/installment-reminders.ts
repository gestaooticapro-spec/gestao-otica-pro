/* eslint-disable @typescript-eslint/no-explicit-any */

import { Json } from '@/lib/database.types'
import { createAdminClient } from '@/lib/supabase/admin'
import { getInstallmentOutstanding } from '@/lib/installment-balance'
import { getStoreModules, StoreSettings, WhatsAppInstallmentDueReminderSettings } from '@/lib/store-modules'
import { getPhoneVariants, phonesMatch, toEvolutionNumber } from '@/lib/whatsapp/phone'
import { recordAutomatedOutboundConversationContext } from '@/lib/whatsapp/automated-conversation-context'
import { isOperatorPauseActive } from '@/lib/whatsapp/human-control-policy'
import { currentCollection } from './collection-message'

const SAO_PAULO_TIME_ZONE = 'America/Sao_Paulo'
const DEFAULT_DAYS_BEFORE_DUE = 2
const BUSINESS_START_HOUR = 9
const BUSINESS_END_HOUR = 18
const SCHEDULE_SPACING_MINUTES = 5
const DEFAULT_DISPATCH_LIMIT = 1
const PAYMENT_REMINDER_CONTEXT_MS = 48 * 60 * 60 * 1000
const STORE_ONE_INSTALLMENT_REMINDER_TEST_ID = 2838
const STORE_ONE_APARECIDA_CONVERSATION_TEST_KEY = 'store1-aparecida-reminder-context-20261002'

const LEGACY_INSTALLMENT_DUE_REMINDER_TEMPLATE = [
  'Olá, {nome}! Passando para lembrar que a parcela {numero_parcela} do {paciente} vence em {data_vencimento}.',
  '',
  'Se já estiver tudo certo, pode desconsiderar esta mensagem. Qualquer dúvida, nossa equipe está por aqui para ajudar.',
].join('\n')

export const DEFAULT_INSTALLMENT_DUE_REMINDER_TEMPLATE = [
  'Olá, {nome}! Esta é uma mensagem automática da ótica.',
  '',
  'Passando para lembrar que a parcela {numero_parcela} do {paciente} vence em {data_vencimento}.',
  '',
  'Se já estiver tudo certo, pode desconsiderar esta mensagem. Qualquer dúvida, nossa equipe está por aqui para ajudar.',
  '',
  'Para não receber mais lembretes de vencimento por WhatsApp, responda PARAR.',
].join('\n')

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

type InstallmentRow = {
  id: number
  financiamento_id: number
  numero_parcela: number
  data_vencimento: string
  valor_parcela: number
  valor_pago?: number | null
  valor_transferido_entrada?: number | null
  valor_transferido_saida?: number | null
  valor_renegociado_saida?: number | null
  status: string
  customer_id: number
  store_id: number
  customers?: {
    id: number
    full_name: string
    phone: string | null
    fone_movel: string | null
  } | null
  financiamento_loja?: {
    venda_id: number | null
    quantidade_parcelas: number | null
    vendas?: {
      status: string | null
    } | null
  } | null
}

type ServiceOrderPatientRow = {
  venda_id: number
  dependente_id: number | null
  dependentes?: {
    full_name: string
  } | null
}

type ReminderRow = {
  id: number
  tenant_id: string
  store_id: number
  channel_id: number
  installment_id: number
  customer_id: number
  remote_phone: string
  due_date: string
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

async function isCustomerForcedToHuman(channelId: number, phone: string) {
  const forcedHumanPhones = await loadForcedHumanPhones(channelId)
  return forcedHumanPhones.some((forcedPhone: string) => phonesMatch(forcedPhone, phone))
}

async function loadInstallmentReminderOptOutPhones(storeId: number): Promise<string[]> {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('whatsapp_message_preferences') as any)
    .select('remote_phone')
    .eq('store_id', storeId)
    .eq('installment_reminders_enabled', false)

  if (error) throw error

  return (data ?? [])
    .map((row: { remote_phone?: string | null }) => row.remote_phone)
    .filter((phone: string | null | undefined): phone is string => Boolean(phone))
}

async function markReminderConversationContext(
  reminder: ReminderRow,
  outboundMessageId: number,
  sentAtIso: string,
  metadata: {
    messageText: string
    dueDate: string
    amount: number | null
    installmentNumber: number | null
    totalInstallments: number | null
  }
) {
  await recordAutomatedOutboundConversationContext({
    tenantId: reminder.tenant_id,
    storeId: reminder.store_id,
    channelId: reminder.channel_id,
    remotePhone: reminder.remote_phone,
    sentAtIso,
    retentionMs: PAYMENT_REMINDER_CONTEXT_MS,
    messageText: metadata.messageText,
    metadata: {
      reason: 'installment_due_reminder_sent',
      reminderId: reminder.id,
      lastAction: 'installment_due_reminder',
      lastOutboundType: 'installment_due_reminder',
      lastDecisionAt: sentAtIso,
      paymentReminderContext: {
        reminderId: reminder.id,
        installmentId: reminder.installment_id,
        customerId: reminder.customer_id,
        outboundMessageId,
        sentAt: sentAtIso,
        expiresAt: new Date(Date.parse(sentAtIso) + PAYMENT_REMINDER_CONTEXT_MS).toISOString(),
        dueDate: metadata.dueDate,
        amount: metadata.amount,
        installmentNumber: metadata.installmentNumber,
        totalInstallments: metadata.totalInstallments,
      },
    },
  })
}

export type InstallmentReminderJobResult = {
  ok: true
  skipped?: string
  targetDate?: string
  targetDates?: string[]
  scheduled: number
  alreadyScheduled: number
  dispatch: {
    attempted: number
    sent: number
    failed: number
  }
}

export function buildInstallmentDueReminderSettings(
  saved: WhatsAppInstallmentDueReminderSettings | undefined
): Required<WhatsAppInstallmentDueReminderSettings> {
  const rawTemplate = saved?.template?.trim()
  const template = !rawTemplate || rawTemplate === LEGACY_INSTALLMENT_DUE_REMINDER_TEMPLATE
    ? DEFAULT_INSTALLMENT_DUE_REMINDER_TEMPLATE
    : rawTemplate

  return {
    enabled: saved?.enabled === true,
    template,
    days_before_due: saved?.days_before_due || DEFAULT_DAYS_BEFORE_DUE,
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
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: get('weekday'),
  }
}

function addDaysToDateString(date: string, days: number) {
  const base = new Date(`${date}T12:00:00Z`)
  base.setUTCDate(base.getUTCDate() + days)
  return base.toISOString().slice(0, 10)
}

export function getInstallmentReminderTargetDates(today: string, daysBeforeDue: number) {
  return [...new Set(
    [daysBeforeDue, 1]
      .filter((days) => Number.isFinite(days) && days > 0)
      .map((days) => addDaysToDateString(today, days))
  )]
}

function isBusinessTime(now: Date) {
  const parts = zonedParts(now)
  const weekend = parts.weekday === 'Sat' || parts.weekday === 'Sun'
  return !weekend && parts.hour >= BUSINESS_START_HOUR && parts.hour < BUSINESS_END_HOUR
}

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || fullName
}

function formatDatePtBr(dateValue: string) {
  const date = new Date(`${dateValue.slice(0, 10)}T12:00:00Z`)
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function replaceMarkers(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value),
    template
  )
}

function patientText(customerName: string, dependentName: string | null) {
  if (!dependentName || dependentName.trim() === customerName.trim()) return 'seu óculos'
  return `óculos de ${dependentName.trim()}`
}

function buildMessage(
  template: string,
  installment: InstallmentRow,
  dependentName: string | null
) {
  const customerName = installment.customers?.full_name || 'cliente'
  const totalInstallments = installment.financiamento_loja?.quantidade_parcelas
  const parcelaLabel = totalInstallments
    ? `${installment.numero_parcela}/${totalInstallments}`
    : `${installment.numero_parcela}`

  return replaceMarkers(template, {
    nome: firstName(customerName),
    titular: customerName,
    paciente: patientText(customerName, dependentName),
    numero_parcela: parcelaLabel,
    data_vencimento: formatDatePtBr(installment.data_vencimento),
    valor_parcela: getInstallmentOutstanding(installment).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }),
  })
}

function reminderSettingsFromChannel(channel: ChannelRow) {
  const settings = ((channel.stores?.settings || {}) as StoreSettings) || {}
  if (settings.whatsapp_automation?.enabled === false) return null

  const modules = getStoreModules(settings)
  if (!modules.installments) return null

  const reminderSettings = buildInstallmentDueReminderSettings(
    settings.whatsapp_automation?.installment_due_reminder
  )
  return reminderSettings.enabled ? reminderSettings : null
}

function reminderEnabledFromStoreSettings(settingsJson: Json | null | undefined) {
  const settings = ((settingsJson || {}) as StoreSettings) || {}
  if (settings.whatsapp_automation?.enabled === false) return false

  const modules = getStoreModules(settings)
  if (!modules.installments) return false

  return buildInstallmentDueReminderSettings(
    settings.whatsapp_automation?.installment_due_reminder
  ).enabled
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

async function loadDueInstallments(storeId: number, targetDate: string) {
  const supabase = createAdminClient()
  const nextDate = addDaysToDateString(targetDate, 1)
  const { data, error } = await (supabase.from('financiamento_parcelas') as any)
    .select(`
      id,
      financiamento_id,
      numero_parcela,
      data_vencimento,
      valor_parcela,
      valor_pago,
      valor_transferido_entrada,
      valor_transferido_saida,
      valor_renegociado_saida,
      status,
      customer_id,
      store_id,
      customers ( id, full_name, phone, fone_movel ),
      financiamento_loja ( venda_id, quantidade_parcelas, vendas!financiamento_loja_venda_id_fkey ( status ) )
    `)
    .eq('store_id', storeId)
    .in('status', ['Pendente', 'pendente'])
    .gt('valor_parcela', 0.01)
    .gte('data_vencimento', targetDate)
    .lt('data_vencimento', nextDate)
    .order('data_vencimento', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw error
  return ((data ?? []) as InstallmentRow[]).filter((installment) =>
    String(installment.financiamento_loja?.vendas?.status || '').toLowerCase() !== 'cancelada'
  )
}

async function loadInstallmentForDispatch(storeId: number, installmentId: number) {
  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('financiamento_parcelas') as any)
    .select(`
      id,
      financiamento_id,
      numero_parcela,
      data_vencimento,
      valor_parcela,
      valor_pago,
      valor_transferido_entrada,
      valor_transferido_saida,
      valor_renegociado_saida,
      status,
      customer_id,
      store_id,
      customers ( id, full_name, phone, fone_movel ),
      financiamento_loja ( venda_id, quantidade_parcelas, vendas!financiamento_loja_venda_id_fkey ( status ) )
    `)
    .eq('id', installmentId)
    .eq('store_id', storeId)
    .maybeSingle()

  if (error) throw error
  return data as InstallmentRow | null
}

async function loadPatientNames(storeId: number, vendaIds: number[]) {
  if (vendaIds.length === 0) return new Map<number, string | null>()

  const supabase = createAdminClient()
  const { data, error } = await (supabase.from('service_orders') as any)
    .select('venda_id, dependente_id, dependentes(full_name)')
    .eq('store_id', storeId)
    .in('venda_id', vendaIds)
    .order('created_at', { ascending: true })

  if (error) throw error

  const names = new Map<number, string | null>()
  for (const row of (data ?? []) as ServiceOrderPatientRow[]) {
    if (!names.has(row.venda_id)) {
      names.set(row.venda_id, row.dependentes?.full_name ?? null)
    }
  }
  return names
}

async function scheduleReminders(now: Date) {
  const supabase = createAdminClient()
  const channels = await loadActiveChannels()
  const today = zonedParts(now).date
  const targetDates = new Set<string>()
  let scheduled = 0
  let alreadyScheduled = 0

  for (const channel of channels) {
    const settings = reminderSettingsFromChannel(channel)
    if (!settings) continue
    const forcedHumanPhones = await loadForcedHumanPhones(channel.id)
    const optedOutPhones = await loadInstallmentReminderOptOutPhones(channel.store_id)

    const reminderTargetDates = getInstallmentReminderTargetDates(today, settings.days_before_due)
    const installmentsWithTargetDate: Array<InstallmentRow & { reminderTargetDate: string }> = []

    for (const targetDate of reminderTargetDates) {
      targetDates.add(targetDate)

      const installments = await loadDueInstallments(channel.store_id, targetDate)
      installmentsWithTargetDate.push(
        ...installments.map((installment) => ({
          ...installment,
          reminderTargetDate: targetDate,
        }))
      )
    }

    const patientNames = await loadPatientNames(
      channel.store_id,
      [...new Set(
        installmentsWithTargetDate
          .map((installment) => installment.financiamento_loja?.venda_id)
          .filter((value): value is number => Number.isFinite(value))
      )]
    )

    let channelSequence = 0
    for (const installment of installmentsWithTargetDate) {
      const phone = toEvolutionNumber(installment.customers?.fone_movel || installment.customers?.phone)
      if (!phone) continue
      if (forcedHumanPhones.some((forcedPhone: string) => phonesMatch(forcedPhone, phone))) continue
      if (optedOutPhones.some((optedOutPhone) => phonesMatch(optedOutPhone, phone))) continue

      const scheduledFor = new Date(now.getTime() + channelSequence * SCHEDULE_SPACING_MINUTES * 60 * 1000)
      const vendaId = installment.financiamento_loja?.venda_id ?? null
      const messageText = buildMessage(settings.template, installment, vendaId ? patientNames.get(vendaId) ?? null : null)

      const { error } = await (supabase.from('whatsapp_installment_reminders') as any)
        .insert({
          tenant_id: channel.tenant_id,
          store_id: channel.store_id,
          channel_id: channel.id,
          installment_id: installment.id,
          customer_id: installment.customer_id,
          remote_phone: phone,
          due_date: installment.data_vencimento.slice(0, 10),
          scheduled_for: scheduledFor.toISOString(),
          status: 'scheduled',
          message_text: messageText,
          payload: {
            vendaId,
            financiamentoId: installment.financiamento_id,
            numeroParcela: installment.numero_parcela,
            totalParcelas: installment.financiamento_loja?.quantidade_parcelas ?? null,
            valorParcela: getInstallmentOutstanding(installment),
            targetDate: installment.reminderTargetDate,
            daysBeforeDue: Math.max(
              1,
              Math.round(
                (
                  new Date(`${installment.data_vencimento.slice(0, 10)}T12:00:00Z`).getTime()
                  - new Date(`${today}T12:00:00Z`).getTime()
                ) / 86_400_000
              )
            ),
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
    targetDate: addDaysToDateString(today, DEFAULT_DAYS_BEFORE_DUE),
    targetDates: [...targetDates],
    scheduled,
    alreadyScheduled,
  }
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

async function dispatchDueReminders(
  now: Date,
  limit = DEFAULT_DISPATCH_LIMIT,
  onlyReminderId?: number
) {
  const supabase = createAdminClient()
  let query = (supabase.from('whatsapp_installment_reminders') as any)
    .select('id, tenant_id, store_id, channel_id, installment_id, customer_id, remote_phone, due_date, message_text, status, scheduled_for, outbound_message_id, payload, whatsapp_store_channels(instance_key), stores(settings)')
    .eq('status', 'scheduled')
    .lte('scheduled_for', now.toISOString())
    .order('scheduled_for', { ascending: true })
  if (onlyReminderId) query = query.eq('id', onlyReminderId)
  const { data, error } = await query.limit(limit)

  if (error) throw error

  let attempted = 0
  let sent = 0
  let failed = 0

  for (const reminder of (data ?? []) as ReminderRow[]) {
    let currentMessageText = reminder.message_text
    let currentPayload = reminder.payload
    const { data: claimedReminder, error: claimError } = await (supabase.from('whatsapp_installment_reminders') as any)
      .update({
        status: 'sending',
        updated_at: new Date().toISOString(),
        error_message: null,
      })
      .eq('id', reminder.id)
      .eq('status', 'scheduled')
      .select('id')
      .maybeSingle()

    if (claimError) throw claimError
    if (!claimedReminder?.id) {
      continue
    }

    attempted += 1
    if (!reminderEnabledFromStoreSettings(reminder.stores?.settings)) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({ status: 'cancelled', error_message: 'Automacao de vencimento desativada antes do envio.' })
        .eq('id', reminder.id)
      continue
    }

    const currentInstallment = await loadInstallmentForDispatch(reminder.store_id, reminder.installment_id)
    const currentOutstanding = currentInstallment ? getInstallmentOutstanding(currentInstallment) : 0
    const saleCancelled = String(currentInstallment?.financiamento_loja?.vendas?.status || '').toLowerCase() === 'cancelada'
    if (!currentInstallment || saleCancelled || String(currentInstallment.status || '').toLowerCase() !== 'pendente' || currentOutstanding <= 0) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({
          status: 'cancelled',
          error_message: saleCancelled
            ? 'Venda cancelada antes do envio.'
            : 'Parcela quitada ou indisponivel antes do envio.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', reminder.id)
      continue
    }

    // Uma fila atrasada de pré-vencimento não autoriza uma cobrança pós-vencimento.
    if (currentInstallment.data_vencimento.slice(0, 10) < zonedParts(now).date) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({ status: 'cancelled', error_message: 'Prazo do aviso de vencimento expirado.' })
        .eq('id', reminder.id)
      continue
    }
    const currentSettings = ((reminder.stores?.settings || {}) as StoreSettings) || {}
    const currentReminderSettings = buildInstallmentDueReminderSettings(
      currentSettings.whatsapp_automation?.installment_due_reminder
    )
    const currentVendaId = currentInstallment.financiamento_loja?.venda_id ?? null
    const currentPatientNames = currentVendaId
      ? await loadPatientNames(reminder.store_id, [currentVendaId])
      : new Map<number, string | null>()
    currentMessageText = buildMessage(
      currentReminderSettings.template,
      currentInstallment,
      currentVendaId ? currentPatientNames.get(currentVendaId) ?? null : null
    )
    const previousPayload = currentPayload && typeof currentPayload === 'object' && !Array.isArray(currentPayload)
      ? currentPayload as Record<string, Json | undefined>
      : {}
    currentPayload = {
      ...previousPayload,
      vendaId: currentVendaId,
      financiamentoId: currentInstallment.financiamento_id,
      numeroParcela: currentInstallment.numero_parcela,
      totalParcelas: currentInstallment.financiamento_loja?.quantidade_parcelas ?? null,
      valorParcela: currentOutstanding,
      targetDate: currentInstallment.data_vencimento.slice(0, 10),
    }
    await (supabase.from('whatsapp_installment_reminders') as any)
      .update({
        message_text: currentMessageText,
        payload: currentPayload,
        due_date: currentInstallment.data_vencimento.slice(0, 10),
        updated_at: new Date().toISOString(),
      })
      .eq('id', reminder.id)

    if (await isCustomerForcedToHuman(reminder.channel_id, reminder.remote_phone)) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({
          status: 'cancelled',
          error_message: 'Cliente em atendimento manual no momento do envio.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', reminder.id)
      continue
    }

    const instanceKey = reminder.whatsapp_store_channels?.instance_key
    if (!instanceKey) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({ status: 'failed', error_message: 'Canal WhatsApp sem instance_key.' })
        .eq('id', reminder.id)
      failed += 1
      continue
    }

    const optedOutPhones = await loadInstallmentReminderOptOutPhones(reminder.store_id)
    if (optedOutPhones.some((optedOutPhone) => phonesMatch(optedOutPhone, reminder.remote_phone))) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({
          status: 'cancelled',
          error_message: 'Cliente solicitou não receber lembretes de vencimento por WhatsApp.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', reminder.id)
      continue
    }

    const { data: outbound, error: outboundError } = await (supabase.from('whatsapp_outbound_messages') as any)
      .insert({
        tenant_id: reminder.tenant_id,
        store_id: reminder.store_id,
        channel_id: reminder.channel_id,
        inbound_message_id: null,
        remote_phone: reminder.remote_phone,
        message_text: currentMessageText,
        message_type: 'installment_due_reminder',
        status: 'pending',
        payload: {
          reminderId: reminder.id,
          installmentId: reminder.installment_id,
          customerId: reminder.customer_id,
        },
      })
      .select('id')
      .single()

    if (outboundError) throw outboundError

    await (supabase.from('whatsapp_installment_reminders') as any)
      .update({
        outbound_message_id: outbound.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reminder.id)

    try {
      await automationSendRequest({
        instanceKey,
        phone: reminder.remote_phone,
        text: currentMessageText,
        outboundMessageId: outbound.id,
      })

      const sentAtIso = new Date().toISOString()
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({
          status: 'sent',
          sent_at: sentAtIso,
          updated_at: sentAtIso,
        })
        .eq('id', reminder.id)

      try {
        await markReminderConversationContext(reminder, outbound.id, sentAtIso, {
          messageText: currentMessageText,
          dueDate: currentInstallment.data_vencimento.slice(0, 10),
          amount: typeof (currentPayload as any)?.valorParcela === 'number'
            ? (currentPayload as any).valorParcela
            : null,
          installmentNumber: typeof (currentPayload as any)?.numeroParcela === 'number'
            ? (currentPayload as any).numeroParcela
            : null,
          totalInstallments: typeof (currentPayload as any)?.totalParcelas === 'number'
            ? (currentPayload as any).totalParcelas
            : null,
        })
      } catch (contextError) {
        console.error('[WhatsApp] Lembrete enviado, mas o contexto da conversa nao foi salvo.', {
          reminderId: reminder.id,
          reason: contextError instanceof Error ? contextError.name : 'unknown',
        })
      }

      sent += 1
    } catch (sendError) {
      await (supabase.from('whatsapp_installment_reminders') as any)
        .update({
          status: 'failed',
          error_message: sendError instanceof Error ? sendError.message : String(sendError),
          updated_at: new Date().toISOString(),
        })
        .eq('id', reminder.id)

      failed += 1
    }
  }

  return { attempted, sent, failed }
}

export type InstallmentReminderTestReason =
  | 'invalid_recipient'
  | 'channel_unavailable_or_ambiguous'
  | 'reminder_disabled'
  | 'outside_business_hours'
  | 'installment_not_found'
  | 'installment_not_eligible'
  | 'recipient_mismatch'
  | 'recipient_opted_out'
  | 'human_control_active'
  | 'reminder_already_exists'
  | 'failed'
  | 'cancelled'
  | 'delivery_pending_review'

export type InstallmentReminderTestResult =
  | { outcome: 'accepted'; reminderId: number; installmentId: number }
  | { outcome: 'not_sent'; reason: InstallmentReminderTestReason }

export type InstallmentReminderConversationTestReason =
  | 'invalid_recipient'
  | 'channel_unavailable_or_ambiguous'
  | 'reminder_disabled'
  | 'outside_business_hours'
  | 'installment_not_found'
  | 'installment_not_eligible'
  | 'recipient_mismatch'
  | 'recipient_opted_out'
  | 'human_control_active'
  | 'test_already_sent'
  | 'delivery_pending_review'

export type InstallmentReminderConversationTestResult =
  | { outcome: 'accepted'; outboundMessageId: number; installmentId: number; contextSaved: boolean }
  | { outcome: 'not_sent'; reason: InstallmentReminderConversationTestReason }

/**
 * Sends one explicitly labeled conversation probe for the reserved Store 1 installment.
 * It does not create or modify a billing reminder row, and its fixed test key prevents repeats.
 */
export async function triggerStoreOneInstallmentReminderConversationTest(input: {
  expectedRecipient: string
}, now = new Date()): Promise<InstallmentReminderConversationTestResult> {
  const expectedDigits = input.expectedRecipient.replace(/\D/g, '')
  const expectedPhone = toEvolutionNumber(input.expectedRecipient)
  if (expectedDigits.length < 10 || !expectedPhone) {
    return { outcome: 'not_sent', reason: 'invalid_recipient' }
  }

  if (!isBusinessTime(now)) {
    return { outcome: 'not_sent', reason: 'outside_business_hours' }
  }

  const supabase = createAdminClient()
  const { data: channels, error: channelsError } = await (supabase.from('whatsapp_store_channels') as any)
    .select('id, tenant_id, store_id, instance_key, phone_number, is_active, connection_status, stores(settings)')
    .eq('store_id', 1)
    .eq('provider', 'evolution')
    .eq('is_active', true)
    .eq('connection_status', 'connected')

  if (channelsError) throw channelsError
  if (!Array.isArray(channels) || channels.length !== 1) {
    return { outcome: 'not_sent', reason: 'channel_unavailable_or_ambiguous' }
  }

  const channel = channels[0] as ChannelRow
  const settings = reminderSettingsFromChannel(channel)
  if (!settings) return { outcome: 'not_sent', reason: 'reminder_disabled' }

  const installment = await loadInstallmentForDispatch(1, STORE_ONE_INSTALLMENT_REMINDER_TEST_ID)
  if (!installment || installment.store_id !== 1
    || !/^aparecida(?:\s|$)/i.test(installment.customers?.full_name?.trim() || '')) {
    return { outcome: 'not_sent', reason: 'installment_not_found' }
  }

  const currentOutstanding = getInstallmentOutstanding(installment)
  const dueDate = installment.data_vencimento.slice(0, 10)
  const targetDates = getInstallmentReminderTargetDates(zonedParts(now).date, settings.days_before_due)
  const saleStatus = String(installment.financiamento_loja?.vendas?.status || '').toLowerCase()
  if (String(installment.status || '').toLowerCase() !== 'pendente'
    || saleStatus === 'cancelada'
    || currentOutstanding <= 0.01
    || !targetDates.includes(dueDate)) {
    return { outcome: 'not_sent', reason: 'installment_not_eligible' }
  }

  const customerPhone = toEvolutionNumber(installment.customers?.fone_movel || installment.customers?.phone)
  if (!customerPhone) return { outcome: 'not_sent', reason: 'installment_not_eligible' }
  if (!phonesMatch(expectedPhone, customerPhone)) {
    return { outcome: 'not_sent', reason: 'recipient_mismatch' }
  }

  if (await isCustomerForcedToHuman(channel.id, customerPhone)) {
    return { outcome: 'not_sent', reason: 'human_control_active' }
  }

  const phoneVariants = [...getPhoneVariants(customerPhone)]
  const { data: states, error: statesError } = await (supabase.from('whatsapp_conversation_states') as any)
    .select('state, updated_at, expires_at, metadata')
    .eq('channel_id', channel.id)
    .in('remote_phone', phoneVariants)
  if (statesError) throw statesError
  const nowMs = now.getTime()
  const hasActiveOperatorPause = (states ?? []).some((state: {
    state: string
    updated_at: string
    expires_at: string
    metadata: Json | null
  }) => isOperatorPauseActive({
    state: state.state,
    metadata: state.metadata,
    updatedAt: state.updated_at,
    nowMs,
    pauseMs: 2 * 60 * 60 * 1000,
  }))
  if (hasActiveOperatorPause) return { outcome: 'not_sent', reason: 'human_control_active' }

  const optedOutPhones = await loadInstallmentReminderOptOutPhones(1)
  if (optedOutPhones.some((phone) => phonesMatch(phone, customerPhone))) {
    return { outcome: 'not_sent', reason: 'recipient_opted_out' }
  }

  const { data: previousTest, error: previousTestError } = await (supabase.from('whatsapp_outbound_messages') as any)
    .select('id, status')
    .eq('channel_id', channel.id)
    .eq('message_type', 'installment_due_reminder')
    .contains('payload', { testKey: STORE_ONE_APARECIDA_CONVERSATION_TEST_KEY })
    .limit(1)
    .maybeSingle()
  if (previousTestError) throw previousTestError
  if (previousTest?.id) return { outcome: 'not_sent', reason: 'test_already_sent' }

  const currentVendaId = installment.financiamento_loja?.venda_id ?? null
  const patientNames = currentVendaId
    ? await loadPatientNames(1, [currentVendaId])
    : new Map<number, string | null>()
  const regularMessage = buildMessage(
    settings.template,
    installment,
    currentVendaId ? patientNames.get(currentVendaId) ?? null : null
  )
  const messageText = regularMessage
  const sentAtIso = now.toISOString()
  const { data: outbound, error: outboundError } = await (supabase.from('whatsapp_outbound_messages') as any)
    .insert({
      tenant_id: channel.tenant_id,
      store_id: channel.store_id,
      channel_id: channel.id,
      inbound_message_id: null,
      remote_phone: customerPhone,
      message_text: messageText,
      message_type: 'installment_due_reminder',
      status: 'pending',
      payload: {
        testDispatch: true,
        testKey: STORE_ONE_APARECIDA_CONVERSATION_TEST_KEY,
        installmentId: installment.id,
        customerId: installment.customer_id,
        dueDate,
        amount: currentOutstanding,
      },
    })
    .select('id')
    .single()
  if (outboundError) throw outboundError

  try {
    await automationSendRequest({
      instanceKey: channel.instance_key,
      phone: customerPhone,
      text: messageText,
      outboundMessageId: Number(outbound.id),
    })
  } catch (sendError) {
    const detail = sendError instanceof Error ? sendError.message : String(sendError)
    await (supabase.from('whatsapp_outbound_messages') as any)
      .update({ error_message: detail.slice(0, 2000) })
      .eq('id', outbound.id)
    return { outcome: 'not_sent', reason: 'delivery_pending_review' }
  }

  let contextSaved = false
  try {
    contextSaved = await recordAutomatedOutboundConversationContext({
      tenantId: channel.tenant_id,
      storeId: channel.store_id,
      channelId: channel.id,
      remotePhone: customerPhone,
      sentAtIso,
      retentionMs: PAYMENT_REMINDER_CONTEXT_MS,
      messageText,
      metadata: {
        reason: 'installment_due_reminder_test_sent',
        lastAction: 'installment_due_reminder',
        lastOutboundType: 'installment_due_reminder',
        lastDecisionAt: sentAtIso,
        paymentReminderContext: {
          testKey: STORE_ONE_APARECIDA_CONVERSATION_TEST_KEY,
          installmentId: installment.id,
          customerId: installment.customer_id,
          outboundMessageId: Number(outbound.id),
          sentAt: sentAtIso,
          expiresAt: new Date(Date.parse(sentAtIso) + PAYMENT_REMINDER_CONTEXT_MS).toISOString(),
          dueDate,
          amount: currentOutstanding,
          installmentNumber: installment.numero_parcela,
          totalInstallments: installment.financiamento_loja?.quantidade_parcelas ?? null,
          testDispatch: true,
        },
      },
    }, supabase)
  } catch (contextError) {
    console.error('[WhatsApp] Teste de lembrete enviado, mas o contexto da conversa nao foi salvo.', {
      outboundMessageId: outbound.id,
      reason: contextError instanceof Error ? contextError.name : 'unknown',
    })
  }

  return {
    outcome: 'accepted',
    outboundMessageId: Number(outbound.id),
    installmentId: installment.id,
    contextSaved,
  }
}

/**
 * One-off, authenticated test path for Loja 1's reserved installment.
 * It inserts only this reminder and dispatches only the inserted row, never
 * running or draining the global reminder queue.
 */
export async function triggerStoreOneInstallmentReminderTest(input: {
  expectedRecipient: string
}, now = new Date()): Promise<InstallmentReminderTestResult> {
  const expectedDigits = input.expectedRecipient.replace(/\D/g, '')
  const expectedPhone = toEvolutionNumber(input.expectedRecipient)
  if (expectedDigits.length < 10 || !expectedPhone) {
    return { outcome: 'not_sent', reason: 'invalid_recipient' }
  }

  if (!isBusinessTime(now)) {
    return { outcome: 'not_sent', reason: 'outside_business_hours' }
  }

  const supabase = createAdminClient()
  const { data: channels, error: channelsError } = await (supabase.from('whatsapp_store_channels') as any)
    .select('id, tenant_id, store_id, instance_key, phone_number, is_active, connection_status, stores(settings)')
    .eq('store_id', 1)
    .eq('provider', 'evolution')
    .eq('is_active', true)
    .eq('connection_status', 'connected')

  if (channelsError) throw channelsError
  if (!Array.isArray(channels) || channels.length !== 1) {
    return { outcome: 'not_sent', reason: 'channel_unavailable_or_ambiguous' }
  }

  const channel = channels[0] as ChannelRow
  const settings = reminderSettingsFromChannel(channel)
  if (!settings) return { outcome: 'not_sent', reason: 'reminder_disabled' }

  const { data: installment, error: installmentError } = await (supabase.from('financiamento_parcelas') as any)
    .select(`
      id,
      financiamento_id,
      numero_parcela,
      data_vencimento,
      valor_parcela,
      valor_pago,
      valor_transferido_entrada,
      valor_transferido_saida,
      valor_renegociado_saida,
      status,
      customer_id,
      store_id,
      customers ( id, full_name, phone, fone_movel ),
      financiamento_loja ( venda_id, quantidade_parcelas, vendas!financiamento_loja_venda_id_fkey ( status ) )
    `)
    .eq('id', STORE_ONE_INSTALLMENT_REMINDER_TEST_ID)
    .eq('store_id', 1)
    .in('status', ['Pendente', 'pendente'])
    .gt('valor_parcela', 0.01)
    .maybeSingle()

  if (installmentError) throw installmentError
  if (!installment) return { outcome: 'not_sent', reason: 'installment_not_found' }

  const saleStatus = String(installment.financiamento_loja?.vendas?.status || '').toLowerCase()
  const currentOutstanding = getInstallmentOutstanding(installment as InstallmentRow)
  const today = zonedParts(now).date
  const targetDates = getInstallmentReminderTargetDates(today, settings.days_before_due)
  const dueDate = String(installment.data_vencimento || '').slice(0, 10)
  if (saleStatus === 'cancelada'
    || currentOutstanding <= 0.01
    || !targetDates.includes(dueDate)) {
    return { outcome: 'not_sent', reason: 'installment_not_eligible' }
  }

  const customerPhone = toEvolutionNumber(
    installment.customers?.fone_movel || installment.customers?.phone
  )
  if (!customerPhone) return { outcome: 'not_sent', reason: 'installment_not_eligible' }
  if (!phonesMatch(expectedPhone, customerPhone)) {
    return { outcome: 'not_sent', reason: 'recipient_mismatch' }
  }

  if (await isCustomerForcedToHuman(channel.id, customerPhone)) {
    return { outcome: 'not_sent', reason: 'human_control_active' }
  }

  const optedOutPhones = await loadInstallmentReminderOptOutPhones(channel.store_id)
  if (optedOutPhones.some((phone) => phonesMatch(phone, customerPhone))) {
    return { outcome: 'not_sent', reason: 'recipient_opted_out' }
  }

  const { data: existingReminder, error: existingReminderError } = await (supabase.from('whatsapp_installment_reminders') as any)
    .select('id, status')
    .eq('channel_id', channel.id)
    .eq('installment_id', STORE_ONE_INSTALLMENT_REMINDER_TEST_ID)
    .maybeSingle()

  if (existingReminderError) throw existingReminderError
  if (existingReminder?.id) {
    return { outcome: 'not_sent', reason: 'reminder_already_exists' }
  }

  const currentVendaId = installment.financiamento_loja?.venda_id ?? null
  const patientNames = currentVendaId
    ? await loadPatientNames(channel.store_id, [currentVendaId])
    : new Map<number, string | null>()
  const messageText = buildMessage(
    settings.template,
    installment as InstallmentRow,
    currentVendaId ? patientNames.get(currentVendaId) ?? null : null
  )
  const daysBeforeDue = Math.round(
    (new Date(`${dueDate}T12:00:00Z`).getTime() - new Date(`${today}T12:00:00Z`).getTime())
      / 86_400_000
  )
  const scheduledFor = now.toISOString()
  const { data: insertedReminder, error: insertError } = await (supabase.from('whatsapp_installment_reminders') as any)
    .insert({
      tenant_id: channel.tenant_id,
      store_id: channel.store_id,
      channel_id: channel.id,
      installment_id: STORE_ONE_INSTALLMENT_REMINDER_TEST_ID,
      customer_id: installment.customer_id,
      remote_phone: customerPhone,
      due_date: dueDate,
      scheduled_for: scheduledFor,
      status: 'scheduled',
      message_text: messageText,
      payload: {
        testDispatch: true,
        financingId: installment.financiamento_id,
        installmentNumber: installment.numero_parcela,
        totalInstallments: installment.financiamento_loja?.quantidade_parcelas ?? null,
        outstanding: currentOutstanding,
        targetDate: dueDate,
        daysBeforeDue,
      },
    })
    .select('id')
    .maybeSingle()

  if (insertError?.code === '23505') {
    return { outcome: 'not_sent', reason: 'reminder_already_exists' }
  }
  if (insertError) throw insertError
  if (!insertedReminder?.id) {
    return { outcome: 'not_sent', reason: 'delivery_pending_review' }
  }

  const dispatch = await dispatchDueReminders(now, 1, Number(insertedReminder.id))
  if (dispatch.sent === 1) {
    return {
      outcome: 'accepted',
      reminderId: Number(insertedReminder.id),
      installmentId: STORE_ONE_INSTALLMENT_REMINDER_TEST_ID,
    }
  }

  const { data: finalReminder, error: finalReminderError } = await (supabase.from('whatsapp_installment_reminders') as any)
    .select('status')
    .eq('id', insertedReminder.id)
    .maybeSingle()
  if (finalReminderError) throw finalReminderError
  if (finalReminder?.status === 'failed') return { outcome: 'not_sent', reason: 'failed' }
  if (finalReminder?.status === 'cancelled') return { outcome: 'not_sent', reason: 'cancelled' }
  return { outcome: 'not_sent', reason: 'delivery_pending_review' }
}

async function collectionChannel(store: number, tenant: string, phone: string) {
  const db = createAdminClient({ noStore: true })
  const { data, error } = await (db.from('whatsapp_store_channels') as any)
    .select('id,store_id,tenant_id,instance_key,stores(settings)')
    .eq('store_id', store).eq('tenant_id', tenant).eq('provider', 'evolution')
    .eq('is_active', true).eq('connection_status', 'connected').maybeSingle()
  if (error) throw error
  if (!data?.instance_key || !reminderSettingsFromChannel(data)) return null
  const blocked = await loadInstallmentReminderOptOutPhones(store)
  return blocked.some(number => phonesMatch(number, phone)) ? null : data as ChannelRow
}

export async function canScheduleCollection(store: number, tenant: string, phone: string) {
  return !!await collectionChannel(store, tenant, phone)
}

async function dispatchCollection(now: Date) {
  const db = createAdminClient({ noStore: true })
  const history = () => db.from('cobranca_historico') as any
  const day = zonedParts(now).date
  const { data: due, error } = await history().select('id,proxima_acao')
    .eq('whatsapp_status', 'scheduled').lte('proxima_acao', day)
    .order('proxima_acao').order('id').limit(1).maybeSingle()
  if (error) throw error
  if (!due) return
  // Somente um processo pode reservar o retorno. Nunca repetir automaticamente um envio incerto.
  const { data: row, error: claimError } = await history().update({ whatsapp_status: 'sending' })
    .eq('id', due.id).eq('whatsapp_status', 'scheduled').eq('proxima_acao', due.proxima_acao)
    .select('id,tenant_id,store_id,customer_id,venda_id,whatsapp_phone,whatsapp_installments').maybeSingle()
  if (claimError) throw claimError
  if (!row) return
  const { store_id: store, tenant_id: tenant, customer_id: customer, whatsapp_phone: phone } = row
  const finish = async (status: 'cancelled' | 'failed' | 'sent') => {
    const { error } = await history().update({ whatsapp_status: status })
      .eq('id', row.id).eq('whatsapp_status', 'sending')
    if (error) throw error
    return status
  }
  let accepted = false
  try {
    if (!row.venda_id || !phone || !row.whatsapp_installments?.length) return finish('cancelled')
    const channel = await collectionChannel(store, tenant, phone)
    if (!channel || await isCustomerForcedToHuman(channel.id, phone)) return finish('cancelled')
    const { data: states, error: stateError } = await (db.from('whatsapp_conversation_states') as any)
      .select('state,updated_at,metadata').eq('channel_id', channel.id).in('remote_phone', [...getPhoneVariants(phone)])
    if (stateError) throw stateError
    if (states.some((s: {state:string; updated_at:string; metadata:Json}) => isOperatorPauseActive({
      state: s.state, updatedAt: s.updated_at, metadata: s.metadata, nowMs: now.getTime(), pauseMs: 7200000,
    }))) return finish('cancelled')

    const { data: latest, error: latestError } = await history().select('id,proxima_acao')
      .eq('store_id', store).eq('tenant_id', tenant).eq('customer_id', customer)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle()
    if (latestError) throw latestError
    if (latest?.id !== row.id || latest.proxima_acao !== due.proxima_acao) return finish('cancelled')
    const quote = await currentCollection({ store, tenant, customer, phone, sale: row.venda_id, ids: row.whatsapp_installments })
    if (!quote || quote.day !== day) return finish('cancelled')
    const text = quote.text + '\n\nPara não receber mais lembretes, responda PARAR.'
    const { data: outbound, error: outboundError } = await (db.from('whatsapp_outbound_messages') as any)
      .insert({
        tenant_id: tenant, store_id: store, channel_id: channel.id, remote_phone: quote.phone,
        message_text: text, message_type: 'billing_reminder', status: 'pending',
        payload: { source: 'cobranca.reenvio', historyId: row.id, customerId: customer,
          installmentIds: quote.ids, amount: quote.total, day: quote.day },
      }).select('id').single()
    if (outboundError) throw outboundError
    const { error: linkError } = await history().update({ whatsapp_outbound_id: outbound.id })
      .eq('id', row.id).eq('whatsapp_status', 'sending').eq('proxima_acao', due.proxima_acao).select('id').single()
    if (linkError) throw linkError
    const receipt = await automationSendRequest({ instanceKey: channel.instance_key, phone: quote.phone,
      text, outboundMessageId: outbound.id })
    if (receipt?.sent !== true) throw new Error('Envio não confirmado.')
    accepted = true
    return await finish('sent')
  } catch (error) {
    console.error('[WhatsApp] Falha no reenvio de cobrança', row.id, error instanceof Error ? error.name : 'erro')
    if (accepted) throw error
    return finish('failed')
  }
}

export async function runInstallmentReminderJob(now = new Date()): Promise<InstallmentReminderJobResult> {
  if (!isBusinessTime(now)) {
    return {
      ok: true,
      skipped: 'outside_business_hours',
      scheduled: 0,
      alreadyScheduled: 0,
      dispatch: { attempted: 0, sent: 0, failed: 0 },
    }
  }

  const schedule = await scheduleReminders(now)
  const dispatch = await dispatchDueReminders(now)
  const collection = await dispatchCollection(now)
  if (collection) {
    dispatch.attempted++
    if (collection === 'sent') dispatch.sent++
    if (collection === 'failed') dispatch.failed++
  }

  return {
    ok: true,
    targetDate: schedule.targetDate,
    scheduled: schedule.scheduled,
    alreadyScheduled: schedule.alreadyScheduled,
    dispatch,
  }
}
