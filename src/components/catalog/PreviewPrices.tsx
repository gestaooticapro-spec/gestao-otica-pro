'use client'

import { useState } from 'react'
import type { CatalogUpdate } from '@/lib/catalog-updates'

export type PreviewRow = {
  id: string
  raw_label: string
  base_price: number | null
  sale_unit: string | null
  family: { nome: string }
  links: { price_mode: string; special_price: number | null; treatment: { nome: string } }[]
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (value: number | null) => value == null ? '—' : currency.format(value)
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function PreviewPrices({ current, latest, update }: {
  current: PreviewRow[]
  latest: PreviewRow[]
  update: CatalogUpdate
}) {
  const [search, setSearch] = useState('')
  const terms = normalize(search).trim().split(/\s+/)
  return <section>
    <input type="search" aria-label="Buscar nas duas tabelas" placeholder="Buscar família ou lente nas duas tabelas"
      className="mb-4 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm"
      value={search} onChange={e => setSearch(e.target.value)} />
    <div className="grid gap-4 md:grid-cols-2">
      {([['Atual', update.current, current], ['Nova', update.latest, latest]] as const).map(([label, version, offers]) => {
        const rows = offers.filter(o => terms.every(t => normalize(o.family.nome + ' ' + o.raw_label).includes(t)))
          .sort((a, b) => a.raw_label.localeCompare(b.raw_label, 'pt-BR'))
        return <div key={version.id} className="rounded-2xl border border-white/10 bg-slate-900 p-4">
          <h3 className="font-bold">{label} · {version.versao}</h3>
          <p className="my-2 text-xs text-slate-400">{rows.length} ofertas · Selecione uma lente para ver os tratamentos.</p>
          <div className="max-h-[55vh] overflow-y-auto">
            {rows.map(o => <details key={o.id} className="border-t border-white/10 py-3 text-sm">
              <summary className="cursor-pointer"><span className="float-right ml-2 text-cyan-200">{money(o.base_price)}</span>{o.raw_label}{o.sale_unit === 'pair_only' && <span className="block text-xs font-bold text-amber-300">Venda somente por par</span>}</summary>
              <p className="mt-2 text-xs text-slate-400">{o.family.nome} · {o.links.length ? 'Preços com tratamento' : 'Sem tratamentos adicionais'}</p>
              {o.links.map(link => <div key={link.treatment.nome} className="mt-2 flex justify-between gap-2 text-slate-300">
                {link.treatment.nome}
                <span>{money(link.price_mode === 'surcharge' ? (o.base_price ?? 0) + (link.special_price ?? 0) : link.special_price ?? o.base_price)}</span>
              </div>)}
            </details>)}
          </div>
        </div>
      })}
    </div>
  </section>
}
