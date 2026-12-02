import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authenticateTowerDevice } from '@/lib/server/tower-device-auth'
import { TowerAckRequestSchema, type TowerAckStatus } from '@/lib/tower/pre-attendance-contract'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function noStoreJson(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export async function POST(request: NextRequest) {
  const authentication = await authenticateTowerDevice(request)
  if (authentication.status === 'invalid') {
    return noStoreJson({ success: false, message: 'Credencial da Torre invalida.' }, 401)
  }
  if (authentication.status === 'unavailable') {
    return noStoreJson({ success: false, message: 'Autenticacao da Torre indisponivel.' }, 503)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return noStoreJson({ success: false, message: 'Corpo da requisicao invalido.' }, 400)
  }

  const parsed = TowerAckRequestSchema.safeParse(body)
  if (!parsed.success) {
    return noStoreJson({
      success: false,
      message: parsed.error.issues[0]?.message || 'Lista de confirmacao invalida.',
    }, 400)
  }

  const admin = createAdminClient({ noStore: true })
  const results: Array<{ sessionId: string; status: TowerAckStatus }> = []

  for (const item of parsed.data.items) {
    const { data, error } = await (admin as any).rpc('ack_tower_pre_attendance', {
      p_device_id: authentication.device.id,
      p_session_id: item.sessionId,
      p_local_customer_id: item.localCustomerId,
      p_expected_updated_at: item.expectedUpdatedAt ?? null,
    })

    if (error) {
      console.error('[Torre] Falha ao confirmar pre-atendimento:', {
        deviceId: authentication.device.id,
        sessionId: item.sessionId,
        error,
      })
      return noStoreJson({
        success: false,
        message: 'Nao foi possivel confirmar o recebimento dos pre-atendimentos.',
        results,
      }, 503)
    }

    const status = (typeof data === 'string' ? data : 'not_found') as TowerAckStatus
    results.push({
      sessionId: item.sessionId,
      status,
    })
  }

  return noStoreJson({ success: true, results })
}
