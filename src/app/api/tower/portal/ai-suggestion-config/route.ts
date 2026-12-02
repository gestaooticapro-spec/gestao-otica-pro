import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import { getAiConfigCatalogData, getAiSuggestionConfig } from '@/lib/actions/store.actions'
import { sanitizeAiSuggestionConfig } from '@/lib/ai-suggestion-config'
import type { AiSuggestionConfig } from '@/lib/types/ai-config.types'
import type { Json } from '@/lib/database.types'

export const dynamic = 'force-dynamic'

type StoreSettingsRow = { settings: Json | null }
type TowerStoresApi = {
  select: (columns: string) => {
    eq: (column: string, value: number) => {
      single: () => PromiseLike<{ data: StoreSettingsRow | null; error: unknown }>
    }
  }
  update: (values: { settings: Json }) => {
    eq: (column: string, value: number) => PromiseLike<{ error: unknown }>
  }
}

function json(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export async function GET() {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) {
    return json({ error: auth.message }, auth.code === 'unauthenticated' ? 401 : 403)
  }

  try {
    const [config, catalogData] = await Promise.all([
      getAiSuggestionConfig(auth.storeId),
      getAiConfigCatalogData(auth.storeId),
    ])
    return json({ config, ...catalogData })
  } catch {
    return json({ error: 'Nao foi possivel carregar as decisoes comerciais.' }, 503)
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) {
    return json({ error: auth.message }, auth.code === 'unauthenticated' ? 401 : 403)
  }

  let body: AiSuggestionConfig
  try {
    body = (await request.json()) as AiSuggestionConfig
  } catch {
    return json({ error: 'Configuracao invalida.' }, 400)
  }

  try {
    const nextConfig = sanitizeAiSuggestionConfig(body)
    const stores = createAdminClient().from('stores') as unknown as TowerStoresApi
    const { data: store, error: storeError } = await stores
      .select('settings')
      .eq('id', auth.storeId)
      .single()
    if (storeError || !store) return json({ error: 'Loja da Torre indisponivel.' }, 404)

    const currentSettings = store.settings && typeof store.settings === 'object' && !Array.isArray(store.settings)
      ? store.settings
      : {}
    const { error } = await stores
      .update({ settings: { ...currentSettings, ai_suggestion_config: nextConfig } as unknown as Json })
      .eq('id', auth.storeId)
    if (error) return json({ error: 'Nao foi possivel salvar as decisoes comerciais.' }, 503)

    revalidatePath('/torre/painel')
    revalidatePath(`/torre/${auth.storeId}`)
    return json({ success: true, message: 'Decisoes comerciais salvas.' })
  } catch {
    return json({ error: 'Configuracao invalida.' }, 400)
  }
}
