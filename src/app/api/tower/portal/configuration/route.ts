import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import { readTowerRemoteConfig } from '@/lib/server/tower-remote-config'
import { normalizeTowerRemoteConfig, towerRemoteConfigSchema, type TowerRemoteConfig } from '@/lib/tower/remote-config'

export const dynamic = 'force-dynamic'

function json(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export async function GET() {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) {
    return json({ success: false, message: auth.message }, auth.code === 'unauthenticated' ? 401 : 403)
  }

  const config = await readTowerRemoteConfig(auth.storeId, auth.tenantId)
  if (!config) return json({ success: false, message: 'Configuracao da Torre indisponivel.' }, 503)

  return json({ success: true, storeId: auth.storeId, config })
}

export async function PUT(request: NextRequest) {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) {
    return json({ success: false, message: auth.message }, auth.code === 'unauthenticated' ? 401 : 403)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ success: false, message: 'Configuracao invalida.' }, 400)
  }

  const parsed = towerRemoteConfigSchema.safeParse(body)
  if (!parsed.success) {
    return json({ success: false, message: parsed.error.issues[0]?.message || 'Revise a configuracao.' }, 400)
  }

  const nextConfig = normalizeTowerRemoteConfig({
    tower_remote_config: { ...parsed.data, updatedAt: new Date().toISOString() },
  })

  const admin = createAdminClient() as unknown as {
    rpc: (name: 'set_tower_remote_config', args: { p_store_id: number; p_config: TowerRemoteConfig }) => PromiseLike<{ error: unknown }>
  }
  const { error } = await admin.rpc('set_tower_remote_config', {
    p_store_id: auth.storeId,
    p_config: nextConfig,
  })
  if (error) {
    return json({ success: false, message: 'Nao foi possivel publicar a configuracao na Torre.' }, 503)
  }

  revalidatePath('/torre/painel')
  revalidatePath(`/torre/${auth.storeId}`)
  return json({ success: true, message: 'Configuracao publicada na Torre.', config: nextConfig })
}
