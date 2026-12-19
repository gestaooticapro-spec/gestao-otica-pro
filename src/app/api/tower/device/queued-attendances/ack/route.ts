import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/database.types'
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
  const results: Array<{ sessionId: string; status: TowerAckStatus; claimVerified?: true }> = []
  const accepted = new Map<string, string>()

  let retryRequired = false
  const revision = request.nextUrl?.searchParams.get('revisions') === '1'
  for (const item of parsed.data.items) {
    const { data, error } = await (admin as any).rpc(revision?'ack_tower_interview_revision':'ack_tower_pre_attendance', {
      p_device_id: authentication.device.id,
      p_session_id: item.sessionId,
      p_local_customer_id: item.localCustomerId,
      p_expected_updated_at: item.expectedUpdatedAt,
    })

    if (error) {
      console.error('[Torre] Falha ao confirmar pre-atendimento:', {
        deviceId: authentication.device.id,
        sessionId: item.sessionId,
        error,
      })
      retryRequired = true
      continue
    }

    const status = (typeof data === 'string' ? data : 'not_found') as TowerAckStatus
    if (status === 'acked') accepted.set(item.sessionId.toLowerCase(), item.localCustomerId.toLowerCase())
    results.push({
      sessionId: item.sessionId,
      status,
    })
  }

  if (accepted.size) {
    // Builds anteriores da RPC tambem retornavam 'acked'. Exponha a prova
    // apenas quando a reivindicacao esta registrada na versao nova da tabela.
    const { data, error } = await admin.from('tower_pre_attendances')
      .select('id,claimed_local_customer_id').in('id', [...accepted.keys()])
      .eq('tenant_id', authentication.device.tenantId).eq('store_id', authentication.device.storeId)
      .eq('downloaded_by_device_id', authentication.device.id).eq('status', 'downloaded')
      .not('claimed_updated_at', 'is', null)

    if (error) retryRequired = true
    const claims = data as Array<Pick<Database['public']['Tables']['tower_pre_attendances']['Row'], 'id' | 'claimed_local_customer_id'>> | null
    const verified = new Set((claims ?? [])
      .filter(claim => claim.claimed_local_customer_id === accepted.get(claim.id))
      .map(claim => claim.id))
    for (const result of results) {
      if (result.status === 'acked' && verified.has(result.sessionId.toLowerCase())) result.claimVerified = true
    }
  }

  return noStoreJson({ success: !retryRequired, results }, retryRequired ? 503 : 200)
}
