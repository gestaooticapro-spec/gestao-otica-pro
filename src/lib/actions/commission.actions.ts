// Caminho: src/lib/actions/commission.actions.ts
'use server'
import { collectsOnReceipt, commissionSaleBase } from '@/lib/commission-base'
import { operationalAccess } from '@/lib/server/operational-store'


import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'

type CommissionGenerationMode = 'closed_only' | 'open_or_closed'
type CommissionStage = 'provisional' | 'final'
type ExistingGlobalCommission = {
    id: number
    amount: number | null
    status: string
}

const STORE_UTC_OFFSET = '-03:00'

function getCommercialCostQuantity(item: any): number {
    const quantity = Number(item?.quantidade || 1)
    const details = item?.detalhes_avulsos || {}
    return details.lens_sale_unit_mode === true ? quantity / 2 : quantity
}

function getStoreDayRangeFromKey(dateKey: string) {
    return {
        startIso: new Date(`${dateKey}T00:00:00${STORE_UTC_OFFSET}`).toISOString(),
        endIso: new Date(`${dateKey}T23:59:59.999${STORE_UTC_OFFSET}`).toISOString()
    }
}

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

// RELATÓRIOS E PAGAMENTO
// ================================================================

export type ResumoComissao = {
    employee_id: number
    employee_name: string
    total_vendas: number
    comissao_pendente: number
    comissao_paga: number
    detalhes: any[]
}

type GlobalOriginBaseItem = {
    venda_id: number | null
    venda_label: string
    data_venda: string | null
    valor_venda: number
    valor_recebido: number
    valor_lucro: number
    os_labels: string[]
    protocolo_labels: string[]
}

async function commissionPages(build: () => any) {
    const rows: any[] = []
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await build().order('id').range(offset, offset + 499)
        if (error) throw error
        rows.push(...data)
        if (data.length < 500) return rows
    }
}

async function loadGlobalCommissionSource(storeId: number, start: string, end: string, mode: CommissionGenerationMode) {
    const db = createAdminClient()
    const open = mode === 'open_or_closed'
    const date = open ? 'created_at' : 'data_fechamento'
    const [sales, payments] = await Promise.all([
        commissionPages(() => (db.from('vendas') as any)
            .select(`id, valor_final, created_at, data_fechamento, sale_collection_policies(employee_id),
                pagamentos(valor_pago, parcela_id), service_orders(id, protocolo_fisico),
                venda_itens(quantidade, detalhes_avulsos, produtos:products(preco_custo))`)
            .eq('store_id', storeId).eq('is_historical_import', false)
            .in('status', open ? ['Em Aberto','Fechada'] : ['Fechada'])
            .gte(date, start).lte(date, end)),
        commissionPages(() => (db.from('pagamentos') as any)
            .select('id,venda_id,valor_pago,parcela_id,vendas!inner(is_historical_import,sale_collection_policies(employee_id))')
            .eq('store_id', storeId).eq('vendas.is_historical_import', false)
            .gte('created_at', start).lte('created_at', end))
    ])
    return { sales, payments, date }
}

function globalCommissionItems(source: Awaited<ReturnType<typeof loadGlobalCommissionSource>>, employeeId: number) {
    const items = new Map<number, GlobalOriginBaseItem>()
    function item(id: number) {
        let row = items.get(id)
        if (!row) {
            row = { venda_id: id, venda_label: `#${id}`, data_venda: null, valor_venda: 0,
                valor_recebido: 0, valor_lucro: 0, os_labels: [], protocolo_labels: [] }
            items.set(id, row)
        }
        return row
    }
    for (const sale of source.sales) {
        const row = item(sale.id)
        const total = Number(sale.valor_final || 0)
        row.valor_venda = commissionSaleBase(sale, employeeId)
        const cost = (sale.venda_itens || []).reduce((sum: number, i: any) =>
            sum + Number(i.produtos?.preco_custo || 0) * getCommercialCostQuantity(i), 0)
        row.valor_lucro = collectsOnReceipt(sale, employeeId)
            ? (total > 0 ? Math.max(0, total - cost) * row.valor_venda / total : 0)
            : total - cost
        row.data_venda = sale[source.date]
        for (const os of sale.service_orders || []) {
            row.os_labels.push(`#${os.id}`)
            if (os.protocolo_fisico) row.protocolo_labels.push(os.protocolo_fisico)
        }
    }
    for (const p of source.payments) {
        if (p.parcela_id != null && collectsOnReceipt(p.vendas, employeeId)) continue
        item(p.venda_id).valor_recebido += Number(p.valor_pago || 0)
    }
    return Array.from(items.values())
}

function formatDateOnly(date: Date) {
    return date.toISOString().split('T')[0]
}

function isCurrentMonthlyPeriod(inicio: string, fim: string) {
    const now = new Date()
    const currentStart = formatDateOnly(new Date(now.getFullYear(), now.getMonth(), 1))
    const currentEnd = formatDateOnly(new Date(now.getFullYear(), now.getMonth() + 1, 0))

    return inicio === currentStart && fim === currentEnd
}

// ================================================================
// COMISSÕES GLOBAIS (DA LOJA INTEIRA POR PERÍODO)
// ================================================================
export async function calcularComissoesGlobais(storeId: number, inicio: string, fim: string) {
    const {db: supabase} = await operationalAccess({storeId}, true)
    const { startIso: dataInicio } = getStoreDayRangeFromKey(inicio)
    const { endIso: dataFim } = getStoreDayRangeFromKey(fim)
    const periodRef = `${inicio}_${fim}`

    try {
        // 1. Busca funcionários da loja com pelo menos uma taxa global > 0
        const { data: employees } = await (supabase.from('employees') as any)
            .select('*')
            .eq('store_id', storeId)
            .eq('is_active', true)
        
        if (!employees) return

        const globalEmployees = employees.filter((e: any) => 
            (e.comm_rate_store_total || 0) > 0 || 
            (e.comm_rate_received || 0) > 0 || 
            (e.comm_rate_profit || 0) > 0
        )

        if (globalEmployees.length === 0) return

        const source = await loadGlobalCommissionSource(storeId, dataInicio, dataFim, await getCommissionGenerationMode(storeId))

        // 3. Preserva parcelas pagas e mantem apenas o saldo atual como pendente.
        for (const emp of globalEmployees) {
            const { data: existingCommissions, error: existingError } = await (supabase.from('commissions') as any)
                .select('id, amount, status')
                .eq('store_id', storeId)
                .eq('employee_id', emp.id)
                .eq('type', 'global_store')
                .eq('period_ref', periodRef)
            
            if (existingError) throw existingError

            const currentCommissions = (existingCommissions || []) as ExistingGlobalCommission[]
            const saldoPendente = pendingGlobal(source, emp, currentCommissions)
            const existingPending = currentCommissions
                .find(commission => commission.status === 'Pendente')

            if (saldoPendente <= 0) {
                if (existingPending) {
                    const { error: deleteError } = await (supabase.from('commissions') as any)
                        .delete()
                        .eq('id', existingPending.id)

                    if (deleteError) throw deleteError
                }
                continue
            }

            if (existingPending) {
                const { error: updateError } = await (supabase.from('commissions') as any).update({
                    tenant_id: emp.tenant_id,
                    store_id: storeId,
                    employee_id: emp.id,
                    venda_id: null,
                    type: 'global_store',
                    period_ref: periodRef,
                    commission_stage: 'final',
                    amount: saldoPendente,
                    status: 'Pendente',
                    created_at: dataFim // Força pra data final, assim entra no filtro da tela sem problemas
                })
                    .eq('id', existingPending.id)

                if (updateError) throw updateError
            } else {
                const { error: insertError } = await (supabase.from('commissions') as any).insert({
                    tenant_id: emp.tenant_id,
                    store_id: storeId,
                    employee_id: emp.id,
                    venda_id: null,
                    type: 'global_store',
                    period_ref: periodRef,
                    commission_stage: 'final',
                    amount: saldoPendente,
                    status: 'Pendente',
                    created_at: dataFim
                })

                if (insertError) throw insertError
            }
        }
    } catch (e) {
        console.error("Erro ao recalcular comissoes globais:", e)
    }
}

type GlobalRates = {
    id: number
    comm_rate_store_total: number | null
    comm_rate_received: number | null
    comm_rate_profit: number | null
}

function pendingGlobal(source: Awaited<ReturnType<typeof loadGlobalCommissionSource>>, emp: GlobalRates, currentCommissions: ExistingGlobalCommission[]) {
    const items = globalCommissionItems(source, emp.id)
    const totalVendido = items.reduce((n, item) => n + item.valor_venda, 0)
    const totalRecebido = items.reduce((n, item) => n + item.valor_recebido, 0)
    const totalLucro = Math.max(0, items.reduce((n, item) => n + item.valor_lucro, 0))
    const cTotal = totalVendido * ((emp.comm_rate_store_total || 0) / 100)
    const cRec = totalRecebido * ((emp.comm_rate_received || 0) / 100)
    const cProf = totalLucro * ((emp.comm_rate_profit || 0) / 100)

    const totalGlobal = cTotal + cRec + cProf
    const totalPago = currentCommissions
        .filter(commission => commission.status === 'Pago')
        .reduce((acc, commission) => acc + Number(commission.amount || 0), 0)
    return parseFloat(Math.max(0, totalGlobal - totalPago).toFixed(2))
}

const pinFailures = new Map<number, { count: number, until: number }>()

export async function getMyCommission(storeId: number, pin: string, month?: string) {
    try {
        const { db, tenantId } = await operationalAccess({ storeId })
        const current = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 7)
        const period = month ?? current
        if (typeof period !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(period) || period > current)
            return { error: 'Escolha o mês atual ou um mês anterior.' } as const
        const invalid = { data: undefined, error: 'PIN inválido ou funcionário inativo nesta loja.' } as const
        if (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin)) return invalid
        const now = Date.now()
        const last = pinFailures.get(storeId)
        const attempts = last && last.until > now ? last : { count: 0, until: now + 60000 }
        if (attempts.count >= 8) return { error: 'Muitas tentativas. Aguarde um minuto.' } as const
        attempts.count++
        pinFailures.set(storeId, attempts)
        const { data: employees, error } = await (db.from('employees') as any)
            .select('id, full_name, comm_rate_store_total, comm_rate_received, comm_rate_profit')
            .eq('tenant_id', tenantId).eq('store_id', storeId).eq('is_active', true).eq('pin', pin).limit(2)
        if (error) throw error
        if (employees.length !== 1) return invalid
        attempts.count--
        const employee = employees[0]
        const startKey = period + '-01'
        const endKey = formatDateOnly(new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5)), 0)))
        const { startIso } = getStoreDayRangeFromKey(startKey)
        const { endIso } = getStoreDayRangeFromKey(endKey)
        const rows = await commissionPages(() => (db.from('commissions') as any)
            .select('id,amount,status,type,commission_stage,created_at,venda_id,collection_operation_id,period_ref,vendas(created_at)')
            .eq('store_id', storeId).eq('tenant_id', tenantId).eq('employee_id', employee.id)
            .in('status', ['Pago', 'Pendente']))

        const project = period === current && [employee.comm_rate_store_total, employee.comm_rate_received, employee.comm_rate_profit].some(rate => rate > 0)
        const isMonthly = (row: any) => row.type === 'global_store' && row.period_ref === startKey + '_' + endKey
        const entries = rows.flatMap(row => {
            const global = row.type === 'global_store'
            const receipt = row.collection_operation_id != null
            const date: string = global || receipt ? row.created_at : row.vendas?.created_at || row.created_at
            const time = Date.parse(date)
            if (!(time >= Date.parse(startIso) && time <= Date.parse(endIso))) return []
            if (project && isMonthly(row) && row.status === 'Pendente') return []
            return [{
                date, sale: global ? null : row.venda_id as number | null,
                category: global ? 'Global' : receipt ? (row.type === 'global_collection' ? 'Carnê global' : 'Carnê') : 'Venda própria',
                paid: row.status === 'Pago', provisional: row.commission_stage === 'provisional',
                cents: Math.round(Number(row.amount) * 100)
            }]
        })
        if (project) {
            const source = await loadGlobalCommissionSource(storeId, startIso, endIso, await getCommissionGenerationMode(storeId))
            const balance = pendingGlobal(source, employee, rows.filter(isMonthly))
            if (balance > 0) entries.push({ date: endIso, sale: null, category: 'Global', paid: false,
                provisional: true, cents: Math.round(balance * 100) })
        }
        entries.sort((a,b) => Date.parse(b.date) - Date.parse(a.date))
        return { data: { name: String(employee.full_name), period, current, entries } } as const
    } catch {
        return { error: 'Não foi possível consultar a comissão. Confira a sessão e tente novamente.' } as const
    }
}

export async function getRelatorioComissoes(storeId: number, inicio: string, fim: string) {
    const { db: supabase } = await operationalAccess({storeId}, true)

    // Ajusta datas para cobrir o período completo
    const { startIso: dataInicio } = getStoreDayRangeFromKey(inicio)
    const { endIso: dataFim } = getStoreDayRangeFromKey(fim)
    const dataInicioTime = new Date(dataInicio).getTime()
    const dataFimTime = new Date(dataFim).getTime()

    // Só autogera o mês corrente; períodos históricos ficam somente leitura
    // para não recalcular com as taxas atuais ao abrir um relatório antigo.
    if (isCurrentMonthlyPeriod(inicio, fim)) {
        await calcularComissoesGlobais(storeId, inicio, fim)
    }

    const commissionMode = await getCommissionGenerationMode(storeId)

    try {
        const source = await loadGlobalCommissionSource(storeId, dataInicio, dataFim, commissionMode)

        // Busca comissões e filtra pela data operacional da venda nos itens individuais.
        // Globais continuam usando a referência consolidada do período.
        const comissoes = await commissionPages(() => (supabase
            .from('commissions') as any)
            .select(`
                id, amount, status, created_at, venda_id, type, period_ref, commission_stage,
                collection_operation_id, collection_principal, reversal_reason,
                employees (
                    id,
                    full_name,
                    comm_rate_store_total,
                    comm_rate_received,
                    comm_rate_profit
                ),
                vendas (
                    valor_final, sale_collection_policies(employee_id), pagamentos(valor_pago, parcela_id),
                    created_at,
                    data_fechamento,
                    service_orders ( id, protocolo_fisico )
                )
            `)
            .eq('store_id', storeId)
            .not('employee_id', 'is', null)
            .not('status', 'in', '("Cancelado","Estornado")')
            .order('created_at', { ascending: false }))

        // Filtra no lado do client pela data original da venda
        // (Supabase não suporta filtros em colunas de tabelas relacionadas via .gte/.lte)
        const comissoesFiltradas = (comissoes || []).filter((c: any) => {
            // Usa created_at da venda como referência.
            // Se não existir (vendas antigas/globais), faz fallback para created_at da comissão.
            // Compara por timestamp para respeitar o intervalo local da loja.
            const isGlobalStore = (c.type || 'individual') === 'global_store'
            const dataRef = (
                isGlobalStore || c.collection_operation_id != null
                    ? c.created_at
                    : (c.vendas?.created_at || c.created_at)
            ) || ''
            const dataRefTime = new Date(dataRef).getTime()
            return Number.isFinite(dataRefTime) && dataRefTime >= dataInicioTime && dataRefTime <= dataFimTime
        })

        // Agrupamento manual por funcionário
        const mapa = new Map<number, ResumoComissao>()

        comissoesFiltradas.forEach((c: any) => {
            if (!c.employees?.id) return

            const empId = c.employees.id
            const empName = c.employees.full_name
            const valor = c.amount
            const isPago = c.status === 'Pago'

            if (!mapa.has(empId)) {
                mapa.set(empId, {
                    employee_id: empId,
                    employee_name: empName,
                    total_vendas: 0,
                    comissao_pendente: 0,
                    comissao_paga: 0,
                    detalhes: []
                })
            }

            const resumo = mapa.get(empId)!
            const isGlobalStore = (c.type || 'individual') === 'global_store'
            const serviceOrders = Array.isArray(c.vendas?.service_orders) ? c.vendas.service_orders : []
            const osIds = serviceOrders
                .map((os: any) => os?.id)
                .filter((value: unknown): value is number => typeof value === 'number')
            const protocolos = serviceOrders
                .map((os: any) => (os?.protocolo_fisico || '').trim())
                .filter((value: string) => value.length > 0)
            const osLabel = osIds.length > 0
                ? Array.from(new Set<number>(osIds)).map((id) => `#${id}`).join(', ')
                : null
            const protocoloLabel = protocolos.length > 0
                ? Array.from(new Set(protocolos)).join(', ')
                : null
            const globalOriginItems = isGlobalStore
                ? globalCommissionItems(source, empId).map((item: GlobalOriginBaseItem) => {
                    const rateStoreTotal = Number(c.employees?.comm_rate_store_total || 0)
                    const rateReceived = Number(c.employees?.comm_rate_received || 0)
                    const rateProfit = Number(c.employees?.comm_rate_profit || 0)
                    const valorComissao =
                        (item.valor_venda * (rateStoreTotal / 100)) +
                        (item.valor_recebido * (rateReceived / 100)) +
                        (item.valor_lucro * (rateProfit / 100))

                    return {
                        ...item,
                        valor_comissao: Number(valorComissao.toFixed(2)),
                    }
                }).filter((item: GlobalOriginBaseItem & { valor_comissao: number }) => item.valor_comissao > 0)
                : []

            if (isPago) resumo.comissao_paga += valor
            else resumo.comissao_pendente += valor

            const base = c.collection_principal ?? (c.vendas ? commissionSaleBase(c.vendas, empId) : 0)
            if (c.type !== 'global_collection') resumo.total_vendas += base

            resumo.detalhes.push({
                id: c.id,
                // Mostra a data original da venda ou do período (para global)
                data: isGlobalStore || c.collection_operation_id != null ? c.created_at : (c.vendas?.created_at || c.created_at),
                venda_id: c.venda_id,
                valor_venda: base,
                collection_operation_id: c.collection_operation_id,
                reversal_reason: c.reversal_reason,
                valor_comissao: valor,
                status: c.status,
                type: c.type || 'individual',
                commission_stage: c.commission_stage || 'final',
                os_id_label: isGlobalStore ? null : osLabel,
                protocolo_fisico: isGlobalStore ? null : protocoloLabel,
                global_origin_items: globalOriginItems
            })
        })

        return { success: true, data: Array.from(mapa.values()) }

    } catch (e: any) {
        console.error("Erro ao buscar relatório:", e)
        return { success: false, message: e.message }
    }
}

export async function pagarComissoesEmLote(
    storeId: number,
    employeeId: number,
    idsComissoes: number[]
) {
    const { db: supabase } = await operationalAccess({storeId}, true)

    try {
        const { error } = await (supabase
            .from('commissions') as any)
            .update({
                status: 'Pago',
                updated_at: new Date().toISOString()
            })
            .in('id', idsComissoes)
            .eq('store_id', storeId)
            .eq('employee_id', employeeId)
            .eq('status', 'Pendente')

        if (error) throw error

        revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)
        return { success: true, message: 'Pagamento registrado com sucesso!' }

    } catch (e: any) {
        return { success: false, message: e.message }
    }
}

// ================================================================
// COMISSÃO DE MÉDICOS PARCEIROS
// ================================================================

export type ResumoComissaoMedico = {
    oftalmologista_id: number
    nome_medico: string
    total_vendas: number
    comissao_pendente: number
    comissao_paga: number
    detalhes: {
        id: number
        data: string
        venda_id: number
        cliente_nome: string
        valor_venda: number
        valor_comissao: number
        status: string
    }[]
}

export async function getRelatorioComissoesMedicos(storeId: number, inicio: string, fim: string) {
    const { db: supabase } = await operationalAccess({storeId}, true)

    const dataInicio = `${inicio}T00:00:00`
    const dataFim = `${fim}T23:59:59`

    try {
        const { data: comissoes, error } = await (supabase
            .from('commissions') as any)
            .select(`
                id, amount, status, created_at, venda_id, oftalmologista_id,
                oftalmologistas ( id, nome_completo ),
                vendas ( valor_final, data_fechamento, customer_id, customers ( full_name ) )
            `)
            .eq('store_id', storeId)
            .not('oftalmologista_id', 'is', null)
            .not('status', 'in', '("Cancelado","Estornado")')
            .order('created_at', { ascending: false })

        if (error) throw error

        // Filtra pelo período usando data_fechamento da venda
        const filtradas = (comissoes || []).filter((c: any) => {
            const dataRef = (c.vendas?.data_fechamento || c.created_at || '').substring(0, 19)
            return dataRef >= dataInicio && dataRef <= dataFim
        })

        const mapa = new Map<number, ResumoComissaoMedico>()

        filtradas.forEach((c: any) => {
            const medId = c.oftalmologista_id
            const medNome = c.oftalmologistas?.nome_completo || 'Médico Desconhecido'
            const valor = c.amount
            const isPago = c.status === 'Pago'
            const clienteNome = c.vendas?.customers?.full_name || 'Cliente N/A'

            if (!mapa.has(medId)) {
                mapa.set(medId, {
                    oftalmologista_id: medId,
                    nome_medico: medNome,
                    total_vendas: 0,
                    comissao_pendente: 0,
                    comissao_paga: 0,
                    detalhes: []
                })
            }

            const resumo = mapa.get(medId)!
            if (isPago) resumo.comissao_paga += valor
            else resumo.comissao_pendente += valor

            resumo.total_vendas += (c.vendas?.valor_final || 0)

            resumo.detalhes.push({
                id: c.id,
                data: c.vendas?.data_fechamento || c.created_at,
                venda_id: c.venda_id,
                cliente_nome: clienteNome,
                valor_venda: c.vendas?.valor_final || 0,
                valor_comissao: valor,
                status: c.status
            })
        })

        return { success: true, data: Array.from(mapa.values()) }

    } catch (e: any) {
        console.error("[getRelatorioComissoesMedicos] Erro:", e)
        return { success: false, message: e.message }
    }
}

export async function pagarComissoesMedicoEmLote(
    storeId: number,
    oftalmoId: number,
    idsComissoes: number[]
) {
    const { db: supabase } = await operationalAccess({storeId}, true)

    try {
        const { error } = await (supabase
            .from('commissions') as any)
            .update({
                status: 'Pago',
                updated_at: new Date().toISOString()
            })
            .in('id', idsComissoes).eq('store_id',storeId).eq('oftalmologista_id',oftalmoId)
            .eq('status', 'Pendente')

        if (error) throw error

        revalidatePath(`/dashboard/loja/${storeId}/cadastros`)
        return { success: true, message: 'Pagamento registrado com sucesso!' }

    } catch (e: any) {
        return { success: false, message: e.message }
    }
}
