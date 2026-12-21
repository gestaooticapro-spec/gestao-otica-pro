'use client'
import { useState } from 'react'
import { legacyOrders, linkLegacyOrders } from '@/lib/actions/laboratories.actions'
import { matchLegacy, type Laboratory, type LegacyOrder } from '@/lib/laboratories'

const button = 'rounded-lg bg-sky-400 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50'

export default function LegacyLabs({ storeId, labs }: { storeId: number; labs: Laboratory[] }) {
    const [preview, setPreview] = useState<LegacyOrder[]>()
    const [busy, setBusy] = useState(false)
    const [feedback, setFeedback] = useState('')
    async function run(action: () => Promise<void>) {
        setBusy(true)
        setFeedback('')
        try {
            await action()
        } catch {
            setFeedback('Operação não confirmada. Atualize a página e confira os dados.')
        } finally {
            setBusy(false)
        }
    }
    const matches =
        preview?.flatMap((os) => {
            const lab = matchLegacy(labs, os.lab_nome)
            return lab ? [{ id: os.id, revision: os.lab_revision, destination: lab.id }] : []
        }) ?? []
    return (
        <fieldset
            disabled={busy}
            className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-slate-200"
        >
            {feedback && (
                <p role="status" className="text-amber-300">
                    {feedback}
                </p>
            )}
            {!preview && (
                <button
                    type="button"
                    className="text-sky-300"
                    onClick={() => void run(async () => setPreview(await legacyOrders(storeId)))}
                >
                    Conferir OS antigas
                </button>
            )}
            {preview && (
                <div className="space-y-2 text-xs">
                    <p>
                        {matches.length} de {preview.length} OS com correspondência única. As demais ficam a
                        definir.
                    </p>
                    <div className="max-h-40 overflow-auto">
                        {preview.map((os) => (
                            <p key={os.id}>
                                OS {os.id} · {os.lab_nome || 'Sem nome'} →{' '}
                                {matchLegacy(labs, os.lab_nome)?.name || 'A definir'}
                            </p>
                        ))}
                    </div>
                    {!!matches.length && (
                        <button
                            className={button}
                            type="button"
                            onClick={() =>
                                void run(async () => {
                                    const count = await linkLegacyOrders(storeId, matches)
                                    setFeedback(count + ' de ' + matches.length + ' vínculos confirmados.')
                                    setPreview(await legacyOrders(storeId))
                                })
                            }
                        >
                            Confirmar {matches.length} vínculos
                        </button>
                    )}
                </div>
            )}
        </fieldset>
    )
}
