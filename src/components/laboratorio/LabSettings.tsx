'use client'
import { useEffect, useState } from 'react'
import { labDirectory } from '@/lib/actions/laboratories.actions'
import type { Laboratory } from '@/lib/laboratories'

type Props = {
    storeId: number
    enabled: boolean
    saving: boolean
    toggle: (checked: boolean) => void
    defaults: { lab_default_vs?: number | null; lab_default_multi?: number | null }
    change: (key: 'lab_default_vs' | 'lab_default_multi', value: number | null) => void
}

export default function LabSettings({ storeId, enabled, saving, toggle, defaults, change }: Props) {
    const [labs, setLabs] = useState<Laboratory[]>()
    const [failed, setFailed] = useState(false)
    useEffect(() => {
        let live = true
        const refresh = () =>
            labDirectory(storeId, true)
                .then((d) => {
                    if (live) {
                        setLabs(d.labs.filter((l) => l.active))
                        setFailed(false)
                    }
                })
                .catch(() => {
                    if (live) setFailed(true)
                })
        void refresh()
        window.addEventListener('focus', refresh)
        return () => {
            live = false
            window.removeEventListener('focus', refresh)
        }
    }, [storeId])
    return (
        <fieldset
            disabled={saving}
            className="min-w-0 space-y-3 rounded-xl border border-sky-400/20 bg-black/20 p-4 text-sm text-slate-200"
        >
            <label className="flex items-center gap-3 font-bold text-sky-200">
                <input
                    type="checkbox"
                    checked={enabled}
                    disabled={!enabled && !labs?.length}
                    onChange={(e) => toggle(e.target.checked)}
                />
                Kanban por laboratório
            </label>
            <p className="text-xs text-slate-400">
                As OS sem laboratório ficam na coluna A definir. O quadro de produção continua disponível.
            </p>
            {failed ? (
                <p className="text-xs text-amber-300">Não foi possível consultar os laboratórios.</p>
            ) : !labs ? null : !labs.length ? (
                <p className="text-xs text-amber-200">
                    Cadastre um laboratório ativo em Cadastros → Laboratórios para habilitar o quadro.
                </p>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                    {(['vs', 'multi'] as const).map((type) => {
                        const key = type === 'vs' ? 'lab_default_vs' : 'lab_default_multi'
                        const id =
                            key in defaults
                                ? defaults[key]
                                : labs.find((l) => l.preference === type || l.preference === 'both')?.id
                        return (
                            <label key={type} className="space-y-1 text-xs text-slate-300">
                                <span>Laboratório padrão para {type === 'vs' ? 'VS' : 'multifocal'}</span>
                                <select
                                    className="block w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white"
                                    value={labs.some((l) => l.id === id) ? String(id) : ''}
                                    onChange={(e) => change(key, Number(e.target.value) || null)}
                                >
                                    <option value="">Sem padrão</option>
                                    {labs.map((l) => (
                                        <option key={l.id} value={l.id}>
                                            {l.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )
                    })}
                </div>
            )}
        </fieldset>
    )
}
