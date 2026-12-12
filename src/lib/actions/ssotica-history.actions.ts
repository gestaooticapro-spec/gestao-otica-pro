'use server'

import { operationalAccess } from '@/lib/server/operational-store'

export type ArchiveQuery = { customerId: number } | { sale: string } | { anonymous: true }
export type ArchiveRow = {
    tipo: 'Parcela' | 'Venda' | 'Cancelamento'
    chave: string
    venda_origem: string | null
    situacao: string
    vencimento: string | null
    baixa: string | null
    valor: number | null
    recebido: number | null
    meio: string | null
    observacao: string | null
    itens: { descricao: string; quantidade: number | null; valor: number | null }[]
}

export async function getSsoticaHistory(storeId: number, filter: ArchiveQuery): Promise<ArchiveRow[]> {
    const { db, tenantId } = await operationalAccess({ storeId })
    let query = (db.from('ssotica_historico' as never) as any)
        .select('tipo,chave,venda_origem,situacao,vencimento,baixa,valor,recebido,meio,observacao,itens')
        .eq('store_id', storeId).eq('tenant_id', tenantId)
    if ('customerId' in filter && Number.isSafeInteger(filter.customerId) && filter.customerId > 0) {
        query = query.eq('customer_id', filter.customerId)
    } else if ('sale' in filter && /^\d{1,16}$/.test(filter.sale)) {
        query = query.eq('venda_origem', filter.sale)
    } else if ('anonymous' in filter && filter.anonymous === true) {
        query = query.eq('tipo', 'Venda').is('customer_id', null)
    } else {
        throw new Error('Consulta inválida.')
    }
    const { data, error } = await query.order('vencimento').order('tipo').order('chave')
    if (error) throw new Error('Falha ao consultar o histórico do SSÓtica.')
    return data ?? []
}
