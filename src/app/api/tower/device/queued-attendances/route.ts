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
  const { data, error } = await (admin.from('tower_pre_attendances') as any)
    .select(
      'id, updated_at, created_at, created_by_name, prescription_snapshot, notes, customer_id, customers(id, full_name, fone_movel)',
    )
    .eq('store_id', authentication.device.storeId)
    .eq('tenant_id', authentication.device.tenantId)
    .eq('status', 'queued')
    .order('created_at', { ascending: true })
    .limit(50)

  if (error) {
    console.error('[Torre] Falha ao listar pre-atendimentos na fila:', error)
    return noStoreJson({ success: false, message: 'Nao foi possivel consultar a fila de pre-atendimentos.' }, 503)
  }

  const items = ((data || []) as QueuedPreAttendanceRow[]).flatMap((row) => {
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

  return noStoreJson({ success: true, items })
}
