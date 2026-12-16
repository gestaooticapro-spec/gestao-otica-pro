'use client'

import { notifyInstallmentChange } from '@/lib/installment-events'
import { InstallmentLateCharges } from '@/components/financeiro/InstallmentLateCharges'
import { getLocalDateKey } from '@/lib/financing-dates'
import { printReceiptInPlace } from '@/lib/print-receipt-in-place'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import { AlertTriangle, CheckCircle2, Clipboard, Loader2, MessageCircle, QrCode, RefreshCw, X } from 'lucide-react'
import EmployeeAuthModal from '@/components/modals/EmployeeAuthModal'
import {
  cancelPixInstallmentCharge,
  createPixInstallmentCharge,
  getPixInstallmentCharge,
  recoverPixInstallmentCharge,
  refreshPixInstallmentCharge,
  sendPixInstallmentChargeWhatsApp,
  type PixInstallmentCharge,
} from '@/lib/actions/pix-installment.actions'
import { getDefaultPartialReceiptStrategy, getInstallmentOutstanding, getInstallmentReceiptPreview } from '@/lib/installment-balance'
import { toast } from 'sonner'

type Installment = {
  id: number
  numero_parcela: number
  data_vencimento: string
  valor_parcela: number
  valor_pago?: number | null
  valor_transferido_entrada?: number | null
  valor_transferido_saida?: number | null
  valor_renegociado_saida?: number | null
}

type PendingOperation = 'create' | 'cancel' | 'recover' | null

const money = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const parseMoney = (value: string) => Number(value.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '')) || 0
const createAuthorizationContext = (installmentId: number, amount: number, interestAmount: number, strategy: 'quitacao_total' | 'baixa_parcial' | 'somar_proxima') => (
  `${installmentId}:${amount.toFixed(2)}:${interestAmount.toFixed(2)}:${strategy}`
)

function statusLabel(charge: PixInstallmentCharge) {
  if (charge.status === 'PAID' && charge.settlementStatus === 'COMPLETED') return 'Pago e baixado'
  if (charge.status === 'PAID') return 'Pago — baixa pendente'
  return ({ CREATING: 'Gerando cobrança', PENDING: 'Aguardando pagamento', EXPIRED: 'Expirado', CANCELLED: 'Cancelado', DIVERGENT: 'Divergente', ERROR: 'Com erro' } as const)[charge.status]
}

export default function PixInstallmentChargeModal({
  isOpen,
  storeId,
  installment,
  hasNextInstallment,
  initialCharge,
  onClose,
  onChargeChanged,
  onSettled,
}: {
  isOpen: boolean
  storeId: number
  installment: Installment
  hasNextInstallment: boolean
  initialCharge?: PixInstallmentCharge
  onClose: () => void
  onChargeChanged: (charge: PixInstallmentCharge | null) => void
  onSettled?: () => void | Promise<void>
}) {
  const outstanding = getInstallmentOutstanding(installment)
  // Uma cobranca Pix ja baixada faz parte do historico, mas nao pode bloquear
  // uma nova emissao quando restar saldo nesta mesma parcela.
  const shouldGenerateRemainingBalance = Boolean(
    initialCharge
    && initialCharge.status === 'PAID'
    && initialCharge.settlementStatus === 'COMPLETED'
    && outstanding > 0.01,
  )
  const initialChargeForModal = shouldGenerateRemainingBalance ? null : initialCharge || null
  const [mounted, setMounted] = useState(false)
  const [charge, setCharge] = useState<PixInstallmentCharge | null>(initialChargeForModal)
  const [amountText, setAmountText] = useState(money(outstanding))
  const [quoteReady, setQuoteReady] = useState(false)
  const [interestText, setInterestText] = useState('0,00')
  const [strategy, setStrategy] = useState<'baixa_parcial' | 'somar_proxima'>(() => getDefaultPartialReceiptStrategy(hasNextInstallment))
  const [pendingOperation, setPendingOperation] = useState<PendingOperation>(null)
  const [isAuthOpen, setIsAuthOpen] = useState(false)
  const [isWorking, startTransition] = useTransition()
  const [isSending, setIsSending] = useState(false)
  const automaticallyFinishedChargeId = useRef<number | null>(null)

  useEffect(() => setMounted(true), [])
  useEffect(() => {
    if (!isOpen) return
    setCharge(initialChargeForModal)
    setAmountText(money(outstanding))
    setInterestText('0,00')
    setStrategy(getDefaultPartialReceiptStrategy(hasNextInstallment))
    setPendingOperation(null)
  }, [isOpen, initialChargeForModal, outstanding, hasNextInstallment])

  const amount = parseMoney(amountText)
  const interest = parseMoney(interestText)
  const preview = getInstallmentReceiptPreview({ outstanding, receivedAmount: amount, interestAmount: interest })
  const { principalAmount: principal, difference, isPartial, isOverpayment } = preview
  const canGenerate = quoteReady && amount > 0 && principal > 0 && (!isOverpayment || hasNextInstallment)

  const expiresAt = useMemo(() => charge?.expiresAt ? new Date(charge.expiresAt).toLocaleString('pt-BR') : null, [charge?.expiresAt])

  const updateCharge = useCallback((next: PixInstallmentCharge | null) => {
    setCharge(next)
    onChargeChanged(next)
  }, [onChargeChanged])

  const resetChargeForm = () => {
    updateCharge(null)
    setAmountText(money(outstanding))
    setInterestText('0,00')
    setStrategy(getDefaultPartialReceiptStrategy(hasNextInstallment))
  }

  const openReceipt = useCallback(async (paymentIds: number[]) => {
    if (paymentIds.length === 0) return false
    try {
      await printReceiptInPlace(`/print/recibo/${paymentIds.join('-')}?t=${Date.now()}`)
      return true
    } catch {
      return false
    }
  }, [])

  const finishSettledCharge = useCallback(async (nextCharge: PixInstallmentCharge, messagePrefix = 'Pagamento confirmado') => {
    notifyInstallmentChange(storeId)
    updateCharge(nextCharge)
    const receiptOpened = await openReceipt(nextCharge.settlementPaymentIds || [])
    await onSettled?.()
    onClose()
    toast.success(receiptOpened
      ? `${messagePrefix}, baixa concluida e recibo aberto.`
      : `${messagePrefix} e baixa concluida. Use Recibos para imprimir.`)
  }, [onClose, onSettled, openReceipt, updateCharge, storeId])

  useEffect(() => {
    if (!isOpen || !charge) return
    if (charge.status === 'PAID' && charge.settlementStatus === 'COMPLETED') return
    if (!['CREATING', 'PENDING', 'PAID'].includes(charge.status)) return

    let cancelled = false
    let inFlight = false
    const pollSicrediCharge = async () => {
      if (inFlight) return
      inFlight = true
      try {
        const result = charge.status === 'CREATING'
          ? await getPixInstallmentCharge(storeId, charge.id)
          : await refreshPixInstallmentCharge({ storeId, chargeId: charge.id })
        if (cancelled || !result.success || !result.data) return

        const nextCharge = result.data
        if (nextCharge.status === 'PAID' && nextCharge.settlementStatus === 'COMPLETED') {
          if (automaticallyFinishedChargeId.current === nextCharge.id) return
          automaticallyFinishedChargeId.current = nextCharge.id
          try {
            await finishSettledCharge(nextCharge, 'Pagamento confirmado automaticamente')
          } catch {
            automaticallyFinishedChargeId.current = null
            toast.error('O pagamento foi baixado, mas nao foi possivel concluir a atualizacao da tela. Abra a parcela novamente.')
          }
          return
        }

        if (
          nextCharge.status !== charge.status
          || nextCharge.settlementStatus !== charge.settlementStatus
          || nextCharge.paidAt !== charge.paidAt
          || nextCharge.pixCopyPaste !== charge.pixCopyPaste
        ) {
          updateCharge(nextCharge)
        }
      } catch {
        // Falhas transitorias ficam silenciosas; o botao manual permanece disponivel.
      } finally {
        inFlight = false
      }
    }

    const timer = window.setInterval(() => void pollSicrediCharge(), 5000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [charge, finishSettledCharge, isOpen, storeId, updateCharge])

  const requestAuthorization = (operation: Exclude<PendingOperation, null>) => {
    if (operation === 'create' && !canGenerate) {
      toast.error('Revise o valor e a estratégia antes de gerar o Pix.')
      return
    }
    setPendingOperation(operation)
    setIsAuthOpen(true)
  }

  const handleAuthorized = (employee: { id: number; authorization_token?: string }) => {
    setIsAuthOpen(false)
    const operation = pendingOperation
    setPendingOperation(null)
    if (!operation) return
    const authorizationToken = employee.authorization_token
    if (!authorizationToken) {
      toast.error('A autorizacao do funcionario nao foi emitida. Informe o PIN novamente.')
      return
    }

    startTransition(async () => {
      if (operation === 'create') {
        const result = await createPixInstallmentCharge({
          storeId,
          installmentId: installment.id,
          amount,
          interestAmount: interest,
          strategy: isPartial ? strategy : 'quitacao_total',
          authorizationToken,
        })
        if (!result.success) {
          toast.error(result.message)
          return
        }
        if (result.data.status === 'PAID' && result.data.settlementStatus === 'COMPLETED') {
          await finishSettledCharge(result.data, 'Pagamento ja confirmado')
          return
        }
        updateCharge(result.data)
        if (result.data.status === 'PAID') {
          toast.success('Pagamento confirmado. A baixa automatica esta sendo concluida; atualize o status em instantes.')
          return
        }
        toast.success('Cobrança Pix criada. A parcela continua em aberto até a confirmação.')
        return
      }

      if (operation === 'recover') {
        if (!charge) return
        const result = await recoverPixInstallmentCharge({ storeId, chargeId: charge.id, authorizationToken })
        if (!result.success) {
          toast.error(result.message)
          return
        }
        updateCharge(result.data)
        toast.success('Geração Pix recuperada com sucesso.')
        return
      }

      if (!charge) return
      const result = await cancelPixInstallmentCharge({ storeId, chargeId: charge.id, authorizationToken })
      if (!result.success) {
        toast.error(result.message)
        return
      }
      if (result.data.status === 'PAID' && result.data.settlementStatus === 'COMPLETED') {
        await finishSettledCharge(result.data)
        return
      }
      if (result.data.status === 'PAID') {
        updateCharge(result.data)
        toast.success('Pagamento confirmado. A baixa automatica esta sendo concluida; atualize o status em instantes.')
        return
      }
      resetChargeForm()
      toast.success('Cobrança Pix cancelada. Você já pode gerar outro QR Code.')
    })
  }

  const copyCode = async () => {
    if (!charge?.pixCopyPaste) return
    try {
      await navigator.clipboard.writeText(charge.pixCopyPaste)
      toast.success('Código Pix copiado.')
    } catch {
      toast.error('Não foi possível copiar o código Pix.')
    }
  }

  const refreshStatus = () => {
    if (!charge) return
    startTransition(async () => {
      const result = await refreshPixInstallmentCharge({ storeId, chargeId: charge.id })
      if (!result.success) {
        toast.error(result.message)
        return
      }
      if (result.data.status === 'PAID' && result.data.settlementStatus === 'COMPLETED') {
        await finishSettledCharge(result.data)
        return
      }
      updateCharge(result.data)
      toast.success(`Status atualizado: ${statusLabel(result.data)}.`)
    })
  }

  const reconcileBeforeNewCharge = () => {
    if (!charge) return resetChargeForm()
    if (charge.status === 'EXPIRED') {
      resetChargeForm()
      toast.success('A cobranca expirada foi encerrada. Informe os dados para gerar um novo QR Code.')
      return
    }
    startTransition(async () => {
      const result = await refreshPixInstallmentCharge({ storeId, chargeId: charge.id })
      if (!result.success) {
        toast.error('Não foi possível confirmar o status no Sicredi. Não gere outro QR Code ainda.')
        return
      }
      updateCharge(result.data)
      if (result.data.status === 'PENDING') {
        toast.error('Esta cobrança ainda está ativa no Sicredi. Use o QR existente ou cancele-a antes de gerar outro.')
        return
      }
      if (result.data.status === 'PAID') {
        toast.error(result.data.settlementStatus === 'COMPLETED'
          ? 'Esta cobrança já foi paga e baixada.'
          : 'Esta cobrança foi paga, mas a baixa ainda precisa ser concluída.')
        return
      }
      if (result.data.status === 'ERROR' || result.data.status === 'DIVERGENT') {
        toast.error('A cobrança não foi localizada na primeira conferência. Aguarde alguns segundos e confira novamente antes de gerar outro QR Code.')
        return
      }
      resetChargeForm()
      toast.success(charge.status === 'ERROR'
        ? 'A cobrança anterior não foi localizada. Você já pode gerar um novo QR Code.'
        : 'A cobrança anterior foi encerrada. Você já pode gerar um novo QR Code.')
    })
  }

  const sendWhatsApp = async () => {
    if (!charge || isSending) return
    setIsSending(true)
    try {
      const result = await sendPixInstallmentChargeWhatsApp({ storeId, chargeId: charge.id })
      if (!result.success) return toast.error(result.message)
      if (result.data.shouldOpenExternal && result.data.externalUrl) window.open(result.data.externalUrl, '_blank', 'noopener,noreferrer')
      toast.success(result.data.shouldOpenExternal ? 'Mensagem preparada no WhatsApp externo.' : 'Cobrança enviada pelo WhatsApp da loja.')
    } finally {
      setIsSending(false)
    }
  }

  if (!mounted || !isOpen) return null

  return createPortal(
    <>
      <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/80 p-4 pt-12 backdrop-blur-sm">
        <div className="max-h-[calc(100vh-6rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-cyan-500/20 bg-slate-950 shadow-2xl">
          <header className="sticky top-0 z-10 flex items-center justify-between border-b border-cyan-500/20 bg-cyan-950/40 px-5 py-4 backdrop-blur">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-cyan-500/15 p-2 text-cyan-300"><QrCode className="h-5 w-5" /></div>
              <div><h3 className="font-bold text-cyan-100">Pix da parcela {installment.numero_parcela}</h3><p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400/60">Sicredi · cobrança dinâmica</p></div>
            </div>
            <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-white/5 hover:text-white"><X className="h-5 w-5" /></button>
          </header>

          <div className="space-y-5 p-5">
            {charge ? (
              <>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Valor da cobrança</p>
                  <p className="mt-1 text-4xl font-black text-white">R$ {money(charge.amount)}</p>
                  <p className={`mt-3 text-xs font-bold ${charge.status === 'PENDING' || (charge.status === 'PAID' && charge.settlementStatus !== 'COMPLETED') ? 'text-amber-300' : charge.status === 'PAID' ? 'text-emerald-300' : 'text-slate-400'}`}>{statusLabel(charge)}</p>
                  {expiresAt && charge.status === 'PENDING' ? <p className="mt-1 text-[10px] text-slate-500">Válido até {expiresAt}</p> : null}
                </div>

                {charge.pixCopyPaste ? <div className="flex justify-center rounded-xl bg-white p-4"><QRCodeSVG value={charge.pixCopyPaste} size={210} level="M" includeMargin /></div> : null}

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Pix copia e cola</label>
                  <div className="mt-1 rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[10px] break-all text-slate-300">{charge.pixCopyPaste || 'Código não retornado pelo Sicredi.'}</div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button onClick={copyCode} disabled={!charge.pixCopyPaste} className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"><Clipboard className="h-4 w-4" /> Copiar código</button>
                  <button onClick={() => void sendWhatsApp()} disabled={isSending || charge.status !== 'PENDING'} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50">{isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} Enviar WhatsApp</button>
                </div>

                {charge.status === 'CREATING' ? <div className="space-y-2"><p className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3 text-xs text-cyan-100">A cobrança está sendo gerada. Se não concluir após dois minutos, use a recuperação abaixo.</p><button onClick={() => requestAuthorization('recover')} disabled={isWorking} className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/10 py-3 text-xs font-bold text-cyan-100 hover:bg-cyan-500/20 disabled:opacity-50"><RefreshCw className="h-4 w-4" /> Recuperar geração</button></div> : <button onClick={refreshStatus} disabled={isWorking} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-3 text-xs font-bold text-slate-300 hover:bg-white/10 disabled:opacity-50">{isWorking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Conferir pagamento</button>}

                {charge.status === 'ERROR' ? <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-100">Não foi possível concluir a emissão. Vamos conferir se o QR Code chegou a ser criado antes de liberar uma nova cobrança.</p> : null}
                {charge.status === 'PENDING' ? <button onClick={() => requestAuthorization('cancel')} disabled={isWorking} className="w-full rounded-xl border border-rose-500/20 bg-rose-500/10 py-3 text-xs font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50">Cancelar / alterar valor</button> : null}
                {charge.status === 'EXPIRED' || charge.status === 'CANCELLED' || charge.status === 'ERROR' ? <button onClick={reconcileBeforeNewCharge} disabled={isWorking} className="w-full rounded-xl border border-cyan-500/20 bg-cyan-500/10 py-3 text-xs font-bold text-cyan-100 hover:bg-cyan-500/20 disabled:opacity-50">{charge.status === 'EXPIRED' ? 'Gerar novo QR Code' : charge.status === 'ERROR' ? 'Conferir situação do QR Code' : 'Confirmar e gerar novo QR Code'}</button> : null}
                {charge.status === 'PAID' && charge.settlementStatus !== 'COMPLETED' ? <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-200">O pagamento foi confirmado no Sicredi, mas a baixa ainda não foi concluída. Use “Conferir pagamento” para reprocessar com segurança.</p> : null}
              </>
            ) : (
              <>
                <div className="text-center"><p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Saldo atual da parcela</p><p className="mt-1 text-4xl font-black text-white">R$ {money(outstanding)}</p></div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-bold text-slate-300">Valor a cobrar<input value={amountText} onChange={(event) => setAmountText(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-right text-lg font-bold text-emerald-300 outline-none focus:border-emerald-500/50" /></label>
                  <InstallmentLateCharges storeId={storeId} installmentId={installment.id} day={getLocalDateKey()} onChange={(net, ready) => {
                    setQuoteReady(ready)
                    setAmountText(money(Math.max(0, amount - interest + net)))
                    setInterestText(money(net))
                  }}>
                  <label className="block text-xs font-bold text-slate-300">Juros / multa<input value={interestText} onChange={(event) => setInterestText(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-right text-lg font-bold text-amber-300 outline-none focus:border-amber-500/50" /></label>
                  </InstallmentLateCharges>
                </div>

                {isPartial ? <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4"><div className="flex items-center gap-2 text-sm font-bold text-amber-200"><AlertTriangle className="h-4 w-4" /> Restarão R$ {money(difference)} da dívida</div><label className="mt-3 flex gap-2 text-xs text-slate-300"><input type="radio" checked={strategy === 'baixa_parcial'} onChange={() => setStrategy('baixa_parcial')} /> Manter o restante nesta parcela</label><label className={`mt-2 flex gap-2 text-xs ${hasNextInstallment ? 'text-slate-300' : 'text-slate-600'}`}><input type="radio" disabled={!hasNextInstallment} checked={strategy === 'somar_proxima'} onChange={() => setStrategy('somar_proxima')} /> Transferir o restante para a próxima parcela</label></div> : null}
                {isOverpayment ? <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-4 text-xs text-blue-200"><strong>Amortização extra: R$ {money(Math.abs(difference))}.</strong><span className="mt-1 block">O excedente será descontado automaticamente das próximas parcelas pendentes.</span></div> : null}
                {isOverpayment && !hasNextInstallment ? <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-200">Não existe uma parcela posterior para receber o valor excedente. Reduza o valor do Pix.</p> : null}
                <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-400">Gerar o QR Code não baixa a parcela. A cobrança ficará pendente até a confirmação do Sicredi.</p>
                <button onClick={() => requestAuthorization('create')} disabled={isWorking || !canGenerate} className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 py-4 text-sm font-black uppercase tracking-wide text-cyan-950 hover:bg-cyan-400 disabled:opacity-50">{isWorking ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />} Gerar QR Code</button>
              </>
            )}
          </div>
        </div>
      </div>
      <EmployeeAuthModal
        storeId={storeId}
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={handleAuthorized}
        title={pendingOperation === 'cancel' ? 'Autorizar cancelamento do Pix' : pendingOperation === 'recover' ? 'Autorizar recuperação do Pix' : 'Autorizar geração do Pix'}
        description="Insira seu PIN para continuar."
        purpose={pendingOperation === 'cancel' ? 'pix_charge_cancel' : pendingOperation === 'recover' ? 'pix_charge_recover' : 'pix_charge_create'}
        authorizationContext={(pendingOperation === 'cancel' || pendingOperation === 'recover') && charge
          ? String(charge.id)
          : createAuthorizationContext(installment.id, amount, interest, isPartial ? strategy : 'quitacao_total')}
      />
    </>,
    document.body,
  )
}
