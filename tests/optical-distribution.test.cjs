const { test } = require('node:test')
const assert = require('node:assert/strict')
const { distributeKnowledge } = require('../src/lib/optical-knowledge/distribution.ts')
const { pilot } = require('../src/lib/optical-knowledge/pilot.ts')
const { hash } = require('../src/lib/optical-knowledge/contract.ts')
const { published } = require('./optical-packages.fixture.cjs')
const auth = { status: 'authenticated', device: { id: 'device', tenantId: 'tenant', storeId: 1 } }
const params = new URLSearchParams({ catalogs: pilot[0].edition, storeId: '42' })

test('a rota nega acesso sem credencial mesmo com catálogo válido', async () => {
  const { GET } = require('../src/app/api/tower/device/optical-knowledge/route.ts')
  const response = await GET({ headers: new Headers(), nextUrl: { searchParams: params } })
  assert.equal(response.status,401)
  assert.match(response.headers.get('cache-control'), /no-store/)
})

test('falhas de autorização, publicação e seleção não distribuem dados',async () => {
  for (const [query, session, load, status] of [
    [params,{status:'unavailable'},null,503],
    [new URLSearchParams(),auth,null,400],
    [new URLSearchParams('catalogs=abc'),auth,null,400],
    [params,auth,async () => [],409],
    [params,auth,async () => { throw Error('private') },503],
  ]) {
    const response = await distributeKnowledge(query,session,load)
    assert.equal(response.status,status)
    assert.deepEqual(await response.json(),{success:false})
  }
})

test('escopo vem da sessão e o pacote é omitido quando o hash é conhecido',async () => {
  const query = new URLSearchParams(params)
  const send = async () => (await distributeKnowledge(query,auth,published)).json()
  const body = await send()
  assert.deepEqual(body.scope,{ deviceId:'device',tenantId:'tenant',storeId:1 })
  assert.equal(body.entries.length,1)
  assert.deepEqual(body.entries[0].data,pilot[0])
  query.set('known',hash(pilot[0]))
  assert.deepEqual((await send()).entries,[{edition:pilot[0].edition,sha256:hash(pilot[0])}])
  query.set('catalogs','12345678-1234-4321-8123-123456789012')
  assert.deepEqual((await send()).entries,[])
})

test('falha fechada se o banco retornar outra edição, formato, hash ou pacote ausente',async () => {
  const [row] = await published([pilot[0].edition],1,[])
  for (const rows of [[row,row],[{...row,edition:pilot[1].edition}],[{...row,sha256:'0'.repeat(64)}],
    [{...row,data:null}],await published([row.edition],2,[])]) {
    const response = await distributeKnowledge(params,auth,async () => rows)
    assert.equal(response.status,503)
  }
})
