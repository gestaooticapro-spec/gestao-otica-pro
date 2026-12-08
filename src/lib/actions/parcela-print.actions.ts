'use server'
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
    // ------------------------------------------------------------------
    // PASSO 1: Busca a Parcela
    // ------------------------------------------------------------------
    const { data: parcelaRaw, error: erroParcela } = await supabase
      .from('financiamento_parcelas')
      .select('*')
      .eq('id', parcelaId)
      .single()

    if (erroParcela || !parcelaRaw) {
      throw new Error('Parcela não encontrada ou inacessível.')
    }

    // CORREÇÃO DE TIPAGEM: Forçamos 'any' para o TS não bloquear o acesso às propriedades
    const parcela = parcelaRaw as any

    // ------------------------------------------------------------------
    // PASSO 2: Busca o Financiamento (Pai)
    // ------------------------------------------------------------------
    let vendaId = 0
    let finalCustomerId = parcela.customer_id

    if (parcela.financiamento_id) {
      const { data: financRaw, error: erroFinanc } = await supabase
        .from('financiamento_loja')
        .select('venda_id, customer_id')
        .eq('id', parcela.financiamento_id).eq('store_id',storeId).eq('tenant_id',tenantId)
        .single()

      if (financRaw) {
        const financ = financRaw as any

        vendaId = financ.venda_id

        if (financ.customer_id) {
          finalCustomerId = financ.customer_id
        }
        console.log(`[PRINT_DEBUG] 2. Financiamento OK. Venda: ${vendaId} | ClienteID: ${finalCustomerId}`)
      }
    }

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

    // ------------------------------------------------------------------
    // PASSO 3: Busca o Nome do Cliente (Agora com permissão total e ID garantido)
    // ------------------------------------------------------------------
    let nomeCliente = 'Cliente não identificado'

    if (finalCustomerId) {
      const { data: clienteRaw } = await supabase
        .from('customers')
        .select('full_name')
        .eq('id', finalCustomerId).eq('store_id',storeId).eq('tenant_id',tenantId)
        .single()

      if (clienteRaw) {
        // CORREÇÃO DE TIPAGEM
        const cliente = clienteRaw as any

        nomeCliente = cliente.full_name
        console.log(`[PRINT_DEBUG] 3. Cliente encontrado: ${nomeCliente}`)
      } else {
        console.warn(`[PRINT_DEBUG] Cliente ID ${finalCustomerId} não encontrado mesmo como Admin.`)
      }
    }

    // ------------------------------------------------------------------
    // RETORNO
    // ------------------------------------------------------------------
    return {
      success: true,
      data: {
        num_parcela: parcela.numero_parcela,
        total_parcelas: totalParcelas,
        valor: valorRecebido > 0 ? Number(valorRecebido.toFixed(2)) : parcela.valor_parcela,
        vencimento: parcela.data_vencimento,
        pagamento: parcela.data_pagamento || new Date().toISOString(),
        is_reimpressao: false,
        nome_cliente: nomeCliente,
        venda_id: vendaId
      }
    }

  } catch (error: any) {
    console.error('[PRINT_DEBUG] ERRO FATAL:', error)
    return { success: false, error: error.message }
  }
}
