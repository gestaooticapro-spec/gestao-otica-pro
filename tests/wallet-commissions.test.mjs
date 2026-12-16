import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

test('venda mista separa a entrada e a carteira de acordo com cada colaborador', async () => {
  const employees = [1,2,3].map(id => ({ id, tenant_id: 10, comm_rate_store_total: id===1 ? 0 : 2 }))
  const policies = [{employee_id:1},{employee_id:2}]
  const pagamentos = [{valor_pago:200,parcela_id:null,forma_pagamento:'Pix'},{valor_pago:110,parcela_id:4,forma_pagamento:'Pix'}]
  const sale = {id:9,employee_id:1,store_id:1,status:'Fechada',tenant_id:10,valor_final:1000,
    employees:{id:1,comm_rate_guaranteed:4,comm_rate_store_credit:5},pagamentos,sale_collection_policies:policies}
  const inserts = []
  function from(table) {
    const data = {vendas:[sale],employees,pagamentos:pagamentos.map(p=>({...p,venda_id:9,vendas:sale})),commissions:[]}[table]
    const query = new Proxy({}, { get(_,key) {
      if (key==='single') return async()=>({data:sale})
      if (key==='maybeSingle') return async()=>({data:{settings:{}}})
      if (key==='then') return resolve=>resolve({data})
      if (key==='insert') return async row=>{ inserts.push(row); return {} }
      return ()=>query
    } })
    return query
  }
  function load(file, dependencies = {}) {
    const module = {exports:{}}
    const source = readFileSync(new URL('../src/lib/'+file,import.meta.url),'utf8')
    runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
      {module,exports:module.exports,require:id=>dependencies[id] || {createAdminClient:()=>({from}),operationalAccess:async()=>({db:{from}})},console})
    return module.exports
  }
  const deps = {'@/lib/commission-base':load('commission-base.ts')}
  await load('server/commission-calculation.ts',deps).calcularERegistrarComissao(9)
  await load('actions/commission.actions.ts',deps).calcularComissoesGlobais(1,'2026-12-01','2026-12-31')
  assert.deepEqual(inserts.map(r=>[r.employee_id,r.type,r.amount]),[
    [1,'individual',8],[2,'global_store',4],[3,'global_store',20]
  ])
})

test('comissão de carteira individual e global acompanha o principal por operação', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create table stores(id bigint primary key, settings jsonb);
      create table employees(id bigint primary key, tenant_id int, store_id int, is_active boolean,
        comm_rate_store_credit numeric, comm_rate_store_total numeric, comm_rate_received numeric, comm_rate_profit numeric);
      create table vendas(id bigint primary key, tenant_id int,store_id int,employee_id int,status text,
        valor_final numeric,is_historical_import boolean default false);
      create table products(id bigint primary key,preco_custo numeric);
      create table venda_itens(venda_id bigint, product_id bigint,quantidade numeric,detalhes_avulsos jsonb);
      create table installment_receipt_operations(id bigint primary key,venda_id bigint,tenant_id int,store_id int,
        received_amount numeric,interest_amount numeric,received_on date,state text);
      create table commissions(tenant_id int,store_id int,employee_id bigint,venda_id bigint,type text,
        amount numeric,status text,commission_stage text,created_at timestamptz,reversal_reason text);
      insert into stores values(1,'{}');
      insert into employees values(1,10,1,true,5,0,0,0),(2,10,1,true,0,2,1,1),(3,10,1,true,0,2,0,0),
        (4,20,2,true,0,10,0,0),(5,10,1,true,10,0,0,0);
      insert into vendas values(10,10,1,1,'Fechada',1000,false);
    `)
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208170000_wallet_receipt_commissions.sql',import.meta.url),'utf8'))
    await db.exec(`
      create table nfc_trays(id text,store_id bigint,current_service_order_id bigint,status text);
      create table service_orders(id bigint,store_id bigint,os_enviada_ao_lab boolean,dt_montado_em timestamptz,dt_recebido_na_loja timestamptz,dt_montado_no_lab timestamptz,dt_lente_chegou timestamptz);
      create table nfc_tray_events(tray_id text,store_id bigint,service_order_id bigint,action text);
      create table financiamento_loja(id bigint); create table financiamento_parcelas(id bigint);
    `)
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208190000_audit_wallet_and_lab.sql',import.meta.url),'utf8'))
    await db.exec(`
      alter table service_orders add column dt_entregue_em timestamptz, add column lab_encerrada_em timestamptz;
      insert into service_orders(id,store_id,os_enviada_ao_lab,dt_montado_em) values (9,1,true,'2026-06-01');
    `)
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208200000_lab_return_and_paid_commission_stage.sql',import.meta.url),'utf8'))
    await db.exec('alter table service_orders add column dt_pedido_em timestamptz')
    await db.exec(readFileSync(new URL('../supabase/migrations/20261215190000_external_assembly_nfc.sql',import.meta.url),'utf8'))
    await db.exec(`
      insert into stores values(12,'{"has_own_lab":false}');
      insert into nfc_trays values('externo',12,120,'active');
      insert into service_orders(id,store_id,os_enviada_ao_lab) values(120,12,false);
    `)
    const external = action => db.query("select advance_nfc_tray('externo',12,$1)",[action])
    await assert.rejects(external('RECEBER_NA_LOJA'),/pedido/)
    await external('REGISTRAR_PEDIDO')
    await assert.rejects(external('REGISTRAR_PEDIDO'),/já foi/)
    await assert.rejects(external('LENTE_CHEGOU'),/apenas/)
    await external('RECEBER_NA_LOJA')
    await assert.rejects(external('RECEBER_NA_LOJA'),/já foi/)
    const received=(await db.query('select * from service_orders where id=120')).rows[0]
    assert.ok(received.dt_pedido_em && received.dt_montado_em)
    assert.deepEqual(received.dt_recebido_na_loja,received.dt_montado_em)
    assert.equal(received.dt_lente_chegou,null)
    assert.equal(received.dt_montado_no_lab,null)
    assert.deepEqual((await db.query("select action from nfc_tray_events where tray_id='externo' order by action")).rows.map(r=>r.action),['ORDER_SENT','RECEIVED_AT_STORE'])
    await external('DESVINCULAR_BANDEJA')
    await db.exec(`
      insert into service_orders(id,store_id,os_enviada_ao_lab,dt_montado_no_lab) values(121,12,true,'2026-01-02');
      update nfc_trays set current_service_order_id=121 where id='externo';
    `)
    await external('RECEBER_NA_LOJA')
    const oldExternal=(await db.query("select dt_montado_no_lab::date::text original,dt_recebido_na_loja is not null ready from service_orders where id=121")).rows[0]
    assert.deepEqual(oldExternal,{original:'2026-01-02',ready:true})
    const legacy = (await db.query('select dt_montado_no_lab::date::text montagem,dt_recebido_na_loja retorno from service_orders where id=9')).rows[0]
    assert.deepEqual(legacy,{montagem:'2026-06-01',retorno:null})
    await db.exec("insert into nfc_trays values('envelope',1,1,'active'); insert into service_orders values(1,1,true,null,null,null,now())")
    const advance = action => db.query("select advance_nfc_tray('envelope',1,$1)",[action])
    await advance('MONTAGEM_CONCLUIDA')
    await assert.rejects(advance('MONTAGEM_CONCLUIDA'), /aguarda retorno à loja/)
    assert.equal((await db.query('select dt_recebido_na_loja from service_orders where id=1')).rows[0].dt_recebido_na_loja,null)
    await advance('RECEBER_NA_LOJA')
    await db.exec(`
      update employees set commission_on_collection=true where id<>3;
      insert into vendas values(11,10,1,1,'Em Aberto',1000,false);
      insert into products values(1,200);
      insert into venda_itens values(11,1,2,'{"lens_sale_unit_mode":true}');
      update employees set commission_on_collection=false,comm_rate_store_credit=15 where id=1;
      insert into installment_receipt_operations values
        (20,10,10,1,120,20,'2026-11-12','completed'),
        (21,11,10,1,120,20,'2026-11-12','completed');
    `)
    const rows = async () => (await db.query(`select employee_id::int,amount::float,status,
      collection_operation_id::int as op,created_at::date::text as day from commissions order by op,employee_id`)).rows
    assert.deepEqual(await rows(),[])
    await db.exec("update vendas set status='Fechada' where id=11")
    await db.exec("insert into installment_receipt_operations values(22,11,10,1,50,0,'2026-12-04','completed')")
    await db.exec("update installment_receipt_operations set state='completed' where id=22")
    assert.deepEqual((await rows()).map(r=>[r.employee_id,r.amount,r.day]),[
      [1,5,'2026-11-12'],[2,3.8,'2026-11-12'],[1,2.5,'2026-12-04'],[2,1.9,'2026-12-04']
    ])
    await db.exec("update commissions set status='Pago' where employee_id=1 and collection_operation_id=21")
    await db.exec("update installment_receipt_operations set state='reversed' where id=21")
    assert.deepEqual((await rows()).map(r=>r.status),['Pago','Estornado','Pendente','Pendente'])
    assert.equal((await db.query("select count(*)::int n from commissions where reversal_reason='Recebimento estornado'")).rows[0].n,2)
    await db.exec(`
      update stores set settings='{"commission_generation_mode":"open_or_closed"}';
      insert into vendas values(12,10,1,1,'Em Aberto',1000,false);
      insert into venda_itens values(12,1,2,'{}');
      insert into installment_receipt_operations values(23,12,10,1,100,0,'2026-12-05','completed');
    `)
    const manager = async () => (await db.query("select amount::float, type, commission_stage from commissions where collection_operation_id=23 and employee_id=2")).rows[0]
    assert.deepEqual(await manager(),{amount:3.6,type:'global_collection',commission_stage:'provisional'})
    await db.exec("update vendas set valor_final=500,status='Fechada' where id=12")
    assert.deepEqual(await manager(),{amount:3.2,type:'global_collection',commission_stage:'final'})
    await db.exec("update vendas set status='Em Aberto' where id=12; insert into installment_receipt_operations values(24,12,10,1,100,0,'2026-12-06','completed'); update commissions set status='Pago' where collection_operation_id=24; update vendas set valor_final=1000,status='Fechada' where id=12")
    assert.deepEqual((await db.query("select amount::float,status,commission_stage from commissions where collection_operation_id=24")).rows,[{amount:3.2,status:'Pago',commission_stage:'final'}])

    await db.exec('alter table employees add column comm_rate_guaranteed numeric')
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208210000_wallet_commission_guaranteed_rate.sql', import.meta.url), 'utf8'))
    await db.exec(`
      update employees set commission_on_collection=true, comm_rate_store_credit=0, comm_rate_guaranteed=4 where id=1;
      insert into vendas values(13,10,1,1,'Fechada',1000,false);
      update employees set comm_rate_guaranteed=9 where id=1;
      insert into installment_receipt_operations values
        (25,13,10,1,110,10,'2026-12-07','completed'),
        (26,11,10,1,100,0,'2026-12-08','completed');
    `)
    assert.deepEqual((await rows()).filter(r=>r.op>=25).map(r=>[r.op,r.employee_id,r.amount]),[
      [25,1,4],[25,2,4],[26,1,5],[26,2,3.8]
    ])
  } finally {
    await db.close()
  }
})
