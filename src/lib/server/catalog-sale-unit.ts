import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

// Call only after checking access to the sale and its store.
export async function catalogSaleUnit(storeId: number, offerId: string) {
  const db = createAdminClient({ noStore: true })
  const { data, error } = await (db.from('tenant_commercial_offers') as any)
    .select('offer:global_lens_offers!inner(sale_unit:features->>sale_unit)')
    .eq('store_id', storeId)
    .eq('global_offer_id', offerId)
    .eq('is_active', true)
    .maybeSingle()
  if (error || !data?.offer) return null
  return data.offer.sale_unit === 'pair_only' ? 'pair_only' : 'standard'
}
