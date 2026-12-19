// Run with node --require tsx/cjs. Both inputs are local, no database or network.
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { openKnowledge } = require('../src/lib/optical-knowledge/contract.ts')
const { pilot } = require('../src/lib/optical-knowledge/pilot.ts')
const { restrictCatalogVersions } = require(path.resolve(process.argv[2], 'electron/recommendation-catalog.cjs'))
const offline = require('../tmp/optical-pilot/reader.cjs')
const manifest = require('../tmp/optical-pilot/manifest.json')
const catalog = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
assert.equal(manifest.entries.length, pilot.length)
let compared = 0
let lite = 0
let easy = 0
let light = 0
for (const p of pilot) {
  const entry = manifest.entries.find(e => e.edition === p.edition)
  const data = require('../tmp/optical-pilot/' + entry.sha256 + '.json')
  const mb = openKnowledge(p, entry.sha256, catalog)
  const filtered = restrictCatalogVersions(catalog, [p.edition])
  const tower = offline.openKnowledge(data, entry.sha256, filtered)
  const single = process.argv[4] && offline.openKnowledge(data, entry.sha256,
    JSON.parse(fs.readFileSync(path.join(process.argv[4], 'optical-single-' + p.manufacturer + '.json'), 'utf8')))
  assert.throws(() => offline.openKnowledge(data, entry.sha256, restrictCatalogVersions(catalog, [])))
  assert.equal(tower.count,entry.offers)
  for (const o of filtered.offers) {
    if (!p.links.some(l => l.family === o.family_id)) {
      assert.equal(tower.describe(o.id),null)
      continue
    }
    const pairs = filtered.compatibilities.filter(t => t.offer_id === o.id)
    for (const pair of pairs.length ? pairs : [null]) {
      const args = [o.id, pair?.treatment_id]
      const result = tower.describe(...args)
      assert.deepEqual(result,mb.describe(...args))
      if (single) assert.deepEqual(result,single.describe(...args))
      compared++
      if (result.design === 'essilor.varilux.xr-design') {
        const isLite = result.variants[0].key === 'lite'
        assert.equal(isLite, o.raw_label.includes('XR Design Lite'))
        if (isLite) lite++
      }
      if (result.design === 'hoya.worksmart.room') {
        assert.deepEqual(result.variants.filter(v => offline.matchesAddition(v,[1,1])).map(v => v.key), ['400'])
      }
      if (o.raw_label === 'Haytek Easy Freeform 1.61') {
        const grids = filtered.grids.filter(g => g.offer_id === o.id)
        for (const [s,c,expected] of [[-8,0,true],[-8,-0.25,false],[-7.75,-0.25,true],[5,-3,true]]) {
          assert.equal(grids.some(g => g.sph_min <= s && s <= g.sph_max && g.cyl_min <= c && c <= g.cyl_max
            && g.add_min <= 1 && 1 <= g.add_max),expected)
        }
        easy++
      }
      if (o.raw_label === 'Haytek Light Freeform 1.56' && result.treatment.name === 'AR Azul') {
        assert.equal(result.blueUV,false)
        assert.equal(result.treatment.residual,'blue')
        assert.equal(pair.price_mode,'final')
        assert.equal(pair.special_price,1019.88)
        light++
      }
    }
  }
}
assert.deepEqual({ compared,lite,easy,light },{ compared:441,lite:4,easy:5,light:1 })
console.log('441 composições conferidas entre MB Optical e leitor offline com filtro da Torre.')
