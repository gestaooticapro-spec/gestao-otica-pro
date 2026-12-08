import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { getAiSuggestionConfig, saveAiSuggestionConfig, getAiConfigCatalogData } from '@/lib/actions/store.actions'
import { AiSuggestionConfig } from '@/lib/types/ai-config.types'

async function authorizeAiConfigRoute(storeId: number, requireManager: boolean) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
        return { ok: false as const, status: 401, error: 'Sessão expirada.' }
    }

    const profile = await getProfileByAdmin(user.id) as { tenant_id?: string | null; store_id?: number | null; role?: string | null } | null
    if (!profile?.tenant_id) {
        return { ok: false as const, status: 403, error: 'Perfil sem empresa vinculada.' }
    }
    if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) {
        return { ok: false as const, status: 403, error: 'Acesso negado à loja.' }
    }
    if (requireManager && profile.role !== 'admin' && profile.role !== 'manager') {
        return { ok: false as const, status: 403, error: 'Apenas gerentes alteram a configuração da loja.' }
    }

    const admin = createAdminClient()
    const { data: store } = await admin
        .from('stores')
        .select('id, tenant_id')
        .eq('id', storeId)
        .maybeSingle() as { data: { id: number; tenant_id: string | null } | null }
    if (!store || store.tenant_id !== profile.tenant_id) {
        return { ok: false as const, status: 403, error: 'Loja não encontrada na empresa.' }
    }

    return { ok: true as const }
}

export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ storeId: string }> }
) {
    const { storeId } = await params
    const id = parseInt(storeId, 10)
    if (!Number.isSafeInteger(id) || id <= 0) {
        return NextResponse.json({ error: 'Invalid storeId' }, { status: 400 })
    }

    const auth = await authorizeAiConfigRoute(id, false)
    if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    try {
        const [config, catalogData] = await Promise.all([
            getAiSuggestionConfig(id),
            getAiConfigCatalogData(id),
        ])

        return NextResponse.json({ config, ...catalogData })
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ storeId: string }> }
) {
    const { storeId } = await params
    const id = parseInt(storeId, 10)
    if (!Number.isSafeInteger(id) || id <= 0) {
        return NextResponse.json({ error: 'Invalid storeId' }, { status: 400 })
    }

    const auth = await authorizeAiConfigRoute(id, true)
    if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    try {
        const body = (await request.json()) as AiSuggestionConfig
        const result = await saveAiSuggestionConfig(id, body)

        if (!result.success) {
            return NextResponse.json({ error: result.message }, { status: 400 })
        }

        return NextResponse.json({ success: true, message: result.message })
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
