import 'server-only'
import type { Database } from '@/lib/database.types'
import { operationalAccess } from '@/lib/server/operational-store'
import { createClient } from '@/lib/supabase/server'
import type { createAdminClient } from '@/lib/supabase/admin'

// A lista e o contador devem usar a mesma idade, mesmo para reservas sem saldo.
export function stalledPreSales(db: ReturnType<typeof createAdminClient>, storeId: number, tenantId: string, countOnly = false, allOpen = false) {
    const cutoff = new Date(Date.now() - 21 * 86400000).toISOString()
    const query = (db.from('pre_sales' as never) as any)
        .select(countOnly ? 'id' : 'id,created_at,customers(full_name),employees!employee_id(full_name),stock_reservations(requested,held)',
            { count: 'exact', head: countOnly })
        .eq('store_id', storeId).eq('tenant_id', tenantId).eq('status', 'open')
        .order('created_at').order('id')
    return allOpen ? query : query.lt('created_at', cutoff)
}

export type PreSaleItem = {
    key: string
    product_id?: number
    variant_id?: number
    kind: 'Armacao' | 'Solar' | 'Lente' | 'Tratamento' | 'Servico' | 'Outro'
    description: string
    quantity: number
    unit: 'Unidade' | 'Par'
    unit_price: number
    details?: Record<string, unknown>
    eyes?: { order_key: string, eye: 'OD' | 'OE', variant_id?: number }[]
}
export type PreSaleOrder = {
    key: string
    protocol?: string
    dependent_id?: number
    prescription_id?: number
    fields: Record<string, unknown>
}
type Existing = { id: number, revision: number }
export type PreSaleCommand =
    | ((Existing | { id?: never, revision?: never }) & {
        action: 'save', customer_id: number, items: PreSaleItem[], orders: PreSaleOrder[],
        discount?: number, notes?: string
    })
    | (Existing & { action: 'cancel', reason?: string })
    | (Existing & { action: 'transfer', employee_id: number })

// Uso interno. O chamador monta o comando com dados comerciais validados.
// Uma nova tentativa após falha de rede deve repetir requestId e comando.
export async function preSaleActor(storeId: number, pin: string) {
    const { db, tenantId } = await operationalAccess({ storeId })
    const { data: { user } } = await createClient().auth.getUser()
    if (!user || !/^[0-9]{4,6}$/.test(pin)) throw new Error('Informe o PIN de um funcionário ativo.')
    const { data: actor, error: actorError } = await (db.from('employees') as any)
        .select('id').eq('tenant_id', tenantId).eq('store_id', storeId)
        .eq('is_active', true).eq('pin', pin).single()
    if (actorError || !actor) throw new Error('PIN inválido ou funcionário inativo nesta loja.')
    return {db, user, actor}
}

export async function writePreSale(storeId: number, requestId: string, pin: string, command: PreSaleCommand) {
    const {db, user, actor} = await preSaleActor(storeId, pin)
    const { data, error } = await (db as any).rpc('write_pre_sale', {
        p_user: user.id, p_store: storeId, p_actor: actor.id, p_request: requestId, p_data: command
    })
    if (error) throw new Error(error.message)
    return data as {
        id: number, revision: number, held: number, missing: number, preserved_prices: string[],
        reservations: { item_key: string, order_key: string | null, eye: 'OD' | 'OE' | null,
            product_id: number, variant_id: number | null, requested: number, held: number }[]
    }
}

export type DraftData = {
    id: number
    revision: number
    store_id: number
    customer_id: number
    employee_id: number
    created_at: string
    notes: string | null
    discount: number
    evaluation_id: number | null
    customers: { id: number, full_name: string }
    employees: { id: number, full_name: string, is_active: boolean }
    pre_sale_items: (Omit<PreSaleItem, 'key'> & { item_key: string })[]
    pre_sale_service_orders: (Omit<PreSaleOrder, 'key'> & { order_key: string })[]
    stock_reservations: { item_key:string, order_key:string|null, eye:'OD'|'OE'|null, variant_id:number|null, requested:number, held:number }[]
}

export async function readPreSale(storeId: number, id: number) {
    const { db, tenantId } = await operationalAccess({ storeId })
    const { data, error } = await (db as any).from('pre_sales')
        .select('id,revision,store_id,customer_id,employee_id,created_at,notes,discount,evaluation_id,customers(id,full_name),employees!employee_id(id,full_name,is_active),pre_sale_items(*),pre_sale_service_orders(*),stock_reservations(*)')
        .eq('tenant_id',tenantId).eq('store_id',storeId).eq('id',id).eq('status','open').maybeSingle()
    if (error) throw new Error('Não foi possível abrir o pré-atendimento. Confira as migrações.')
    return data as DraftData | null
}

export async function preSalePage(storeId: number, id: number) {
    const draft = await readPreSale(storeId,id)
    if (!draft) return null
    const {db,tenantId} = await operationalAccess({storeId})
    const lookups = await Promise.all([
        db.from('stores').select('settings').eq('id',storeId).eq('tenant_id',tenantId).single(),
        db.from('dependentes').select('*').eq('customer_id',draft.customer_id).eq('tenant_id',tenantId).eq('store_id',storeId),
        db.from('oftalmologistas').select('*').eq('store_id',storeId).order('nome_completo'),
        db.from('employees').select('id,full_name').eq('store_id',storeId).eq('tenant_id',tenantId).eq('is_active',true).order('full_name')
    ])
    if (lookups.some(result => result.error)) throw new Error('Não foi possível carregar os dados da loja.')
    const [store,dependents,doctors,employees] = lookups
    return { draft, settings: (store.data as unknown as {settings: import('@/lib/store-modules').StoreSettings}).settings,
        dependents: (dependents.data || []) as Database['public']['Tables']['dependentes']['Row'][],
        doctors: (doctors.data || []) as Database['public']['Tables']['oftalmologistas']['Row'][],
        employees: (employees.data || []) as {id:number,full_name:string}[] }
}

export async function startPreSale(storeId: number, user: string, seller: number | null,
    command: Extract<PreSaleCommand,{action:'save'}> & {
        indicado_por_status: string | null, indicado_por: string | null, evaluation_id?: number
    }, requestId = crypto.randomUUID()) {
    if (!seller) throw new Error('Selecione o vendedor que iniciou o atendimento.')
    const {db,tenantId} = await operationalAccess({storeId})
    // A coluna existe somente após a migração de promoção.
    const ready = await (db as any).from('pre_sales').select('id,evaluation_id').eq('store_id',storeId)
        .eq('tenant_id',tenantId).eq('status','open').eq('evaluation_id',command.evaluation_id ?? -1).maybeSingle()
    if (ready.error) throw new Error('Aplique a migração de promoção antes de iniciar pré-atendimentos.')
    if (ready.data && command.evaluation_id) return Number(ready.data.id)
    const {data,error} = await (db as any).rpc('write_pre_sale',{
        p_store:storeId,p_user:user,p_actor:seller,p_request:requestId,p_data:command
    })
    if (error) throw new Error(error.message)
    return Number(data.id)
}
