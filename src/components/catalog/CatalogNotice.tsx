'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { CatalogUpdate } from '@/lib/catalog-updates'

export default function CatalogNotice({ update, storeId, userId }: {
  update: CatalogUpdate
  storeId: number
  userId?: string
}) {
  const { latest, current } = update
  const key = `catalog-notice:${userId}:${storeId}:${latest.id}`
  const [visible, setVisible] = useState(!userId)
  useEffect(() => {
    if (!userId) return
    try { setVisible(!localStorage.getItem(key)) } catch { setVisible(true) }
  }, [userId, key])
  if (!visible) return null
  return (
    <aside className="flex flex-wrap items-center gap-3 rounded-2xl border border-cyan-300/25 bg-cyan-400/10 p-4 text-sm text-cyan-50">
      <div className="min-w-48 flex-1">
        <strong>Nova tabela disponível · {latest.versao}</strong>
        <p className="mt-1 text-xs text-slate-300">Esta loja usa {current.versao}.</p>
      </div>
      <Link prefetch={false} href={`/dashboard/loja/${storeId}/tabela-precos?preview=${latest.id}`}
        className="rounded-xl bg-cyan-300 px-4 py-2 font-bold text-slate-950 hover:bg-cyan-200">Ver tabela</Link>
      {userId && <button type="button" aria-label={`Dispensar aviso de ${latest.versao} neste navegador`}
        className="rounded-xl p-2 hover:bg-white/10" onClick={() => {
          setVisible(false)
          try { localStorage.setItem(key, '1') } catch { /* Navegação sem armazenamento. */ }
        }}><X size={16} /></button>}
    </aside>
  )
}
