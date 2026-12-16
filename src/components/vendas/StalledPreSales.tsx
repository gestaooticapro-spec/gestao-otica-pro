import Link from 'next/link'
import { operationalAccess } from '@/lib/server/operational-store'
import { stalledPreSales } from '@/lib/server/pre-sales'

type Row = {
    id: number
    created_at: string
    customers: { full_name: string }
    employees: { full_name: string }
    stock_reservations: { requested: number, held: number }[]
}

export default async function StalledPreSales({ storeId, page, allOpen }: { storeId: number, page: number, allOpen:boolean }) {
    const { db, tenantId } = await operationalAccess({ storeId })
    const start = (page - 1) * 50
    const { data, count, error } = await stalledPreSales(db, storeId, tenantId, false, allOpen).range(start, start + 49)
    const base = `/dashboard/loja/${storeId}`
    const link = (n: number) => base + '/vendas?mode=' + (allOpen?'negociacoes':'pre-atendimentos') + '&page=' + n
    return <main className="mx-auto max-w-5xl space-y-5 p-6 text-slate-100">
        <Link className="text-sm text-cyan-300" href={base}>← Voltar à loja</Link>
        <header>
            <h1 className="text-xl font-bold text-amber-300">{allOpen?'Pré-atendimentos':'Pré-atendimentos parados'}</h1>
            <p className="text-sm text-slate-400">{allOpen?'Negociações em andamento':'Em negociação há mais de 21 dias'}, do mais antigo ao mais recente. As reservas não expiram.</p>
        </header>
        {error ? <p role="alert">Não foi possível carregar os pré-atendimentos.</p> :
            !count ? <p>Nenhum pré-atendimento nesta lista.</p> :
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-slate-900">
                <table className="w-full whitespace-nowrap text-left text-sm">
                    <thead className="bg-amber-500/10 text-amber-200"><tr>
                        {['Número', 'Cliente', 'Vendedor', 'Dias', 'Reservado', 'A providenciar'].map(title =>
                            <th key={title} className="p-3">{title}</th>)}
                    </tr></thead>
                    <tbody>{(data as Row[]).map(row => {
                        const held = row.stock_reservations.reduce((n, r) => n + r.held, 0)
                        const requested = row.stock_reservations.reduce((n, r) => n + r.requested, 0)
                        return <tr key={row.id} className="border-t border-white/10">
                            <td className="p-3"><Link className="font-bold text-amber-300 hover:underline" href={base + "/vendas/" + row.id + "/experimental"}>Retomar #{row.id}</Link></td>
                            <td className="p-3">{row.customers.full_name}</td>
                            <td className="p-3">{row.employees.full_name}</td>
                            <td className="p-3">{Math.floor((Date.now() - Date.parse(row.created_at)) / 86400000)}</td>
                            <td className="p-3">{held}</td>
                            <td className="p-3">{requested - held}</td>
                        </tr>
                    })}</tbody>
                </table>
            </div>}
        <nav className="flex gap-6 text-sm text-cyan-300">
            {page > 1 && <Link href={link(page - 1)}>Anterior</Link>}
            {count > start + 50 && <Link href={link(page + 1)}>Próxima</Link>}
        </nav>
    </main>
}
