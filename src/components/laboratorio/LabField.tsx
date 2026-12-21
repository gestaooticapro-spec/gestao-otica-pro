'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { labDirectory, labHistory } from '@/lib/actions/laboratories.actions'
import { preferredLab, type Assignment, type LabDirectory } from '@/lib/laboratories'

type Props = {
    storeId: number
    order?: Assignment & { id: number }
    addition?: string
    draft?: boolean
    children?: ReactNode
}

export default function LabField(props: Props) {
    return <Field key={[props.storeId, props.order?.id, props.order?.lab_revision].join(':')} {...props} />
}

function Field({ storeId, order, addition = '', children, draft }: Props) {
    const [directory, setDirectory] = useState<LabDirectory>()
    const [failed, setFailed] = useState(false)
    const [choice, setChoice] = useState<number>()
    const [history, setHistory] = useState<Awaited<ReturnType<typeof labHistory>>>()
    useEffect(() => {
        let live = true
        labDirectory(storeId)
            .then((value) => {
                if (live) setDirectory(value)
            })
            .catch(() => {
                if (live) setFailed(true)
            })
        return () => {
            live = false
        }
    }, [storeId])
    if (!directory)
        return (
            <span className="text-xs text-slate-400">
                {failed ? 'Erro ao consultar laboratórios. Reabra a tela.' : 'Consultando laboratórios…'}
            </span>
        )
    if (!directory.enabled) return <>{children}</>
    const value =
        choice ??
        (order && !draft
            ? order.laboratorio_id
            : (order?.laboratorio_id ?? preferredLab(directory.labs, addition)))
    return (
        <div className="space-y-1">
            {!children && <span className="text-xs font-semibold text-slate-300">Laboratório</span>}
            <input type="hidden" name="lab_revision" value={order?.lab_revision ?? 0} />
            <select
                aria-label="Laboratório"
                required={!order && !draft}
                className="w-full rounded-lg border border-sky-400/30 bg-slate-900 p-2 text-sm text-white"
                name="laboratorio_id"
                value={value ?? ''}
                onChange={(e) => setChoice(Number(e.target.value))}
            >
                <option disabled value="">
                    {order?.lab_nome ? 'A definir · ' + order.lab_nome : 'Escolha o laboratório'}
                </option>
                {directory.labs
                    .filter((l) => l.active || l.id === order?.laboratorio_id)
                    .map((l) => (
                        <option key={l.id} value={l.id} disabled={!l.active}>
                            {l.name}
                            {!l.active ? ' · desativado' : ''}
                        </option>
                    ))}
            </select>
            {order && !draft && (
                <details
                    className="text-xs text-slate-300"
                    onToggle={(e) => {
                        if (e.currentTarget.open)
                            labHistory(storeId, order.id)
                                .then(setHistory)
                                .catch(() => alert('Histórico indisponível.'))
                    }}
                >
                    <summary className="cursor-pointer py-1 text-sky-300">Transferências</summary>
                    {history?.length === 0 && 'Sem transferências.'}
                    {history?.map((h) => (
                        <p key={h.id}>
                            {new Date(h.moved_at).toLocaleString('pt-BR', { timeZone: directory.timezone })} ·{' '}
                            {h.origin} → {h.destination}
                        </p>
                    ))}
                </details>
            )}
        </div>
    )
}
