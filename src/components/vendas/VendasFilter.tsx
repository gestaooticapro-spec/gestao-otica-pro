'use client'

import { useState, useEffect, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Calendar, Search } from 'lucide-react'
import {
    SALES_HISTORY_FILTER_OPTIONS,
    type SalesHistoryStatusFilter,
    getCurrentMonthDateRange,
} from '@/lib/sales-history-filters'

interface VendasFilterProps {
    mode: 'pendencias' | 'historico'
    startDate?: string
    endDate?: string
    statusFilter: SalesHistoryStatusFilter
    onStatusFilterChange: (filter: SalesHistoryStatusFilter) => void
}

const ACTIVE_STATUS_STYLES: Record<SalesHistoryStatusFilter, string> = {
    'sem-canceladas': 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    fechadas: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    abertas: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
}

export default function VendasFilter({
    mode,
    startDate,
    endDate,
    statusFilter,
    onStatusFilterChange,
}: VendasFilterProps) {
    const router = useRouter()
    const searchParams = useSearchParams()

    const defaultMonth = getCurrentMonthDateRange()
    const [dataInicio, setDataInicio] = useState(
        searchParams.get('inicio') || startDate || defaultMonth.startDate
    )
    const [dataFim, setDataFim] = useState(
        searchParams.get('fim') || endDate || defaultMonth.endDate
    )
    const [search, setSearch] = useState(searchParams.get('search') || '')

    const [isPending, startTransition] = useTransition()

    useEffect(() => {
        const nextStart = searchParams.get('inicio') || startDate
        const nextEnd = searchParams.get('fim') || endDate
        if (nextStart) setDataInicio(nextStart)
        if (nextEnd) setDataFim(nextEnd)
        setSearch(searchParams.get('search') || '')
    }, [searchParams, startDate, endDate])

    const applyFilter = (newMode: 'pendencias' | 'historico', newSearch?: string) => {
        startTransition(() => {
            const params = new URLSearchParams(searchParams.toString())
            params.set('mode', newMode)

            const termo = newSearch !== undefined ? newSearch : search
            if (termo) params.set('search', termo)
            else params.delete('search')

            if (newMode === 'historico') {
                params.set('inicio', dataInicio)
                params.set('fim', dataFim)
                if (statusFilter !== 'sem-canceladas') {
                    params.set('status', statusFilter)
                } else {
                    params.delete('status')
                }
            } else {
                params.delete('inicio')
                params.delete('fim')
                params.delete('status')
            }

            router.push(`?${params.toString()}`)
        })
    }

    useEffect(() => {
        const timer = setTimeout(() => {
            const buscaPorNumero = mode === 'historico' && /^#?\s*\d+$/.test(search.trim())
            if (buscaPorNumero || search.length >= 3 || search.length === 0) {
                const urlSearch = searchParams.get('search') || ''
                if (search !== urlSearch) {
                    applyFilter(mode, search)
                }
            }
        }, 500)

        return () => clearTimeout(timer)
    }, [search, mode]) // eslint-disable-line react-hooks/exhaustive-deps

    const handleSearchSubmit = (e?: React.FormEvent) => {
        e?.preventDefault()
        applyFilter(mode, search)
    }

    const handleClearSearch = () => {
        setSearch('')
        applyFilter(mode, '')
    }

    return (
        <div
            className={`bg-white/5 backdrop-blur-md p-4 rounded-xl border border-white/10 shadow-lg flex flex-col xl:flex-row items-start xl:items-center gap-4 transition-opacity duration-300 ${
                isPending ? 'opacity-50 pointer-events-none' : 'opacity-100'
            }`}
        >
            {mode === 'historico' ? (
                <>
                    {/* 1ª COLUNA: 3 filtros de status */}
                    <div
                        role="group"
                        aria-label="Filtrar status das vendas"
                        className="flex flex-wrap items-center gap-1 p-1 bg-slate-950/60 rounded-lg w-fit border border-white/10 flex-shrink-0"
                    >
                        {SALES_HISTORY_FILTER_OPTIONS.map((option) => {
                            const isActive = statusFilter === option.value
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={isActive}
                                    onClick={() => onStatusFilterChange(option.value)}
                                    className={`px-3 py-2 rounded-md text-xs font-bold border transition-all whitespace-nowrap ${
                                        isActive
                                            ? ACTIVE_STATUS_STYLES[option.value]
                                            : 'text-slate-400 hover:text-white hover:bg-white/5 border-transparent'
                                    }`}
                                >
                                    {option.label}
                                </button>
                            )
                        })}
                    </div>

                    {/* 2ª COLUNA: Controles de Data */}
                    <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
                        <div className="flex items-center gap-2 bg-slate-900/50 p-1 rounded-lg border border-white/10 h-10">
                            <div className="flex items-center gap-2 pl-2 pr-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">De</span>
                                <input
                                    type="date"
                                    value={dataInicio}
                                    onChange={(e) => setDataInicio(e.target.value)}
                                    className="h-8 rounded bg-transparent border-none text-white text-sm font-bold focus:ring-0 cursor-pointer p-0"
                                />
                            </div>
                            <div className="w-px h-6 bg-white/10" />
                            <div className="flex items-center gap-2 pl-2 pr-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Até</span>
                                <input
                                    type="date"
                                    value={dataFim}
                                    onChange={(e) => setDataFim(e.target.value)}
                                    className="h-8 rounded bg-transparent border-none text-white text-sm font-bold focus:ring-0 cursor-pointer p-0"
                                />
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => applyFilter('historico')}
                            className="h-10 px-4 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-bold text-sm flex items-center gap-2 transition-colors active:scale-95 border border-sky-400/50"
                        >
                            Filtrar
                        </button>
                    </div>
                </>
            ) : (
                <button
                    type="button"
                    onClick={() => applyFilter('historico')}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 transition-colors flex-shrink-0"
                >
                    <Calendar className="h-4 w-4" />
                    Ir para Histórico por Período
                </button>
            )}

            {/* 3ª COLUNA: Barra de Busca Global */}
            <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full min-w-[250px]">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={
                            mode === 'historico'
                                ? 'Cliente, nº MB, nº SSÓtica ou OS'
                                : 'Buscar por nome do cliente (mín. 3 letras)...'
                        }
                        className="w-full h-10 pl-9 pr-14 rounded-lg bg-slate-900/50 border border-white/10 text-white text-sm focus:ring-1 focus:ring-sky-500/50 focus:border-sky-500/50 placeholder:text-slate-600 transition-all font-medium"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={handleClearSearch}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors text-[10px] uppercase font-bold"
                        >
                            Limpar
                        </button>
                    )}
                </div>
            </form>
        </div>
    )
}
