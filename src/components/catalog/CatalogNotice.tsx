'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { CatalogUpdate } from '@/lib/catalog-updates'

type UpdateListProps = { storeId: number; updates: CatalogUpdate[] }

export function CatalogUpdateList({ storeId, updates, onPreview }: UpdateListProps & { onPreview?: () => void }) {
  return (
    <ul className="mt-2 divide-y divide-white/10 text-sm">
      {updates.map(({ latest, current }) => (
        <li key={latest.id} className="flex items-center justify-between gap-3 py-2">
          <div>
            <strong className="text-white">{latest.versao}</strong>
            <p className="text-xs text-slate-300">Em uso · {current.versao}</p>
          </div>
          <Link prefetch={false} onClick={onPreview} href={`/dashboard/loja/${storeId}/tabela-precos?preview=${latest.id}`}
            className="shrink-0 font-bold text-cyan-300 hover:underline">Ver tabela</Link>
        </li>
      ))}
    </ul>
  )
}

export default function CatalogNotice({ updates, storeId, userId }: UpdateListProps & { userId: string }) {
  const [pending, setPending] = useState<CatalogUpdate[]>([])
  const prefix = `catalog-notice:${userId}:${storeId}:`

  useEffect(() => {
    function refresh() {
      try {
        setPending(updates.filter(({ latest }) => !localStorage.getItem(prefix + latest.id)))
      } catch {
        setPending(updates)
      }
    }
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [prefix, updates])

  if (!pending.length) return null

  function dismiss() {
    setPending([])
    try {
      for (const { latest } of pending) localStorage.setItem(prefix + latest.id, '1')
    } catch { /* Sem armazenamento, fecha apenas na tela atual. */ }
  }

  return (
    <aside className="flex items-start gap-3 rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-50">
      <details className="min-w-0 flex-1">
        <summary className="cursor-pointer py-1 font-bold hover:text-cyan-300">
          {pending.length === 1 ? '1 nova tabela disponível' : `${pending.length} novas tabelas disponíveis`}
          <span className="ml-3 text-xs text-cyan-300">Ver detalhes</span>
        </summary>
        <CatalogUpdateList storeId={storeId} updates={pending} />
      </details>
      <button type="button" aria-label="Dispensar avisos destas tabelas neste navegador"
        title="Ocultar até chegar uma nova tabela" className="rounded-lg p-1 hover:bg-white/10" onClick={dismiss}>
        <X size={18} />
      </button>
    </aside>
  )
}
