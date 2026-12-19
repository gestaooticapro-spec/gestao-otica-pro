const { test } = require('node:test')
const assert = require('node:assert/strict')
const { expanded } = require('../src/lib/optical-knowledge/editions.ts')
const { distributeKnowledge } = require('../src/lib/optical-knowledge/distribution.ts')
const { pilot } = require('../src/lib/optical-knowledge/pilot.ts')
const { matchesAddition, opticalSchema } = require('../src/lib/optical-knowledge/contract.ts')

const [hoya,essilor,haytek,gama,optilab,omega,combined] = expanded
const design = (edition,key) => edition.designs.find(d => d.key === key)
const link = (edition,key) => edition.links.find(l => l.design === key)

test('modelo A preserva condições e separa gerações dos desenhos multifocais', () => {
  for (const [edition,prefix] of [[essilor,'essilor'],[optilab,'optilab']]) {
    const facts = id => design(edition,prefix+'.'+id)
    for (const v of facts('physio').variants) assert.deepEqual(v.favored,['D8','D2','D3'])
    assert.deepEqual(facts('comfort-max').variants[0].favored,['D7','D3'])
    assert.deepEqual(facts('liberty-3').variants[0].favored,['D3'])
    assert.deepEqual(facts('sport').variants[0].favored,['D1'])
    assert.deepEqual(design(edition,'essilor.kodak-infinite').variants[0].favored,['D2','D5','D3'])
    assert.deepEqual(design(edition,'essilor.liberty').variants[0].favored,[])
  }
  assert.deepEqual(design(essilor,'essilor.physio-track').requirements,['visioffice-2-plus','fit-eyecode','cvp'])
  assert.deepEqual(design(essilor,'essilor.physio-track').variants[0].favored,['D8','D2','D3'])
  assert.deepEqual(design(optilab,'optilab.physio').variants[1].requirements,['fit-eyecode','cvp'])
  for (const key of ['hoya.myself','hoya.mystyle-v-plus']) {
    assert.equal(design(hoya,key).individualFitting,'required-for-benefit')
    assert.deepEqual(design(hoya,key).variants[0].favored,['D2','D3'])
  }
  assert.deepEqual(design(hoya,'hoya.enroute-progressive').variants[0].favored,['D1'])
  assert.deepEqual(design(hoya,'hoya.argos-hd').variants[0].favored,[])
})

test('ilustrações Kodak compartilham apenas a mesma edição de desenho aprovada', () => {
  const matrix = require('../docs/MATRIZ_GEOMETRICA_ESSILOR_KODAK.json')
  const shared = matrix.entries.filter(e=>e.bindings?.some(b=>b.edition===optilab.edition))
  assert.equal(shared.length,4)
  for (const e of shared) {
    for (const edition of [essilor,optilab]) {
      assert.equal(e.bindings.find(b=>b.edition===edition.edition).family,link(edition,e.design).family)
      assert.equal(design(edition,e.design).title,e.title)
    }
  }
  const {entries} = require('../docs/MATRIZ_GEOMETRICA_OMEGALUX_PROLIFE.json')
  const omega = entries.find(e=>e.design==='omegalux.4k')
  assert.equal(omega.allowScoring,false)
  assert.deepEqual(omega.dimensions,entries.find(e=>e.design==='prolife.vi').dimensions)
})

test('sete edições com proveniência e cobertura explícita, sem Vision', () => {
  assert.deepEqual(expanded.map(p => p.links.length),[24,31,12,38,37,3,25])
  assert.deepEqual(expanded.map(p => p.missingGrades.length),[0,0,0,0,0,32,12])
  assert.equal(new Set(expanded.map(p=>p.edition)).size,7)
  for (const p of expanded) {
    assert.throws(() => opticalSchema.parse({ ...p,format:1 }))
    assert.throws(() => opticalSchema.parse({ ...p,missingGrades:undefined }))
    assert.notEqual(p.manufacturer,'Vision')
    assert.equal(new Set(p.links.map(l=>l.family)).size,p.links.length)
    for (const l of p.links) {
      const d = design(p,l.design)
      assert.ok(d.use && d.source.reference)
      const choices = new Set(d.variants.map(v=>v.key))
      for (const key of [...l.choices,...Object.values(l.exceptions)]) assert.ok(choices.has(key))
    }
  }
  for (const d of hoya.designs) assert.deepEqual(design(combined,d.key),d)
})

test('requisitos, alcances e apoios são distintos de preço e adição', () => {
  assert.equal(design(hoya,'hoya.myself-profile').variants.length,5)
  assert.deepEqual(design(hoya,'hoya.sync-iii').variants.map(v=>v.supportDiopters),[.57,.95,1.32])
  assert.deepEqual(design(hoya,'hoya.workstyle-3').variants.map(v=>v.reachMeters),[1,2,6])
  assert.deepEqual(design(essilor,'essilor.xr-pro').requirements,['visioffice-2-plus','fit-eyecode','cvp','dominant-eye-4d'])
  assert.deepEqual(design(essilor,'essilor.roadpilot').variants.map(v=>matchesAddition(v,[2,2])),[true,false])
  assert.equal(Object.keys(link(essilor,'essilor.varilux.xr-design').exceptions).length,4)
  assert.equal(Object.keys(link(haytek,'haytek.office').exceptions).length,18)
  assert.deepEqual(design(haytek,'haytek.easy').variants.map(v=>v.supportDiopters),[.5,.75,1,1.25])
  assert.equal(design(haytek,'haytek.drive').use,'driving')
  assert.equal(design(gama,'gamalab.hd-stock').use,'progressive')
  assert.equal(design(gama,'gamalab.4k').sequence.level,7)
})

test('exceções locais de desenho, adicional e marca própria', () => {
  assert.equal(Object.keys(link(optilab,'optilab.physio').exceptions).length,13)
  assert.equal(Object.values(link(optilab,'optilab.itop').exceptions).filter(k=>k==='ultra').length,6)
  assert.equal(Object.keys(link(optilab,'optilab.itop').exceptions).length,32)
  assert.deepEqual(design(omega,'omegalux.4k').relation,{kind:'direct',target:'prolife.vi'})
  assert.deepEqual(design(combined,'prolife.vi').relation,{kind:'commercial',target:'hoya.lifestyle.4'})
  assert.equal(design(combined,'prolife.vi').variants.length,1)
  assert.equal(design(omega,'omegalux.4k').requirements,undefined)
})

test('a distribuição mantém o piloto para o leitor anterior e envia apenas as revisões ausentes',async () => {
  const query = new URLSearchParams({ catalogs:expanded.map(p=>p.edition).join(',') })
  const session = {status:'authenticated',device:{id:'device',storeId:1,tenantId:'tenant'}}
  const get = async () => (await distributeKnowledge(query,session,require('./optical-packages.fixture.cjs').published)).json()
  assert.deepEqual((await get()).entries.map(e=>e.data),pilot)
  query.set('reader','2')
  const response = await get()
  assert.equal(response.entries.length,7)
  assert.ok(Buffer.byteLength(JSON.stringify(response)) < 512*1024)
  query.set('known',response.entries.slice(1).map(e=>e.sha256).join(','))
  assert.deepEqual((await get()).entries.filter(e=>e.data).map(e=>e.edition),[hoya.edition])
})
