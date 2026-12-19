import type { createAdminClient } from './supabase/admin'
import type { Database } from './database.types'

type Tables = Database['public']['Tables']
type ReceiptInstallment = Pick<Tables['financiamento_parcelas']['Row'],
  'id' | 'financiamento_id' | 'numero_parcela' | 'data_vencimento' | 'data_pagamento' | 'valor_parcela'> & {
  financiamento_loja: Pick<Tables['financiamento_loja']['Row'],
    'id' | 'venda_id' | 'quantidade_parcelas' | 'valor_total_financiado'> & {
    customers: Pick<Tables['customers']['Row'], 'id' | 'full_name' | 'razao_social' | 'nome_fantasia' | 'cpf'>
  }
}

type ReceiptScope = {
  installmentIds: number[]
  saleId?: number
  storeId: number
  tenantId: string
}

// A segunda via acompanha o titular atual, mesmo após uma transferência.
export async function loadInstallmentHolder(
  db: ReturnType<typeof createAdminClient>,
  { installmentIds, saleId, storeId, tenantId }: ReceiptScope,
) {
  const ids = [...new Set(installmentIds)]
  if (!ids.length || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) return null

  const { data: rows, error } = await db.from('financiamento_parcelas')
    .select(`id, financiamento_id, numero_parcela, data_vencimento, data_pagamento, valor_parcela,
      financiamento_loja!inner(id, venda_id, quantidade_parcelas, valor_total_financiado,
        customers!inner(id, full_name, razao_social, nome_fantasia, cpf))`)
    .in('id', ids)
    .eq('store_id', storeId).eq('tenant_id', tenantId)
    .eq('financiamento_loja.store_id', storeId).eq('financiamento_loja.tenant_id', tenantId)
    .eq('financiamento_loja.customers.store_id', storeId).eq('financiamento_loja.customers.tenant_id', tenantId)
  if (error) throw error
  // Os tipos locais ainda não descrevem as relações aninhadas do carnê.
  const data = rows as ReceiptInstallment[] | null
  if (!data || data.length !== ids.length) return null

  // A ordem da consulta pode diferir da ordem de alocação do pagamento.
  const installment = data.find(row => row.id === ids[0])
  if (!installment || data.some(row => row.financiamento_id !== installment.financiamento_id)) return null
  const financing = installment.financiamento_loja
  if (!financing || (saleId != null && financing.venda_id !== saleId)) return null
  const customer = financing.customers
  const name = customer?.full_name?.trim() || customer?.razao_social?.trim() || customer?.nome_fantasia?.trim()
  if (!name) return null
  return { installment, financing, customer: { ...customer, full_name: name } }
}
