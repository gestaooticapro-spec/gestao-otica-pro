const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('../.test-tools/wallet-validation/node_modules/@electric-sql/pglite')

test('transferência de venda com OS', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const user = '00000000-0000-0000-0000-000000000001'
  const tenant = "'00000000-0000-0000-0000-000000000002'"
  const scope = 'store_id bigint default 1, tenant_id uuid default ' + tenant
  const rows = async sql => (await db.query(sql)).rows
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table stores(id bigint, tenant_id uuid);
    create table profiles(id uuid,role text,${scope});
    create table employees(id bigint,full_name text,is_active boolean,${scope});
    create table customers(id bigint,full_name text,birth_date date,${scope});
    create table dependentes(id bigserial primary key,customer_id bigint,full_name text,birth_date date,${scope});
    create table vendas(id bigint,customer_id bigint,employee_id bigint,status text,is_historical_import boolean default false,${scope});
    create table service_orders(id bigint,venda_id bigint,customer_id bigint,dependente_id bigint,protocolo text,${scope});
    create table financiamento_loja(id bigint,venda_id bigint,customer_id bigint,${scope});
    create table financiamento_parcelas(id bigint,financiamento_id bigint,customer_id bigint,${scope});
    create table cobranca_historico(customer_id bigint,venda_id bigint,tipo_contato text,resumo_conversa text,registrado_por_id uuid,${scope});
    insert into stores values(1,${tenant});
    insert into profiles values('${user}','operator');
    insert into employees values(5,'Vendedor',true);
    insert into customers values(10,'Ana','1990-01-01',1),(20,'José','1991-01-01',1),(30,'Outro',null,2);
    insert into dependentes values(default,10,'JOSE','1991-01-01'),(default,10,'Bia',null),
      (default,20,'Bia',null),(default,20,'Ana','1992-01-01');
    insert into vendas values(7,10,5,'Fechada'),(8,10,5,'Em Aberto');
    insert into service_orders values(1,7,10,null,'A'),(2,7,10,null,'B'),(3,7,10,1,'C'),(4,7,10,2,'D');
    insert into financiamento_loja values(11,7,10);
    insert into financiamento_parcelas values(12,11,10);
  `)
  await db.exec(fs.readFileSync('supabase/migrations/20261218120000_transfer_sale_holder.sql','utf8'))
  const call = async (from=10,to=20,rev=null,choices=null,employee=null,sale=7) =>
    (await db.query('select transfer_sale_holder($1,1,$2,$3,$4,$5,$6,$7,$8) as result',
      [user,sale,from,to,employee,rev,choices && JSON.stringify(choices),'teste'])).rows[0].result
  const preview = await call()
  const choices = {0:'new',1:'0',2:'3'}
  const confirm = (map=choices,employee=5) => call(10,20,preview.revision,map,employee)
  await t.test('agrupa OS e exclui homônimo com nascimento incompatível', () => {
    assert.deepEqual(preview.patients.map(p=>[p.orders,p.matches]),[[[1,2],[]],[[3],[0]],[[4],[3]]])
  })
  await t.test('recusa outra loja, outro vendedor, vínculo ausente ou paciente diferente',async()=>{
    await assert.rejects(call(10,30),/clientes/)
    await assert.rejects(confirm(choices,6),/vendedor/)
    await assert.rejects(confirm({0:'new'}),/paciente/)
    await assert.rejects(confirm({...choices,0:'4'}),/paciente/)
    await assert.rejects(confirm({...choices,1:'2'}),/paciente/)
  })
  await t.test('recusa prévia desatualizada',async()=>{
    await db.exec("insert into service_orders values(5,7,10,null,'E')")
    await assert.rejects(confirm(),/mudaram/)
    await db.exec('delete from service_orders where id=5')
  })
  await t.test('parcela de outra loja impede a transferência',async()=>{
    await db.exec('update financiamento_parcelas set store_id=2')
    await assert.rejects(confirm(),/parcelas/)
    await db.exec('update financiamento_parcelas set store_id=1')
  })
  await t.test('erro de auditoria reverte OS, dependentes, venda e carnê',async()=>{
    await db.exec('alter table cobranca_historico add constraint falha check(false)')
    await assert.rejects(confirm(),/falha/)
    await db.exec('alter table cobranca_historico drop constraint falha')
    for(const table of ['vendas','service_orders','financiamento_loja','financiamento_parcelas'])
      assert.deepEqual(await rows('select distinct customer_id::int from '+table),[{customer_id:10}])
    assert.equal((await rows('select * from dependentes')).length,4)
  })
  await t.test('inverte titular e dependente, preserva outro paciente, protocolos e parcelas',async()=>{
    await confirm()
    const records = await rows('select customer_id::int c,dependente_id::int d,protocolo from service_orders order by id')
    const ana = records[0].d
    assert.ok(ana>4)
    assert.deepEqual(records.map(o=>[o.c,o.d,o.protocolo]),[[20,ana,'A'],[20,ana,'B'],[20,null,'C'],[20,3,'D']])
    assert.equal((await rows('select customer_id::int c from financiamento_parcelas'))[0].c,20)
    assert.match((await rows('select resumo_conversa from cobranca_historico'))[0].resumo_conversa,/#10 para #20/)
    await assert.rejects(confirm(),/indisponível/)
    await assert.rejects(db.exec('insert into service_orders values(9,7,10,null)'),/titular/)
    await assert.rejects(db.exec('update service_orders set dependente_id=1 where id=3'),/dependente/)
    const back = await call(20,10)
    await call(20,10,back.revision,{0:'1',3:'2',[ana]:'0'},5)
    assert.deepEqual((await rows('select dependente_id::int d from service_orders order by id')).map(o=>o.d),[null,null,1,2])
  })
  await t.test('venda sem OS não cria dependentes',async()=>{
    const empty = await call(10,20,null,null,null,8)
    assert.deepEqual(empty.patients,[])
    await call(10,20,empty.revision,{},5,8)
    assert.equal((await rows('select * from dependentes')).length,5)
  })
})
