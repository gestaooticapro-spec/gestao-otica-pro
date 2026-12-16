'use client'

import { Fragment } from 'react'
import { DegreeInput } from '@/components/ui/DegreeInput'
import { nearValues, type NearState } from '@/lib/near-prescription'

export function NearPrescription({ distance, addition, state, onChange, inputClass }: {
    distance: Parameters<typeof nearValues>[0]
    addition: string
    state: NearState
    onChange: (next: NearState) => void
    inputClass: string
}) {
    const values = nearValues(distance, addition, state)
    const automatic = nearValues(distance, addition, { manual: {} })
    const canRecalculate = Object.keys(automatic).length > 0 &&
        (state.preserveBlanks || Object.keys(state.manual).length > 0)
    return (
        <details open={Object.values(values).some(Boolean)} className="mt-3 space-y-2 rounded-lg border border-white/10 p-2">
            <summary className="cursor-pointer text-xs font-bold text-cyan-200">Grau para perto</summary>
            <div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-center gap-1 text-center text-xs text-slate-400">
                <span /><span>ESF</span><span>CIL</span><span>EIXO</span>
                {(['od', 'oe'] as const).map(eye => (
                    <Fragment key={eye}>
                        <span>{eye.toUpperCase()}</span>
                        {(['esferico', 'cilindrico', 'eixo'] as const).map(kind => {
                            const field = `${eye}_${kind}` as const
                            const name = 'receita_perto_' + field
                            const value = values[field] ?? ''
                            const change = (next: string) => onChange({ ...state, manual: { ...state.manual, [field]: next } })
                            return kind === 'eixo'
                                ? <input key={field} name={name} value={value} onChange={event => change(event.target.value)}
                                    className={inputClass} aria-label={`Eixo para perto ${eye.toUpperCase()}`} />
                                : <DegreeInput key={field} name={name} value={value} onChange={change} className={inputClass} />
                        })}
                    </Fragment>
                ))}
            </div>
            {canRecalculate && (
                <button type="button" className="text-xs text-cyan-300 underline" onClick={() => {
                    if (!confirm('Recalcular o grau de perto dos olhos com esférico de longe e adição?')) return
                    const manual = { ...state.manual }
                    for (const eye of ['od', 'oe'] as const) {
                        if (!automatic[`${eye}_esferico`]) continue
                        delete manual[`${eye}_esferico`]
                        delete manual[`${eye}_cilindrico`]
                        delete manual[`${eye}_eixo`]
                    }
                    onChange({ manual })
                }}>Recalcular pelo grau de longe</button>
            )}
        </details>
    )
}
