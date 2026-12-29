import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  EXTERNAL_API_TIMEZONE,
  formatIsoInSaoPaulo,
  parseSalesQueryParams,
  serializeExternalSale,
  type RawExternalSaleRow,
} from '@/lib/external-sales-api'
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
  const parsed = parseSalesQueryParams(url.searchParams)
  if (!parsed.ok) {
    return jsonNoStore(
      {
        error: 'Bad Request',
        message: parsed.error,
        ...(parsed.details ? { details: parsed.details } : {}),
      },
      400
    )
  }

  const storeResolution = resolveAuthorizedStoreIds(auth.context, parsed.storeId)
  if (!storeResolution.ok) return storeResolution.response

  const targetStoreIds = storeResolution.storeIds
  const offset = (parsed.page - 1) * parsed.pageSize
  const rangeEnd = offset + parsed.pageSize - 1
  const generatedAtUtc = new Date().toISOString()

  const admin = createAdminClient()

  let query = (admin.from('vendas') as any)
    .select(
      'id, store_id, employee_id, status, valor_final, data_fechamento, created_at, updated_at, is_historical_import',
      { count: 'exact' }
    )
    .eq('tenant_id', auth.context.tenantId)
    .in('store_id', targetStoreIds)

  if (!parsed.includeHistorical) {
    query = query.eq('is_historical_import', false)
  }

  if (parsed.mode === 'updated_since') {
    // Incremental sync always returns all status transitions (closed, cancelled, returned, open)
    // so the consumer can upsert idempotently by order_number without deleting records.
    query = query
      .gte('updated_at', parsed.updatedSinceIso)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
  } else {
    if (parsed.includeNonClosed) {
      query = query.or(
        `and(data_fechamento.gte.${parsed.fromIso},data_fechamento.lte.${parsed.toIso}),and(data_fechamento.is.null,created_at.gte.${parsed.fromIso},created_at.lte.${parsed.toIso})`
      )
    } else {
      query = query
        .eq('status', 'Fechada')
        .gte('data_fechamento', parsed.fromIso)
        .lte('data_fechamento', parsed.toIso)
    }
    query = query
      .order('data_fechamento', { ascending: true, nullsFirst: false })
      .order('id', { ascending: true })
  }

  const { data: rowsData, count, error: salesError } = await query.range(offset, rangeEnd)

  if (salesError) {
    console.error('[external-api/v1/sales] Failed to query sales:', salesError.message)
    return jsonNoStore(
      { error: 'Internal Server Error', message: 'Failed to load sales data.' },
      500
    )
  }

  const rows = (rowsData ?? []) as RawExternalSaleRow[]
  const total = typeof count === 'number' ? count : rows.length
  const totalPages = total === 0 ? 0 : Math.ceil(total / parsed.pageSize)

  const sellerIds = Array.from(
    new Set(
      rows
        .map((row) => row.employee_id)
        .filter((id): id is number => id !== null && id !== undefined)
        .map((id) => Number(id))
    )
  )

  const sellerNameMap = new Map<number, string>()
  if (sellerIds.length > 0) {
    const { data: sellersData, error: sellersError } = await admin
      .from('employees')
      .select('id, full_name')
      .in('store_id', targetStoreIds)
      .in('id', sellerIds)

    if (sellersError) {
      console.error('[external-api/v1/sales] Failed to query seller names:', sellersError.message)
      return jsonNoStore(
        { error: 'Internal Server Error', message: 'Failed to resolve seller names.' },
        500
      )
    }

    for (const seller of (sellersData ?? []) as Array<{ id: number; full_name: string }>) {
      sellerNameMap.set(Number(seller.id), seller.full_name)
    }
  }

  let earliestClosedAt: string | null | undefined = undefined
  if (parsed.page === 1) {
    let earliestQuery = (admin.from('vendas') as any)
      .select('data_fechamento')
      .eq('tenant_id', auth.context.tenantId)
      .in('store_id', targetStoreIds)
      .not('data_fechamento', 'is', null)

    if (!parsed.includeHistorical) {
      earliestQuery = earliestQuery.eq('is_historical_import', false)
    }

    const { data: earliestData } = await earliestQuery
      .order('data_fechamento', { ascending: true })
      .limit(1)
      .maybeSingle()

    const rawEarliest = (earliestData as { data_fechamento?: string | null } | null)?.data_fechamento ?? null
    earliestClosedAt = rawEarliest ? formatIsoInSaoPaulo(rawEarliest) : null
  }

  const data = rows.map((row) =>
    serializeExternalSale(row, auth.context.storeNameMap, sellerNameMap)
  )

  const maxUpdatedAt =
    rows.length > 0
      ? rows.reduce<string | null>((latest, row) => {
          const candidate = row.updated_at ?? row.data_fechamento ?? row.created_at
          if (!candidate) return latest
          if (!latest) return candidate
          return new Date(candidate).getTime() > new Date(latest).getTime() ? candidate : latest
        }, null)
      : null

  return jsonNoStore({
    meta: {
      mode: parsed.mode,
      timezone: EXTERNAL_API_TIMEZONE,
      store_ids: targetStoreIds,
      ...(parsed.mode === 'updated_since'
        ? { updated_since: formatIsoInSaoPaulo(parsed.updatedSinceIso) }
        : { from: parsed.from, to: parsed.to }),
      include_historical: parsed.includeHistorical,
      include_non_closed: parsed.mode === 'updated_since' ? true : parsed.includeNonClosed,
      page: parsed.page,
      page_size: parsed.pageSize,
      total,
      total_pages: totalPages,
      has_more: offset + rows.length < total,
      ...(earliestClosedAt !== undefined ? { earliest_closed_at: earliestClosedAt } : {}),
      max_updated_at: maxUpdatedAt ? formatIsoInSaoPaulo(maxUpdatedAt) : null,
      generated_at: formatIsoInSaoPaulo(generatedAtUtc),
    },
    data,
  })
}
