import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatIsoInSaoPaulo } from '@/lib/external-sales-api'
import {
  authenticateExternalApiRequest,
  resolveAuthorizedStoreIds,
} from '@/lib/server/external-api-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(request: Request) {
  const auth = await authenticateExternalApiRequest(request)
  if (!auth.ok) return auth.response

  const url = new URL(request.url)

  const storeIdRaw = url.searchParams.get('store_id')?.trim() ?? ''
  let requestedStoreId: number | null = null
  if (storeIdRaw !== '') {
    if (!/^\d+$/.test(storeIdRaw)) {
      return jsonNoStore(
        { error: 'Bad Request', message: "Invalid integer value for 'store_id'." },
        400
      )
    }
    const parsed = Number(storeIdRaw)
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      return jsonNoStore(
        { error: 'Bad Request', message: "'store_id' must be a positive integer." },
        400
      )
    }
    requestedStoreId = parsed
  }

  const includeInactiveRaw = url.searchParams.get('include_inactive')?.trim().toLowerCase() ?? ''
  if (
    includeInactiveRaw !== '' &&
    includeInactiveRaw !== 'true' &&
    includeInactiveRaw !== 'false' &&
    includeInactiveRaw !== '1' &&
    includeInactiveRaw !== '0'
  ) {
    return jsonNoStore(
      {
        error: 'Bad Request',
        message: "Invalid boolean value for 'include_inactive'. Use true or false.",
      },
      400
    )
  }
  const includeInactive =
    includeInactiveRaw === '' || includeInactiveRaw === 'true' || includeInactiveRaw === '1'

  const storeResolution = resolveAuthorizedStoreIds(auth.context, requestedStoreId)
  if (!storeResolution.ok) return storeResolution.response

  const targetStoreIds = storeResolution.storeIds
  const admin = createAdminClient()

  // Strictly exclude pin and commission fields.
  let query = admin
    .from('employees')
    .select('id, store_id, full_name, role, is_active')
    .in('store_id', targetStoreIds)
    .order('store_id', { ascending: true })
    .order('id', { ascending: true })

  if (!includeInactive) {
    query = query.eq('is_active', true)
  }

  const { data, error } = await query

  if (error) {
    console.error('[external-api/v1/sellers] Failed to query sellers:', error.message)
    return jsonNoStore(
      { error: 'Internal Server Error', message: 'Failed to load sellers.' },
      500
    )
  }

  const sellers = (
    (data ?? []) as Array<{
      id: number
      store_id: number
      full_name: string
      role: 'vendedor' | 'gerente' | 'tecnico'
      is_active: boolean
    }>
  ).map((row) => {
    const storeId = Number(row.store_id)
    return {
      seller_id: Number(row.id),
      store_id: storeId,
      store_name: auth.context.storeNameMap.get(storeId) ?? null,
      seller_name: row.full_name,
      role: row.role,
      is_active: Boolean(row.is_active),
    }
  })

  return jsonNoStore({
    meta: {
      store_ids: targetStoreIds,
      include_inactive: includeInactive,
      total: sellers.length,
      generated_at: formatIsoInSaoPaulo(new Date().toISOString()),
    },
    data: sellers,
  })
}
