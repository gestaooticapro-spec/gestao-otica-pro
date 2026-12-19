const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {blankInterview,emptyPair,filterAnswers,pendingInterview,interviewSchema,
  topics,goals,reasons,parseSuggestions,interviewWarnings}=require('../src/lib/tower/advanced-interview.ts')

const eye={sphere:0,cylinder:0,axis:null}
const rx={od:eye,oe:eye,addition:0}
test('a fila convencional não entrega entrevistas, e revisões pertencem ao dispositivo original',async()=>{
  const device={id:randomUUID(),tenantId:randomUUID(),storeId:1}
  const base={store_id:1,tenant_id:device.tenantId,status:'queued',customers:{id:5,full_name:'Teste'},prescription_snapshot:rx}
  const item={...base,id:randomUUID(),interview_revision:1,interview:{...blankInterview(),goals:[goals[0]],reasons:[reasons[0]]}}
  const revision={...item,id:randomUUID(),revision_pending:true,downloaded_by_device_id:device.id,status:'downloaded'}
  const rows=[{...base,id:randomUUID(),interview:null},item,revision,
    {...item,id:randomUUID(),status:'draft'},{...item,id:randomUUID(),store_id:2},
    {...revision,id:randomUUID(),downloaded_by_device_id:randomUUID()}]
  function from(){
    const filters=[]
    return {select(){return this},order(){return this},limit(){return this},
      eq(k,v){filters.push(r=>r[k]===v);return this},
      is(k,v){return this.eq(k,v)},not(k,op,v){filters.push(r=>r[k]!==v);return this},
      then(ok){ok({data:rows.filter(r=>filters.every(f=>f(r)))})}}
  }
  const inject=(path,exports)=>{require.cache[require.resolve(path)]={loaded:true,exports}}
  inject('../src/lib/supabase/admin.ts',{createAdminClient:()=>({from})})
  inject('../src/lib/server/tower-device-auth.ts',{authenticateTowerDevice:async()=>({status:'authenticated',device})})
  const {GET}=require('../src/app/api/tower/device/queued-attendances/route.ts')
  const pull=async query=>(await GET({nextUrl:new URL('https://example.invalid/?'+query)})).json()
  const old=await pull('')
  assert.equal(old.items.length,1)
  assert.equal('interview' in old.items[0],false)
  const advanced=await pull('interviews=1')
  assert.deepEqual(advanced.items.map(i=>i.id),[item.id])
  assert.equal(advanced.items[0].mode,'advanced')
  const corrections=await pull('interviews=1&revisions=1')
  assert.deepEqual(corrections.items.map(i=>i.id),[revision.id])
  assert.equal(corrections.items[0].isRevision,true)
  assert.equal((await pull('revisions=1')).success,false)
})
test('receita, finalidade e motivo obrigatórios, primeira multifocal sem inferências',()=>{
  const v=blankInterview()
  assert.equal(pendingInterview(v,null).length,3)
  v.goals=[goals[0]]
  v.reasons=[reasons[1]]
  assert.deepEqual(pendingInterview(v,rx),[])
  assert.equal(pendingInterview(v,{...rx,addition:null}).length,1)
  assert.equal(pendingInterview(v,{...rx,od:{...eye,cylinder:-1}}).length,1)
  assert.equal(interviewSchema.safeParse({...v,age:'-5'}).success,false)
  assert.equal(interviewSchema.safeParse({...v,topics:['inferida']}).success,false)
  assert.deepEqual(v.topics,[])
  assert.equal(v.age,'')
})
test('separa respostas, conserva o histórico e descarta desdobramentos desativados',()=>{
  const v=blankInterview()
  v.history=[{...emptyPair(),lens:'Comfort',roles:['Atual','Melhor experiência']},emptyPair(),emptyPair()]
  v.topics=[topics[3]]
  v.answers={Q05:'Ambos bem',switch:'Papel e monitor',Q06:'Ergue o queixo',M04:'Dirigir'}
  v.confirmed={switch:'Papel e monitor',M04:'estrada'}
  v.report='Papel e monitor'
  const data=filterAnswers(interviewSchema.parse(v))
  assert.equal(data.history.length,3)
  assert.equal(data.answers.Q06,undefined)
  assert.equal(data.answers.Q05,'Ambos bem')
  assert.deepEqual(data.confirmed,{switch:'Papel e monitor'})
  assert.ok(interviewWarnings(data).some(s=>s.includes('ajuste')))
  assert.deepEqual(filterAnswers({...data,topics:[]}).answers,{M04:'Dirigir'})
})
test('IA só oferece campos conhecidos com trecho verificável, sem alterar os dados',()=>{
  const original=blankInterview()
  const fact={field:'M04',quote:'leio bem',answer:'Leitura'}
  const suggestions=[fact,{...fact,field:'age'},{...fact,quote:'inventado'},{...fact,field:'__proto__'}]
  assert.deepEqual(parseSuggestions({suggestions},'Hoje leio bem'),[fact])
  assert.deepEqual(original,blankInterview())
})
test('o alcance e a direção pertencem ao par de trabalho e a sugestão exige uma opção válida',()=>{
  const v={...blankInterview(),goals:['Trabalho específico'],reasons:[reasons[0]],
    answers:{reachCm:'250,5',samePairDriving:'Não',priorityTask:'Monitor',keepTask:'Leitura'}}
  assert.deepEqual(pendingInterview(v,rx),[])
  assert.deepEqual(filterAnswers(v).answers,v.answers)
  assert.deepEqual(filterAnswers({...v,goals:['Uso geral']}).answers,{priorityTask:'Monitor',keepTask:'Leitura'})
  assert.ok(pendingInterview({...v,goals:[...v.goals,'Direção']},rx).some(x=>x.includes('direção')))
  for(const reachCm of ['0','-2','2 m','1e2'])assert.ok(pendingInterview({...v,answers:{reachCm}},rx).some(x=>x.includes('alcance')))
  const s={field:'priorityTask',quote:'computador',answer:'Monitor'}
  assert.deepEqual(parseSuggestions({suggestions:[s,{...s,answer:'Inexistente'},{...s,field:'reachCm'}]},s.quote),[s])
})
test('PostgreSQL isolado guarda o histórico, separa rascunho e exige o vínculo original na revisão',async t=>{
  const {PGlite}=require('../.test-tools/wallet-validation/node_modules/@electric-sql/pglite')
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create table tenants(id uuid primary key);create table stores(id bigint primary key);
    create table customers(id bigint primary key);create table tower_devices(id uuid primary key,tenant_id uuid,store_id bigint,status text);`)
  const sql=readFileSync('supabase/migrations/20261202120000_tower_portal_pre_attendances.sql','utf8')
  await db.exec(sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.tower_pre_attendances'),sql.indexOf('CREATE OR REPLACE FUNCTION public.ack_tower_pre_attendance')))
  await db.exec('alter table tower_pre_attendances add column claimed_updated_at timestamptz,add column claimed_local_customer_id uuid')
  await db.exec(readFileSync('supabase/migrations/20261217190000_tower_advanced_interview.sql','utf8'))
  const [tenant,device,customer,id]=Array.from({length:4},()=>randomUUID())
  await db.exec('insert into stores values(1); insert into customers values(1)')
  await db.query('insert into tenants values($1)',[tenant])
  await db.query("insert into tower_devices values($1,$2,1,'active')",[device,tenant])
  await db.query("insert into tower_pre_attendances(id,tenant_id,store_id,customer_id,status,interview) values($1,$2,1,1,'draft',$3)",[id,tenant,JSON.stringify(blankInterview())])
  await assert.rejects(db.exec("update tower_pre_attendances set status='downloaded'"),/DRAFT_NOT_SENT/)
  await db.exec("update tower_pre_attendances set status='queued'")
  await db.query("update tower_pre_attendances set status='downloaded',downloaded_by_device_id=$1,claimed_updated_at=updated_at,claimed_local_customer_id=$2",[device,customer])
  await db.exec("update tower_pre_attendances set notes='Ajuste'")
  const row=async()=> (await db.query('select *,updated_at::text as stamp from tower_pre_attendances')).rows[0]
  const revision=await row()
  assert.equal(revision.interview_revision,2)
  assert.equal(revision.revision_pending,true)
  assert.equal(revision.id,id)
  assert.equal((await db.query('select * from tower_interview_revisions')).rows.length,2)
  const ack=async(d,c,stamp)=>(await db.query('select ack_tower_interview_revision($1,$2,$3,$4) as result',[d,id,c,stamp])).rows[0].result
  assert.equal(await ack(randomUUID(),customer,revision.stamp),'not_found')
  assert.equal(await ack(device,randomUUID(),revision.stamp),'not_found')
  assert.equal(await ack(device,customer,'2000-01-01'),'stale_version')
  assert.equal(await ack(device,customer,revision.stamp),'acked')
  assert.equal(await ack(device,customer,revision.stamp),'acked')
  assert.equal((await row()).revision_pending,false)
  assert.equal((await row()).interview_revision,2)
  await db.exec('set role authenticated')
  await assert.rejects(db.query('select * from tower_interview_revisions'),{code:'42501'})
})
