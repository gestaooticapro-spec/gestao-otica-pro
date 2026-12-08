import 'server-only'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function operationalAccess(target: {storeId: number} | {table: 'service_orders' | 'financiamento_loja' | 'financiamento_parcelas', id: number}, management = false) {
    const { data: { user } } = await createClient().auth.getUser()
    const profile = (user && await getProfileByAdmin(user.id)) as {tenant_id: string, store_id: number | null, role: string} | null
    if (!profile?.tenant_id || ['tower_user','platform_admin'].includes(profile.role ?? '') ||
        (management && !['admin','manager'].includes(profile.role ?? ''))) throw new Error('Acesso negado.')
    const db = createAdminClient()
    const byStore = 'storeId' in target
    const { data, error } = await (db.from(byStore ? 'stores' : target.table) as any)
        .select(byStore ? 'id' : 'store_id').eq('tenant_id', profile.tenant_id)
        .eq('id', byStore ? target.storeId : target.id).maybeSingle()
    const storeId = byStore ? data?.id : data?.store_id
    if (error || !storeId || (profile.role !== 'admin' && Number(profile.store_id) !== storeId)) throw new Error('Registro fora da loja autorizada.')
    return { db, storeId, tenantId: profile.tenant_id }
}
