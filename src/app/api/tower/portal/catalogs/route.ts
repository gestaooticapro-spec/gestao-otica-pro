import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import {
  activateGlobalCatalogForTowerPortal,
  getGlobalCatalogOverviewForTowerPortal,
} from '@/lib/actions/global-catalog.actions'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({ versionId: z.string().uuid() }).strict()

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

  try {
    const overview = await getGlobalCatalogOverviewForTowerPortal(auth.storeId)
    return json({ success: true, overview })
  } catch {
    return json({ success: false, message: 'Nao foi possivel carregar as tabelas globais.' }, 503)
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) {
    return json({ success: false, message: auth.message }, auth.code === 'unauthenticated' ? 401 : 403)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ success: false, message: 'Selecione uma tabela valida.' }, 400)
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return json({ success: false, message: 'Selecione uma tabela valida.' }, 400)
  }

  const result = await activateGlobalCatalogForTowerPortal(auth.storeId, parsed.data.versionId)
  return json(result, result.success ? 200 : 400)
}
