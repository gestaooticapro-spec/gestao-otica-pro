'use client'

import { useEffect, useState } from 'react'
import { getWallet, type GetWalletResult } from '@/lib/actions/wallet.actions'

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const date = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })

export default function CustomerWallet({ storeId, customerId, revision }: {
  storeId: number
  customerId: number
  revision?: string
}) {
  const key = [storeId, customerId, revision].join('/')
  const [result, setResult] = useState<{ key: string; value: GetWalletResult }>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!customerId) return
    let request = 0
    function refresh() {
      const current = ++request
      getWallet(storeId, customerId).catch(() => ({ success: false })).then(value => {
        if (current === request) setResult({ key, value })
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      request++
      window.removeEventListener('focus', refresh)
    }
  }, [storeId, customerId, key, retry])

  if (!customerId) return null
  const data = result?.key === key ? result.value.data : undefined
  if (!data) return <div className="my-2 text-xs text-slate-400">
    {result?.key === key
      ? <button type="button" onClick={() => setRetry(n => n + 1)}>Crédito indisponível · Tentar novamente</button>
      : 'Consultando crédito em loja…'}
  </div>
  return (
    <details key={key} className="my-2 rounded-xl border border-emerald-500/30 bg-emerald-950 p-3 text-sm text-emerald-50">
      <summary className="cursor-pointer font-semibold">
        Crédito em loja · {money.format(data.balance)}
        <span className="ml-2 text-xs font-normal text-emerald-200">Extrato</span>
      </summary>
      <div className="mt-2 max-h-52 space-y-2 overflow-auto">
        {!data.transactions.length && <p>Sem movimentações nesta loja.</p>}
        {data.transactions.length === 50 && <p>Últimas 50 movimentações</p>}
        {data.transactions.map(item => (
          <div key={item.id} className="border-t border-emerald-100/20 pt-2">
            <div className="flex flex-wrap justify-between gap-2">
              <span>{date.format(new Date(item.created_at))}</span>
              <strong className={item.amount < 0 ? 'text-orange-200' : 'text-emerald-200'}>{money.format(item.amount)}</strong>
            </div>
            <p className="break-words text-xs">{item.description || (item.amount < 0 ? 'Uso do crédito' : 'Crédito recebido')}</p>
          </div>
        ))}
      </div>
    </details>
  )
}
