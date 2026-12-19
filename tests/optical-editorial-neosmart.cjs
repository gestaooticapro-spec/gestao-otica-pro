// Cross-repository test with a disposable, in-memory catalog. No device or network.
const test = require('node:test')
const assert = require('node:assert/strict')
const neo = require('node:module').createRequire(require('node:path').resolve(__dirname,'../../torre-neosmart/package.json'))
const {catalog,packages} = neo('./tests/lens-calibration/cases.cjs')
const {scenario} = neo('./tests/lens-calibration/justifications.cjs')
const {conventionalDelivery} = neo('./src/lib/server/conventional-delivery.ts')
const {rankAdvanced} = neo('./src/lib/server/advanced-ranking.ts')
const {blankInterview,filterAnswers,interviewSchema} = require('../src/lib/tower/advanced-interview.ts')
const {openInstalled} = neo('./electron/optical-knowledge.cjs')
const {hash} = require('../src/lib/optical-knowledge/contract.ts')
const {validEditorial} = require('../src/lib/optical-knowledge/editorial-validator.cjs')
const scope={tenantId:'test',storeId:7,deviceId:'device'}
const versionIds=packages.map(p=>p.edition)
const snapshot={catalogs:versionIds.map(versionId=>({versionId})),operationalCatalog:{recommendationData:catalog}}
const entries=packages.map(data=>({edition:data.edition,sha256:hash(data),data}))
const open=editorial=>openInstalled(scope,snapshot,{format:1,scope,entries,editorial})
const bundled=neo('./src/lib/recommendation/editorial.json')
const data=structuredClone(bundled)
for(const section of Object.values(data)) {
  for(const k of Object.keys(section)) section[k]='Texto de ensaio '+k+'.'
}
const revision={format:1,revision:2,sha256:hash(data),data}
const eye={sphere:-2,cylinder:-0.5,axis:90}
const interview=filterAnswers(interviewSchema.parse({...blankInterview(),reasons:['Resolver dificuldade'],
  goals:['Uso geral'],topics:['Balanço e escadas'],answers:{Q03:'Ao andar',M04:'Estrada'}}))
const input={interview,rx:{od:eye,oe:eye,addition:2},revision:1}
const conventional=scenario([18,-2,-0.5,2])
for(const [mode,run] of [
  ['convencional',knowledge=>conventionalDelivery({...conventional,knowledge})],
  ['avançada',knowledge=>rankAdvanced(input,catalog,versionIds,knowledge)],
]){
  test(mode+' · revisão só altera explicações e não contamina outra indicação',()=>{
    assert.ok(validEditorial(bundled))
    const original=run(open()).recommendations
    const updated=run(open(revision)).recommendations
    const identity=rows=>rows.map(r=>[r.offerId,r.treatmentId,r.finalPrice,r.score])
    assert.deepEqual(identity(updated),identity(original))
    assert.match(updated.map(r=>r.publicExplanation).join(' '),/Texto de ensaio/)
    assert.deepEqual(run(open({...revision,sha256:'0'.repeat(64)})).recommendations,original)
  })
}
