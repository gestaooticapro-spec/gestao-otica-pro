'use client'

import { useEffect, useState, useTransition } from 'react'
import Image from 'next/image'
import {
  AlertTriangle,
  Bot,
  Cake,
  ChevronDown,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  HandCoins,
  Loader2,
  MessageCircle,
  MessageSquareText,
  PartyPopper,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Unplug,
  Wifi,
  WifiOff,
} from 'lucide-react'
import {
  disconnectWhatsAppChannel,
  getWhatsAppAiResponderSettings,
  getWhatsAppBirthdayGreetingSettings,
  getWhatsAppChannel,
  getWhatsAppAutomationControlSettings,
  getWhatsAppInstallmentReminderSettings,
  getWhatsAppManualMessagesSettings,
  getWhatsAppOsResponderSettings,
  getWhatsAppPostSaleFollowupSettings,
  refreshWhatsAppConnection,
  requestWhatsAppQrCode,
  saveWhatsAppAiResponderSettings,
  saveWhatsAppAutomationControlSettings,
  saveWhatsAppBirthdayGreetingSettings,
  saveWhatsAppInstallmentReminderSettings,
  saveWhatsAppManualMessagesSettings,
  saveWhatsAppOsResponderSettings,
  saveWhatsAppPostSaleFollowupSettings,
  startWhatsAppActivation,
  type WhatsAppAiResponderControlSettings,
  type WhatsAppAutomationControlSettings,
  type WhatsAppBirthdayGreetingControlSettings,
  type WhatsAppChannel,
  type WhatsAppInstallmentReminderSettings,
  type WhatsAppManualMessagesControlSettings,
  type WhatsAppOsResponderSettings,
  type WhatsAppPostSaleFollowupControlSettings,
} from '@/lib/actions/whatsapp.actions'
import {
  DEFAULT_MANUAL_READY_PICKUP_TEMPLATE,
  renderManualReadyPickupMessage,
} from '@/lib/whatsapp/manual-messages'
import {
  DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
  renderBirthdayGreetingMessage,
} from '@/lib/whatsapp/birthday-greeting'

const statusLabels: Record<WhatsAppChannel['connection_status'], string> = {
  unknown: 'Aguardando ativação',
  connecting: 'Aguardando leitura do QR Code',
  connected: 'Conectado',
  disconnected: 'Desconectado',
}

function qrImageSource(qrCodeBase64: string | null) {
  if (!qrCodeBase64) return null
  return qrCodeBase64.startsWith('data:image/')
    ? qrCodeBase64
    : `data:image/png;base64,${qrCodeBase64}`
}

const automationPlaceholders = [
  {
    id: 'collection',
    title: 'Fazer cobrança',
    description: 'Cobrança de parcelas em atraso com texto ajustável.',
    placeholder: 'Ex.: Oi, {nome}! Identificamos uma parcela em aberto e estamos entrando em contato para ajudar na regularização.',
    icon: HandCoins,
  },
] as const

export default function WhatsAppChannelPanel({ storeId }: { storeId: number }) {
  const [channel, setChannel] = useState<WhatsAppChannel | null>(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [qrCodeBase64, setQrCodeBase64] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [automationControlSettings, setAutomationControlSettings] = useState<WhatsAppAutomationControlSettings>({ enabled: true })
  const [osResponderSettings, setOsResponderSettings] = useState<WhatsAppOsResponderSettings | null>(null)
  const [manualMessagesSettings, setManualMessagesSettings] = useState<WhatsAppManualMessagesControlSettings | null>(null)
  const [installmentReminderSettings, setInstallmentReminderSettings] = useState<WhatsAppInstallmentReminderSettings | null>(null)
  const [postSaleFollowupSettings, setPostSaleFollowupSettings] = useState<WhatsAppPostSaleFollowupControlSettings | null>(null)
  const [birthdayGreetingSettings, setBirthdayGreetingSettings] = useState<WhatsAppBirthdayGreetingControlSettings | null>(null)
  const [aiResponderSettings, setAiResponderSettings] = useState<WhatsAppAiResponderControlSettings | null>(null)
  const [isRiskModalOpen, setIsRiskModalOpen] = useState(false)
  const [isQrModalOpen, setIsQrModalOpen] = useState(false)
  const [automationDrafts, setAutomationDrafts] = useState(() =>
    automationPlaceholders.reduce<Record<string, { enabled: boolean; text: string }>>((acc, item) => {
      acc[item.id] = {
        enabled: false,
        text: item.placeholder,
      }
      return acc
    }, {})
  )
  const [expandedAutomationCards, setExpandedAutomationCards] = useState<Record<string, boolean>>({
    manual_ready_pickup: true,
  })
  const [isPending, startTransition] = useTransition()
  const [isLoading, setIsLoading] = useState(true)

  const applyChannel = (next: WhatsAppChannel | null) => {
    setChannel(next)
    setPhoneNumber(next?.phone_number ?? '')
  }

  const loadChannel = () => {
    setIsLoading(true)
    startTransition(async () => {
      const [channelResult, automationControlResult, osSettingsResult, manualMessagesResult, installmentReminderResult, postSaleFollowupResult, birthdayGreetingResult, aiResponderResult] = await Promise.all([
        getWhatsAppChannel(storeId),
        getWhatsAppAutomationControlSettings(storeId),
        getWhatsAppOsResponderSettings(storeId),
        getWhatsAppManualMessagesSettings(storeId),
        getWhatsAppInstallmentReminderSettings(storeId),
        getWhatsAppPostSaleFollowupSettings(storeId),
        getWhatsAppBirthdayGreetingSettings(storeId),
        getWhatsAppAiResponderSettings(storeId),
      ])

      if (channelResult.success) {
        applyChannel(channelResult.channel ?? null)
      } else {
        setMessage({ kind: 'error', text: channelResult.message })
      }

      if (automationControlResult.success) {
        setAutomationControlSettings(automationControlResult.settings ?? { enabled: true })
        if (channelResult.success) setMessage(null)
      } else if (!channelResult.success) {
        setMessage({ kind: 'error', text: automationControlResult.message })
      }

      if (osSettingsResult.success) {
        setOsResponderSettings(osSettingsResult.settings ?? null)
        if (channelResult.success) setMessage(null)
      } else if (!channelResult.success && !automationControlResult.success) {
        setMessage({ kind: 'error', text: osSettingsResult.message })
      }

      if (manualMessagesResult.success) {
        setManualMessagesSettings(manualMessagesResult.settings ?? null)
        if (channelResult.success && automationControlResult.success && osSettingsResult.success) setMessage(null)
      } else if (!channelResult.success && !automationControlResult.success && !osSettingsResult.success) {
        setMessage({ kind: 'error', text: manualMessagesResult.message })
      }

      if (installmentReminderResult.success) {
        setInstallmentReminderSettings(installmentReminderResult.settings ?? null)
        if (channelResult.success && automationControlResult.success && osSettingsResult.success) setMessage(null)
      } else if (!channelResult.success && !automationControlResult.success && !osSettingsResult.success) {
        setMessage({ kind: 'error', text: installmentReminderResult.message })
      }

      if (postSaleFollowupResult.success) {
        setPostSaleFollowupSettings(postSaleFollowupResult.settings ?? null)
        if (channelResult.success && automationControlResult.success && osSettingsResult.success && installmentReminderResult.success) setMessage(null)
      } else if (!channelResult.success && !automationControlResult.success && !osSettingsResult.success && !installmentReminderResult.success) {
        setMessage({ kind: 'error', text: postSaleFollowupResult.message })
      }

      if (birthdayGreetingResult.success) {
        setBirthdayGreetingSettings(birthdayGreetingResult.settings ?? null)
        if (channelResult.success && automationControlResult.success && osSettingsResult.success && installmentReminderResult.success && postSaleFollowupResult.success) setMessage(null)
      } else if (!channelResult.success && !automationControlResult.success && !osSettingsResult.success && !installmentReminderResult.success && !postSaleFollowupResult.success) {
        setMessage({ kind: 'error', text: birthdayGreetingResult.message })
      }

      if (aiResponderResult.success) {
        setAiResponderSettings(aiResponderResult.settings ?? null)
        if (channelResult.success && automationControlResult.success && osSettingsResult.success && installmentReminderResult.success && postSaleFollowupResult.success && birthdayGreetingResult.success) setMessage(null)
      } else if (!channelResult.success && !automationControlResult.success && !osSettingsResult.success && !installmentReminderResult.success && !postSaleFollowupResult.success && !birthdayGreetingResult.success) {
        setMessage({ kind: 'error', text: aiResponderResult.message })
      }
      setIsLoading(false)
    })
  }

  useEffect(() => {
    loadChannel()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId])

  useEffect(() => {
    if (channel?.connection_status !== 'connecting') return

    const refreshConnection = () => {
      if (document.visibilityState !== 'visible') return
      startTransition(async () => {
        const result = await refreshWhatsAppConnection(storeId)
        if (result.success) {
          applyChannel(result.channel ?? null)
          if (result.channel?.connection_status === 'connected') {
            setQrCodeBase64(null)
            setMessage({ kind: 'success', text: result.message })
          }
        }
      })
    }

    refreshConnection()
    const timer = window.setInterval(refreshConnection, 15_000)
    document.addEventListener('visibilitychange', refreshConnection)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshConnection)
    }
  }, [channel?.connection_status, storeId])

  const status = channel?.connection_status ?? 'unknown'
  const isConnected = status === 'connected'
  const qrSource = qrImageSource(qrCodeBase64)
  const automationEnabled = automationControlSettings?.enabled !== false
  const canActivate = !isPending && !isLoading && phoneNumber.trim().length > 0
  const toggleAutomationCard = (cardId: string) => {
    setExpandedAutomationCards((current) => ({
      ...current,
      [cardId]: !current[cardId],
    }))
  }

  useEffect(() => {
    if (!isConnected) return
    setIsRiskModalOpen(false)
    setIsQrModalOpen(false)
  }, [isConnected])

  const handleOpenActivationFlow = () => {
    setMessage(null)
    setIsRiskModalOpen(true)
  }

  const handleConfirmActivation = () => {
    setMessage(null)
    setQrCodeBase64(null)

    startTransition(async () => {
      const result = await startWhatsAppActivation({ storeId, phoneNumber, acceptedRisk: true })
      if (result.success) {
        applyChannel(result.channel ?? null)
        setQrCodeBase64(result.qrCodeBase64 ?? null)
        setIsRiskModalOpen(false)
        setIsQrModalOpen(result.channel?.connection_status !== 'connected')
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleRefreshStatus = () => {
    setMessage(null)

    startTransition(async () => {
      const result = await refreshWhatsAppConnection(storeId)
      if (result.success) {
        applyChannel(result.channel ?? null)
        if (result.channel?.connection_status === 'connected') setQrCodeBase64(null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleRefreshQr = () => {
    setMessage(null)

    startTransition(async () => {
      const result = await requestWhatsAppQrCode(storeId)
      if (result.success) {
        applyChannel(result.channel ?? null)
        setQrCodeBase64(result.qrCodeBase64 ?? null)
        setIsQrModalOpen(result.channel?.connection_status !== 'connected')
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleDisconnect = () => {
    if (!channel) return
    const confirmed = window.confirm('Desconectar este WhatsApp? Será necessário gerar e ler um novo QR Code para conectar novamente.')
    if (!confirmed) return

    setMessage(null)
    setQrCodeBase64(null)

    startTransition(async () => {
      const result = await disconnectWhatsAppChannel(storeId)
      if (result.success) {
        applyChannel(result.channel ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleToggleAutomationFlow = (enabled: boolean) => {
    const previousSettings = automationControlSettings
    setAutomationControlSettings({ enabled })
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppAutomationControlSettings({ storeId, enabled })
      if (result.success) {
        setAutomationControlSettings(result.settings ?? { enabled })
        setMessage({ kind: 'success', text: result.message })
      } else {
        setAutomationControlSettings(previousSettings)
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleSaveOsResponder = () => {
    if (!osResponderSettings) return
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppOsResponderSettings({
        storeId,
        enabled: osResponderSettings.enabled,
        templates: osResponderSettings.templates,
      })

      if (result.success) {
        setOsResponderSettings(result.settings ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleSaveManualReadyPickup = () => {
    if (!manualMessagesSettings) return
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppManualMessagesSettings({
        storeId,
        readyForPickup: manualMessagesSettings.ready_for_pickup,
      })

      if (result.success) {
        setManualMessagesSettings(result.settings ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleSaveInstallmentReminder = () => {
    if (!installmentReminderSettings) return
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppInstallmentReminderSettings({
        storeId,
        enabled: installmentReminderSettings.enabled,
        template: installmentReminderSettings.template,
      })

      if (result.success) {
        setInstallmentReminderSettings(result.settings ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleToggleOsResponder = (enabled: boolean) => {
    if (!osResponderSettings) return

    const previousSettings = osResponderSettings
    const nextSettings = { ...osResponderSettings, enabled }
    setOsResponderSettings(nextSettings)
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppOsResponderSettings({
        storeId,
        enabled,
        templates: nextSettings.templates,
      })

      if (result.success) {
        setOsResponderSettings(result.settings ?? nextSettings)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setOsResponderSettings(previousSettings)
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleToggleInstallmentReminder = (enabled: boolean) => {
    if (!installmentReminderSettings) return

    const previousSettings = installmentReminderSettings
    const nextSettings = { ...installmentReminderSettings, enabled }
    setInstallmentReminderSettings(nextSettings)
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppInstallmentReminderSettings({
        storeId,
        enabled,
        template: nextSettings.template,
      })

      if (result.success) {
        setInstallmentReminderSettings(result.settings ?? nextSettings)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setInstallmentReminderSettings(previousSettings)
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleSavePostSaleFollowup = () => {
    if (!postSaleFollowupSettings) return
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppPostSaleFollowupSettings({
        storeId,
        enabled: postSaleFollowupSettings.enabled,
        template: postSaleFollowupSettings.template,
        daysAfterDelivery: postSaleFollowupSettings.days_after_delivery,
        businessHoursOnly: postSaleFollowupSettings.business_hours_only,
      })

      if (result.success) {
        setPostSaleFollowupSettings(result.settings ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleTogglePostSaleFollowup = (enabled: boolean) => {
    if (!postSaleFollowupSettings) return

    const previousSettings = postSaleFollowupSettings
    const nextSettings = { ...postSaleFollowupSettings, enabled }
    setPostSaleFollowupSettings(nextSettings)
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppPostSaleFollowupSettings({
        storeId,
        enabled,
        template: nextSettings.template,
        daysAfterDelivery: nextSettings.days_after_delivery,
        businessHoursOnly: nextSettings.business_hours_only,
      })

      if (result.success) {
        setPostSaleFollowupSettings(result.settings ?? nextSettings)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setPostSaleFollowupSettings(previousSettings)
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleSaveBirthdayGreeting = () => {
    if (!birthdayGreetingSettings) return
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppBirthdayGreetingSettings({
        storeId,
        enabled: birthdayGreetingSettings.enabled,
        template: birthdayGreetingSettings.template,
      })

      if (result.success) {
        setBirthdayGreetingSettings(result.settings ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleToggleBirthdayGreeting = (enabled: boolean) => {
    if (!birthdayGreetingSettings) return

    const previousSettings = birthdayGreetingSettings
    const nextSettings = { ...birthdayGreetingSettings, enabled }
    setBirthdayGreetingSettings(nextSettings)
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppBirthdayGreetingSettings({
        storeId,
        enabled,
        template: nextSettings.template,
      })

      if (result.success) {
        setBirthdayGreetingSettings(result.settings ?? nextSettings)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setBirthdayGreetingSettings(previousSettings)
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleSaveAiResponder = () => {
    if (!aiResponderSettings) return
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppAiResponderSettings({
        storeId,
        enabled: aiResponderSettings.enabled,
        prompt: aiResponderSettings.prompt,
        toolsEnabled: aiResponderSettings.tools_enabled,
      })

      if (result.success) {
        setAiResponderSettings(result.settings ?? null)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  const handleToggleAiResponder = (enabled: boolean) => {
    if (!aiResponderSettings) return

    const previousSettings = aiResponderSettings
    const nextSettings = { ...aiResponderSettings, enabled }
    setAiResponderSettings(nextSettings)
    setMessage(null)

    startTransition(async () => {
      const result = await saveWhatsAppAiResponderSettings({
        storeId,
        enabled,
        prompt: nextSettings.prompt,
        toolsEnabled: nextSettings.tools_enabled,
      })

      if (result.success) {
        setAiResponderSettings(result.settings ?? nextSettings)
        setMessage({ kind: 'success', text: result.message })
      } else {
        setAiResponderSettings(previousSettings)
        setMessage({ kind: 'error', text: result.message })
      }
    })
  }

  return (
    <div className="mx-auto max-w-4xl animate-in fade-in space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-950/80 via-slate-950/90 to-cyan-950/70 p-6 shadow-2xl">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-400/15">
                <MessageCircle className="h-6 w-6 text-emerald-300" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-emerald-300/70">WhatsApp da loja</p>
                <h2 className="text-xl font-black text-white">Atendimento automático</h2>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300">
              Conecte o WhatsApp da loja para atendimento automatizado.
            </p>
          </div>

          <div className={`min-w-52 rounded-2xl border p-4 ${isConnected ? 'border-emerald-400/25 bg-emerald-400/10' : 'border-white/10 bg-black/20'}`}>
            <div className="flex items-center gap-3">
              {isConnected
                ? <Wifi className="h-5 w-5 text-emerald-300" />
                : <WifiOff className="h-5 w-5 text-slate-400" />}
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Status</p>
                <p className={`text-sm font-black ${isConnected ? 'text-emerald-200' : 'text-slate-300'}`}>
                  {statusLabels[status]}
                </p>
              </div>
            </div>
            {channel?.last_connection_at && (
              <p className="mt-2 text-[10px] text-slate-500">
                Atualizado em {new Date(channel.last_connection_at).toLocaleString('pt-BR')}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-5 shadow-xl backdrop-blur-xl">
        <div className="flex flex-col gap-4">
          <div>
            <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
              Número do WhatsApp da loja
            </label>
            <input
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              placeholder="(44) 99999-9999"
              className="h-11 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-sm font-bold text-white outline-none transition focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-400/10"
              disabled={isPending || isLoading || isConnected}
            />
          </div>

          {channel?.instance_key && (
            <p className="break-all font-mono text-[11px] text-cyan-200/85">{channel.instance_key}</p>
          )}

          {message && (
            <div className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold ${
              message.kind === 'success'
                ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'
                : 'border-red-400/20 bg-red-400/10 text-red-200'
            }`}>
              {message.kind === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              {message.text}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3">
            {isConnected ? (
              <>
                <button
                  type="button"
                  onClick={handleRefreshStatus}
                  disabled={isPending || isLoading || !channel}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-black uppercase tracking-wider text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${isPending || isLoading ? 'animate-spin' : ''}`} />
                  Verificar
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={isPending || isLoading || !channel}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose-300/20 bg-rose-400/10 px-4 text-xs font-black uppercase tracking-wider text-rose-100 transition hover:bg-rose-400/15 disabled:opacity-50"
                >
                  <Unplug className="h-4 w-4" />
                  Desconectar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleOpenActivationFlow}
                disabled={!canActivate}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-black uppercase tracking-wider text-emerald-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                Ativar
              </button>
            )}
          </div>
        </div>
      </div>

      {isRiskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-950 shadow-2xl">
            <div className="border-b border-white/10 px-6 py-5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 text-amber-300" />
                <div>
                  <h3 className="text-base font-black text-white">Antes de ativar</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Esta integração usa conexão por aparelho conectado e não é uma API oficial da Meta. O uso excessivo, disparos em massa ou mensagens fora do contexto podem aumentar o risco de bloqueio do número.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 px-6 py-5">
              <button
                type="button"
                onClick={() => setIsRiskModalOpen(false)}
                disabled={isPending || isLoading}
                className="inline-flex h-10 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-black uppercase tracking-wider text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmActivation}
                disabled={!canActivate}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-black uppercase tracking-wider text-emerald-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      {isQrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-slate-950 shadow-2xl">
            <div className="border-b border-white/10 px-6 py-5">
              <div className="flex items-center gap-3">
                <QrCode className="h-5 w-5 text-cyan-300" />
                <div>
                  <h3 className="text-base font-black text-white">QR Code</h3>
                  <p className="text-xs text-slate-500">Escaneie em aparelhos conectados no WhatsApp.</p>
                </div>
              </div>
            </div>

            <div className="px-6 py-6">
              <div className="flex min-h-72 items-center justify-center rounded-xl border border-white/10 bg-white p-4">
                {qrSource ? (
                  <Image
                    src={qrSource}
                    alt="QR Code para conectar o WhatsApp da loja"
                    width={256}
                    height={256}
                    unoptimized
                    className="h-64 w-64 object-contain"
                  />
                ) : (
                  <div className="max-w-56 text-center">
                    <QrCode className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 text-sm font-bold text-slate-500">
                      Aguarde enquanto preparamos o QR Code.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-white/10 px-6 py-5">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                disabled={isPending || isLoading}
                className="inline-flex h-10 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-black uppercase tracking-wider text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
              >
                Sair
              </button>
              <button
                type="button"
                onClick={handleRefreshQr}
                disabled={isPending || isLoading || !channel || isConnected}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-4 text-xs font-black uppercase tracking-wider text-cyan-100 transition hover:bg-cyan-300/15 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isPending ? 'animate-spin' : ''}`} />
                Gerar novo
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`rounded-2xl border p-5 shadow-xl ${
        automationEnabled
          ? 'border-emerald-400/20 bg-emerald-400/[0.06]'
          : 'border-rose-400/20 bg-rose-400/[0.06]'
      }`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Fluxo geral</p>
            <h3 className="mt-1 text-lg font-black text-white">
              {automationEnabled ? 'WhatsApp operando normalmente' : 'WhatsApp temporariamente pausado'}
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
              Este botão não derruba a conexão nem exige novo QR Code. Ele apenas liga ou desliga o fluxo automático da loja.
            </p>
          </div>

          <label className="inline-flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-4 py-3">
            <span className={`text-sm font-black ${automationEnabled ? 'text-emerald-200' : 'text-rose-200'}`}>
              {automationEnabled ? 'Ligado' : 'Desligado'}
            </span>
            <input
              type="checkbox"
              checked={automationEnabled}
              onChange={(event) => handleToggleAutomationFlow(event.target.checked)}
              disabled={isPending || isLoading}
              className="h-5 w-5 rounded border-white/20 bg-slate-900 text-emerald-400 focus:ring-emerald-400"
            />
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-xl">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-300/20 bg-sky-400/10">
                <MessageCircle className="h-5 w-5 text-sky-200" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-sky-200/70">Mensagens manuais</p>
                <h3 className="text-lg font-black text-white">Mensagens dos botões do sistema</h3>
              </div>
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
              Mensagens enviadas ao clicar nos botões de WhatsApp das telas do sistema (Entrega, Gaveta, Laboratório, Rastreio e NFC). Funcionam mesmo com o fluxo automático pausado.
            </p>
          </div>

          <div className="rounded-xl border border-sky-300/20 bg-sky-400/10 px-3 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-sky-100">
            Botão manual
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-sky-400/20 bg-sky-400/[0.06] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-300/20 bg-sky-400/10">
                <MessageSquareText className="h-5 w-5 text-sky-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-white">Aviso de óculos pronto</h4>
                  <span className="rounded-lg border border-sky-300/20 bg-sky-400/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-sky-100">
                    Configurável
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Define o texto usado no botão de WhatsApp que avisa o cliente quando os óculos ficam prontos para retirada.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => toggleAutomationCard('manual_ready_pickup')}
                aria-expanded={Boolean(expandedAutomationCards.manual_ready_pickup)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-300 transition hover:bg-white/10"
              >
                {expandedAutomationCards.manual_ready_pickup ? 'Recolher' : 'Expandir'}
                <ChevronDown className={`h-4 w-4 transition-transform ${expandedAutomationCards.manual_ready_pickup ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {manualMessagesSettings && expandedAutomationCards.manual_ready_pickup && (
            <>
              <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Texto da mensagem
                  </label>
                  <textarea
                    value={manualMessagesSettings.ready_for_pickup}
                    onChange={(event) => {
                      const value = event.target.value
                      setManualMessagesSettings((current) => current ? {
                        ...current,
                        ready_for_pickup: value,
                      } : current)
                    }}
                    disabled={isPending || isLoading}
                    rows={4}
                    maxLength={1000}
                    className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-sky-300/40 focus:ring-2 focus:ring-sky-300/10 disabled:opacity-50"
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Prévia (exemplo)
                  </p>
                  <p className="whitespace-pre-wrap rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-xs leading-relaxed text-emerald-100">
                    {renderManualReadyPickupMessage(manualMessagesSettings.ready_for_pickup, {
                      patientName: 'Maria Silva',
                      customerName: 'João Silva',
                    })}
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    Exemplo simulando dependente <span className="text-slate-200">Maria Silva</span> e titular <span className="text-slate-200">João Silva</span>.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Marcadores disponíveis: <span className="font-mono text-slate-200">{'{paciente}'}</span> (quem usa os óculos: dependente ou titular),
                  {' '}<span className="font-mono text-slate-200">{'{nome}'}</span> (primeiro nome do cliente) e
                  {' '}<span className="font-mono text-slate-200">{'{titular}'}</span> (nome completo do cliente).
                </p>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setManualMessagesSettings((current) => current ? {
                        ...current,
                        ready_for_pickup: DEFAULT_MANUAL_READY_PICKUP_TEMPLATE,
                      } : current)
                    }}
                    disabled={isPending || isLoading}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-black uppercase tracking-wider text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
                  >
                    Restaurar padrão
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveManualReadyPickup}
                    disabled={isPending || isLoading}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-5 text-xs font-black uppercase tracking-wider text-sky-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:opacity-50"
                  >
                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                    Salvar mensagem
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-xl">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/10">
                <PartyPopper className="h-5 w-5 text-fuchsia-200" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-fuchsia-200/70">Automações reais</p>
                <h3 className="text-lg font-black text-white">Configurações que já funcionam</h3>
              </div>
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
              Estes cards já carregam e salvam configurações da loja. Use Expandir para ajustar textos e detalhes sem deixar tudo aberto na tela.
            </p>
          </div>

          <div className="rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/10 px-3 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-fuchsia-100">
            Salvam no sistema
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-300/20 bg-emerald-400/10">
                <MessageSquareText className="h-5 w-5 text-emerald-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-white">Só responder sobre OS</h4>
                  <span className="rounded-lg border border-emerald-300/20 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-100">
                    Configurável
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Este card controla a automação que já existe hoje. Aqui a loja define se quer responder consultas de OS e quais textos devem ser enviados em cada status.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <label className="inline-flex items-center">
                <input
                  type="checkbox"
                  checked={Boolean(osResponderSettings?.enabled)}
                  onChange={(event) => handleToggleOsResponder(event.target.checked)}
                  disabled={!osResponderSettings || isPending || isLoading || !automationEnabled}
                  className="h-5 w-5 rounded border-white/20 bg-slate-900 text-emerald-400 focus:ring-emerald-400"
                />
              </label>
              <button
                type="button"
                onClick={() => toggleAutomationCard('os_responder')}
                aria-expanded={Boolean(expandedAutomationCards.os_responder)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-300 transition hover:bg-white/10"
              >
                {expandedAutomationCards.os_responder ? 'Recolher' : 'Expandir'}
                <ChevronDown className={`h-4 w-4 transition-transform ${expandedAutomationCards.os_responder ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {osResponderSettings && expandedAutomationCards.os_responder && (
            <>
              <div className="mt-5 grid gap-4 xl:grid-cols-2">
                {[
                  {
                    key: 'lens_in_production',
                    label: 'Lente em produção',
                  },
                  {
                    key: 'lens_arrived_needs_frame',
                    label: 'Lente chegou, aguardando armacao',
                  },
                  {
                    key: 'lens_arrived_assembling',
                    label: 'Lente chegou, fila da montagem',
                  },
                  {
                    key: 'ready_for_pickup',
                    label: 'Óculos pronto',
                  },
                ].map((item) => (
                  <div key={item.key} className="rounded-xl border border-white/10 bg-black/20 p-4">
                    <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                      {item.label}
                    </label>
                    <textarea
                      value={osResponderSettings.templates[item.key as keyof typeof osResponderSettings.templates]}
                      onChange={(event) => {
                        const value = event.target.value
                        setOsResponderSettings((current) => current ? {
                          ...current,
                          templates: {
                            ...current.templates,
                            [item.key]: value,
                          },
                        } : current)
                      }}
                      rows={4}
                      className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-emerald-300/40 focus:ring-2 focus:ring-emerald-300/10"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Marcadores disponíveis: <span className="font-mono text-slate-200">{'{nome}'}</span> usa o primeiro nome do cliente.
                  {' '}<span className="font-mono text-slate-200">{'{paciente}'}</span> adiciona o nome do dependente quando a OS estiver em nome de outra pessoa.
                </p>
                <button
                  type="button"
                  onClick={handleSaveOsResponder}
                  disabled={isPending || isLoading}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-black uppercase tracking-wider text-emerald-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                  Salvar respostas
                </button>
              </div>
            </>
          )}
        </section>

        <section className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/20 bg-amber-400/10">
                <CreditCard className="h-5 w-5 text-amber-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-white">Enviar aviso de vencimento</h4>
                  <span className="rounded-lg border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-amber-100">
                    Configurável
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Envia um lembrete simpático 2 dias antes do vencimento da parcela, apenas em horário comercial e sem repetir a mesma parcela.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <label className="inline-flex items-center">
                <input
                  type="checkbox"
                  checked={Boolean(installmentReminderSettings?.enabled)}
                  onChange={(event) => handleToggleInstallmentReminder(event.target.checked)}
                  disabled={!installmentReminderSettings || isPending || isLoading || !automationEnabled}
                  className="h-5 w-5 rounded border-white/20 bg-slate-900 text-amber-400 focus:ring-amber-400"
                />
              </label>
              <button
                type="button"
                onClick={() => toggleAutomationCard('installment_reminder')}
                aria-expanded={Boolean(expandedAutomationCards.installment_reminder)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-300 transition hover:bg-white/10"
              >
                {expandedAutomationCards.installment_reminder ? 'Recolher' : 'Expandir'}
                <ChevronDown className={`h-4 w-4 transition-transform ${expandedAutomationCards.installment_reminder ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {installmentReminderSettings && expandedAutomationCards.installment_reminder && (
            <>
              <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
                <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                  Texto do lembrete
                </label>
                <textarea
                  value={installmentReminderSettings.template}
                  onChange={(event) => {
                    const value = event.target.value
                    setInstallmentReminderSettings((current) => current ? { ...current, template: value } : current)
                  }}
                  rows={5}
                  className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-amber-300/40 focus:ring-2 focus:ring-amber-300/10"
                />
              </div>

              <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Marcadores: <span className="font-mono text-slate-200">{'{nome}'}</span>, <span className="font-mono text-slate-200">{'{titular}'}</span>, <span className="font-mono text-slate-200">{'{paciente}'}</span>, <span className="font-mono text-slate-200">{'{numero_parcela}'}</span>, <span className="font-mono text-slate-200">{'{data_vencimento}'}</span> e <span className="font-mono text-slate-200">{'{valor_parcela}'}</span>.
                </p>
                <button
                  type="button"
                  onClick={handleSaveInstallmentReminder}
                  disabled={isPending || isLoading}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-xs font-black uppercase tracking-wider text-amber-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                  Salvar lembrete
                </button>
              </div>
            </>
          )}
        </section>

        <section className="mt-6 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-300/20 bg-rose-400/10">
                <Sparkles className="h-5 w-5 text-rose-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-white">Pós-venda automático</h4>
                  <span className="rounded-lg border border-rose-300/20 bg-rose-400/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-rose-100">
                    Configurável
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Dispara um primeiro acompanhamento por WhatsApp depois da entrega e tenta coletar a nota de adaptação sem atravessar o atendimento humano.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <label className="inline-flex items-center">
                <input
                  type="checkbox"
                  checked={Boolean(postSaleFollowupSettings?.enabled)}
                  onChange={(event) => handleTogglePostSaleFollowup(event.target.checked)}
                  disabled={!postSaleFollowupSettings || isPending || isLoading || !automationEnabled}
                  className="h-5 w-5 rounded border-white/20 bg-slate-900 text-rose-400 focus:ring-rose-400"
                />
              </label>
              <button
                type="button"
                onClick={() => toggleAutomationCard('post_sale_followup')}
                aria-expanded={Boolean(expandedAutomationCards.post_sale_followup)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-300 transition hover:bg-white/10"
              >
                {expandedAutomationCards.post_sale_followup ? 'Recolher' : 'Expandir'}
                <ChevronDown className={`h-4 w-4 transition-transform ${expandedAutomationCards.post_sale_followup ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {postSaleFollowupSettings && expandedAutomationCards.post_sale_followup && (
            <>
              <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px]">
                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Texto do primeiro contato
                  </label>
                  <textarea
                    value={postSaleFollowupSettings.template}
                    onChange={(event) => {
                      const value = event.target.value
                      setPostSaleFollowupSettings((current) => current ? { ...current, template: value } : current)
                    }}
                    rows={5}
                    className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-rose-300/40 focus:ring-2 focus:ring-rose-300/10"
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Dias após entrega
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={postSaleFollowupSettings.days_after_delivery}
                    onChange={(event) => {
                      const value = Number(event.target.value || 0)
                      setPostSaleFollowupSettings((current) => current ? {
                        ...current,
                        days_after_delivery: Number.isFinite(value) && value > 0 ? value : 7,
                      } : current)
                    }}
                    className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 text-sm text-slate-200 outline-none transition focus:border-rose-300/40 focus:ring-2 focus:ring-rose-300/10"
                  />

                  <p className="mt-4 rounded-xl border border-white/10 bg-slate-950/40 p-3 text-xs leading-relaxed text-slate-300">
                    Os envios ocorrem sempre em horário comercial, nos intervalos de 9h15, 9h45 e assim por diante.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Marcadores: <span className="font-mono text-slate-200">{'{nome}'}</span>, <span className="font-mono text-slate-200">{'{titular}'}</span>, <span className="font-mono text-slate-200">{'{paciente}'}</span> e <span className="font-mono text-slate-200">{'{dias}'}</span>.
                </p>
                <button
                  type="button"
                  onClick={handleSavePostSaleFollowup}
                  disabled={isPending || isLoading}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-400 px-5 text-xs font-black uppercase tracking-wider text-rose-950 shadow-lg shadow-rose-500/20 transition hover:bg-rose-300 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                  Salvar pós-venda
                </button>
              </div>
            </>
          )}
        </section>

        <section className="mt-6 rounded-xl border border-pink-400/20 bg-pink-400/[0.06] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-pink-300/20 bg-pink-400/10">
                <Cake className="h-5 w-5 text-pink-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-white">Enviar mensagem de aniversário</h4>
                  <span className="rounded-lg border border-pink-300/20 bg-pink-400/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-pink-100">
                    Configurável
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Envia felicitações de aniversário automaticamente no dia do cliente, em horário comercial, com opção PARAR e sem repetir no mesmo ano. O texto também é usado nos botões manuais de Aniversariantes.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <label className="inline-flex items-center">
                <input
                  type="checkbox"
                  checked={Boolean(birthdayGreetingSettings?.enabled)}
                  onChange={(event) => handleToggleBirthdayGreeting(event.target.checked)}
                  disabled={!birthdayGreetingSettings || isPending || isLoading || !automationEnabled}
                  className="h-5 w-5 rounded border-white/20 bg-slate-900 text-pink-400 focus:ring-pink-400"
                />
              </label>
              <button
                type="button"
                onClick={() => toggleAutomationCard('birthday_greeting')}
                aria-expanded={Boolean(expandedAutomationCards.birthday_greeting)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-300 transition hover:bg-white/10"
              >
                {expandedAutomationCards.birthday_greeting ? 'Recolher' : 'Expandir'}
                <ChevronDown className={`h-4 w-4 transition-transform ${expandedAutomationCards.birthday_greeting ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {birthdayGreetingSettings && expandedAutomationCards.birthday_greeting && (
            <>
              <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Texto da mensagem de aniversário
                  </label>
                  <textarea
                    value={birthdayGreetingSettings.template}
                    onChange={(event) => {
                      const value = event.target.value
                      setBirthdayGreetingSettings((current) => current ? { ...current, template: value } : current)
                    }}
                    disabled={isPending || isLoading}
                    rows={5}
                    maxLength={1200}
                    className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-pink-300/40 focus:ring-2 focus:ring-pink-300/10 disabled:opacity-50"
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Prévia (exemplo)
                  </p>
                  <p className="whitespace-pre-wrap rounded-xl border border-pink-400/20 bg-pink-500/10 px-4 py-3 text-xs leading-relaxed text-pink-50">
                    {renderBirthdayGreetingMessage(birthdayGreetingSettings.template, {
                      customerName: 'Maria Silva',
                    })}
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    Nos botões manuais de Aniversariantes, a linha automática de <span className="font-mono text-slate-200">PARAR</span> é omitida.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Marcadores disponíveis: <span className="font-mono text-slate-200">{'{cliente}'}</span> ou <span className="font-mono text-slate-200">{'{nome}'}</span> (primeiro nome do cliente) e <span className="font-mono text-slate-200">{'{titular}'}</span> (nome completo).
                </p>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBirthdayGreetingSettings((current) => current ? {
                        ...current,
                        template: DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
                      } : current)
                    }}
                    disabled={isPending || isLoading}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-black uppercase tracking-wider text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
                  >
                    Restaurar padrão
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveBirthdayGreeting}
                    disabled={isPending || isLoading}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-pink-400 px-5 text-xs font-black uppercase tracking-wider text-pink-950 shadow-lg shadow-pink-500/20 transition hover:bg-pink-300 disabled:opacity-50"
                  >
                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                    Salvar aniversário
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="mt-6 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10">
                <Bot className="h-5 w-5 text-cyan-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-white">Responder com IA</h4>
                  <span className="rounded-lg border border-cyan-300/20 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-cyan-100">
                  Configurável
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Quando ativada, perguntas fora dos módulos objetivos deixam de cair no menu antigo e ficam reservadas para o fluxo inteligente.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <label className="inline-flex items-center">
                <input
                  type="checkbox"
                  checked={Boolean(aiResponderSettings?.enabled)}
                  onChange={(event) => handleToggleAiResponder(event.target.checked)}
                  disabled={!aiResponderSettings || isPending || isLoading || !automationEnabled}
                  className="h-5 w-5 rounded border-white/20 bg-slate-900 text-cyan-400 focus:ring-cyan-400"
                />
              </label>
              <button
                type="button"
                onClick={() => toggleAutomationCard('ai_responder')}
                aria-expanded={Boolean(expandedAutomationCards.ai_responder)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-300 transition hover:bg-white/10"
              >
                {expandedAutomationCards.ai_responder ? 'Recolher' : 'Expandir'}
                <ChevronDown className={`h-4 w-4 transition-transform ${expandedAutomationCards.ai_responder ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {aiResponderSettings && expandedAutomationCards.ai_responder && (
            <>
              <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
                <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                  Texto base
                </label>
                <textarea
                  value={aiResponderSettings.prompt}
                  onChange={(event) => {
                    const value = event.target.value
                    setAiResponderSettings((current) => current ? { ...current, prompt: value } : current)
                  }}
                  rows={5}
                  className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-cyan-300/40 focus:ring-2 focus:ring-cyan-300/10"
                />
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-4">
                <input
                  type="checkbox"
                  checked={aiResponderSettings.tools_enabled}
                  onChange={(event) => {
                    const toolsEnabled = event.target.checked
                    setAiResponderSettings((current) => current ? { ...current, tools_enabled: toolsEnabled } : current)
                  }}
                  className="mt-0.5 h-5 w-5 rounded border-white/20 bg-slate-900 text-amber-400 focus:ring-amber-400"
                />
                <span>
                  <span className="block text-xs font-black text-amber-100">Modo experimental: IA consulta o sistema</span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-slate-300">
                    A IA pode consultar pedidos, parcelas e informacoes da loja para continuar a conversa quando o cliente mudar de assunto. Acoes sensiveis continuam validadas pelo sistema.
                  </span>
                </span>
              </label>

              <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <p className="text-[11px] leading-relaxed text-slate-400">
                  O texto base será usado como diretriz do atendimento inteligente nas próximas etapas do fluxo.
                </p>
                <button
                  type="button"
                  onClick={handleSaveAiResponder}
                  disabled={isPending || isLoading}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 text-xs font-black uppercase tracking-wider text-cyan-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-300 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                  Salvar IA
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-xl">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/10">
                <PartyPopper className="h-5 w-5 text-fuchsia-200" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-fuchsia-200/70">Futuras automações</p>
                <h3 className="text-lg font-black text-white">Placeholders das próximas ideias</h3>
              </div>
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
              Esta área serve como mapa visual do que ainda vamos implementar. Os toggles e textos abaixo ainda não disparam nada de verdade.
            </p>
          </div>

          <div className="rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/10 px-3 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-fuchsia-100">
            Em breve
          </div>
        </div>

        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          {automationPlaceholders.map((item) => {
            const Icon = item.icon
            const draft = automationDrafts[item.id]

            return (
              <section
                key={item.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/20">
                      <Icon className="h-5 w-5 text-slate-200" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-white">{item.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{item.description}</p>
                    </div>
                  </div>

                  <label className="inline-flex items-center">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(event) => {
                        const checked = event.target.checked
                        setAutomationDrafts((current) => ({
                          ...current,
                          [item.id]: {
                            ...current[item.id],
                            enabled: checked,
                          },
                        }))
                      }}
                      className="h-5 w-5 rounded border-white/20 bg-slate-900 text-fuchsia-400 focus:ring-fuchsia-400"
                    />
                  </label>
                </div>

                <div className="mt-4">
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Texto base
                  </label>
                  <textarea
                    value={draft.text}
                    onChange={(event) => {
                      const value = event.target.value
                      setAutomationDrafts((current) => ({
                        ...current,
                        [item.id]: {
                          ...current[item.id],
                          text: value,
                        },
                      }))
                    }}
                    rows={4}
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm leading-relaxed text-slate-200 outline-none transition focus:border-fuchsia-300/40 focus:ring-2 focus:ring-fuchsia-300/10"
                  />
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                    Placeholder
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Configuração visual por enquanto
                  </span>
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
