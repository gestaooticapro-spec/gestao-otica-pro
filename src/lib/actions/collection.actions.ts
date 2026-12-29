// Caminho: src/lib/actions/collection.actions.ts
'use server'

import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { Database } from '@/lib/database.types'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { isStoreModuleEnabledForStore } from '@/lib/store-modules.server'
import { getInstallmentOutstanding } from '@/lib/installment-balance'
import { currentCollection } from '@/lib/whatsapp/collection-message'
import { canScheduleCollection } from '@/lib/whatsapp/installment-reminders'

// --- Tipos ---
type Cotacao = { balance: number; fine: number; interest: number }
export type DevedorResumo = {
    customer_id: number
    full_name: string
    fone_movel: string | null
    is_spc: boolean
    total_atrasado: number
    multa: number
    juros: number
    parcelas: Record<number, Cotacao>
    dias_atraso: number
    quantidade_parcelas_atrasadas: number
    vendas_afetadas: number[]
}

export type CobrancaHistoricoItem = Database['public']['Tables']['cobranca_historico']['Row'] & {
    whatsapp_status?: string | null
    profiles?: { full_name: string } | null
}

export type RetornoCobranca = {
    id: number
    customer_id: number
    customer_name: string
    fone_movel: string | null
    tipo_contato: string
    resumo_conversa: string
    proxima_acao: string
    profiles?: { full_name: string } | null
}

// --- 1. BUSCAR LISTA DE INADIMPLENTES ---
export async function getInadimplentes(storeId: number, filtro: 'cobrar' | 'ja_cobrados' = 'cobrar') {
    if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) return []

    const supabaseAdmin = createAdminClient({ noStore: true })
    const hoje = new Intl.DateTimeFormat('fr-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

    try {
        const query = (supabaseAdmin
            .from('financiamento_parcelas') as any)
            .select(`
                id,
                valor_parcela,
                valor_pago,
                valor_transferido_entrada,
                valor_transferido_saida,
                valor_renegociado_saida,
                data_vencimento,
                customer_id,
                status,
                financiamento_loja ( venda_id, vendas!financiamento_loja_venda_id_fkey ( status ) ),
                customers!inner ( id, full_name, fone_movel, is_spc, cobranca_status )
            `)
            .eq('store_id', storeId)
            .eq('status', 'Pendente')
            .lt('data_vencimento', hoje)
            .order('data_vencimento', { ascending: true })
            .order('id')

        const data: any[] = []
        for (let start = 0; ; start += 500) {
            const { data: page, error } = await query.range(start, start + 499)
            if (error) throw error
            data.push(...page)
            if (page.length < 500) break
        }

        const parcelasDeVendasAtivas = data.filter((parcela: any) =>
            String(parcela.financiamento_loja?.vendas?.status || '').toLowerCase() !== 'cancelada'
        )

        // PÓS-PROCESSAMENTO PARA FILTROS (Proxima Ação e Status)

        // 1. Busca todos historicos recentes desses clientes para saber a próxima ação
        const clienteIds = Array.from(new Set(parcelasDeVendasAtivas.map((p: any) => p.customer_id))) as number[]

        if (clienteIds.length === 0) return []

        const { data: ultimasAcoes } = await (supabaseAdmin.from('cobranca_historico') as any)
            .select('customer_id, proxima_acao')
            .in('customer_id', clienteIds)
            // Ordenar por updated_at ou created_at desc para pegar o último agendamento
            .order('created_at', { ascending: false })

        // Mapa: CustomerID -> Data Proxima Acao (string YYYY-MM-DD ou null)
        const mapaProximaAcao = new Map<number, string | null>()

        if (ultimasAcoes) {
            ultimasAcoes.forEach((acao: any) => {
                // Só pegar o primeiro (mais recente) de cada cliente
                if (!mapaProximaAcao.has(acao.customer_id)) {
                    mapaProximaAcao.set(acao.customer_id, acao.proxima_acao)
                }
            })
        }

        const mapaClientes = new Map<number, DevedorResumo>()
        const cotacoes = new Map<number, Cotacao | null>()
        for (let i = 0; i < parcelasDeVendasAtivas.length; i += 200) {
            const ids = parcelasDeVendasAtivas.slice(i, i + 200).map(p => p.id)
            const { data: rows, error } = await (supabaseAdmin as any).rpc('quote_collection_installments', {
                p_store: storeId, p_ids: ids, p_day: hoje,
            })
            if (error) throw error
            for (const row of rows) cotacoes.set(row.installment_id, row.charges)
        }

        parcelasDeVendasAtivas.forEach((parcela: any) => {
            const cust = parcela.customers
            if (!cust) return;

            // STATUS: Excluir 'Perdido' e 'Externa'
            // Assumindo que null/undefined seja 'Normal'
            const statusCobranca = cust.cobranca_status || 'Normal'
            if (statusCobranca === 'Perdido' || statusCobranca === 'Externa') return;

            // FILTRO DE ABAS
            const proximaData = mapaProximaAcao.get(cust.id)

            // "Já Cobrados" = Tem data agendada FUTURA (> hoje)
            // OBS: Se a data for hoje ou passada, volta para "Cobrar"
            const isFuturo = proximaData && proximaData > hoje

            if (filtro === 'cobrar') {
                // Mostrar apenas quem NÃO tem agendamento futuro
                if (isFuturo) return
            } else {
                // 'ja_cobrados': Mostrar apenas quem TEM agendamento futuro
                if (!isFuturo) return
            }

            // --- Montagem do Objeto de Resumo ---
            const vendaId = parcela.financiamento_loja?.venda_id;
            const diffDays = (Date.parse(hoje) - Date.parse(parcela.data_vencimento)) / 86400000
            const quote = cotacoes.get(parcela.id)
            if (quote === undefined) throw new Error('Parcela alterada durante a consulta. Atualize a cobrança.')
            // Carnês sem taxas contratadas usam o modo manual do recebimento.
            const valores = quote ?? { balance: getInstallmentOutstanding(parcela), fine: 0, interest: 0 }
            if (valores.balance <= 0) return

            if (!mapaClientes.has(cust.id)) {
                mapaClientes.set(cust.id, {
                    customer_id: cust.id,
                    full_name: cust.full_name,
                    fone_movel: cust.fone_movel,
                    is_spc: cust.is_spc ?? false,
                    total_atrasado: 0,
                    multa: 0,
                    juros: 0,
                    parcelas: {},
                    dias_atraso: 0,
                    quantidade_parcelas_atrasadas: 0,
                    vendas_afetadas: []
                })
            }

            const current = mapaClientes.get(cust.id)!
            current.parcelas[parcela.id] = valores
            current.multa = Math.round((current.multa + valores.fine) * 100) / 100
            current.juros = Math.round((current.juros + valores.interest) * 100) / 100
            current.total_atrasado = Math.round((current.total_atrasado + valores.balance + valores.fine + valores.interest) * 100) / 100
            current.quantidade_parcelas_atrasadas += 1

            if (diffDays > current.dias_atraso) current.dias_atraso = diffDays

            if (vendaId && !current.vendas_afetadas.includes(vendaId)) {
                current.vendas_afetadas.push(vendaId)
            }
        })

        return Array.from(mapaClientes.values()).sort((a, b) => b.dias_atraso - a.dias_atraso)

    } catch (error: any) {
        console.error('Erro ao buscar inadimplentes:', error)
        throw new Error('Não foi possível calcular os valores de cobrança. Atualize a página.')
    }
}

// --- 2. REGISTRAR CONTATO (HISTÓRICO) ---
const CobrancaSchema = z.object({
    customer_id: z.coerce.number(),
    store_id: z.coerce.number(),
    venda_id: z.preprocess((val) => {
        if (val === '' || val === null || val === undefined) return null
        const num = Number(val)
        return isNaN(num) ? null : num
    }, z.number().nullable().optional()),
    tipo_contato: z.string().min(1),
    resumo: z.string().min(3),
    proxima_acao: z.string().optional().nullable()
})

export async function registrarCobranca(prevState: any, formData: FormData) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, message: 'Usuário não logado' }

    type SimpleProfile = {
        store_id: number
        tenant_id: string | null
    }

    const profile = (await getProfileByAdmin(user.id)) as SimpleProfile | null

    if (!profile) {
        return { success: false, message: 'Perfil não encontrado' }
    }

    if (!(await isStoreModuleEnabledForStore(profile.store_id, 'installments'))) {
        return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
    }

    const validated = CobrancaSchema.safeParse({
        customer_id: formData.get('customer_id'),
        store_id: profile.store_id,
        venda_id: formData.get('venda_id'),
        tipo_contato: formData.get('tipo_contato'),
        resumo: formData.get('resumo'),
        proxima_acao: formData.get('proxima_acao') || null
    })

    if (!validated.success) return { success: false, message: 'Dados inválidos' }

    const supabaseAdmin = createAdminClient()

    try {
        let schedule = {}
        const auto = formData.get('reenviar') === '1'
        if (auto) {
            const { customer_id, venda_id, proxima_acao } = validated.data
            if (!profile.tenant_id || Number(formData.get('loja')) !== profile.store_id || !venda_id || !proxima_acao) {
                return { success: false, message: 'Confira a loja, a venda e a data do reenvio.' }
            }
            const quote = await currentCollection({ store: profile.store_id, tenant: profile.tenant_id,
                customer: customer_id, sale: venda_id, phone: String(formData.get('telefone') || '') })
            if (!quote) return { success: false, message: 'Sem parcelas vencidas ou telefone alterado. Atualize a cobrança.' }
            if (!z.string().date().safeParse(proxima_acao).success || proxima_acao <= quote.day) {
                return { success: false, message: 'Escolha uma data futura para o reenvio.' }
            }
            if (!await canScheduleCollection(profile.store_id, profile.tenant_id, quote.phone)) {
                return { success: false, message: 'Confira o canal, a automação de lembretes e a preferência de WhatsApp do cliente.' }
            }
            schedule = { whatsapp_status: 'scheduled', whatsapp_phone: quote.phone, whatsapp_installments: quote.ids }
        }
        const { error: insertError } = await (supabaseAdmin.from('cobranca_historico') as any).insert({
            ...schedule,
            tenant_id: profile.tenant_id,
            store_id: profile.store_id,
            registrado_por_id: user.id,
            customer_id: validated.data.customer_id,
            venda_id: validated.data.venda_id || null,
            tipo_contato: validated.data.tipo_contato,
            resumo_conversa: validated.data.resumo,
            proxima_acao: validated.data.proxima_acao
        })

        if (insertError) {
            console.error('Erro ao registrar cobrança:', insertError)
            return { success: false, message: insertError.message || 'Erro ao salvar no banco de dados' }
        }

        revalidatePath(`/dashboard/loja/${profile.store_id}/cobranca`)
        return { success: true, message: auto ? 'Contato registrado e reenvio agendado!' : 'Contato registrado!' }
    } catch (e: any) {
        return { success: false, message: e.message }
    }
}

// --- 3. TOGGLE SPC ---
export async function toggleSpcStatus(customerId: number, currentStatus: boolean, storeId: number) {
    if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) {
        return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
    }

    const supabaseAdmin = createAdminClient()
    try {
        // CORREÇÃO: Cast as any pois is_spc foi adicionado via SQL manual
        await (supabaseAdmin.from('customers') as any)
            .update({ is_spc: !currentStatus })
            .eq('id', customerId)

        revalidatePath(`/dashboard/loja/${storeId}/cobranca`)
        return { success: true, message: `Cliente ${!currentStatus ? 'adicionado ao' : 'removido do'} SPC.` }
    } catch (e: any) {
        return { success: false, message: e.message }
    }
}

// --- 4. BUSCAR HISTÓRICO ---
export async function getHistoricoCobranca(customerId: number) {
    const supabaseAdmin = createAdminClient()
    try {
        // Busca o histórico básico
        const { data: customer } = await (supabaseAdmin.from('customers') as any)
            .select('store_id')
            .eq('id', customerId)
            .maybeSingle()

        if (!customer?.store_id || !(await isStoreModuleEnabledForStore(customer.store_id, 'installments'))) return []

        const { data, error } = await (supabaseAdmin.from('cobranca_historico') as any)
            .select('id,created_at,tenant_id,store_id,customer_id,venda_id,tipo_contato,resumo_conversa,proxima_acao,registrado_por_id,whatsapp_status')
            .eq('customer_id', customerId)
            .order('created_at', { ascending: false })

        if (error || !data) return []

        // Busca os IDs de quem registrou (pode ser employee ID numérico ou UUID do auth)
        const idsOperadores = Array.from(new Set(data.filter((d: any) => d.registrado_por_id).map((d: any) => String(d.registrado_por_id)))) as string[]

        if (idsOperadores.length === 0) return data

        // Separa IDs numéricos (employees) de UUIDs (profiles/auth)
        const idsNumericos = idsOperadores.filter(id => /^\d+$/.test(id)).map(Number)
        const idsUUID = idsOperadores.filter(id => !/^\d+$/.test(id))

        const mapaNomes = new Map<string, string>()

        // Busca funcionários pelo ID numérico (dropdown de operador)
        if (idsNumericos.length > 0) {
            const { data: empData } = await (supabaseAdmin.from('employees') as any)
                .select('id, full_name')
                .in('id', idsNumericos)
            if (empData) {
                empData.forEach((e: any) => mapaNomes.set(String(e.id), e.full_name))
            }
        }

        // Busca perfis pelo UUID (registros antigos que usavam user.id)
        if (idsUUID.length > 0) {
            const { data: perfis } = await supabaseAdmin.from('profiles').select('id, full_name').in('id', idsUUID)
            if (perfis) {
                perfis.forEach((p: any) => mapaNomes.set(p.id, p.full_name))
            }
        }

        // Junta os nomes no histórico
        return data.map((item: any) => ({
            ...item,
            profiles: item.registrado_por_id && mapaNomes.has(String(item.registrado_por_id))
                ? { full_name: mapaNomes.get(String(item.registrado_por_id)) }
                : null
        }))
    } catch (e) {
        return []
    }
}

// --- 5. BUSCAR DETALHES COMPLETOS ---
export async function getDetalhesDivida(customerId: number, storeId: number) {
    if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) return []

    const supabaseAdmin = createAdminClient({ noStore: true })

    try {
        // CORREÇÃO: Cast as any para permitir os joins complexos que podem não estar nos tipos locais
        const { data: financiamentos, error } = await (supabaseAdmin.from('financiamento_loja') as any)
            .select(`
                id,
                created_at,
                valor_total:valor_total_financiado,
                quantidade_parcelas,
                venda_id,
                vendas!financiamento_loja_venda_id_fkey (
                    id,
                    created_at,
                    valor_final,
                    venda_itens ( descricao, quantidade, valor_total_item )
                ),
                financiamento_parcelas (
                    id,
                    numero_parcela,
                    data_vencimento,
                    valor_parcela,
                    valor_pago,
                    valor_transferido_entrada,
                    valor_transferido_saida,
                    valor_renegociado_saida,
                    status,
                    data_pagamento
                )
            `)
            .eq('customer_id', customerId)
            .eq('store_id', storeId)
            .order('created_at', { ascending: false })

        if (error) throw error

        return financiamentos || []
    } catch (e) {
        console.error("Erro ao buscar detalhes:", e)
        return []
    }
}

// --- 6. BUSCAR RETORNOS AGENDADOS (PARA O RADAR) ---
export async function getRetornosDeHoje(storeId: number): Promise<RetornoCobranca[]> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) return []

    const supabaseAdmin = createAdminClient()
    const hoje = new Intl.DateTimeFormat('fr-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

    try {
        const { data, error } = await (supabaseAdmin.from('cobranca_historico') as any)
            .select(`
                id,
                customer_id,
                tipo_contato,
                resumo_conversa,
                proxima_acao,
                created_at,
                customers ( full_name, fone_movel )
            `)
            .eq('store_id', storeId)
            .not('proxima_acao', 'is', null)
            .order('created_at', { ascending: false })

        if (error) throw error

        const ultimosRetornosPorCliente = new Map<number, any>()

        for (const item of data || []) {
            if (!ultimosRetornosPorCliente.has(item.customer_id)) {
                ultimosRetornosPorCliente.set(item.customer_id, item)
            }
        }

        // Filtrar apenas retornos com data <= hoje
        const retornosFiltrados = Array.from(ultimosRetornosPorCliente.values())
            .filter((item: any) => item.proxima_acao <= hoje)

        if (retornosFiltrados.length === 0) return []

        // CRUZAMENTO: Verificar quais clientes ainda possuem parcelas pendentes
        const customerIds = retornosFiltrados.map((item: any) => item.customer_id)

        const { data: parcelasPendentes } = await (supabaseAdmin.from('financiamento_parcelas') as any)
            .select('customer_id, financiamento_loja ( vendas!financiamento_loja_venda_id_fkey ( status ) )')
            .eq('store_id', storeId)
            .eq('status', 'Pendente')
            .gt('valor_parcela', 0.01)
            .in('customer_id', customerIds)

        // Set com IDs de clientes que AINDA devem
        const clientesDevedores = new Set(
            (parcelasPendentes || [])
                .filter((p: any) => String(p.financiamento_loja?.vendas?.status || '').toLowerCase() !== 'cancelada')
                .map((p: any) => p.customer_id)
        )

        return retornosFiltrados
            .filter((item: any) => clientesDevedores.has(item.customer_id))
            .sort((a: any, b: any) => a.proxima_acao.localeCompare(b.proxima_acao))
            .map((item: any) => ({
            id: item.id,
            customer_id: item.customer_id,
            customer_name: item.customers?.full_name || 'Desconhecido',
            fone_movel: item.customers?.fone_movel,
            tipo_contato: item.tipo_contato,
            resumo_conversa: item.resumo_conversa,
            proxima_acao: item.proxima_acao
            }))
    } catch (e) {
        console.error("Erro ao buscar retornos:", e)
        return []
    }
}

// --- 7. ATUALIZAR STATUS DA COBRANÇA ---
export async function updateCobrancaStatus(customerId: number, status: 'Normal' | 'Perdido' | 'Externa', storeId: number) {
    if (!(await isStoreModuleEnabledForStore(storeId, 'installments'))) {
        return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
    }

    const supabaseAdmin = createAdminClient()
    try {
        await (supabaseAdmin.from('customers') as any)
            .update({ cobranca_status: status })
            .eq('id', customerId)

        revalidatePath(`/dashboard/loja/${storeId}/cobranca`)
        return { success: true, message: `Status atualizado para ${status}.` }
    } catch (e: any) {
        return { success: false, message: e.message }
    }
}

// --- 8. CONCLUIR RETORNO AGENDADO ---
export async function concluirRetornoCobranca(historyId: number, storeId: number) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, message: 'Usuário não logado' }

    type SimpleProfile = {
        store_id: number
        tenant_id: string | null
    }

    const profile = (await getProfileByAdmin(user.id)) as SimpleProfile | null
    if (!profile || profile.store_id !== storeId) {
        return { success: false, message: 'Acesso negado para concluir este retorno' }
    }
    if (!(await isStoreModuleEnabledForStore(profile.store_id, 'installments'))) {
        return { success: false, message: 'Modulo de parcelamento desativado para esta loja.' }
    }

    const supabaseAdmin = createAdminClient()
    try {
        const { data: historyItem, error: historyError } = await (supabaseAdmin.from('cobranca_historico') as any)
            .select('id, customer_id, store_id, proxima_acao')
            .eq('id', historyId)
            .eq('store_id', profile.store_id)
            .maybeSingle()

        if (historyError) throw historyError
        if (!historyItem) return { success: false, message: 'Retorno não encontrado' }
        if (!historyItem.proxima_acao) return { success: false, message: 'Este retorno já foi concluído' }

        const { data: latestHistory, error: latestError } = await (supabaseAdmin.from('cobranca_historico') as any)
            .select('id')
            .eq('customer_id', historyItem.customer_id)
            .eq('store_id', profile.store_id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (latestError) throw latestError
        if (!latestHistory || latestHistory.id !== historyId) {
            return { success: false, message: 'Este retorno foi substituído por uma ação mais recente' }
        }

        const { error: updateError } = await (supabaseAdmin.from('cobranca_historico') as any)
            .update({ proxima_acao: null })
            .eq('id', historyId)
            .eq('store_id', profile.store_id)

        if (updateError) throw updateError

        revalidatePath(`/dashboard/loja/${profile.store_id}/cobranca`)
        revalidatePath(`/dashboard/loja/${profile.store_id}/consultas`)
        revalidatePath(`/dashboard/loja/${profile.store_id}`) // Revalida o Dashboard para atualizar o Radar
        return { success: true, message: 'Retorno concluído!' }
    } catch (e: any) {
        return { success: false, message: e.message }
    }
}
