'use server'

import { revalidatePath } from 'next/cache'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { Database, Json } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import { syncStoreFiscalData } from './fiscal.actions'
import { getStoreModules, StoreSettings } from '@/lib/store-modules'
import { evaluateStoreFiscalSync } from '@/lib/fiscal-certificate'
import { sanitizeAiSuggestionConfig } from '@/lib/ai-suggestion-config'
import { getStoreLogoPublicUrl, STORE_LOGOS_BUCKET } from '@/lib/store-logo'
import { isSicrediPilotStoreCnpj } from '@/lib/pix/sicredi-availability'

const StoreProfileSchema = z.object({
    id: z.coerce.number(),
    name: z.string().min(2, "Nome Fantasia é obrigatório"),
    razao_social: z.string().optional().nullable(),
    cnpj: z.string().optional().nullable(),
    inscricao_estadual: z.string().optional().nullable(),
    whatsapp: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    email: z.string().email().optional().or(z.literal('')).nullable(),
    website: z.string().optional().nullable(),
    cep: z.string().optional().nullable(),
    street: z.string().optional().nullable(),
    number: z.string().optional().nullable(),
    neighborhood: z.string().optional().nullable(),
    city: z.string().optional().nullable(),
    state: z.string().length(2).optional().or(z.literal('')).nullable(),
    pix_key: z.string().optional().nullable(),
    pix_city: z.string().optional().nullable(),
    csc_homologacao: z.string().optional().nullable(),
    csc_id_homologacao: z.string().optional().nullable(),
    csc_producao: z.string().optional().nullable(),
    csc_id_producao: z.string().optional().nullable(),
    nfce_serie: z.coerce.number().int().min(1).max(999).optional().nullable(),
    nfe_serie: z.coerce.number().int().min(1).max(999).optional().nullable(),
    codigo_municipio_ibge: z.string()
        .refine(value => !value || /^\d{7}$/.test(value), "Codigo IBGE deve ter 7 digitos")
        .optional()
        .nullable(),
    regime_tributario: z.string().optional().nullable(),
    contador_email: z.string().email().optional().or(z.literal('')).nullable(),
})

export type StoreActionResult = {
    success: boolean
    message: string
}

const STORE_LOGO_MAX_BYTES = 5 * 1024 * 1024
const STORE_LOGO_TYPES = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
} as const

type ProfileRow = Database['public']['Tables']['profiles']['Row']
type StoreRow = Database['public']['Tables']['stores']['Row']
type StoreUpdatePayload = Database['public']['Tables']['stores']['Update']
type StorePublicRow = Pick<StoreRow, 'name' | 'tenant_id' | 'settings'>
type TenantRow = { name: string | null }
type QueryError = { message: string }
type SingleResult<T> = Promise<{ data: T | null; error: QueryError | null }>
type StoreSelectBuilder<T> = {
    eq: (column: string, value: number) => {
        single: () => SingleResult<T>
    }
}
type StoreTableApi = {
    select: (columns: string) => StoreSelectBuilder<StoreRow> & StoreSelectBuilder<StorePublicRow>
    update: (values: StoreUpdatePayload) => {
        eq: (column: string, value: number) => Promise<{ error: QueryError | null }>
    }
}
type TenantTableApi = {
    select: (columns: string) => {
        eq: (column: string, value: string) => {
            single: () => SingleResult<TenantRow>
        }
    }
}

function toErrorMessage(error: unknown, fallback: string) {
    return error instanceof Error ? error.message : fallback
}

function onlyDigits(value: FormDataEntryValue | null) {
    return String(value ?? '').replace(/\D/g, '')
}

function normalizeTextValue(value: FormDataEntryValue | null) {
    const normalized = String(value ?? '').trim()
    return normalized || null
}

function hasValidImageSignature(bytes: Uint8Array, mimeType: keyof typeof STORE_LOGO_TYPES) {
    if (mimeType === 'image/png') {
        return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10]
            .every((value, index) => bytes[index] === value)
    }
    if (mimeType === 'image/jpeg') {
        return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    }
    return bytes.length >= 12
        && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
        && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
}

import {
    loadStoreAiConfigCatalogDataInternal,
    loadStoreAiSuggestionConfigInternal,
    loadStoreRowInternal,
} from '@/lib/server/store-ai-config.internal'

export async function getStoreProfile(storeId: number): Promise<StoreRow | null> {
    if (!Number.isSafeInteger(storeId) || storeId <= 0) return null

    try {
        const { data: { user } } = await createClient().auth.getUser()
        if (!user) return null

        const profile = await getProfileByAdmin(user.id) as ProfileRow | null
        if (!profile?.tenant_id || !profile.role || ['tower_user', 'platform_admin'].includes(profile.role)) return null
        if (profile.role !== 'admin' && profile.store_id !== storeId) return null

        const data = await loadStoreRowInternal(storeId)
        return data?.tenant_id === profile.tenant_id ? data : null
    } catch {
        return null
    }
}

export async function updateStoreProfile(
    _prevState: StoreActionResult | null,
    formData: FormData
): Promise<StoreActionResult> {
    const supabase = createClient()
    const {
        data: { user }
    } = await supabase.auth.getUser()

    if (!user) {
        return { success: false, message: 'Sem permissão.' }
    }

    const profile = await getProfileByAdmin(user.id) as ProfileRow | null
    if (!profile) {
        return { success: false, message: 'Perfil não encontrado.' }
    }

    const storeId = parseInt(formData.get('id') as string, 10)
    if (!profile.tenant_id || !Number.isSafeInteger(storeId) || storeId <= 0) {
        return { success: false, message: 'Acesso negado.' }
    }
    if (profile.role !== 'admin' && profile.role !== 'manager') {
        return { success: false, message: 'Permissão negada. Apenas gerentes alteram dados da loja.' }
    }
    if (profile.role !== 'admin' && profile.store_id !== storeId) {
        return { success: false, message: 'Acesso negado.' }
    }

    const rawData = {
        id: formData.get('id'),
        name: normalizeTextValue(formData.get('name')),
        razao_social: normalizeTextValue(formData.get('razao_social')),
        cnpj: onlyDigits(formData.get('cnpj')),
        inscricao_estadual: onlyDigits(formData.get('inscricao_estadual')),
        whatsapp: normalizeTextValue(formData.get('whatsapp')),
        phone: normalizeTextValue(formData.get('phone')),
        email: normalizeTextValue(formData.get('email')),
        website: normalizeTextValue(formData.get('website')),
        cep: onlyDigits(formData.get('cep')),
        street: normalizeTextValue(formData.get('street')),
        number: normalizeTextValue(formData.get('number')),
        neighborhood: normalizeTextValue(formData.get('neighborhood')),
        city: normalizeTextValue(formData.get('city')),
        state: String(formData.get('state') ?? '').trim().toUpperCase(),
        pix_key: normalizeTextValue(formData.get('pix_key')),
        pix_city: normalizeTextValue(formData.get('pix_city')),
        csc_homologacao: normalizeTextValue(formData.get('csc_homologacao')),
        csc_id_homologacao: normalizeTextValue(formData.get('csc_id_homologacao')),
        csc_producao: normalizeTextValue(formData.get('csc_producao')),
        csc_id_producao: normalizeTextValue(formData.get('csc_id_producao')),
        nfce_serie: formData.get('nfce_serie'),
        nfe_serie: formData.get('nfe_serie'),
        codigo_municipio_ibge: onlyDigits(formData.get('codigo_municipio_ibge')),
        regime_tributario: normalizeTextValue(formData.get('regime_tributario')),
        contador_email: normalizeTextValue(formData.get('contador_email')),
    }
    const validated = StoreProfileSchema.safeParse(rawData)
    if (!validated.success) {
        return { success: false, message: 'Dados inválidos. Verifique os campos.' }
    }

    const { id, ...validatedData } = validated.data
    const updateData: StoreUpdatePayload = { ...validatedData }
    const storesTable = createAdminClient().from('stores') as unknown as StoreTableApi

    try {
        const currentStore = await getStoreProfile(id)
        if (!currentStore) {
            return { success: false, message: 'Loja nao encontrada.' }
        }
        const certFile = formData.get('certificate_file')
        const certificateFile = certFile instanceof File && certFile.size > 0 ? certFile : null
        const certificatePasswordRaw = formData.get('certificate_password')
        const certificatePassword = typeof certificatePasswordRaw === 'string' && certificatePasswordRaw.trim()
            ? certificatePasswordRaw
            : null

        if (certificateFile && !certificatePassword) {
            return { success: false, message: 'Informe a senha do certificado digital para enviá-lo.' }
        }
        if (certificateFile && !updateData.cnpj) {
            return { success: false, message: 'Informe o CNPJ da loja para enviar o certificado digital.' }
        }

        const fiscalModuleEnabled = getStoreModules(currentStore.settings as StoreSettings | null).fiscal
        const syncDecision = evaluateStoreFiscalSync({
            current: currentStore,
            next: updateData,
            hasCertificateUpload: Boolean(certificateFile),
            fiscalModuleEnabled,
        })

        let syncedWithFiscal = false
        let fiscalSyncPendingWarning = false

        if (syncDecision.shouldSync && updateData.cnpj) {
            const syncResult = await syncStoreFiscalData(
                { ...currentStore, ...updateData, cnpj: updateData.cnpj },
                certificateFile,
                certificatePassword
            )

            if (!syncResult.success) {
                const errors = syncResult.results
                    .filter((result: { success: boolean }) => !result.success)
                    .map((result: { env?: string, error?: string }) =>
                        `${result.env ? `${result.env}: ` : ''}${result.error || 'falha desconhecida'}`
                    )
                console.error('Erro na sincronizacao fiscal:', syncResult.results)
                if (syncDecision.requireSuccess) {
                    return {
                        success: false,
                        message: `A loja nao foi salva porque a sincronizacao fiscal falhou. ${errors.join(' | ')}`
                    }
                }
                fiscalSyncPendingWarning = true
            } else {
                syncedWithFiscal = true
                if (syncResult.thumbprint) {
                    updateData.certificate_thumbprint = syncResult.thumbprint
                    updateData.certificate_valid_until = syncResult.valid_until ?? null
                }
            }
        }

        const { error: updateError } = await storesTable
            .update(updateData)
            .eq('id', id)
        if (updateError) {
            throw new Error(updateError.message)
        }

        revalidatePath(`/dashboard/loja/${id}/config`)
        revalidatePath(`/dashboard/loja/${id}`)
        revalidatePath(`/dashboard/loja/${id}`, 'layout')
        revalidatePath(`/dashboard/loja/${id}/avaliacao`)
        if (syncedWithFiscal) {
            return { success: true, message: 'Dados da loja atualizados e sincronizados com a Nuvem Local!' }
        }
        if (fiscalSyncPendingWarning) {
            return {
                success: true,
                message: 'Dados da loja salvos localmente! A sincronização com a Nuvem Local ficou pendente até cadastrar o certificado digital.'
            }
        }
        return { success: true, message: 'Dados da loja atualizados!' }
    } catch (error: unknown) {
        return { success: false, message: toErrorMessage(error, 'Erro ao atualizar loja.') }
    }
}

export async function getStorePublicProfile(storeId: number) {
    const storesTable = createAdminClient().from('stores') as unknown as StoreTableApi

    try {
        const { data } = await storesTable
            .select('name, tenant_id, settings')
            .eq('id', storeId)
            .single()

        if (!data) return null

        const settings = (data.settings || null) as StoreSettings | null
        const logoUrl = getStoreLogoPublicUrl(settings?.logo)
        return { name: data.name, tenant_id: data.tenant_id, logo_url: logoUrl }
    } catch {
        return null
    }
}

export async function getTenantName(tenantId: string) {
    const tenantsTable = createAdminClient().from('tenants') as unknown as TenantTableApi

    try {
        const { data } = await tenantsTable
            .select('name')
            .eq('id', tenantId)
            .single()

        return data?.name || null
    } catch {
        return null
    }
}

export async function updateStoreSettings(storeId: number, newSettings: Partial<StoreSettings>): Promise<StoreActionResult> {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        return { success: false, message: 'Sem permissão.' }
    }

    const profile = await getProfileByAdmin(user.id) as ProfileRow | null
    if (!profile) {
        return { success: false, message: 'Perfil não encontrado.' }
    }

    if (!profile.tenant_id) {
        return { success: false, message: 'Perfil sem empresa vinculada.' }
    }

    if (profile.role !== 'admin' && profile.role !== 'manager') {
        return { success: false, message: 'Permissão negada. Apenas gerentes alteram recursos da loja.' }
    }

    if (profile.role !== 'admin' && profile.store_id !== storeId) {
        return { success: false, message: 'Acesso negado.' }
    }

    try {
        const currentStore = await getStoreProfile(storeId)
        if (!currentStore || currentStore.tenant_id !== profile.tenant_id) {
            return { success: false, message: 'Loja não encontrada.' }
        }

        for (const key of ['lab_default_vs','lab_default_multi'] as const) {
            const id = newSettings[key]
            if (id === undefined || id === null) continue
            if (!Number.isSafeInteger(id) || id <= 0) return {success:false,message:'Laboratório inválido.'}
            const {data:lab} = await (createAdminClient().from('store_laboratories') as any)
                .select('id').eq('store_id',storeId).eq('id',id).eq('active',true).maybeSingle()
            if (!lab) return {success:false,message:'Escolha um laboratório ativo desta loja.'}
        }
        if ('lab_board' in newSettings && typeof newSettings.lab_board !== 'boolean') {
            return {success:false, message:'Opção de quadro inválida.'}
        }
        if ('has_own_lab' in newSettings && typeof newSettings.has_own_lab !== 'boolean') {
            return {success:false, message:'Opção de laboratório inválida.'}
        }
        if ('pre_attendance_enabled' in newSettings) {
            if (typeof newSettings.pre_attendance_enabled !== 'boolean') return { success: false, message: 'Opção de pré-atendimento inválida.' }
            if (newSettings.pre_attendance_enabled) {
                const { error } = await (createAdminClient() as any).from('pre_sales').select('id,evaluation_id').eq('store_id', storeId).limit(1)
                if (error) return { success: false, message: 'Estrutura de pré-atendimento indisponível. Confira a migração do banco.' }
            }
        }

        if ('installment_late_rates' in newSettings && !z.object({
            fine: z.number().finite().min(0).max(2).multipleOf(0.01),
            monthly: z.number().finite().min(0).max(1).multipleOf(0.01),
        }).strict().safeParse(newSettings.installment_late_rates).success) {
            return { success: false, message: 'Informe multa de 0 a 2% e juros mensais de 0 a 1%, com até duas casas decimais.' }
        }
        if (newSettings.pix_provider === 'sicredi' && !isSicrediPilotStoreCnpj(currentStore.cnpj)) {
            return { success: false, message: 'A integração Pix Sicredi está liberada somente para a Ótica Ocular.' }
        }

        const { error: updateError } = await (createAdminClient() as any).rpc('merge_store_settings_atomic', {
            p_user_id: user.id,
            p_store_id: storeId,
            p_tenant_id: profile.tenant_id,
            p_patch: newSettings as unknown as Json,
        })

        if (updateError) {
            return { success: false, message: `Erro ao salvar recursos: ${updateError.message}` }
        }

        revalidatePath(`/dashboard/loja/${storeId}/config`)
        revalidatePath(`/dashboard/loja/${storeId}`, 'layout')
        revalidatePath(`/dashboard/loja/${storeId}/vendas`, 'layout')
        return { success: true, message: 'Recursos atualizados!' }
    } catch (error: unknown) {
        return { success: false, message: toErrorMessage(error, 'Erro ao atualizar recursos.') }
    }
}

import {
    AiSuggestionConfig, AiConfigCatalogInfo, AiConfigBrandsByCategory,
} from '@/lib/types/ai-config.types'

// ================================================================
// AI SUGGESTION CONFIG
// ================================================================

export async function getAiSuggestionConfig(storeId: number): Promise<AiSuggestionConfig> {
    const store = await getStoreProfile(storeId)
    if (!store) {
        throw new Error('Acesso negado à loja.')
    }
    return loadStoreAiSuggestionConfigInternal(storeId)
}

export async function saveAiSuggestionConfig(
    storeId: number,
    config: AiSuggestionConfig
): Promise<StoreActionResult> {
    const sanitized = sanitizeAiSuggestionConfig(config)
    return updateStoreSettings(storeId, { ai_suggestion_config: sanitized as unknown as Json })
}

export async function uploadStoreLogo(
    storeId: number,
    formData: FormData
): Promise<StoreActionResult & { logoPath?: string, logoUrl?: string }> {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, message: 'Sem permissao.' }

    const profile = await getProfileByAdmin(user.id) as ProfileRow | null
    if (!profile?.tenant_id || (profile.role !== 'admin' && profile.role !== 'manager')) {
        return { success: false, message: 'Permissão negada.' }
    }
    if (profile.role !== 'admin' && profile.store_id !== storeId) {
        return { success: false, message: 'Acesso negado.' }
    }

    const logoFile = formData.get('logo')
    if (!(logoFile instanceof File) || logoFile.size === 0) {
        return { success: false, message: 'Selecione uma imagem.' }
    }
    if (logoFile.size > STORE_LOGO_MAX_BYTES) {
        return { success: false, message: 'A logo deve ter no maximo 5 MB.' }
    }

    const mimeType = logoFile.type as keyof typeof STORE_LOGO_TYPES
    const extension = STORE_LOGO_TYPES[mimeType]
    if (!extension) {
        return { success: false, message: 'Use uma imagem PNG, JPG ou WebP.' }
    }

    const bytes = new Uint8Array(await logoFile.arrayBuffer())
    if (!hasValidImageSignature(bytes, mimeType)) {
        return { success: false, message: 'O arquivo enviado nao e uma imagem valida.' }
    }

    const currentStore = await getStoreProfile(storeId)
    if (!currentStore) return { success: false, message: 'Loja nao encontrada.' }

    const logoPath = `stores/${storeId}/logo-${randomUUID()}.${extension}`
    const admin = createAdminClient()
    const { error: uploadError } = await admin.storage
        .from(STORE_LOGOS_BUCKET)
        .upload(logoPath, bytes, { contentType: mimeType, upsert: false })
    if (uploadError) return { success: false, message: `Erro ao enviar logo: ${uploadError.message}` }

    const { error: updateError } = await (admin as any).rpc('merge_store_settings_atomic', {
        p_user_id: user.id,
        p_store_id: storeId,
        p_tenant_id: profile.tenant_id,
        p_patch: { logo: logoPath } as unknown as Json,
    })
    if (updateError) return { success: false, message: `Erro ao salvar logo: ${updateError.message}` }

    revalidatePath(`/dashboard/loja/${storeId}/config`)
    revalidatePath(`/dashboard/loja/${storeId}`, 'layout')
    return {
        success: true,
        message: 'Logo atualizada!',
        logoPath,
        logoUrl: getStoreLogoPublicUrl(logoPath) || undefined,
    }
}

export async function getAiConfigCatalogData(storeId: number): Promise<{
    catalogs: AiConfigCatalogInfo[]
    brandsByCategory: AiConfigBrandsByCategory[]
}> {
    const store = await getStoreProfile(storeId)
    if (!store) {
        throw new Error('Acesso negado à loja.')
    }
    return loadStoreAiConfigCatalogDataInternal(storeId)
}

export async function saveStoreHoursConfig(
    storeId: number,
    config: any
): Promise<StoreActionResult> {
    return updateStoreSettings(storeId, { store_hours: config })
}
