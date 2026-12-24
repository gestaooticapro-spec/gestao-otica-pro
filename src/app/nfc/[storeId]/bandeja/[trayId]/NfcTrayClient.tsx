'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, MessageCircle } from 'lucide-react'
import {
  OSContext,
  TrayContextResult,
  advanceOsStatus,
  createNfcTray,
  linkOsToTray,
} from '@/lib/actions/nfc.actions'
import { sendManualWhatsAppFromClient } from '@/lib/whatsapp/manual-client'
import { renderManualReadyPickupMessage } from '@/lib/whatsapp/manual-messages'
import { ReadyPickupNoticeBadge } from '@/components/ui/ReadyPickupNoticeBadge'

function buildReadyPickupMessage(os?: OSContext, template?: string) {
  const patientName = os?.dependente_name || os?.customer_name || 'Consumidor'
  return renderManualReadyPickupMessage(template, {
    patientName,
    customerName: os?.customer_name,
  })
}

function ReadyPickupWhatsAppButton({
  storeId,
  os,
  messageTemplate,
  disabled,
}: {
  storeId: number
  os?: OSContext
  messageTemplate?: string
  disabled?: boolean
}) {
  const [sending, setSending] = useState(false)
  const [notifiedAt, setNotifiedAt] = useState<string | null>(os?.dt_aviso_pronto_em ?? null)
  const [notifiedCount, setNotifiedCount] = useState<number>(os?.aviso_pronto_count ?? 0)
  const phone = os?.customer_phone || ''

  useEffect(() => {
    setNotifiedAt(os?.dt_aviso_pronto_em ?? null)
    setNotifiedCount(os?.aviso_pronto_count ?? 0)
  }, [os?.id, os?.dt_aviso_pronto_em, os?.aviso_pronto_count])

  if (!os?.id || !phone) return null

  return (
    <div className="w-full space-y-2">
      <div className="flex justify-center">
        <ReadyPickupNoticeBadge
          notifiedAt={notifiedAt}
          count={notifiedCount}
          tone="light"
        />
      </div>
      <button
        type="button"
        disabled={disabled || sending}
        onClick={() => {
          if (sending) return
          setSending(true)
          void sendManualWhatsAppFromClient({
            storeId,
            remotePhone: phone,
            messageText: buildReadyPickupMessage(os, messageTemplate),
            messageType: 'service_order',
            source: 'nfc.ready_pickup_button',
            metadata: {
              osId: os.id,
              stage: 'oculos_montado',
            },
          })
            .then((result) => {
              if (result.success && result.readyPickupNotice) {
                setNotifiedAt(result.readyPickupNotice.notifiedAt)
                setNotifiedCount(result.readyPickupNotice.notifiedCount)
              }
            })
            .finally(() => setSending(false))
        }}
        className="w-full bg-emerald-600 text-white font-bold text-lg py-5 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {sending ? <Loader2 className="animate-spin" /> : <MessageCircle className="h-5 w-5" />}
        {sending ? 'Enviando...' : 'Avisar no WhatsApp'}
      </button>
    </div>
  )
}

export function NfcTrayClient({
  initialResult,
  trayId,
  storeId,
}: {
  initialResult: TrayContextResult
  trayId: string
  storeId: number
}) {
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMode, setSuccessMode] = useState<string | null>(null)
  const [offerReadyPickupWhatsApp, setOfferReadyPickupWhatsApp] = useState(false)
  const [osInput, setOsInput] = useState('')
  const pickupStatus = initialResult.pickupWhatsApp
  const pickupNotice = pickupStatus === 'ready' ? (
    <ReadyPickupWhatsAppButton
      storeId={storeId}
      os={initialResult.os}
      messageTemplate={initialResult.readyPickupMessageTemplate}
      disabled={loading}
    />
  ) : pickupStatus === 'login' ? (
    <Link
      href={`/login?loja=${storeId}&envelope=${encodeURIComponent(trayId)}`}
      prefetch={false}
      className="block w-full rounded-2xl bg-emerald-600 px-4 py-4 text-center font-bold text-white"
    >
      Entrar para avisar no WhatsApp
    </Link>
  ) : pickupStatus === 'error' ? (
    <button type="button" disabled={loading} onClick={() => window.location.reload()}
      className="w-full rounded-xl bg-gray-100 p-4 text-gray-800">
      WhatsApp indisponível. Toque para tentar novamente.
    </button>
  ) : pickupStatus ? (
    <p className="text-center text-sm text-gray-700">
      {pickupStatus === 'no_phone'
        ? 'Cadastre um telefone do cliente e leia o envelope novamente para avisar pelo WhatsApp.'
        : 'Seu perfil não tem permissão para enviar WhatsApp nesta loja.'}
    </p>
  ) : null

  const handleAction = async (
    actionFn: () => Promise<{ success: boolean; message?: string }>,
    successText: string,
    options?: { offerReadyPickupWhatsApp?: boolean }
  ) => {
    setLoading(true)
    setErrorMsg('')

    try {
      const res = await actionFn()
      if (res.success) {
        setOfferReadyPickupWhatsApp(Boolean(options?.offerReadyPickupWhatsApp))
        setSuccessMode(successText)
      } else {
        setErrorMsg(res.message || 'Erro desconhecido.')
        // A tela pode ter sido aberta antes de a OS ser transferida ou
        // desvinculada em outro dispositivo. Recarrega o contexto atual.
        if (res.message === 'Nenhuma OS vinculada a esta bandeja.') {
          window.location.reload()
        }
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Falha inesperada.'
      setErrorMsg('Erro de conexão: ' + message)
    } finally {
      setLoading(false)
    }
  }

  if (successMode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-6 animate-in fade-in zoom-in duration-300">
        <div className="w-24 h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
          <CheckCircle2 size={48} strokeWidth={2.5} />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 text-center px-4 leading-tight">
          {successMode}
        </h2>
        {offerReadyPickupWhatsApp && pickupNotice}
      </div>
    )
  }

  if (!initialResult.success && !initialResult.nextAction) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-4">
        <p className="text-red-600 font-medium text-center text-lg">
          {initialResult.message}
        </p>
        {initialResult.requireAuth && (
          <Link
            href="/login"
            className="w-full bg-blue-600 text-white text-center font-bold text-lg py-4 rounded-2xl shadow-lg"
          >
            ENTRAR NO SISTEMA
          </Link>
        )}
        <button
          onClick={() => window.location.reload()}
          className="mt-4 px-6 py-3 bg-gray-100 rounded-xl font-medium"
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  if (initialResult.nextAction === 'CRIAR_BANDEJA') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-6">
        <div className="text-center space-y-2">
          <h2 className="text-xl font-bold text-gray-800">Envelope novo</h2>
          <p className="text-gray-500">ID: {trayId}</p>
          <p className="text-sm text-gray-600 mt-4 px-2">
            Este envelope ainda não existe no sistema. Como administrador,
            deseja cadastrá-lo agora?
          </p>
        </div>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        <button
          disabled={loading}
          onClick={() =>
            handleAction(
              () => createNfcTray(trayId, storeId),
              'Envelope cadastrado. Pronto para uso.'
            )
          }
          className="w-full bg-blue-600 text-white font-bold text-lg py-5 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center"
        >
          {loading ? <Loader2 className="animate-spin" /> : 'CADASTRAR ENVELOPE'}
        </button>
      </div>
    )
  }

  if (initialResult.nextAction === 'VINCULAR_OS') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800">Envelope vazio</h2>
          <p className="text-gray-500 mt-2">
            Vincule uma Ordem de Serviço para iniciar o rastreamento.
          </p>
        </div>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        {initialResult.requireAuth ? (
          <div className="w-full space-y-4 mt-8">
            <p className="text-sm text-gray-600 text-center">
              {initialResult.message ?? 'Entre no sistema para vincular a OS.'}
            </p>
            <Link
              href="/login"
              className="w-full block bg-blue-600 text-white text-center font-bold text-lg py-5 rounded-2xl shadow-lg"
            >
              ENTRAR NO SISTEMA
            </Link>
          </div>
        ) : (
          <div className="w-full space-y-4 mt-8">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">
                Número da OS
              </label>
              <input
                type="number"
                value={osInput}
                onChange={(e) => setOsInput(e.target.value)}
                placeholder="Ex: 1222"
                className="w-full text-center text-3xl font-bold py-4 border-2 border-gray-200 rounded-2xl focus:border-blue-500 focus:ring-0"
              />
            </div>
            <button
              disabled={loading || !osInput}
              onClick={() =>
                handleAction(
                  () => linkOsToTray(trayId, storeId, parseInt(osInput, 10)),
                  `Envelope vinculado à OS ${osInput}`
                )
              }
              className="w-full bg-blue-600 text-white font-bold text-lg py-5 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center"
            >
              {loading ? <Loader2 className="animate-spin" /> : 'VINCULAR OS'}
            </button>
          </div>
        )}
      </div>
    )
  }

  const osContext = initialResult.os

  const order = initialResult.nextAction === 'REGISTRAR_PEDIDO'
  if (order || initialResult.nextAction === 'LENTE_CHEGOU') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-8">
        <h2 className="text-2xl font-bold text-center text-gray-800 leading-snug">
          OS {osContext?.id} - {order ? 'Confirma o envio do envelope com a armação?' : osContext?.os_enviada_ao_lab
            ? 'Confirma que as lentes chegaram ao laboratório para montagem?'
            : 'Confirma que a lente chegou do laboratório?'}
        </h2>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        <div className="grid grid-cols-2 gap-4 w-full">
          <button
            disabled={loading}
            onClick={() =>
              handleAction(
                () => advanceOsStatus(trayId, storeId, order ? 'REGISTRAR_PEDIDO' : 'LENTE_CHEGOU'),
                order ? 'Pedido registrado.' : osContext?.os_enviada_ao_lab
                  ? `OS ${osContext?.id} - lentes chegaram ao laboratório`
                  : `OS ${osContext?.id} - lente chegou`
              )
            }
            className="bg-green-600 text-white font-bold text-xl py-6 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center"
          >
            {loading ? <Loader2 className="animate-spin" /> : 'SIM'}
          </button>
          <button
            disabled={loading}
            onClick={() => setErrorMsg('Operação cancelada. Pode fechar a tela.')}
            className="bg-gray-200 text-gray-800 font-bold text-xl py-6 rounded-2xl shadow active:scale-95 transition-transform disabled:opacity-50"
          >
            NÃO
          </button>
        </div>
      </div>
    )
  }

  if (initialResult.nextAction === 'MONTAGEM_LAB_CONCLUIDA') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-8">
        <h2 className="text-2xl font-bold text-center text-gray-800 leading-snug">
          OS {osContext?.id} - Confirma que o óculos foi montado no laboratório?
        </h2>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        <div className="grid grid-cols-2 gap-4 w-full">
          <button
            disabled={loading}
            onClick={() =>
              handleAction(
                () => advanceOsStatus(trayId, storeId, 'MONTAGEM_CONCLUIDA'),
                `OS ${osContext?.id} - montagem no laboratório confirmada`
              )
            }
            className="bg-green-600 text-white font-bold text-xl py-6 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center"
          >
            {loading ? <Loader2 className="animate-spin" /> : 'SIM'}
          </button>
          <button
            disabled={loading}
            onClick={() => setErrorMsg('Operação cancelada. Pode fechar a tela.')}
            className="bg-gray-200 text-gray-800 font-bold text-xl py-6 rounded-2xl shadow active:scale-95 transition-transform disabled:opacity-50"
          >
            NÃO
          </button>
        </div>
      </div>
    )
  }

  if (initialResult.nextAction === 'RECEBIMENTO_NA_LOJA') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-8">
        <h2 className="text-2xl font-bold text-center text-gray-800 leading-snug">
          OS {osContext?.id} - Confirma que o óculos chegou à loja?
        </h2>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        <div className="grid grid-cols-2 gap-4 w-full">
          <button
            disabled={loading}
            onClick={() =>
              handleAction(
                () => advanceOsStatus(trayId, storeId, 'RECEBER_NA_LOJA'),
                `OS ${osContext?.id} - pronto para entrega`,
                { offerReadyPickupWhatsApp: true }
              )
            }
            className="bg-green-600 text-white font-bold text-xl py-6 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center"
          >
            {loading ? <Loader2 className="animate-spin" /> : 'SIM'}
          </button>
          <button
            disabled={loading}
            onClick={() => setErrorMsg('Operação cancelada. Pode fechar a tela.')}
            className="bg-gray-200 text-gray-800 font-bold text-xl py-6 rounded-2xl shadow active:scale-95 transition-transform disabled:opacity-50"
          >
            NÃO
          </button>
        </div>

        {pickupNotice}
      </div>
    )
  }

  if (initialResult.nextAction === 'MONTAGEM_CONCLUIDA') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-8">
        <h2 className="text-2xl font-bold text-center text-gray-800 leading-snug">
          OS {osContext?.id} - Confirma que o óculos ficou pronto?
        </h2>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        <div className="grid grid-cols-2 gap-4 w-full">
          <button
            disabled={loading}
            onClick={() =>
              handleAction(
                () => advanceOsStatus(trayId, storeId, 'MONTAGEM_CONCLUIDA'),
                `OS ${osContext?.id} - óculos pronto`,
                { offerReadyPickupWhatsApp: true }
              )
            }
            className="bg-green-600 text-white font-bold text-xl py-6 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 flex items-center justify-center"
          >
            {loading ? <Loader2 className="animate-spin" /> : 'SIM'}
          </button>
          <button
            disabled={loading}
            onClick={() => setErrorMsg('Operação cancelada. Pode fechar a tela.')}
            className="bg-gray-200 text-gray-800 font-bold text-xl py-6 rounded-2xl shadow active:scale-95 transition-transform disabled:opacity-50"
          >
            NÃO
          </button>
        </div>

        {pickupNotice}
      </div>
    )
  }

  if (initialResult.nextAction === 'PRONTO') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-8">
        <h2 className="text-2xl font-bold text-center text-gray-800 leading-snug">
          OS {osContext?.id} - óculos pronto
        </h2>

        {errorMsg && <p className="text-red-500 font-medium text-center">{errorMsg}</p>}

        {pickupNotice}

        <button
          disabled={loading}
          onClick={() =>
            handleAction(
              () => advanceOsStatus(trayId, storeId, 'DESVINCULAR_BANDEJA'),
              'Envelope esvaziado'
            )
          }
          className="mt-8 text-red-500 font-semibold underline decoration-red-200 underline-offset-4"
        >
          {loading ? 'Esvaziando...' : 'Esvaziar envelope (reutilizar)'}
        </button>
      </div>
    )
  }

  return null
}
