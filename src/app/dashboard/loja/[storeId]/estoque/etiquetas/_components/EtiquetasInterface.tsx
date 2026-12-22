'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
    Printer, Trash2, Plus, Minus, Package, Tag,
    AlertTriangle, ArrowRight, Sparkles, Settings2,
    FileDown, RotateCcw, ChevronDown, ChevronUp, ArrowLeft,
    Search, Loader2
} from 'lucide-react'
import {
    LabelQueueItem,
    LabelSearchProduct,
    addMultipleToLabelQueue,
    addToLabelQueue,
    clearLabelQueue,
    generateBarcodeForQueueProduct,
    removeFromLabelQueue,
    searchProductsForLabels,
    updateLabelQuantity
} from '@/lib/actions/labels.actions'
import { LABEL_TEMPLATES } from '@/lib/label-generator'
import { isMissingBarcode } from '@/lib/smart-barcode'

type Suggestion = {
    product_id: number
    variant_id: number | null
    product_name: string
    product_barcode: string | null
    quantity: number
    movement_date: string
}

interface EtiquetasInterfaceProps {
    storeId: number
    initialQueue: LabelQueueItem[]
    suggestions: Suggestion[]
    brands: string[]
}

export default function EtiquetasInterface({ storeId, initialQueue, suggestions, brands }: EtiquetasInterfaceProps) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()
    const queue = initialQueue
    const [templateCode, setTemplateCode] = useState(LABEL_TEMPLATES[0].code)
    const [startPosition, setStartPosition] = useState(1)
    const [codeType, setCodeType] = useState<'barcode' | 'qrcode'>(
        LABEL_TEMPLATES[0].layoutMode === 'thermal-optical-double' ? 'barcode' : 'qrcode'
    )
    const [offsetX, setOffsetX] = useState(0)
    const [offsetY, setOffsetY] = useState(0)
    const [labelHeightMm, setLabelHeightMm] = useState(12)
    const [generating, setGenerating] = useState(false)
    const [showSuggestions, setShowSuggestions] = useState(true)
    const [showSettings, setShowSettings] = useState(false)

    // Brand / product search state
    const [selectedBrand, setSelectedBrand] = useState('')
    const [searchQuery, setSearchQuery] = useState('')
    const [onlyPositiveStock, setOnlyPositiveStock] = useState(true)
    const [searchResults, setSearchResults] = useState<LabelSearchProduct[]>([])
    const [searching, setSearching] = useState(false)
    const [searchQuantities, setSearchQuantities] = useState<Record<number, number>>({})

    const selectedTemplate = LABEL_TEMPLATES.find(t => t.code === templateCode)!
    const isThermalRoll = selectedTemplate.layoutMode === 'thermal-optical-double'
    const labelsPerPage = selectedTemplate.columns * selectedTemplate.rows
    const totalLabels = queue.reduce((sum, item) => sum + item.quantity, 0)

    const handleTemplateChange = (nextCode: string) => {
        setTemplateCode(nextCode)
        const nextTemplate = LABEL_TEMPLATES.find(t => t.code === nextCode)
        if (nextTemplate?.layoutMode === 'thermal-optical-double') {
            setCodeType('barcode')
            setLabelHeightMm(nextTemplate.labelHeight || 12)
        }
    }

    const handleAddSuggestion = async (sug: Suggestion) => {
        startTransition(async () => {
            const result = await addToLabelQueue(storeId, sug.product_id, sug.variant_id, sug.quantity)
            if (result.success) router.refresh()
        })
    }

    const handleAddAll = async () => {
        startTransition(async () => {
            for (const sug of suggestions) {
                await addToLabelQueue(storeId, sug.product_id, sug.variant_id, sug.quantity)
            }
            router.refresh()
        })
    }

    const handleRemove = async (itemId: number) => {
        startTransition(async () => {
            await removeFromLabelQueue(itemId, storeId)
            router.refresh()
        })
    }

    const handleUpdateQty = async (itemId: number, newQty: number) => {
        startTransition(async () => {
            await updateLabelQuantity(itemId, newQty, storeId)
            router.refresh()
        })
    }

    const handleClear = async () => {
        if (!confirm('Limpar toda a fila de etiquetas?')) return
        startTransition(async () => {
            await clearLabelQueue(storeId)
            router.refresh()
        })
    }

    const mapQueueItems = () => queue.map(item => ({
        productName: item.product_name,
        barcode: item.product_barcode,
        price: item.product_price,
        ref: item.product_ref,
        quantity: item.quantity
    }))

    const hasSearchFilter = Boolean(selectedBrand) || searchQuery.trim().length >= 2

    useEffect(() => {
        if (!hasSearchFilter) {
            setSearchResults([])
            setSearching(false)
            return
        }

        let cancelled = false
        const delay = searchQuery.trim().length > 0 ? 250 : 0

        const timer = setTimeout(async () => {
            setSearching(true)
            try {
                const results = await searchProductsForLabels(storeId, {
                    brand: selectedBrand,
                    query: searchQuery,
                    onlyPositiveStock
                })
                if (!cancelled) {
                    setSearchResults(results)
                    setSearchQuantities(prev => {
                        const next = { ...prev }
                        for (const p of results) {
                            if (next[p.id] === undefined) {
                                next[p.id] = Math.max(1, Math.floor(p.estoque_atual || 0))
                            }
                        }
                        return next
                    })
                }
            } finally {
                if (!cancelled) setSearching(false)
            }
        }, delay)

        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [storeId, selectedBrand, searchQuery, onlyPositiveStock, hasSearchFilter])

    const handleAddSearchProduct = async (product: LabelSearchProduct) => {
        const qty = Math.max(1, Math.floor(searchQuantities[product.id] ?? Math.max(1, product.estoque_atual)))
        startTransition(async () => {
            const result = await addToLabelQueue(storeId, product.id, null, qty)
            if (result.success) {
                if (result.generatedBarcode) {
                    setSearchResults(prev => prev.map(item =>
                        item.id === product.id
                            ? { ...item, codigo_barras: result.generatedBarcode || item.codigo_barras }
                            : item
                    ))
                }
                router.refresh()
            } else {
                alert(result.message)
            }
        })
    }

    const handleAddAllSearchResults = async () => {
        const pendingItems = searchResults
            .filter(p => !queue.some(q => q.product_id === p.id && q.variant_id === null))
            .map(p => ({
                productId: p.id,
                variantId: null,
                quantity: Math.max(1, Math.floor(searchQuantities[p.id] ?? Math.max(1, p.estoque_atual)))
            }))

        if (pendingItems.length === 0) return

        startTransition(async () => {
            const result = await addMultipleToLabelQueue(storeId, pendingItems)
            if (result.success) {
                if (result.generatedBarcodes && Object.keys(result.generatedBarcodes).length > 0) {
                    const generated = result.generatedBarcodes
                    setSearchResults(prev => prev.map(item =>
                        generated[item.id]
                            ? { ...item, codigo_barras: generated[item.id] }
                            : item
                    ))
                }
                router.refresh()
            } else {
                alert(result.message)
            }
        })
    }

    const handleGenerateQueueBarcode = async (productId: number) => {
        startTransition(async () => {
            const result = await generateBarcodeForQueueProduct(storeId, productId)
            if (result.success) {
                if (result.generatedBarcode) {
                    setSearchResults(prev => prev.map(item =>
                        item.id === productId
                            ? { ...item, codigo_barras: result.generatedBarcode || item.codigo_barras }
                            : item
                    ))
                }
                router.refresh()
            } else {
                alert(result.message)
            }
        })
    }

    const requestLabels = async (format: 'pdf' | 'zpl') => {
        if (queue.length === 0) return

        setGenerating(true)
        try {
            const response = await fetch('/api/labels/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    items: mapQueueItems(),
                    templateCode,
                    startPosition,
                    codeType,
                    offsetX,
                    offsetY,
                    labelHeightMm,
                    format
                })
            })

            if (!response.ok) {
                const err = await response.json()
                throw new Error(err.error || 'Erro ao gerar etiquetas')
            }

            const blob = await response.blob()
            const url = URL.createObjectURL(blob)

            if (format === 'zpl') {
                const link = document.createElement('a')
                link.href = url
                link.download = 'etiquetas-zebra.zpl'
                document.body.appendChild(link)
                link.click()
                link.remove()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
            } else {
                window.open(url, '_blank')
            }
        } catch (err: any) {
            alert(err.message)
        } finally {
            setGenerating(false)
        }
    }

    const handleGenerate = () => requestLabels('pdf')
    const handleDownloadZpl = () => requestLabels('zpl')

    return (
        <div className="flex h-full bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 overflow-hidden">

            {/* LEFT PANEL: Queue */}
            <div className="w-2/5 flex flex-col border-r border-white/5 bg-slate-900/30 backdrop-blur-md z-10">

                {/* Header */}
                <div className="bg-gradient-to-br from-teal-500/10 to-cyan-600/10 p-4 border-b border-white/5 flex-shrink-0">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="font-black text-sm flex items-center gap-2 uppercase tracking-wide text-teal-400">
                            <Link
                                href={`/dashboard/loja/${storeId}?menu=gerencia`}
                                className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-slate-400 hover:text-white transition-all active:scale-95"
                                title="Voltar para o Painel"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Link>
                            <Tag className="h-4 w-4" /> Fila de Etiquetas
                        </h2>
                        <div className="flex gap-1.5">
                            <span className="bg-teal-500/20 text-teal-300 text-[10px] font-black px-2 py-0.5 rounded-full border border-teal-500/30">
                                {queue.length} {queue.length === 1 ? 'item' : 'itens'}
                            </span>
                            <span className="bg-cyan-500/20 text-cyan-300 text-[10px] font-black px-2 py-0.5 rounded-full border border-cyan-500/30">
                                {totalLabels} {totalLabels === 1 ? 'etiqueta' : 'etiquetas'}
                            </span>
                        </div>
                    </div>

                    {/* KPI: Pages needed */}
                    {totalLabels > 0 && (
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                            <FileDown className="h-3 w-3" />
                            <span>
                                {isThermalRoll
                                    ? `${totalLabels} etiqueta${totalLabels !== 1 ? 's' : ''} no rolo térmico (${selectedTemplate.pageWidth}×${labelHeightMm}mm)`
                                    : `~${Math.ceil((totalLabels + startPosition - 1) / labelsPerPage)} página(s) A4 necessária(s)${startPosition > 1 ? ` (iniciando na posição ${startPosition})` : ''}`
                                }
                            </span>
                        </div>
                    )}
                </div>

                {/* Queue List */}
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                    {queue.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500 p-6">
                            <Package className="h-10 w-10 mb-3 opacity-20" />
                            <p className="text-xs font-bold">Nenhum item na fila</p>
                            <p className="text-[10px] text-slate-600 mt-1 text-center">
                                Adicione produtos pelas sugestões ou pela tela de Movimentações.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-white/5">
                            {queue.map(item => (
                                <div key={item.id} className="p-3 hover:bg-white/[0.02] transition-colors group">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-bold text-slate-300 text-xs truncate">
                                                {item.product_name}
                                            </p>
                                            {item.variant_name && (
                                                <p className="text-[10px] text-slate-500 truncate">{item.variant_name}</p>
                                            )}
                                            <div className="flex items-center gap-2 mt-1">
                                                {!isMissingBarcode(item.product_barcode) ? (
                                                    <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono">
                                                        {item.product_barcode}
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleGenerateQueueBarcode(item.product_id)}
                                                        disabled={isPending}
                                                        className="text-[9px] bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25 px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors disabled:opacity-50"
                                                        title="Gerar e salvar um código de barras interno para este produto"
                                                    >
                                                        <AlertTriangle className="h-2.5 w-2.5" /> Sem código · Gerar
                                                    </button>
                                                )}
                                                {item.product_ref && (
                                                    <span className="text-[9px] text-slate-600">Ref: {item.product_ref}</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Quantity Controls */}
                                        <div className="flex items-center gap-1 flex-shrink-0">
                                            <button
                                                onClick={() => handleUpdateQty(item.id, item.quantity - 1)}
                                                disabled={isPending}
                                                className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                                            >
                                                <Minus className="h-3 w-3" />
                                            </button>
                                            <span className="text-sm font-black text-white w-8 text-center">{item.quantity}</span>
                                            <button
                                                onClick={() => handleUpdateQty(item.id, item.quantity + 1)}
                                                disabled={isPending}
                                                className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                                            >
                                                <Plus className="h-3 w-3" />
                                            </button>
                                            <button
                                                onClick={() => handleRemove(item.id)}
                                                disabled={isPending}
                                                className="p-1 rounded hover:bg-red-500/20 text-slate-600 hover:text-red-400 transition-colors ml-1"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                {queue.length > 0 && (
                    <div className="p-3 border-t border-white/5 bg-black/20 flex gap-2">
                        <button
                            onClick={handleClear}
                            disabled={isPending}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-bold hover:bg-red-500/20 border border-red-500/20 transition-colors"
                        >
                            <RotateCcw className="h-3 w-3" /> Limpar Fila
                        </button>
                    </div>
                )}
            </div>

            {/* RIGHT PANEL: Settings + Suggestions */}
            <div className="flex-1 flex flex-col bg-transparent relative overflow-hidden">

                {/* Print Settings */}
                <div className="p-5 border-b border-white/5 bg-gradient-to-r from-teal-500/5 to-transparent">
                    <button
                        onClick={() => setShowSettings(!showSettings)}
                        className="flex items-center gap-2 text-sm font-bold text-slate-300 hover:text-white transition-colors w-full"
                    >
                        <Settings2 className="h-4 w-4 text-teal-400" />
                        Configurações de Impressão
                        {showSettings ? <ChevronUp className="h-3 w-3 ml-auto" /> : <ChevronDown className="h-3 w-3 ml-auto" />}
                    </button>

                    {showSettings && (
                        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                            {/* Template Selector */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                                    Modelo da Etiqueta
                                </label>
                                <select
                                    value={templateCode}
                                    onChange={e => handleTemplateChange(e.target.value)}
                                    className="w-full bg-slate-800/80 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/20"
                                >
                                    {LABEL_TEMPLATES.map(t => (
                                        <option key={t.code} value={t.code}>{t.name}</option>
                                    ))}
                                </select>
                                <p className="text-[9px] text-slate-600 mt-1">
                                    {isThermalRoll
                                        ? `Rolo térmico · 1 coluna · ${selectedTemplate.pageWidth}×${labelHeightMm}mm`
                                        : `${selectedTemplate.columns} colunas × ${selectedTemplate.rows} linhas = ${labelsPerPage} etiquetas/folha`
                                    }
                                </p>
                            </div>

                            {/* Label Type */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                                    Formato do Código
                                </label>
                                <div className="flex bg-slate-800/80 border border-white/10 rounded-lg p-1">
                                    <button
                                        onClick={() => setCodeType('barcode')}
                                        className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-colors ${codeType === 'barcode' ? 'bg-teal-500/20 text-teal-300' : 'text-slate-500 hover:text-slate-300'}`}
                                    >
                                        Barras (1D)
                                    </button>
                                    <button
                                        onClick={() => setCodeType('qrcode')}
                                        className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-colors ${codeType === 'qrcode' ? 'bg-teal-500/20 text-teal-300' : 'text-slate-500 hover:text-slate-300'}`}
                                    >
                                        QR Code
                                    </button>
                                </div>
                                <p className="text-[9px] text-slate-600 mt-1">
                                    QR Code melhora encaixe em etiquetas pquenas.
                                </p>
                            </div>

                            {/* Start Position or Zebra Calibration */}
                            {isThermalRoll ? (
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                                        Calibração Zebra (mm)
                                    </label>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        <div>
                                            <span className="block text-[8px] text-slate-500 mb-0.5">Altura</span>
                                            <input
                                                type="number"
                                                min={8}
                                                max={30}
                                                step={0.5}
                                                value={labelHeightMm}
                                                onChange={e => setLabelHeightMm(Math.max(8, Math.min(30, parseFloat(e.target.value) || 12)))}
                                                className="w-full bg-slate-800/80 border border-white/10 rounded-lg px-2 py-2 text-xs text-white text-center focus:outline-none focus:border-teal-500/50"
                                            />
                                        </div>
                                        <div>
                                            <span className="block text-[8px] text-slate-500 mb-0.5">Desloc. X</span>
                                            <input
                                                type="number"
                                                min={-10}
                                                max={10}
                                                step={0.5}
                                                value={offsetX}
                                                onChange={e => setOffsetX(Math.max(-10, Math.min(10, parseFloat(e.target.value) || 0)))}
                                                className="w-full bg-slate-800/80 border border-white/10 rounded-lg px-2 py-2 text-xs text-white text-center focus:outline-none focus:border-teal-500/50"
                                            />
                                        </div>
                                        <div>
                                            <span className="block text-[8px] text-slate-500 mb-0.5">Desloc. Y</span>
                                            <input
                                                type="number"
                                                min={-10}
                                                max={10}
                                                step={0.5}
                                                value={offsetY}
                                                onChange={e => setOffsetY(Math.max(-10, Math.min(10, parseFloat(e.target.value) || 0)))}
                                                className="w-full bg-slate-800/80 border border-white/10 rounded-lg px-2 py-2 text-xs text-white text-center focus:outline-none focus:border-teal-500/50"
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[9px] text-slate-600 mt-1">
                                        Ajuste fino de alinhamento no rolo.
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                                        Posição Inicial na Folha
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            min={1}
                                            max={labelsPerPage}
                                            value={startPosition}
                                            onChange={e => setStartPosition(Math.max(1, Math.min(labelsPerPage, parseInt(e.target.value) || 1)))}
                                            className="w-20 bg-slate-800/80 border border-white/10 rounded-lg px-3 py-2 text-sm text-white text-center focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/20"
                                        />
                                        <span className="text-[10px] text-slate-500">de {labelsPerPage}</span>
                                    </div>
                                    <p className="text-[9px] text-slate-600 mt-1">
                                        {startPosition > 1
                                            ? `As primeiras ${startPosition - 1} posições ficarão em branco.`
                                            : 'A impressão começará do início da folha.'
                                        }
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* GENERATE BUTTON */}
                <div className="p-5 border-b border-white/5">
                    <div className="flex gap-2.5">
                        <button
                            onClick={handleGenerate}
                            disabled={queue.length === 0 || generating}
                            className={`flex-1 flex items-center justify-center gap-3 py-4 rounded-xl text-sm font-black uppercase tracking-wider transition-all duration-300 ${
                                queue.length === 0
                                    ? 'bg-slate-800/50 text-slate-600 cursor-not-allowed border border-white/5'
                                    : generating
                                        ? 'bg-teal-600/30 text-teal-300 border border-teal-500/30 animate-pulse'
                                        : 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-[0_0_30px_rgba(20,184,166,0.3)] hover:shadow-[0_0_50px_rgba(20,184,166,0.5)] hover:scale-[1.02] border border-teal-400/30'
                            }`}
                        >
                            <Printer className="h-5 w-5" />
                            {generating ? 'Gerando...' : `Gerar PDF com ${totalLabels} Etiqueta${totalLabels !== 1 ? 's' : ''}`}
                        </button>

                        {isThermalRoll && (
                            <button
                                onClick={handleDownloadZpl}
                                disabled={queue.length === 0 || generating}
                                className={`px-5 flex items-center justify-center gap-2 py-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors border ${
                                    queue.length === 0 || generating
                                        ? 'bg-slate-800/40 text-slate-600 border-white/5 cursor-not-allowed'
                                        : 'bg-slate-800/80 text-slate-200 hover:bg-white/10 hover:text-white border-white/10'
                                }`}
                                title="Baixar arquivo ZPL nativo para impressora Zebra GC420t"
                            >
                                <FileDown className="h-4 w-4" />
                                Baixar .ZPL
                            </button>
                        )}
                    </div>
                </div>

                {/* Search + Suggestions */}
                <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">

                    {/* Buscar Produtos por Marca */}
                    <section>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-300">
                                <Search className="h-4 w-4 text-teal-400" />
                                Buscar Produtos por Marca
                            </h3>
                            {searchResults.length > 0 && (
                                <button
                                    onClick={handleAddAllSearchResults}
                                    disabled={isPending || searchResults.every(p => queue.some(q => q.product_id === p.id && q.variant_id === null))}
                                    className="text-[10px] font-bold text-teal-400 hover:text-teal-300 flex items-center gap-1 transition-colors disabled:opacity-40"
                                >
                                    <Plus className="h-3 w-3" /> Adicionar Todos ({searchResults.length})
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-3">
                            <select
                                value={selectedBrand}
                                onChange={e => setSelectedBrand(e.target.value)}
                                className="md:col-span-5 bg-slate-800/80 border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/20"
                            >
                                <option value="">Todas as marcas</option>
                                {brands.map(brand => (
                                    <option key={brand} value={brand}>{brand}</option>
                                ))}
                            </select>

                            <div className="md:col-span-7 relative">
                                <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Buscar por marca, nome, ref. ou código..."
                                    className="w-full bg-slate-800/80 border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/20"
                                />
                            </div>
                        </div>

                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-400 mb-3 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={onlyPositiveStock}
                                onChange={e => setOnlyPositiveStock(e.target.checked)}
                                className="rounded border-white/20 bg-slate-800 text-teal-500 focus:ring-teal-500/30"
                            />
                            Somente com estoque
                        </label>

                        {searching ? (
                            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                                <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
                                Buscando produtos...
                            </div>
                        ) : !hasSearchFilter ? (
                            <p className="text-[11px] text-slate-500 bg-white/[0.02] border border-dashed border-white/10 rounded-lg px-3 py-4 text-center">
                                Escolha uma marca ou digite pelo menos 2 caracteres para procurar produtos.
                            </p>
                        ) : searchResults.length === 0 ? (
                            <p className="text-[11px] text-slate-500 bg-white/[0.02] border border-white/5 rounded-lg px-3 py-4 text-center">
                                Nenhum produto encontrado para esse filtro.
                            </p>
                        ) : (
                            <div className="space-y-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                                {searchResults.map(prod => {
                                    const alreadyInQueue = queue.some(
                                        q => q.product_id === prod.id && q.variant_id === null
                                    )
                                    const qtyValue = searchQuantities[prod.id] ?? Math.max(1, Math.floor(prod.estoque_atual || 0))
                                    return (
                                        <div
                                            key={prod.id}
                                            className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                                                alreadyInQueue
                                                    ? 'bg-teal-500/5 border-teal-500/20 opacity-70'
                                                    : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04] hover:border-white/10'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-bold text-slate-200 truncate">{prod.nome}</p>
                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px]">
                                                    {prod.marca && (
                                                        <span className="text-teal-300/80 font-semibold">{prod.marca}</span>
                                                    )}
                                                    {!isMissingBarcode(prod.codigo_barras) ? (
                                                        <span className="font-mono text-slate-500">
                                                            {prod.codigo_barras}
                                                        </span>
                                                    ) : (
                                                        <span className="text-[9px] bg-amber-500/10 text-amber-300 border border-amber-500/20 px-1.5 py-0.5 rounded">
                                                            Sem código (gera ao adicionar)
                                                        </span>
                                                    )}
                                                    {prod.referencia && (
                                                        <span className="font-mono text-slate-600">
                                                            Ref: {prod.referencia}
                                                        </span>
                                                    )}
                                                    <span className="text-slate-400">
                                                        R$ {prod.preco_venda.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </span>
                                                    <span className={prod.estoque_atual > 0 ? 'text-emerald-400/80' : 'text-amber-400/80'}>
                                                        Estoque: {prod.estoque_atual}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5 flex-shrink-0">
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={999}
                                                    value={qtyValue}
                                                    disabled={alreadyInQueue || isPending}
                                                    onChange={e => {
                                                        const nextQty = Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1))
                                                        setSearchQuantities(prev => ({ ...prev, [prod.id]: nextQty }))
                                                    }}
                                                    className="w-12 bg-slate-800/80 border border-white/10 rounded px-1.5 py-1 text-[11px] text-white text-center focus:outline-none focus:border-teal-500/50 disabled:opacity-40"
                                                    title="Quantidade de etiquetas"
                                                />
                                                <button
                                                    onClick={() => handleAddSearchProduct(prod)}
                                                    disabled={isPending || alreadyInQueue}
                                                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                                                        alreadyInQueue
                                                            ? 'bg-teal-500/10 text-teal-400 cursor-default'
                                                            : 'bg-teal-500/20 text-teal-400 hover:bg-teal-500/30 border border-teal-500/30'
                                                    }`}
                                                >
                                                    {alreadyInQueue ? (
                                                        <>✓ Na fila</>
                                                    ) : (
                                                        <><Plus className="h-3 w-3" /> Adicionar</>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </section>

                    <div className="border-t border-white/5 pt-4">
                        <div className="flex items-center justify-between mb-4">
                        <button
                            onClick={() => setShowSuggestions(!showSuggestions)}
                            className="flex items-center gap-2 text-sm font-bold text-slate-300 hover:text-white transition-colors"
                        >
                            <Sparkles className="h-4 w-4 text-amber-400" />
                            Sugestões (Entradas recentes)
                            {showSuggestions ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                        {showSuggestions && suggestions.length > 0 && (
                            <button
                                onClick={handleAddAll}
                                disabled={isPending}
                                className="text-[10px] font-bold text-teal-400 hover:text-teal-300 flex items-center gap-1 transition-colors"
                            >
                                <Plus className="h-3 w-3" /> Adicionar Tudo
                            </button>
                        )}
                    </div>

                    {showSuggestions && (
                        suggestions.length === 0 ? (
                            <div className="text-center text-slate-600 py-8">
                                <Package className="h-8 w-8 mx-auto mb-2 opacity-20" />
                                <p className="text-xs">Nenhuma entrada nos últimos 7 dias.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {suggestions.map((sug, i) => {
                                    const alreadyInQueue = queue.some(
                                        q => q.product_id === sug.product_id && q.variant_id === sug.variant_id
                                    )
                                    return (
                                        <div
                                            key={`${sug.product_id}-${sug.variant_id}-${i}`}
                                            className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                                                alreadyInQueue
                                                    ? 'bg-teal-500/5 border-teal-500/20 opacity-60'
                                                    : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04] hover:border-white/10'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-bold text-slate-300 truncate">{sug.product_name}</p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-[9px] text-slate-600">
                                                        {sug.quantity} unid. entrada
                                                    </span>
                                                    {sug.product_barcode && (
                                                        <span className="text-[9px] font-mono text-slate-600">{sug.product_barcode}</span>
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => handleAddSuggestion(sug)}
                                                disabled={isPending || alreadyInQueue}
                                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                                                    alreadyInQueue
                                                        ? 'bg-teal-500/10 text-teal-400 cursor-default'
                                                        : 'bg-teal-500/20 text-teal-400 hover:bg-teal-500/30 border border-teal-500/30'
                                                }`}
                                            >
                                                {alreadyInQueue ? (
                                                    <>✓ Na fila</>
                                                ) : (
                                                    <><ArrowRight className="h-3 w-3" /> Adicionar</>
                                                )}
                                            </button>
                                        </div>
                                    )
                                })}
                            </div>
                        )
                    )}
                    </div>
                </div>
            </div>
        </div>
    )
}
