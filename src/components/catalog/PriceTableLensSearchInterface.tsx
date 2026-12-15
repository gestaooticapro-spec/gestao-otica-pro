'use client'

import Link from 'next/link'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, ChevronUp, Filter, Search, Tag, X } from 'lucide-react'
import { getLensSearchIndex } from '@/lib/actions/price-table.actions'
import PriceTableFilters from './PriceTableFilters'
import { emptyFilters, filterPriceOffers, type PriceFilters, type PriceTableMixedOffer } from '@/lib/price-table'

function formatCurrency(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '-'
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function getOfferLabel(offer: PriceTableMixedOffer): string {
  return offer.displayName || offer.canonicalLabel || offer.rawLabel
}

function matchesSearch(offer: PriceTableMixedOffer, term: string): boolean {
  const haystack = [
    offer.familyName,
    getOfferLabel(offer),
    offer.rawLabel,
    offer.canonicalLabel || '',
    offer.sourceLaboratorio,
    offer.sourceVersao,
    offer.material || '',
    offer.indiceRefracao != null ? String(offer.indiceRefracao) : '',
  ]
    .join(' ')
    .toLowerCase()

  return haystack.includes(term)
}

export default function PriceTableLensSearchInterface({
  storeId, activeCount,
}: {
  storeId: number
  activeCount: number
}) {
  const [offers, setOffers] = useState<PriceTableMixedOffer[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [limit, setLimit] = useState(40)
  const [search, setSearch] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [filters, setFilters] = useState<PriceFilters>(emptyFilters)
  const { clinicalFilter, materialFilter, indiceFilter, featureFilter, alturaFilter } = filters
  const deferredSearch = useDeferredValue(search.trim().toLowerCase())

  const requested = showFilters || deferredSearch.length >= 2
  useEffect(() => {
    if (requested && state === 'idle') setState('loading')
  }, [requested, state])

  useEffect(() => {
    if (state !== 'loading') return
    let current = true
    getLensSearchIndex(storeId).then(rows => {
      if (!current) return
      setOffers(rows)
      setState('ready')
    }).catch(() => {
      if (current) setState('failed')
    })
    return () => { current = false }
  }, [state, storeId])

  const activeFilterCount = Object.values(filters).reduce<number>((n, value) =>
    n + (Array.isArray(value) ? value.length : Number(value != null)), 0)
  const hasSearchOrFilter = deferredSearch.length >= 2 || activeFilterCount > 0
  const { counts, filteredOffers } = useMemo(() => {
    const result = filterPriceOffers(offers, filters, offer =>
      deferredSearch.length < 2 || matchesSearch(offer, deferredSearch))
    if (hasSearchOrFilter) {
      result.filteredOffers.sort((left, right) =>
        left.familyName.localeCompare(right.familyName)
        || getOfferLabel(left).localeCompare(getOfferLabel(right))
        || left.sourceLaboratorio.localeCompare(right.sourceLaboratorio))
    }
    return result
  }, [filters, offers, deferredSearch, hasSearchOrFilter])

  useEffect(() => { setLimit(40) }, [filteredOffers])

  const clearFilters = () => setFilters(emptyFilters)

  const buildOpenTableHref = (offer: PriceTableMixedOffer) => {
    const params = new URLSearchParams()
    params.set('scope', 'laboratorio')
    params.set('versionId', offer.sourceVersionId)
    if (search.trim()) params.set('q', search.trim())
    if (alturaFilter != null) params.set('altura', String(alturaFilter))
    if (clinicalFilter) params.set('clinical', clinicalFilter)
    if (featureFilter.length > 0) params.set('feature', featureFilter.join(','))
    if (materialFilter) params.set('material', materialFilter)
    if (indiceFilter != null) params.set('indice', String(indiceFilter))
    return `/dashboard/loja/${storeId}/tabela-precos?${params.toString()}`
  }

  return (
    <div className="rounded-[2rem] border border-white/10 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 p-6 shadow-[0_25px_80px_rgba(2,6,23,0.35)] sm:p-7">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-cyan-300/80">
              Tabela de Precos
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">
              Pesquisa por lente
            </h2>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-xs uppercase tracking-[0.2em] text-slate-500">
            {activeCount} tabelas ativas
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-md sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por lente, familia, material ou laboratorio"
                className="w-full rounded-2xl border border-white/10 bg-black/20 py-3 pl-10 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/40"
              />
            </div>

            <button
              onClick={() => setShowFilters((current) => !current)}
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold uppercase tracking-wider transition-all ${
                showFilters || activeFilterCount
                  ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200'
                  : 'border-white/10 text-slate-400 hover:border-white/20 hover:text-white'
              }`}
            >
              {showFilters ? <ChevronUp className="h-4 w-4" /> : <Filter className="h-4 w-4" />}
              Filtros
              {activeFilterCount > 0 ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-black text-slate-950">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>

            {activeFilterCount > 0 ? (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 transition hover:text-red-300"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            ) : null}
          </div>

          {showFilters && state === 'ready' && <PriceTableFilters counts={counts} filters={filters} onChange={setFilters} />}
        </div>

        {requested && state === 'failed' ? (
          <p role="alert" className="p-4 text-amber-200">
            Não foi possível consultar as lentes. <button className="underline" onClick={() => setState('loading')}>Tentar novamente</button>
          </p>
        ) : requested && state !== 'ready' ? (
          <p role="status" className="p-4 text-slate-300">Consultando tabelas ativas…</p>
        ) : !hasSearchOrFilter ? (
          <div className="rounded-3xl border border-dashed border-white/10 bg-black/10 px-6 py-12 text-center">
            <Tag className="mx-auto mb-3 h-10 w-10 text-slate-600" />
            <p className="text-lg font-bold text-slate-300">Digite pelo menos 2 caracteres ou use filtros</p>
            <p className="mt-1 text-sm text-slate-500">
              Exemplo: Varilux, Kodak, Eyezen, Stellest, Airwear
            </p>
          </div>
        ) : filteredOffers.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/10 bg-black/10 px-6 py-12 text-center">
            <Tag className="mx-auto mb-3 h-10 w-10 text-slate-600" />
            <p className="text-lg font-bold text-slate-300">Nenhuma lente encontrada</p>
            <p className="mt-1 text-sm text-slate-500">
              Tente outro termo para procurar entre os laboratorios ativos.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
              {filteredOffers.length} resultados
            </p>

            {filteredOffers.slice(0, limit).map((offer) => {
              const { minPrice, maxPrice } = offer
              const samePrice = minPrice === maxPrice

              return (
                <div
                  key={`${offer.sourceVersionId}:${offer.globalOfferId}`}
                  className="rounded-3xl border border-white/10 bg-black/20 p-5 transition hover:border-white/15 hover:bg-black/30"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-cyan-200">
                          {offer.sourceLaboratorio}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-slate-300">
                          {offer.familyName}
                        </span>
                      </div>

                      <h3 className="mt-3 text-lg font-black tracking-tight text-white">
                        {getOfferLabel(offer)}
                      </h3>

                      <p className="mt-1 text-sm text-slate-400">{offer.sourceVersao}</p>
                      {offer.features.sale_unit === 'pair_only' && <p className="mt-1 text-xs font-bold text-amber-300">Venda somente por par</p>}

                      <p className="mt-2 text-xs uppercase tracking-[0.16em] text-slate-500">
                        {[offer.material, offer.indiceRefracao != null ? `Indice ${offer.indiceRefracao}` : null]
                          .filter(Boolean)
                          .join(' - ') || 'Sem material/indice informado'}
                      </p>
                    </div>

                    <div className="flex flex-col items-start gap-3 lg:items-end">
                      <div className="text-left lg:text-right">
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                          Faixa de preco
                        </p>
                        <p className="mt-1 text-xl font-black text-white">
                          {samePrice
                            ? formatCurrency(minPrice)
                            : `${formatCurrency(minPrice)} - ${formatCurrency(maxPrice)}`}
                        </p>
                      </div>

                      <Link prefetch={false}
                        href={buildOpenTableHref(offer)}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-slate-200 transition hover:border-cyan-400/30 hover:text-white"
                      >
                        Abrir na tabela
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              )
            })}
            {filteredOffers.length > limit && (
              <button className="w-full rounded-2xl bg-slate-800 p-4 font-bold text-cyan-200" onClick={() => setLimit(n => n + 40)}>
                Mostrar mais lentes ({filteredOffers.length - limit} restantes)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
