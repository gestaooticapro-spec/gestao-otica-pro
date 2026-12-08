import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

test('autoriza por sessão, empresa, loja e permissão gerencial', async () => {
  let profile = null
  const stores = [{id:1,tenant_id:'A'},{id:2,tenant_id:'A'},{id:3,tenant_id:'B'}]
  const db = {from(table) {
    let rows = table === 'stores' ? stores : [{id:42,store_id:3,tenant_id:'B'}]
    const q = {select:()=>q, eq(k,v){rows=rows.filter(r=>r[k]===v);return q},maybeSingle:()=>({data:rows[0]})}
    return q
  }}
  const mocks = {
    '@/lib/supabase/admin':{createAdminClient:()=>db,getProfileByAdmin:async()=>profile},
    '@/lib/supabase/server':{createClient:()=>({auth:{getUser:async()=>({data:{user:profile && {id:'user'}}})}})}
  }
  const module = {exports:{}}
  const source = readFileSync(new URL('../src/lib/server/operational-store.ts',import.meta.url),'utf8')
  runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
    {module,exports:module.exports,require:id=>mocks[id] || {}})
  const check = module.exports.operationalAccess
  await assert.rejects(check({storeId:1}))
  profile = {tenant_id:'A',store_id:1,role:'funcionario'}
  assert.equal((await check({storeId:1})).storeId,1)
  await assert.rejects(check({storeId:1},true))
  await assert.rejects(check({storeId:2}))
  profile.role='manager'
  assert.equal((await check({storeId:1},true)).storeId,1)
  profile.role='admin'
  assert.equal((await check({storeId:2},true)).storeId,2)
  await assert.rejects(check({storeId:3},true))
  await assert.rejects(check({table:'financiamento_parcelas',id:42}))
})
