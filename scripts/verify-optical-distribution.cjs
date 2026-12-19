// Device authentication is always simulated. --read-db uses the real read-only RPC for packages.
const assert = require('node:assert/strict')
const { randomUUID, createHash } = require('node:crypto')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const tower = path.resolve(process.argv[2], 'electron')
const frozen = process.argv[3] === '--fixture'
const catalog = frozen ? require(path.join(tower,'../tests/lens-calibration/cases.cjs')).catalog
  : JSON.parse(readFileSync(process.argv[3], 'utf8'))
const { TowerLocalDatabase } = require(path.join(tower,'tower-local-database.cjs'))
const { syncKnowledge } = require(path.join(tower,'optical-knowledge.cjs'))
const { openKnowledge, hash } = require('../src/lib/optical-knowledge/contract.ts')
const full = process.argv.includes('--expanded')
// Opt in to the exact archived technical revisions. Keep the default strict
// comparison against the working tree for testing future publications.
const archived = process.argv.includes('--frozen-revisions')
if (archived && (!full || !frozen || !process.argv.includes('--read-db'))) throw Error('Use --fixture --expanded --read-db with --frozen-revisions')
const pilot = archived ? require(path.join(tower,'../tests/lens-calibration/cases.cjs')).packages
  : full ? require('../src/lib/optical-knowledge/editions.ts').expanded
  : require('../src/lib/optical-knowledge/pilot.ts').pilot
const credential = 'tower_device_v1_' + 'a'.repeat(43)
const scope = { deviceId:randomUUID(), tenantId:randomUUID(), assetId:randomUUID(), storeId:7 }
const catalogs = pilot.map(p => ({ versionId:p.edition }))
const snapshot = { schemaVersion:1, storeId:scope.storeId, catalogs, generatedAt:new Date().toISOString(),
  revision:'a'.repeat(64), aiSuggestionConfig:{}, remoteConfig:{}, operationalCatalog:{ recommendationData:catalog } }

const database = process.argv.includes('--read-db') ? require('@supabase/supabase-js').createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
  { global:{ fetch:global.fetch.bind(global) }, auth:{ persistSession:false,autoRefreshToken:false } }
) : null
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://optical.invalid'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-only'
global.fetch = async (input,init) => {
  const url = new URL(input.url ?? input)
  assert.equal(url.host,'optical.invalid')
  if (url.pathname.endsWith('/tower_devices')) {
    assert.equal(url.searchParams.get('status'),'eq.active')
    assert.equal(url.searchParams.get('credential_hash'),'eq.'+createHash('sha256').update(credential).digest('hex'))
    return Response.json([{ id:scope.deviceId, tenant_id:scope.tenantId, store_id:scope.storeId,
      asset_id:scope.assetId, tower_assets:{ public_code:'test' }, status:'active' }])
  }
  if (url.pathname.endsWith('/rpc/read_tower_editorial')) {
    const { p_known } = JSON.parse(init.body)
    if (database) {
      const { data,error } = await database.rpc('read_tower_editorial',{p_known})
      if (error) throw error
      return Response.json(data)
    }
    const copy = require('../src/lib/optical-knowledge/editorial.json')
    return Response.json({format:1,revision:1,sha256:hash(copy),data:p_known===hash(copy)?null:copy})
  }
  assert.equal(url.pathname,'/rest/v1/rpc/read_tower_optical_packages')
  const { p_editions,p_reader,p_known } = JSON.parse(init.body)
  if (database) {
    const { data,error } = await database.rpc('read_tower_optical_packages',{ p_editions,p_reader,p_known })
    if (error) throw error
    return Response.json(data)
  }
  return Response.json(await require('../tests/optical-packages.fixture.cjs').published(p_editions,p_reader,p_known))
}
const { GET } = require('../src/app/api/tower/device/optical-knowledge/route.ts')
const downloads = []
const textDownloads = []
async function request(route, init) {
  const nextUrl = new URL(route,'https://local.invalid')
  if (!full) nextUrl.searchParams.delete('reader')
  const response = await GET({ nextUrl, headers:new Headers(init.headers) })
  assert.equal(response.status,200)
  const data = await response.json()
  downloads.push(data.entries.filter(e => e.data).length)
  if (full) {
    assert.ok(data.editorial?.revision)
    textDownloads.push(Boolean(data.editorial.data))
  } else assert.equal(data.editorial,undefined)
  return { ok:response.ok, status:response.status, data }
}

async function main() {
  const dir = mkdtempSync(path.join(tmpdir(),'optical-integration-'))
  const open = () => new TowerLocalDatabase(path.join(dir,'disposable.sqlite'))
  let db = open()
  try {
    for (let i=0; i<2; i++) {
      const bundle = await syncKnowledge({ scope, snapshot, request, credential, previous:db.readOpticalBundle(scope),
        onFailure: () => assert.fail('Falha no transporte local') })
      db.saveConfigurationSnapshot(scope,snapshot,bundle)
    }
    assert.deepEqual(downloads,[pilot.length,0])
    db.close()
    db = open()
    const local = db.getOpticalKnowledge(scope)
    if (full) {
      assert.deepEqual(textDownloads,[true,false])
      if (archived) assert.deepEqual(local.revisions.map(r=>r.sha256).sort(),pilot.map(p=>hash(p)).sort())
      assert.ok(local.editorial.designs && local.editorial.treatments)
      assert.equal(hash(local.editorial),db.readOpticalBundle(scope).editorial.sha256)
    }
    let count = 0
    const totals = { noGrade:0, ultra:0, track:0, traditional:0, digital:0, residual:0, uv:0, photo:0, control:0, external:0 }
    for (const [i,p] of pilot.entries()) {
      const mb = openKnowledge(p,hash(p),catalog)
      const single = full && !frozen && process.argv[5] && !process.argv[5].startsWith('--') ? openKnowledge(p,hash(p),
        JSON.parse(readFileSync(process.argv[5]+i+'.json','utf8'))) : null
      if (full) assert.equal(mb.count,[833,1418,247,535,366,65,887][i])
      const pairsByOffer = new Map()
      for (const pair of catalog.compatibilities) {
        if (!pairsByOffer.has(pair.offer_id)) pairsByOffer.set(pair.offer_id,[])
        pairsByOffer.get(pair.offer_id).push(pair)
      }
      for (const offer of catalog.offers.filter(o => p.links.some(l => l.family === o.family_id))) {
        const pairs = pairsByOffer.get(offer.id) ?? []
        for (const pair of pairs.length ? pairs : [null]) {
          const args = [offer.id,pair?.treatment_id]
          const item = local.describe(p.edition,...args)
          assert.deepEqual(item,mb.describe(...args))
          if (single) assert.deepEqual(item,single.describe(...args))
          count++
          if (!full) continue
          if (i === 3) assert.equal(item.externalAR,/antirreflexo externo/i.test(offer.raw_label))
          if (item.externalAR) totals.external++
          if (item.grade === 'missing') totals.noGrade++
          if (item.kind === 'surcharge-only') {
            assert.equal(offer.features.not_standalone_lens,true)
            totals.ultra++
          }
          if (item.design === 'optilab.physio' && item.variants[0].key === 'track') {
            assert.match(offer.canonical_label,/CVP/)
            assert.deepEqual(item.variants[0].requirements,['fit-eyecode','cvp'])
          }
          if (item.design.startsWith('omegalux.') || item.design === 'prolife.vi') {
            assert.equal(item.madeToOrder,true)
            assert.equal(item.photoTechnology,null)
            if (item.photo) totals.photo++
            if (item.confirmBlueFilter) {
              assert.equal(item.blueControl,null)
              assert.equal(item.blueUV,null)
              totals.residual++
            }
            if (item.uvProtection) {
              assert.equal(item.treatment.ar,true)
              assert.equal(item.arTier,'premium')
              totals.uv++
            }
            if (item.treatmentReference === 'LongLife BlueControl') totals.control++
          }
        }
        if (full) {
          const item = mb.describe(offer.id,pairs[0]?.treatment_id)
          if (item.design === 'optilab.physio' && item.variants[0].key === 'track') totals.track++
          if (item.design === 'optilab.espace-plus') totals[item.variants[0].key]++
        }
      }
    }
    assert.equal(count,full ? 7435 : 441)
    if (full) assert.deepEqual(totals,{ noGrade:44, ultra:6, track:13, traditional:4, digital:9,
      residual:11, uv:18, photo:56, control:9, external:80*4+8 })
    console.log({ database:Boolean(database), downloads, textDownloads, offline:count })
  } finally {
    db.close()
    rmSync(dir,{ recursive:true, force:true })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
