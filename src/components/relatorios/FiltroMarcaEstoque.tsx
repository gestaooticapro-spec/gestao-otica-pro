'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Tag } from 'lucide-react'

export default function FiltroMarcaEstoque({
    marcas,
    selecionada,
    somentePositivo
}: {
    marcas: string[],
    selecionada: string
    somentePositivo: boolean
}) {
    const router = useRouter()
    const [atualizando, iniciarTransicao] = useTransition()

    function atualizarFiltro(chave: 'marca' | 'estoque', valor: string) {
        const url = new URL(window.location.href)
        if (valor) url.searchParams.set(chave, valor)
        else url.searchParams.delete(chave)
        iniciarTransicao(() => router.push(url.pathname + url.search, { scroll: false }))
    }

    return (
        <div className="flex flex-wrap items-center gap-3" aria-busy={atualizando}>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-xl backdrop-blur-md">
                <Tag className="w-4 h-4 text-pink-400" />
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-tighter">Marca Alvo</span>

                <select
                    value={selecionada}
                    disabled={atualizando}
                    onChange={e => atualizarFiltro('marca', e.target.value)}
                    className="bg-transparent border-none text-sm font-bold text-white focus:ring-0 cursor-pointer min-w-[150px] outline-none appearance-none pr-8 relative"
                    style={{
                        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='white'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='Length 19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'right 0.5rem center',
                        backgroundSize: '1em'
                    }}
                >
                    <option value="" className="bg-slate-900 text-white">Todas as marcas</option>
                    {marcas.map((m) => (
                        <option key={m} value={m} className="bg-slate-900 text-white">
                            {m}
                        </option>
                    ))}
                </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200">
                <input
                    type="checkbox"
                    className="h-4 w-4 accent-pink-500"
                    checked={somentePositivo}
                    disabled={atualizando}
                    onChange={e => atualizarFiltro('estoque', e.target.checked ? 'positivo' : '')}
                />
                Somente estoque positivo
            </label>
        </div>
    )
}
