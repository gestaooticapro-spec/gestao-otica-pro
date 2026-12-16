// ARQUIVO: src/app/dashboard/loja/[storeId]/vendas/[vendaId]/experimental/page.tsx

import { preSalePage } from '@/lib/server/pre-sales'
import PreSaleWorkspace from '@/components/vendas/PreSaleWorkspace'
import { notFound, redirect } from 'next/navigation'
import { revalidatePath, unstable_noStore as noStore } from 'next/cache'
import { getVendaPageData } from '@/lib/actions/vendas.actions'
import { catalogSaleUnit } from '@/lib/server/catalog-sale-unit'
import VendaInterfaceExperimental from '@/components/vendas/VendaInterfaceExperimental'
import type { CatalogLensPrefill } from '@/components/vendas/AddItemFormExperimental'

type Props = {
    params: Promise<{ storeId: string; vendaId: string }>
    searchParams: Promise<{
        employee_id?: string
        employee_name?: string
        open_payment?: string
        open_product?: string
        catalog_offer_id?: string
        catalog_offer_name?: string
        catalog_offer_price?: string
        catalog_offer_lab?: string
        catalog_offer_version?: string
    }>
}

export default async function VendaPageExperimental(props: Props) {
    const params = await props.params;
    const searchParams = await props.searchParams
    noStore()

    const storeId = parseInt(params.storeId)
    const vendaId = parseInt(params.vendaId)

    if (isNaN(storeId) || isNaN(vendaId)) return notFound()

    const { success, data, message } = await getVendaPageData(vendaId, storeId)

    const catalogOfferPrice = Number(searchParams.catalog_offer_price)
    const initialCatalogLens: CatalogLensPrefill | null =
        searchParams.open_product === '1' &&
        searchParams.catalog_offer_id &&
        searchParams.catalog_offer_name &&
        Number.isFinite(catalogOfferPrice) &&
        catalogOfferPrice >= 0
            ? {
                globalOfferId: searchParams.catalog_offer_id,
                pairOnly: (await catalogSaleUnit(storeId, searchParams.catalog_offer_id)) === 'pair_only',
                displayName: searchParams.catalog_offer_name,
                originalPrice: catalogOfferPrice,
                laboratorio: searchParams.catalog_offer_lab || null,
                versao: searchParams.catalog_offer_version || null,
            }
            : null

    if (!success || !data || !data.venda) {
        const page = await preSalePage(storeId,vendaId)
        if (page) return <PreSaleWorkspace key={page.draft.id} page={page} initialCatalogLens={initialCatalogLens} />
        console.error('Erro venda:', message)
        return notFound()
    }

    if (data.venda.is_historical_import === true) {
        redirect(`/dashboard/loja/${storeId}/vendas/${vendaId}/historico-importado`)
    }

    const {
        venda,
        customer,
        employee,
        vendaItens,
        pagamentos,
        receiptOperations,
        serviceOrders,
        financiamento,
        storeSettings,
        dependentes,
        oftalmologistas,
        employees,
    } = data

    const handleDataReload = async () => {
        'use server'
        revalidatePath(`/dashboard/loja/${storeId}/vendas/${vendaId}/experimental`)
    }

    const isVendaFechadaOuCancelada = ['Fechada', 'Cancelada', 'Devolvida'].includes(venda.status)

    // FIX: Quitado = valor restante zerado E (não tem carnê OU todas parcelas do carnê pagas)
    const isQuitado = venda.valor_restante != null && Math.round(Number(venda.valor_restante) * 100) <= 0;

    return (
        <VendaInterfaceExperimental
            venda={venda}
            customer={customer}
            employee={employee}
            vendaItens={vendaItens}
            serviceOrders={serviceOrders}
            pagamentos={pagamentos}
            receiptOperations={receiptOperations}
            financiamento={financiamento}
            storeSettings={storeSettings}
            dependentes={dependentes}
            oftalmologistas={oftalmologistas}
            employees={employees}
            isQuitado={isQuitado}
            isVendaFechadaOuCancelada={isVendaFechadaOuCancelada}
            onDataReload={handleDataReload}
            initialCatalogLens={initialCatalogLens}
        />
    )
}
