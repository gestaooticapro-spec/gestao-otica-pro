import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadStoreAiConfigCatalogDataInternal, loadStoreAiSuggestionConfigInternal } from '@/lib/server/store-ai-config.internal'
import { sanitizeAiSuggestionConfig } from '@/lib/ai-suggestion-config'
import type { AiSuggestionConfig } from '@/lib/types/ai-config.types'
import type { Json } from '@/lib/database.types'
import { authorizeTowerRemoteConfigSession } from '@/lib/server/tower-remote-config-session'

export const dynamic = 'force-dynamic'

const paramsSchema = z.object({ publicCode: z.string().regex(/^[A-Za-z0-9_-]{32}$/) })
type TowerRpcClient = {
  rpc: (
    fn: string,
    args: { p_store_id: number; p_patch: Json }
  ) => PromiseLike<{ data: Json | null; error: { message?: string } | null }>
}

function json(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } })
}

async function authorize(context: { params: Promise<{ publicCode: string }> }) {
  const parsed = paramsSchema.safeParse(await context.params)
  if (!parsed.success) return null
  const session = await authorizeTowerRemoteConfigSession(parsed.data.publicCode)
  return session ? { publicCode: parsed.data.publicCode, session } : null
}

export async function GET(_request: NextRequest, context: { params: Promise<{ publicCode: string }> }) {
  const authorization = await authorize(context)
  if (!authorization) return json({ error: 'Sessão comercial expirada.' }, 401)

  try {
    const [config, catalogData] = await Promise.all([
      loadStoreAiSuggestionConfigInternal(authorization.session.storeId),
      loadStoreAiConfigCatalogDataInternal(authorization.session.storeId),
    ])
    return json({ config, ...catalogData })
  } catch {
    return json({ error: 'Não foi possível carregar as decisões comerciais.' }, 503)
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ publicCode: string }> }) {
  const authorization = await authorize(context)
  if (!authorization) return json({ error: 'Sessão comercial expirada.' }, 401)

  let body: AiSuggestionConfig
  try { body = await request.json() as AiSuggestionConfig } catch { return json({ error: 'Configuração inválida.' }, 400) }

  try {
    const nextConfig = sanitizeAiSuggestionConfig(body)
    const admin = createAdminClient() as unknown as TowerRpcClient
    const { data, error } = await admin.rpc('merge_store_settings_service_atomic', {
      p_store_id: authorization.session.storeId,
      p_patch: { ai_suggestion_config: nextConfig } as unknown as Json,
    })
    if (error) {
      const status = typeof error.message === 'string' && /nao encontrada/i.test(error.message) ? 404 : 503
      return json(
        {
          error:
            status === 404
              ? 'Loja da Torre indisponível.'
              : 'Não foi possível salvar as decisões comerciais.',
        },
        status
      )
    }
    if (!data) return json({ error: 'Loja da Torre indisponível.' }, 404)

    revalidatePath(`/torre/${authorization.session.storeId}`)
    return json({ success: true, message: 'Decisões comerciais salvas.' })
  } catch {
    return json({ error: 'Configuração inválida.' }, 400)
  }
}
