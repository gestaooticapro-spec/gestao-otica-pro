import 'server-only'

import { createAdminClient } from '@/lib/supabase/admin'
import { commissionSaleBase } from '@/lib/commission-base'

type CommissionGenerationMode = 'closed_only' | 'open_or_closed'
type CommissionStage = 'provisional' | 'final'
async function getCommissionGenerationMode(storeId: number): Promise<CommissionGenerationMode> {
    const supabase = createAdminClient()

    const { data } = await (supabase.from('stores') as any)
        .select('settings')
        .eq('id', storeId)
        .maybeSingle()

    const settings = (data?.settings || {}) as { commission_generation_mode?: unknown }
    return settings.commission_generation_mode === 'open_or_closed' ? 'open_or_closed' : 'closed_only'
}

// ================================================================
// CÁLCULO AUTOMÁTICO DE COMISSÃO (COMPLETO)
// ================================================================
// Tipos de comissão configuráveis por funcionário:
//   comm_rate_guaranteed    → % sobre pagamentos garantidos (Dinheiro, Pix, Cartão, Débito)
//   comm_rate_store_credit  → % sobre pagamentos de risco (Carnê, Crédito Loja)
//   comm_rate_store_total   → % sobre o VALOR TOTAL da venda (independente da forma de pagamento)
//   comm_rate_received      → % sobre os valores efetivamente RECEBIDOS (total dos pagamentos)
//   comm_rate_profit        → % sobre o LUCRO BRUTO da venda (valor_final - custo dos produtos)
// ================================================================

export async function calcularERegistrarComissao(vendaId: number) {
    const supabase = createAdminClient()

    try {
        const { data: venda, error } = await (supabase
            .from('vendas') as any)
            .select(`
                *,
                venda_itens ( valor_total_item, quantidade, detalhes_avulsos, product_id, produtos:products(preco_custo) ),
                sale_collection_policies ( employee_id ),
                pagamentos ( valor_pago, forma_pagamento, parcela_id ),
                employees ( 
                    id, 
                    comm_rate_guaranteed, 
                    comm_rate_store_credit,
                    comm_rate_store_total,
                    comm_rate_received,
                    comm_rate_profit 
                )
            `)
            .eq('id', vendaId)
            .single()

        if (error || !venda || !venda.employee_id || !venda.employees) {
            return
        }

        if (venda.is_historical_import === true) {
            await cancelarComissao(vendaId)
            return
        }

        // Só gera comissão para vendas efetivamente fechadas
        const commissionMode = await getCommissionGenerationMode(venda.store_id)
        const isOpenCommissionAllowed = commissionMode === 'open_or_closed'
        const isCommissionableStatus = venda.status === 'Fechada' || (isOpenCommissionAllowed && venda.status === 'Em Aberto')

        if (!isCommissionableStatus) {
            await cancelarComissao(vendaId)
            return
        }

        const emp = venda.employees as any
        const valorVenda = venda.valor_final || 0
        const commissionStage: CommissionStage = venda.status === 'Fechada' ? 'final' : 'provisional'

        // Extrai todas as taxas
        const rateGuaranteed = emp.comm_rate_guaranteed || 0
        const rateCredit = emp.comm_rate_store_credit || 0
        const rateStoreTotal = emp.comm_rate_store_total || 0
        const rateReceived = emp.comm_rate_received || 0
        const rateProfit = emp.comm_rate_profit || 0

        // Se todas as INDIVIDUAIS forem zero, não há o que calcular
        if (rateGuaranteed === 0 && rateCredit === 0) {
            await (supabase.from('commissions') as any)
                .delete()
                .eq('venda_id', vendaId)
                .is('collection_operation_id', null)
                .eq('type', 'individual')
                .eq('status', 'Pendente')
            return
        }

        let comissaoTotal = 0

        // -------------------------------------------------------
        // A. VENDAS PRÓPRIAS - GARANTIDA + RISCO
        // -------------------------------------------------------
        // Garantida = Dinheiro, Pix, Cartão, Débito (formas de baixo risco)
        // Risco = Carnê, Crédito Loja (o vendedor recebe mesmo se o cliente não pagar)
        const totalPagoGarantido = venda.pagamentos?.reduce((acc: number, pg: any) => {
            if (pg.parcela_id != null) return acc
            const forma = (pg.forma_pagamento || '').toLowerCase()
            if (forma.includes('pix') || forma.includes('dinheiro') || forma.includes('cart') || forma.includes('débito') || forma.includes('debito')) {
                return acc + (pg.valor_pago || 0)
            }
            return acc
        }, 0) || 0

        const saleBase = commissionSaleBase(venda, emp.id)
        const totalRisco = Math.max(0, saleBase - totalPagoGarantido)

        if (totalPagoGarantido > 0 && rateGuaranteed > 0) {
            comissaoTotal += totalPagoGarantido * (rateGuaranteed / 100)
        }

        if (totalRisco > 0 && rateCredit > 0) {
            comissaoTotal += totalRisco * (rateCredit / 100)
        }

        // As taxas globais (rateStoreTotal, rateReceived, rateProfit) foram movidas 
        // para calcularComissoesGlobais (por período).

        // -------------------------------------------------------
        // GRAVAÇÃO
        // -------------------------------------------------------
        const { data: paidCommission } = await (supabase.from('commissions') as any)
            .select('id')
            .eq('venda_id', vendaId)
            .is('collection_operation_id', null)
            .eq('type', 'individual')
            .eq('status', 'Pago')
            .limit(1)

        if (paidCommission && paidCommission.length > 0) {
            if (commissionStage === 'final') {
                await (supabase.from('commissions') as any)
                    .update({
                        commission_stage: 'final',
                        updated_at: new Date().toISOString()
                    })
                    .eq('venda_id', vendaId)
                    .is('collection_operation_id', null)
                    .eq('type', 'individual')
                    .eq('status', 'Pago')
            }
            return
        }

        if (comissaoTotal <= 0) {
            await (supabase.from('commissions') as any).delete()
                .eq('venda_id', vendaId)
                .is('collection_operation_id', null)
                .eq('type', 'individual')
                .eq('status', 'Pendente')
            return
        }

        if (comissaoTotal > 0) {
            // Remove comissão individual anterior (caso de reprocessamento)
            await (supabase.from('commissions') as any).delete()
                .eq('venda_id', vendaId)
                .is('collection_operation_id', null)
                .eq('type', 'individual') // Garante que só deleta as individuais
                .eq('status', 'Pendente')

            // Usa a data original da venda como referência temporal da comissão individual.
            const dataComissao = commissionStage === 'provisional'
                ? (venda.created_at || new Date().toISOString())
                : (venda.created_at || venda.data_fechamento || new Date().toISOString())

            await (supabase.from('commissions') as any).insert({
                tenant_id: venda.tenant_id,
                store_id: venda.store_id,
                employee_id: venda.employee_id,
                venda_id: vendaId,
                type: 'individual',
                amount: parseFloat(comissaoTotal.toFixed(2)),
                commission_stage: commissionStage,
                status: 'Pendente',
                created_at: dataComissao
            })
        }

    } catch (e: any) {
        console.error("Erro silencioso ao calcular comissão:", e)
    }
}

export async function cancelarComissao(vendaId: number) {
    const supabase = createAdminClient()
    try {
        await (supabase
            .from('commissions') as any)
            .update({ status: 'Cancelado', reversal_reason: 'Venda Cancelada' })
            .eq('venda_id', vendaId)
            .neq('status', 'Pago')
    } catch (e) {
        console.error("Erro silencioso ao cancelar comissão:", e)
    }
}

// ================================================================
export async function calcularComissaoMedico(vendaId: number) {
    const supabase = createAdminClient()

    try {
        // Busca a venda com suas OS vinculadas
        const { data: venda, error } = await (supabase
            .from('vendas') as any)
            .select(`
                id, valor_final, store_id, tenant_id, data_fechamento, status, is_historical_import,
                service_orders ( oftalmologista_id ),
                customers ( full_name )
            `)
            .eq('id', vendaId)
            .single()

        if (error || !venda || venda.is_historical_import === true) return

        if (venda.status !== 'Fechada') return

        // Pega o primeiro oftalmologista_id das OS da venda
        const oss = venda.service_orders || []
        const oftalmoId = oss.find((os: any) => os.oftalmologista_id)?.oftalmologista_id
        if (!oftalmoId) return

        // Busca a taxa de comissão do médico
        const { data: medico } = await (supabase
            .from('oftalmologistas') as any)
            .select('id, comissao')
            .eq('id', oftalmoId)
            .single()

        if (!medico || !medico.comissao || medico.comissao <= 0) return

        const valorComissao = parseFloat((venda.valor_final * (medico.comissao / 100)).toFixed(2))
        if (valorComissao <= 0) return

        // Remove comissão anterior do médico para esta venda (reprocessamento)
        await (supabase.from('commissions') as any)
            .delete()
            .eq('venda_id', vendaId)
            .eq('oftalmologista_id', oftalmoId)

        const dataComissao = venda.data_fechamento || new Date().toISOString()

        await (supabase.from('commissions') as any).insert({
            tenant_id: venda.tenant_id,
            store_id: venda.store_id,
            oftalmologista_id: oftalmoId,
            venda_id: vendaId,
            amount: valorComissao,
            status: 'Pendente',
            created_at: dataComissao
        })

    } catch (e: any) {
        console.error("[calcularComissaoMedico] Erro silencioso:", e)
    }
}

