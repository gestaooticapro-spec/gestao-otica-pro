'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Coins, LockKeyhole, X } from 'lucide-react'
import { getMyCommission } from '@/lib/actions/commission.actions'

type Report = NonNullable<Awaited<ReturnType<typeof getMyCommission>>['data']>
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (cents: number) => currency.format(cents / 100)
const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function MyCommission({ storeId }: { storeId: number }) {
    const [open, setOpen] = useState(false)
    return <>
        <button type="button" onClick={() => setOpen(true)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/10 bg-gradient-to-br from-amber-600/12 via-orange-900/25 to-slate-900/60 px-4 py-2 text-left text-sm font-medium text-slate-300 backdrop-blur-md transition hover:border-amber-400/35 hover:from-amber-500/22 hover:via-orange-800/35 hover:to-slate-900/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40">
            <LockKeyhole className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>Comissão</span>
        </button>
        {open && <Statement storeId={storeId} close={() => setOpen(false)} />}
    </>
}

function Statement({ storeId, close }: { storeId: number, close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [pin, setPin] = useState('')
    const [report, setReport] = useState<Report>()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    useEffect(() => {
        const modal = dialog.current!
        modal.showModal()
        let timer: ReturnType<typeof setTimeout>
        const reset = () => {
            clearTimeout(timer)
            timer = setTimeout(() => modal.close(), 120000)
        }
        const hide = () => { if (document.hidden) modal.close() }
        reset()
        modal.addEventListener('pointerdown', reset)
        modal.addEventListener('keydown', reset)
        modal.addEventListener('scroll', reset, true)
        document.addEventListener('visibilitychange', hide)
        return () => {
            clearTimeout(timer)
            modal.removeEventListener('pointerdown', reset)
            modal.removeEventListener('keydown', reset)
            modal.removeEventListener('scroll', reset, true)
            document.removeEventListener('visibilitychange', hide)
        }
    }, [])

    async function load(period?: string) {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            const result = await getMyCommission(storeId, pin, period)
            if (result.data) setReport(result.data)
            else {
                setReport(undefined)
                setPin('')
                setError(result.error)
            }
        } catch {
            setError('Erro de conexão. Tente novamente.')
        } finally {
            setBusy(false)
        }
    }

    function shift(months: number) {
        if (!report) return
        const date = new Date(report.period + '-01T00:00:00Z')
        date.setUTCMonth(date.getUTCMonth() + months)
        void load(date.toISOString().slice(0, 7))
    }

    const entries = report?.entries ?? []
    const total = entries.reduce((sum, entry) => sum + entry.cents, 0)
    const paid = entries.reduce((sum, entry) => sum + (entry.paid ? entry.cents : 0), 0)
    const categories = Array.from(new Set(entries.map(entry => entry.category)))
    const nav = 'rounded-lg p-2 hover:bg-white/10 disabled:opacity-30'
    return <dialog ref={dialog} onClose={close} aria-labelledby="my-commission-title"
        className="m-auto max-h-[90dvh] w-[min(94vw,36rem)] rounded-2xl border border-white/10 bg-slate-950 text-slate-100 shadow-2xl backdrop:bg-black/75">
        <header className="sticky top-0 flex items-center gap-3 border-b border-white/10 bg-slate-950 px-5 py-3">
            <Coins className="text-amber-300" />
            <h2 id="my-commission-title" className="flex-1 text-lg font-bold">Minha Comissão</h2>
            <button className={nav} aria-label="Fechar consulta" onClick={close}><X size={20} /></button>
        </header>
        <div className="space-y-4 p-5" aria-busy={busy}>
            {!report ? <form onSubmit={event => { event.preventDefault(); void load() }} className="mx-auto max-w-xs space-y-4 py-4 text-center">
                <label htmlFor="commission-pin" className="block text-sm text-slate-300">Digite seu PIN para consultar suas comissões.</label>
                <input id="commission-pin" autoFocus type="password" autoComplete="off" inputMode="numeric" required
                    pattern="[0-9]{4,6}" maxLength={6} disabled={busy} value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-xl border border-slate-600 bg-slate-900 p-3 text-center text-xl tracking-[0.5em] focus:border-amber-400" />
                <button disabled={busy || pin.length < 4} className="w-full rounded-xl bg-amber-300 py-3 font-bold text-slate-950 disabled:opacity-50">
                    {busy ? 'Consultando…' : 'Consultar'}
                </button>
            </form> : <>
                <p className="text-center font-semibold">{report.name}</p>
                <div className="flex items-center justify-between rounded-xl bg-white/5 px-2">
                    <button className={nav} disabled={busy || report.period === '2000-01'} aria-label="Mês anterior" onClick={() => shift(-1)}><ChevronLeft /></button>
                    <span className="capitalize" aria-live="polite">{busy ? 'Consultando…' : monthName.format(new Date(report.period + '-01'))}</span>
                    <button className={nav} disabled={busy || report.period >= report.current} aria-label="Próximo mês" onClick={() => shift(1)}><ChevronRight /></button>
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm tabular-nums">
                    <div className="col-span-2">Total do mês<strong className="block text-2xl text-amber-200">{money(total)}</strong></div>
                    <div>Recebido<strong className="block text-base text-emerald-300">{money(paid)}</strong></div>
                    <div>Pendente<strong className="block text-base">{money(total - paid)}</strong></div>
                </div>
                {categories.map(category => <div key={category} className="flex justify-between text-sm text-slate-300">
                    {category}<strong>{money(entries.reduce((sum, e) => sum + (e.category === category ? e.cents : 0), 0))}</strong>
                </div>)}
                {entries.some(e => e.provisional) && <p className="text-xs text-amber-200">O total inclui previsões que podem mudar até o fechamento.</p>}
                {entries.length === 0 ? <p className="text-center text-sm text-slate-400">Nenhuma comissão neste mês.</p> :
                    <section className="space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">Lançamentos</h3>
                        {entries.map((entry, index) => <div key={index} className="flex justify-between gap-3 border-t border-white/10 pt-2 text-sm">
                            <div>{entry.category}{entry.sale && ' · #' + entry.sale}
                                <p className="text-xs text-slate-400">{entry.category === 'Global' ? 'Mensal' : day.format(new Date(entry.date))}</p>
                            </div>
                            <div className="text-right tabular-nums">{money(entry.cents)}
                                <p className={entry.paid ? 'text-xs text-emerald-300' : 'text-xs text-amber-200'}>{entry.paid ? 'Recebido' : entry.provisional ? 'Previsão' : 'Pendente'}</p>
                            </div>
                        </div>)}
                    </section>}
            </>}
            {error && <p role="alert" className="text-center text-sm text-rose-300">{error}</p>}
        </div>
    </dialog>
}
