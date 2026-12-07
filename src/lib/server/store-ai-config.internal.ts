import 'server-only'

import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/database.types'
import type { StoreSettings } from '@/lib/store-modules'
import {
  AI_SUGGESTION_CONFIG_DEFAULTS,
  CLINICAL_CATEGORY_LABELS,
  type AiConfigBrandsByCategory,
  type AiConfigCatalogInfo,
  type AiLabPreference,
  type AiStoreInvestmentProfile,
  type AiStoreProfileLevel,
  type AiSuggestionConfig,
} from '@/lib/types/ai-config.types'

type StoreRow = Database['public']['Tables']['stores']['Row']

type ActiveCatalogActivationRow = {
  global_version_id: string | null
}

type ActiveCatalogVersionRow = {
  id: string | null
  laboratorio: string | null
}

type AiCatalogActivationRow = {
  id: number | string
  global_version_id: string | null
}

type AiCatalogVersionInfoRow = {
  id: string
  laboratorio: string
  versao: string
}

type AiTenantOfferRow = {
  global_offer_id: string | null
}

type AiLensOfferRow = {
  family_id: string | null
  clinical_category: string | null
  raw_label: string | null
  canonical_label: string | null
}

type AiLensFamilyRow = {
  id: string
  nome: string
  clinical_category: string | null
}

type StoreTableApi = {
  select: (columns: string) => {
    eq: (column: string, value: number) => {
      single: () => Promise<{ data: StoreRow | null; error: { message: string } | null }>
    }
  }
}

export async function loadStoreRowInternal(storeId: number): Promise<StoreRow | null> {
  if (!Number.isSafeInteger(storeId) || storeId <= 0) return null
  const storesTable = createAdminClient().from('stores') as unknown as StoreTableApi
  try {
    const { data } = await storesTable
      .select('*')
      .eq('id', storeId)
      .single()
    return data
  } catch {
    return null
  }
}

function resolveConfigBrandLabel(family: AiLensFamilyRow, offer: AiLensOfferRow): string {
  if (family.clinical_category !== 'mista') return family.nome

  const descriptor = `${offer.raw_label || ''} ${offer.canonical_label || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  if (descriptor.includes('stellest')) return 'Stellest'
  if (descriptor.includes('miyosmart')) return 'MiYOSMART'
  if (descriptor.includes('miokids')) return 'MioKids'
  if (descriptor.includes('eyezen kids')) return 'Eyezen Kids'
  if (descriptor.includes('airwear') && descriptor.includes('kids')) return 'Airwear Kids'

  return family.nome
}

async function getActiveCatalogLabPreferences(storeId: number): Promise<AiLabPreference[]> {
  const supabaseAdmin = createAdminClient()

  const { data: activations } = await supabaseAdmin
    .from('tenant_catalog_activations')
    .select('global_version_id')
    .eq('store_id', storeId)
    .eq('status', 'active')

  const activeActivations = (activations || []) as ActiveCatalogActivationRow[]
  const versionIds = [
    ...new Set(
      activeActivations
        .map((activation) => activation.global_version_id)
        .filter((versionId): versionId is string => Boolean(versionId)),
    ),
  ]
  if (!versionIds.length) return []

  const { data: versions } = await supabaseAdmin
    .from('global_catalog_versions')
    .select('id,laboratorio')
    .in('id', versionIds)

  const activeVersions = (versions || []) as ActiveCatalogVersionRow[]

  return activeVersions
    .filter((version): version is { id: string; laboratorio: string } =>
      Boolean(version.id && version.laboratorio),
    )
    .map((version) => ({
      versionId: version.id,
      laboratorio: version.laboratorio,
      weight: 3,
    }))
}

function syncLabPreferencesWithActiveCatalogs(
  savedPreferences: AiLabPreference[] = [],
  activeCatalogs: AiLabPreference[] = [],
): AiLabPreference[] {
  if (!activeCatalogs.length) return savedPreferences

  return activeCatalogs.map((activeCatalog) => {
    const savedByVersion = savedPreferences.find((pref) => pref.versionId === activeCatalog.versionId)
    const savedByLab = savedPreferences.find(
      (pref) => pref.laboratorio?.toLowerCase() === activeCatalog.laboratorio.toLowerCase(),
    )
    const saved = savedByVersion || savedByLab

    return {
      versionId: activeCatalog.versionId,
      laboratorio: activeCatalog.laboratorio,
      weight: saved?.weight ?? 3,
    }
  })
}

async function fetchTenantOfferRowsByActivationIds(
  activationIds: Array<number | string>,
): Promise<AiTenantOfferRow[]> {
  if (!activationIds.length) return []

  const supabaseAdmin = createAdminClient()
  const pageSize = 1000
  const rows: AiTenantOfferRow[] = []

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabaseAdmin
      .from('tenant_commercial_offers')
      .select('global_offer_id')
      .in('activation_id', activationIds)
      .range(from, from + pageSize - 1)

    if (error) throw new Error(error.message)

    const page = (data || []) as AiTenantOfferRow[]
    rows.push(...page)

    if (page.length < pageSize) break
  }

  return rows
}

export async function loadStoreAiSuggestionConfigInternal(storeId: number): Promise<AiSuggestionConfig> {
  const store = await loadStoreRowInternal(storeId)
  if (!store) return { ...AI_SUGGESTION_CONFIG_DEFAULTS }

  const settings = (store.settings || {}) as StoreSettings
  const saved = settings.ai_suggestion_config as AiSuggestionConfig | undefined
  const activeCatalogPreferences = await getActiveCatalogLabPreferences(storeId)

  const legacyProfile = saved?.store_profile as Record<string, unknown> | undefined
  const legacySensitivity = legacyProfile?.price_sensitivity as AiStoreProfileLevel | undefined
  const legacyPremium = legacyProfile?.premium_preference as AiStoreProfileLevel | undefined

  let investmentProfile: AiStoreInvestmentProfile = AI_SUGGESTION_CONFIG_DEFAULTS.store_profile.investment_profile
  if (legacySensitivity || legacyPremium) {
    if (legacySensitivity === 'alto') investmentProfile = 'economico'
    if (legacyPremium === 'alto') investmentProfile = 'premium'
    if (legacySensitivity === 'baixo' && legacyPremium === 'baixo') investmentProfile = 'equilibrado'
  }

  return {
    lab_preferences: syncLabPreferencesWithActiveCatalogs(saved?.lab_preferences, activeCatalogPreferences),
    store_profile: {
      investment_profile: (legacyProfile?.investment_profile as AiStoreInvestmentProfile) || investmentProfile,
      tech_adoption: (legacyProfile?.tech_adoption as AiStoreProfileLevel) || 'medio',
      aesthetic_priority: (legacyProfile?.aesthetic_priority as AiStoreProfileLevel) || 'medio',
    },
    category_brand_preferences: saved?.category_brand_preferences ?? {},
  }
}

export async function loadStoreAiConfigCatalogDataInternal(storeId: number): Promise<{
  catalogs: AiConfigCatalogInfo[]
  brandsByCategory: AiConfigBrandsByCategory[]
}> {
  const supabaseAdmin = createAdminClient()

  const { data: activations } = await supabaseAdmin
    .from('tenant_catalog_activations')
    .select('id,global_version_id')
    .eq('store_id', storeId)
    .eq('status', 'active')

  const activeActivations = (activations || []) as AiCatalogActivationRow[]
  if (!activeActivations.length) return { catalogs: [], brandsByCategory: [] }

  const versionIds = [
    ...new Set(
      activeActivations
        .map((activation) => activation.global_version_id)
        .filter((versionId): versionId is string => Boolean(versionId)),
    ),
  ]
  const { data: versions } = await supabaseAdmin
    .from('global_catalog_versions')
    .select('id,laboratorio,versao')
    .in('id', versionIds)

  const catalogVersions = (versions || []) as AiCatalogVersionInfoRow[]
  const catalogs: AiConfigCatalogInfo[] = catalogVersions.map((version) => ({
    versionId: version.id,
    laboratorio: version.laboratorio,
    versao: version.versao,
  }))

  const activationIds = activeActivations.map((activation) => activation.id)
  const activeTenantOffers = await fetchTenantOfferRowsByActivationIds(activationIds)
  const globalOfferIds = [
    ...new Set(
      activeTenantOffers
        .map((offer) => offer.global_offer_id)
        .filter((offerId): offerId is string => Boolean(offerId)),
    ),
  ]
  if (!globalOfferIds.length) return { catalogs, brandsByCategory: [] }

  const CHUNK = 150
  const allOffers: AiLensOfferRow[] = []
  for (let i = 0; i < globalOfferIds.length; i += CHUNK) {
    const chunk = globalOfferIds.slice(i, i + CHUNK)
    const { data } = await supabaseAdmin
      .from('global_lens_offers')
      .select('family_id,clinical_category,raw_label,canonical_label')
      .in('id', chunk)
    allOffers.push(...((data || []) as AiLensOfferRow[]))
  }

  const familyIds = [
    ...new Set(
      allOffers
        .map((offer) => offer.family_id)
        .filter((familyId): familyId is string => Boolean(familyId)),
    ),
  ]
  const allFamilies: AiLensFamilyRow[] = []
  for (let i = 0; i < familyIds.length; i += CHUNK) {
    const chunk = familyIds.slice(i, i + CHUNK)
    const { data } = await supabaseAdmin
      .from('global_lens_families')
      .select('id,nome,clinical_category')
      .in('id', chunk)
    allFamilies.push(...((data || []) as AiLensFamilyRow[]))
  }

  const familyById = new Map(allFamilies.map((family) => [family.id, family]))
  const brandsByCat = new Map<string, Set<string>>()

  for (const offer of allOffers) {
    if (!offer.family_id) continue
    const family = familyById.get(offer.family_id)
    if (!family) continue

    const effectiveCategory = offer.clinical_category !== 'indefinida'
      ? offer.clinical_category
      : family.clinical_category !== 'mista'
        ? family.clinical_category
        : null

    if (!effectiveCategory || effectiveCategory === 'mista' || effectiveCategory === 'indefinida') continue

    if (!brandsByCat.has(effectiveCategory)) {
      brandsByCat.set(effectiveCategory, new Set())
    }
    brandsByCat.get(effectiveCategory)!.add(resolveConfigBrandLabel(family, offer))
  }

  const targetCategories = ['multifocal', 'ocupacional', 'controle_miopia', 'visao_simples', 'bifocal', 'plana_solar']
  const brandsByCategory: AiConfigBrandsByCategory[] = targetCategories
    .filter((cat) => brandsByCat.has(cat))
    .map((cat) => ({
      category: cat,
      categoryLabel: CLINICAL_CATEGORY_LABELS[cat] || cat,
      brands: Array.from(brandsByCat.get(cat)!).sort(),
    }))

  return { catalogs, brandsByCategory }
}
