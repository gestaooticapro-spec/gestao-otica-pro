'use server'
import { loadInstallmentHolder } from '@/lib/installment-receipt-holder'
import { operationalAccess } from '@/lib/server/operational-store'


import { printedReceiptPaymentIds } from '@/lib/printed-receipt-payments'

export async function getReceiptPrintPaymentIds(installmentId: number): Promise<number[]> {
  const { db: supabase, storeId, tenantId } = await operationalAccess({table: 'financiamento_parcelas', id: installmentId})
  const { data: installmentPayments, error } = await (supabase.from('pagamentos') as any)
    .select('id, receipt_operation_id, created_at')
    .eq('parcela_id', installmentId).eq('store_id',storeId).eq('tenant_id',tenantId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw error

  const latestPayment = installmentPayments?.[installmentPayments.length - 1]
  const operationId = latestPayment?.receipt_operation_id == null
    ? null
    : Number(latestPayment.receipt_operation_id)
  let operationPayments: Array<{ id: number }> | null = null

  if (operationId) {
    const { data, error: operationError } = await (supabase.from('pagamentos') as any)
      .select('id')
      .eq('receipt_operation_id', operationId).eq('store_id',storeId).eq('tenant_id',tenantId)
      .order('id', { ascending: true })
    if (operationError) throw operationError
    operationPayments = data || []
  }

  return printedReceiptPaymentIds({
    installmentPayments: installmentPayments || [],
    operationPayments,
  })
}

export async function getDadosReciboParcela(parcelaId: number) {
  // Usamos AdminClient para garantir acesso aos dados (Bypass RLS)
  const { db: supabase, storeId, tenantId } = await operationalAccess({table: 'financiamento_parcelas', id: parcelaId})

  console.log(`[PRINT_DEBUG] 1. Iniciando busca ADMIN para parcela ID: ${parcelaId}`)

  try {
    const receipt = await loadInstallmentHolder(supabase, { installmentIds: [parcelaId], storeId, tenantId })
    if (!receipt) throw new Error('Não foi possível identificar o titular do carnê.')
    const { installment: parcela, financing, customer } = receipt

    // O valor da parcela pode ser alterado durante a baixa (por exemplo,
    // quando o pagamento inclui multa ou excedente). O recibo deve refletir
    // o recebimento real, registrado em pagamentos, e nao o saldo nominal.
    const { data: pagamentos } = await (supabase.from('pagamentos') as any)
      .select('valor_pago')
      .eq('parcela_id', parcelaId).eq('store_id',storeId).eq('tenant_id',tenantId)

    const valorRecebido = (pagamentos || []).reduce(
      (total: number, pagamento: any) => total + Number(pagamento.valor_pago || 0),
      0
    )

    // Conta total de parcelas do mesmo financiamento
    let totalParcelas = 1
    if (parcela.financiamento_id) {
      const { count } = await supabase
        .from('financiamento_parcelas')
        .select('*', { count: 'exact', head: true })
        .eq('financiamento_id', parcela.financiamento_id).eq('store_id',storeId).eq('tenant_id',tenantId)
      totalParcelas = count || 1
    }

    return {
      success: true,
      data: {
        num_parcela: parcela.numero_parcela,
        total_parcelas: totalParcelas,
        valor: valorRecebido > 0 ? Number(valorRecebido.toFixed(2)) : parcela.valor_parcela,
        vencimento: parcela.data_vencimento,
        pagamento: parcela.data_pagamento || new Date().toISOString(),
        is_reimpressao: false,
        nome_cliente: customer.full_name,
        venda_id: financing.venda_id
      }
    }

  } catch (error: any) {
    console.error('[PRINT_DEBUG] ERRO FATAL:', error)
    return { success: false, error: error.message }
  }
}
