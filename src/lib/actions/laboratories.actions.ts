'use server'
import { operationalAccess } from '@/lib/server/operational-store'
import { type LabDirectory, type Laboratory, type LegacyOrder } from '@/lib/laboratories'

export async function labDirectory(storeId: number, manage = false): Promise<LabDirectory> {
    const { db, tenantId } = await operationalAccess({ storeId }, manage)
    const { data: store, error } = await (db.from('stores') as any)
        .select('settings')
        .eq('tenant_id', tenantId)
        .eq('id', storeId)
        .single()
    if (error || !store) throw new Error('Não foi possível carregar a loja.')
    const enabled = (store.settings as { lab_board?: boolean } | null)?.lab_board === true
    if (!enabled && !manage) return { enabled, labs: [] }
    const result = await (db.from('store_laboratories') as any)
        .select('id,name,active,preference')
        .eq('store_id', storeId)
        .order('name')
    if (result.error) throw new Error('Confira a migração de laboratórios.')
    const labs = result.data as Laboratory[]
    const settings = store.settings ?? {}
    // Older registrations kept a single preference on each laboratory.
    const standard = (type: 'vs' | 'multi') => {
        const key = 'lab_default_' + type
        return key in settings ? settings[key] : labs.find((l) => l.active && l.preference === type)?.id
    }
    const vs = standard('vs')
    const multi = standard('multi')
    return {
        enabled,
        labs: labs.map((l) => ({
            ...l,
            preference: !l.active
                ? null
                : l.id === vs
                  ? l.id === multi
                      ? 'both'
                      : 'vs'
                  : l.id === multi
                    ? 'multi'
                    : null,
        })),
        timezone: store.settings?.store_hours?.timezone || 'America/Sao_Paulo',
    }
}

export async function saveLaboratory(storeId: number, lab: Pick<Laboratory, 'id' | 'name' | 'active'>) {
    const { db } = await operationalAccess({ storeId }, true)
    const name = lab.name.trim()
    if (!name || name.length > 100 || typeof lab.active !== 'boolean') return 'Confira os dados do laboratório.'
    const values = { name, active: lab.active }
    const table = db.from('store_laboratories') as any
    const query = lab.id
        ? table.update(values).eq('store_id', storeId).eq('id', lab.id)
        : table.insert({ ...values, store_id: storeId })
    const { error } = await query.select('id').single()
    if (error?.code === '23505') return 'Já existe um laboratório com esse nome na loja.'
    if (error?.code === 'P0001') return error.message
    return error ? 'Não foi possível salvar o laboratório.' : ''
}

export async function moveLab(storeId: number, osId: number, revision: number, destination: number) {
    const { db, tenantId } = await operationalAccess({ storeId })
    if (![osId, revision, destination].every(Number.isSafeInteger) || destination <= 0) return 'Destino inválido.'
    // The assignment trigger validates the destination and writes history in the same transaction.
    const { data, error } = await (db.from('service_orders') as any)
        .update({ laboratorio_id: destination })
        .eq('store_id', storeId)
        .eq('tenant_id', tenantId)
        .eq('id', osId)
        .eq('lab_revision', revision)
        .is('dt_entregue_em', null)
        .is('lab_encerrada_em', null)
        .select('id')
        .maybeSingle()
    if (error) return error.code === 'P0001' ? error.message : 'Transferência não confirmada. Confira a OS.'
    return data ? '' : 'A OS mudou em outra tela. Confira a coluna atual.'
}

export async function labHistory(storeId: number, osId: number) {
    const { db } = await operationalAccess({ storeId })
    const { data, error } = await (db.from('lab_transfers') as any)
        .select('id,origin,destination,moved_at')
        .eq('store_id', storeId)
        .eq('os_id', osId)
        .order('id')
    if (error) throw new Error('Histórico indisponível.')
    return data as { id: number; origin: string; destination: string; moved_at: string }[]
}

export async function legacyOrders(storeId: number): Promise<LegacyOrder[]> {
    const { db, tenantId } = await operationalAccess({ storeId }, true)
    const rows: LegacyOrder[] = []
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await (db.from('service_orders') as any)
            .select('id,lab_nome,lab_revision,vendas!inner(status)')
            .eq('store_id', storeId)
            .eq('tenant_id', tenantId)
            .is('laboratorio_id', null)
            .is('dt_entregue_em', null)
            .is('lab_encerrada_em', null)
            .not('vendas.status', 'in', '("Cancelada","Devolvida")')
            .order('id')
            .range(offset, offset + 499)
        if (error) throw new Error('Não foi possível consultar as OS antigas.')
        rows.push(...(data as unknown as LegacyOrder[]))
        if (data.length < 500) return rows
    }
}

export async function linkLegacyOrders(
    storeId: number,
    approved: { id: number; revision: number; destination: number }[],
) {
    const { db, tenantId } = await operationalAccess({ storeId }, true)
    const { data, error } = await (db as any).rpc('link_legacy_laboratories', {
        p_store: storeId,
        p_tenant: tenantId,
        p_rows: approved,
    })
    if (error) throw new Error('Não foi possível vincular as OS antigas.')
    return Number(data)
}
