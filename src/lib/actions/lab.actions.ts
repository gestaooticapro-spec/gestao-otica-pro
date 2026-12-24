// ARQUIVO: src/lib/actions/lab.actions.ts
'use server'
import { getLabDropDestinations, getAutoAdvanceField, getRegressField, externalTrackingPatch } from '@/lib/lab-stages'
import { assignmentInput } from '@/lib/laboratories'
import { operationalAccess } from '@/lib/server/operational-store'


import { createAdminClient, getProfileByAdmin } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

export type LabOSResult = {
    id: number
    venda_id: number | null
    customer_id?: number | null
    created_at: string
    customer_name: string
    customer_phone?: string | null
    dependente_name?: string | null
    protocolo_fisico?: string | null
    status: string
    // Campos de Rastreio
    dt_pedido_em: string | null
    dt_lente_chegou: string | null
    dt_montado_em: string | null
    dt_montado_no_lab: string | null
    dt_recebido_na_loja: string | null
    dt_entregue_em: string | null
    dt_aviso_pronto_em?: string | null
    aviso_pronto_count?: number
    laboratorio_id?: number | null
    lab_revision?: number
    lab_nome: string | null
    lab_pedido_por_id: number | null
    // Flags booleanas
    armacao_com_cliente: boolean
    os_enviada_ao_lab: boolean
}

export type EmployeeSimple = {
    id: number
    name: string
}

export type NfcTagResult = {
    id: string
    current_service_order_id: number | null
    status: 'active' | 'inactive' | 'lost'
}

export async function getNfcTagsForLab(storeId: number): Promise<NfcTagResult[]> {
    const { db: supabase } = await operationalAccess({storeId})
    const { data, error } = await (supabase.from('nfc_trays') as any)
        .select('id, current_service_order_id, status')
        .eq('store_id', storeId)
        .order('id', { ascending: true })

    if (error) {
        console.error('Erro ao buscar tags NFC do laboratÃ³rio:', error)
        return []
    }

    return (data || []) as NfcTagResult[]
}

// 0. BUSCAR FUNCIONÁRIOS
export async function getEmployees(storeId: number): Promise<EmployeeSimple[]> {
    const { db: supabase } = await operationalAccess({storeId})
    const { data } = await supabase
        .from('employees')
        .select('id, full_name')
        .eq('store_id', storeId)
        .eq('is_active', true)
        .order('full_name') as any

    return data?.map((e: any) => ({
        id: e.id,
        name: e.full_name
    })) || []
}

// 1. BUSCAR OS PARA RASTREIO
export async function searchOSForLab(storeId: number, query: string): Promise<LabOSResult[]> {
    const { db: supabase } = await operationalAccess({storeId})
    const cleanQuery = query.trim()

    let results: any[] = []

    // ESTRATÉGIA A: BUSCA EXATA PELO ID DA OS OU PROTOCOLO (NUMÉRICO)
    if (!isNaN(Number(cleanQuery))) {
        const { data: byId } = await supabase
            .from('service_orders')
            .select(`
                id, venda_id, customer_id, created_at, protocolo_fisico,
                dt_pedido_em, dt_lente_chegou, dt_montado_em, dt_montado_no_lab, dt_recebido_na_loja, dt_entregue_em, dt_aviso_pronto_em, aviso_pronto_count, laboratorio_id, lab_revision, lab_nome, lab_pedido_por_id,
                armacao_com_cliente, os_enviada_ao_lab,
                customers ( full_name, fone_movel, phone ),
                dependentes ( full_name ),
                vendas ( status )
            `)
            .eq('store_id', storeId)
            .or(`id.eq.${cleanQuery},protocolo_fisico.eq.${cleanQuery}`) as any

        if (byId) results = [...results, ...byId]
    }

    // ESTRATÉGIA A2: BUSCA POR PROTOCOLO (TEXTO - ilike)
    {
        const { data: byProtocolo } = await supabase
            .from('service_orders')
            .select(`
                id, venda_id, customer_id, created_at, protocolo_fisico,
                dt_pedido_em, dt_lente_chegou, dt_montado_em, dt_montado_no_lab, dt_recebido_na_loja, dt_entregue_em, dt_aviso_pronto_em, aviso_pronto_count, laboratorio_id, lab_revision, lab_nome, lab_pedido_por_id,
                armacao_com_cliente, os_enviada_ao_lab,
                customers ( full_name, fone_movel, phone ),
                dependentes ( full_name ),
                vendas ( status )
            `)
            .eq('store_id', storeId)
            .ilike('protocolo_fisico', `%${cleanQuery}%`)
            .order('created_at', { ascending: false })
            .limit(5) as any

        if (byProtocolo) results = [...results, ...byProtocolo]
    }

    // ESTRATÉGIA B: BUSCA POR NOME DO CLIENTE
    const { data: byCustomer } = await supabase
        .from('service_orders')
        .select(`
            id, venda_id, customer_id, created_at,
            dt_pedido_em, dt_lente_chegou, dt_montado_em, dt_montado_no_lab, dt_recebido_na_loja, dt_entregue_em, dt_aviso_pronto_em, aviso_pronto_count, laboratorio_id, lab_revision, lab_nome, lab_pedido_por_id,
            armacao_com_cliente, os_enviada_ao_lab,
            customers!inner ( full_name, fone_movel, phone ),
            dependentes ( full_name ),
            vendas!inner ( status )
        `)
        .eq('store_id', storeId)
        .ilike('customers.full_name', `%${cleanQuery}%`)
        .order('created_at', { ascending: false })
        .limit(5) as any

    if (byCustomer) results = [...results, ...byCustomer]

    // ESTRATÉGIA C: BUSCA POR NOME DO DEPENDENTE
    try {
        const { data: byDependente } = await supabase
            .from('service_orders')
            .select(`
                id, venda_id, customer_id, created_at,
                dt_pedido_em, dt_lente_chegou, dt_montado_em, dt_montado_no_lab, dt_recebido_na_loja, dt_entregue_em, dt_aviso_pronto_em, aviso_pronto_count, laboratorio_id, lab_revision, lab_nome, lab_pedido_por_id,
                armacao_com_cliente, os_enviada_ao_lab,
                customers ( full_name, fone_movel, phone ),
                dependentes!inner ( full_name ),
                vendas ( status )
            `)
            .eq('store_id', storeId)
            .ilike('dependentes.full_name', `%${cleanQuery}%`)
            .order('created_at', { ascending: false })
            .limit(5) as any

        if (byDependente) results = [...results, ...byDependente]
    } catch (error) {
        console.log("Erro busca dependente:", error)
    }

    // REMOVER DUPLICATAS
    const uniqueMap = new Map()
    results.forEach(item => uniqueMap.set(item.id, item))
    const uniqueResults = Array.from(uniqueMap.values())

    return uniqueResults.map((os: any) => ({
        id: os.id,
        venda_id: os.venda_id,
        customer_id: os.customer_id,
        created_at: os.created_at,
        customer_name: os.customers?.full_name || 'Consumidor',
        customer_phone: os.customers?.fone_movel || os.customers?.phone || null,
        dependente_name: os.dependentes?.full_name || null,
        protocolo_fisico: os.protocolo_fisico || null,
        status: os.vendas?.status || 'Indefinido',
        dt_pedido_em: os.dt_pedido_em,
        dt_lente_chegou: os.dt_lente_chegou,
        dt_montado_em: os.dt_montado_em,
        dt_montado_no_lab: os.dt_montado_no_lab,
        dt_recebido_na_loja: os.dt_recebido_na_loja,
        dt_entregue_em: os.dt_entregue_em,
        dt_aviso_pronto_em: os.dt_aviso_pronto_em ?? null,
        aviso_pronto_count: Number(os.aviso_pronto_count ?? 0),
        laboratorio_id: os.laboratorio_id,
        lab_revision: os.lab_revision,
        lab_nome: os.lab_nome,
        lab_pedido_por_id: os.lab_pedido_por_id,
        armacao_com_cliente: os.armacao_com_cliente ?? false,
        os_enviada_ao_lab: os.os_enviada_ao_lab ?? false
    }))
}

// 2. LISTAR OS PRONTAS PARA ENTREGA
export async function getReadyOSForDelivery(storeId: number): Promise<LabOSResult[]> {
    const { db: supabase } = await operationalAccess({storeId})

    const { data, error } = await (supabase.from('service_orders') as any)
        .select(`
            id,
            venda_id,
            customer_id,
            created_at,
            protocolo_fisico,
            dt_pedido_em,
            dt_lente_chegou,
            dt_montado_em,
            dt_montado_no_lab,
            dt_recebido_na_loja,
            dt_entregue_em,
            dt_aviso_pronto_em,
            aviso_pronto_count,
            os_enviada_ao_lab, armacao_com_cliente, laboratorio_id, lab_revision, lab_nome,
            lab_pedido_por_id,
            customers ( full_name, fone_movel, phone ),
            dependentes ( full_name ),
            vendas!inner ( status )
        `)
        .eq('store_id', storeId)
        .or('and(os_enviada_ao_lab.not.is.true,dt_montado_em.not.is.null),and(os_enviada_ao_lab.eq.true,dt_recebido_na_loja.not.is.null)')
        .is('dt_entregue_em', null)
        .is('lab_encerrada_em', null)
        .not('vendas.status', 'in', '("Cancelada","Devolvida")')
        .order('dt_montado_em', { ascending: true })

    if (error) {
        console.error("Erro ao buscar OS prontas para entrega:", error)
        return []
    }

    return (data || []).map((os: any) => ({
        id: os.id,
        venda_id: os.venda_id,
        customer_id: os.customer_id,
        created_at: os.created_at,
        customer_name: os.customers?.full_name || 'Consumidor',
        customer_phone: os.customers?.fone_movel || os.customers?.phone || null,
        dependente_name: os.dependentes?.full_name || null,
        protocolo_fisico: os.protocolo_fisico || null,
        status: os.vendas?.status || 'Indefinido',
        dt_pedido_em: os.dt_pedido_em,
        dt_lente_chegou: os.dt_lente_chegou,
        dt_montado_em: os.dt_montado_em,
        dt_montado_no_lab: os.dt_montado_no_lab,
        dt_recebido_na_loja: os.dt_recebido_na_loja,
        dt_entregue_em: os.dt_entregue_em,
        dt_aviso_pronto_em: os.dt_aviso_pronto_em ?? null,
        aviso_pronto_count: Number(os.aviso_pronto_count ?? 0),
        os_enviada_ao_lab: os.os_enviada_ao_lab, armacao_com_cliente: os.armacao_com_cliente,
        laboratorio_id: os.laboratorio_id,
        lab_revision: os.lab_revision,
        lab_nome: os.lab_nome,
        lab_pedido_por_id: os.lab_pedido_por_id
    }))
}

// 3. LISTAR TODAS AS OS ABERTAS DO LABORATORIO
export async function getOpenLabOS(storeId: number): Promise<LabOSResult[]> {
    const { db: supabase, tenantId } = await operationalAccess({storeId})
    const data = []
    for(let offset=0;;offset+=500){
        const { data: page, error } = await (supabase.from('service_orders') as any)
            .select(`
                id,
                venda_id,
                customer_id,
                created_at,
                protocolo_fisico,
                dt_pedido_em,
                dt_lente_chegou,
                dt_montado_em,
                dt_montado_no_lab,
                dt_recebido_na_loja,
                dt_entregue_em,
                dt_aviso_pronto_em,
                aviso_pronto_count,
                laboratorio_id, lab_revision, lab_nome,
                lab_pedido_por_id,
                armacao_com_cliente,
                os_enviada_ao_lab,
                customers ( full_name, fone_movel, phone ),
                dependentes ( full_name ),
                vendas!inner ( status )
            `)
            .eq('store_id', storeId).eq('tenant_id',tenantId)
            .is('dt_entregue_em', null)
            .is('lab_encerrada_em', null)
            .not('vendas.status', 'in', '("Cancelada","Devolvida")')
            .order('created_at', { ascending: true }).order('id').range(offset,offset+499)
        if (error) throw new Error('Não foi possível carregar as OS abertas.')
        data.push(...page)
        if(page.length<500) break
    }

    return data.map((os: any) => ({
        id: os.id,
        venda_id: os.venda_id,
        customer_id: os.customer_id,
        created_at: os.created_at,
        customer_name: os.customers?.full_name || 'Consumidor',
        customer_phone: os.customers?.fone_movel || os.customers?.phone || null,
        dependente_name: os.dependentes?.full_name || null,
        protocolo_fisico: os.protocolo_fisico || null,
        status: os.vendas?.status || 'Indefinido',
        dt_pedido_em: os.dt_pedido_em,
        dt_lente_chegou: os.dt_lente_chegou,
        dt_montado_em: os.dt_montado_em,
        dt_montado_no_lab: os.dt_montado_no_lab,
        dt_recebido_na_loja: os.dt_recebido_na_loja,
        dt_entregue_em: os.dt_entregue_em,
        dt_aviso_pronto_em: os.dt_aviso_pronto_em ?? null,
        aviso_pronto_count: Number(os.aviso_pronto_count ?? 0),
        laboratorio_id: os.laboratorio_id,
        lab_revision: os.lab_revision,
        lab_nome: os.lab_nome,
        lab_pedido_por_id: os.lab_pedido_por_id,
        armacao_com_cliente: os.armacao_com_cliente ?? false,
        os_enviada_ao_lab: os.os_enviada_ao_lab ?? false,
    }))
}

// 3b. TOGGLE DE FLAG BOOLEANA DO LABORATÓRIO
export async function toggleLabBoolean(
    osId: number,
    field: 'armacao_com_cliente' | 'os_enviada_ao_lab',
    value: boolean
): Promise<{ ok: boolean }> {
    const { db: supabase, storeId } = await operationalAccess({table: 'service_orders', id: osId})
    const {data:store} = await (supabase.from('stores') as any).select('settings').eq('id',storeId).maybeSingle()
    if (!store || store.settings?.has_own_lab === false) return {ok:false}
    if (!['armacao_com_cliente','os_enviada_ao_lab'].includes(field) || typeof value !== 'boolean') return {ok:false}
    const { error } = await (supabase.from('service_orders') as any)
        .update({ [field]: value })
        .eq('id', osId)
    return { ok: !error }
}

const trackingDates = ['dt_pedido_em', 'dt_lente_chegou', 'dt_montado_em', 'dt_montado_no_lab', 'dt_recebido_na_loja'] as const
type TrackingDate = typeof trackingDates[number]

async function moveLabStage(osId: number, storeId: number, field: TrackingDate, value: string | null) {
    const { data: { user } } = await createClient().auth.getUser()
    const profile = (user ? await getProfileByAdmin(user.id) : null) as
        { tenant_id: string; role: string; store_id: number | null } | null
    if (!trackingDates.includes(field) || !profile?.tenant_id || ['tower_user','platform_admin'].includes(profile.role) || (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) {
        return { success: false, message: 'Etapa inválida ou loja sem acesso.' }
    }

    const supabase = createAdminClient()
    const {data:store} = await (supabase.from('stores') as any).select('settings').eq('id',storeId).eq('tenant_id',profile.tenant_id).maybeSingle()
    if (!store) return {success:false,message:'Loja indisponível.'}
    const simplified = store.settings?.has_own_lab === false
    let snapshot
    if (simplified || store.settings?.lab_board === true) {
        const {data:os} = await (supabase.from('service_orders') as any)
            .select('dt_pedido_em,dt_lente_chegou,dt_montado_no_lab,dt_montado_em,dt_recebido_na_loja,os_enviada_ao_lab')
            .eq('id',osId).eq('store_id',storeId).eq('tenant_id',profile.tenant_id).maybeSingle()
        if (!os) return {success:false,message:'OS indisponível.'}
        const {current,previous} = getLabDropDestinations(os,simplified)
        const expected = value ? getAutoAdvanceField(current,simplified) : previous ? getRegressField(current,os,simplified) : null
        if (field!==expected) return {success:false,message:'Atualize a OS e confira a etapa atual.'}
        snapshot = os
    }
    const updates = field === 'dt_recebido_na_loja'
        ? { dt_recebido_na_loja: value, dt_montado_em: value }
        : { [field]: value }
    let query = (supabase.from('service_orders') as any)
        .update(updates)
        .eq('id', osId)
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)
        .is('dt_entregue_em', null)
        .is('lab_encerrada_em', null)
    if (snapshot) {
        for (const key of trackingDates) {
            query = snapshot[key] == null ? query.is(key,null) : query.eq(key,snapshot[key])
        }
    }
    if (field === 'dt_montado_em') query = query.not('os_enviada_ao_lab','is',true)
    if (!simplified && (field === 'dt_recebido_na_loja' || field === 'dt_montado_no_lab')) {
        query = query.eq('os_enviada_ao_lab', true)
        if (field === 'dt_recebido_na_loja' && value) query = query.not('dt_montado_no_lab', 'is', null)
    }
    const { data, error } = await query.select('id').maybeSingle()
    if (error || !data) return { success: false, message: 'Não foi possível mover a OS. Confira a etapa atual.' }

    revalidatePath(`/dashboard/loja/${storeId}`)
    revalidatePath(`/dashboard/loja/${storeId}/laboratorio`)
    revalidatePath(`/dashboard/loja/${storeId}/entrega`)
    return { success: true, message: value ? 'Etapa atualizada.' : 'Etapa revertida.' }
}

export async function advanceLabStage(osId: number, storeId: number, field: TrackingDate) {
    return moveLabStage(osId, storeId, field, new Date().toISOString())
}

export async function regressLabStage(osId: number, storeId: number, field: TrackingDate) {
    return moveLabStage(osId, storeId, field, null)
}

// 7. BUSCAR PRODUTOS COM GRADE CADASTRADA
export type LensProductSimple = {
    id: number
    nome: string
}

export async function getLensProductsWithGrade(storeId: number): Promise<LensProductSimple[]> {
    const { db: supabase } = await operationalAccess({storeId})

    // Passo 1: buscar product_ids distintos que têm grade cadastrada
    const { data: variantRows } = await (supabase.from('product_variants') as any)
        .select('product_id')
        .eq('store_id', storeId)
        .not('esferico', 'is', null)
        .not('cilindrico', 'is', null)

    if (!variantRows?.length) return []

    const productIds = [...new Set<number>(variantRows.map((r: any) => r.product_id))]

    // Passo 2: buscar os nomes dos produtos
    const { data: productRows } = await (supabase.from('products') as any)
        .select('id, nome')
        .in('id', productIds)
        .eq('store_id', storeId)
        .order('nome', { ascending: true })

    if (!productRows) return []

    return productRows.map((p: any) => ({ id: p.id, nome: p.nome }))
}

// 8. BUSCAR VARIANTES DA GRADE DE UMA LENTE
export type LensVariantGrade = {
    id: number
    esferico: number
    cilindrico: number
    estoque_atual: number
}

export async function getLensGradeVariants(productId: number, storeId: number): Promise<LensVariantGrade[]> {
    const { db: supabase } = await operationalAccess({storeId})

    const { data } = await (supabase.from('product_variants') as any)
        .select('id, esferico, cilindrico, estoque_atual')
        .eq('product_id', productId)
        .eq('store_id', storeId)
        .not('esferico', 'is', null)
        .not('cilindrico', 'is', null)
        .order('esferico', { ascending: true })
        .order('cilindrico', { ascending: true })

    return data || []
}

// 5. SALVAR ATUALIZAÇÃO DO LABORATÓRIO
export async function updateLabTracking(osId: number, storeId: number, formData: FormData) {
    const supabase = createAdminClient()
    const { data: { user } } = await createClient().auth.getUser()
    const profile = user ? await getProfileByAdmin(user.id) as any : null
    if (!profile?.tenant_id || ['tower_user','platform_admin'].includes(profile.role) || !Number.isSafeInteger(osId) || osId <= 0 ||
        !Number.isSafeInteger(storeId) || storeId <= 0 ||
        (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) {
        return { success: false, message: 'Sem acesso a esta loja.' }
    }
    const { data: store } = await (supabase.from('stores') as any)
        .select('id,settings').eq('id', storeId).eq('tenant_id', profile.tenant_id).maybeSingle()
    if (!store) return { success: false, message: 'Loja não encontrada nesta empresa.' }
    const toIsoOrNull = (fieldName: string) => {
        const rawValue = formData.get(fieldName)?.toString()
        if (!rawValue) return null

        const parsedDate = new Date(rawValue)
        if (Number.isNaN(parsedDate.getTime())) return null

        return parsedDate.toISOString()
    }

    const {data: current} = await (supabase.from('service_orders') as any).select('os_enviada_ao_lab,dt_pedido_em,dt_lente_chegou,dt_montado_em,dt_montado_no_lab,dt_recebido_na_loja').eq('id',osId).eq('store_id',storeId).eq('tenant_id',profile.tenant_id).maybeSingle()
    if (!current) return {success:false, message:'OS não encontrada.'}
    const simplified = store.settings?.has_own_lab === false
    const returned = formData.has('dt_recebido_na_loja') ? toIsoOrNull('dt_recebido_na_loja') : current.dt_recebido_na_loja
    const assembled = formData.has('dt_montado_no_lab') ? toIsoOrNull('dt_montado_no_lab') : current.dt_montado_no_lab
    if (!simplified && current.os_enviada_ao_lab && returned && !assembled && !current.dt_recebido_na_loja) return {success:false, message:'Confirme a montagem no laboratório antes do retorno.'}
    if (!simplified && current.os_enviada_ao_lab && !returned && toIsoOrNull('dt_entregue_em')) return {success:false, message:'Confirme o retorno à loja antes da entrega.'}
    let tracking
    if (simplified) {
        try {
            tracking = externalTrackingPatch(current,toIsoOrNull('dt_pedido_em'),toIsoOrNull('dt_montado_em'),toIsoOrNull('dt_entregue_em'))
        } catch (err) {
            return {success:false,message:err instanceof Error ? err.message : 'Datas inválidas.'}
        }
    }
    const board = store.settings?.lab_board === true
    const assignment = board ? assignmentInput(formData) : null
    const updates = {
        dt_pedido_em: toIsoOrNull('dt_pedido_em'),
        ...(board ? (assignment ? {laboratorio_id:assignment.id} : {}) :
            formData.has('lab_nome') ? {lab_nome:formData.get('lab_nome')?.toString() || null} : {}),
        ...(tracking ?? {
            dt_lente_chegou: toIsoOrNull('dt_lente_chegou'),
            dt_montado_em: current.os_enviada_ao_lab ? returned : toIsoOrNull('dt_montado_em'),
            ...(formData.has('dt_montado_no_lab') ? { dt_montado_no_lab: toIsoOrNull('dt_montado_no_lab') } : {}),
            ...(formData.has('dt_recebido_na_loja') ? { dt_recebido_na_loja: toIsoOrNull('dt_recebido_na_loja') } : {}),
            dt_entregue_em: toIsoOrNull('dt_entregue_em'),
        }),
        lab_pedido_por_id: formData.get('lab_pedido_por_id') ? Number(formData.get('lab_pedido_por_id')) : null
    }

    // O trigger confirma data, liberacao do NFC e evento na mesma transacao.
    let trackingQuery = (supabase.from('service_orders') as any)
        .update(updates)
        .eq('id', osId)
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)
    if (assignment) trackingQuery = trackingQuery.eq('lab_revision',assignment.revision)
    const { data: savedOrder, error } = await trackingQuery.select('id').maybeSingle()

    if (error) {
        console.error("Erro update lab:", error)
        return { success: false, message: 'Não foi possível confirmar o rastreio e a liberação do envelope. Atualize a OS e confira antes de repetir.' }
    }

    if (!savedOrder) return { success: false, message: 'OS indisponível ou modificada. Reabra e confira o laboratório.' }

    revalidatePath(`/dashboard/loja/${storeId}`)
    revalidatePath(`/nfc/${storeId}`)
    return { success: true }
}

// 6. ATUALIZAR TELEFONE DO CLIENTE
export async function updateCustomerPhone(customerId: number, storeId: number, phone: string) {
    const { db: supabase } = await operationalAccess({storeId})

    const { error } = await (supabase.from('customers') as any)
        .update({ fone_movel: phone })
        .eq('id', customerId)
        .eq('store_id', storeId)

    if (error) {
        console.error("Erro update phone:", error)
        return { success: false, message: 'Erro ao atualizar telefone.' }
    }

    // Revalidação para garantir dados novos na busca subsequente
    revalidatePath(`/dashboard/loja/${storeId}`)
    return { success: true }
}
