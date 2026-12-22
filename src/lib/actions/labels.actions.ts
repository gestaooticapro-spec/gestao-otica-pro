// ARQUIVO: src/lib/actions/labels.actions.ts
'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'
import { isStoreModuleEnabledForStore } from '@/lib/store-modules.server'

export type LabelQueueItem = {
    id: number
    product_id: number
    variant_id: number | null
    quantity: number
    created_at: string
    product_name: string
    product_barcode: string | null
    variant_name: string | null
    product_price: number
    product_ref: string | null
}

export type LabelActionResult = {
    success: boolean
    message: string
}

export type LabelSearchProduct = {
    id: number
    nome: string
    marca: string | null
    referencia: string | null
    codigo_barras: string | null
    preco_venda: number
    estoque_atual: number
    tipo_produto: string | null
}

async function getAuthorizedLabelContext(storeId: number): Promise<
    | { ok: true; admin: ReturnType<typeof createAdminClient>; profile: any }
    | { ok: false; message: string }
> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) {
        return { ok: false, message: 'Modulo de etiquetas desativado para esta loja.' }
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, message: 'Usuário não autenticado.' }

    const profile = await getProfileByAdmin(user.id) as any
    if (!profile) return { ok: false, message: 'Perfil não encontrado.' }

    if (profile.role !== 'admin' && Number(profile.store_id) !== Number(storeId)) {
        return { ok: false, message: 'Sem permissão para acessar esta loja.' }
    }

    return { ok: true, admin: createAdminClient(), profile }
}

export async function addToLabelQueue(
    storeId: number,
    productId: number,
    variantId: number | null,
    quantity: number = 1
): Promise<LabelActionResult> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) {
        return { success: false, message: 'Modulo de etiquetas desativado para esta loja.' }
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, message: 'Usuário não autenticado.' }

    const profile = await getProfileByAdmin(user.id) as any
    if (!profile) return { success: false, message: 'Perfil não encontrado.' }

    const admin = createAdminClient()

    // Check if item already exists in queue
    let query = (admin.from('label_queue') as any)
        .select('id, quantity')
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)
        .eq('product_id', productId)

    if (variantId) {
        query = query.eq('variant_id', variantId)
    } else {
        query = query.is('variant_id', null)
    }

    const { data: existing } = await query.maybeSingle()

    if (existing) {
        // Update quantity
        await (admin.from('label_queue') as any)
            .update({ quantity: existing.quantity + quantity })
            .eq('id', existing.id)
    } else {
        // Insert new
        const { error } = await (admin.from('label_queue') as any).insert({
            tenant_id: profile.tenant_id,
            store_id: storeId,
            product_id: productId,
            variant_id: variantId || null,
            quantity
        })
        if (error) {
            console.error('Erro ao adicionar à fila:', error)
            return { success: false, message: error.message }
        }
    }

    revalidatePath(`/dashboard/loja/${storeId}/estoque/etiquetas`)
    return { success: true, message: `${quantity} etiqueta(s) adicionada(s) à fila.` }
}

export async function removeFromLabelQueue(itemId: number, storeId: number): Promise<LabelActionResult> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) {
        return { success: false, message: 'Modulo de etiquetas desativado para esta loja.' }
    }

    const admin = createAdminClient()

    const { error } = await (admin.from('label_queue') as any)
        .delete()
        .eq('id', itemId)

    if (error) return { success: false, message: error.message }

    revalidatePath(`/dashboard/loja/${storeId}/estoque/etiquetas`)
    return { success: true, message: 'Item removido da fila.' }
}

export async function updateLabelQuantity(
    itemId: number,
    quantity: number,
    storeId: number
): Promise<LabelActionResult> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) {
        return { success: false, message: 'Modulo de etiquetas desativado para esta loja.' }
    }

    if (quantity < 1) return removeFromLabelQueue(itemId, storeId)

    const admin = createAdminClient()

    const { error } = await (admin.from('label_queue') as any)
        .update({ quantity })
        .eq('id', itemId)

    if (error) return { success: false, message: error.message }

    revalidatePath(`/dashboard/loja/${storeId}/estoque/etiquetas`)
    return { success: true, message: 'Quantidade atualizada.' }
}

export async function getLabelQueue(storeId: number): Promise<LabelQueueItem[]> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) return []

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []

    const profile = await getProfileByAdmin(user.id) as any
    if (!profile) return []

    const admin = createAdminClient()

    const { data, error } = await (admin.from('label_queue') as any)
        .select(`
            id, product_id, variant_id, quantity, created_at,
            products ( nome, codigo_barras, preco_venda, referencia ),
            product_variants ( nome_variante )
        `)
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)
        .order('created_at', { ascending: false })

    if (error) {
        console.error('Erro ao buscar fila de etiquetas:', error)
        return []
    }

    return (data || []).map((item: any) => ({
        id: item.id,
        product_id: item.product_id,
        variant_id: item.variant_id,
        quantity: item.quantity,
        created_at: item.created_at,
        product_name: item.products?.nome || 'Produto Removido',
        product_barcode: item.products?.codigo_barras || null,
        variant_name: item.product_variants?.nome_variante || null,
        product_price: item.products?.preco_venda || 0,
        product_ref: item.products?.referencia || null
    }))
}

export async function clearLabelQueue(storeId: number): Promise<LabelActionResult> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) {
        return { success: false, message: 'Modulo de etiquetas desativado para esta loja.' }
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, message: 'Usuário não autenticado.' }

    const profile = await getProfileByAdmin(user.id) as any
    if (!profile) return { success: false, message: 'Perfil não encontrado.' }

    const admin = createAdminClient()

    const { error } = await (admin.from('label_queue') as any)
        .delete()
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)

    if (error) return { success: false, message: error.message }

    revalidatePath(`/dashboard/loja/${storeId}/estoque/etiquetas`)
    return { success: true, message: 'Fila de etiquetas limpa.' }
}

// Suggest labels from recent stock entries
export async function suggestLabelsFromMovements(storeId: number): Promise<{
    product_id: number
    variant_id: number | null
    product_name: string
    product_barcode: string | null
    quantity: number
    movement_date: string
}[]> {
    if (!(await isStoreModuleEnabledForStore(storeId, 'labels'))) return []

    const admin = createAdminClient()

    // Get last 7 days of "Entrada" movements
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const { data, error } = await (admin.from('stock_movements') as any)
        .select(`
            product_id, variant_id, quantidade, created_at,
            products ( nome, codigo_barras, tipo_produto )
        `)
        .eq('store_id', storeId)
        .eq('tipo', 'Entrada')
        .gte('created_at', sevenDaysAgo.toISOString())
        .order('created_at', { ascending: false })

    if (error || !data) return []

    // Filter out lenses - they don't need physical labels
    const filtered = (data as any[]).filter((mov: any) => mov.products?.tipo_produto !== 'Lente')

    // Group by product_id + variant_id
    const grouped = new Map<string, any>()

    for (const mov of filtered) {
        const key = `${mov.product_id}-${mov.variant_id || 'null'}`
        if (grouped.has(key)) {
            grouped.get(key).quantity += mov.quantidade
        } else {
            grouped.set(key, {
                product_id: mov.product_id,
                variant_id: mov.variant_id,
                product_name: mov.products?.nome || 'Produto Removido',
                product_barcode: mov.products?.codigo_barras || null,
                quantity: mov.quantidade,
                movement_date: mov.created_at
            })
        }
    }

    return Array.from(grouped.values())
}

export async function getLabelProductBrands(storeId: number): Promise<string[]> {
    const context = await getAuthorizedLabelContext(storeId)
    if (!context.ok) return []

    const { admin, profile } = context
    const PAGE_SIZE = 1000
    const brandsSet = new Set<string>()
    let from = 0

    while (true) {
        const { data, error } = await (admin.from('products') as any)
            .select('marca')
            .eq('store_id', storeId)
            .eq('tenant_id', profile.tenant_id)
            .neq('tipo_produto', 'Lente')
            .neq('tipo_produto', 'Tratamento')
            .order('id')
            .range(from, from + PAGE_SIZE - 1)

        if (error || !data || data.length === 0) break

        for (const row of data as any[]) {
            const brand = (row.marca || 'SEM MARCA').trim().toUpperCase()
            if (brand) brandsSet.add(brand)
        }

        if (data.length < PAGE_SIZE) break
        from += PAGE_SIZE
    }

    return Array.from(brandsSet).sort((a, b) => {
        if (a === 'SEM MARCA') return 1
        if (b === 'SEM MARCA') return -1
        return a.localeCompare(b, 'pt-BR')
    })
}

export async function searchProductsForLabels(
    storeId: number,
    filters: {
        brand?: string
        query?: string
        onlyPositiveStock?: boolean
    }
): Promise<LabelSearchProduct[]> {
    const context = await getAuthorizedLabelContext(storeId)
    if (!context.ok) return []

    const brand = (filters.brand || '').trim()
    const cleanQuery = (filters.query || '').trim().replace(/[(),]/g, ' ').trim()
    const onlyPositiveStock = filters.onlyPositiveStock === true

    if (!brand && cleanQuery.length < 2) return []

    const { admin, profile } = context
    let queryBuilder = (admin.from('products') as any)
        .select('id, nome, marca, referencia, codigo_barras, preco_venda, estoque_atual, tipo_produto')
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)
        .neq('tipo_produto', 'Lente')
        .neq('tipo_produto', 'Tratamento')

    if (onlyPositiveStock) {
        queryBuilder = queryBuilder.gt('estoque_atual', 0)
    }

    const filterInMemory = brand === 'SEM MARCA' && cleanQuery.length > 0

    if (brand === 'SEM MARCA') {
        queryBuilder = queryBuilder.or('marca.is.null,marca.eq.""')
    } else if (brand) {
        queryBuilder = queryBuilder.ilike('marca', `%${brand}%`)
    }

    if (cleanQuery && !filterInMemory) {
        queryBuilder = queryBuilder.or(
            `nome.ilike.%${cleanQuery}%,marca.ilike.%${cleanQuery}%,referencia.ilike.%${cleanQuery}%,codigo_barras.ilike.%${cleanQuery}%`
        )
    }

    queryBuilder = queryBuilder
        .order('estoque_atual', { ascending: false })
        .order('nome', { ascending: true })
        .limit(filterInMemory ? 500 : 150)

    const { data, error } = await queryBuilder
    if (error) {
        console.error('Erro ao buscar produtos para etiquetas:', error)
        return []
    }

    let rows: LabelSearchProduct[] = (data || []).map((p: any) => ({
        id: p.id,
        nome: p.nome || 'Produto sem nome',
        marca: p.marca || null,
        referencia: p.referencia || null,
        codigo_barras: p.codigo_barras || null,
        preco_venda: Number(p.preco_venda || 0),
        estoque_atual: Number(p.estoque_atual || 0),
        tipo_produto: p.tipo_produto || null
    }))

    if (filterInMemory) {
        const needle = cleanQuery.toLowerCase()
        rows = rows.filter(p =>
            p.nome.toLowerCase().includes(needle) ||
            (p.marca || '').toLowerCase().includes(needle) ||
            (p.referencia || '').toLowerCase().includes(needle) ||
            (p.codigo_barras || '').toLowerCase().includes(needle)
        ).slice(0, 150)
    }

    return rows
}

export async function addMultipleToLabelQueue(
    storeId: number,
    items: Array<{ productId: number; variantId: number | null; quantity: number }>
): Promise<LabelActionResult> {
    const context = await getAuthorizedLabelContext(storeId)
    if (!context.ok) return { success: false, message: context.message }

    const validItems = items.filter(item => item.productId && Math.floor(item.quantity) >= 1)
    if (validItems.length === 0) {
        return { success: false, message: 'Nenhum item válido para adicionar.' }
    }

    const { admin, profile } = context
    let totalLabels = 0

    for (const item of validItems) {
        const quantity = Math.floor(item.quantity)
        let query = (admin.from('label_queue') as any)
            .select('id, quantity')
            .eq('store_id', storeId)
            .eq('tenant_id', profile.tenant_id)
            .eq('product_id', item.productId)

        if (item.variantId) {
            query = query.eq('variant_id', item.variantId)
        } else {
            query = query.is('variant_id', null)
        }

        const { data: existing } = await query.maybeSingle()

        if (existing) {
            const { error } = await (admin.from('label_queue') as any)
                .update({ quantity: existing.quantity + quantity })
                .eq('id', existing.id)
            if (error) {
                console.error('Erro ao atualizar item na fila:', error)
                return { success: false, message: error.message }
            }
        } else {
            const { error } = await (admin.from('label_queue') as any).insert({
                tenant_id: profile.tenant_id,
                store_id: storeId,
                product_id: item.productId,
                variant_id: item.variantId || null,
                quantity
            })
            if (error) {
                console.error('Erro ao inserir item na fila:', error)
                return { success: false, message: error.message }
            }
        }

        totalLabels += quantity
    }

    revalidatePath(`/dashboard/loja/${storeId}/estoque/etiquetas`)
    return {
        success: true,
        message: `${validItems.length} produto(s) (${totalLabels} etiqueta(s)) adicionado(s) à fila.`
    }
}
