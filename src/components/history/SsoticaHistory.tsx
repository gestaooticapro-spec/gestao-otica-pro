'use client'

import { useEffect, useState } from 'react'
import { getSsoticaHistory, type ArchiveRow, type ArchiveQuery } from '@/lib/actions/ssotica-history.actions'

const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const date = (value: string) => value.split('-').reverse().join('/')

export function SsoticaHistoryRows({ rows }: { rows: ArchiveRow[] }) {
    return <section className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
        <h3 className="mb-2 font-semibold">Histórico do SSÓtica</h3>
        <p className="mb-3 text-sm text-slate-400">Registros anteriores à migração, disponíveis para consulta.</p>
        <ul className="divide-y divide-slate-700">
            {rows.map(row => <li className="py-3 text-sm" key={row.tipo + row.chave}>
                <strong>{row.tipo === 'Parcela' ? 'Parcela ' + row.chave : 'Venda ' + row.venda_origem}</strong>
                {row.tipo === 'Parcela' && (row.venda_origem ? ' · Venda ' + row.venda_origem : ' · Avulsa')}
                <span className="ml-2 text-amber-300">{row.situacao}</span>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {row.vencimento && <span>Vencimento {date(row.vencimento)}</span>}
                    {row.valor != null && <span>Valor original {money(row.valor)}</span>}
                    {row.recebido != null && <span>Recebido {money(row.recebido)}</span>}
                    {row.baixa && <span>Baixa em {date(row.baixa)}</span>}
                    {row.meio && <span>{row.meio}</span>}
                </div>
                {row.observacao && <p>{row.observacao}</p>}
                {row.itens.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-sky-300">Itens da venda ({row.itens.length})</summary>
                    <ul>{row.itens.map((item, i) => <li key={i}>{item.quantidade != null && item.quantidade + ' × '}{item.descricao}{item.valor != null && ' · ' + money(item.valor)}</li>)}</ul>
                </details>}
            </li>)}
        </ul>
    </section>
}

export default function SsoticaHistory({ storeId, customerId, search, onSearchConsumer }: { storeId: number; customerId?: number; search?: string; onSearchConsumer?: () => void }) {
    const [anonymous, setAnonymous] = useState(false)
    const term = search?.trim().toLowerCase() ?? ''
    const sale = term.match(/^(?:venda\s+)?#?(\d{1,16})$/)?.[1] ?? ''
    const list = (term === 'consumidor' || term === 'sem comprador') || (!term && anonymous)
    const key = JSON.stringify([storeId, customerId, sale, list])
    const [result, setResult] = useState<{key: string; rows?: ArchiveRow[]; error?: boolean} | null>(null)
    useEffect(() => {
        const filter: ArchiveQuery | null = customerId ? { customerId } : sale ? { sale } : list ? { anonymous: true } : null
        if (!filter) return
        let current = true
        getSsoticaHistory(storeId, filter).then(rows => {
            if (current) setResult({ key, rows })
        }).catch(() => { if (current) setResult({ key, error: true }) })
        return () => { current = false }
    }, [storeId, customerId, sale, list, key])
    const active = result?.key === key ? result : null
    return <>
        {search !== undefined && !term && <button type="button" aria-expanded={anonymous} className="text-sm text-sky-300 underline" onClick={() => onSearchConsumer ? onSearchConsumer() : setAnonymous(!anonymous)}>
            {anonymous ? 'Ocultar vendas CONSUMIDOR' : 'Consultar vendas CONSUMIDOR no SSÓtica'}
        </button>}
        {active?.error && <p role="alert">Não foi possível consultar o histórico do SSÓtica.</p>}
        {active?.rows?.length ? <SsoticaHistoryRows rows={active.rows} /> : null}
        {!onSearchConsumer && list && active?.rows?.length === 0 && <p>Nenhuma venda CONSUMIDOR nesta loja.</p>}
        {list && !active && <p role="status">Consultando vendas CONSUMIDOR…</p>}
    </>
}
