import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  EXTERNAL_API_TIMEZONE,
  formatIsoInSaoPaulo,
} from '@/lib/external-sales-api'
import { authenticateExternalApiRequest } from '@/lib/server/external-api-auth'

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
  const includeHistoricalRaw = url.searchParams.get('include_historical')?.trim().toLowerCase() ?? ''
  if (
    includeHistoricalRaw !== '' &&
    includeHistoricalRaw !== 'true' &&
    includeHistoricalRaw !== 'false' &&
    includeHistoricalRaw !== '1' &&
    includeHistoricalRaw !== '0'
  ) {
    return jsonNoStore(
      {
        error: 'Bad Request',
        message: "Invalid boolean value for 'include_historical'. Use true or false.",
      },
      400
    )
  }
  const includeHistorical = includeHistoricalRaw === 'true' || includeHistoricalRaw === '1'

  const admin = createAdminClient()

  const results = await Promise.all(
    auth.context.allowedStoreIds.map(async (storeId) => {
      let query = (admin.from('vendas') as any)
        .select('data_fechamento')
        .eq('tenant_id', auth.context.tenantId)
        .eq('store_id', storeId)
        .not('data_fechamento', 'is', null)

      if (!includeHistorical) {
        query = query.eq('is_historical_import', false)
      }

      const { data, error } = await query
        .order('data_fechamento', { ascending: true })
        .limit(1)
        .maybeSingle()

      if (error) {
        throw new Error(`Store ${storeId}: ${error.message}`)
      }

      const rawEarliest = (data as { data_fechamento?: string | null } | null)?.data_fechamento ?? null

      return {
        store_id: storeId,
        store_name: auth.context.storeNameMap.get(storeId) ?? null,
        earliest_closed_at: rawEarliest ? formatIsoInSaoPaulo(rawEarliest) : null,
      }
    })
  ).catch((err: unknown) => {
    console.error('[external-api/v1/stores] Failed to query stores:', err)
    return null
  })

  if (!results) {
    return jsonNoStore(
      { error: 'Internal Server Error', message: 'Failed to load store metadata.' },
      500
    )
  }

  return jsonNoStore({
    meta: {
      timezone: EXTERNAL_API_TIMEZONE,
      include_historical: includeHistorical,
      total: results.length,
      generated_at: formatIsoInSaoPaulo(new Date().toISOString()),
    },
    data: results,
  })
}
