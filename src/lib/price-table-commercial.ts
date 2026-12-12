// Only explicitly recognised commercial attributes become buttons.
export const groups = [
  ['Fabricação', { pronta: 'Pronta entrega', surfaçada: 'Surfaçada', encomenda: 'Sob demanda' }],
  ['Tratamentos', {
    foto: 'Fotossensível', azul: 'Filtro azul', ar: 'Antirreflexo', risco: 'Antirrisco',
    hidro: 'Hidrofóbico', antiestatico: 'Antiestático', antiembacante: 'Antiembaçante',
  }],
  ['Tecnologia fotossensível', {
    transitions: 'Transitions', sensity: 'Sensity', photofusion: 'PhotoFusion',
    acclimates: 'Acclimates', chameleon: 'Chameleon', sunbird: 'Sunbird',
  }],
  ['Linha Transitions', { gens: 'Gen S', gen8: 'Gen 8', xtractive: 'XTRActive' }],
  ['Especiais', {
    solar: 'Solar', polarizada: 'Polarizada', espelhada: 'Espelhada', coloracao: 'Coloração',
    degrade: 'Degradê', esportiva: 'Esportiva', digital: 'Digital', infantil: 'Infantil',
    miopia: 'Controle de miopia', curta: 'Corredor curto',
  }],
  ['Uso e conforto', {
    telas: 'Uso em telas', noite: 'Dirigir à noite', diario: 'Uso diário', conforto: 'Conforto visual',
    limpeza: 'Facilidade de limpeza', durabilidade: 'Durabilidade',
  }],
] as const

export type Flag = keyof typeof aliases
const aliases = {
  foto: 'foto photo fotossensivel fotocromatica fotocromatico transitions',
  azul: 'blue_control blue_uv filtro_azul protecao_luz_azul',
  ar: 'antirreflexo antirreflexo_externo ar_premium reducao_reflexos',
  risco: 'anti_risco antirrisco resistencia_riscos', hidro: 'hidrofobico hidrofobica',
  antiestatico: 'antiestatico', antiembacante: 'antiembacante',
  pronta: 'pronta pronta_entrega acabada', surfaçada: 'surfacada surfacadas', encomenda: 'sob_demanda',
  polarizada: 'polarizada polarizado', espelhada: 'espelhada espelhado', solar: 'sun solar',
  coloracao: 'coloracao coloracao_especial', degrade: 'degrade', esportiva: 'sport sportwrap',
  digital: 'digital', infantil: 'uso_infantil', miopia: 'controle_miopia', curta: 'short',
  telas: 'uso_telas telas celular computador conforto_digital conforto_visual_telas',
  noite: 'dirigir_noite dirigir_a_noite', diario: 'uso_diario', conforto: 'conforto_visual',
  limpeza: 'facilidade_limpeza', durabilidade: 'durabilidade',
  transitions: 'marca_transitions', sensity: 'sensity', photofusion: 'photofusion', acclimates: 'acclimates',
  sunbird: 'sunbird', chameleon: 'chameleon', gens: 'transitions_gens transitions_gen_s',
  gen8: 'transitions_gen8 transitions_gen_8', xtractive: 'transitions_extractive transitions_xtractive',
}
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const dictionary = new Map<string, Flag>()
for (const key of Object.keys(aliases) as Flag[]) {
  for (const name of aliases[key].split(' ')) dictionary.set(name, key)
}
const technologies = new Set(Object.keys(groups[2][1]))
const generations = new Set(Object.keys(groups[3][1]))

export function parentOf(key: string): Flag | undefined {
  if (generations.has(key)) return 'transitions'
  if (technologies.has(key)) return 'foto'
}

export function toggleFlag(selected: string[], key: string) {
  if (!selected.includes(key)) return [...selected, key]
  return selected.filter(k => k !== key && parentOf(k) !== key && parentOf(parentOf(k) ?? '') !== key)
}

export function initialFlags(values: string[]) {
  const flags = new Set<string>()
  for (const value of values) {
    const key = Object.hasOwn(aliases, value) ? value : dictionary.get(normalize(value).replace(/^(uso|beneficio):/, ''))
    if (!key) continue
    const parent = parentOf(key)
    if (parent) {
      const root = parentOf(parent)
      if (root) flags.add(root)
      flags.add(parent)
    }
    flags.add(key)
  }
  return [...flags]
}

export function commercialFlags(keys: string[], label: string): Flag[] {
  const result = new Set<Flag>()
  for (const key of keys) {
    const id = dictionary.get(normalize(key).replace(/^(uso|beneficio):/, ''))
    if (id) result.add(id)
  }
  const text = normalize(label)
  if (/\b(foto|photo|fotossensivel|fotocromatica|fotocromatico)\b/.test(text)) result.add('foto')
  // Some imports mark all photochromic lenses as transitions, even other brands.
  if (/\btransitions?\b/.test(text)) result.add('transitions')
  if (/\bsensity\b/.test(text)) result.add('sensity')
  if (/\bphoto\s?fusion\b/.test(text)) result.add('photofusion')
  if (/\bacclimates\b/.test(text)) result.add('acclimates')
  if (/\bchameleon\b/.test(text)) result.add('chameleon')
  if (/\bsunbird\b/.test(text)) result.add('sunbird')
  if (/\btransitions?\s+gen(?:eration)?\s*s\b/.test(text)) result.add('gens')
  if (/\btransitions?\s+gen(?:eration)?\s*8\b/.test(text)) result.add('gen8')
  if (/\b(?:xtractive|extractive)\b/.test(text)) result.add('xtractive')
  if (/\b(?:antirreflexo|anti[- ]reflexo|ar premium|no reflex|crizal)\b/.test(text)) result.add('ar')
  if (/\b(?:filtro (?:de )?(?:luz )?azul|blue (?:control|uv))\b/.test(text)) result.add('azul')
  if (/\banti[ -]?r{1,2}isco\b/.test(text)) result.add('risco')
  for (const key of result) {
    const parent = parentOf(key)
    if (parent) result.add(parent)
  }
  return [...result]
}

export function commercialMaterial(value: string | null) {
  if (!value) return null
  const name = normalize(value)
  if (/^(poli|policarbonato|airwear(?: polypower)?)$/.test(name)) return 'Policarbonato'
  if (/^(cr-?39|orma(?: [01][.,]\d+)?)$/.test(name)) return 'Resina convencional'
  if (/^(stylis(?: 1[.,]\d+)?|resina high index)$/.test(name)) return 'Alto índice'
  if (/^(prontas?|surfacadas?|1[.,]\d+)$/.test(name)) return null
  return value
}

export type Commercial = {
  flags: string[]
  material: string | null
  alternatives?: { flags: string[]; ids?: string[]; min?: number | null; max?: number | null }[]
}

export function classify(
  features: Record<string, unknown>, label: string, material: string | null,
  links: { treatment_id: string; price_mode: string; special_price: number | null }[],
  treatmentFlags: Map<string, string[]>, mixed: boolean, base: number | null,
): Commercial {
  const keys = Object.keys(features).filter(key => features[key] === true)
  if (material && /^(prontas?|surfacadas?)$/.test(normalize(material))) keys.push(normalize(material).replace(/s$/, ''))
  const flags = commercialFlags(keys, [label, features.photo_technology, features.photo_type,
    features.photo_brand, features.treatment_column, features.tratamento].join(' '))
  const result: Commercial = { flags, material: commercialMaterial(material) }
  // Each compatible treatment is an alternative to the others, never their union.
  for (const link of links) {
    const extra = treatmentFlags.get(link.treatment_id) ?? []
    if (!extra.length) continue
    const list = result.alternatives ??= []
    let option = list.find(item => item.flags === extra)
    if (!option) {
      option = { flags: extra }
      list.push(option)
    }
    if (!mixed) {
      (option.ids ??= []).push(link.treatment_id)
    } else {
      const amount = link.special_price == null ? null : Number(link.special_price)
      const price = link.price_mode === 'surcharge' ? (base ?? 0) + (amount ?? 0) : amount ?? base
      if (price != null) {
        option.min = Math.min(option.min ?? price, price)
        option.max = Math.max(option.max ?? price, price)
      }
    }
  }
  return result
}
