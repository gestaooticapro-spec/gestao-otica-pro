'use client'
import LabBoard from '@/components/laboratorio/LabBoard'
import { labDirectory } from '@/lib/actions/laboratories.actions'
import type { LabDirectory } from '@/lib/laboratories'
import LabField from '@/components/laboratorio/LabField'
import { useExternalAssembly, useReadyPickupMessageTemplate } from '@/lib/contexts/StoreModulesContext'
import { renderManualReadyPickupMessage } from '@/lib/whatsapp/manual-messages'

import { serializeLabDates } from '@/lib/lab-input-date'
import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
    ArrowLeft,
    Calendar,
    Check,
    CheckCircle2,
    Copy,
    Clock3,
    Grid3X3,
    GripVertical,
    Loader2,
    MessageCircle,
    Microscope,
    PackageCheck,
    Save,
    Search,
    Tag,
    Truck,
    User,
    Wrench
} from 'lucide-react'
import { toast } from 'sonner'
import { BackgroundToggle, useBackgroundPreference } from '@/components/ui/BackgroundToggle'
import { sendManualWhatsAppFromClient } from '@/lib/whatsapp/manual-client'
import { ReadyPickupNoticeBadge } from '@/components/ui/ReadyPickupNoticeBadge'
import { currentPathWithSearch, withReturnTo } from '@/lib/return-navigation'
import { buildDeliveryOsShortcutHref } from '@/lib/delivery-navigation'
import {
    EmployeeSimple,
    LabOSResult,
    NfcTagResult,
    advanceLabStage,
    getEmployees,
    getNfcTagsForLab,
    getOpenLabOS,
    regressLabStage,
    updateLabTracking
} from '@/lib/actions/lab.actions'
import LensGradeMonitorModal from '@/components/modals/LensGradeMonitorModal'

import { getLabStage, getLabDropDestinations, getAutoAdvanceField, getRegressField, EXTERNAL_STAGES, STAGE_ORDER, type LabStage } from '@/lib/lab-stages'

const STAGE_META: Record<LabStage, { title: string, subtitle: string, color: string, border: string, badge: string }> = {
    falta_pedir: {
        title: 'Falta Pedir',
        subtitle: 'OS sem pedido ao laboratório',
        color: 'text-rose-300',
        border: 'border-rose-500/25',
        badge: 'bg-rose-500/15 text-rose-200 border-rose-500/20'
    },
    lentes_pedidas: {
        title: 'Lentes Pedidas',
        subtitle: 'Pedido feito, aguardando chegada',
        color: 'text-amber-300',
        border: 'border-amber-500/25',
        badge: 'bg-amber-500/15 text-amber-200 border-amber-500/20'
    },
    lentes_chegaram: {
        title: 'Lentes Chegaram',
        subtitle: 'Lente recebida, aguardando montagem',
        color: 'text-sky-300',
        border: 'border-sky-500/25',
        badge: 'bg-sky-500/15 text-sky-200 border-sky-500/20'
    },
    montagem_externa: {
        title: 'Em montagem no laboratório',
        subtitle: 'Aguardando conclusão da montagem',
        color: 'text-indigo-300',
        border: 'border-indigo-500/25',
        badge: 'bg-indigo-500/15 text-indigo-200 border-indigo-500/20'
    },
    aguardando_retorno: {
        title: 'Aguardando retorno',
        subtitle: 'Montagem concluída no laboratório',
        color: 'text-violet-300',
        border: 'border-violet-500/25',
        badge: 'bg-violet-500/15 text-violet-200 border-violet-500/20'
    },
    oculos_montado: {
        title: 'Óculos Montado',
        subtitle: 'Pronto para retirada',
        color: 'text-emerald-300',
        border: 'border-emerald-500/25',
        badge: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/20'
    }
}

function formatForInput(isoString: string | null) {
    if (!isoString) return ''
    const date = new Date(isoString)
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    return localDate.toISOString().slice(0, 16)
}

function formatDateTime(isoString: string | null) {
    if (!isoString) return ''
    return new Date(isoString).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short'
    })
}

function formatStageElapsed(dateString: string | null) {
    if (!dateString) return 'Agora'

    const date = new Date(dateString)
    const now = new Date()
    const diffMs = Math.max(0, now.getTime() - date.getTime())
    const isSameLocalDay = date.toLocaleDateString('pt-BR') === now.toLocaleDateString('pt-BR')

    if (isSameLocalDay) {
        const totalMinutes = Math.floor(diffMs / (1000 * 60))
        const hours = Math.floor(totalMinutes / 60)
        const minutes = totalMinutes % 60
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    }

    const days = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
    return `${days} dia${days !== 1 ? 's' : ''}`
}

export default function LaboratorioPage() {
    const externalAssembly = useExternalAssembly()
    const readyPickupTemplate = useReadyPickupMessageTemplate()
    const params = useParams()
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const currentLabUrl = currentPathWithSearch(pathname, searchParams)
    const storeId = parseInt(params.storeId as string, 10)
    const { preference } = useBackgroundPreference()

    const [directory,setDirectory] = useState<LabDirectory>({enabled:false,labs:[]})
    const [byLab, setByLab] = useState(true)
    const showLabs = byLab && directory.enabled
    const [items, setItems] = useState<LabOSResult[]>([])
    const [employees, setEmployees] = useState<EmployeeSimple[]>([])
    const [selectedOS, setSelectedOS] = useState<LabOSResult | null>(null)
    const [search, setSearch] = useState('')
    const [loading, setLoading] = useState(true)
    const [draggedId, setDraggedId] = useState<number | null>(null)
    const [dropStage, setDropStage] = useState<LabStage | null>(null)
    const [sendingWhatsAppKey, setSendingWhatsAppKey] = useState<string | null>(null)
    const [isPending, startTransition] = useTransition()
    const [gradeModalOpen, setGradeModalOpen] = useState(false)
    const [tagsModalOpen, setTagsModalOpen] = useState(false)
    const [nfcTags, setNfcTags] = useState<NfcTagResult[]>([])
    const [tagUrlCopied, setTagUrlCopied] = useState(false)

    async function loadData() {
        setLoading(true)
        try {
            const [labItems, employeeList, tagList, labs] = await Promise.all([
                getOpenLabOS(storeId),
                getEmployees(storeId),
                getNfcTagsForLab(storeId),
                labDirectory(storeId).catch(()=>{toast.error("Cadastro de laboratórios indisponível.");return {enabled:false,labs:[]}})
            ])

            setDirectory(labs)
            setItems(labItems)
            setEmployees(employeeList)
            setNfcTags(tagList)
            setSelectedOS((current) => {
                if (!current) return null
                return labItems.find((item) => item.id === current.id) || null
            })
        } catch {
            toast.error('Não foi possível atualizar o laboratório.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (!isNaN(storeId)) {
            loadData()
        }
    }, [storeId])

    useEffect(() => {
        if (!Number.isSafeInteger(storeId)) return
        let active = true
        let refreshing = false
        const refreshCards = async () => {
            if (document.hidden || refreshing || selectedOS || isPending) return
            refreshing = true
            try {
                const [updated,labs] = await Promise.all([getOpenLabOS(storeId),labDirectory(storeId)])
                if (active) {setItems(updated);setDirectory(labs)}
            } catch (error) {
                console.error('Erro ao atualizar cartões da loja:', error)
            } finally {
                refreshing = false
            }
        }
        const timer = window.setInterval(refreshCards, 30000)
        window.addEventListener('focus', refreshCards)
        return () => {
            active = false
            window.clearInterval(timer)
            window.removeEventListener('focus', refreshCards)
        }
    }, [storeId, selectedOS, isPending])

    const filteredItems = useMemo(() => {
        const term = search.trim().toLowerCase()
        if (!term) return items

        return items.filter((item) => {
            const patientName = (item.dependente_name || item.customer_name || '').toLowerCase()
            const customerName = (item.customer_name || '').toLowerCase()
            const protocol = (item.protocolo_fisico || '').toLowerCase()
            return (
                patientName.includes(term) ||
                customerName.includes(term) ||
                protocol.includes(term) ||
                String(item.id).includes(term)
            )
        })
    }, [items, search])

    const stages = externalAssembly ? EXTERNAL_STAGES : STAGE_ORDER
    const stageMeta = externalAssembly ? {
        ...STAGE_META,
        falta_pedir: {...STAGE_META.falta_pedir, title:'Falta pedir', subtitle:'Envelope e armação aguardando envio'},
        lentes_pedidas: {...STAGE_META.lentes_pedidas, title:'Pedido', subtitle:'Aguardando retorno do laboratório'},
        oculos_montado: {...STAGE_META.oculos_montado, title:'Chegou', subtitle:'Óculos montados, prontos para retirada'},
    } : STAGE_META
    const itemsByStage = useMemo(() => {
        return stages.reduce((acc, stage) => {
            acc[stage] = filteredItems.filter((item) => getLabStage(item, externalAssembly) === stage)
            return acc
        }, {
            falta_pedir: [] as LabOSResult[],
            lentes_pedidas: [] as LabOSResult[],
            lentes_chegaram: [] as LabOSResult[],
            montagem_externa: [] as LabOSResult[],
            aguardando_retorno: [] as LabOSResult[],
            oculos_montado: [] as LabOSResult[]
        })
    }, [filteredItems, stages, externalAssembly])

    const nextNfcTagUrl = useMemo(() => {
        const highestTagNumber = nfcTags.reduce((highest, tag) => {
            const match = tag.id.match(/NFC-BANDEJA-(\d+)$/i)
            return match ? Math.max(highest, Number(match[1])) : highest
        }, 0)
        const nextTagId = `NFC-BANDEJA-${String(highestTagNumber + 1).padStart(5, '0')}`
        return `https://gestao-otica-pro.vercel.app/nfc/${storeId}/bandeja/${nextTagId}`
    }, [nfcTags, storeId])

    const copyNextNfcTagUrl = async () => {
        try {
            await navigator.clipboard.writeText(nextNfcTagUrl)
            setTagUrlCopied(true)
            toast.success('URL da próxima tag copiada.')
            window.setTimeout(() => setTagUrlCopied(false), 2000)
        } catch {
            toast.error('Não foi possível copiar a URL.')
        }
    }

    const handleSave = async (formData: FormData) => {
        if (!selectedOS) return

        startTransition(async () => {
            const result = await updateLabTracking(selectedOS.id, storeId, serializeLabDates(formData))
            if (!result.success) {
                toast.error(result.message || 'Erro ao salvar laboratório.')
                return
            }

            toast.success('Rastreio atualizado.')
            await loadData()
        })
    }

    const draggedItem = items.find((item) => item.id === draggedId)
    const dropDestinations = draggedItem && getLabDropDestinations(draggedItem, externalAssembly)

    const handleDrop = (targetStage: LabStage) => {
        setDropStage(null)
        setDraggedId(null)
        if (!draggedItem || !dropDestinations || targetStage === dropDestinations.current) return

        const { current, next, previous, arrivalAlias } = dropDestinations
        if (targetStage === next || targetStage === arrivalAlias) {
            const field = getAutoAdvanceField(current, externalAssembly)
            if (!field) return
            startTransition(async () => {
                const result = await advanceLabStage(draggedItem.id, storeId, field)
                if (!result.success) {
                    toast.error(result.message)
                    return
                }
                toast.success(arrivalAlias
                    ? 'Chegada registrada. A OS está em montagem no laboratório.'
                    : result.message)
                await loadData()
            })
            return
        }

        if (targetStage === previous) {
            const field = getRegressField(current, draggedItem, externalAssembly)
            if (!field) return
            startTransition(async () => {
                const result = await regressLabStage(draggedItem.id, storeId, field)
                if (!result.success) {
                    toast.error(result.message)
                    return
                }
                toast.success(result.message)
                await loadData()
            })
            return
        }

        const availableStages = [next, arrivalAlias, previous]
            .filter((stage): stage is LabStage => stage !== undefined)
            .map(stage => stageMeta[stage].title)
        toast.error(`Para esta OS, arraste para ${availableStages.join(' ou ')}.`)
    }

    const sendLabWhatsApp = async (input: {
        key: string
        phone: string
        message: string
        source: string
        osId: number
        stage: LabStage
    }) => {
        if (sendingWhatsAppKey) return
        setSendingWhatsAppKey(input.key)
        try {
            const result = await sendManualWhatsAppFromClient({
                storeId,
                remotePhone: input.phone,
                messageText: input.message,
                messageType: 'service_order',
                source: input.source,
                metadata: {
                    osId: input.osId,
                    stage: input.stage,
                },
            })

            if (result.success && result.readyPickupNotice) {
                const notice = result.readyPickupNotice
                setItems((current) =>
                    current.map((entry) =>
                        entry.id === input.osId
                            ? {
                                  ...entry,
                                  dt_aviso_pronto_em: notice.notifiedAt,
                                  aviso_pronto_count: notice.notifiedCount,
                              }
                            : entry
                    )
                )
                setSelectedOS((current) =>
                    current && current.id === input.osId
                        ? {
                              ...current,
                              dt_aviso_pronto_em: notice.notifiedAt,
                              aviso_pronto_count: notice.notifiedCount,
                          }
                        : current
                )
            }
        } finally {
            setSendingWhatsAppKey(null)
        }
    }

    return (
        <>
        <LensGradeMonitorModal
            isOpen={gradeModalOpen}
            onClose={() => setGradeModalOpen(false)}
            storeId={storeId}
        />
        {tagsModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
                <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-cyan-500/20 bg-slate-950 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                        <div>
                            <h2 className="flex items-center gap-2 text-lg font-bold text-cyan-100">
                                <Tag className="h-5 w-5 text-cyan-300" />
                                Tags NFC da loja
                            </h2>
                            <p className="mt-1 text-xs text-slate-500">Lista de tags cadastradas e seus vÃ­nculos atuais.</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setTagsModalOpen(false)}
                            className="rounded-xl border border-white/10 px-3 py-2 text-sm font-bold text-slate-400 hover:bg-white/10 hover:text-white"
                        >
                            Fechar
                        </button>
                    </div>

                    <div className="max-h-[65vh] overflow-y-auto p-4">
                        <div className="mb-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                            <p className="text-xs font-black uppercase tracking-wider text-cyan-200">URL da próxima tag</p>
                            <p className="mt-1 text-xs text-slate-500">Já preparada com o próximo número de bandeja disponível.</p>
                            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                                <input
                                    type="text"
                                    readOnly
                                    value={nextNfcTagUrl}
                                    aria-label="URL da próxima tag NFC"
                                    onFocus={(event) => event.currentTarget.select()}
                                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-slate-200 outline-none"
                                />
                                <button
                                    type="button"
                                    onClick={copyNextNfcTagUrl}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-200 transition-colors hover:bg-cyan-400/20"
                                >
                                    {tagUrlCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                    {tagUrlCopied ? 'Copiada' : 'Copiar'}
                                </button>
                            </div>
                        </div>
                        {nfcTags.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-white/10 px-4 py-10 text-center text-sm text-slate-500">
                                Nenhuma tag NFC cadastrada nesta loja.
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {nfcTags.map((tag) => {
                                    const isOccupied = tag.current_service_order_id !== null
                                    const isActive = tag.status === 'active'

                                    return (
                                        <div key={tag.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                            <div>
                                                <p className="font-mono text-sm font-bold text-white">{tag.id}</p>
                                                <p className="mt-1 text-xs text-slate-500">
                                                    {isOccupied ? `OS ${tag.current_service_order_id}` : 'Sem OS vinculada'}
                                                </p>
                                            </div>
                                            <span className={`w-fit rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider ${isActive && isOccupied ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : isActive ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-300'}`}>
                                                {!isActive ? 'Inativa' : isOccupied ? 'Ocupada' : 'Livre'}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}
        <div className="relative min-h-[calc(100vh-64px)] flex flex-col bg-slate-950 overflow-hidden">
            <div className={`absolute inset-0 z-0 transition-opacity duration-1000 pointer-events-none ${preference === 'image' ? 'opacity-100' : 'opacity-0'}`}>
                <div className="absolute inset-0 bg-[url('/vendasos.jpg')] bg-cover bg-center opacity-30 fixed" />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/85 to-slate-950" />
            </div>

            <div className="relative z-10 p-6 max-w-[1600px] mx-auto w-full flex-1 flex flex-col gap-6">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                    <div className="flex items-center gap-4">
                        <Link
                            href={`/dashboard/loja/${storeId}?menu=gerencia`}
                            className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-slate-400 hover:text-white transition-all active:scale-95"
                            title="Voltar para o Painel"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>

                        <div>
                            <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-300 to-cyan-400 flex items-center gap-3 tracking-tight">
                                <Microscope className="h-8 w-8 text-sky-300" />
                                Fluxo de Laboratório
                            </h1>
                            <p className="text-slate-400 font-medium mt-1">
                                Arraste para avançar ou voltar etapas. Clique no card para editar manualmente.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                        <BackgroundToggle />
                        <button
                            type="button"
                            onClick={() => setGradeModalOpen(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 hover:bg-emerald-500/20 transition-colors shadow-[0_0_20px_rgba(52,211,153,0.06)]"
                        >
                            <Grid3X3 className="h-4 w-4" />
                            Grade de Estoque
                        </button>
                        <button
                            type="button"
                            onClick={() => setTagsModalOpen(true)}
                            className="inline-flex items-center gap-2 rounded-2xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-2.5 text-sm font-bold text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.06)] transition-colors hover:bg-cyan-500/20"
                        >
                            <Tag className="h-4 w-4" />
                            Tags
                        </button>
                        <div className="bg-sky-500/10 border border-sky-500/20 text-sky-200 px-4 py-2 rounded-2xl font-bold flex items-center gap-3 shadow-[0_0_20px_rgba(56,189,248,0.08)]">
                            <span className="text-2xl">{items.length}</span>
                            <span className="text-xs uppercase tracking-widest opacity-70">OS abertas</span>
                        </div>
                    </div>
                </div>

                <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-4 lg:p-5 shadow-2xl">
                    <div className="flex flex-col lg:flex-row gap-4 lg:items-center">
                        <div className="flex-1 relative">
                            <Search className="absolute left-4 top-3.5 h-4 w-4 text-slate-500" />
                            <input
                                type="text"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Buscar por OS, protocolo, cliente ou dependente..."
                                className="w-full rounded-2xl bg-black/30 border border-white/10 pl-11 pr-4 py-3 text-sm font-medium text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500/30 transition-all"
                            />
                        </div>
                        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 px-1">
                            {showLabs ? 'Arraste para transferir ou abra o cartão para ver o histórico' : 'Arraste para avançar ou voltar uma coluna'}
                        </div>
                    </div>
                </div>

                {directory.enabled && <nav aria-label="Visualização do laboratório" className="mb-4 flex w-fit gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                    {[{title:'Por laboratório', labs:true}, {title:'Produção', labs:false}].map(({title, labs}) => <button key={title} type="button"
                        aria-pressed={showLabs === labs} onClick={() => setByLab(labs)}
                        className="rounded-lg px-4 py-2 text-sm font-bold text-slate-300 aria-pressed:bg-sky-400 aria-pressed:text-slate-950">
                        {title}
                    </button>)}
                </nav>}
                {loading ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-4">
                        <Loader2 className="h-10 w-10 animate-spin text-sky-300" />
                        <p className="font-bold uppercase tracking-widest text-xs">Carregando laboratório...</p>
                    </div>
                ) : showLabs ? (
                    <LabBoard storeId={storeId} labs={directory.labs} items={items} visible={filteredItems}
                        external={externalAssembly} stages={stageMeta} open={setSelectedOS} reload={loadData} returnTo={currentLabUrl}/>
                ) : items.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-white/10 rounded-3xl bg-white/5 backdrop-blur-sm px-6 py-16">
                        <PackageCheck className="h-16 w-16 mb-4 opacity-20" />
                        <p className="text-lg font-bold text-slate-300">Nenhuma OS aberta no laboratório.</p>
                        <p className="text-sm mt-2 text-slate-500 max-w-md text-center">
                            Assim que uma OS for criada e ainda não entregue, ela aparece aqui para acompanhamento.
                        </p>
                    </div>
                ) : (
                    <div className={`grid gap-6 ${selectedOS ? '2xl:grid-cols-[minmax(0,1fr)_420px]' : 'grid-cols-1'}`}>
                        <div className={externalAssembly ? "grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch" : "grid grid-cols-1 xl:grid-cols-3 2xl:grid-cols-6 gap-5 items-stretch"}>
                            {stages.map((stage) => {
                                const meta = stageMeta[stage]
                                const stageItems = itemsByStage[stage]
                                const canDrop = dropDestinations && [
                                    dropDestinations.next, dropDestinations.previous, dropDestinations.arrivalAlias
                                ].includes(stage)
                                const isDropActive = canDrop && dropStage === stage

                                return (
                                    <div
                                        key={stage}
                                        onDragOver={(event) => {
                                            if (!draggedItem) return
                                            event.preventDefault()
                                            setDropStage(canDrop ? stage : null)
                                        }}
                                        onDragLeave={() => setDropStage((current) => current === stage ? null : current)}
                                        onDrop={(event) => {
                                            event.preventDefault()
                                            handleDrop(stage)
                                        }}
                                        className={`h-full rounded-3xl border bg-black/20 backdrop-blur-xl shadow-2xl min-h-[420px] transition-all ${meta.border} ${isDropActive ? 'ring-2 ring-white/20 bg-white/5' : 'border-white/10'}`}
                                    >
                                        <div className={`p-4 border-b border-white/10 ${meta.color}`}>
                                            <div className="flex items-center justify-between gap-3">
                                                <div>
                                                    <h2 className="text-sm font-bold uppercase tracking-wider">{meta.title}</h2>
                                                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mt-1">
                                                        {meta.subtitle}
                                                    </p>
                                                </div>
                                                <div className={`px-2.5 py-1 rounded-full text-xs font-bold border ${meta.badge}`}>
                                                    {stageItems.length}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="p-3 space-y-3">
                                            {stageItems.length === 0 ? (
                                                <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-4 py-8 text-center text-xs font-medium text-slate-500">
                                                    Nenhuma OS nesta etapa.
                                                </div>
                                            ) : (
                                                stageItems.map((item) => {
                                                    const patientName = item.dependente_name || item.customer_name || 'Consumidor'
                                                    const customerName = item.customer_name || patientName
                                                    const customerPhone = item.customer_phone || ''
                                                    const currentStage = getLabStage(item, externalAssembly)
                                                    const canDrag = true
                                                    const isSelected = selectedOS?.id === item.id
                                                    const waitDate =
                                                        currentStage === 'falta_pedir'
                                                            ? item.created_at
                                                            : currentStage === 'lentes_pedidas'
                                                                ? item.dt_pedido_em || item.dt_lente_chegou || item.dt_montado_no_lab
                                                                : currentStage === 'lentes_chegaram' || currentStage === 'montagem_externa'
                                                                    ? item.dt_lente_chegou
                                                                    : currentStage === 'aguardando_retorno'
                                                                        ? item.dt_montado_no_lab
                                                                        : item.dt_recebido_na_loja || item.dt_montado_em
                                                    const waitingLabel = formatStageElapsed(waitDate)
                                                    const whatsappMessage = renderManualReadyPickupMessage(readyPickupTemplate, { patientName, customerName })
                                                    const whatsappMsgArmacao = `Olá ${customerName.split(' ')[0]}! Tudo bem? Aqui é da Ótica. As lentes de *${patientName}* chegaram. Quando puder, traga a armação para realizarmos a montagem.`

                                                    return (
                                                        <div
                                                            key={item.id}
                                                            draggable={canDrag}
                                                            onDragStart={() => setDraggedId(item.id)}
                                                            onDragEnd={() => {
                                                                setDraggedId(null)
                                                                setDropStage(null)
                                                            }}
                                                            onClick={() => setSelectedOS(item)}
                                                            onKeyDown={(event) => {
                                                                if (event.key === 'Enter' || event.key === ' ') {
                                                                    event.preventDefault()
                                                                    setSelectedOS(item)
                                                                }
                                                            }}
                                                            role="button"
                                                            tabIndex={0}
                                                            className={`rounded-2xl border bg-white/5 hover:bg-white/10 transition-all p-4 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-400/40 ${isSelected ? 'border-sky-400/40 ring-2 ring-sky-400/30' : 'border-white/10'} ${draggedId === item.id ? 'opacity-40 scale-[0.98]' : ''}`}
                                                        >
                                                            <div className="flex items-start justify-between gap-3 mb-3">
                                                                <div>
                                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">OS #{item.id}</p>
                                                                    <h3 className="text-base font-bold text-white leading-tight mt-1">
                                                                        {patientName}
                                                                    </h3>
                                                                    {item.dependente_name && (
                                                                        <p className="text-xs text-slate-400 mt-1">
                                                                            Resp: {item.customer_name}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-1 text-slate-500">
                                                                    {canDrag && <GripVertical className="h-4 w-4" />}
                                                                </div>
                                                            </div>

                                                            <div className="space-y-2 text-xs text-slate-400">
                                                                {item.protocolo_fisico && (
                                                                    <p className="font-mono uppercase tracking-widest text-slate-500">
                                                                        Protocolo: {item.protocolo_fisico}
                                                                    </p>
                                                                )}
                                                                <div className="flex items-center gap-2">
                                                                    <Clock3 className="h-3.5 w-3.5 text-slate-500" />
                                                                    <span>Há {waitingLabel} nesta etapa</span>
                                                                </div>

                                                                {/* Flags booleanas — só leitura */}
                                                                <div className="flex flex-wrap gap-1.5 pt-1">
                                                                    {!externalAssembly && item.armacao_com_cliente && (
                                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-500/20 text-amber-300 border-amber-500/30">
                                                                            ✓ Armação c/ cliente
                                                                        </span>
                                                                    )}
                                                                    {!externalAssembly && item.os_enviada_ao_lab && (
                                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-sky-500/20 text-sky-300 border-sky-500/30">
                                                                            ✓ Enviada p/ montagem
                                                                        </span>
                                                                    )}
                                                                    {currentStage === 'aguardando_retorno' && (
                                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-violet-500/20 text-violet-300 border-violet-500/30">
                                                                            Montado no laboratório · aguardando retorno
                                                                        </span>
                                                                    )}
                                                                    {!externalAssembly && item.os_enviada_ao_lab && item.dt_recebido_na_loja && (
                                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
                                                                            Recebido na loja · pronto para entrega
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {!externalAssembly && item.os_enviada_ao_lab && currentStage === 'lentes_pedidas' && (
                                                                    <p className="text-[11px] text-sky-200">
                                                                        Ao registrar a chegada, a OS segue para montagem no laboratório.
                                                                    </p>
                                                                )}
                                                                {!externalAssembly && item.os_enviada_ao_lab && item.dt_lente_chegou && (
                                                                    <p className="text-[11px] text-sky-300/80">
                                                                        Chegou ao laboratório: {formatDateTime(item.dt_lente_chegou)}
                                                                    </p>
                                                                )}
                                                                {!externalAssembly && item.os_enviada_ao_lab && item.dt_montado_no_lab && (
                                                                    <p className="text-[11px] text-violet-300/80">
                                                                        Montado no laboratório: {formatDateTime(item.dt_montado_no_lab)}
                                                                    </p>
                                                                )}
                                                                {!externalAssembly && item.os_enviada_ao_lab && item.dt_recebido_na_loja && (
                                                                    <p className="text-[11px] text-emerald-300/80">
                                                                        Recebido na loja: {formatDateTime(item.dt_recebido_na_loja)}
                                                                    </p>
                                                                )}

                                                                {currentStage === 'lentes_chegaram' && item.armacao_com_cliente && customerPhone && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={sendingWhatsAppKey === `lab-frame:${item.id}`}
                                                                        onClick={(event) => {
                                                                            event.stopPropagation()
                                                                            void sendLabWhatsApp({
                                                                                key: `lab-frame:${item.id}`,
                                                                                phone: customerPhone,
                                                                                message: whatsappMsgArmacao,
                                                                                source: 'laboratorio.frame_request_button',
                                                                                osId: item.id,
                                                                                stage: currentStage,
                                                                            })
                                                                        }}
                                                                        className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 transition-colors disabled:cursor-wait disabled:opacity-50"
                                                                    >
                                                                        <MessageCircle className="h-3.5 w-3.5" />
                                                                        Avisar para trazer armação
                                                                    </button>
                                                                )}
                                                                {currentStage === 'oculos_montado' && (
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <ReadyPickupNoticeBadge
                                                                            notifiedAt={item.dt_aviso_pronto_em}
                                                                            count={item.aviso_pronto_count}
                                                                            size="sm"
                                                                        />
                                                                        {customerPhone && (
                                                                            <button
                                                                                type="button"
                                                                                disabled={sendingWhatsAppKey === `lab-ready:${item.id}`}
                                                                                onClick={(event) => {
                                                                                    event.stopPropagation()
                                                                                    void sendLabWhatsApp({
                                                                                        key: `lab-ready:${item.id}`,
                                                                                        phone: customerPhone,
                                                                                        message: whatsappMessage,
                                                                                        source: 'laboratorio.ready_pickup_button',
                                                                                        osId: item.id,
                                                                                        stage: currentStage,
                                                                                    })
                                                                                }}
                                                                                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 transition-colors disabled:cursor-wait disabled:opacity-50"
                                                                            >
                                                                                <MessageCircle className="h-3.5 w-3.5" />
                                                                                Avisar no WhatsApp
                                                                            </button>
                                                                        )}
                                                                        <Link
                                                                            href={buildDeliveryOsShortcutHref(storeId, item.id, currentLabUrl)}
                                                                            onClick={(event) => event.stopPropagation()}
                                                                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
                                                                        >
                                                                            <Truck className="h-3.5 w-3.5" />
                                                                            Registrar entrega do óculos
                                                                        </Link>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )
                                                })
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {selectedOS && (
                            <div className="2xl:sticky 2xl:top-6 h-fit bg-slate-950/80 backdrop-blur-xl rounded-3xl border border-sky-500/20 shadow-2xl overflow-hidden">
                                <div className="bg-sky-950/30 border-b border-sky-500/20 p-5 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-sky-500/10 rounded-xl border border-sky-500/20">
                                            <Microscope className="h-5 w-5 text-sky-300" />
                                        </div>
                                        <div>
                                            <h2 className="font-bold text-lg text-sky-100">
                                                OS #{selectedOS.id}
                                            </h2>
                                            <p className="text-[10px] uppercase tracking-wider text-sky-500/60 font-bold">
                                                {stageMeta[getLabStage(selectedOS, externalAssembly)].title}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedOS(null)}
                                        className="text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white transition-colors"
                                    >
                                        Fechar
                                    </button>
                                </div>

                                <form key={selectedOS.id} action={handleSave} className="flex flex-col">
                                    <div className="p-5 space-y-5">
                                        <div className="bg-sky-900/20 border border-sky-500/20 rounded-2xl p-4 text-sky-100">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300/80 mb-2">
                                                Paciente
                                            </p>
                                            <p className="font-bold text-lg">{selectedOS.dependente_name || selectedOS.customer_name}</p>
                                            {selectedOS.dependente_name && (
                                                <p className="text-xs text-sky-100/70 mt-1">
                                                    Responsável: {selectedOS.customer_name}
                                                </p>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 gap-4">
                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-sky-300/70 flex items-center gap-1.5 mb-1.5">
                                                    <Calendar className="h-3 w-3" /> Pedido Em
                                                </label>
                                                <input
                                                    type="datetime-local"
                                                    name="dt_pedido_em"
                                                    defaultValue={formatForInput(selectedOS.dt_pedido_em)}
                                                    className="w-full bg-sky-950/40 border border-sky-500/20 rounded-xl px-3 py-2 text-sm font-bold text-sky-100 shadow-sm focus:border-sky-400/50 outline-none"
                                                />
                                            </div>

                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-sky-300/70 flex items-center gap-1.5 mb-1.5">
                                                    <User className="h-3 w-3" /> Pedido Por
                                                </label>
                                                <select
                                                    name="lab_pedido_por_id"
                                                    defaultValue={selectedOS.lab_pedido_por_id || ''}
                                                    className="w-full bg-sky-950/40 border border-sky-500/20 rounded-xl px-3 py-2 text-sm font-bold text-sky-100 shadow-sm focus:border-sky-400/50 outline-none appearance-none cursor-pointer"
                                                >
                                                    <option value="" className="bg-slate-900 text-slate-400">Selecione...</option>
                                                    {employees.map((employee) => (
                                                        <option key={employee.id} value={employee.id} className="bg-slate-900 text-white">
                                                            {employee.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-sky-300/70 flex items-center gap-1.5 mb-1.5">
                                                    <Microscope className="h-3 w-3" /> Laboratório
                                                </label>
                                                <LabField storeId={storeId} order={selectedOS}><input
                                                    type="text"
                                                    name="lab_nome"
                                                    defaultValue={selectedOS.lab_nome || ''}
                                                    className="w-full bg-sky-950/40 border border-sky-500/20 rounded-xl px-3 py-2 text-sm font-bold text-sky-100 shadow-sm focus:border-sky-400/50 outline-none"
                                                /></LabField>
                                            </div>

                                            {!externalAssembly && <div>
                                                <label className="text-[10px] font-bold uppercase text-sky-300/70 flex items-center gap-1.5 mb-1.5">
                                                    <Truck className="h-3 w-3" /> Lente Chegou
                                                </label>
                                                <input
                                                    type="datetime-local"
                                                    name="dt_lente_chegou"
                                                    defaultValue={formatForInput(selectedOS.dt_lente_chegou)}
                                                    className="w-full bg-sky-950/40 border border-sky-500/20 rounded-xl px-3 py-2 text-sm font-bold text-sky-100 shadow-sm focus:border-sky-400/50 outline-none"
                                                />
                                            </div>}

                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-sky-300/70 flex items-center gap-1.5 mb-1.5">
                                                    <Wrench className="h-3 w-3" /> {externalAssembly ? 'Chegou' : 'Montado Em'}
                                                </label>
                                                <input
                                                    type="datetime-local"
                                                    name="dt_montado_em"
                                                    disabled={!externalAssembly && !!selectedOS.os_enviada_ao_lab}
                                                    defaultValue={formatForInput(selectedOS.dt_montado_em)}
                                                    className="w-full bg-sky-950/40 border border-sky-500/20 rounded-xl px-3 py-2 text-sm font-bold text-sky-100 shadow-sm focus:border-sky-400/50 outline-none"
                                                />
                                            </div>

                                            {!externalAssembly && selectedOS.os_enviada_ao_lab && (
                                                <>
                                                    <div>
                                                        <label className="text-[10px] font-bold uppercase text-violet-300/80 flex items-center gap-1.5 mb-1.5">
                                                            <Wrench className="h-3 w-3" /> Montado no laboratório
                                                        </label>
                                                        <input
                                                            type="datetime-local"
                                                            name="dt_montado_no_lab"
                                                            defaultValue={formatForInput(selectedOS.dt_montado_no_lab)}
                                                            className="w-full bg-violet-950/30 border border-violet-500/20 rounded-xl px-3 py-2 text-sm font-bold text-violet-100 shadow-sm focus:border-violet-400/50 outline-none"
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="text-[10px] font-bold uppercase text-emerald-300/80 flex items-center gap-1.5 mb-1.5">
                                                            <Truck className="h-3 w-3" /> Recebido na loja
                                                        </label>
                                                        <input
                                                            type="datetime-local"
                                                            name="dt_recebido_na_loja"
                                                            defaultValue={formatForInput(selectedOS.dt_recebido_na_loja)}
                                                            className="w-full bg-emerald-950/30 border border-emerald-500/20 rounded-xl px-3 py-2 text-sm font-bold text-emerald-100 shadow-sm focus:border-emerald-400/50 outline-none"
                                                        />
                                                    </div>
                                                </>
                                            )}

                                            <div>
                                                <label className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1.5 mb-1.5">
                                                    <CheckCircle2 className="h-3 w-3" /> Entregue Cliente
                                                </label>
                                                <input
                                                    type="datetime-local"
                                                    name="dt_entregue_em"
                                                    defaultValue={formatForInput(selectedOS.dt_entregue_em)}
                                                    className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-sm font-bold text-slate-300 shadow-sm focus:border-white/20 outline-none"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="p-4 border-t border-white/10 bg-white/5 flex flex-col sm:flex-row gap-3 sm:justify-between sm:items-center">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (getLabStage(selectedOS, externalAssembly) === 'oculos_montado') {
                                                    router.push(buildDeliveryOsShortcutHref(storeId, selectedOS.id, currentLabUrl))
                                                } else if (selectedOS.venda_id) {
                                                    router.push(withReturnTo(
                                                        `/dashboard/loja/${storeId}/vendas/${selectedOS.venda_id}/os?os_id=${selectedOS.id}`,
                                                        currentLabUrl
                                                    ))
                                                }
                                            }}
                                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10 transition-all"
                                        >
                                            {getLabStage(selectedOS, externalAssembly) === 'oculos_montado' ? <PackageCheck className="h-4 w-4" /> : <Search className="h-4 w-4" />}
                                            {getLabStage(selectedOS, externalAssembly) === 'oculos_montado' ? 'Ir para Entrega' : 'Abrir OS Completa'}
                                        </button>

                                        <button
                                            disabled={isPending}
                                            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl shadow-lg shadow-sky-900/30 transition-all active:scale-95 text-sm uppercase tracking-wide disabled:opacity-60"
                                        >
                                            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                            Salvar Ajustes
                                        </button>
                                    </div>
                                </form>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
        </>
    )
}
