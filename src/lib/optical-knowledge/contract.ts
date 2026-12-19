import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { RecommendationCatalog } from '../server/lens-recommendation'

const text = z.string().trim().min(1)
const id = z.uuid()
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const dimensions = z.array(z.enum(['D1','D2','D3','D4','D5','D6','D7','D8']))
const variant = z.strictObject({
  key: text, title: text, explanation: text, favored: dimensions,
  addition: z.tuple([z.number(), z.number()]).optional(),
  reachMeters: z.number().positive().optional(),
  supportDiopters: z.number().positive().optional(),
  requirements: z.array(text).optional(),
  purpose: z.enum(['progressive','single','solar','accessory']).optional(),
  digital: z.boolean().optional(),
  confirm: z.boolean().optional(),
})
const design = z.strictObject({
  key: text, title: text, purpose: text,
  source: z.strictObject({
    market: z.literal('BR'), reference: text, reviewed: z.iso.date(),
    evidence: z.enum(['manufacturer', 'catalog', 'reviewed-synthesis']),
  }),
  individualFitting: z.enum(['optional', 'required-for-benefit', 'unknown']),
  binocularNote: text.optional(),
  use: z.enum(['progressive','single','office','driving','sport','support','child','myopia','solar','bifocal','mixed']).optional(),
  requirements: z.array(text).optional(),
  sequence: z.strictObject({ group: text, level: z.number().int().positive() }).optional(),
  relation: z.strictObject({ target: text, kind: z.enum(['commercial','direct']) }).optional(),
  variants: z.array(variant).nonempty(),
})
export const opticalSchema = z.strictObject({
  format: z.union([z.literal(1), z.literal(2)]), scope: z.literal('pilot'), manufacturer: text,
  edition: id, technicalHash: digest,
  designs: z.array(design).nonempty(),
  links: z.array(z.strictObject({
    family: id, design: text, choices: z.array(text).nonempty(),
    exceptions: z.record(id, text),
  })).nonempty(),
  treatments: z.array(z.strictObject({
    id, name: text, residual: z.enum(['blue','green']).nullable(), ar: z.boolean().nullable(),
  })),
  missingGrades: z.array(id).optional(),
}).refine(data => {
  if (data.format === 2) {
    return data.missingGrades !== undefined && data.designs.every(d => d.use !== undefined)
  }
  return data.missingGrades === undefined && data.treatments.every(t => t.ar !== null) &&
    data.designs.every(d => !d.use && !d.sequence && !d.relation && !d.requirements &&
      d.variants.every(v => Object.keys(v).every(k => ['key','title','explanation','favored','addition'].includes(k))))
}, {
  message: 'Campos incompatíveis com o formato óptico informado',
})

export type OpticalPackage = z.infer<typeof opticalSchema>
export type OpticalDraft = Omit<OpticalPackage, 'technicalHash'>
type Catalog = Omit<RecommendationCatalog, 'treatments'> & {
  treatments: Array<RecommendationCatalog['treatments'][number] & { sourceVersionId?: string | null }>
}

// The v1 single-edition loader omits provenance on treatments only.
// Never infer it from a name or from an ambiguous multi-edition catalog.
function normalizeSingleEdition(c: Catalog): Catalog {
  const editions = new Set(c.families.map(f => f.sourceVersionId))
  const [edition] = editions
  if (!edition || editions.size !== 1) return c
  return { ...c, treatments: c.treatments.map(t => ({ ...t, sourceVersionId: t.sourceVersionId ?? edition })) }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([,v]) => v !== undefined)
    return '{' + entries.sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key,v]) => JSON.stringify(key) + ':' + canonical(v)).join(',') + '}'
  }
  return JSON.stringify(value)
}

export function hash(value: unknown) {
  return createHash('sha256').update(canonical(value)).digest('hex')
}

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}

function index<T>(items: T[], key: (row: T) => string) {
  const map = new Map(items.map(row => [key(row), row]))
  check(map.size === items.length, 'Identificador duplicado')
  return map
}

// Only the reviewed families. A price change or an unrelated family does not invalidate knowledge.
export function technicalHash(c: Catalog, links: OpticalDraft['links'], format: 1 | 2 = 1) {
  const features = (value: Record<string, unknown>) => format === 1 ? value :
    Object.fromEntries(Object.entries(value).filter(([key]) => !['cost_price','base_price','sale_price','special_price'].includes(key)))
  const families = new Set(links.map(link => link.family))
  const offers = c.offers.filter(o => families.has(o.family_id))
  const ids = new Set(offers.map(o => o.id))
  const pairs = c.compatibilities.filter(p => ids.has(p.offer_id))
  const treatments = new Set(pairs.map(p => p.treatment_id))
  const sorted = (rows: unknown[]) => rows.map(canonical).sort()
  return hash({
    families: sorted(c.families.filter(f => families.has(f.id))
      .map(f => [f.id, f.sourceVersionId, f.sourceLaboratorio, f.nome, f.clinical_category, f.design])),
    offers: sorted(offers.map(o => [o.id, o.family_id, o.sourceVersionId, o.raw_label, o.canonical_label,
      o.material, o.clinical_category, features(o.features), o.already_includes_treatment, o.allows_composition, o.is_atomic_offer])),
    grids: sorted(c.grids.filter(g => ids.has(g.offer_id))),
    pairs: sorted(pairs.map(p => [p.offer_id,p.treatment_id,p.price_mode])),
    treatments: sorted(c.treatments.filter(t => treatments.has(t.id))
      .map(t => [t.id, t.sourceVersionId, t.nome, t.tipo, features(t.features)])),
  })
}

// expectedHash comes from the trusted manifest, independently of the downloaded JSON.
export function openKnowledge(input: unknown, expectedHash: string, catalog: Catalog) {
  const c = normalizeSingleEdition(catalog)
  const data = opticalSchema.parse(input)
  check(hash(data) === expectedHash, 'Conteúdo óptico divergente')
  const designs = index(data.designs, d => d.key)
  const links = index(data.links, l => l.family)
  const families = index(c.families, f => f.id)
  const offers = index(c.offers.map(o => links.has(o.family_id) ? structuredClone(o) : o), o => o.id)
  const treatments = index(c.treatments, t => t.id)
  const rules = index(data.treatments, t => t.id)
  const grids = new Set(c.grids.map(g => g.offer_id))
  const missing = index(data.missingGrades ?? [], key => key)
  for (const id of missing.keys()) {
    const row = offers.get(id)
    check(data.format === 2 && row && links.has(row.family_id) && !grids.has(id), 'Exceção de grade inválida')
  }
  const pairs = new Set<string>()
  const composed = new Set<string>()
  const usedRules = new Set<string>()
  for (const pair of c.compatibilities) {
    const offer = offers.get(pair.offer_id)
    if (!offer || !links.has(offer.family_id)) continue
    const t = treatments.get(pair.treatment_id)
    check(t && t.sourceVersionId === data.edition && rules.get(t.id)?.name === t.nome, 'Tratamento sem vínculo')
    const key = offer.id + '/' + t.id
    check(!pairs.has(key), 'Composição duplicada')
    pairs.add(key)
    composed.add(offer.id)
    usedRules.add(t.id)
  }
  check(usedRules.size === rules.size, 'Tratamento órfão')
  const covered = new Map<string, string[]>()
  for (const link of data.links) {
    const family = families.get(link.family)
    const d = designs.get(link.design)
    check(family?.sourceVersionId === data.edition && family.sourceLaboratorio === data.manufacturer && d, 'Família ou edição incompatível')
    const variants = index(d.variants, v => v.key)
    for (const v of d.variants) {
      check(!v.addition || v.addition[0] <= v.addition[1], 'Intervalo de adição invertido')
      check(new Set(v.favored).size === v.favored.length, 'Dimensão duplicada')
    }
    index(link.choices, key => key)
    for (const key of link.choices) check(variants.has(key), 'Variante inexistente')
    for (const [offerId,key] of Object.entries(link.exceptions)) {
      check(offers.get(offerId)?.family_id === family.id && variants.has(key), 'Exceção sem vínculo')
    }
    const rows = c.offers.filter(o => o.family_id === family.id)
    check(rows.length, 'Família sem ofertas')
    for (const o of rows) {
      check(o.sourceVersionId === data.edition && (grids.has(o.id) || missing.has(o.id)), 'Oferta sem edição ou grade')
      if (data.format === 2) {
        check(composed.has(o.id) === o.allows_composition, 'Composição ausente ou conflitante')
        if (o.already_includes_treatment && o.allows_composition) {
          check(o.features.antirreflexo_externo === true, 'Sobreposição sem confirmação')
        }
      } else check(composed.has(o.id)
        ? o.allows_composition && !o.already_includes_treatment
        : o.already_includes_treatment && !o.allows_composition && typeof o.features.tratamento === 'string',
      'Composição ausente ou conflitante')
      covered.set(o.id, link.exceptions[o.id] ? [link.exceptions[o.id]] : link.choices)
    }
  }
  check(technicalHash(c, data.links, data.format) === data.technicalHash, 'Catálogo técnico divergente')

  function describe(offerId: string, treatmentId?: string) {
    const keys = covered.get(offerId)
    if (!keys) return null
    const o = offers.get(offerId)!
    check(treatmentId === undefined ? !composed.has(o.id) : pairs.has(o.id + '/' + treatmentId),
      'Composição indisponível')
    const rule = treatmentId ? rules.get(treatmentId) : undefined
    const d = designs.get(links.get(o.family_id)!.design)!
    const f = o.features
    const privateLabel = f.marca_propria === true
    const finishedAR = data.manufacturer === 'Haytek' && o.already_includes_treatment &&
      typeof f.embedded_variant === 'string' ? f.embedded_variant.match(/\bAR (Azul|Verde)\b/)?.[0] : undefined
    const embedded = f.tratamento ?? f.treatment_column ?? finishedAR
    const name = rule?.name ?? (typeof embedded === 'string' ? embedded : null)
    const residualBlue = name === 'AR Blue'
    const noAR = name === 'Verniz HC' || name === 'Sem AR' || name === 'Hi-Vision Hard'
    const isBlueControl = name === 'Blue Control' || name === 'No Risk Blue Control' || name === 'No Risk Blue'
    const includedAR = noAR ? false : isBlueControl || name === 'UV Premium' || residualBlue || finishedAR ||
      f.antirreflexo === true || /\b(Crizal|No Reflex|Trio Easy Clean|No-Risk|Antirreflexo|Hi-Vision|No Risk|Long Life|Easy Clean|Clean Extra|CleanExtra)\b/.test(name ?? '') ? true : null
    const accessory = f.not_standalone_lens === true || f.commercial_model === 'surcharge_only'
    const variants = d.variants.filter(v => keys.includes(v.key))
    if (data.format === 2) check(variants.every(v => (v.purpose === 'accessory') === accessory), 'Adicional inconsistente')
    return structuredClone({
      design: d.key, title: d.title, purpose: d.purpose, source: d.source,
      individualFitting: d.individualFitting, binocularNote: d.binocularNote,
      variants,
      ...(data.format === 2 ? {
        use: d.use, requirements: d.requirements ?? [], sequence: d.sequence, relation: d.relation,
        kind: accessory ? 'surcharge-only' : 'lens',
        gradeReference: privateLabel && !missing.has(o.id) && typeof f.equivalent_family === 'string'
          ? f.equivalent_family : null,
        grade: missing.has(o.id) ? 'missing' : f.grade_inferida || f.grade_inferida_de_haytek ||
          f.grade_conservadora || f.grade_inferida_provisoria || f.grade_nao_informada_na_fonte ||
          f.grade_consultar_laboratorio || privateLabel ? 'confirm' : 'catalog',
        madeToOrder: privateLabel ? true : typeof f.sob_demanda === 'boolean' ? f.sob_demanda : null,
        photo: typeof f.fotossensivel === 'boolean' ? f.fotossensivel : null,
        photoTechnology: !privateLabel && typeof f.photo_technology === 'string' ? f.photo_technology : null,
        externalAR: f.antirreflexo_externo === true,
        internalAR: f.face_interna === true || name?.includes('Face Interna') === true,
        confirmBlueFilter: residualBlue, uvProtection: name === 'UV Premium' ? true : null,
        arTier: name === 'UV Premium' ? 'premium' : null,
        treatmentReference: privateLabel && name === 'Blue Control' ? 'LongLife BlueControl' : null,
      } : {}),
      treatment: { name, included: !rule && o.already_includes_treatment && !accessory,
        residual: residualBlue || finishedAR === 'AR Azul' ? 'blue' : finishedAR === 'AR Verde' ? 'green' : rule?.residual ?? null,
        ar: rule ? rule.ar : includedAR },
      blueUV: privateLabel ? null : typeof f.blue_uv === 'boolean' ? f.blue_uv : null,
      blueControl: residualBlue || name === 'UV Premium' ? null : isBlueControl ? true : name === 'No Risk' ? false :
        typeof f.blue_control === 'boolean' ? f.blue_control : null,
    })
  }
  return { count: covered.size, describe }
}

// This is only a variant restriction. Both eyes still need the operational grade.
export function matchesAddition(v: z.infer<typeof variant>, additions: [number | null, number | null]) {
  const range = v.addition
  if (!range) return true
  if (additions.some(a => a !== null && !(a >= range[0] && a <= range[1]))) return false
  return additions.includes(null) ? null : true
}
