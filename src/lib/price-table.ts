import type { Commercial } from './price-table-commercial'

export type PriceTableFamily = {
  id: string
  nome: string
}

export type PriceTableOffer = {
  familyId: string
  commercial: Commercial
  globalOfferId: string
  rawLabel: string
  canonicalLabel: string | null
  displayName: string | null
  clinicalCategory: string
  material: string | null
  indiceRefracao: number | null
  isAtomicOffer: boolean
  alreadyIncludesTreatment: boolean
  allowsComposition: boolean
  features: Record<string, unknown>
  allowedTreatments?: string[]
  basePrice: number | null
  sectionName: string | null
}

export type PriceTableTreatment = {
  id: string
  nome: string
}

export type PriceTableCompatibility = {
  offerId: string
  treatmentId: string
  specialPrice: number | null
  priceMode: 'final' | 'surcharge'
}

export type PriceTableGrid = {
  offerId: string
  sphMin: number | null
  sphMax: number | null
  cylMin: number | null
  cylMax: number | null
  addMin: number | null
  addMax: number | null
  metadata?: Record<string, unknown> | null
}

function normalizeRange(min: number | null, max: number | null): { min: number | null; max: number | null } {
  if (min == null || max == null) return { min, max }
  return min <= max ? { min, max } : { min: max, max: min }
}

export type PriceTableCatalogOption = {
  activationId: string
  versionId: string
  laboratorio: string
  versao: string
  activatedAt: string | null
}

export type PriceTableData = {
  storeId: number
  laboratorio: string
  versao: string
  activationId: string
  versionId: string
  activeCatalogs: PriceTableCatalogOption[]
  families: PriceTableFamily[]
  offers: PriceTableOffer[]
  treatments: PriceTableTreatment[]
}

export type FamilyDetails = {
  prices: Record<string, number | null>
  compatibilities: PriceTableCompatibility[]
  grids: PriceTableGrid[]
}

export type PriceTableMixedOffer = {
  commercial: Commercial
  globalOfferId: string
  familyName: string
  rawLabel: string
  canonicalLabel: string | null
  displayName: string | null
  clinicalCategory: string
  material: string | null
  indiceRefracao: number | null
  features: Record<string, unknown>
  minPrice: number | null
  maxPrice: number | null
  sourceLaboratorio: string
  sourceVersao: string
  sourceVersionId: string
}

type PriceRow = { special_price: number | null; price_mode: string }

export function priceRange(base: number | null, rows: PriceRow[]) {
  let minPrice = base
  let maxPrice = base
  for (const row of rows) {
    const special = row.special_price == null ? null : Number(row.special_price)
    const price = row.price_mode === 'surcharge' ? (base ?? 0) + (special ?? 0) : special ?? base
    if (price == null) continue
    minPrice = minPrice == null ? price : Math.min(minPrice, price)
    maxPrice = maxPrice == null ? price : Math.max(maxPrice, price)
  }
  return { minPrice, maxPrice }
}

export function treatmentTags(profile: { usage_tags?: string[]; benefit_tags?: string[] } | null) {
  return [
    ...(Array.isArray(profile?.usage_tags) ? profile.usage_tags : []).filter(Boolean).map(tag => `uso:${tag}`),
    ...(Array.isArray(profile?.benefit_tags) ? profile.benefit_tags : []).filter(Boolean).map(tag => `beneficio:${tag}`),
  ]
}

// Only the flags and scalar attributes read by filters and the atomic lens matrix travel to the client.
const matrixFields = new Set([
  'treatment_column', 'tratamento', 'treatment_group', 'photo', 'transitions',
  'photo_technology', 'photo_type', 'photo_brand', 'photo_variant', 'variant', 'variante',
])

export function displayFeatures(
  source: Record<string, unknown> | null,
  mixed: boolean,
) {
  const features: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source ?? {})) {
    if (key === 'min_fitting_height' || key === 'sale_unit' || (!mixed && matrixFields.has(key))) {
      features[key] = value
    }
  }
  return features
}

export function gridRanges(row: Record<string, number | null>) {
  const range = (key: string) => {
    const min = row[key + '_min']
    const max = row[key + '_max']
    return normalizeRange(min == null ? null : Number(min), max == null ? null : Number(max))
  }
  const sph = range('sph')
  const cyl = range('cyl')
  const add = range('add')
  return { sphMin: sph.min, sphMax: sph.max, cylMin: cyl.min, cylMax: cyl.max, addMin: add.min, addMax: add.max }
}

export async function collectPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    const { data, error } = await fetchPage(from, from + size - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < size) return rows
  }
}

export type PriceFilters = {
  clinicalFilter: string | null
  indiceFilter: number | null
  materialFilter: string | null
  alturaFilter: number | null
  featureFilter: string[]
  laboratorioFilter?: string | null
  familyFilter?: string | null
  sectionFilter?: string | null
}

export const emptyFilters: PriceFilters = {
  clinicalFilter: null, indiceFilter: null, materialFilter: null, alturaFilter: null, featureFilter: [],
}

export function filterPriceOffers<T extends PriceTableOffer | PriceTableMixedOffer>(
  offers: T[], filters: PriceFilters, matchesSearch: (offer: T) => boolean,
) {
  const counts = {
    laboratorioFilter: new Map<string, number>(), familyFilter: new Map<string, number>(),
    sectionFilter: new Map<string, number>(), clinicalFilter: new Map<string, number>(),
    materialFilter: new Map<string, number>(), indiceFilter: new Map<number, number>(),
    alturaFilter: new Map<number, number>(), featureFilter: new Map<string, number>(),
  }
  function add<K>(map: Map<K, number>, key: K) {
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  const filteredOffers: T[] = []
  const { clinicalFilter, indiceFilter, materialFilter, alturaFilter, featureFilter,
    laboratorioFilter, familyFilter, sectionFilter } = filters
  for (const offer of offers) {
    if (!matchesSearch(offer)) continue
    const mixed = 'sourceLaboratorio' in offer
    const { flags, alternatives, material } = offer.commercial
    const needed = featureFilter.filter(key => !flags.includes(key))
    const choices = needed.length
      ? alternatives?.filter(choice => needed.every(key => choice.flags.includes(key)))
      : alternatives
    if (needed.length && !choices?.length) continue

    const value = offer.features.min_fitting_height
    const height = value != null && Number.isFinite(Number(value)) ? Number(value) : null
    const fits = alturaFilter == null || (height != null && height <= alturaFilter)
    const sameMaterial = !materialFilter || material === materialFilter
    const index = indiceFilter == null || offer.indiceRefracao === indiceFilter
    const category = !clinicalFilter || offer.clinicalCategory === clinicalFilter
    const lab = !laboratorioFilter || (mixed && offer.sourceLaboratorio === laboratorioFilter)
    const family = !familyFilter || (mixed && offer.familyName === familyFilter)
    const section = !sectionFilter || (!mixed && offer.sectionName === sectionFilter)
    // Single-select buttons replace their own criterion, leaving all others in force.
    const misses = +!fits + +!sameMaterial + +!index + +!category + +!lab + +!family + +!section
    if (misses > 1) continue
    if ((!misses || !sameMaterial) && material) add(counts.materialFilter, material)
    if ((!misses || !index) && offer.indiceRefracao != null) add(counts.indiceFilter, offer.indiceRefracao)
    if ((!misses || !fits) && height != null) add(counts.alturaFilter, height)
    if ((!misses || !category) && offer.clinicalCategory && offer.clinicalCategory !== 'indefinida') {
      add(counts.clinicalFilter, offer.clinicalCategory)
    }
    if (mixed) {
      if (!misses || !lab) add(counts.laboratorioFilter, offer.sourceLaboratorio)
      if (!misses || !family) add(counts.familyFilter, offer.familyName)
    } else if ((!misses || !section) && offer.sectionName) add(counts.sectionFilter, offer.sectionName)
    if (misses) continue
    const available = new Set(flags)
    for (const choice of choices ?? []) for (const key of choice.flags) available.add(key)
    for (const key of available) add(counts.featureFilter, key)
    if (!needed.length || !choices) filteredOffers.push(offer)
    else if (mixed) {
      const mins = choices.flatMap(c => c.min == null ? [] : [c.min])
      const maxes = choices.flatMap(c => c.max == null ? [] : [c.max])
      filteredOffers.push({ ...offer, minPrice: mins.length ? Math.min(...mins) : null,
        maxPrice: maxes.length ? Math.max(...maxes) : null })
    } else {
      filteredOffers.push({ ...offer, allowedTreatments: choices.flatMap(c => c.ids ?? []) })
    }
  }
  // A mounting height is an upper limit. Count every known minimum up to that limit.
  if (alturaFilter != null && !counts.alturaFilter.has(alturaFilter)) counts.alturaFilter.set(alturaFilter, 0)
  let cumulative = 0
  for (const height of [...counts.alturaFilter.keys()].sort((a, b) => a - b)) {
    cumulative += counts.alturaFilter.get(height) ?? 0
    counts.alturaFilter.set(height, cumulative)
  }
  return { filteredOffers, counts }
}

export type PriceCounts = ReturnType<typeof filterPriceOffers>['counts']
