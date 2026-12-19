const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pilot } = require('../src/lib/optical-knowledge/pilot.ts')
const { hash, technicalHash, openKnowledge, matchesAddition, opticalSchema } = require('../src/lib/optical-knowledge/contract.ts')

function fixture(n) {
  const p = structuredClone(pilot[n])
  const source = { sourceVersionId: p.edition, sourceLaboratorio: p.manufacturer }
  const families = p.links.map(l => ({ id: l.family, ...source }))
  const offers = p.links.flatMap(l => [l.family, ...Object.keys(l.exceptions)].map(id => ({
    id, family_id: l.family, ...source, base_price: 200,
    features: { tratamento: 'Verniz HC', blue_uv: false },
    already_includes_treatment: n !== 2, allows_composition: n === 2,
  })))
  const treatments = p.treatments.map(t => ({ ...source, id: t.id, nome: t.name }))
  const c = { families, offers, treatments, usageProfiles: [],
    grids: offers.map(o => ({ offer_id: o.id, sph_min: -8, sph_max: 9 })),
    compatibilities: offers.flatMap(o => treatments.map(t => ({
      offer_id: o.id, treatment_id: t.id, price_mode: 'final', special_price: 500,
    }))),
  }
  p.technicalHash = technicalHash(c,p.links)
  return { c, p, open: () => openKnowledge(p, hash(p), c) }
}

test('contrato estrito, sem preços, notas do vendedor ou dados pessoais', () => {
  for (const p of pilot) {
    assert.deepEqual(opticalSchema.parse(p), p)
    for (const field of ['base_price','customer','notes']) {
      assert.throws(() => opticalSchema.parse({ ...p, [field]: 'x' }))
    }
    assert.throws(() => opticalSchema.parse({ ...p, format: 2 }))
  }
})

test('LifeStyle não escolhe perfil sem dados e Room confere as duas adições', () => {
  const { c, open } = fixture(0)
  const reader = open()
  const [basic, individual, room] = c.offers.map(o => reader.describe(o.id))
  assert.equal(basic.variants.length, 3)
  assert.equal(individual.individualFitting, 'required-for-benefit')
  assert.deepEqual(individual.variants[0].favored, ['D2','D3'])
  const [small, large] = room.variants
  assert.equal(matchesAddition(small,[1,1.25]), false)
  assert.equal(matchesAddition(large,[1,1.25]), true)
  assert.equal(matchesAddition(large,[0.75,3.5]), true)
  assert.equal(matchesAddition(large,[null,1]), null)
  assert.equal(matchesAddition(small,[1.25,3.75]), false)
  assert.equal(reader.describe('foreign'), null)
})

test('XR Lite só nas quatro exceções e sem adicional sobre Verniz HC', () => {
  const { c, open } = fixture(1)
  const reader = open()
  const result = c.offers.map(o => reader.describe(o.id))
  assert.deepEqual(result.map(r => r.variants[0].key), ['standard','lite','lite','lite','lite'])
  assert.equal(result[1].treatment.ar, false)
  assert.throws(() => reader.describe(c.offers[0].id, 'extra'))
})

test('AR Azul exige vínculo e não cria filtro azul. Leitura permanece estável após mutação externa', () => {
  const { c, open } = fixture(2)
  const reader = open()
  const id = c.offers[0].id
  assert.throws(() => reader.describe(id))
  assert.throws(() => reader.describe(id,'foreign'))
  c.offers[0].features.blue_uv = true
  const r = reader.describe(id,c.treatments[1].id)
  assert.equal(r.treatment.residual, 'blue')
  assert.equal(r.blueUV,false)
  assert.equal(r.treatment.included,false)
})

test('reordenação e preços independentes, alteração de grade invalida', () => {
  const { c, open } = fixture(2)
  c.offers.reverse()
  c.grids.reverse()
  c.compatibilities.reverse()
  c.offers[0].base_price++
  c.compatibilities[0].special_price++
  open()
  c.grids[0].sph_min++
  assert.throws(open,/técnico divergente/)
})

test('rejeita corrupção, vínculo órfão, mistura de edições e perda de composição', () => {
  const { c,p,open } = fixture(1)
  const original = hash(p)
  p.designs[0].purpose = 'alterado'
  assert.throws(() => openKnowledge(p,original,c),/Conteúdo/)
  c.offers.pop()
  assert.throws(open,/Exceção/)
  const h = fixture(2)
  h.c.treatments[0].sourceVersionId = p.edition
  assert.throws(h.open,/Tratamento/)
  const single = fixture(2)
  delete single.c.treatments[0].sourceVersionId
  single.open()
  single.c.families.push(c.families[0])
  assert.throws(single.open,/Tratamento/)
  const missing = fixture(2)
  missing.c.compatibilities.splice(0,5)
  assert.throws(missing.open,/Composição/)
})
