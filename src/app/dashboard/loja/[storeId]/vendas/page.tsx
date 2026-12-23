// Caminho: src/app/dashboard/loja/[storeId]/vendas/page.tsx
import { getSalesList } from '@/lib/actions/vendas.actions'
import { operationalAccess } from '@/lib/server/operational-store'
import { stalledPreSales } from '@/lib/server/pre-sales'
import {
  getCurrentMonthDateRange,
  parseSalesHistoryStatusFilter,
} from '@/lib/sales-history-filters'
import StalledPreSales from '@/components/vendas/StalledPreSales'
import VendasListInterface from '@/components/vendas/VendasListInterface'

export const dynamic = 'force-dynamic'

export default async function VendasListPage(
  props: {
    params: Promise<{ storeId: string }>
    searchParams: Promise<{
      mode?: string
      page?: string
      inicio?: string
      fim?: string
      search?: string
      status?: string
    }>
  }
) {
  const searchParams = await props.searchParams
  const params = await props.params
  const storeId = parseInt(params.storeId)

  if (searchParams.mode === 'pre-atendimentos' || searchParams.mode === 'negociacoes') {
    const page = Number(searchParams.page)
    return (
      <StalledPreSales
        allOpen={searchParams.mode === 'negociacoes'}
        storeId={storeId}
        page={Number.isSafeInteger(page) && page > 0 ? page : 1}
      />
    )
  }

  // Recupera filtros da URL
  const mode = (searchParams.mode as 'pendencias' | 'historico') || 'pendencias'
  const defaultMonth = mode === 'historico' ? getCurrentMonthDateRange() : null
  const startDate = searchParams.inicio || defaultMonth?.startDate
  const endDate = searchParams.fim || defaultMonth?.endDate
  const search = searchParams.search
  const statusFilter = parseSalesHistoryStatusFilter(searchParams.status)

  const { db, tenantId } = await operationalAccess({ storeId })
  const { count } = await stalledPreSales(db, storeId, tenantId, true, true)
  // Busca dados filtrados
  const { data: vendas, success } = await getSalesList(storeId, { mode, startDate, endDate, search })

  return (
    <VendasListInterface
      preSales={count || 0}
      vendas={success ? (vendas as any[]) : []}
      storeId={storeId}
      mode={mode}
      startDate={startDate}
      endDate={endDate}
      statusFilter={statusFilter}
    />
  )
}
