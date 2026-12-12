'use server'

import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isStoreModuleEnabledForStore } from '@/lib/store-modules.server'
import { readCatalogs, readMixed } from '@/lib/server/price-table'
import { collectPages, gridRanges, type FamilyDetails } from '@/lib/price-table'

async function getPriceTableContext(storeId: number) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Usuário não autenticado.')

  const profile = (await getProfileByAdmin(user.id)) as any
  if (!profile) throw new Error('Perfil inválido.')

  const allowedRoles = ['admin', 'manager', 'store_operator', 'vendedor', 'tecnico']
  if (!allowedRoles.includes(profile.role)) throw new Error('Acesso negado.')

  const hasStoreAccess = profile.role === 'admin' || profile.store_id === storeId
  if (!hasStoreAccess) throw new Error('Acesso negado.')

  if (!await isStoreModuleEnabledForStore(storeId, 'globalTables')) throw new Error('Módulo desativado.')
}

export async function getLensSearchIndex(storeId: number) {
  await getPriceTableContext(storeId)
  const { activeCatalogs } = await readCatalogs(storeId)
  return readMixed(storeId, activeCatalogs)
}

type FamilyRow = {
  offer: {
    id: string
    base_price: number | null
    grids: {
      sph_min: number | null; sph_max: number | null
      cyl_min: number | null; cyl_max: number | null
      add_min: number | null; add_max: number | null
      metadata: Record<string, unknown> | null
    }[]
    links: { treatment_id: string; special_price: number | null; price_mode: string }[]
  }
}

export async function getFamilyDetails(storeId: number, activationId: string, familyId: string): Promise<FamilyDetails> {
  await getPriceTableContext(storeId)
  const db = createAdminClient({ noStore: true }) as any
  const rows = await collectPages<FamilyRow>((from, to) => db.from('tenant_commercial_offers')
    .select(`activation:tenant_catalog_activations!inner(id),offer:global_lens_offers!inner(
      id,base_price,links:global_offer_treatments_compatibility(treatment_id,special_price,price_mode),
      grids:global_offer_diopter_grids(sph_min,sph_max,cyl_min,cyl_max,add_min,add_max,metadata))`)
    .eq('store_id', storeId).eq('activation_id', activationId).eq('is_active', true)
    .eq('activation.store_id', storeId).eq('activation.status', 'active').eq('offer.family_id', familyId)
    .order('id').range(from, to))
  if (!rows.length) throw new Error('Família indisponível nesta loja.')
  const details: FamilyDetails = { prices: {}, grids: [], compatibilities: [] }
  for (const { offer } of rows) {
    // Preserve the laboratory table's existing handling of empty/zero prices.
    details.prices[offer.id] = offer.base_price ? Number(offer.base_price) : null
    for (const link of offer.links) {
      details.compatibilities.push({
        offerId: offer.id, treatmentId: link.treatment_id,
        specialPrice: link.special_price ? Number(link.special_price) : null,
        priceMode: link.price_mode === 'surcharge' ? 'surcharge' : 'final',
      })
    }
    for (const { metadata, ...grid } of offer.grids) {
      details.grids.push({ offerId: offer.id, ...gridRanges(grid), metadata })
    }
  }
  return details
}
