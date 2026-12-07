import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authenticateTowerDevice } from '@/lib/server/tower-device-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type QueuedPreAttendanceRow = {
  id: string
  updated_at: string
  created_at: string
  created_by_name: string | null
  prescription_snapshot: unknown
  notes: string | null
  customer_id: number
  customers:
    | { id: number; full_name: string | null; fone_movel: string | null }
    | Array<{ id: number; full_name: string | null; fone_movel: string | null }>
    | null
}

function noStoreJson(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export async function GET(request: NextRequest) {
  const authentication = await authenticateTowerDevice(request)
  if (authentication.status === 'invalid') {
    return noStoreJson({ success: false, message: 'Credencial da Torre invalida.' }, 401)
  }
  if (authentication.status === 'unavailable') {
    return noStoreJson({ success: false, message: 'Autenticacao da Torre indisponivel.' }, 503)
  }

  const admin = createAdminClient({ noStore: true })
  const after = request.nextUrl.searchParams.get('after')
  if (after && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(after)) {
    return noStoreJson({ success: false, message: 'Cursor da fila invalido.' }, 400)
  }

  const query = (admin.from('tower_pre_attendances') as any)
    .select(
      'id, updated_at, created_at, created_by_name, prescription_snapshot, notes, customer_id, customers(id, full_name, fone_movel)',
    )
    .eq('store_id', authentication.device.storeId)
    .eq('tenant_id', authentication.device.tenantId)
    .eq('status', 'queued')
    .order('id', { ascending: true })
    .limit(51)
  const { data, error } = await (after ? query.gt('id', after) : query)

  if (error) {
    console.error('[Torre] Falha ao listar pre-atendimentos na fila:', error)
    return noStoreJson({ success: false, message: 'Nao foi possivel consultar a fila de pre-atendimentos.' }, 503)
  }

  const rows = (data || []) as QueuedPreAttendanceRow[]
  const page = rows.slice(0, 50)
  const items = page.flatMap((row) => {
    const relatedCustomer = Array.isArray(row.customers) ? row.customers[0] : row.customers
    if (!relatedCustomer?.id || !relatedCustomer.full_name) return []

    return [{
      id: row.id,
      updatedAt: row.updated_at,
      createdAt: row.created_at,
      createdByName: row.created_by_name,
      prescriptionSnapshot: row.prescription_snapshot ?? null,
      notes: row.notes,
      customer: {
        remoteCustomerId: relatedCustomer.id,
        fullName: relatedCustomer.full_name,
        mobilePhone: relatedCustomer.fone_movel || '',
      },
    }]
  })

  return noStoreJson({ success: true, items, nextCursor: rows.length > 50 ? page[49].id : null })
}
