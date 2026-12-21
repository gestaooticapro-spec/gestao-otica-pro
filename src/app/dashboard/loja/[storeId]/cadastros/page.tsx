'use client';

import { useState, useEffect, useTransition, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Microscope, Search, Plus, Save, Trash2, Loader2, UploadCloud,
  Glasses, Eye, Sparkles, Stethoscope, ShoppingBag, ScanBarcode,
  ArrowRightLeft, Lock, Truck, ChevronRight, Grid3X3, Sun, Printer, ArrowLeft
} from 'lucide-react';
import {
  fetchCatalogItems,
  saveLente, saveArmacao, saveTratamento, saveOftalmo, saveProdutoGeral, saveSupplier,
  deleteCatalogItem,
  fetchCategoriasProdutos,
  changeProductType, // Added
  type CatalogItemResult,
  type CatalogActionResult
} from '@/lib/actions/catalog.actions';
import LegacyLabs from '@/components/laboratorio/LegacyLabs';
import { labDirectory, saveLaboratory } from '@/lib/actions/laboratories.actions';
import type { LabDirectory } from '@/lib/laboratories';
import LensGridEditor from '@/components/cadastros/LensGridEditor';
import MedicoComissaoModal from '@/components/modals/MedicoComissaoModal';
import { toast } from 'sonner';
import { BackgroundToggle, useBackgroundPreference } from '@/components/ui/BackgroundToggle';
import { useStoreModules } from '@/lib/contexts/StoreModulesContext';

// --- CONFIGURAÇÃO DE ESTILO (DESIGN SYSTEM) ---
// --- DESIGN SYSTEM DOCTAS GLASS (Dark Glassmorphism) ---
const labelStyle = "block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider";
const inputStyle = "block w-full rounded-xl border border-white/10 bg-black/20 shadow-sm text-slate-200 h-9 text-xs px-3 focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 font-bold placeholder:font-normal placeholder:text-slate-600 disabled:opacity-50 transition-all outline-none";
const cardStyle = "bg-white/5 p-5 rounded-2xl shadow-lg border border-white/10 backdrop-blur-md mb-3";

type CategoryType = 'laboratorios' | 'solar' | 'receituario' | 'lentes' | 'tratamentos' | 'oftalmologistas' | 'fornecedores' | 'produtos_gerais';
type EditorMode = 'empty' | 'create' | 'edit';

export default function CatalogPage() {
  const params = useParams();
  const storeId = parseInt(params.storeId as string, 10);
  const modules = useStoreModules();

  // --- Estados ---
  const [activeTab, setActiveTab] = useState<CategoryType>('solar'); // Padrão solicitado
  const [directory, setDirectory] = useState<LabDirectory | null>(null);
  const [items, setItems] = useState<CatalogItemResult[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('empty');
  const [search, setSearch] = useState('');
  const [apenasComEstoque, setApenasComEstoque] = useState(false);
  const [listRevision, setListRevision] = useState(0);
  const temEstoque = ['solar', 'receituario', 'lentes', 'produtos_gerais'].includes(activeTab);
  const filtrarEstoque = temEstoque && apenasComEstoque;

  // Controle de fundo com persistencia em localStorage via hook dedicado
  const { preference: bgPreference } = useBackgroundPreference();
  const bgEnabled = bgPreference === 'image';

  const [loadingList, setLoadingList] = useState(false);
  const [isSaving, startTransition] = useTransition();

  // Dados do Formulário (Genérico)
  const [formData, setFormData] = useState<any>({});

  // Sugestões para Autocomplete (Produtos Gerais)
  const [sugestoesCategorias, setSugestoesCategorias] = useState<string[]>([]);

  // --- NOVO: Estado do Modal de Grade ---
  const [showGridModal, setShowGridModal] = useState(false);
  // --- NOVO: Estado do Modal de Comissão Médico ---
  const [showComissaoModal, setShowComissaoModal] = useState(false);
  // --- Estado compartilhado do campo comissão (secreto) ---
  const [showComissao, setShowComissao] = useState(false);
  const [originalStockValue, setOriginalStockValue] = useState<number>(0);
  const catalogFormRef = useRef<HTMLFormElement | null>(null);
  // --- Carregar Lista ---
  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    const timer = setTimeout(async () => {
      try {
        if (activeTab === 'laboratorios') {
          const directory = await labDirectory(storeId, true);
          if (!cancelled) {
            setDirectory(directory);
            setItems(directory.labs.filter(l => l.name.toLowerCase().includes(search.trim().toLowerCase()))
              .map(l => ({id:l.id, title:l.name, subtitle:l.active ? 'Ativo' : 'Desativado', raw:l})));
          }
          return;
        }
        const data = await fetchCatalogItems(storeId, activeTab, search, filtrarEstoque);
        if (!cancelled) setItems(data);
      } catch {
        if (!cancelled) {
          setItems([]);
          if (activeTab === 'laboratorios') {
            setDirectory(null);
            toast.error('Consulte o acesso de gerente ou administrador e a disponibilidade do cadastro.');
          } else toast.error('Não foi possível carregar o catálogo.');
        }
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [storeId, activeTab, search, filtrarEstoque, listRevision]);

  // --- Carregar Categorias ---
  useEffect(() => {
    if (activeTab === 'produtos_gerais') {
      fetchCategoriasProdutos(storeId).then(cats => setSugestoesCategorias(cats));
    }
  }, [storeId, activeTab]);

  // --- Handlers ---
  const handleTabChange = (tab: CategoryType) => {
    setActiveTab(tab);
    setItems([]);
    setDirectory(null);
    setSearch('');
    handleCloseEditor();
  };

  const handleSelect = (item: CatalogItemResult) => {
    setSelectedId(item.id);
    setFormData(item.raw);
    if (activeTab === 'produtos_gerais') {
      setOriginalStockValue(Number(item.raw?.estoque_atual || 0));
    } else if (activeTab === 'solar' || activeTab === 'receituario') {
      setOriginalStockValue(Number(item.raw?.quantidade_estoque || 0));
    } else {
      setOriginalStockValue(0);
    }
    setEditorMode('edit');
  };

  const handleNew = () => {
    setSelectedId(null);
    setFormData({});
    setOriginalStockValue(0);
    setEditorMode('create');
  };

  const handleCloseEditor = () => {
    setSelectedId(null);
    setFormData({});
    setOriginalStockValue(0);
    setEditorMode('empty');
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [field]: value }));
    if (field === 'estoque_atual' || field === 'quantidade_estoque') {
    }
  };

  const getCurrentStockValue = () => {
    if (activeTab === 'produtos_gerais') return Number(formData.estoque_atual || 0);
    if (activeTab === 'solar' || activeTab === 'receituario') return Number(formData.quantidade_estoque || 0);
    return 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editorMode === 'empty') return;
    const isStockEditableTab = activeTab === 'produtos_gerais' || activeTab === 'solar' || activeTab === 'receituario';
    const isEditing = editorMode === 'edit' && !!selectedId;
    const stockChanged = isEditing && isStockEditableTab && getCurrentStockValue() !== originalStockValue;

    const formPayload = new FormData();
    if (selectedId) formPayload.append('id', selectedId.toString());

    Object.keys(formData).forEach(key => {
      if (formData[key] !== null && formData[key] !== undefined) {
        formPayload.append(key, formData[key].toString());
      }
    });

    startTransition(async () => {
      let result: CatalogActionResult;

      switch (activeTab) {
        case 'laboratorios': {
          try {
            const error = await saveLaboratory(storeId, {
              id: selectedId ?? 0, name: formData.name ?? '', active: formData.active !== false,
            });
            result = {success: !error, message: error || 'Laboratório salvo.'};
          } catch {
            result = {success:false, message:'Não foi possível salvar o laboratório. Confira o acesso à loja.'};
          }
          break;
        }
        case 'lentes': result = await saveLente({ success: false, message: '' }, formPayload); break;
        case 'solar':
          formPayload.append('tipo_produto', 'Solar');
          result = await saveArmacao({ success: false, message: '' }, formPayload);
          break;
        case 'receituario':
          formPayload.append('tipo_produto', 'Armacao');
          result = await saveArmacao({ success: false, message: '' }, formPayload);
          break;
        case 'tratamentos': result = await saveTratamento({ success: false, message: '' }, formPayload); break;
        case 'oftalmologistas': result = await saveOftalmo({ success: false, message: '' }, formPayload); break;
        case 'produtos_gerais': result = await saveProdutoGeral({ success: false, message: '' }, formPayload); break;

        // NOVO CASE CONECTADO
        case 'fornecedores': result = await saveSupplier({ success: false, message: '' }, formPayload); break;

        default: result = { success: false, message: 'Erro interno' };
      }

      if (result.success) {
        if (result.generatedCode) {
          alert(`${result.message}\n\nCÓDIGO GERADO: ${result.generatedCode}`);
        } else {
          alert(result.message);
        }

        setListRevision(previous => previous + 1);
        handleCloseEditor();

        if (activeTab === 'produtos_gerais') {
          fetchCategoriasProdutos(storeId).then(setSugestoesCategorias);
        }
      } else {
        if (activeTab !== 'fornecedores') alert(`Erro: ${result.message}`);
      }
    });
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    if (!confirm('Tem certeza que deseja excluir este item?')) return;

    startTransition(async () => {
      // @ts-ignore
      const result = await deleteCatalogItem(selectedId, storeId, activeTab);
      if (result.success) {
        setListRevision(previous => previous + 1);
        handleCloseEditor();
      } else {
        alert(result.message);
      }
    });
  };

  const handleChangeType = async (newType: string) => {
    if (!selectedId || !storeId) return;
    if (!confirm('Deseja realmente mover este produto para outra categoria? Campos específicos podem não ser exibidos na nova categoria.')) return;

    startTransition(async () => {
      const res = await changeProductType(selectedId, storeId, newType as any);

      if (res.success) {
        toast.success(res.message);
        setActiveTab(newType as CategoryType); // Switch to the new tab
        setListRevision(previous => previous + 1);
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="relative min-h-[calc(100vh-64px)] overflow-hidden bg-slate-950">
      {/* Imagem de Fundo Estilizada (Estoque) */}
      <div
        className={`absolute inset-0 z-0 transition-opacity duration-1000 ${bgEnabled ? 'opacity-100' : 'opacity-0'}`}
        style={{
          backgroundImage: 'url("/estoque.jpg")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'grayscale(60%) brightness(0.3) blur(1px)' // Fundo bem escuro e desfocado
        }}
      />

      {/* Overlay Escuro Adicional / Background Fallback */}
      <div className={`absolute inset-0 z-0 ${bgEnabled ? 'bg-black/60' : 'bg-slate-950'}`} />

      {/* Controle de Background (Mesmo padrão da Cobrança/Vendas) */}
      <div className="absolute top-4 right-4 z-50">
        <BackgroundToggle />
      </div>

      <div className="relative z-10 flex h-[calc(100vh-64px)] bg-transparent">

        {/* --- COLUNA ESQUERDA (30%) --- */}
        <div className="w-1/3 flex flex-col border-r border-white/5 bg-slate-900/40 backdrop-blur-xl shadow-sm">

          {/* Header Gradiente */}
          <div className="bg-gradient-to-br from-indigo-900/60 to-blue-900/40 p-4 flex flex-col gap-3 shadow-md z-20 border-b border-white/5 backdrop-blur-md">
            <div className="flex justify-between items-center text-white">
              <h2 className="font-black text-sm flex items-center gap-2 uppercase tracking-wide text-indigo-300">
                <Link
                  href={`/dashboard/loja/${storeId}?menu=gerencia`}
                  className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-slate-400 hover:text-white transition-all active:scale-95"
                  title="Voltar para o Painel"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Link>
                <ScanBarcode className="h-4 w-4" /> Catálogo
              </h2>
              <div className="flex gap-2">
                {activeTab === 'lentes' && modules.globalTables && (
                  <Link
                    href={`/dashboard/loja/${storeId}/cadastros/importar-lentes`}
                    className="bg-white/10 hover:bg-white/20 text-indigo-300 px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 transition-colors border border-white/10"
                    title="Importar Lentes via CSV"
                  >
                    <UploadCloud className="h-3 w-3" /> Importar
                  </Link>
                )}
                <span className="text-[10px] bg-white/10 text-slate-300 px-2 py-1 rounded-full font-medium border border-white/10">
                  {items.length} itens
                </span>
              </div>
            </div>
            <div className="relative">
              <input
                type="text"
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-white/10 bg-black/20 text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 font-bold text-xs shadow-inner"
                placeholder={activeTab === 'oftalmologistas' ? 'Buscar por nome ou CRM...' : 'Buscar item...'}
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
            </div>
            {temEstoque && (
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={apenasComEstoque}
                  onChange={event => setApenasComEstoque(event.target.checked)}
                  className="h-4 w-4 accent-indigo-500"
                />
                Somente produtos com estoque
              </label>
            )}
          </div>

          {/* Lista */}
          <div className="flex-1 overflow-y-auto">
            {loadingList ? (
              <div className="flex justify-center p-6"><Loader2 className="animate-spin text-indigo-400 h-6 w-6" /></div>
            ) : items.length === 0 ? (
              <p className="text-center text-slate-500 text-xs p-6">Nenhum item encontrado.</p>
            ) : (
              items.map(item => (
                <div
                  key={item.id}
                  onClick={() => handleSelect(item)}
                  className={`p-3 border-b border-white/5 cursor-pointer transition-colors flex justify-between items-center group
                      ${selectedId === item.id ? 'bg-indigo-500/10 border-l-4 border-l-indigo-500' : 'hover:bg-white/5 border-l-4 border-l-transparent'}
                  `}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between items-start">
                      <span className={`font-bold text-xs truncate pr-2 ${selectedId === item.id ? 'text-indigo-300' : 'text-slate-300'}`}>{item.title}</span>
                      {item.price !== undefined && (
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 rounded border border-emerald-500/20 whitespace-nowrap">
                          R$ {item.price?.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between items-end mt-1">
                      <span className="text-[10px] text-slate-500 truncate max-w-[150px]">{item.subtitle || '-'}</span>
                      {item.stock !== undefined && (
                        <span className={`text-[9px] font-bold px-1.5 rounded ${item.stock > 0 ? 'bg-white/5 text-slate-400 border border-white/5' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                          Est: {item.stock}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className={`h-3 w-3 ml-2 text-slate-600 group-hover:text-indigo-400 ${selectedId === item.id ? 'text-indigo-400' : ''}`} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* --- COLUNA DIREITA (70%) --- */}
        <div className="flex-1 flex flex-col bg-transparent relative overflow-hidden">

          {/* Abas */}
          <div className="bg-slate-900/30 backdrop-blur-md border-b border-white/5 px-4 pt-3 pr-16 flex flex-wrap gap-x-4 gap-y-1 shadow-sm flex-shrink-0">
            <TabButton
              label="Solar" icon={Sun}
              active={activeTab === 'solar'} onClick={() => handleTabChange('solar')}
            />
            <TabButton
              label="Receituário" icon={Eye}
              active={activeTab === 'receituario'} onClick={() => handleTabChange('receituario')}
            />
            <TabButton
              label="Lentes" icon={Glasses}
              active={activeTab === 'lentes'} onClick={() => handleTabChange('lentes')}
            />
            <TabButton
              label="Tratamentos" icon={Sparkles}
              active={activeTab === 'tratamentos'} onClick={() => handleTabChange('tratamentos')}
            />
            <TabButton
              label="Varejo / Outros" icon={ShoppingBag}
              active={activeTab === 'produtos_gerais'} onClick={() => handleTabChange('produtos_gerais')}
            />
            <TabButton
              label="Fornecedores" icon={Truck}
              active={activeTab === 'fornecedores'} onClick={() => handleTabChange('fornecedores')}
            />
            <TabButton
              label="Laboratórios" icon={Microscope}
              active={activeTab === 'laboratorios'} onClick={() => handleTabChange('laboratorios')}
            />
            <TabButton
              label="Oftalmologistas"  icon={Stethoscope}
              active={activeTab === 'oftalmologistas'} onClick={() => handleTabChange('oftalmologistas')}
            />
          </div>

          {/* Formulário */}
          <form
            id="catalog-form"
            ref={catalogFormRef}
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto p-4 custom-scrollbar"
          >
            <div className="max-w-4xl mx-auto">
              {editorMode === 'empty' ? (
                <div className={`${cardStyle} min-h-[320px] flex items-center justify-center`}>
                  <div className="max-w-md text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10">
                      <ScanBarcode className="h-6 w-6 text-indigo-300" />
                    </div>
                    <h3 className="text-sm font-black uppercase tracking-[0.2em] text-slate-200">
                      Nenhum cadastro aberto
                    </h3>
                    <p className="mt-3 text-sm leading-6 text-slate-400">
                      Selecione um item da lista para editar ou clique em <span className="font-bold text-slate-200">Novo</span> para iniciar um cadastro com o formulário vazio.
                    </p>
                  </div>
                </div>
              ) : (
                <div className={cardStyle}>
                  {activeTab === 'lentes' && (
                    <FormLentes
                      data={formData}
                      onChange={handleInputChange}
                      disabled={isSaving}
                      onOpenGrid={() => setShowGridModal(true)} // Passando a prop
                    />
                  )}
                  {(activeTab === 'solar' || activeTab === 'receituario') && (
                    <FormArmacoes data={formData} onChange={handleInputChange} disabled={isSaving} storeId={storeId} />
                  )}
                  {activeTab === 'produtos_gerais' && (
                    <FormProdutosGerais
                      data={formData}
                      onChange={handleInputChange}
                      disabled={isSaving}
                      sugestoes={sugestoesCategorias}
                      storeId={storeId}
                    />
                  )}
                  {activeTab === 'tratamentos' && (
                    <FormTratamentos data={formData} onChange={handleInputChange} disabled={isSaving} />
                  )}
                  {activeTab === 'oftalmologistas' && (
                    <FormOftalmos data={formData} onChange={handleInputChange} disabled={isSaving} showComissao={showComissao} setShowComissao={setShowComissao} />
                  )}
                  {activeTab === 'laboratorios' && (
                    <fieldset disabled={isSaving} className="space-y-4">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-indigo-200">
                        <Microscope className="h-4 w-4" />{selectedId ? 'Editar laboratório' : 'Novo laboratório'}
                      </h3>
                      <label className="block">
                        <span className={labelStyle}>Nome do laboratório</span>
                        <input required maxLength={100} className={inputStyle} value={formData.name ?? ''}
                          onChange={e => handleInputChange('name', e.target.value)} />
                      </label>
                      <label className="flex items-center gap-2 text-sm font-bold text-slate-200">
                        <input type="checkbox" className="accent-indigo-400" checked={formData.active !== false}
                          onChange={e => handleInputChange('active', e.target.checked)} />
                        Laboratório ativo
                      </label>
                      <p className="text-xs text-slate-400">Ao desativar, o laboratório deixa de receber novas OS. A coluna permanece até sair o último envelope.</p>
                    </fieldset>
                  )}
                  {activeTab === 'fornecedores' && (
                    <FormFornecedores data={formData} onChange={handleInputChange} disabled={isSaving} />
                  )}
                </div>
              )}
              {activeTab === 'laboratorios' && directory?.enabled && editorMode === 'empty' && (
                <LegacyLabs storeId={storeId} labs={directory.labs} />
              )}
            </div>
          </form>

          {/* Rodapé Fixo */}
          <div className="bg-slate-900/60 backdrop-blur-xl border-t border-white/5 p-3 shadow-[0_-5px_20px_rgba(0,0,0,0.2)] flex justify-end gap-2 z-20 shrink-0">
            <button
              type="button"
              disabled={activeTab === 'laboratorios' && !directory}
              onClick={handleNew}
              className="px-4 py-2 text-xs font-bold text-slate-300 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors flex items-center gap-2"
            >
              <Plus className="h-4 w-4" /> Novo
            </button>

            {/* BOTÃO RELATÓRIO COMISSÃO MÉDICOS */}
            {activeTab === 'oftalmologistas' && showComissao && (
              <button
                type="button"
                onClick={() => setShowComissaoModal(true)}
                className="px-4 py-2 text-xs font-bold text-teal-300 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 rounded-lg transition-colors flex items-center gap-2"
                title="Relatório de Comissões Médicas"
              >
                <Printer className="h-4 w-4" /> Comissões
              </button>
            )}

            {/* TIPO DROP: Apenas se não for oftalmo/fornecedor */}
            {selectedId && activeTab !== 'oftalmologistas' && activeTab !== 'laboratorios' && activeTab !== 'fornecedores' && (
              <select
                className="bg-transparent hover:bg-white/5 border border-white/10 text-slate-300 text-[10px] font-bold rounded-lg px-2 py-2 outline-none transition-colors cursor-pointer"
                onChange={(e) => {
                  handleChangeType(e.target.value);
                  e.target.value = ""; // Reset
                }}
                defaultValue=""
              >
                <option value="" disabled className="bg-slate-900 text-slate-500">Mover para...</option>
                <option value="lentes" className="bg-slate-900 text-slate-200">Lente</option>
                <option value="receituario" className="bg-slate-900 text-slate-200">Armação</option>
                <option value="solar" className="bg-slate-900 text-slate-200">Solar</option>
                <option value="produtos_gerais" className="bg-slate-900 text-slate-200">Varejo / Outros</option>
                <option value="tratamentos" className="bg-slate-900 text-slate-200">Tratamento</option>
              </select>
            )}

            {selectedId && activeTab !== 'laboratorios' && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-bold text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-lg transition-colors flex items-center gap-2"
              >
                <Trash2 className="h-4 w-4" /> Excluir
              </button>
            )}

            {editorMode !== 'empty' && (
              <button
                type="submit"
                form="catalog-form"
                disabled={isSaving}
                className="px-6 py-2 text-xs font-bold text-emerald-100 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 rounded-lg shadow-md backdrop-blur-md transition-transform active:scale-95 flex items-center gap-2"
              >
                {isSaving ? <Loader2 className="animate-spin h-4 w-4" /> : <Save className="h-4 w-4" />}
                SALVAR
              </button>
            )}
          </div>

        </div>

        {/* --- MODAL DE GRADE --- */}
        {selectedId && (
          <LensGridEditor
            isOpen={showGridModal}
            onClose={() => setShowGridModal(false)}
            productId={selectedId}
            storeId={storeId}
            productName={formData.nome_lente || 'Lente'}
          />
        )}

        {/* --- MODAL DE COMISSÃO MÉDICOS --- */}
        <MedicoComissaoModal
          isOpen={showComissaoModal}
          onClose={() => setShowComissaoModal(false)}
          storeId={storeId}
        />

      </div>
    </div>
  );
}

// --- Componentes Auxiliares ---

function TabButton({ label, icon: Icon, active, onClick }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 pb-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${active
        ? 'text-indigo-400 border-indigo-400'
        : 'text-slate-500 border-transparent hover:text-slate-300'
        }`}
    >
      <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : 'text-slate-500'}`} /> {label}
    </button>
  );
}

// --- CAMPO DE ESTOQUE INTELIGENTE (ATUALIZADO PARA REDIRECIONAR) ---
function EstoqueInput({ value, onChange, disabled, isEditing, storeId, productId, productName, allowDirectEdit = false }: any) {
  if (!isEditing || allowDirectEdit) {
    // Modo Criação: Permite digitar
    return (
      <input
        type="number"
        value={value || 0}
        onChange={onChange}
        className={inputStyle}
        disabled={disabled}
      />
    );
  }

  // Modo Edição: Botão de Redirecionamento
  return (
    <div className="relative">
      <input
        type="number"
        value={value || 0}
        onChange={onChange}
        className={inputStyle}
        disabled={true}
      />

      <div className="absolute top-0 right-0 h-full flex items-center pr-1">
        <Link
          href={`/dashboard/loja/${storeId}/estoque/movimentacoes?productId=${productId}&busca=${encodeURIComponent(productName || '')}`}
          title="Gerenciar Estoque (Entradas/Saídas)"
          className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 px-3 py-1 rounded-md transition-colors text-[10px] font-bold flex items-center gap-1 shadow-sm border border-amber-500/20"
        >
          <ArrowRightLeft className="h-3 w-3" /> Gerenciar
        </Link>
      </div>
    </div>
  );
}

// --- FORMULÁRIOS ESPECÍFICOS ---

function FormProdutosGerais({ data, onChange, disabled, sugestoes, storeId }: any) {
  const isEditing = !!data.id;
  return (
    <div className="grid grid-cols-12 gap-3 gap-y-4">
      <div className="col-span-6">
        <label className={labelStyle}>Categoria *</label>
        <input type="text" required list="sugestoes-cat" value={data.categoria || ''} onChange={e => onChange('categoria', e.target.value)} className={inputStyle} disabled={disabled} placeholder="Ex: Relógio, Acessório..." />
        <datalist id="sugestoes-cat">{sugestoes?.map((s: string) => <option key={s} value={s} />)}</datalist>
      </div>
      <div className="col-span-6">
        <label className={labelStyle}>Código de Barras</label>
        <input type="text" value={data.codigo_barras || ''} onChange={e => onChange('codigo_barras', e.target.value)} className={`${inputStyle} bg-indigo-500/10 border-indigo-500/20 text-indigo-300`} disabled={disabled} placeholder="Vazio = Automático" />
      </div>
      <div className="col-span-8">
        <label className={labelStyle}>Descrição do Produto *</label>
        <input type="text" required value={data.descricao || ''} onChange={e => onChange('descricao', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>Marca</label>
        <input type="text" value={data.marca || ''} onChange={e => onChange('marca', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>

      <div className="col-span-12 border-t border-slate-100 my-1"></div>

      <div className="col-span-3">
        <label className={labelStyle}>Preço Custo (R$)</label>
        <input type="number" step="0.01" value={data.preco_custo || ''} onChange={e => onChange('preco_custo', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-3">
        <label className={`${labelStyle} text-emerald-400`}>Preço Venda (R$) *</label>
        <input type="number" step="0.01" value={data.preco_venda || ''} onChange={e => onChange('preco_venda', e.target.value)} className={`${inputStyle} border-emerald-500/30 bg-emerald-900/20 text-emerald-300`} disabled={disabled} />
      </div>
      <div className="col-span-3">
        <label className={labelStyle}>Estoque Atual</label>
        <EstoqueInput
          value={data.estoque_atual}
          onChange={(e: any) => onChange('estoque_atual', e.target.value)}
          disabled={disabled}
          isEditing={isEditing}
          storeId={storeId}
          productId={data.id}
          productName={data.descricao}
          allowDirectEdit
        />
      </div>
      <div className="col-span-3">
        <label className={labelStyle}>Estoque Mínimo</label>
        <input type="number" value={data.estoque_minimo || 1} onChange={e => onChange('estoque_minimo', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
    </div>
  );
}

function FormArmacoes({ data, onChange, disabled, storeId }: any) {
  const isEditing = !!data.id;

  return (
    <div className="grid grid-cols-12 gap-3 gap-y-4">
      <div className="col-span-12 bg-indigo-500/10 p-3 rounded-xl border border-indigo-500/20 flex items-center gap-4">
        <div className="flex-1">
          <label className={`${labelStyle} text-indigo-300`}>Código de Barras (EAN)</label>
          <div className="flex gap-2 items-center">
            <ScanBarcode className="h-4 w-4 text-indigo-400" />
            <input type="text" value={data.codigo_barras || ''} onChange={e => onChange('codigo_barras', e.target.value)} className={`${inputStyle} border-indigo-500/20 text-indigo-200 bg-indigo-500/5`} disabled={disabled} placeholder="Vazio = Gerar Automático" />
          </div>
        </div>
      </div>
      <div className="col-span-6">
        <label className={labelStyle}>Marca *</label>
        <input type="text" required value={data.marca || ''} onChange={e => onChange('marca', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-6">
        <label className={labelStyle}>Modelo</label>
        <input type="text" value={data.modelo || ''} onChange={e => onChange('modelo', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>Referência</label>
        <input type="text" value={data.referencia || ''} onChange={e => onChange('referencia', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>Cor</label>
        <input type="text" value={data.cor || ''} onChange={e => onChange('cor', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>Estoque Atual</label>
        <EstoqueInput
          value={data.quantidade_estoque}
          onChange={(e: any) => onChange('quantidade_estoque', e.target.value)}
          disabled={disabled}
          isEditing={isEditing}
          storeId={storeId}
          productId={data.id}
          productName={`${data.marca || ''} ${data.modelo || ''}`.trim()}
          allowDirectEdit
        />
      </div>

      <div className="col-span-12 border-t border-white/5 my-1 pt-2">
        <p className="text-[9px] font-bold text-slate-500 uppercase mb-2">Medidas Técnicas</p>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelStyle}>Aro</label>
            <input type="text" value={data.tamanho_aro || ''} onChange={e => onChange('tamanho_aro', e.target.value)} className={inputStyle} disabled={disabled} />
          </div>
          <div>
            <label className={labelStyle}>Ponte</label>
            <input type="text" value={data.tamanho_ponte || ''} onChange={e => onChange('tamanho_ponte', e.target.value)} className={inputStyle} disabled={disabled} />
          </div>
          <div>
            <label className={labelStyle}>Haste</label>
            <input type="text" value={data.tamanho_haste || ''} onChange={e => onChange('tamanho_haste', e.target.value)} className={inputStyle} disabled={disabled} />
          </div>
        </div>
      </div>

      <div className="col-span-12 border-t border-white/5 my-1"></div>
      <div className="col-span-6">
        <label className={labelStyle}>Preço de Custo (R$)</label>
        <input type="number" step="0.01" value={data.preco_custo || ''} onChange={e => onChange('preco_custo', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-6">
      <label className={`${labelStyle} text-emerald-400`}>Preço de Venda (R$)</label>
      <input type="number" step="0.01" value={data.preco_venda || ''} onChange={e => onChange('preco_venda', e.target.value)} className={`${inputStyle} border-emerald-500/30 bg-emerald-900/20 text-emerald-300`} disabled={disabled} />
      </div>
    </div>
  );
}

function FormLentes({ data, onChange, disabled, onOpenGrid }: any) {
  const isEditing = !!data.id;

  return (
    <div className="grid grid-cols-2 gap-3 gap-y-4">
      <div className="col-span-2">
        <label className={labelStyle}>Nome da Lente *</label>
        <input type="text" required value={data.nome_lente || ''} onChange={e => onChange('nome_lente', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div>
        <label className={labelStyle}>Marca / Fabricante</label>
        <input type="text" value={data.marca || ''} onChange={e => onChange('marca', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div>
        <label className={labelStyle}>Material</label>
        <input type="text" value={data.material || ''} onChange={e => onChange('material', e.target.value)} className={inputStyle} disabled={disabled} placeholder="Ex: Policarbonato" />
      </div>
      <div>
        <label className={labelStyle}>Tipo / Desenho</label>
        <input type="text" value={data.tipo || ''} onChange={e => onChange('tipo', e.target.value)} className={inputStyle} disabled={disabled} placeholder="Ex: Multifocal" />
      </div>
      <div>
        <label className={labelStyle}>Índice de Refração</label>
        <input type="text" value={data.indice_refracao || ''} onChange={e => onChange('indice_refracao', e.target.value)} className={inputStyle} disabled={disabled} placeholder="Ex: 1.59" />
      </div>

      {/* BOTÃO DE GRADE (SÓ APARECE SE ESTIVER EDITANDO) */}
      {isEditing && (
        <div className="col-span-2 bg-indigo-500/10 p-3 rounded-xl border border-indigo-500/20 flex justify-between items-center">
          <div>
            <p className="text-xs font-bold text-indigo-300">Grade de Dioptrias</p>
            <p className="text-[10px] text-indigo-400/70">Gerencie o estoque por grau (Esférico x Cilíndrico)</p>
          </div>
          <button
            type="button"
            onClick={onOpenGrid}
            className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 text-[10px] font-bold rounded-lg shadow-sm flex items-center gap-1 border border-indigo-500/30"
          >
            <Grid3X3 className="h-3 w-3" /> GERENCIAR GRADE
          </button>
        </div>
      )}

      <div className="border-t border-white/5 col-span-2 my-1"></div>
      <div>
        <label className={labelStyle}>Preço de Custo (R$)</label>
        <input type="number" step="0.01" value={data.preco_custo || ''} onChange={e => onChange('preco_custo', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div>
      <label className={`${labelStyle} text-emerald-400`}>Preço de Venda (R$)</label>
      <input type="number" step="0.01" value={data.preco_venda || ''} onChange={e => onChange('preco_venda', e.target.value)} className={`${inputStyle} border-emerald-500/30 bg-emerald-900/20 text-emerald-300`} disabled={disabled} />
      </div>
    </div>
  );
}

function FormTratamentos({ data, onChange, disabled }: any) {
  return (
    <div className="grid grid-cols-1 gap-4">
      <div>
        <label className={labelStyle}>Nome do Tratamento *</label>
        <input type="text" required value={data.nome_tratamento || ''} onChange={e => onChange('nome_tratamento', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div>
        <label className={labelStyle}>Descrição / Detalhes</label>
        <textarea rows={3} value={data.descricao || ''} onChange={e => onChange('descricao', e.target.value)} className="block w-full rounded-xl border border-white/10 bg-black/20 shadow-sm text-slate-200 text-xs p-3 resize-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 font-bold outline-none" disabled={disabled} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelStyle}>Custo Adicional (R$)</label>
          <input type="number" step="0.01" value={data.preco_custo_adicional || ''} onChange={e => onChange('preco_custo_adicional', e.target.value)} className={inputStyle} disabled={disabled} />
        </div>
        <div>
          <label className={`${labelStyle} text-emerald-400`}>Venda Adicional (R$)</label>
          <input type="number" step="0.01" value={data.preco_venda_adicional || ''} onChange={e => onChange('preco_venda_adicional', e.target.value)} className={`${inputStyle} border-emerald-500/30 bg-emerald-900/20 text-emerald-300`} disabled={disabled} />
        </div>
      </div>
    </div>
  );
}

function FormOftalmos({ data, onChange, disabled, showComissao, setShowComissao }: any) {


  return (
    <div className="grid grid-cols-12 gap-3 gap-y-4">
      <div className="col-span-8">
        <label className={`${labelStyle} flex items-center gap-2`}>
          <span>Nome do Médico *</span>
          <button
            type="button"
            onClick={() => setShowComissao(!showComissao)}
            className="opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity outline-none"
            title="Setup"
          >
            <Lock className="w-3 h-3 text-slate-500" />
          </button>
        </label>
        <input type="text" required value={data.nome_completo || ''} onChange={e => onChange('nome_completo', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>CRM</label>
        <input type="text" value={data.crm || ''} onChange={e => onChange('crm', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-6">
        <label className={labelStyle}>Telefone</label>
        <input type="text" value={data.telefone || ''} onChange={e => onChange('telefone', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-6">
        <label className={labelStyle}>E-mail</label>
        <input type="email" value={data.email || ''} onChange={e => onChange('email', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className={showComissao ? "col-span-8" : "col-span-12"}>
        <label className={labelStyle}>Clínica / Local de Atendimento</label>
        <input type="text" value={data.clinica || ''} onChange={e => onChange('clinica', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>

      {showComissao && (
        <div className="col-span-4 animate-in fade-in slide-in-from-top-2">
          <label className={`${labelStyle} text-amber-500/70`}>Comissão (%)</label>
          <div className="relative">
            <input type="number" step="0.01" value={data.comissao || ''} onChange={e => onChange('comissao', e.target.value)} className={`${inputStyle} border-amber-500/30 text-amber-400 focus:ring-amber-500/50 pr-8`} disabled={disabled} placeholder="0.00" />
            <span className="absolute right-3 top-2 text-xs font-bold text-amber-500/50">%</span>
          </div>
        </div>
      )}
    </div>
  );
}

function FormFornecedores({ data, onChange, disabled }: any) {
  return (
    <div className="grid grid-cols-12 gap-3 gap-y-4">
      <div className="col-span-6">
        <label className={labelStyle}>Nome Fantasia *</label>
        <input type="text" required value={data.nome_fantasia || ''} onChange={e => onChange('nome_fantasia', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-6">
        <label className={labelStyle}>Razão Social</label>
        <input type="text" value={data.razao_social || ''} onChange={e => onChange('razao_social', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>

      {/* LINHA TRIPLA: CNPJ | IE | TELEFONE */}
      <div className="col-span-4">
        <label className={labelStyle}>CNPJ</label>
        <input type="text" value={data.cnpj || ''} onChange={e => onChange('cnpj', e.target.value)} className={inputStyle} disabled={disabled} placeholder="00.000.000/0000-00" />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>Inscrição Estadual</label>
        <input type="text" value={data.inscricao_estadual || ''} onChange={e => onChange('inscricao_estadual', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>Telefone / Contato</label>
        <input type="text" value={data.telefone || ''} onChange={e => onChange('telefone', e.target.value)} className={inputStyle} disabled={disabled} placeholder="(00) 0000-0000" />
      </div>

      <div className="col-span-8">
        <label className={labelStyle}>Cidade</label>
        <input type="text" value={data.cidade || ''} onChange={e => onChange('cidade', e.target.value)} className={inputStyle} disabled={disabled} />
      </div>
      <div className="col-span-4">
        <label className={labelStyle}>UF</label>
        <input type="text" value={data.uf || ''} onChange={e => onChange('uf', e.target.value)} className={inputStyle} disabled={disabled} maxLength={2} />
      </div>
    </div>
  );
}
