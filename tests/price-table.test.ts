import { classify, commercialFlags, initialFlags, toggleFlag, commercialMaterial } from '../src/lib/price-table-commercial'
import { emptyFilters } from '../src/lib/price-table'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  collectPages, displayFeatures, filterPriceOffers, gridRanges,
  priceRange, treatmentTags, type PriceTableOffer,
} from '../src/lib/price-table'

test('restrição de venda por par acompanha o catálogo por família e a busca mista', () => {
  for (const mixed of [true, false]) {
    assert.deepEqual(displayFeatures({ sale_unit: 'pair_only' }, mixed), { sale_unit: 'pair_only' })
    assert.deepEqual(displayFeatures(null, mixed), {})
  }
})

test('preço final, acréscimo, valor zero e ausência de preço', () => {
  assert.deepEqual(priceRange(150, [
    { price_mode: 'final', special_price: 90 },
    { price_mode: 'surcharge', special_price: 30 },
  ]), { minPrice: 90, maxPrice: 180 })
  assert.deepEqual(priceRange(100, [{ price_mode: 'final', special_price: 0 }]), { minPrice: 0, maxPrice: 100 })
  assert.deepEqual(priceRange(null, []), { minPrice: null, maxPrice: null })
  assert.deepEqual(priceRange(50, []), { minPrice: 50, maxPrice: 50 })
})

test('grades normalizam intervalos invertidos e preservam limites ausentes', () => {
  assert.deepEqual(gridRanges({ sph_min: 6, sph_max: -4, cyl_min: 0, cyl_max: -2, add_max: 3 }), {
    sphMin: -4, sphMax: 6, cylMin: -2, cylMax: 0, addMin: null, addMax: 3,
  })
})

test('resumo mantém tags de tratamentos e atributos da matriz sem enviar metadados internos', () => {
  const tags = new Map([['t', treatmentTags({ usage_tags: ['uso_telas'], benefit_tags: ['conforto'] })]])
  const source = { photo: false, blue: true, min_fitting_height: 14, photo_type: 'Foto', internal: { text: 'x' } }
  assert.deepEqual(tags.get('t'), ['uso:uso_telas', 'beneficio:conforto'])
  assert.deepEqual(displayFeatures(source, true), { min_fitting_height: 14 })
  assert.deepEqual(displayFeatures(source, false), { min_fitting_height: 14, photo: false, photo_type: 'Foto' })
})

test('filtros combinados preservam as alternativas e respeitam a altura mínima', () => {
  const base: PriceTableOffer = {
    commercial: { flags: ['azul'], material: 'Resina' }, globalOfferId: '1', familyId: 'f', clinicalCategory: 'multifocal', material: 'Resina', indiceRefracao: 1.6,
    rawLabel: 'Lente', displayName: null, canonicalLabel: null, isAtomicOffer: false,
    alreadyIncludesTreatment: false, allowsComposition: true, sectionName: 'A', basePrice: null,
    features: { blue: true, min_fitting_height: 14 },
  }
  const rows = [base, { ...base, commercial: { flags: ['azul'], material: 'Policarbonato' } }, { ...base, indiceRefracao: 1.67 },
    { ...base, features: { blue: true, min_fitting_height: 17 } }, { ...base, sectionName: 'B' }]
  const result = filterPriceOffers(rows, {
    clinicalFilter: 'multifocal', materialFilter: 'Resina', indiceFilter: 1.6, alturaFilter: 15, featureFilter: ['azul'],
  }, offer => offer.sectionName === 'A')
  assert.deepEqual(result.filteredOffers, [base])
  assert.deepEqual([...result.counts.materialFilter.keys()].sort(), ['Policarbonato', 'Resina'])
  assert.deepEqual([...result.counts.indiceFilter.keys()], [1.6, 1.67])
  assert.deepEqual([...result.counts.alturaFilter], [[14, 1], [17, 2], [15, 1]])
})

test('paginação percorre múltiplas páginas sem truncar e propaga falhas', async () => {
  const input = Array.from({ length: 2000 }, (_, i) => i)
  const rows = await collectPages(async (from, to) => ({ data: input.slice(from, to + 1), error: null }))
  assert.deepEqual(rows, input)
  await assert.rejects(collectPages(async () => ({ data: null, error: new Error('falha') })), /falha/)
})

test('fotossensíveis agrupam sinônimos sem atribuir Transitions a outras marcas', () => {
  for (const key of ['photo', 'foto', 'fotossensível', 'transitions', 'acclimates', 'chameleon', 'sunbird']) {
    assert.ok(commercialFlags([key], '').includes('foto'))
  }
  assert.deepEqual(commercialFlags(['transitions', 'sensity', 'grade_inferida'], 'Sensity'), ['foto', 'sensity'])
  assert.deepEqual(new Set(commercialFlags([], 'Transitions Gen S')), new Set(['foto', 'transitions', 'gens']))
  assert.deepEqual(initialFlags(['photo', 'transitions_gens']), ['foto', 'transitions', 'gens'])
  assert.deepEqual(toggleFlag(['foto', 'transitions', 'gens', 'ar'], 'foto'), ['ar'])
  assert.equal(commercialMaterial('Airwear Polypower'), 'Policarbonato')
  assert.equal(commercialMaterial('1.67'), null)
})

test('alternativas incompatíveis nunca se somam e uma oferta conta apenas uma vez', () => {
  const tags = new Map([['a', ['ar']], ['b', ['azul']], ['c', ['azul']]])
  const links = ['a', 'b', 'c'].map((treatment_id, i) => ({
    treatment_id, special_price: 10 + i, price_mode: 'surcharge',
  }))
  const commercial = classify({ foto: true, photo: true }, '', null, links, tags, true, 100)
  const row = { commercial, features: {}, sourceLaboratorio: 'L', familyName: 'F',
    globalOfferId: '1', rawLabel: '', canonicalLabel: null, displayName: null, clinicalCategory: 'multifocal',
    material: null, indiceRefracao: null, minPrice: 100, maxPrice: 112, sourceVersao: 'v', sourceVersionId: '1' }
  const select = (featureFilter: string[]) => filterPriceOffers([row], { ...emptyFilters, featureFilter }, () => true)
  const result = select(['foto', 'azul'])
  assert.equal(result.counts.featureFilter.get('azul'), 1)
  assert.equal(result.counts.featureFilter.has('ar'), false)
  assert.equal(result.filteredOffers[0].minPrice, 111)
  assert.equal(result.filteredOffers[0].maxPrice, 112)
  assert.equal(select(['ar', 'azul']).filteredOffers.length, 0)
  assert.equal(filterPriceOffers([row], { ...emptyFilters, alturaFilter: 14 }, () => true).filteredOffers.length, 0)
})
