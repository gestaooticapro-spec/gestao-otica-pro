'use client'
import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, GripVertical, PackageCheck, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { moveLab } from '@/lib/actions/laboratories.actions'
import { advanceLabStage, regressLabStage, type LabOSResult } from '@/lib/actions/lab.actions'
import {
    getLabDropDestinations,
    getAutoAdvanceField,
    getRegressField,
    getLabStage,
    type LabStage,
} from '@/lib/lab-stages'
import type { Laboratory } from '@/lib/laboratories'
import { ReadyPickupNoticeBadge } from '@/components/ui/ReadyPickupNoticeBadge'
import { buildDeliveryOsShortcutHref } from '@/lib/delivery-navigation'

type Props = {
    storeId: number
    labs: Laboratory[]
    items: LabOSResult[]
    visible: LabOSResult[]
    external: boolean
    stages: Record<LabStage, { title: string }>
    open: (os: LabOSResult) => void
    reload: () => Promise<void>
    returnTo?: string
}

export default function LabBoard({ storeId, labs, items, visible, external, stages, open, reload, returnTo }: Props) {
    const [drag, setDrag] = useState<LabOSResult>()
    const [hover, setHover] = useState<number>()
    const [busy, setBusy] = useState(false)
    const ready = -1,
        pending = 0
    const column = (os: LabOSResult) =>
        getLabStage(os, external) === 'oculos_montado' ? ready : (os.laboratorio_id ?? pending)
    const occupied = new Set(items.map(column))
    const columns = [
        ...(occupied.has(pending) ? [{ id: pending, name: 'A definir', active: false }] : []),
        ...labs.filter((l) => l.active || occupied.has(l.id)),
        { id: ready, name: 'Pronto', active: true },
    ]
    async function run(action: () => Promise<string>) {
        if (busy) return
        setBusy(true)
        try {
            const error = await action()
            if (error) toast.error(error)
        } catch {
            toast.error('Operação não confirmada. Confira a OS antes de repetir.')
        } finally {
            try {
                await reload()
            } catch {
                toast.error('Atualize a tela para conferir os cartões.')
            }
            setBusy(false)
        }
    }
    function step(os: LabOSResult, forward: boolean) {
        const { current, next, previous } = getLabDropDestinations(os, external)
        const field = forward ? getAutoAdvanceField(current, external) : getRegressField(current, os, external)
        if (!field || !(forward ? next : previous)) return
        void run(async () => {
            const result = await (forward ? advanceLabStage : regressLabStage)(os.id, storeId, field)
            return result.success ? '' : result.message
        })
    }
    function drop(id: number) {
        setHover(undefined)
        setDrag(undefined)
        if (!drag || column(drag) === id || column(drag) === ready) return
        if (id === ready) {
            const { next } = getLabDropDestinations(drag, external)
            if (next === 'oculos_montado') step(drag, true)
            else toast.error('Conclua primeiro a etapa ' + (next ? stages[next].title : 'pendente') + '.')
            return
        }
        if (labs.some((l) => l.id === id && l.active))
            void run(() => moveLab(storeId, drag.id, drag.lab_revision ?? 0, id))
    }
    return (
        <div className="flex min-h-0 flex-1 items-stretch gap-4 overflow-x-auto pb-4" aria-busy={busy}>
            {columns.map((lab) => {
                const cards = visible.filter((os) => column(os) === lab.id)
                const isReady = lab.id === ready
                return (
                    <section
                        key={lab.id}
                        onDragOver={(e) => {
                            if (drag && lab.active) {
                                e.preventDefault()
                                setHover(lab.id)
                            }
                        }}
                        onDrop={(e) => {
                            e.preventDefault()
                            drop(lab.id)
                        }}
                        className={
                            'flex min-h-64 w-[19rem] shrink-0 flex-col rounded-2xl border p-3 ' +
                            (hover === lab.id
                                ? 'border-sky-300 bg-sky-500/20'
                                : isReady
                                  ? 'border-emerald-400/30 bg-emerald-950/40'
                                  : 'border-white/10 bg-slate-950/50')
                        }
                    >
                        <header className="mb-3 flex items-center gap-2 px-1 py-2">
                            {isReady && <PackageCheck size={19} className="text-emerald-300" />}
                            <h2 className="flex-1 break-words font-bold text-white">{lab.name}</h2>
                            {!lab.active && lab.id !== pending && (
                                <span className="text-xs text-amber-300">Desativado</span>
                            )}
                            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-white">
                                {cards.length}
                            </span>
                        </header>
                        <div className="space-y-3 overflow-y-auto">
                            {!cards.length && (
                                <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                                    Sem envelopes
                                </p>
                            )}
                            {cards.map((os) => {
                                const { current, next, previous } = getLabDropDestinations(os, external)
                                return (
                                    <article
                                        key={os.id}
                                        draggable={!busy && !isReady}
                                        onDragStart={(e) => {
                                            e.dataTransfer.setData('text/plain', String(os.id))
                                            setDrag(os)
                                        }}
                                        onDragEnd={() => {
                                            setDrag(undefined)
                                            setHover(undefined)
                                        }}
                                        className="rounded-xl border border-white/10 bg-slate-800 p-3 shadow-sm"
                                    >
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => open(os)}
                                            className="block w-full text-left"
                                        >
                                            <span className="flex items-center gap-1 text-xs font-bold text-slate-300">
                                                {!isReady && <GripVertical size={14} />}OS {os.id}{' '}
                                                {os.protocolo_fisico && ' · ' + os.protocolo_fisico}
                                            </span>
                                            <strong className="my-2 block break-words text-sm text-white">
                                                {os.dependente_name || os.customer_name}
                                            </strong>
                                            <span
                                                className={
                                                    'rounded-md px-2 py-1 text-xs ' +
                                                    (isReady
                                                        ? 'bg-emerald-500/15 text-emerald-200'
                                                        : current === 'falta_pedir'
                                                          ? 'bg-amber-500/15 text-amber-200'
                                                          : 'bg-sky-500/15 text-sky-200')
                                                }
                                            >
                                                {stages[current].title}
                                            </span>
                                            {(isReady || lab.id === pending) && os.lab_nome && (
                                                <small className="mt-2 block text-slate-300">{os.lab_nome}</small>
                                            )}
                                            {isReady && (
                                                <ReadyPickupNoticeBadge
                                                    notifiedAt={os.dt_aviso_pronto_em}
                                                    count={os.aviso_pronto_count}
                                                    size="sm"
                                                    className="mt-2"
                                                />
                                            )}
                                        </button>
                                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 text-xs">
                                            {previous && (
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    title={stages[previous].title}
                                                    className="flex items-center text-slate-300"
                                                    onClick={() => step(os, false)}
                                                >
                                                    <ChevronLeft size={14} />
                                                    Voltar
                                                </button>
                                            )}
                                            {next && (
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    className="ml-auto flex items-center gap-1 rounded-lg bg-sky-400/10 px-2 py-2 font-bold text-sky-200"
                                                    onClick={() => step(os, true)}
                                                >
                                                    {next === 'oculos_montado' ? 'Pronto' : stages[next].title}
                                                    <ArrowRight size={14} />
                                                </button>
                                            )}
                                            {isReady && (
                                                <Link
                                                    href={buildDeliveryOsShortcutHref(storeId, os.id, returnTo)}
                                                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
                                                >
                                                    <Truck size={14} />
                                                    Registrar entrega do óculos
                                                </Link>
                                            )}
                                        </div>
                                    </article>
                                )
                            })}
                        </div>
                    </section>
                )
            })}
        </div>
    )
}
