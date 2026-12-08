// ARQUIVO: src/lib/actions/settings.actions.ts
'use server'

import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

// --- DEFINIÇÃO DO FORMATO DAS CONFIGURAÇÕES ---
export type StoreSettings = {
    print_receipt_template: 'thermal_80mm' | 'thermal_58mm' | 'a4_simple'
    print_os_template: 'a4_full' | 'a4_preprinted' | 'thermal_80mm'
    print_show_logo: boolean
    print_show_price_os: boolean
    custom_message_receipt?: string
}

// Valores padrão
const DEFAULT_SETTINGS: StoreSettings = {
    print_receipt_template: 'thermal_80mm',
    print_os_template: 'a4_full',
    print_show_logo: true,
    print_show_price_os: true,
    custom_message_receipt: 'Obrigado pela preferência!'
}

// --- 1. BUSCAR CONFIGURAÇÕES ---
export async function getStoreSettings(storeId: number): Promise<StoreSettings> {
    if (!Number.isSafeInteger(storeId) || storeId <= 0) return DEFAULT_SETTINGS

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return DEFAULT_SETTINGS

    const profile = await getProfileByAdmin(user.id) as { role?: string | null; store_id?: number | null; tenant_id?: string | null } | null
    if (!profile?.tenant_id) return DEFAULT_SETTINGS
    if (profile.role !== 'admin' && Number(profile.store_id) !== Number(storeId)) {
        return DEFAULT_SETTINGS
    }

    const supabaseAdmin = createAdminClient()

    try {
        const { data, error } = await (supabaseAdmin
            .from('stores') as any)
            .select('tenant_id, settings')
            .eq('id', storeId)
            .single()

        if (error || !data || data.tenant_id !== profile.tenant_id) return DEFAULT_SETTINGS

        const raw = (data.settings || {}) as Record<string, unknown>

        return {
            print_receipt_template: (raw.print_receipt_template as StoreSettings['print_receipt_template']) || DEFAULT_SETTINGS.print_receipt_template,
            print_os_template: (raw.print_os_template as StoreSettings['print_os_template']) || DEFAULT_SETTINGS.print_os_template,
            print_show_logo: typeof raw.print_show_logo === 'boolean' ? raw.print_show_logo : DEFAULT_SETTINGS.print_show_logo,
            print_show_price_os: typeof raw.print_show_price_os === 'boolean' ? raw.print_show_price_os : DEFAULT_SETTINGS.print_show_price_os,
            custom_message_receipt: typeof raw.custom_message_receipt === 'string' ? raw.custom_message_receipt : DEFAULT_SETTINGS.custom_message_receipt,
        }

    } catch (e) {
        console.error("Erro ao buscar settings:", e)
        return DEFAULT_SETTINGS
    }
}

// --- 2. SALVAR CONFIGURAÇÕES ---
const SettingsSchema = z.object({
    store_id: z.coerce.number(),
    print_receipt_template: z.enum(['thermal_80mm', 'thermal_58mm', 'a4_simple']),
    print_os_template: z.enum(['a4_full', 'a4_preprinted', 'thermal_80mm']),
    print_show_logo: z.coerce.boolean(),
    print_show_price_os: z.coerce.boolean(),
    custom_message_receipt: z.string().optional()
})

export async function updateStoreSettings(prevState: any, formData: FormData) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) return { success: false, message: 'Usuário não autenticado.' }
    
    // CORREÇÃO: Cast 'as any' para garantir acesso ao role
    const profile = await getProfileByAdmin(user.id) as any
    const role = profile?.role

    if (role !== 'admin' && role !== 'manager') {
        return { success: false, message: 'Permissão negada. Apenas gerentes alteram configurações.' }
    }
    if (!profile?.tenant_id) {
        return { success: false, message: 'Perfil sem empresa vinculada.' }
    }

    // Prepara dados
    const rawData = {
        store_id: formData.get('store_id'),
        print_receipt_template: formData.get('print_receipt_template'),
        print_os_template: formData.get('print_os_template'),
        print_show_logo: formData.get('print_show_logo') === 'on',
        print_show_price_os: formData.get('print_show_price_os') === 'on',
        custom_message_receipt: formData.get('custom_message_receipt')
    }

    const validated = SettingsSchema.safeParse(rawData)

    if (!validated.success) {
        return { success: false, message: 'Dados inválidos.' }
    }

    const { store_id, ...newSettings } = validated.data
    if (role !== 'admin' && Number(profile.store_id) !== store_id) {
        return { success: false, message: 'Acesso negado para esta loja.' }
    }

    const supabaseAdmin = createAdminClient()

    try {
        const { data: storeRow } = await (supabaseAdmin.from('stores') as any)
            .select('id, tenant_id')
            .eq('id', store_id)
            .maybeSingle()

        if (!storeRow || storeRow.tenant_id !== profile.tenant_id) {
            return { success: false, message: 'Loja não encontrada nesta empresa.' }
        }

        const { error: updateError } = await (supabaseAdmin as any).rpc('merge_store_settings_atomic', {
            p_user_id: user.id,
            p_store_id: store_id,
            p_tenant_id: profile.tenant_id,
            p_patch: newSettings,
        })

        if (updateError) {
            return { success: false, message: updateError.message || 'Erro ao salvar configurações.' }
        }

        revalidatePath(`/dashboard/loja/${store_id}/config`)
        revalidatePath(`/dashboard/loja/${store_id}`)
        revalidatePath(`/dashboard/loja/${store_id}`, 'layout')
        return { success: true, message: 'Configurações de impressão salvas!' }

    } catch (e: any) {
        return { success: false, message: e.message }
    }
}
