'use client';

import LabSettings from '@/components/laboratorio/LabSettings'
import { useState, useEffect, useId, useRef, useTransition } from 'react';
import {
    Users, Plus, Save, Power, Loader2, Lock, User, KeyRound, Eye, EyeOff, Mail,
    ShieldCheck, Briefcase, Wrench, BadgeCheck, Percent, CheckCircle2,
    Store, MapPin, Phone, QrCode, ArrowLeft, AlertCircle, Sparkles, FileText, Wallet, HeartHandshake, Zap, Printer, UploadCloud,
    MessageCircle, Clock, CalendarDays, Files, ReceiptText, ClipboardList, Glasses, Hash
} from 'lucide-react';
import { getEmployees, saveEmployee, blockEmployee } from '@/lib/actions/employee.actions';
import { getStoreProfile, updateStoreProfile, updateStoreSettings, uploadStoreLogo } from '@/lib/actions/store.actions';
import { Database } from '@/lib/database.types';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useBackgroundPreference, BackgroundToggle } from '@/components/ui/BackgroundToggle';
import dynamic from 'next/dynamic';
import { StoreSettings as SharedStoreSettings, getStoreModules } from '@/lib/store-modules';
import { getTenantFeatureSettingsForStore, updateTenantFeatureSettingsForStore } from '@/lib/actions/tenant-features.actions';
import { type TenantFeatureSettings } from '@/lib/tenant-features';
import { getStoreLogoPublicUrl } from '@/lib/store-logo';
import { isSicrediPilotStoreCnpj } from '@/lib/pix/sicredi-availability';
import {
    getStoreAccessAccounts,
    updateStoreAccessPassword,
    type StoreAccessAccount
} from '@/lib/actions/password.actions';

const AiSuggestionConfigPanel = dynamic(() => import('@/components/config/AiSuggestionConfigPanel'), {
    loading: () => <div className="p-6 text-center"><Loader2 className="animate-spin h-6 w-6 text-cyan-400 mx-auto" /></div>,
    ssr: false,
});

const WhatsAppChannelPanel = dynamic(() => import('@/components/config/WhatsAppChannelPanel'), {
    loading: () => <div className="p-6 text-center"><Loader2 className="animate-spin h-6 w-6 text-emerald-400 mx-auto" /></div>,
    ssr: false,
});

const StoreHoursPanel = dynamic(() => import('@/components/config/StoreHoursPanel'), {
    loading: () => <div className="p-6 text-center"><Loader2 className="animate-spin h-6 w-6 text-amber-400 mx-auto" /></div>,
    ssr: false,
});

type Employee = Database['public']['Tables']['employees']['Row'];
type EmployeeRole = NonNullable<Employee['role']>;
type StoreFeatureSettings = SharedStoreSettings;
type StoreFeatureSettingKey = keyof StoreFeatureSettings;
type StoreData = {
    id: number;
    name: string;
    razao_social: string | null;
    cnpj: string | null;
    inscricao_estadual: string | null;
    whatsapp: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    cep: string | null;
    street: string | null;
    number: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    pix_key?: string | null;
    pix_city?: string | null;
    csc_homologacao?: string | null;
    csc_id_homologacao?: string | null;
    csc_producao?: string | null;
    csc_id_producao?: string | null;
    nfce_serie?: number | null;
    nfe_serie?: number | null;
    codigo_municipio_ibge?: string | null;
    regime_tributario?: string | null;
    contador_email?: string | null;
    certificate_thumbprint?: string | null;
    certificate_valid_until?: string | null;
    settings: StoreFeatureSettings | null;
};

type ViaCepResponse = {
    logradouro?: string;
    bairro?: string;
    localidade?: string;
    uf?: string;
    ibge?: string;
    erro?: boolean;
};

// ═══════════════════════════════════════════════
// 🎨 DESIGN SYSTEM: Dark Glassmorphism + Indigo
// ═══════════════════════════════════════════════
const labelStyle = "block text-[10px] font-black text-slate-400 uppercase mb-1 tracking-[0.2em]";
const inputStyle = "block w-full rounded-lg border border-white/10 bg-black/20 shadow-inner text-slate-200 h-9 text-sm px-3 focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 font-bold placeholder:font-normal placeholder:text-slate-500 disabled:bg-black/10 disabled:text-slate-500 transition-all outline-none backdrop-blur-sm";
const cardStyle = "bg-white/5 backdrop-blur-xl border border-white/10 p-5 rounded-xl shadow-xl mb-4 relative overflow-hidden";
const helpTextStyle = "text-[9px] mt-1";
const EMPTY_EMPLOYEE_FORM = {
    full_name: '',
    pin: '',
    role: 'vendedor' as 'vendedor' | 'gerente' | 'tecnico',
    comm_rate_guaranteed: 0,
    commission_on_collection: false,
    comm_rate_store_credit: 0,
    comm_rate_store_total: 0,
    comm_rate_received: 0,
    comm_rate_profit: 0
};

// --- SUB-COMPONENTE: FORMULÁRIO DA LOJA ---
function StoreDataForm({ storeId }: { storeId: number }) {
    const router = useRouter()
    const [data, setData] = useState<StoreData | null>(null)
    const [loading, setLoading] = useState(true)
    const [isSaving, startTransition] = useTransition()
    const [cep, setCep] = useState('')
    const [street, setStreet] = useState('')
    const [neighborhood, setNeighborhood] = useState('')
    const [city, setCity] = useState('')
    const [stateUf, setStateUf] = useState('')
    const [codigoMunicipioIbge, setCodigoMunicipioIbge] = useState('')
    const [isCepLoading, setIsCepLoading] = useState(false)
    const [cepMessage, setCepMessage] = useState<string | null>(null)
    const [logoFile, setLogoFile] = useState<File | null>(null)
    const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null)
    const [isLogoSaving, startLogoTransition] = useTransition()
    const certFileInputRef = useRef<HTMLInputElement | null>(null)
    const certPasswordInputRef = useRef<HTMLInputElement | null>(null)

    const maskCep = (value: string) => {
        const digits = value.replace(/\D/g, '').slice(0, 8)
        if (digits.length <= 5) return digits
        return `${digits.slice(0, 5)}-${digits.slice(5)}`
    }

    useEffect(() => {
        getStoreProfile(storeId).then(res => {
            setData(res as StoreData | null)
            setLoading(false)
        })
    }, [storeId])

    useEffect(() => {
        if (!data) return
        setCep(maskCep(data.cep ?? ''))
        setStreet(data.street ?? '')
        setNeighborhood(data.neighborhood ?? '')
        setCity(data.city ?? '')
        setStateUf((data.state ?? '').toUpperCase())
        setCodigoMunicipioIbge(data.codigo_municipio_ibge ?? '')
        setLogoPreviewUrl(getStoreLogoPublicUrl(data.settings?.logo))
    }, [data])

    useEffect(() => {
        if (!logoFile) return
        const objectUrl = URL.createObjectURL(logoFile)
        setLogoPreviewUrl(objectUrl)
        return () => URL.revokeObjectURL(objectUrl)
    }, [logoFile])

    const handleLogoUpload = () => {
        if (!logoFile) return
        startLogoTransition(async () => {
            const logoData = new FormData()
            logoData.set('logo', logoFile)
            const result = await uploadStoreLogo(storeId, logoData)
            if (!result.success) {
                alert(`Erro: ${result.message}`)
                return
            }
            setData(current => current
                ? { ...current, settings: { ...(current.settings || {}), logo: result.logoPath } }
                : current)
            setLogoFile(null)
            setLogoPreviewUrl(result.logoUrl || null)
            router.refresh()
            alert(result.message)
        })
    }

    const handleCepChange = (value: string) => {
        setCep(maskCep(value))
        setCodigoMunicipioIbge('')
        setCepMessage(null)
    }

    const resolveCepData = async (rawCep: string) => {
        const cleanCep = rawCep.replace(/\D/g, '')
        if (cleanCep.length !== 8) {
            setCepMessage('Informe um CEP com 8 digitos.')
            return null
        }

        setIsCepLoading(true)
        setCepMessage(null)

        try {
            const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`)
            if (!response.ok) throw new Error('Falha ao consultar CEP.')

            const result = await response.json() as ViaCepResponse
            if (result.erro) {
                setCepMessage('CEP nao encontrado.')
                return null
            }

            const resolved = {
                cep: maskCep(cleanCep),
                street: result.logradouro ?? '',
                neighborhood: result.bairro ?? '',
                city: result.localidade ?? '',
                stateUf: (result.uf ?? '').toUpperCase(),
                codigoMunicipioIbge: result.ibge ?? '',
            }

            setCepMessage(result.ibge ? 'Endereco e codigo IBGE preenchidos automaticamente.' : 'Endereco encontrado, mas o IBGE nao veio na consulta.')
            return resolved
        } catch (error) {
            console.error('Erro ao consultar CEP da loja:', error)
            setCepMessage('Nao foi possivel consultar o CEP.')
            return null
        } finally {
            setIsCepLoading(false)
        }
    }

    const applyResolvedCepData = (resolved: NonNullable<Awaited<ReturnType<typeof resolveCepData>>>) => {
        setStreet(resolved.street)
        setNeighborhood(resolved.neighborhood)
        setCity(resolved.city)
        setStateUf(resolved.stateUf)
        setCodigoMunicipioIbge(resolved.codigoMunicipioIbge)
        setCep(resolved.cep)
    }

    const handleCepLookup = async () => {
        const resolved = await resolveCepData(cep)
        if (!resolved) return
        applyResolvedCepData(resolved)
    }

    const handleSave = (formData: FormData) => {
        startTransition(async () => {
            let nextCep = cep
            let nextStreet = street
            let nextNeighborhood = neighborhood
            let nextCity = city
            let nextStateUf = stateUf
            let nextCodigoMunicipioIbge = codigoMunicipioIbge

            if (cep.replace(/\D/g, '').length === 8 && (!codigoMunicipioIbge || !city || !stateUf)) {
                const resolved = await resolveCepData(cep)
                if (!resolved?.codigoMunicipioIbge) return

                applyResolvedCepData(resolved)
                nextCep = resolved.cep
                nextStreet = resolved.street
                nextNeighborhood = resolved.neighborhood
                nextCity = resolved.city
                nextStateUf = resolved.stateUf
                nextCodigoMunicipioIbge = resolved.codigoMunicipioIbge
            }

            formData.set('cep', nextCep.replace(/\D/g, ''))
            formData.set('street', nextStreet)
            formData.set('neighborhood', nextNeighborhood)
            formData.set('city', nextCity)
            formData.set('state', nextStateUf)
            formData.set('codigo_municipio_ibge', nextCodigoMunicipioIbge)
            const res = await updateStoreProfile(null, formData)
            if (res.success) {
                const refreshed = await getStoreProfile(storeId)
                if (refreshed) {
                    setData(refreshed as StoreData)
                }
                if (certFileInputRef.current) certFileInputRef.current.value = ''
                if (certPasswordInputRef.current) certPasswordInputRef.current.value = ''
                router.refresh()
                alert(res.message)
            } else {
                alert("Erro: " + res.message)
            }
        })
    }

    if (loading) return <div className="p-10 text-center"><Loader2 className="animate-spin h-8 w-8 text-indigo-400 mx-auto" /></div>
    if (!data) return <div className="p-10 text-center text-sm font-bold text-red-300">Não foi possível carregar os dados da loja.</div>

    /*
    const modules = [
        {
            key: 'module_fiscal_enabled',
            title: 'Módulo Fiscal',
            description: 'Controla emissão de notas, painel fiscal e fechamento mensal da NFC-e.',
            icon: FileText,
            accent: 'text-rose-300',
            iconBg: 'bg-rose-500/15 border-rose-400/20',
        },
        {
            key: 'module_installments_enabled',
            title: 'Módulo de Parcelamento',
            description: 'Liga ou desliga baixa de parcelas, cobrança e relatórios do crediário/carnês.',
            icon: Wallet,
            accent: 'text-amber-300',
            iconBg: 'bg-amber-500/15 border-amber-400/20',
        },
        {
            key: 'module_post_sales_enabled',
            title: 'Módulo de Pós-venda',
            description: 'Habilita o fluxo de acompanhamento e os relatórios de pós-venda.',
            icon: HeartHandshake,
            accent: 'text-pink-300',
            iconBg: 'bg-pink-500/15 border-pink-400/20',
        },
        {
            key: 'pre_sale_analysis_enabled',
            title: 'Módulo de Avaliação',
            description: 'Mantém a tela de Avaliação disponível no atendimento e na análise pré-venda.',
            icon: Sparkles,
            accent: 'text-cyan-300',
            iconBg: 'bg-cyan-500/15 border-cyan-400/20',
        },
        {
            key: 'module_quick_sale_enabled',
            title: 'Módulo de Venda Rápida',
            description: 'Mostra ou esconde o fluxo de PDV Express para vendas de balcão.',
            icon: Zap,
            accent: 'text-violet-300',
            iconBg: 'bg-violet-500/15 border-violet-400/20',
        },
        {
            key: 'module_labels_enabled',
            title: 'Módulo de Etiquetas',
            description: 'Controla a geração e impressão de etiquetas dentro do estoque.',
            icon: Printer,
            accent: 'text-teal-300',
            iconBg: 'bg-teal-500/15 border-teal-400/20',
        },
    ] as const
    */

    return (
        <form action={handleSave} className="max-w-4xl mx-auto space-y-6 animate-in fade-in">
            <input type="hidden" name="id" value={storeId} />

            {/* IDENTIDADE & FISCAL */}
            <div className={cardStyle}>
                <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
                <h3 className="text-sm font-bold text-indigo-300 mb-4 flex items-center gap-2 border-b border-white/10 pb-2">
                    <Store className="h-4 w-4 text-indigo-400" /> Identidade & Fiscal
                </h3>
                <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2 flex flex-col gap-4 rounded-xl border border-white/10 bg-black/20 p-4 md:flex-row md:items-center">
                        <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950/60">
                            {logoPreviewUrl ? (
                                <img src={logoPreviewUrl} alt={`Logo ${data.name}`} className="h-full w-full object-contain p-2" />
                            ) : (
                                <Store className="h-9 w-9 text-slate-600" />
                            )}
                        </div>
                        <div className="flex-1">
                            <label className={labelStyle}>Logo da loja</label>
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={event => setLogoFile(event.target.files?.[0] || null)}
                                className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-500/20 file:px-3 file:py-2 file:font-bold file:text-indigo-200 hover:file:bg-indigo-500/30"
                            />
                            <p className="mt-2 text-[10px] text-slate-500">PNG, JPG ou WebP, com no máximo 5 MB.</p>
                            <button
                                type="button"
                                onClick={handleLogoUpload}
                                disabled={!logoFile || isLogoSaving}
                                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-black text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {isLogoSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                                SALVAR LOGO
                            </button>
                        </div>
                    </div>
                    <div className="col-span-2 md:col-span-1">
                        <label className={labelStyle}>Nome Fantasia (Marca)</label>
                        <input name="name" defaultValue={data.name ?? ''} className={inputStyle} required />
                    </div>
                    <div className="col-span-2 md:col-span-1">
                        <label className={labelStyle}>Razão Social</label>
                        <input name="razao_social" defaultValue={data.razao_social ?? ''} className={inputStyle} />
                    </div>
                    <div>
                        <label className={labelStyle}>CNPJ</label>
                        <input name="cnpj" defaultValue={data.cnpj ?? ''} className={inputStyle} placeholder="00.000.000/0000-00" />
                    </div>
                    <div>
                        <label className={labelStyle}>Inscrição Estadual</label>
                        <input name="inscricao_estadual" defaultValue={data.inscricao_estadual ?? ''} className={inputStyle} />
                    </div>
                </div>
            </div>

            {/* CONTATO */}
            <div className={cardStyle}>
                <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500"></div>
                <h3 className="text-sm font-bold text-emerald-300 mb-4 flex items-center gap-2 border-b border-white/10 pb-2">
                    <Phone className="h-4 w-4 text-emerald-400" /> Contato
                </h3>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelStyle}>WhatsApp da Loja (Link Rastreio)</label>
                        <div className="relative">
                            <span className="absolute left-3 top-2.5 text-emerald-400 font-bold text-xs">WA</span>
                            <input name="whatsapp" defaultValue={data.whatsapp ?? ''} className={`${inputStyle} pl-10 border-emerald-500/20 focus:ring-emerald-500/50`} placeholder="(00) 90000-0000" />
                        </div>
                        <p className="text-[9px] text-slate-500 mt-1">Este número será usado no botão &quot;Falar com Atendente&quot; do rastreio.</p>
                    </div>
                    <div>
                        <label className={labelStyle}>Telefone Fixo</label>
                        <input name="phone" defaultValue={data.phone ?? ''} className={inputStyle} />
                    </div>
                    <div>
                        <label className={labelStyle}>E-mail</label>
                        <input name="email" type="email" defaultValue={data.email ?? ''} className={inputStyle} />
                    </div>
                    <div>
                        <label className={labelStyle}>Website / Instagram</label>
                        <input name="website" defaultValue={data.website ?? ''} className={inputStyle} />
                    </div>
                </div>
            </div>

            {/* ENDEREÇO */}
            <div className={cardStyle}>
                <div className="absolute top-0 left-0 w-1 h-full bg-rose-500"></div>
                <h3 className="text-sm font-bold text-rose-300 mb-4 flex items-center gap-2 border-b border-white/10 pb-2">
                    <MapPin className="h-4 w-4 text-rose-400" /> Endereço
                </h3>
                <div className="grid grid-cols-6 gap-3">
                    <div className="col-span-2">
                        <label className={labelStyle}>CEP</label>
                        <input
                            name="cep"
                            value={cep}
                            onChange={(e) => handleCepChange(e.target.value)}
                            onBlur={() => {
                                if (cep.replace(/\D/g, '').length === 8) void handleCepLookup()
                            }}
                            className={inputStyle}
                            placeholder={isCepLoading ? 'Buscando CEP...' : '00000-000'}
                        />
                        {cepMessage && (
                            <p className={`${helpTextStyle} ${cepMessage.includes('automaticamente') ? 'text-emerald-400' : 'text-amber-400'}`}>
                                {cepMessage}
                            </p>
                        )}
                    </div>
                    <div className="col-span-2">
                        <label className={labelStyle}>Cidade</label>
                        <input name="city" value={city} onChange={(e) => setCity(e.target.value)} className={inputStyle} />
                    </div>
                    <div className="col-span-1">
                        <label className={labelStyle}>UF</label>
                        <input name="state" value={stateUf} onChange={(e) => setStateUf(e.target.value.toUpperCase().slice(0, 2))} className={inputStyle} maxLength={2} />
                    </div>
                    <div className="col-span-1">
                        <label className={labelStyle}>Cód. IBGE</label>
                        <input
                            name="codigo_municipio_ibge"
                            value={codigoMunicipioIbge}
                            readOnly
                            className={`${inputStyle} cursor-not-allowed`}
                            placeholder="Preenchido pelo CEP"
                            title="Codigo IBGE preenchido automaticamente a partir do CEP"
                        />
                    </div>
                    <div className="col-span-4">
                        <label className={labelStyle}>Logradouro</label>
                        <input name="street" value={street} onChange={(e) => setStreet(e.target.value)} className={inputStyle} />
                    </div>
                    <div className="col-span-2">
                        <label className={labelStyle}>Número</label>
                        <input name="number" defaultValue={data.number ?? ''} className={inputStyle} />
                    </div>
                    <div className="col-span-3">
                        <label className={labelStyle}>Bairro</label>
                        <input name="neighborhood" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} className={inputStyle} />
                    </div>
                </div>
            </div>


            {/* CONFIGURAÇÃO FISCAL (NFC-e) */}
            <div className={cardStyle}>
                <div className="absolute top-0 left-0 w-1 h-full bg-amber-500"></div>
                <h3 className="text-sm font-bold text-amber-300 mb-4 flex items-center gap-2 border-b border-white/10 pb-2">
                    <ShieldCheck className="h-4 w-4 text-amber-400" /> Configuração Fiscal (NFC-e)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="md:col-span-2">
                        <label className={labelStyle}>E-mail do contador</label>
                        <input
                            name="contador_email"
                            type="email"
                            defaultValue={data.contador_email ?? ''}
                            className={inputStyle}
                            placeholder="contador@escritorio.com.br"
                        />
                        <p className="text-[9px] text-slate-500 mt-1">
                            Contato responsável pelo acompanhamento das informações fiscais da loja.
                        </p>
                    </div>
                    {/* CSC - Código de Segurança do Contribuinte */}
                    <div className="space-y-4">
                        <h4 className="text-xs font-bold text-slate-400 uppercase border-b border-white/10 pb-1">CSC (Token)</h4>

                        <div className="bg-amber-500/10 p-3 rounded-lg border border-amber-500/20 space-y-3">
                            <p className="text-[10px] font-bold text-amber-300 uppercase mb-1">Homologação (Testes)</p>
                            <div className="grid grid-cols-3 gap-2">
                                <div className="col-span-1">
                                    <label className={labelStyle}>ID Token</label>
                                    <input name="csc_id_homologacao" defaultValue={data.csc_id_homologacao ?? ''} className={inputStyle} placeholder="Ex: 000001" />
                                </div>
                                <div className="col-span-2">
                                    <label className={labelStyle}>CSC (Código)</label>
                                    <input name="csc_homologacao" defaultValue={data.csc_homologacao ?? ''} className={inputStyle} placeholder="Ex: ABC123..." />
                                </div>
                            </div>
                        </div>

                        <div className="bg-white/5 p-3 rounded-lg border border-white/10 space-y-3">
                            <p className="text-[10px] font-bold text-slate-300 uppercase mb-1">Produção (Valendo)</p>
                            <div className="grid grid-cols-3 gap-2">
                                <div className="col-span-1">
                                    <label className={labelStyle}>ID Token</label>
                                    <input name="csc_id_producao" defaultValue={data.csc_id_producao ?? ''} className={inputStyle} placeholder="Ex: 000001" />
                                </div>
                                <div className="col-span-2">
                                    <label className={labelStyle}>CSC (Código)</label>
                                    <input name="csc_producao" defaultValue={data.csc_producao ?? ''} className={inputStyle} placeholder="Ex: XYZ789..." />
                                </div>
                            </div>
                        </div>

                        <div className="bg-indigo-500/10 p-3 rounded-lg border border-indigo-500/20">
                            <p className="text-[10px] font-bold text-indigo-300 uppercase mb-2">Numeração & Regime</p>
                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className={labelStyle}>Série NFCe</label>
                                    <input
                                        name="nfce_serie"
                                        type="number"
                                        min="1"
                                        max="999"
                                        defaultValue={data.nfce_serie ?? 1}
                                        className={`${inputStyle} bg-slate-950/70`}
                                        placeholder="Ex: 1"
                                    />
                                    <p className="text-[9px] text-indigo-400/60 mt-1 leading-tight">
                                        Use séries diferentes para lojas do mesmo CNPJ.
                                    </p>
                                </div>
                                <div>
                                    <label className={labelStyle}>Série NFe</label>
                                    <input
                                        name="nfe_serie"
                                        type="number"
                                        min="1"
                                        max="999"
                                        defaultValue={data.nfe_serie ?? 1}
                                        className={`${inputStyle} bg-slate-950/70`}
                                        placeholder="Ex: 1"
                                    />
                                    <p className="text-[9px] text-indigo-400/60 mt-1 leading-tight">
                                        Usada na NF-e modelo 55.
                                    </p>
                                </div>
                                <div>
                                    <label className={labelStyle}>Reg. Trib.</label>
                                    <select
                                        name="regime_tributario"
                                        defaultValue={data.regime_tributario ?? '1'}
                                        className={`${inputStyle} bg-slate-950/70 text-slate-100 [color-scheme:dark]`}
                                        style={{ colorScheme: 'dark', backgroundColor: 'rgba(2, 6, 23, 0.7)', color: '#e2e8f0' }}
                                    >
                                        <option style={{ backgroundColor: '#0f172a', color: '#e2e8f0' }} value="1">1 – Simples Nacional</option>
                                        <option style={{ backgroundColor: '#0f172a', color: '#e2e8f0' }} value="2">2 – Lucro Presumido</option>
                                        <option style={{ backgroundColor: '#0f172a', color: '#e2e8f0' }} value="3">3 – Lucro Real</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Certificado Digital */}
                    <div className="space-y-4">
                        <h4 className="text-xs font-bold text-slate-400 uppercase border-b border-white/10 pb-1">Certificado Digital A1</h4>

                        <div className="bg-sky-500/10 p-4 rounded-lg border border-sky-500/20">
                            <div className="flex items-start gap-3 mb-4">
                                <div className="bg-sky-500/20 p-2 rounded-full shadow-sm border border-sky-500/30">
                                    <ShieldCheck className="h-6 w-6 text-sky-400" />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-sky-300">Certificado Atual</p>
                                    {data.certificate_thumbprint ? (
                                        <div className="mt-1">
                                            <p className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                                                <CheckCircle2 className="h-3 w-3" /> Configurado
                                            </p>
                                            <p className="text-[10px] text-slate-500">
                                                Válido até: {data.certificate_valid_until ? new Date(data.certificate_valid_until).toLocaleDateString('pt-BR') : 'N/A'}
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="mt-1">
                                            <p className="text-[10px] text-red-400 font-bold">Não configurado</p>
                                            <p className="text-[10px] text-slate-400 mt-1 leading-tight">
                                                Opcional para salvar dados cadastrais; necessário para sincronizar e emitir notas na Nuvem Local.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-3 pt-3 border-t border-sky-500/20">
                                <div>
                                    <label className={labelStyle}>Arquivo .PFX ou .P12</label>
                                    <input ref={certFileInputRef} type="file" name="certificate_file" accept=".pfx,.p12" className="block w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-sky-500/20 file:text-sky-300 hover:file:bg-sky-500/30 transition-all cursor-pointer" />
                                </div>
                                <div>
                                    <label className={labelStyle}>Senha do Certificado</label>
                                    <input ref={certPasswordInputRef} name="certificate_password" type="password" autoComplete="new-password" className={inputStyle} placeholder="Senha do arquivo" />
                                </div>
                                <p className="text-[9px] text-sky-400/60 leading-tight">
                                    O certificado será enviado diretamente para a Nuvem Local e não será salvo em nosso banco de dados por segurança.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* PIX */}
            <div className={cardStyle}>
                <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500"></div>
                <h3 className="text-sm font-bold text-cyan-300 mb-4 flex items-center gap-2 border-b border-white/10 pb-2">
                    <QrCode className="h-4 w-4 text-cyan-400" /> Configuração Pix
                </h3>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={labelStyle}>Chave Pix</label>
                        <input name="pix_key" defaultValue={data.pix_key ?? ''} className={inputStyle} placeholder="CPF, CNPJ, Celular (+55...), Email ou Aleatória" />
                        <p className="text-[9px] text-slate-500 mt-1">
                            A chave será usada para gerar o QR Code nos carnês. Para celular, use +55 com DDD (ex: +5544998883289).
                        </p>
                    </div>
                    <div>
                        <label className={labelStyle}>Cidade do Pix</label>
                        <input name="pix_city" defaultValue={data.pix_city ?? ''} className={inputStyle} placeholder="Ex: Toledo" />
                        <p className="text-[9px] text-slate-500 mt-1">
                            Cidade onde a conta bancária foi aberta (obrigatório pelo Banco Central).
                        </p>
                    </div>
                </div>
            </div>

            <div className="flex justify-end pb-10">
                <button disabled={isSaving} className="bg-indigo-600 hover:bg-indigo-500 text-white px-8 py-3 rounded-xl font-bold shadow-lg shadow-indigo-500/20 flex items-center gap-2 disabled:opacity-50 border border-white/10 transition-colors">
                    {isSaving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
                    SALVAR DADOS DA LOJA
                </button>
            </div>
        </form>
    )
}

// --- SUB-COMPONENTE: RECURSOS ---
function ResourcesForm({ storeId }: { storeId: number }) {
    const router = useRouter()
    const lateChargesId = useId()
    const [data, setData] = useState<StoreData | null>(null)
    const [loading, setLoading] = useState(true)
    const [isSaving, startTransition] = useTransition()
    const [localProtocolInitialInput, setLocalProtocolInitialInput] = useState('')
    const [tenantFeatures, setTenantFeatures] = useState<TenantFeatureSettings | null>(null)
    const [tenantFeaturesError, setTenantFeaturesError] = useState<string | null>(null)
    const [isSavingTenantFeatures, startTenantFeaturesTransition] = useTransition()
    const deliveryDateEnabled = data?.settings?.delivery_date_enabled !== false
    const serviceOrderMode = data?.settings?.service_order_mode === 'single' ? 'single' : 'multiple'
    const lensSaleUnitMode = data?.settings?.lens_sale_unit_mode === true
    const localProtocolEnabled = data?.settings?.local_protocol_enabled === true
    const canUseSicredi = isSicrediPilotStoreCnpj(data?.cnpj)
    const pixProvider = canUseSicredi && data?.settings?.pix_provider === 'sicredi' ? 'sicredi' : 'manual'

    useEffect(() => {
        getStoreProfile(storeId).then(res => {
            const storeData = res as StoreData | null
            setData(storeData)
            setLocalProtocolInitialInput(
                storeData?.settings?.local_protocol_initial
                    ? String(storeData.settings.local_protocol_initial)
                    : ''
            )
            setLoading(false)
        })
    }, [storeId])

    useEffect(() => {
        getTenantFeatureSettingsForStore(storeId).then((tenantRes) => {
            if (tenantRes.success) {
                setTenantFeatures(tenantRes.data)
                setTenantFeaturesError(null)
            } else {
                setTenantFeatures(null)
                setTenantFeaturesError(tenantRes.message)
            }
        })
    }, [storeId])

    const handleTenantFeatureToggle = (
        field: 'indicated_by_enabled' | 'daily_closing_email_enabled',
        checked: boolean
    ) => {
        startTenantFeaturesTransition(async () => {
            const patch =
                field === 'daily_closing_email_enabled'
                    ? { daily_closing_email_enabled: checked }
                    : { indicated_by_enabled: checked }
            const res = await updateTenantFeatureSettingsForStore(storeId, patch)
            if (res.success) {
                setTenantFeatures(res.data)
                setTenantFeaturesError(null)
                router.refresh()
            } else {
                alert('Erro: ' + res.message)
            }
        })
    }

    const handleSettingChange = (
        settingName: StoreFeatureSettingKey,
        value: StoreFeatureSettings[StoreFeatureSettingKey]
    ) => {
        startTransition(async () => {
            const res = await updateStoreSettings(storeId, { [settingName]: value })
            if (res.success) {
                // Atualiza o estado local para refletir a mudança
                setData(prev => prev ? {
                    ...prev,
                    settings: {
                        ...(prev.settings || {}),
                        [settingName]: value
                    }
                } : null)
                router.refresh()
            } else {
                alert("Erro: " + res.message)
            }
        })
    }

    const saveLocalProtocolInitial = () => {
        const initialNumber = Number(localProtocolInitialInput)
        if (!Number.isInteger(initialNumber) || initialNumber <= 0) {
            alert('Informe uma numeração inicial inteira maior que zero.')
            setLocalProtocolInitialInput(
                data?.settings?.local_protocol_initial
                    ? String(data.settings.local_protocol_initial)
                    : ''
            )
            return
        }

        if (initialNumber !== data?.settings?.local_protocol_initial) {
            handleSettingChange('local_protocol_initial', initialNumber)
        }
    }

    if (loading) return <div className="p-10 text-center"><Loader2 className="animate-spin h-8 w-8 text-indigo-400 mx-auto" /></div>
    if (!data) return <div className="p-10 text-center text-sm font-bold text-red-300">Não foi possível carregar os dados da loja.</div>

    const activeModules = getStoreModules(data.settings)

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in">
            <form className={cardStyle} aria-labelledby={lateChargesId} onSubmit={event => {
                event.preventDefault()
                const fields = new FormData(event.currentTarget)
                handleSettingChange('installment_late_rates', { fine: Number(fields.get('fine')), monthly: Number(fields.get('monthly')) })
            }}>
                <div aria-hidden="true" className="absolute top-0 left-0 w-1 h-full bg-amber-500" />
                <h3 id={lateChargesId} className="text-sm font-bold text-amber-300 mb-4 flex items-center gap-2 border-b border-white/10 pb-2">
                    <Percent aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-400" /> Encargos de atraso do carnê
                </h3>
                <p className="text-sm text-slate-300 mb-4">Aplicados aos novos carnês. Use zero para dispensar o encargo.</p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label className={`${labelStyle} !text-slate-200`} htmlFor={`${lateChargesId}-fine`}>Multa única (%)</label>
                        <input id={`${lateChargesId}-fine`} className={`${inputStyle} !border-slate-500 focus:!border-indigo-300`} name="fine" type="number" required min="0" max="2" step="0.01" defaultValue={data.settings?.installment_late_rates?.fine ?? 0} />
                    </div>
                    <div>
                        <label className={`${labelStyle} !text-slate-200`} htmlFor={`${lateChargesId}-monthly`}>Juros simples ao mês (%)</label>
                        <input id={`${lateChargesId}-monthly`} className={`${inputStyle} !border-slate-500 focus:!border-indigo-300`} name="monthly" type="number" required min="0" max="1" step="0.01" defaultValue={data.settings?.installment_late_rates?.monthly ?? 0} />
                    </div>
                </div>
                <div className="flex justify-end mt-4 pt-4 border-t border-white/10">
                    <button type="submit" disabled={isSaving} className="w-full justify-center sm:w-auto px-6 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg font-bold text-xs shadow-lg shadow-indigo-500/20 transition-colors flex items-center gap-2 disabled:opacity-50 border border-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
                        {isSaving ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Save aria-hidden="true" className="h-4 w-4" />}
                        {isSaving ? 'Salvando...' : 'Salvar encargos'}
                    </button>
                </div>
            </form>
            <div className={cardStyle}>
                <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500"></div>
                <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-4">
                    <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-cyan-400" /> Operação & Recursos
                    </h3>
                    {isSaving && <div className="flex items-center gap-2 text-[10px] text-cyan-400 animate-pulse font-bold tracking-widest uppercase">
                        <Loader2 className="h-3 w-3 animate-spin" /> Salvando...
                    </div>}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                        {
                            key: 'module_fiscal_enabled',
                            moduleKey: 'fiscal',
                            title: 'Módulo Fiscal',
                            description: 'Controla emissão de notas, painel fiscal e fechamento mensal da NFC-e.',
                            icon: FileText,
                            accent: 'text-rose-300',
                            iconBg: 'bg-rose-500/15 border-rose-400/20',
                        },
                        {
                            key: 'module_installments_enabled',
                            moduleKey: 'installments',
                            title: 'Módulo de Parcelamento',
                            description: 'Liga ou desliga baixa de parcelas, cobrança e relatórios do crediário/carnês.',
                            icon: Wallet,
                            accent: 'text-amber-300',
                            iconBg: 'bg-amber-500/15 border-amber-400/20',
                        },
                        {
                            key: 'module_post_sales_enabled',
                            moduleKey: 'postSales',
                            title: 'Módulo de Pós-venda',
                            description: 'Habilita o fluxo de acompanhamento e os relatórios de pós-venda.',
                            icon: HeartHandshake,
                            accent: 'text-pink-300',
                            iconBg: 'bg-pink-500/15 border-pink-400/20',
                        },
                        {
                            key: 'pre_sale_analysis_enabled',
                            moduleKey: 'evaluation',
                            title: 'Módulo de Avaliação',
                            description: 'Mantém a tela de Avaliação disponível no atendimento e na análise pré-venda.',
                            icon: Sparkles,
                            accent: 'text-cyan-300',
                            iconBg: 'bg-cyan-500/15 border-cyan-400/20',
                        },
                        {
                            key: 'module_global_tables_enabled',
                            moduleKey: 'globalTables',
                            title: 'Tabelas Globais',
                            description: 'Libera catálogo global, importação de lentes e consulta visual das tabelas de laboratório.',
                            icon: UploadCloud,
                            accent: 'text-sky-300',
                            iconBg: 'bg-sky-500/15 border-sky-400/20',
                        },
                        {
                            key: 'module_quick_sale_enabled',
                            moduleKey: 'quickSale',
                            title: 'Módulo de Venda Rápida',
                            description: 'Mostra ou esconde o fluxo de PDV Express para vendas de balcão.',
                            icon: Zap,
                            accent: 'text-violet-300',
                            iconBg: 'bg-violet-500/15 border-violet-400/20',
                        },
                        {
                            key: 'module_labels_enabled',
                            moduleKey: 'labels',
                            title: 'Módulo de Etiquetas',
                            description: 'Controla a geração e impressão de etiquetas dentro do estoque.',
                            icon: Printer,
                            accent: 'text-teal-300',
                            iconBg: 'bg-teal-500/15 border-teal-400/20',
                        },
                    ].map((module) => {
                        const Icon = module.icon
                        const isGlobalTables = module.moduleKey === 'globalTables'
                        const isForcedByEvaluation = isGlobalTables && activeModules.evaluation
                        const isChecked = activeModules[module.moduleKey as keyof typeof activeModules]
                        const description = isForcedByEvaluation
                            ? 'Enquanto Avaliação estiver ligada, Tabelas Globais fica ativa obrigatoriamente para sustentar catálogo, importação e consulta.'
                            : module.description

                        return (
                            <label
                                key={module.key}
                                className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/20 p-4 cursor-pointer hover:bg-white/5 transition-colors group"
                            >
                                <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => handleSettingChange(module.key, e.target.checked)}
                                    disabled={isSaving || isForcedByEvaluation}
                                    className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                                />
                                <div className="flex-1">
                                    <div className="flex items-center gap-3">
                                        <div className={`h-10 w-10 rounded-xl border flex items-center justify-center ${module.iconBg}`}>
                                            <Icon className={`h-5 w-5 ${module.accent}`} />
                                        </div>
                                        <div>
                                            <p className={`text-sm font-black uppercase tracking-[0.15em] ${module.accent}`}>
                                                {module.title}
                                            </p>
                                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mt-1">
                                                {isForcedByEvaluation
                                                    ? 'Ativado pela Avaliação'
                                                    : isChecked
                                                        ? 'Ativado'
                                                        : 'Desativado'}
                                            </p>
                                        </div>
                                    </div>
                                    <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                                        {description}
                                    </p>
                                </div>
                            </label>
                        )
                    })}
                </div>

                <div className="mt-6 rounded-xl border border-amber-500/25 bg-amber-500/5 p-5">
                    <div className="flex flex-col gap-1 border-b border-white/10 pb-3 mb-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h4 className="text-sm font-black uppercase tracking-[0.15em] text-amber-300">
                                Recursos da empresa
                            </h4>
                            <p className="text-xs text-slate-300 mt-1">
                                Estas opções valem para todas as lojas da empresa.
                            </p>
                        </div>
                        {isSavingTenantFeatures && (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                                <Loader2 className="h-3 w-3 animate-spin" /> Salvando empresa...
                            </span>
                        )}
                    </div>

                    {tenantFeaturesError ? (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-medium text-rose-200">
                            {tenantFeaturesError}
                        </div>
                    ) : tenantFeatures ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <label className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/25 p-4 cursor-pointer hover:bg-white/5 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={tenantFeatures.indicated_by_enabled}
                                    onChange={(e) => handleTenantFeatureToggle('indicated_by_enabled', e.target.checked)}
                                    disabled={isSavingTenantFeatures || tenantFeatures.daily_closing_email_enabled}
                                    className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-amber-500 focus:ring-amber-500 disabled:opacity-50"
                                />
                                <div className="flex-1">
                                    <p className="text-sm font-black uppercase tracking-[0.12em] text-amber-200">
                                        Usar o campo “Indicado por” nas vendas
                                    </p>
                                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mt-1">
                                        {tenantFeatures.daily_closing_email_enabled
                                            ? 'Obrigatório enquanto o Fechamento Diário estiver ativo'
                                            : tenantFeatures.indicated_by_enabled
                                                ? 'Ativado na empresa'
                                                : 'Desativado na empresa'}
                                    </p>
                                    <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                                        Permite registrar quem indicou o cliente. Quando ativo, o campo aparece na Venda Expressa e no Receituário e precisa ser preenchido para salvar a venda.
                                    </p>
                                </div>
                            </label>

                            <label className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/25 p-4 cursor-pointer hover:bg-white/5 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={tenantFeatures.daily_closing_email_enabled}
                                    onChange={(e) => handleTenantFeatureToggle('daily_closing_email_enabled', e.target.checked)}
                                    disabled={isSavingTenantFeatures}
                                    className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-emerald-500 focus:ring-emerald-500 disabled:opacity-50"
                                />
                                <div className="flex-1">
                                    <p className="text-sm font-black uppercase tracking-[0.12em] text-emerald-300">
                                        Enviar Fechamento Diário por e-mail
                                    </p>
                                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mt-1">
                                        {tenantFeatures.daily_closing_email_enabled ? 'Ativado na empresa' : 'Desativado na empresa'}
                                    </p>
                                    <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                                        Permite preencher e enviar o fechamento diário de cada loja por e-mail. Ao ativar esta opção, “Indicado por” também será ativado e não poderá ser desligado enquanto o fechamento diário estiver ativo.
                                    </p>
                                </div>
                            </label>
                        </div>
                    ) : null}
                </div>

                <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="text-sm font-black uppercase tracking-[0.15em] text-cyan-300">Recebimento Pix</p>
                            <p className="mt-1 text-xs text-slate-400">Define se a loja apenas registra Pix manualmente ou pode gerar cobranças dinâmicas pelo Sicredi.</p>
                        </div>
                            <select
                            value={pixProvider}
                            onChange={(event) => handleSettingChange('pix_provider', event.target.value as 'manual' | 'sicredi')}
                            disabled={isSaving || !canUseSicredi}
                            className="h-10 min-w-48 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm font-bold text-slate-200 outline-none focus:border-cyan-500/50"
                        >
                            <option value="manual">Pix manual (atual)</option>
                            {canUseSicredi ? <option value="sicredi">Sicredi — QR Code dinâmico</option> : null}
                        </select>
                    </div>
                    {!canUseSicredi ? <p className="mt-3 text-[10px] font-bold uppercase tracking-wide text-slate-500">Integração Sicredi disponível somente para a Ótica Ocular nesta versão.</p> : null}
                </div>

                <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4 transition-colors">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-xl border border-cyan-400/20 bg-cyan-500/15 flex items-center justify-center shrink-0">
                                <CalendarDays className="h-5 w-5 text-cyan-300" />
                            </div>
                            <div className="flex-1">
                            <p className="text-sm font-black text-white uppercase tracking-[0.15em]">
                                Data de Entrega na OS
                            </p>
                            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                                Escolha se a loja usa a data de entrega prevista na ordem de serviço. Quando desligado, o programa continua igual e o radar operacional deixa de mostrar o bloco de próximas entregas.
                            </p>
                        </div>
                        </div>

                        <select
                            value={deliveryDateEnabled ? 'enabled' : 'disabled'}
                            onChange={(e) => handleSettingChange('delivery_date_enabled', e.target.value === 'enabled')}
                            disabled={isSaving}
                            className="min-w-[220px] rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-200 outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/40 disabled:opacity-50"
                        >
                            <option value="enabled">Usa data de entrega</option>
                            <option value="disabled">Não usa data de entrega</option>
                        </select>
                    </div>
                </div>

                <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4 transition-colors">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-xl border border-indigo-400/20 bg-indigo-500/15 flex items-center justify-center shrink-0">
                                <Files className="h-5 w-5 text-indigo-300" />
                            </div>
                            <div className="flex-1">
                            <p className="text-sm font-black text-white uppercase tracking-[0.15em]">
                                Modelo de Ordem de Serviço
                            </p>
                            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                                Define se cada venda pode ter várias fichas técnicas ou se a venda experimental usa uma única OS embutida na própria venda.
                            </p>
                        </div>
                        </div>

                        <select
                            value={serviceOrderMode}
                            onChange={(e) => handleSettingChange('service_order_mode', e.target.value)}
                            disabled={isSaving}
                            className="min-w-[240px] rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-200 outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/40 disabled:opacity-50"
                        >
                            <option value="multiple">Várias OSs por venda</option>
                            <option value="single">OS única por venda</option>
                        </select>
                    </div>
                </div>

                <label className="mt-4 flex items-start gap-4 rounded-xl border border-white/10 bg-black/20 p-4 cursor-pointer hover:bg-white/5 transition-colors group">
                    <input
                        type="checkbox"
                        checked={lensSaleUnitMode}
                        onChange={(e) => handleSettingChange('lens_sale_unit_mode', e.target.checked)}
                        disabled={isSaving}
                        className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                    />
                    <div className="flex-1">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl border border-blue-400/20 bg-blue-500/15 flex items-center justify-center shrink-0">
                                <Glasses className="h-5 w-5 text-blue-300" />
                            </div>
                            <div>
                                <p className="text-sm font-black text-blue-300 uppercase tracking-[0.15em]">
                                    Trabalhar lentes em unidades
                                </p>
                                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mt-1">
                                    {lensSaleUnitMode ? 'Ativado' : 'Desativado'}
                                </p>
                            </div>
                        </div>
                        <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                            Registra cada par como duas unidades físicas, mantendo na venda o preço comercial normal do par.
                        </p>
                    </div>
                </label>

                <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4 transition-colors">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <label className="flex items-start gap-4 cursor-pointer group flex-1">
                            <input
                                type="checkbox"
                                checked={localProtocolEnabled}
                                onChange={(e) => handleSettingChange('local_protocol_enabled', e.target.checked)}
                                disabled={isSaving}
                                className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                            />
                            <div className="flex-1">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-xl border border-amber-400/20 bg-amber-500/15 flex items-center justify-center shrink-0">
                                        <Hash className="h-5 w-5 text-amber-300" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-black text-amber-300 uppercase tracking-[0.15em]">
                                            Protocolo local automático
                                        </p>
                                        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 mt-1">
                                            {localProtocolEnabled ? 'Ativado' : 'Desativado'}
                                        </p>
                                    </div>
                                </div>
                                <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                                    Gera uma numeração sequencial exclusiva desta loja quando a OS for salva com o protocolo vazio.
                                </p>
                            </div>
                        </label>

                        {localProtocolEnabled && (
                            <div className="min-w-[220px]">
                                <label htmlFor="local_protocol_initial" className="block text-[10px] font-black uppercase tracking-[0.16em] text-slate-400 mb-1.5">
                                    Numeração inicial
                                </label>
                                <input
                                    id="local_protocol_initial"
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={localProtocolInitialInput}
                                    onChange={(e) => setLocalProtocolInitialInput(e.target.value)}
                                    onBlur={saveLocalProtocolInitial}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault()
                                            saveLocalProtocolInitial()
                                        }
                                    }}
                                    disabled={isSaving}
                                    placeholder="Ex.: 607"
                                    className="w-full rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2 text-sm font-bold text-white outline-none transition-colors focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/40 disabled:opacity-50"
                                />
                                <p className="mt-1.5 text-[10px] text-slate-500">
                                    A sequência nunca retrocede nem reutiliza números já reservados.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <LabSettings key={storeId} storeId={storeId} enabled={data.settings?.lab_board === true}
                    defaults={data.settings ?? {}} change={handleSettingChange} saving={isSaving} toggle={value=>handleSettingChange('lab_board',value)} />

                <label className="flex items-start gap-4 rounded-xl border border-sky-400/20 bg-black/20 p-4 cursor-pointer hover:bg-white/5">
                    <input type="checkbox" checked={data?.settings?.has_own_lab !== false}
                        onChange={event => handleSettingChange('has_own_lab', event.target.checked)}
                        disabled={isSaving} className="mt-1 h-4 w-4 accent-sky-400" />
                    <span>
                        <strong className="block text-sm text-sky-200">A loja possui laboratório próprio</strong>
                        <span className="text-xs text-slate-400">Desmarque se a armação vai com o envelope e os óculos voltam montados. O Kanban passa a mostrar somente Falta pedir, Pedido e Chegou, inclusive para as OSs em andamento.</span>
                    </span>
                </label>

                <label className="flex items-start gap-4 rounded-xl border border-amber-400/20 bg-black/20 p-4 cursor-pointer hover:bg-white/5">
                    <input type="checkbox" checked={data?.settings?.pre_attendance_enabled === true}
                        onChange={event => handleSettingChange('pre_attendance_enabled', event.target.checked)}
                        disabled={isSaving} className="mt-1 h-4 w-4 accent-amber-400" />
                    <span>
                        <strong className="block text-sm text-amber-200">Pré-atendimento</strong>
                        <span className="text-xs text-slate-400">Inicia vendas de receituário como pré-atendimentos com reserva de estoque. Vendas Paradas mostra negociações com mais de 21 dias. A Venda Expressa continua direta.</span>
                    </span>
                </label>

                {false && (<label className="flex items-start gap-4 rounded-xl border border-white/10 bg-black/20 p-4 cursor-pointer hover:bg-white/5 transition-colors group">
                    <input
                        type="checkbox"
                        checked={Boolean(data?.settings?.pre_sale_analysis_enabled)}
                        onChange={(e) => handleSettingChange('pre_sale_analysis_enabled', e.target.checked)}
                        disabled={isSaving}
                        className="mt-1 h-4 w-4 rounded border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                    />
                    <div>
                        <p className="text-sm font-black text-white uppercase tracking-[0.15em] group-hover:text-cyan-300 transition-colors">
                            Análise Pré-Venda
                        </p>
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                            Quando habilitado, a loja passa a ver a nova tela de Avaliação no menu de Atendimento
                            e pode registrar análises antes da venda, com histórico individual por titular ou dependente.
                        </p>
                    </div>
                </label>)}

                <div className="rounded-xl border border-white/10 bg-black/20 p-4 transition-colors">
                    <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-xl border border-amber-400/20 bg-amber-500/15 flex items-center justify-center shrink-0">
                            <ReceiptText className="h-5 w-5 text-amber-300" />
                        </div>
                        <div className="flex-1">
                        <p className="text-sm font-black text-white uppercase tracking-[0.15em] mb-2">
                            Formato de Impressão do Recibo
                        </p>
                        <p className="text-xs text-slate-400 leading-relaxed mb-4">
                            Escolha como o recibo financeiro será impresso na impressora padrão (A4).
                        </p>
                        <div className="flex flex-col gap-3">
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input
                                    type="radio"
                                    name="receipt_type"
                                    value="pre_printed"
                                    checked={data?.settings?.receipt_type === 'pre_printed' || !data?.settings?.receipt_type}
                                    onChange={() => handleSettingChange('receipt_type', 'pre_printed')}
                                    disabled={isSaving}
                                    className="h-4 w-4 border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                                />
                                <span className="text-sm text-slate-300 group-hover:text-white font-medium">Formulário Pré-Impresso (Gráfica)</span>
                            </label>
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input
                                    type="radio"
                                    name="receipt_type"
                                    value="half_a4"
                                    checked={data?.settings?.receipt_type === 'half_a4'}
                                    onChange={() => handleSettingChange('receipt_type', 'half_a4')}
                                    disabled={isSaving}
                                    className="h-4 w-4 border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                                />
                                <span className="text-sm text-slate-300 group-hover:text-white font-medium">Folha Branca (1/2 A4 com dados da loja)</span>
                            </label>
                        </div>
                    </div>
                    </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4 transition-colors">
                    <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-xl border border-sky-400/20 bg-sky-500/15 flex items-center justify-center shrink-0">
                            <ClipboardList className="h-5 w-5 text-sky-300" />
                        </div>
                        <div className="flex-1">
                        <p className="text-sm font-black text-white uppercase tracking-[0.15em] mb-2">
                            Formato de Impressão da OS
                        </p>
                        <p className="text-xs text-slate-400 leading-relaxed mb-4">
                            Esta escolha vale somente para a Ordem de Serviço e não altera o recibo financeiro.
                        </p>
                        <div className="flex flex-col gap-3">
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input
                                    type="radio"
                                    name="os_print_type"
                                    value="pre_printed"
                                    checked={data?.settings?.os_print_type === 'pre_printed' || !data?.settings?.os_print_type}
                                    onChange={() => handleSettingChange('os_print_type', 'pre_printed')}
                                    disabled={isSaving}
                                    className="h-4 w-4 border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                                />
                                <span className="text-sm text-slate-300 group-hover:text-white font-medium">Formulário Pré-Impresso (Gráfica)</span>
                            </label>
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input
                                    type="radio"
                                    name="os_print_type"
                                    value="half_a4"
                                    checked={data?.settings?.os_print_type === 'half_a4'}
                                    onChange={() => handleSettingChange('os_print_type', 'half_a4')}
                                    disabled={isSaving}
                                    className="h-4 w-4 border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
                                />
                                <span className="text-sm text-slate-300 group-hover:text-white font-medium">Folha Branca (1/2 A4, A5 destacável)</span>
                            </label>
                        </div>
                    </div>
                    </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4 transition-colors">
                    <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-xl border border-emerald-400/20 bg-emerald-500/15 flex items-center justify-center shrink-0">
                            <Percent className="h-5 w-5 text-emerald-300" />
                        </div>
                        <div className="flex-1">
                            <p className="text-sm font-black text-white uppercase tracking-[0.15em] mb-2">
                                Geração de Comissão
                            </p>
                            <p className="text-xs text-slate-400 leading-relaxed mb-4">
                                Define quando a comissão do vendedor nasce no financeiro.
                            </p>
                            <div className="flex flex-col gap-3">
                                <label className="flex items-center gap-3 cursor-pointer group">
                                    <input
                                        type="radio"
                                        name="commission_generation_mode"
                                        value="closed_only"
                                        checked={data?.settings?.commission_generation_mode !== 'open_or_closed'}
                                        onChange={() => handleSettingChange('commission_generation_mode', 'closed_only')}
                                        disabled={isSaving}
                                        className="h-4 w-4 border-white/20 bg-slate-900 text-emerald-500 focus:ring-emerald-500 disabled:opacity-50"
                                    />
                                    <span className="text-sm text-slate-300 group-hover:text-white font-medium">Gerar apenas com vendas fechadas</span>
                                </label>
                                <label className="flex items-center gap-3 cursor-pointer group">
                                    <input
                                        type="radio"
                                        name="commission_generation_mode"
                                        value="open_or_closed"
                                        checked={data?.settings?.commission_generation_mode === 'open_or_closed'}
                                        onChange={() => handleSettingChange('commission_generation_mode', 'open_or_closed')}
                                        disabled={isSaving}
                                        className="h-4 w-4 border-white/20 bg-slate-900 text-emerald-500 focus:ring-emerald-500 disabled:opacity-50"
                                    />
                                    <span className="text-sm text-slate-300 group-hover:text-white font-medium">Gerar mesmo com a venda aberta</span>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {activeModules.evaluation && (
                <>
                    {/* CONFIGURAÇÃO DO MOTOR DE IA */}
                    <AiSuggestionConfigPanel storeId={storeId} />
                </>
            )}
        </div>
    )
}

// --- SUB-COMPONENTE: EQUIPE (Lógica original preservada) ---
function TeamManagement({ storeId }: { storeId: number }) {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [isCreatingNew, setIsCreatingNew] = useState(false);
    const [loadingList, setLoadingList] = useState(true);
    const [isSaving, setSaving] = useState(false);
    const selected = employees.find(emp => emp.id === selectedId);

    // Formulário
    const [formData, setFormData] = useState(EMPTY_EMPLOYEE_FORM);

    useEffect(() => {
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storeId]);

    const loadData = async () => {
        setLoadingList(true);
        const data = await getEmployees(storeId, { includeInactive: true });
        setEmployees(data);
        setLoadingList(false);
    };

    const handleSelect = (emp: Employee) => {
        setSelectedId(emp.id);
        setIsCreatingNew(false);
            setFormData({
                full_name: emp.full_name || '',
                pin: /^[0-9]{4,6}$/.test(emp.pin) ? emp.pin : '',
                role: (emp.role || 'vendedor') as EmployeeRole,
                comm_rate_guaranteed: emp.comm_rate_guaranteed || 0,
                commission_on_collection: Boolean(emp.commission_on_collection),
                comm_rate_store_credit: emp.comm_rate_store_credit || 0,
                comm_rate_store_total: emp.comm_rate_store_total || 0,
            comm_rate_received: emp.comm_rate_received || 0,
            comm_rate_profit: emp.comm_rate_profit || 0
        });
    };

    const resetEditor = () => {
        setSelectedId(null);
        setIsCreatingNew(false);
        setFormData(EMPTY_EMPLOYEE_FORM);
    };

    const handleNew = () => {
        setSelectedId(null);
        setIsCreatingNew(true);
        setFormData(EMPTY_EMPLOYEE_FORM);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const payload = new FormData();
        const unlock = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('name') === 'unlock';
        if (unlock) {
            if (!selected || selected.is_active || !confirm(`Salvar os dados e desbloquear o acesso de ${formData.full_name}?`)) return;
            payload.append('unlock', 'true');
        }
        if (selectedId) payload.append('id', selectedId.toString());
        payload.append('store_id', String(storeId));
        payload.append('full_name', formData.full_name);
        payload.append('pin', formData.pin);
        payload.append('role', formData.role);

        payload.append('comm_rate_guaranteed', formData.comm_rate_guaranteed.toString());
        payload.append('commission_on_collection', String(formData.commission_on_collection));
        payload.append('comm_rate_store_credit', formData.comm_rate_store_credit.toString());
        payload.append('comm_rate_store_total', formData.comm_rate_store_total.toString());
        payload.append('comm_rate_received', formData.comm_rate_received.toString());
        payload.append('comm_rate_profit', formData.comm_rate_profit.toString());

        setSaving(true);
        try {
            const result = await saveEmployee({ success: false, message: '' }, payload);
            alert(result.message);
            if (result.success) {
                resetEditor();
                await loadData();
            }
        } finally {
            setSaving(false);
        }
    };

    const handleBlock = async (emp: Employee) => {
        if (!confirm(`Deseja bloquear o acesso de ${emp.full_name}?`)) return;
        setSaving(true);
        try {
            const result = await blockEmployee(emp.id, storeId);
            if (result.success) {
                resetEditor();
                await loadData();
            } else {
                alert(result.message);
            }
        } finally {
            setSaving(false);
        }
    };

    const RoleIcon = ({ role }: { role: string }) => {
        if (role === 'gerente') return <Briefcase className="h-3 w-3" />
        if (role === 'tecnico') return <Wrench className="h-3 w-3" />
        return <BadgeCheck className="h-3 w-3" />
    }

    return (
        <div className="flex h-full gap-4">
            {/* ESQUERDA: LISTA */}
            <div className="w-1/3 flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl shadow-xl overflow-hidden">
                <div className="bg-gradient-to-br from-indigo-900/60 to-slate-900/60 p-4 flex flex-col gap-3 shadow-md z-20 border-b border-indigo-500/20 backdrop-blur-md">
                    <div className="flex justify-between items-center text-indigo-200">
                        <h2 className="font-bold text-sm flex items-center gap-2 uppercase tracking-wide">
                            <ShieldCheck className="h-5 w-5" /> Equipe
                        </h2>
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
                    {loadingList ? (
                        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-indigo-400 h-6 w-6" /></div>
                    ) : !employees || employees.length === 0 ? (
                        <p className="text-center text-slate-500 text-xs p-6">Nenhum colaborador.</p>
                    ) : (
                        employees.map(emp => (
                            <div
                                key={emp.id}
                                className={`p-3 rounded-xl cursor-pointer transition-all flex justify-between items-center group relative overflow-hidden backdrop-blur-sm
                                    ${selectedId === emp.id
                                        ? 'bg-indigo-500/30 border border-indigo-500/40 shadow-lg shadow-indigo-500/10'
                                        : 'bg-white/5 border border-white/5 hover:border-white/10 hover:bg-white/10'}
                                `}
                                onClick={() => !isSaving && handleSelect(emp)}
                            >
                                <div>
                                    <div className="flex items-center gap-2">
                                        <p className={`font-bold text-xs ${selectedId === emp.id ? 'text-indigo-200' : 'text-slate-300 group-hover:text-white'}`}>{emp.full_name}</p>
                                        {!emp.is_active && <span className="text-[9px] bg-red-500/20 text-red-300 px-1.5 rounded font-bold uppercase border border-red-500/30">Inativo</span>}
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 uppercase tracking-wide
                                            ${emp.role === 'gerente' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' :
                                                emp.role === 'tecnico' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                                    'bg-white/10 text-slate-400 border border-white/10'}`}>
                                            <RoleIcon role={emp.role || 'vendedor'} />
                                            {emp.role || 'Vendedor'}
                                        </span>
                                    </div>
                                </div>
                                {selectedId === emp.id && <CheckCircle2 className="h-4 w-4 text-indigo-400" />}

                                {selectedId === emp.id && (
                                    <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/20 to-transparent pointer-events-none" />
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* DIREITA: FORMULÁRIO */}
            <div className="flex-1 bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl shadow-xl flex flex-col overflow-hidden">
                <div className="bg-slate-900/60 px-6 py-4 border-b border-white/10 shadow-sm shrink-0 backdrop-blur-md">
                    <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
                        {selectedId ? `Editando: ${formData.full_name}` : isCreatingNew ? 'Novo Cadastro' : 'Equipe & Acesso'}
                    </h2>
                </div>
                <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                    {!selectedId && !isCreatingNew ? (
                        <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-black/10 px-8 text-center">
                            <Users className="mb-4 h-10 w-10 text-slate-500" />
                            <h3 className="text-lg font-black text-slate-200">Nenhum colaborador selecionado</h3>
                            <p className="mt-2 max-w-md text-sm text-slate-400">
                                Escolha um nome na lista ao lado para editar ou clique em <span className="font-bold text-indigo-300">Novo</span> para cadastrar outro acesso.
                            </p>
                        </div>
                    ) : (
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* SEÇÃO 1: ACESSO */}
                        <div className={cardStyle}>
                            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
                            <h3 className="text-xs font-bold text-indigo-300 uppercase mb-4 flex items-center gap-2">
                                <Lock className="h-4 w-4" /> Credenciais
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="col-span-2">
                                    <label className={labelStyle}>Nome Completo</label>
                                    <div className="relative">
                                        <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                                        <input type="text" required value={formData.full_name} onChange={e => setFormData({ ...formData, full_name: e.target.value })} className={`${inputStyle} bg-slate-950/70 text-slate-100 pl-9`} style={{ backgroundColor: 'rgba(2, 6, 23, 0.7)', color: '#e2e8f0' }} placeholder="Ex: Fábio Silva" disabled={isSaving} />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelStyle}>Cargo / Função</label>
                                    <select value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value as EmployeeRole })} className={`${inputStyle} bg-slate-950/70 text-slate-100 [color-scheme:dark]`} style={{ colorScheme: 'dark', backgroundColor: '#020617', color: '#e2e8f0' }} disabled={isSaving}>
                                        <option value="vendedor">Vendedor (Padrão)</option>
                                        <option value="gerente">Gerente (Acesso Total)</option>
                                        <option value="tecnico">Técnico / Estoquista</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelStyle}>PIN (4 a 6 dígitos)</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                                        <input type="text" required inputMode="numeric" pattern="[0-9]{4,6}" minLength={4} value={formData.pin} onChange={e => setFormData({ ...formData, pin: e.target.value.replace(/\D/g, '') })} maxLength={6} className={`${inputStyle} bg-slate-950/70 text-slate-100 pl-9 tracking-widest`} style={{ backgroundColor: 'rgba(2, 6, 23, 0.7)', color: '#e2e8f0' }} placeholder="Digite um novo PIN" disabled={isSaving} />
                                        {selected && !/^[0-9]{4,6}$/.test(selected.pin) && (
                                            <p className="mt-1 text-xs text-amber-300">PIN bloqueado. Digite um novo PIN e clique em {selected.is_active ? 'Salvar dados' : 'Salvar e desbloquear'}.</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* SEÇÃO 2: COMISSÕES */}
                        <div className={cardStyle}>
                            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500"></div>
                            <h3 className="text-xs font-bold text-emerald-300 uppercase mb-4 flex items-center gap-2">
                                <Percent className="h-4 w-4" /> Comissões (%)
                            </h3>
                            
                            <label className="mb-4 flex items-start gap-3 text-sm text-slate-200">
                                <input type="checkbox" checked={formData.commission_on_collection} disabled={isSaving}
                                    onChange={e => setFormData({ ...formData, commission_on_collection: e.target.checked })}
                                    className="mt-1 accent-emerald-500" />
                                <span>Comissão da carteira no recebimento da parcela
                                    <small className="block text-slate-300">Nas vendas novas, o principal recebido usa a taxa Garantida nas vendas próprias. Para comissão global, valem as taxas globais configuradas.</small>
                                </span>
                            </label>
                            {/* ALERTA DE EXCLUSIVIDADE */}
                            {((formData.comm_rate_guaranteed || 0) > 0 || (formData.comm_rate_store_credit || 0) > 0) && ((formData.comm_rate_store_total || 0) > 0 || (formData.comm_rate_received || 0) > 0 || (formData.comm_rate_profit || 0) > 0) && (
                                <div className="col-span-full mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-400 font-bold flex items-center gap-2">
                                    <AlertCircle className="h-4 w-4" />
                                    Erro: Um colaborador não pode ter taxa Individual e Global ativas ao mesmo tempo. Zere uma das categorias.
                                </div>
                            )}

                            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                                <div className="col-span-full p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/20 shadow-inner">
                                    <div className="flex items-center justify-between mb-3">
                                        <p className="text-xs font-black text-emerald-300 uppercase tracking-widest">🚀 Vendas Próprias (Individual)</p>
                                        <span className="text-[9px] text-emerald-400/70 border border-emerald-500/20 px-2 py-0.5 rounded-full uppercase font-bold tracking-widest">Pagas por Venda</span>
                                    </div>
                                    <div className="flex gap-4">
                                        <div className="flex-1">
                                            <label className={labelStyle}>Garantida <span className="text-[8px] font-normal normal-case text-emerald-300/60 ml-1">(PIX, Dinheiro, Cartão)</span></label>
                                            <input type="number" step="0.01" disabled={isSaving || ((formData.comm_rate_store_total || 0) > 0 || (formData.comm_rate_received || 0) > 0 || (formData.comm_rate_profit || 0) > 0)} value={formData.comm_rate_guaranteed} onChange={e => setFormData({ ...formData, comm_rate_guaranteed: parseFloat(e.target.value) || 0 })} className={`${inputStyle} text-right disabled:opacity-50`} />
                                        </div>
                                        <div className="flex-1">
                                            <label className={labelStyle}>Risco <span className="text-[8px] font-normal normal-case text-emerald-300/60 ml-1">(Carnê Local, Crédito)</span></label>
                                            <input type="number" step="0.01" disabled={isSaving || ((formData.comm_rate_store_total || 0) > 0 || (formData.comm_rate_received || 0) > 0 || (formData.comm_rate_profit || 0) > 0)} value={formData.comm_rate_store_credit} onChange={e => setFormData({ ...formData, comm_rate_store_credit: parseFloat(e.target.value) || 0 })} className={`${inputStyle} text-right disabled:opacity-50`} />
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="col-span-full mt-2">
                                    <div className="flex items-center justify-between mb-3">
                                        <p className="text-xs font-black text-indigo-300 uppercase tracking-widest">🌍 Faturamento Global (Loja Inteira)</p>
                                        <span className="text-[9px] text-indigo-400/70 border border-indigo-500/20 px-2 py-0.5 rounded-full uppercase font-bold tracking-widest">Pagas no Mês</span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-lg shadow-inner">
                                        <div>
                                            <label className={labelStyle}>Total Vendido (Bruto)</label>
                                            <input type="number" step="0.01" disabled={isSaving || ((formData.comm_rate_guaranteed || 0) > 0 || (formData.comm_rate_store_credit || 0) > 0)} value={formData.comm_rate_store_total} onChange={e => setFormData({ ...formData, comm_rate_store_total: parseFloat(e.target.value) || 0 })} className={`${inputStyle} text-right border-indigo-500/30 focus:ring-indigo-500 disabled:opacity-50`} />
                                        </div>
                                        <div>
                                            <label className={labelStyle}>Valores Recebidos (Caixa)</label>
                                            <input type="number" step="0.01" disabled={isSaving || ((formData.comm_rate_guaranteed || 0) > 0 || (formData.comm_rate_store_credit || 0) > 0)} value={formData.comm_rate_received} onChange={e => setFormData({ ...formData, comm_rate_received: parseFloat(e.target.value) || 0 })} className={`${inputStyle} text-right border-indigo-500/30 focus:ring-indigo-500 disabled:opacity-50`} />
                                        </div>
                                        <div>
                                            <label className={labelStyle}>Lucro Bruto <span className="text-[8px] font-normal normal-case text-indigo-300/60 ml-1">(Venda - Custo)</span></label>
                                            <input type="number" step="0.01" disabled={isSaving || ((formData.comm_rate_guaranteed || 0) > 0 || (formData.comm_rate_store_credit || 0) > 0)} value={formData.comm_rate_profit} onChange={e => setFormData({ ...formData, comm_rate_profit: parseFloat(e.target.value) || 0 })} className={`${inputStyle} text-right border-indigo-500/30 focus:ring-indigo-500 disabled:opacity-50`} />
                                        </div>
                                        <p className="col-span-full text-[10px] text-indigo-200/50 mt-1 italic">
                                            ⚠️ Importante: Atribuir uma taxa global anula as comissões por venda individual (e vice-versa).
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-between items-center pt-4 border-t border-white/10">
                            {selected ? (
                                <button type={selected.is_active ? "button" : "submit"} name={selected.is_active ? "block" : "unlock"} onClick={selected.is_active ? () => handleBlock(selected) : undefined} disabled={isSaving} className="px-4 py-2 bg-white/5 border border-white/10 text-slate-400 hover:text-red-300 hover:bg-red-500/10 hover:border-red-500/30 rounded-lg font-bold text-xs shadow-sm transition-colors flex items-center gap-2">
                                    <Power className="h-4 w-4" /> {selected.is_active ? 'BLOQUEAR' : 'SALVAR E DESBLOQUEAR'}
                                </button>
                            ) : <div></div>}
                            <div className="flex items-center gap-2">
                                <button type="button" onClick={handleNew} disabled={isSaving} className="px-4 py-2 bg-white/10 hover:bg-white/20 text-indigo-200 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors border border-white/10 disabled:opacity-50">
                                    <Plus className="h-4 w-4" /> NOVO
                                </button>
                                <button type="submit" disabled={isSaving} className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold text-xs shadow-lg shadow-indigo-500/20 transition-transform active:scale-95 flex items-center gap-2 disabled:opacity-50 border border-white/10">
                                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                    SALVAR DADOS
                                </button>
                            </div>
                        </div>
                    </form>
                    )}
                </div>
                {!selectedId && !isCreatingNew && (
                    <div className="bg-slate-900/60 backdrop-blur-xl border-t border-white/10 p-3 shadow-[0_-5px_20px_rgba(0,0,0,0.2)] flex justify-end gap-2 z-20 shrink-0">
                        <button
                            type="button"
                            onClick={handleNew}
                            className="px-4 py-2 text-xs font-bold text-indigo-200 bg-white/10 hover:bg-white/20 border border-white/10 rounded-lg transition-colors flex items-center gap-2"
                        >
                            <Plus className="h-4 w-4" /> NOVO
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}

function PasswordManagement({ storeId }: { storeId: number }) {
    const [accounts, setAccounts] = useState<StoreAccessAccount[]>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(true)
    const [isSaving, startTransition] = useTransition()
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null)

    useEffect(() => {
        let active = true

        getStoreAccessAccounts(storeId).then(data => {
            if (!active) return
            setAccounts(data)
            setSelectedId(current => current || data[0]?.id || null)
            setLoading(false)
        })

        return () => {
            active = false
        }
    }, [storeId])

    const selectedAccount = accounts.find(account => account.id === selectedId)
    const passwordIsValid = newPassword.length >= 6
    const passwordsMatch = newPassword === confirmPassword

    const handleSelect = (account: StoreAccessAccount) => {
        setSelectedId(account.id)
        setNewPassword('')
        setConfirmPassword('')
        setFeedback(null)
    }

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setFeedback(null)

        if (!selectedAccount) {
            setFeedback({ type: 'error', message: 'Selecione uma conta de acesso.' })
            return
        }

        if (!passwordIsValid) {
            setFeedback({ type: 'error', message: 'A senha deve ter pelo menos 6 caracteres.' })
            return
        }

        if (!passwordsMatch) {
            setFeedback({ type: 'error', message: 'A confirmacao nao corresponde a nova senha.' })
            return
        }

        startTransition(async () => {
            const result = await updateStoreAccessPassword(storeId, selectedAccount.id, newPassword)
            setFeedback({
                type: result.success ? 'success' : 'error',
                message: result.message
            })

            if (result.success) {
                setNewPassword('')
                setConfirmPassword('')
            }
        })
    }

    const roleLabel = (role: string) => {
        if (role === 'manager') return 'Gerente'
        if (role === 'store_operator') return 'Operador da loja'
        if (role === 'admin') return 'Administrador'
        return role
    }

    return (
        <div className="mx-auto grid h-full max-w-6xl grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
            <section className="flex min-h-[520px] flex-col overflow-hidden rounded-xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-xl">
                <div className="border-b border-violet-500/20 bg-gradient-to-br from-violet-900/60 to-slate-900/60 p-4">
                    <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-violet-200">
                        <KeyRound className="h-5 w-5" /> Contas de login
                    </h2>
                    <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                        Estas contas entram pela tela inicial. Os PINs de vendedores continuam na aba Equipe & Acesso.
                    </p>
                </div>

                <div className="flex-1 space-y-2 overflow-y-auto p-2 custom-scrollbar">
                    {loading ? (
                        <div className="flex justify-center p-8">
                            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                        </div>
                    ) : accounts.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500">Nenhuma conta de login vinculada a esta loja.</p>
                    ) : accounts.map(account => (
                        <button
                            key={account.id}
                            type="button"
                            onClick={() => handleSelect(account)}
                            className={`w-full rounded-xl border p-3 text-left transition-all ${
                                selectedId === account.id
                                    ? 'border-violet-500/40 bg-violet-500/20 shadow-lg shadow-violet-500/10'
                                    : 'border-white/5 bg-white/5 hover:border-white/10 hover:bg-white/10'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-slate-200">{account.email}</p>
                                    <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                        {roleLabel(account.role)}
                                    </p>
                                </div>
                                {account.isCurrentUser && (
                                    <span className="shrink-0 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2 py-0.5 text-[8px] font-black uppercase text-cyan-300">
                                        Voce
                                    </span>
                                )}
                            </div>
                        </button>
                    ))}
                </div>
            </section>

            <section className="flex min-h-[520px] flex-col overflow-hidden rounded-xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-xl">
                <div className="border-b border-white/10 bg-slate-900/60 px-6 py-4">
                    <h2 className="flex items-center gap-2 text-lg font-bold text-slate-200">
                        <Lock className="h-5 w-5 text-violet-400" />
                        {selectedAccount ? `Alterar senha de ${selectedAccount.email}` : 'Troca de senha'}
                    </h2>
                </div>

                <div className="flex flex-1 items-center justify-center overflow-y-auto p-6 custom-scrollbar">
                    {!selectedAccount ? (
                        <div className="text-center">
                            <KeyRound className="mx-auto mb-4 h-10 w-10 text-slate-600" />
                            <p className="text-sm text-slate-400">Selecione uma conta para definir uma nova senha.</p>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="w-full max-w-xl space-y-5">
                            <div className={cardStyle}>
                                <div className="absolute left-0 top-0 h-full w-1 bg-violet-500" />
                                <div className="mb-5 flex items-start gap-3">
                                    <div className="rounded-xl border border-violet-500/20 bg-violet-500/10 p-3 text-violet-300">
                                        <Mail className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-black text-slate-200">{selectedAccount.email}</p>
                                        <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">
                                            {roleLabel(selectedAccount.role)}
                                            {selectedAccount.lastSignInAt
                                                ? ` · Ultimo acesso: ${new Date(selectedAccount.lastSignInAt).toLocaleString('pt-BR')}`
                                                : ' · Nunca acessou'}
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className={labelStyle}>Nova senha</label>
                                        <div className="relative">
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                value={newPassword}
                                                onChange={event => setNewPassword(event.target.value)}
                                                className={`${inputStyle} pr-11`}
                                                placeholder="Minimo de 6 caracteres"
                                                autoComplete="new-password"
                                                disabled={isSaving}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(current => !current)}
                                                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 transition-colors hover:text-slate-200"
                                                title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                            >
                                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <label className={labelStyle}>Confirmar nova senha</label>
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            value={confirmPassword}
                                            onChange={event => setConfirmPassword(event.target.value)}
                                            className={inputStyle}
                                            placeholder="Digite novamente"
                                            autoComplete="new-password"
                                            disabled={isSaving}
                                        />
                                    </div>

                                    <div className="flex flex-wrap gap-2 text-[9px] font-bold uppercase tracking-wider">
                                        <span className={`rounded-full border px-2 py-1 ${
                                            passwordIsValid
                                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                                : 'border-white/10 bg-white/5 text-slate-500'
                                        }`}>
                                            6+ caracteres
                                        </span>
                                        <span className={`rounded-full border px-2 py-1 ${
                                            confirmPassword && passwordsMatch
                                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                                : 'border-white/10 bg-white/5 text-slate-500'
                                        }`}>
                                            Senhas iguais
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {feedback && (
                                <div className={`rounded-xl border p-3 text-xs font-bold ${
                                    feedback.type === 'success'
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                        : 'border-red-500/30 bg-red-500/10 text-red-300'
                                }`}>
                                    {feedback.message}
                                </div>
                            )}

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={isSaving || !passwordIsValid || !passwordsMatch}
                                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-violet-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-500/20 transition-all hover:bg-violet-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                                    ALTERAR SENHA
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </section>
        </div>
    )
}

// --- COMPONENTE PRINCIPAL (COM ABAS) ---
export default function ConfigInterface({ storeId }: { storeId: number }) {
    const [activeTab, setActiveTab] = useState<'loja' | 'whatsapp' | 'horarios' | 'recursos' | 'equipe' | 'senhas'>('loja')
    const router = useRouter()
    const { preference } = useBackgroundPreference()

    return (
        <div className="relative flex flex-col h-[calc(100vh-64px)] bg-slate-950 overflow-hidden font-sans">

            {/* BACKGROUND PREMIUM */}
            <div className={`absolute inset-0 z-0 transition-opacity duration-1000 pointer-events-none ${preference === 'image' ? 'opacity-100' : 'opacity-0'}`}>
                <img src="/dashboard.jpg" alt="" className="absolute inset-0 w-full h-full object-cover opacity-40 blur-[2px]" />
                <div className="absolute inset-0 z-0 bg-gradient-to-b from-slate-950/50 via-slate-950/70 to-slate-950/95" />
            </div>

            {/* Header de Abas */}
            <div className="relative z-20 bg-slate-900/60 backdrop-blur-xl border-b border-white/10 px-6 flex items-center gap-6 shadow-lg shrink-0 overflow-x-auto">
                <button
                    onClick={() => router.back()}
                    className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-slate-400 hover:text-white transition-all active:scale-95"
                    title="Voltar"
                >
                    <ArrowLeft className="h-4 w-4" />
                </button>

                <div className="w-px h-8 bg-white/10"></div>

                <button
                    onClick={() => setActiveTab('loja')}
                    className={`py-4 text-[10px] font-black border-b-2 transition-colors flex items-center gap-2 uppercase tracking-[0.2em] ${activeTab === 'loja' ? 'border-indigo-500 text-indigo-300' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                >
                    <Store className="h-4 w-4" /> Dados da Loja
                </button>
                <button
                    onClick={() => setActiveTab('whatsapp')}
                    className={`py-4 text-[10px] font-black border-b-2 transition-colors flex items-center gap-2 uppercase tracking-[0.2em] ${activeTab === 'whatsapp' ? 'border-emerald-500 text-emerald-300' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                </button>
                <button
                    onClick={() => setActiveTab('horarios')}
                    className={`py-4 text-[10px] font-black border-b-2 transition-colors flex items-center gap-2 uppercase tracking-[0.2em] ${activeTab === 'horarios' ? 'border-amber-500 text-amber-300' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                >
                    <Clock className="h-4 w-4" /> Horários
                </button>
                <button
                    onClick={() => setActiveTab('recursos')}
                    className={`py-4 text-[10px] font-black border-b-2 transition-colors flex items-center gap-2 uppercase tracking-[0.2em] ${activeTab === 'recursos' ? 'border-cyan-500 text-cyan-300' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                >
                    <Sparkles className="h-4 w-4" /> Recursos
                </button>
                <button
                    onClick={() => setActiveTab('equipe')}
                    className={`py-4 text-[10px] font-black border-b-2 transition-colors flex items-center gap-2 uppercase tracking-[0.2em] ${activeTab === 'equipe' ? 'border-indigo-500 text-indigo-300' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                >
                    <Users className="h-4 w-4" /> Equipe & Acesso
                </button>
                <button
                    onClick={() => setActiveTab('senhas')}
                    className={`py-4 text-[10px] font-black border-b-2 transition-colors flex items-center gap-2 uppercase tracking-[0.2em] ${activeTab === 'senhas' ? 'border-violet-500 text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                >
                    <KeyRound className="h-4 w-4" /> Senhas
                </button>

                <div className="flex-1" />
                <BackgroundToggle />
            </div>

            <div className="relative z-10 flex-1 overflow-y-auto p-6 custom-scrollbar">
                {activeTab === 'loja' && <StoreDataForm storeId={storeId} />}
                {activeTab === 'whatsapp' && <WhatsAppChannelPanel storeId={storeId} />}
                {activeTab === 'horarios' && <StoreHoursPanel storeId={storeId} />}
                {activeTab === 'recursos' && <ResourcesForm storeId={storeId} />}
                {activeTab === 'equipe' && <TeamManagement storeId={storeId} />}
                {activeTab === 'senhas' && <PasswordManagement storeId={storeId} />}
            </div>
        </div>
    )
}
