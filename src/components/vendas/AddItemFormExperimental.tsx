//============================
//📄 ARQUIVO: src/components/vendas/AddItemFormExperimental.tsx
//============================

'use client'

import { useState, useEffect, useRef, KeyboardEvent } from 'react'
import { useFormStatus, useFormState } from 'react-dom'
import {
    addVendaItem,
    createSaleProduct,
    searchProductCatalog,
    type SaveVendaItemResult,
    type ProductSearchResult
} from '@/lib/actions/vendas.actions'
import { Loader2, PlusCircle, Search, Plus } from 'lucide-react'

type AddItemFormProps = {
    allowQuickCreate?: boolean
    saveItem?: typeof addVendaItem
    vendaId: number
    storeId: number
    onItemAdded: () => Promise<void>
    disabled: boolean
    lensSaleUnitMode: boolean
    initialCatalogLens?: CatalogLensPrefill | null
}

export type CatalogLensPrefill = {
    pairOnly?: boolean
    globalOfferId: string
    displayName: string
    originalPrice: number
    laboratorio?: string | null
    versao?: string | null
}

const formatCurrency = (value: number | null | undefined): string => {
    return (value || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })
}

const parseLocaleFloat = (stringNumber: string | null | undefined): number => {
    if (!stringNumber) return 0.0
    const cleaned = stringNumber.replace(/\./g, '').replace(',', '.')
    return parseFloat(cleaned) || 0.0
}

const buildSelectedDescription = (item: ProductSearchResult): string => {
    const descricaoBase = String(item.descricao || '').trim()
    const marcaBase = String(item.marca || '').trim()

    if (!marcaBase) return descricaoBase

    const marcaNormalizada = marcaBase.toLowerCase()
    const descricaoNormalizada = descricaoBase.toLowerCase()
    const marcasGenericas = new Set(['lente', 'armacao', 'armação', 'solar'])

    if (
        marcasGenericas.has(marcaNormalizada) ||
        marcaNormalizada === descricaoNormalizada ||
        descricaoNormalizada.startsWith(`${marcaNormalizada} `)
    ) {
        return descricaoBase
    }

    return `${marcaBase} ${descricaoBase}`
}

function SubmitButton() {
    const { pending } = useFormStatus()
    return (
        <button
            type="submit"
            disabled={pending}
            className="flex items-center justify-center gap-1.5 w-full h-9 bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/50 rounded-lg shadow-lg shadow-blue-900/20 transition-all font-bold uppercase tracking-wide text-xs active:scale-95"
            title="Adicionar Item"
        >
            {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
                <>
                    <PlusCircle className="h-4 w-4" />
                    <span>ADICIONAR</span>
                </>
            )}
        </button>
    )
}

export default function AddItemFormExperimental({
    vendaId,
    storeId,
    onItemAdded,
    disabled,
    lensSaleUnitMode,
    initialCatalogLens = null,
    allowQuickCreate = false,
    saveItem = addVendaItem,
}: AddItemFormProps) {
    const formRef = useRef<HTMLFormElement>(null)
    const dropdownRef = useRef<HTMLDivElement>(null)

    const [itemTipo, setItemTipo] = useState<'Lente' | 'Armacao' | 'Tratamento' | 'Servico' | 'Outro' | 'Solar'>('Lente')
    const [descricao, setDescricao] = useState('')
    const [quantidade, setQuantidade] = useState(1)
    const [unidade, setUnidade] = useState('Unidade')
    const [valorUnitario, setValorUnitario] = useState('0,00')

    const [selectedId, setSelectedId] = useState<number | null>(null)
    const [creating, setCreating] = useState(false)
    const [savingProduct, setSavingProduct] = useState(false)
    const [createError, setCreateError] = useState('')

    const [suggestions, setSuggestions] = useState<ProductSearchResult[]>([])
    const [isDropdownOpen, setIsDropdownOpen] = useState(false)
    const [isSearching, setIsSearching] = useState(false)
    const [isSelected, setIsSelected] = useState(false)
    const [catalogLens, setCatalogLens] = useState<CatalogLensPrefill | null>(initialCatalogLens)
    const appliedInitialCatalogLens = useRef(false)

    // NOVO ESTADO: Validação Visual
    const [validationError, setValidationError] = useState<string | null>(null)

    const initialState: SaveVendaItemResult = { success: false, message: '' }
    const [saveState, dispatchSave] = useFormState(saveItem, initialState)

    const lastStateRef = useRef(initialState);

    useEffect(() => {
        if (!initialCatalogLens || appliedInitialCatalogLens.current) return
        appliedInitialCatalogLens.current = true
        setCatalogLens(initialCatalogLens)
        setItemTipo('Lente')
        setDescricao(initialCatalogLens.displayName)
        setQuantidade(1)
        setUnidade('Par')
        setValorUnitario(formatCurrency(initialCatalogLens.originalPrice))
        setSelectedId(null)
        setIsSelected(false)
        setValidationError(null)
    }, [initialCatalogLens])

    useEffect(() => {
        if (saveState !== lastStateRef.current) {
            if (saveState.success) {
                formRef.current?.reset()
                setItemTipo('Lente')
                setDescricao('')
                setQuantidade(lensSaleUnitMode ? 2 : 1)
                setUnidade(lensSaleUnitMode ? 'Unidade' : 'Par')
                setValorUnitario('0,00')
                setSelectedId(null)
                setIsSelected(false)
                setCatalogLens(null)
                setValidationError(null)
                onItemAdded()
            } else if (saveState.message) {
                setValidationError(saveState.message)
            }
        }
        lastStateRef.current = saveState;
    }, [saveState, onItemAdded, lensSaleUnitMode])

    // LÓGICA DE BUSCA GLOBAL
    useEffect(() => {
        if (isSelected || creating) {
            setIsSearching(false)
            return
        }

        if (descricao.trim().length < 2) {
            setSuggestions([])
            setIsDropdownOpen(false)
            return
        }

        let active = true
        setIsSearching(true)
        const timer = setTimeout(() => {
            searchProductCatalog(descricao, storeId, 'Todos').then(result => {
                if (!active) return
                if (result.success && result.data) {
                    setSuggestions(result.data)
                    setIsDropdownOpen(result.data.length > 0)
                }
                setIsSearching(false)
            })
        }, 300)

        return () => { active = false; clearTimeout(timer) }
    }, [descricao, storeId, isSelected, creating])

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setDescricao(e.target.value)
        setSelectedId(null)
        setIsSelected(false)
        setCatalogLens(null)
        setValidationError(null)
    }

    const handleSuggestionClick = (item: ProductSearchResult) => {
        // Inclui a marca antes do modelo na descrição
        setDescricao(buildSelectedDescription(item))
        setValorUnitario(formatCurrency(item.preco_venda))
        setValidationError(null)
        setCatalogLens(null)

        setItemTipo(item.tipo)

        setSelectedId(item.id)

        if (item.tipo === 'Lente') {
            setQuantidade(lensSaleUnitMode ? 2 : 1)
            setUnidade(lensSaleUnitMode ? 'Unidade' : 'Par')
        } else {
            setQuantidade(1)
            setUnidade('Unidade')
        }

        setIsDropdownOpen(false)
        setSuggestions([])
        setIsSelected(true)
    }

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
        }
    }

    const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const nextType = e.target.value as typeof itemTipo
        setItemTipo(nextType);
        setSelectedId(null);
        setCatalogLens(null)
        if (nextType === 'Lente') {
            setQuantidade(lensSaleUnitMode ? 2 : 1)
            setUnidade(lensSaleUnitMode ? 'Unidade' : 'Par')
        } else {
            setQuantidade(1)
            setUnidade('Unidade')
        }
        setValidationError(null)
    }

    // Lógica para saber se um produto válido do banco foi selecionado
    // 'Outro' e 'Servico' podem não ter ID no banco dependendo da regra de negócio,
    // mas Lente, Armacao, Solar e Tratamento OBRIGATORIAMENTE precisam de ID.
    const isProductSelected = selectedId !== null || (itemTipo === 'Lente' && catalogLens !== null)
        || itemTipo === 'Outro' || itemTipo === 'Servico'
    const isLensUnitSale = lensSaleUnitMode && itemTipo === 'Lente' && catalogLens === null

    // ESTILOS ADAPTADOS PARA DARK MODE (MODAL)
    const labelStyle = 'block text-[10px] font-bold text-slate-400 mb-0.5 uppercase tracking-wider'
    const inputStyle = 'block w-full rounded-md border border-white/10 bg-white/5 shadow-sm text-slate-200 h-9 text-xs px-2 focus:ring-1 focus:ring-blue-500/50 focus:outline-none disabled:bg-white/5 disabled:text-slate-500 placeholder:text-slate-600 transition-all'

    if (creating) return (
        <form className="space-y-4" onSubmit={async event => {
            event.preventDefault()
            if (savingProduct || disabled) return
            const form = new FormData(event.currentTarget)
            setSavingProduct(true)
            setCreateError('')
            try {
                const result = await createSaleProduct(storeId, vendaId, form)
                if ('error' in result) return setCreateError(result.error)
                handleSuggestionClick(result.product)
                setCreating(false)
            } catch {
                setCreateError('Não foi possível confirmar o cadastro. Confira a busca antes de tentar novamente.')
            } finally {
                setSavingProduct(false)
            }
        }}>
            <h3 className="text-sm font-bold text-blue-200">Cadastro rápido</h3>
            <fieldset disabled={savingProduct || disabled} className="grid grid-cols-2 gap-3">
                <label><span className={labelStyle}>Tipo</span>
                    <select name="tipo" defaultValue={itemTipo} className={inputStyle + ' !bg-slate-800'}>
                        <option value="Lente">Lente</option>
                        <option value="Armacao">Armação</option>
                        <option value="Solar">Solar</option>
                        <option value="Tratamento">Tratamento</option>
                        <option value="Servico">Serviço</option>
                        <option value="Outro">Outro</option>
                    </select>
                </label>
                <label><span className={labelStyle}>Nome ou modelo</span>
                    <input name="nome" className={inputStyle} defaultValue={isSelected || catalogLens ? '' : descricao}
                        autoFocus required minLength={2} maxLength={150} />
                </label>
                <label><span className={labelStyle}>Marca</span>
                    <input name="marca" className={inputStyle} maxLength={80} placeholder="Obrigatória em armação e solar" />
                </label>
                <label><span className={labelStyle}>Preço de venda (R$)</span>
                    <input name="preco" className={inputStyle} inputMode="decimal" required placeholder="0,00" />
                </label>
                <label className="col-span-2"><span className={labelStyle}>Código de barras (opcional)</span>
                    <input name="codigo" className={inputStyle} maxLength={80} />
                </label>
            </fieldset>
            <p className="text-xs text-slate-400">O produto fica salvo no catálogo da loja com estoque inicial zero. Confirme a inclusão na venda na próxima tela.</p>
            {createError && <p role="alert" className="text-sm text-red-300">{createError}</p>}
            <div className="flex justify-end gap-3 text-sm">
                <button type="button" className="text-slate-300" disabled={savingProduct} onClick={() => setCreating(false)}>Voltar</button>
                <button type="submit" disabled={savingProduct || disabled} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-50">
                    {savingProduct ? 'Salvando…' : 'Salvar e selecionar'}
                </button>
            </div>
        </form>
    )

    return (
        <div className="bg-transparent p-1 h-full flex flex-col">
            {/* REMOVIDO CABEÇALHO INTERNO POIS O MODAL JÁ TEM */}

            <form ref={formRef} action={(formData) => {
                if (!isProductSelected) {
                    setValidationError('Você precisa selecionar um produto da lista de sugestões.')
                    return
                }
                dispatchSave(formData)
            }} className="space-y-3">
                <input type="hidden" name="venda_id" value={vendaId} />
                <input type="hidden" name="lente_id" value={itemTipo === 'Lente' ? selectedId ?? '' : ''} />
                <input type="hidden" name="armacao_id" value={itemTipo === 'Armacao' || itemTipo === 'Solar' ? selectedId ?? '' : ''} />
                <input type="hidden" name="tratamento_id" value={itemTipo === 'Tratamento' ? selectedId ?? '' : ''} />
                {allowQuickCreate && itemTipo === 'Outro' && <input type="hidden" name="outro_id" value={selectedId ?? ''} />}
                <input
                    type="hidden"
                    name="catalog_offer_snapshot"
                    value={catalogLens ? JSON.stringify(catalogLens) : ''}
                />
                <input type="hidden" name="unidade" value={unidade} />
                <input type="hidden" name="valor_unitario" value={parseLocaleFloat(valorUnitario)} />

                <div className="grid grid-cols-12 gap-3 items-end">

                    {/* 1. Descrição / Busca */}
                    <div className="col-span-12 relative" ref={dropdownRef}>
                        <label className={labelStyle}>Descrição / Busca</label>
                        {allowQuickCreate && (
                            <button type="button" title="Cadastrar produto" aria-label="Cadastrar produto"
                                disabled={disabled}
                                onClick={() => { setIsDropdownOpen(false); setCreateError(''); setCreating(true) }}
                                className="float-right flex h-9 w-9 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50">
                                <Plus className="h-5 w-5" />
                            </button>
                        )}
                        <div className={allowQuickCreate ? 'relative mr-11' : 'relative'}>
                            <input
                                name="descricao"
                                type="text"
                                value={descricao}
                                onChange={handleInputChange}
                                onKeyDown={handleKeyDown}
                                disabled={disabled}
                                placeholder="Digite nome ou código..."
                                className={`${inputStyle} pr-7 font-medium text-sm ${validationError && !isProductSelected ? 'border-red-500/50 ring-1 ring-red-500/50 bg-red-500/5' : ''}`}
                                autoComplete="off"
                                autoFocus
                            />
                            <div className="absolute right-2 top-2.5 text-gray-400">
                                {isSearching ? <Loader2 className="h-4 w-4 animate-spin text-blue-500" /> : <Search className="h-4 w-4" />}
                            </div>
                        </div>
                        {validationError && !isProductSelected && (
                            <div className="absolute -bottom-5 left-1 text-[10px] text-red-400 font-bold tracking-wide">
                                * {validationError}
                            </div>
                        )}

                        {catalogLens && (
                            <p className="mt-1 text-[10px] font-bold text-cyan-300">
                                Lente carregada da tabela: {catalogLens.laboratorio || 'Catálogo global'}
                                {catalogLens.versao ? ` • ${catalogLens.versao}` : ''}
                                {catalogLens.pairOnly && <strong className="block text-amber-300">Venda somente por par. O laboratório não aceita pedidos de meio par.</strong>}
                            </p>
                        )}

                        {isDropdownOpen && suggestions.length > 0 && (
                            <div className="absolute z-50 w-full mt-1 bg-slate-900 rounded-lg shadow-xl max-h-60 overflow-y-auto border border-white/10 ring-1 ring-black ring-opacity-5 animate-in fade-in slide-in-from-top-2 custom-scrollbar">
                                {suggestions.map((item) => (
                                    <div
                                        key={`${item.tipo}-${item.id}`}
                                        onClick={() => handleSuggestionClick(item)}
                                        className="px-3 py-2.5 text-xs text-slate-300 hover:bg-white/10 cursor-pointer border-b border-white/5 last:border-0 group transition-colors"
                                    >
                                        <div className="flex justify-between items-center">
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-bold text-slate-200 group-hover:text-blue-400 text-sm">{item.descricao}</span>
                                                    <span className="text-[9px] bg-white/10 text-slate-400 px-1.5 py-0.5 rounded border border-white/10 uppercase font-bold">{item.tipo}</span>
                                                </div>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    {item.detalhes && <span className="text-[11px] text-slate-500">{item.detalhes}</span>}
                                                    {item.estoque !== undefined && (
                                                        <span className={`text-[10px] font-bold ${item.estoque > 0 ? 'text-emerald-400/80' : 'text-rose-400/80'}`}>
                                                            • Estoque: {item.estoque}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end">
                                                <span className="text-blue-400 font-bold bg-blue-500/10 px-2 py-1 rounded text-xs group-hover:bg-blue-500/20 border border-blue-500/20">
                                                    {formatCurrency(item.preco_venda)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 2. Tipo */}
                    <div className="col-span-4">
                        <label className={labelStyle}>Tipo</label>
                        <div className="relative">
                            <select
                                name="item_tipo"
                                value={itemTipo}
                                onChange={handleTypeChange}
                                disabled={disabled}
                                className={`${inputStyle} font-bold cursor-pointer appearance-none px-2`}
                            >
                                <option value="Lente" className="bg-slate-800">Lente</option>
                                <option value="Armacao" className="bg-slate-800">Armação</option>
                                <option value="Solar" className="bg-slate-800">Solar</option>
                                <option value="Tratamento" className="bg-slate-800">Tratamento</option>
                                <option value="Servico" className="bg-slate-800">Serviço</option>
                                <option value="Outro" className="bg-slate-800">Outro</option>
                            </select>
                        </div>
                    </div>

                    {/* 3. Qtd e Unidade */}
                    <div className="col-span-4">
                        <label className={labelStyle}>Qtd.</label>
                        <div className="flex gap-1">
                            <input
                                name="quantidade"
                                type="number"
                                min="1"
                                value={quantidade}
                                onChange={e => setQuantidade(parseInt(e.target.value) || 1)}
                                disabled={disabled}
                                readOnly={isLensUnitSale}
                                className={`${inputStyle} text-center font-bold w-1/2 px-0.5`}
                            />
                            <select
                                value={unidade}
                                onChange={(e) => setUnidade(e.target.value)}
                                disabled={disabled || isLensUnitSale || catalogLens?.pairOnly === true}
                                className={`${inputStyle} text-[10px] px-0.5 w-1/2 appearance-none text-center bg-white/5 text-slate-300`}
                            >
                                <option value="Unidade" className="bg-slate-800">Un.</option>
                                <option value="Par" className="bg-slate-800">Par</option>
                                {!catalogLens && saveItem === addVendaItem && <option value="Caixa" className="bg-slate-800">Cx.</option>}
                            </select>
                        </div>
                    </div>

                    {/* 4. Valor Unitário */}
                    <div className="col-span-4">
                        <label className={labelStyle}>{isLensUnitSale ? 'Valor do par (R$)' : 'Valor (R$)'}</label>
                        <input
                            type="text"
                            value={valorUnitario}
                            onChange={(e) => setValorUnitario(e.target.value)}
                            disabled={disabled}
                            className={`${inputStyle} text-right font-bold text-blue-400`}
                        />
                    </div>

                </div>

                {isLensUnitSale && (
                    <p className="text-[10px] text-blue-300/80">
                        A venda mostrará 2 unidades físicas, mantendo este valor como preço comercial do par.
                    </p>
                )}

                <div className="pt-2">
                    <SubmitButton />
                </div>
            </form>
        </div>
    )
}
