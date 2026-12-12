'use client'

import { X } from 'lucide-react'
import type { PriceCounts, PriceFilters } from '@/lib/price-table'
import { groups, parentOf, toggleFlag } from '@/lib/price-table-commercial'

export function getClinicalLabel(category: string): string {
  const map: Record<string, string> = {
    multifocal: 'Multifocal',
    visao_simples: 'Visão Simples',
    ocupacional: 'Ocupacional',
    bifocal: 'Bifocal',
    controle_miopia: 'Controle Miopia',
    plana_solar: 'Solar/Plana',
    mista: 'Mista',
    indefinida: 'Indefinida',
  }
  return map[category] || category
}

export default function PriceTableFilters({ counts, filters, onChange }: {
  counts: PriceCounts
  filters: PriceFilters
  onChange: (filters: PriceFilters) => void
}) {
  function pill(key: string, label: string, count: number, active: boolean, onClick: () => void) {
    return (
      <button key={key} type="button" aria-pressed={active} onClick={onClick}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
          active ? 'border-cyan-400/40 bg-cyan-400/15 text-cyan-100' : 'border-white/10 bg-white/5 text-slate-300 hover:border-cyan-300/40 hover:text-white'
        }`}>
        {label}
        <span className="text-[11px] font-medium tabular-nums opacity-75">{count}</span>
        {active && <X aria-hidden className="h-3 w-3" />}
      </button>
    )
  }

  function group(title: string, buttons: React.ReactNode[], hint?: string) {
    if (!buttons.length) return null
    return (
      <fieldset key={title} className="min-w-0">
        <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">{title}</legend>
        {hint && <p className="mb-2 text-xs text-slate-400">{hint}</p>}
        <div className="flex flex-wrap gap-2">{buttons}</div>
      </fieldset>
    )
  }

  function single(key: Exclude<keyof PriceCounts, 'featureFilter'>, title: string, hint?: string) {
    const selected = filters[key]
    const map: ReadonlyMap<string | number, number> = counts[key]
    const values = [...map.keys()]
    if (selected != null && !map.has(selected)) values.push(selected)
    values.sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true }))
    if (key === 'indiceFilter' || key === 'alturaFilter') values.sort((a, b) => Number(a) - Number(b))
    if (key === 'familyFilter') {
      if (!values.length) return null
      return (
        <label className="block text-xs font-bold text-slate-300">Família
          <select value={selected ?? ''} onChange={event => onChange({ ...filters, familyFilter: event.target.value || null })}
            className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white">
            <option value="">Todas as famílias</option>
            {values.map(value => <option key={value} value={value}>{value} ({map.get(value) ?? 0})</option>)}
          </select>
        </label>
      )
    }
    return group(title, values.map(value => {
      const label = key === 'clinicalFilter' ? getClinicalLabel(String(value))
        : key === 'indiceFilter' ? Number(value).toFixed(2).replace('.', ',')
        : key === 'alturaFilter' ? value + ' mm' : String(value)
      return pill(String(value), label, map.get(value) ?? 0, selected === value,
        () => onChange({ ...filters, [key]: selected === value ? null : value }))
    }), hint)
  }

  const selected = filters.featureFilter
  return (
    <div className="space-y-4 border-t border-white/10 pt-4">
      <p className="text-xs text-slate-400">Os números indicam ofertas. Os tratamentos podem estar incluídos ou disponíveis como adicionais compatíveis.</p>
      {single('laboratorioFilter', 'Laboratório')}
      {single('clinicalFilter', 'Categoria')}
      {single('materialFilter', 'Material')}
      {single('indiceFilter', 'Índice')}
      {single('alturaFilter', 'Altura de montagem', 'Inclui apenas lentes com altura mínima informada até o valor escolhido.')}
      {groups.map(([title, labels]) => group(title, Object.entries(labels).flatMap(([key, label]) => {
        const parent = parentOf(key)
        const count = counts.featureFilter.get(key) ?? 0
        const active = selected.includes(key)
        if (!active && (!count || (parent && !selected.includes(parent)))) return []
        return [pill(key, label, count, active, () => onChange({ ...filters, featureFilter: toggleFlag(selected, key) }))]
      })))}
      {single('sectionFilter', 'Seção')}
      {single('familyFilter', 'Família')}
    </div>
  )
}
