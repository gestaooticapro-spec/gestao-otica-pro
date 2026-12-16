import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import test from 'node:test'
import assert from 'node:assert/strict'

function load(file, deps) {
    const source = readFileSync(new URL('../src/lib/'+file,import.meta.url),'utf8')
    const exports = {}
    runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
        {exports,require:id => deps[id] || {},console,Date})
    return exports
}

function fixture(enabled) {
    const calls = []
    const db = {
        from(table) {
            const filters = []
            calls.push({table,filters})
            return {
                select(fields, options) { filters.push(['select',fields,options]); return this },
                eq(key,value) { filters.push(['eq',key,value]); return this },
                lt(key,value) { filters.push(['lt',key,value]); return this },
                order() { return this }, is() { return this }, not() { return this }, lte() { return this },
                single() { return {data:{settings:{pre_attendance_enabled: enabled}}} },
                then(resolve) { resolve({data:[],count:table==='pre_sales'?3:7}) }
            }
        },
        rpc(name,params) { calls.push({name,params}); return {data:{id:91}} }
    }
    const deps = {
        '@/lib/supabase/admin':{createAdminClient:()=>db},
        '@/lib/supabase/server':{createClient:()=>({auth:{getUser:()=>({data:{user:{id:'session'}}})}})},
        '@/lib/server/operational-store':{operationalAccess:()=>({db,tenantId:'tenant'})}
    }
    const pre = load('server/pre-sales.ts',deps)
    const alerts = load('actions/consultas.actions.ts',{...deps,'@/lib/server/pre-sales':pre})
    return {calls,db,pre,alerts}
}

test('card ligado consulta somente pré-atendimentos abertos da loja, com a mesma janela da lista', async () => {
    const {calls,db,pre,alerts} = fixture(true)
    const start = Date.now()
    const data = await alerts.getAlertasOperacionais(14)
    assert.equal(data.preAttendance,true)
    assert.equal(data.vendasEmAberto,3)
    assert.ok(!calls.some(c=>c.table==='vendas'))
    await pre.stalledPreSales(db,14,'tenant')
    const queries = calls.filter(c=>c.table==='pre_sales')
    assert.equal(queries.length,2)
    for(const {filters} of queries) {
        assert.deepEqual(filters.slice(1,4),[['eq','store_id',14],['eq','tenant_id','tenant'],['eq','status','open']])
        const [method,field,date] = filters[4]
        assert.equal(method,'lt')
        assert.equal(field,'created_at')
        const now = Date.parse(date)+21*86400000
        assert.ok(now>=start && now<=Date.now())
    }
})

test('sem adesão mantém as vendas abertas e não exige migração', async () => {
    const {calls,alerts} = fixture(undefined)
    const data = await alerts.getAlertasOperacionais(14)
    assert.equal(data.preAttendance,false)
    assert.equal(data.vendasEmAberto,7)
    assert.ok(!calls.some(c=>c.table==='pre_sales'))
    assert.ok(calls.find(c=>c.table==='vendas').filters.some(f=>f[1]==='status' && f[2]==='Em Aberto'))
})

test('autor da gravação vem da sessão e do PIN ativo, sem enviar PIN à rotina', async () => {
    const {calls,db,pre} = fixture(true)
    await assert.rejects(pre.writePreSale(14,'key','bloqueado-uuid',{}),/PIN/)
    const original = db.from
    db.from = table => ({...original(table),single(){return {data:{id:8}}}})
    await pre.writePreSale(14,'key','0123',{action:'cancel',id:91,revision:1})
    assert.deepEqual(calls[0].filters.slice(1),[['eq','tenant_id','tenant'],['eq','store_id',14],['eq','is_active',true],['eq','pin','0123']])
    assert.equal(calls[1].params.p_user,'session')
    assert.equal(calls[1].params.p_actor,8)
    assert.ok(!JSON.stringify(calls[1]).includes('0123'))
})
