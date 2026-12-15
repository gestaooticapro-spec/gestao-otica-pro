import 'server-only'
import { catalogUpdates } from '@/lib/catalog-updates'
import { classify, commercialFlags } from '@/lib/price-table-commercial'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import {
  collectPages, displayFeatures, priceRange, treatmentTags,
  type PriceTableCatalogOption, type PriceTableData, type PriceTableMixedOffer,
} from '@/lib/price-table'

type Version = { id: string; laboratorio: string; versao: string; status: string; publishedAt: string | null; createdAt: string }
type Activation = { id: string; global_version_id: string; activated_at: string | null }

// Called only after the page or action has checked the user, store and module.
export async function readCatalogs(storeId: number) {
  const db = createAdminClient({ noStore: true }) as any
  const [versions, activations] = await Promise.all([
    collectPages<Version>((from, to) => db.from('global_catalog_versions')
      .select('id,laboratorio,versao,status,publishedAt:published_at,createdAt:created_at').order('created_at', { ascending: false }).order('id').range(from, to)),
    collectPages<Activation>((from, to) => db.from('tenant_catalog_activations')
      .select('id,global_version_id,activated_at').eq('store_id', storeId).eq('status', 'active')
      .order('activated_at', { ascending: false }).order('id').range(from, to)),
  ])
  const byId = new Map(versions.map(v => [v.id, v]))
  const activeCatalogs = activations.map((a): PriceTableCatalogOption => {
    const v = byId.get(a.global_version_id)
    if (!v) throw new Error('Versão ativa não encontrada.')
    return { activationId: a.id, versionId: v.id, laboratorio: v.laboratorio, versao: v.versao, activatedAt: a.activated_at }
  })
  const updates = catalogUpdates(versions, activeCatalogs.map(c => c.versionId))
  return { versions: versions.filter(v => v.status === 'published'), activeCatalogs, updates }
}

type IndexRow = {
  activation_id: string
  display_name: string | null
  offer: {
    id: string
    family_id: string
    family: { nome: string; version_id: string }
    raw_label: string
    canonical_label: string | null
    clinical_category: string
    material: string | null
    indice_refracao: number | null
    features: Record<string, unknown> | null
    is_atomic_offer: boolean
    already_includes_treatment: boolean
    allows_composition: boolean
    base_price: number | null
    grids: { section: string | null }[]
    links: { treatment_id: string; special_price: number | null; price_mode: string }[]
  }
}

type Treatment = { id: string; nome: string; profile: Parameters<typeof treatmentTags>[0] }

async function readIndex(storeId: number, catalogs: PriceTableCatalogOption[], mixed: boolean) {
  const db = createAdminClient({ noStore: true }) as any
  const fields = mixed
    ? 'base_price,links:global_offer_treatments_compatibility(treatment_id,special_price,price_mode)'
    : `is_atomic_offer,already_includes_treatment,allows_composition,
       grids:global_offer_diopter_grids(section:metadata->>section_name),
       links:global_offer_treatments_compatibility(treatment_id)`
  const [rows, treatments] = await Promise.all([
    collectPages<IndexRow>((from, to) => db.from('tenant_commercial_offers')
      .select(`activation_id,display_name,offer:global_lens_offers!inner(
        id,family_id,family:global_lens_families!inner(nome,version_id),raw_label,canonical_label,
        clinical_category,material,indice_refracao,features,${fields})`)
      .eq('store_id', storeId).eq('is_active', true).in('activation_id', catalogs.map(c => c.activationId))
      .order('id').range(from, to)),
    collectPages<Treatment>((from, to) => db.from('global_treatments')
      .select('id,nome,profile:features->semantic_profile').in('version_id', catalogs.map(c => c.versionId))
      .order('id').range(from, to)),
  ])
  const sources = new Map(catalogs.map(c => [c.activationId, c]))
  const tags = new Map(treatments.map(t => [t.id, commercialFlags(treatmentTags(t.profile), t.nome)]))
  const offers = rows.map(row => {
    const o = row.offer
    const source = sources.get(row.activation_id)
    if (!source || source.versionId !== o.family.version_id) throw new Error('Oferta fora da tabela ativa.')
    const common = {
      globalOfferId: o.id, rawLabel: o.raw_label, canonicalLabel: o.canonical_label,
      displayName: row.display_name === o.canonical_label ? null : row.display_name,
      clinicalCategory: o.clinical_category, material: o.material,
      indiceRefracao: o.indice_refracao == null ? null : Number(o.indice_refracao),
      features: displayFeatures(o.features, mixed),
      commercial: classify(o.features ?? {}, [o.raw_label, o.canonical_label, row.display_name].join(' '),
        o.material, o.links, tags, mixed, o.base_price == null ? null : Number(o.base_price)),
    }
    return { common, o, source }
  })
  return { offers, treatments: treatments.map(({ id, nome }) => ({ id, nome })) }
}

export async function readLab(storeId: number, activeCatalogs: PriceTableCatalogOption[], selected: PriceTableCatalogOption): Promise<PriceTableData> {
  const { offers, treatments } = await readIndex(storeId, [selected], false)
  const families = new Map(offers.map(({ o }) => [o.family_id, { id: o.family_id, nome: o.family.nome }]))
  return {
    storeId, ...selected, activeCatalogs, treatments, families: [...families.values()],
    offers: offers.map(({ common, o }) => ({
      ...common, familyId: o.family_id, isAtomicOffer: o.is_atomic_offer,
      alreadyIncludesTreatment: o.already_includes_treatment, allowsComposition: o.allows_composition,
      sectionName: o.grids[0]?.section ?? null, basePrice: null,
    })),
  }
}

export async function readMixed(storeId: number, catalogs: PriceTableCatalogOption[]): Promise<PriceTableMixedOffer[]> {
  if (!catalogs.length) return []
  const { offers } = await readIndex(storeId, catalogs, true)
  return offers.map(({ common, o, source }) => ({
    ...common, familyName: o.family.nome, sourceLaboratorio: source.laboratorio,
    sourceVersao: source.versao, sourceVersionId: source.versionId,
    ...priceRange(o.base_price == null ? null : Number(o.base_price), o.links),
  }))
}

export async function readGeometryNames() {
  const db = createClient() as any
  const rows = await collectPages<{ family_name: string }>((from, to) => db.from('global_lens_geometry')
    .select('family_name').order('family_name').range(from, to))
  return rows.map(row => row.family_name)
}
