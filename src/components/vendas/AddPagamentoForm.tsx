//============================
//📄 ARQUIVO: src/components/vendas/AddPagamentoForm.tsx
//============================

'use client'

import CustomerWallet from '@/components/CustomerWallet'
import { useState, useEffect, useRef } from 'react'
import { useFormState, useFormStatus } from 'react-dom'
import {
  addPagamento,
  type SavePagamentoResult,
} from '@/lib/actions/vendas.actions'
import { Loader2, DollarSign, X, AlertCircle, CheckCircle2, Wallet, Info, QrCode } from 'lucide-react'
import EmployeeAuthModal from '@/components/modals/EmployeeAuthModal'
import { toast } from 'sonner'
import { Database } from '@/lib/database.types'
import { getPixProviderForStore } from '@/lib/actions/pix-installment.actions'
import PixSaleChargeModal from '@/components/modals/PixSaleChargeModal'
import { getPixSaleCharge, type PixSaleCharge } from '@/lib/actions/pix-sale.actions'
import {
  BONUSCRED_PAYMENT_METHOD,
  isBonusCredEnabledForStore,
  isParcelablePaymentMethod,
} from '@/lib/payment-methods'

type Employee = Database['public']['Tables']['employees']['Row']

type AddPagamentoFormProps = {
  vendaId: number
  customerId: number
  storeId: number
  valorRestante: number
  onPaymentAdded: () => Promise<void>
  onPixSaleChargeChanged?: (charge: PixSaleCharge | null) => void
  disabled: boolean
  isQuitado?: boolean
  isModal?: boolean
}

const formatCurrency = (value: number | null | undefined): string => {
  return (value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}
const getToday = (): string => new Date().toISOString().split('T')[0]
const isActivePixSaleCharge = (charge: PixSaleCharge | null) => Boolean(
  charge && (
    charge.status === 'CREATING'
    || charge.status === 'PENDING'
    || (charge.status === 'PAID' && charge.settlementStatus !== 'COMPLETED')
  )
)

function SubmitFinalButton({ employeeName }: { employeeName: string | null }) {
  const { pending } = useFormStatus()

  return (
    <button
      type="submit"
      disabled={pending || !employeeName}
      className="flex items-center justify-center gap-1.5 w-full h-8 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500/50 rounded-lg shadow-lg shadow-emerald-900/20 transition-all font-bold uppercase tracking-wide text-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
      title={!employeeName ? "Autentique o vendedor" : `Registrar por: ${employeeName}`}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" />
        : <><CheckCircle2 className="h-4 w-4" /><span>CONFIRMAR</span></>}
    </button>
  )
}

export default function AddPagamentoForm({
  vendaId,
  customerId,
  storeId,
  valorRestante,
  onPaymentAdded,
  onPixSaleChargeChanged,
  disabled,
  isQuitado = false,
  isModal = false,
}: AddPagamentoFormProps) {

  const formRef = useRef<HTMLFormElement>(null)
  const lastProcessedTs = useRef<number>(0)
  const creditAttempt = useRef<{ key: string; payload: string } | null>(null)

  const initialState: SavePagamentoResult = { success: false, message: '' }
  const [saveState, dispatchSave] = useFormState(addPagamento, initialState)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [authedEmployee, setAuthedEmployee] = useState<Pick<Employee, 'id' | 'full_name'> | null>(null)

  const [valorPago, setValorPago] = useState(formatCurrency(valorRestante))
  const [formaPagamento, setFormaPagamento] = useState('PIX Remoto')
  const [parcelas, setParcelas] = useState(1)
  const [dataPagamento, setDataPagamento] = useState(getToday())
  const [obs, setObs] = useState<string>('')
  const [pixProvider, setPixProvider] = useState<'manual' | 'sicredi'>('manual')
  const [isPixSaleModalOpen, setIsPixSaleModalOpen] = useState(false)
  const [shouldCreatePixSale, setShouldCreatePixSale] = useState(false)
  const [existingPixSaleCharge, setExistingPixSaleCharge] = useState<PixSaleCharge | null>(null)
  const [isCheckingExistingPixSaleCharge, setIsCheckingExistingPixSaleCharge] = useState(false)

  useEffect(() => {
    void getPixProviderForStore(storeId).then(setPixProvider)
  }, [storeId])

  useEffect(() => {
    if (formaPagamento !== 'Pix Sicredi') {
      setExistingPixSaleCharge(null)
      setIsCheckingExistingPixSaleCharge(false)
      return
    }
    let cancelled = false
    setIsCheckingExistingPixSaleCharge(true)
    void getPixSaleCharge(storeId, vendaId).then((charge) => {
      if (cancelled) return
      setExistingPixSaleCharge(charge)
      if (charge && isActivePixSaleCharge(charge)) setValorPago(formatCurrency(charge.amount))
    }).finally(() => {
      if (!cancelled) setIsCheckingExistingPixSaleCharge(false)
    })
    return () => { cancelled = true }
  }, [formaPagamento, storeId, vendaId])

  // LÓGICA DE CONTROLE DO CAMPO PARCELAS
  const isParcelable = isParcelablePaymentMethod(formaPagamento)

  // Resetar para 1x se mudar para método não parcelável
  useEffect(() => {
    if (!isParcelable) {
      setParcelas(1)
    }
  }, [formaPagamento, isParcelable])

  useEffect(() => {
    if (saveState.success && saveState.timestamp && saveState.timestamp > lastProcessedTs.current) {
      lastProcessedTs.current = saveState.timestamp
      creditAttempt.current = null
      setAuthedEmployee(null);
      setObs('');
      onPaymentAdded();
      toast.success(saveState.message || 'Pagamento registrado!', {
        description: 'Para imprimir o recibo, use o botão "Recibos" na barra inferior.',
        duration: 5000,
      });
    }
  }, [saveState, onPaymentAdded])

  useEffect(() => { setValorPago(formatCurrency(valorRestante)); }, [valorRestante])

  useEffect(() => {
    if (authedEmployee && formRef.current) {
      formRef.current.requestSubmit();
    }
  }, [authedEmployee])

  const handleAuthSuccess = (employee: Pick<Employee, 'id' | 'full_name'>) => {
    setAuthedEmployee(employee)
    setIsModalOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !authedEmployee) {
      e.preventDefault();
    }
  }

  const isBloqueado = disabled || isQuitado;
  const hasActivePixSaleCharge = isActivePixSaleCharge(existingPixSaleCharge)

  const labelStyle = 'block text-[10px] font-bold text-slate-400 mb-0.5 uppercase tracking-wider'
  // MODIFICADO: Estilos Dark Padronizados
  const inputStyle = 'block w-full rounded-md border border-white/10 bg-white/5 shadow-sm text-slate-200 h-9 text-xs px-2 focus:ring-1 focus:ring-emerald-500/50 focus:outline-none disabled:bg-white/5 disabled:text-slate-500 placeholder:text-slate-600 transition-all'

  const containerClass = isModal
    ? "bg-transparent p-3 h-full flex flex-col"
    : "relative bg-gradient-to-br from-emerald-600 to-teal-600 p-3 rounded-xl shadow-lg shadow-emerald-200 border border-white/20 flex flex-col";

  return (
    <div className={containerClass}>

      {!isModal && (
        <div className="flex items-center gap-1.5 mb-2 border-b border-white/20 pb-2">
          <div className="p-1 bg-white/20 rounded-md text-white">
            <Wallet className="h-4 w-4" />
          </div>
          <h3 className="text-xs font-bold text-white">
            Registrar Pagamento
          </h3>
        </div>
      )}

      <CustomerWallet storeId={storeId} customerId={customerId} revision={[saveState.timestamp, valorRestante].join('/')} />
      {authedEmployee && (
        <div className="mb-2">
          <div className="text-[10px] font-bold p-1.5 bg-white/90 rounded-md text-emerald-800 flex justify-between items-center animate-in fade-in slide-in-from-top-1 shadow-sm">
            <span>Autorizado por: {authedEmployee.full_name}</span>
            <button type="button" onClick={() => setAuthedEmployee(null)}><X className="h-3 w-3 hover:text-red-600" /></button>
          </div>
        </div>
      )}

      <form ref={formRef} action={(formData) => {
        const amount = Number(String(formData.get('valor_pago') || '').replace(/\./g, '').replace(',', '.'))
        const paidCents = Math.round(amount * 100)
        const remainingCents = Math.round(valorRestante * 100)
        if (!Number.isSafeInteger(paidCents) || paidCents <= 0) {
          toast.error('Informe um valor de pagamento válido.')
          return
        }
        if (!Number.isSafeInteger(remainingCents) || paidCents > remainingCents) {
          toast.error('O pagamento não pode superar A Receber. Registre somente o valor líquido, após devolver o troco.')
          return
        }
        if (formData.get('forma_pagamento') === 'Crédito em Loja') {
          const payload = JSON.stringify(Array.from(formData.entries()).filter(([name]) => name !== 'idempotency_key'))
          if (!creditAttempt.current || creditAttempt.current.payload !== payload) {
            creditAttempt.current = { key: crypto.randomUUID(), payload }
          }
          formData.set('idempotency_key', creditAttempt.current.key)
        }
        dispatchSave(formData)
      }} className="flex-1 flex flex-col space-y-2">
        <div className={`space-y-2 flex-1 ${isBloqueado ? 'opacity-50 pointer-events-none' : ''}`}>
          <input type="hidden" name="venda_id" value={vendaId} />
          <input type="hidden" name="customer_id" value={customerId} />
          <input type="hidden" name="employee_id" value={authedEmployee?.id ?? ''} />

          {!isParcelable && <input type="hidden" name="parcelas" value={parcelas} />}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelStyle}>Valor (R$)</label>
              <input
                name="valor_pago"
                type="text"
                value={valorPago}
                onChange={(e) => setValorPago(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={formaPagamento === 'Pix Sicredi' && (isCheckingExistingPixSaleCharge || hasActivePixSaleCharge)}
                className={`${inputStyle} font-bold text-emerald-400 text-right text-base`}
              />
              <p className="mt-1 text-[10px] text-slate-400">Informe o valor líquido, sem o troco devolvido.</p>
            </div>
            <div>
              <label className={labelStyle}>Forma</label>
              <select
                name="forma_pagamento"
                value={formaPagamento}
                onChange={(e) => {
                  const value = e.target.value
                  setFormaPagamento(value)
                  if (value !== 'Pix Sicredi') {
                    setIsPixSaleModalOpen(false)
                    setShouldCreatePixSale(false)
                  }
                }}
                className={`${inputStyle} font-bold cursor-pointer text-[10px]`}
              >
                <option value="PIX Remoto" className="bg-slate-800">PIX Remoto</option>
                {pixProvider === 'sicredi' && <option value="Pix Sicredi" className="bg-slate-800">Pix Sicredi</option>}
                <option value="PIX na maquininha" className="bg-slate-800">PIX na maquininha</option>
                <option value="Dinheiro" className="bg-slate-800">Dinheiro</option>
                <option value="Cartão Débito" className="bg-slate-800">Cartão Débito</option>
                <option value="Cartão Crédito" className="bg-slate-800">Cartão Crédito</option>
                {isBonusCredEnabledForStore(storeId) && <option value={BONUSCRED_PAYMENT_METHOD} className="bg-slate-800">{BONUSCRED_PAYMENT_METHOD}</option>}
                <option value="Cheque-Pré" className="bg-slate-800">Cheque-Pré</option>
                <option value="Transferência" className="bg-slate-800">Transferência</option>
                <option value="Boleto" className="bg-slate-800">Boleto</option>
                <option value="Crédito em Loja" className="bg-slate-800">Crédito em Loja</option>
              </select>
            </div>
          </div>

          {formaPagamento !== 'Pix Sicredi' && <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelStyle}>Parcelas</label>
              <select
                name="parcelas"
                value={parcelas}
                onChange={(e) => setParcelas(parseInt(e.target.value))}
                disabled={!isParcelable || isBloqueado}
                className={`${inputStyle} cursor-pointer text-[10px] ${!isParcelable ? 'bg-white/5 text-slate-500' : ''}`}
              >
                {[...Array(12)].map((_, i) => <option key={i + 1} value={i + 1} className="bg-slate-800">{i + 1}x</option>)}
              </select>
            </div>

            <div>
              <label className={labelStyle}>Data</label>
              <input
                type="date"
                name="data_pagamento"
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                className={`${inputStyle} text-[10px]`}
              />
            </div>
          </div>}

          {formaPagamento !== 'Pix Sicredi' && <div>
            <label className={labelStyle}>Observação</label>
            <input
              name="obs"
              type="text"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              onKeyDown={handleKeyDown}
              className={inputStyle}
              placeholder="Ex: Sinal óculos..."
            />
          </div>}

          {formaPagamento === 'Pix Sicredi' && hasActivePixSaleCharge && (
            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 p-3 text-xs text-cyan-100">
              <p className="font-bold">Já existe um Pix de R$ {formatCurrency(existingPixSaleCharge?.amount)} aguardando pagamento.</p>
              <p className="mt-1 text-cyan-100/70">Abra essa cobrança para acompanhar o pagamento antes de gerar outro QR Code.</p>
            </div>
          )}
        </div>

        {saveState.message && !saveState.success && (
          <div className="bg-red-500/20 border border-red-200/30 text-white text-[10px] font-bold p-2 rounded-lg flex items-center gap-1.5 animate-in fade-in backdrop-blur-sm">
            <AlertCircle className="h-3 w-3 flex-shrink-0" />
            {saveState.message}
          </div>
        )}

        <div className="pt-1">
          {isModal && !isQuitado && !disabled && formaPagamento !== 'Pix Sicredi' && (
            <div className="bg-sky-500/10 border border-sky-500/20 text-sky-200 text-[10px] font-bold p-2.5 rounded-lg flex items-start gap-2 mb-3 shadow-inner">
              <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
              <p className="leading-tight">
                Após registrar, o recibo ficará disponível no botão <span className="font-black text-white uppercase bg-white/10 px-1 rounded">Recibos</span> na barra inferior.
              </p>
            </div>
          )}
          
          {formaPagamento === 'Pix Sicredi' ? (
            <button type="button" disabled={isCheckingExistingPixSaleCharge} onClick={() => { setShouldCreatePixSale(!hasActivePixSaleCharge); setIsPixSaleModalOpen(true) }} className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg shadow-lg shadow-cyan-900/20 w-full bg-cyan-600 hover:bg-cyan-500 text-white border border-cyan-500/50 font-bold transition-all active:scale-95 uppercase tracking-wide disabled:cursor-wait disabled:opacity-60">
              {isCheckingExistingPixSaleCharge ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />} <span>{isCheckingExistingPixSaleCharge ? 'VERIFICANDO PIX...' : hasActivePixSaleCharge ? 'ACOMPANHAR PIX EXISTENTE' : 'GERAR PIX DA VENDA'}</span>
            </button>
          ) : isQuitado ? (
            <div className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg w-full bg-white/20 text-white border border-white/30 font-bold">
              <CheckCircle2 className="h-4 w-4" />
              VENDA QUITADA
            </div>
          ) : disabled ? (
            <div className="text-xs text-center font-bold text-white/30 p-2 bg-white/5 rounded-lg border border-white/5 uppercase tracking-wide cursor-not-allowed">Venda Fechada</div>
          ) : !authedEmployee ? (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg shadow-lg shadow-emerald-900/20 w-full bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500/50 font-bold transition-all active:scale-95 uppercase tracking-wide"
            >
              <DollarSign className="h-4 w-4" /> <span>AUTORIZAR E PAGAR</span>
            </button>
          ) : (
            <SubmitFinalButton employeeName={authedEmployee.full_name} />
          )}
        </div>
      </form>

      {isModalOpen && <EmployeeAuthModal storeId={storeId} isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={handleAuthSuccess} title="Autorizar Pagamento" description="Confirme seu PIN." />}
      <PixSaleChargeModal
        isOpen={isPixSaleModalOpen && formaPagamento === 'Pix Sicredi'}
        storeId={storeId}
        vendaId={vendaId}
        amount={parseFloat(valorPago.replace(/\./g, '').replace(',', '.')) || 0}
        requestCreationOnOpen={shouldCreatePixSale}
        onClose={() => { setIsPixSaleModalOpen(false); setShouldCreatePixSale(false) }}
        onPaymentAdded={onPaymentAdded}
        onChargeChanged={(current) => {
          setExistingPixSaleCharge(current)
          onPixSaleChargeChanged?.(current)
        }}
      />
    </div>
  )
}
