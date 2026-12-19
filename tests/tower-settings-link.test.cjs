const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {readFileSync} = require('node:fs')

test('canal temporário protegido por RLS, com exclusividade e exclusão ao desparear',async t=>{
  const {PGlite} = require('../.test-tools/wallet-validation/node_modules/@electric-sql/pglite')
  const db = new PGlite()
  t.after(()=>db.close())
  await db.exec('create role anon; create role authenticated; create role service_role; create table tower_devices(id uuid primary key);')
  await db.exec(readFileSync('supabase/migrations/20261217170000_tower_settings_link.sql','utf8'))
  const id=randomUUID()
  await db.query('insert into tower_devices values($1)',[id])
  const insert="insert into tower_settings_links(device_id,tenant_id,store_id,user_id,token_hash,expires_at,phase) values($1,gen_random_uuid(),1,gen_random_uuid(),'test',now(),'connect')"
  await db.query(insert,[id])
  await assert.rejects(db.query(insert,[id]),{code:'23505'})
  for (const role of ['authenticated','anon']) {
    await db.exec('set role '+role)
    await assert.rejects(db.query('select * from tower_settings_links'),{code:'42501'})
    await db.exec('reset role')
  }
  await db.exec('delete from tower_devices')
  assert.equal((await db.query('select * from tower_settings_links')).rows.length,0)
})

test('somente a Torre abre e confirma a sessão, isolada por usuário, loja, canal e revisão',async()=>{
  const device = {id:randomUUID(),tenantId:randomUUID(),storeId:1}
  const user = {ok:true,userId:randomUUID(),tenantId:device.tenantId,storeId:1}
  const token='a'.repeat(64)
  let link
  function from(name){
    const filters=[]
    let update,insert,remove
    const builder={
      select(){return builder},order(){return builder},
      insert(value){insert=value;return builder},update(value){update=value;return builder},
      delete(){remove=true;return builder},
      match(fields){for(const [k,v] of Object.entries(fields))builder.eq(k,v);return builder},
      eq(k,v){filters.push(r=>r[k]===v);return builder},neq(k,v){filters.push(r=>r[k]!==v);return builder},
      gt(k,v){filters.push(r=>r[k]>v);return builder},lte(k,v){filters.push(r=>r[k]<=v);return builder},
      maybeSingle(){return builder},
      then(resolve){
        if(name==='tower_devices')return resolve({data:[{id:device.id,store_id:1,tenant_id:device.tenantId,status:'active'}].filter(r=>filters.every(f=>f(r)))})
        if(name==='global_catalog_versions')return resolve({data:[]})
        if(insert)link=insert
        if(!link||!filters.every(f=>f(link)))return resolve({data:null})
        if(update)link={...link,...update}
        if(remove)link=null
        resolve({data:link})
      },
    }
    return builder
  }
  const inject=(path,exports)=>{require.cache[require.resolve(path)]={loaded:true,exports}}
  inject('../src/lib/supabase/admin.ts',{createAdminClient:()=>({from})})
  inject('../src/lib/auth/tower-portal.ts',{authorizeTowerPortalSession:async()=>user})
  inject('../src/lib/server/tower-device-auth.ts',{authenticateTowerDevice:async()=>({status:'authenticated',device})})
  const pc=require('../src/app/api/tower/portal/settings/route.ts').POST
  const tower=require('../src/app/api/tower/device/settings/route.ts').POST
  const call=(route,body,key=token)=>route(new Request('https://example.invalid',{method:'POST',headers:{'x-tower-link':key},body:JSON.stringify(body)}))
  const post=(action,data={},key)=>call(pc,{deviceId:device.id,action,revision:link?.revision,...data},key)
  const ack=(phase,payload)=>call(tower,{ack:{phase,payload,revision:link.revision}})
  assert.equal((await post('connect')).status,200)
  assert.equal((await post('poll',{},'b'.repeat(64))).status,410)
  const original=user.userId
  user.userId=randomUUID()
  assert.equal((await post('poll')).status,410)
  user.userId=original
  user.storeId=2
  assert.equal((await post('poll')).status,403)
  user.storeId=1
  assert.equal((await post('apply')).status,409)
  assert.equal((await ack('saved',{})).status,409)
  assert.equal((await ack('key',{key:'test'})).status,200)
  const ciphertext='A'.repeat(342)+'=='
  assert.equal((await post('verify',{ciphertext})).status,200)
  assert.deepEqual((await (await post('poll')).json()).payload,{})
  const view={base:'e'.repeat(64),installed:[],brands:[],installedVersionIds:[],
    menu:{experiences:{},interface:{},information:{}},
    ai:{lab_preferences:[],rigid_laboratories:[],category_brand_preferences:{},
      store_profile:{investment_profile:'premium',tech_adoption:'medio',aesthetic_priority:'alto'}}}
  assert.equal((await ack('ready',view)).status,200)
  assert.equal((await post('apply',{settings:view,revision:randomUUID()})).status,409)
  assert.equal((await post('apply',{settings:view})).status,200)
  assert.equal((await (await call(tower,{})).json()).job.phase,'apply')
  assert.equal((await ack('saved',view)).status,200)
  assert.equal((await (await post('poll')).json()).phase,'saved')
  link.expires_at=new Date(0).toISOString()
  assert.equal((await post('poll')).status,410)
})
