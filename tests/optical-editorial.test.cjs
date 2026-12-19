// Run from GOP with node --require tsx/cjs --test tests/optical-editorial.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const {PGlite} = require('../.test-tools/wallet-validation/node_modules/@electric-sql/pglite')
const {migration,publish,current} = require('../scripts/optical-editorial.cjs')
const copy = require('../src/lib/optical-knowledge/editorial.json')
const {distributeKnowledge} = require('../src/lib/optical-knowledge/distribution.ts')
const {published} = require('./optical-packages.fixture.cjs')
const {expanded} = require('../src/lib/optical-knowledge/editions.ts')
const {hash} = require('../src/lib/optical-knowledge/contract.ts')

test('Publicação editorial com histórico e proteção contra gravação concorrente',async t=>{
  const db = new PGlite()
  t.after(()=>db.close())
  await db.exec('create schema optical_knowledge; create role anon; create role authenticated; create role service_role;')
  await db.exec(migration)
  for (const role of ['anon','authenticated']) {
    await db.exec('set role '+role)
    await assert.rejects(current(db), /permission denied/)
    await db.exec('reset role')
  }
  const first = await db.transaction(tx=>publish(tx,copy,0,'Inicial'))
  assert.equal(first.revision,1)
  assert.equal((await db.transaction(tx=>publish(tx,copy,0,'Repetição'))).changed,false)
  const next = structuredClone(copy)
  next.treatments.optifog = 'Ajuda a controlar o embaçamento.'
  await assert.rejects(db.transaction(tx=>publish(tx,next,0,'Antiga')),/revisão editorial atual/)
  await db.transaction(tx=>publish(tx,next,1,'Revisão'))
  assert.equal((await current(db)).revision,2)
  assert.deepEqual((await current(db,first.sha256)).data,next)
  assert.equal((await current(db,hash(next))).data,null)
  await assert.rejects(db.transaction(tx=>publish(tx,{...copy,treatments:{x:'<b>'}},2,'Inválida')),/inválido/)
  await db.transaction(tx=>publish(tx,copy,2,'Restaurar'))
  await db.exec('set role service_role')
  assert.equal((await current(db)).revision,3)
  await assert.rejects(db.query('select * from optical_knowledge.editorial_revisions'), /permission denied/)
})

test('Apenas leitor compatível com autorização e catálogo revisado consulta os textos',async()=>{
  const auth={status:'authenticated',device:{id:'a',tenantId:'b',storeId:7}}
  const query={catalogs:expanded[0].edition,reader:'2',editorial:'1'}
  let reads=0
  const read=async()=>{reads++;return {format:1,revision:1,sha256:hash(copy),data:copy}}
  const call=async(q={},session=auth,fn=read,load=published)=>{
    const res=await distributeKnowledge(new URLSearchParams({...query,...q}),session,load,fn)
    return [res.status,await res.json()]
  }
  assert.equal((await call({},{status:'invalid'}))[0],401)
  assert.equal((await call({knownEditorial:'errado'}))[0],400)
  assert.equal((await call({},auth,read,async()=>[]))[0],409)
  assert.equal((await call({reader:'1'}))[1].editorial,undefined)
  assert.equal((await call({editorial:'0'}))[1].editorial,undefined)
  assert.equal(reads,0)
  assert.deepEqual((await call())[1].editorial.data,copy)
  for(const fn of [async()=>{throw Error('indisponível')},async()=>({...await read(),sha256:'0'.repeat(64)})]){
    const [status,body]=await call({},auth,fn)
    assert.equal(status,200)
    assert.equal(body.entries.length,1)
    assert.equal(body.editorial,undefined)
  }
})
