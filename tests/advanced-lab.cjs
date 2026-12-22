// Run from GOP with node --require tsx/cjs tests/advanced-lab.cjs
// Only ephemeral stores. No production credentials or remote client.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const {randomUUID}=require('node:crypto'),assert=require('node:assert/strict')
const {PGlite}=require('../.test-tools/wallet-validation/node_modules/@electric-sql/pglite')
const neo=path.resolve('../torre-neosmart')
assert.deepEqual(require('../src/lib/optical-knowledge/advanced-dimensions.json'),
  require(path.join(neo,'src/lib/server/advanced-dimensions.json')),
  'A matriz avançada embarcada na Torre diverge do MB Optical')
const tower=require('node:module').createRequire(neo+'/package.json')
const {TowerLocalDatabase}=tower('./electron/tower-local-database.cjs')
const {pullAdvanced,read}=tower('./electron/advanced-interview.cjs')
const {catalog,packages}=tower('./tests/lens-calibration/cases.cjs')
const {hash}=tower('./electron/optical-reader.cjs')
const scope={storeId:7,tenantId:randomUUID(),deviceId:randomUUID(),assetId:randomUUID()}
const device={...scope,id:scope.deviceId}
const pg=new PGlite()
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'neo-advanced-'))
const open=()=>new TowerLocalDatabase(path.join(profile,'lab.sqlite'),{
  protect:text=>({payload:Buffer.from(text).toString('base64'),encoding:'safe_storage_v1'}),
  unprotect:text=>Buffer.from(text,'base64').toString()
})
let db=open(), evaluation
const customer={id:1,full_name:'Teste Integrado',fone_movel:'11999999999',tenant_id:scope.tenantId,store_id:7}
const migrations=name=>fs.readFileSync('supabase/migrations/'+name+'.sql','utf8')
async function setup(){
  await pg.exec(`create role anon;create role authenticated;create role service_role;
    create table tenants(id uuid primary key);create table stores(id bigint primary key);
    create table customers(id bigint primary key);create table tower_devices(id uuid primary key,tenant_id uuid,store_id bigint,status text);
    create table tower_sessions(id uuid primary key, tenant_id uuid,store_id int,source_device_id uuid,customer_id int,status text,
      prescription_snapshot jsonb, started_at timestamptz,device_updated_at timestamptz,optical_evaluation_id int);
    create table tower_device_customer_mappings(device_id uuid,local_customer_id uuid,tenant_id uuid,store_id bigint,customer_id bigint,primary key(device_id,local_customer_id));
    insert into stores values(7); insert into customers values(1);`)
  const sql=migrations('20261202120000_tower_portal_pre_attendances')
  await pg.exec(sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.tower_pre_attendances'),sql.indexOf('CREATE OR REPLACE FUNCTION public.ack_tower_pre_attendance')))
  await pg.exec(migrations('20261205130000_tower_pre_attendance_claim').split('CREATE OR REPLACE FUNCTION public.apply_tower_device_sync_event_with_queue')[0])
  await pg.exec(migrations('20261217190000_tower_advanced_interview'))
  await pg.exec(`alter table customers add column tenant_id uuid,add column store_id int,add column full_name text;
    alter table tower_sessions add column current_experience text,add column completed_at timestamptz,add column discarded_at timestamptz;
    create table tower_device_sync_events(event_id uuid primary key,device_id uuid,tenant_id uuid,store_id int,event_type text,entity_id uuid,payload_hash text);
    create table tower_device_evaluation_mappings(device_id uuid,local_evaluation_id uuid,tenant_id uuid,store_id int,optical_evaluation_id int,primary key(device_id,local_evaluation_id));
    create table tower_heatmap_sessions(tower_session_id uuid,customer_id int,optical_evaluation_id int,tenant_id uuid,store_id int);`)
  await pg.query('update customers set tenant_id=$1,store_id=7,full_name=$2',[scope.tenantId,customer.full_name])
  const operational=migrations('20260727190000_tower_offline_first_operational_sync')
  const names=operational.split('INSERT INTO public.optical_evaluations(')[1].split(') VALUES')[0].split(',').map(v=>v.trim())
  const types={tenant_id:'uuid',store_id:'int',raw_payload_json:'jsonb',recommended_items:'jsonb',updated_at:'timestamptz'}
  await pg.exec('create table optical_evaluations(id serial primary key,'+names.map(n=>n+' '+(types[n]||'text'))+')')
  for(const name of ['20260720100000_tower_offline_sync','20260720110000_fix_tower_sync_customer_mapping_ambiguity',
    '20260720102000_tower_hardware_validations','20260727190000_tower_offline_first_operational_sync','20261205130000_tower_pre_attendance_claim']){
    const code=migrations(name)
    const start=code.indexOf('CREATE OR REPLACE FUNCTION public.apply_tower_device_sync_event')
    assert.ok(start>=0)
    await pg.exec(code.slice(start,code.indexOf('$$;',start)+3))
  }
  await pg.query('insert into tenants values($1)',[scope.tenantId])
  await pg.query("insert into tower_devices values($1,$2,7,'active')",[scope.deviceId,scope.tenantId])
}
const rows=async()=> (await pg.query(`select to_jsonb(p) as obj from tower_pre_attendances p`)).rows.map(r=>({...r.obj,customers:customer}))
function from(table){
  const filters=[]
  let one=false,action,values
  return {select(){return this},order(){return this},limit(){return this},gt(){return this},
    eq(k,v){filters.push(r=>r[k]===v);return this},in(k,v){filters.push(r=>v.includes(r[k]));return this},
    is(k,v){return this.eq(k,v)},not(k,op,v){filters.push(r=>r[k]!==v);return this},
    match(obj){for(const [k,v] of Object.entries(obj))this.eq(k,v);return this},
    maybeSingle(){one=true;return this},insert(v){action='insert';values=v;return this},update(v){action='update';values=v;return this},
    async execute(){
      let list=table==='customers'?[customer]:table==='tower_pre_attendances'?await rows():
        table==='tower_sessions'?(await pg.query('select * from tower_sessions')).rows:
        table==='optical_evaluations'&&evaluation?[evaluation]:[]
      list=list.filter(r=>filters.every(f=>f(r)))
      if(action){
        assert.equal(table,'tower_pre_attendances')
        const keys=Object.keys(values),params=Object.values(values).map(v=>v&&typeof v==='object'?JSON.stringify(v):v)
        const refs=keys.map((_,i)=>'$'+(i+1))
        if(action==='insert')await pg.query('insert into tower_pre_attendances('+keys+') values('+refs+')',params)
        else if(list.length)await pg.query('update tower_pre_attendances set '+keys.map((key,i)=>key+'='+refs[i])+' where id=$'+(keys.length+1),[...params,list[0].id])
      }
      return {data:one?list[0]??null:list}
    },then(ok,fail){return this.execute().then(ok,fail)}}
}
async function rpc(name,p){
  if(name==='apply_tower_device_sync_event_with_queue'){
    const r=await pg.query('select apply_tower_device_sync_event_with_queue($1,$2,$3,$4,$5,$6) as id',Object.values(p))
    const stored=(await pg.query("select *,raw_payload_json->'advancedResult' as advanced,raw_payload_json->'advancedRevision' as revision from optical_evaluations")).rows
    assert.ok(stored.length<=1)
    evaluation=stored[0]
    return {data:r.rows[0].id==null?null:Number(r.rows[0].id)}
  }
  assert.ok(['ack_tower_pre_attendance','ack_tower_interview_revision'].includes(name))
  return {data:(await pg.query('select '+name+'($1,$2,$3,$4) as result',Object.values(p))).rows[0].result}
}
const inject=(file,exports)=>{require.cache[require.resolve(file)]={loaded:true,exports}}
inject('../src/lib/supabase/admin.ts',{createAdminClient:()=>({from,rpc})})
inject('../src/lib/auth/tower-portal.ts',{authorizeTowerPortalSession:async()=>({...scope,ok:true,userName:'Lab',userId:randomUUID()})})
inject('../src/lib/server/tower-device-auth.ts',{authenticateTowerDevice:async()=>({status:'authenticated',device})})
inject('next/cache',{revalidatePath(){}})
inject('../src/lib/server/tower-customer-report-share.ts',{})
const {saveInterview}=require('../src/lib/actions/tower-interview.actions.ts')
const {getTowerPortalSessionDetail}=require('../src/lib/actions/tower-portal.actions.ts')
const {GET}=require('../src/app/api/tower/device/queued-attendances/route.ts')
const {POST}=require('../src/app/api/tower/device/queued-attendances/ack/route.ts')
const sync=require('../src/app/api/tower/device/sync/route.ts').POST
const {NextRequest}=require('next/server')
const request=async(url,opts)=>{
  const res=await (opts.method==='POST'?POST:GET)(new NextRequest('http://127.0.0.1'+url,opts))
  const data=await res.json()
  assert.ok(res.ok,JSON.stringify(data))
  // Simulate a conflicting interview queued by an older Portal, only on the local fixture.
  for(const item of data.items??[])if(item.interviewRevision===3&&item.interview)
    item.interview.preferences.push({item:'AR',state:'Recusa'})
  return {ok:res.ok,data}
}
const pull=accept=>pullAdvanced({database:db,scope,endpoint:'/api/tower/device/queued-attendances',headers:{},signal:()=>undefined,
  request,assertCurrent:()=>{},invalidate:()=>{},accept})
const idOf=async()=> (await rows())[0].id
async function submit(interview){
  const row=(await rows())[0]
  const eye={sphere:-2,cylinder:-0.5,axis:90}
  const input={id:row?.id??null,expectedUpdatedAt:row?.updated_at??null,customerId:1,notes:'',draft:false,
    interview,prescription:{od:eye,oe:eye,addition:row?2.5:2}}
  if(row?.interview_revision===2){
    const blocked=await saveInterview(input)
    assert.equal(blocked.success,false)
    assert.match(blocked.message,/antirreflexo/)
    assert.equal((await rows())[0].interview_revision,2)
    input.interview={...interview,preferences:interview.preferences.slice(0,1)}
  }
  const r=await saveInterview(input)
  assert.ok(r.success,r.message)
  const id=await idOf()
  if(row){
    const old=await getTowerPortalSessionDetail(id)
    assert.equal(old.data.evaluation,null)
    assert.equal(old.data.awaitingRevision,row.interview_revision+1)
  }
  return id
}
const menu=tower('./electron/tower-tablet-menu.cjs').createTabletMenuController({
  getContext:async()=>({database:db,scope,deviceSession:device}),
  pullQueuedSessions:async(_,guard,accept)=>{
    const stats=await pull(accept)
    return {success:true,message:JSON.stringify(stats)}
  }
})
async function reopen(id){
  assert.equal((await rows())[0].revision_pending,false)
  assert.equal((await pull()).confirmed,0)
  db.close();db=open()
  const ctx=db.getSessionContext(scope,id)
  assert.equal(ctx.advanced.revision,(await rows())[0].interview_revision)
  assert.equal(ctx.evaluation,null)
  console.log('Portal, fila, ACK e reabertura SQLite',ctx.advanced)
  return ctx
}
async function history(){
  const id=await idOf()
  const ctx=db.getSessionContext(scope,id)
  const events=db.getPendingEvents(20,null,false,scope)
  assert.ok(events.length)
  assert.ok(!JSON.stringify(events).includes('SOMENTE_PC'))
  const response=await sync(new NextRequest('http://127.0.0.1/api/tower/device/sync',{method:'POST',body:JSON.stringify({events})}))
  const receipt=await response.json()
  assert.equal(receipt.acknowledgedEventIds?.length,events.length,JSON.stringify(receipt))
  db.applySyncReceipt(scope,events,receipt)
  const r=await getTowerPortalSessionDetail(id)
  assert.equal(r.data.evaluation?.advanced?.revision,ctx.advanced.revision,JSON.stringify(r.data.evaluation?.advanced))
  assert.deepEqual(r.data.evaluation.recommendedItems,ctx.evaluation.recommended_items)
  const revision=ctx.advanced.revision
  assert.equal(r.data.evaluation.advanced.details.length,revision===3?0:3)
  const replay=await sync(new NextRequest('http://127.0.0.1/api/tower/device/sync',{method:'POST',body:JSON.stringify({events})}))
  assert.equal((await replay.json()).acknowledgedEventIds.length,events.length)
  const stored=(await pg.query('select prescription_snapshot, optical_evaluation_id from tower_sessions')).rows
  assert.equal(stored.length,1)
  assert.equal(stored[0].prescription_snapshot.addition,revision===1?2:2.5)
  assert.equal(Number(stored[0].optical_evaluation_id),evaluation.id)
  assert.equal((await pg.query('select count(*)::int as n from tower_interview_revisions')).rows[0].n,revision)
  assert.equal(db.getPendingEvents(20,null,false,scope).length,0)
  console.log('Histórico confirmado',ctx.advanced.revision,r.data.evaluation.recommendedItems.map(i=>[i.familyName,i.finalPrice]))
  return true
}
const versions=packages.map(p=>p.edition)
const bundle={format:1,scope,entries:packages.map(data=>({edition:data.edition,sha256:hash(data),data}))}
// Private virtual adapter only. A gateway is created per simulated reconnect.
const registryDb=new TowerLocalDatabase(':memory:')
const registry=tower('./electron/tower-tablet-registry.cjs').createTabletDeviceRegistry({database:registryDb,scope})
const credential=registry.enroll({controllerId:'advanced-test-'+randomUUID()})
let gateway,socket,exchange,release
async function disconnect(){
  socket?.terminate()
  await gateway?.stop()
}
async function connect(){
  await disconnect()
  const host=os.networkInterfaces()['vEthernet (WSL)']?.find(i=>i.family==='IPv4')?.address
  assert.ok(host,'Ensaio exige a interface virtual privada vEthernet (WSL)')
  const pairingManager=tower('./electron/tower-tablet-pairing.cjs').createTabletPairingManager()
  let delivered
  gateway=tower('./electron/tower-tablet-websocket.cjs').createTabletWebSocketGateway({
    host,port:0,deviceRegistry:registry,pairingManager,
    onMenuCommand:(...args)=>menu.execute(...args),
    onBootstrapEvaluation:async req=>{
      assert.equal(req.mode,'resume')
      assert.equal(req.sessionId,await idOf())
      const control=pairingManager.startRegisteredControl(req)
      assert.ok(control.success)
      gateway.beginNavigation(req.controllerId,req.requestId)
      assert.ok(gateway.authorizeRegisteredController({...control,requestId:req.requestId},'evaluation'))
      return {success:true}
    },
    onEvaluationCommand:cmd=>new Promise(resolve=>{release=resolve;delivered(cmd)})
  })
  const transport=await gateway.start()
  const WebSocket=tower('ws').WebSocket
  socket=new WebSocket('ws://'+host+':'+transport.port+'/tablet-control',{origin:'http://'+host+':'+transport.port})
  const queue=[]
  socket.on('message',raw=>{
    const msg=JSON.parse(raw)
    if(msg.type==='error')console.error(msg.message)
    queue.push(msg)
  })
  await new Promise((ok,fail)=>{socket.once('open',ok);socket.once('error',fail)})
  const receive=async type=>{
    for(let i=0;i<500;i++){
      const index=queue.findIndex(m=>m.type===type)
      if(index!==-1)return queue.splice(index,1)[0]
      await new Promise(done=>setTimeout(done,10))
    }
    throw Error('Gateway sem resposta '+type+' '+queue.map(m=>m.type))
  }
  exchange=async (key,data)=>{
    if(key==='state'){
      assert.ok(gateway.publishEvaluationState(data))
      return receive('tablet.evaluation.state')
    }
    if(key==='complete'){
      release(data)
      return receive('tablet.evaluation.command.result')
    }
    if(key==='command'){
      const result=new Promise(resolve=>{delivered=resolve})
      socket.send(JSON.stringify(data))
      return result
    }
    socket.send(JSON.stringify(data))
    if(key==='launch')return [await receive('tablet.approved'),await receive('tablet.evaluation.bootstrap.result')]
    return receive(data.type+'.result')
  }
  const msg=await exchange('connect',{...credential,type:'tablet.reconnect'})
  assert.ok(msg.success)
  return {credential,msg}
}
async function operation(key,data){
  if(key==='submit')return submit(data)
  if(key==='connect')return connect()
  if(['menu','launch','command','state','complete'].includes(key))return exchange(key,data)
  if(key==='reopen')return reopen(data)
  if(key==='configuration')return {success:true,snapshot:{installedVersionIds:versions,catalogs:versions.map(versionId=>({versionId})),operationalCatalog:{recommendationData:catalog,geometries:[]}}}
  if(key==='advanced'){
    const entry=read(db,scope,data)
    assert.equal(entry.pending,null)
    const {report,confirmed,review,...interview}=entry.interview
    return {...entry,interview,scope,bundle}
  }
  if(key==='save')return {success:true,data:db.saveLocalEvaluation(scope,data)}
  if(key==='history')return history()
  if(key==='result')return db.getSessionContext(scope,await idOf()).evaluation?.recommended_items||[]
  if(key==='api/tower-local/recommendations'){
    const script=`process.env.NEOSMART_OFFLINE_FIRST='1'
      const {POST}=require('./src/app/api/tower-local/recommendations/route.ts')
      const raw=require('node:fs').readFileSync(0,'utf8')
      POST(new Request('http://127.0.0.1',{method:'POST',body:raw})).then(async r=>process.stdout.write(await r.text()))`
    const output=require('node:child_process').execFileSync(process.execPath,['--require','tsx/cjs','-e',script],
      {cwd:neo,windowsHide:true,input:JSON.stringify(data),encoding:'utf8',maxBuffer:8*1024*1024})
    return JSON.parse(output)
  }
  throw Error('Unexpected endpoint '+key)
}
async function main(){
  await setup()
  const nonce=randomUUID()
  const server=require('node:http').createServer(async(req,res)=>{
    if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<div id="root"></div>');return}
    if(!req.url.startsWith('/'+nonce+'/')){res.writeHead(404);res.end();return}
    try{
      const chunks=[]
      for await(const c of req)chunks.push(c)
      const key=req.url.slice(nonce.length+2)
      const result=await operation(key,JSON.parse(Buffer.concat(chunks).toString()||'null'))
      res.end(JSON.stringify(result))
    }catch(e){console.error(e.stack);res.writeHead(500);res.end(JSON.stringify({success:false,message:e.message}))}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const env={...process.env,LAB_URL:'http://127.0.0.1:'+server.address().port+'/'+nonce+'/',LAB_PROFILE:profile,LAB_NEO:neo}
  delete env.ELECTRON_RUN_AS_NODE
  try{
    const {stdout}=await require('node:util').promisify(require('node:child_process').execFile)(tower('electron'),
      ['--disable-gpu',path.join(__dirname,'advanced-lab-electron.cjs')],{env,windowsHide:true,timeout:110000})
    console.log(stdout)
  }finally{server.close()}
}
main().catch(e=>{console.error(e.stdout,e.stderr,e.stack);process.exitCode=1}).finally(async()=>{
  await disconnect();registryDb.close();db.close();await pg.close()
  if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('neo-advanced-'))
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250})
})
