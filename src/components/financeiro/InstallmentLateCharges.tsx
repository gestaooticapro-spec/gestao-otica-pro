'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getInstallmentLateCharges } from '@/lib/actions/installment-late-charges.actions'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function InstallmentLateCharges({ storeId, installmentId, day, onChange, children }: {
  storeId: number
  installmentId: number
  day: string
  onChange: (net: number, ready: boolean) => void
  children: ReactNode
}) {
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof getInstallmentLateCharges>>>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [discount, setDiscount] = useState('0')
  const notify = useRef(onChange)
  notify.current = onChange
  useEffect(() => {
    let active = true
    setQuote(undefined)
    setFailed(false)
    setDiscount('0')
    notify.current(0, false)
    getInstallmentLateCharges(storeId, installmentId, day).then(result => {
      if (!active) return
      setQuote(result)
      notify.current(result ? Math.round((result.fine + result.interest) * 100) / 100 : 0, true)
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [storeId, installmentId, day, attempt])
  if (failed) return <button type="button" onClick={() => setAttempt(a => a + 1)}>Erro ao consultar encargos. Tentar novamente</button>
  if (quote === undefined) return <p role="status">Calculando encargos…</p>
  if (quote === null) return <>{children}</>
  const gross = Math.round((quote.fine + quote.interest) * 100) / 100
  if (!gross) return null
  return <div className="rounded-xl border border-amber-500/30 p-3 text-sm space-y-2">
    <p>Multa {currency.format(quote.fine)} · Juros de mora {currency.format(quote.interest)}</p>
    <label className="block">Desconto nos encargos (R$)
      <input className="ml-2 rounded bg-slate-900 p-2" type="number" min="0" max={gross} step="0.01" value={discount}
        onChange={event => {
          const value = event.target.value
          setDiscount(value)
          const valid = event.target.validity.valid
          notify.current(valid ? Math.round((gross - Number(value)) * 100) / 100 : 0, valid)
        }} />
    </label>
  </div>
}
