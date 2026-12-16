import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(file, dependencies = {}) {
    const source = readFileSync(new URL('../src/lib/' + file, import.meta.url), 'utf8')
    const exports = {}
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
    runInNewContext(outputText, { exports, require: id => dependencies[id], Date })
    return exports
}

const { nearValues, loadedNear } = load('near-prescription.ts')
const distance = {
    od_esferico: '-2,00', od_cilindrico: '-0,75', od_eixo: '90',
    oe_esferico: '-1.50', oe_cilindrico: '-0,50', oe_eixo: '180'
}

test('perto soma por olho, preserva cilindro e eixo e recalcula inclusive zero', () => {
    const result = nearValues(distance, '+2,50', loadedNear())
    assert.deepEqual({ ...result }, { ...distance, od_esferico: '+0,50', oe_esferico: '+1,00' })
    assert.equal(nearValues(distance, '+2,00', loadedNear()).od_esferico, '+0,00')
    assert.equal(nearValues(distance, '+1,25', loadedNear()).od_esferico, '-0,75')
})

test('sem adição ou com esférico incompleto não inventa grau', () => {
    for (const add of ['', '+', '0', '-1,00']) assert.equal(Object.keys(nearValues(distance, add, loadedNear())).length, 0)
    const result = nearValues({ ...distance, od_esferico: '-', oe_cilindrico: '-' }, '2', loadedNear())
    assert.equal(result.od_esferico, undefined)
    assert.equal(result.od_eixo, undefined)
    assert.equal(result.oe_cilindrico, undefined)
    assert.equal(result.oe_esferico, '+0,50')
})

test('ao carregar preserva campos antigos e vazios, após editar respeita correções individuais', () => {
    const loaded = loadedNear({ receita_perto_od_esferico: '+0,25' })
    assert.deepEqual({ ...nearValues(distance, '+2,50', loaded) }, { od_esferico: '+0,25' })
    const edited = nearValues(distance, '+3,00', { manual: { ...loaded.manual, oe_eixo: '' } })
    assert.equal(edited.od_esferico, '+0,25')
    assert.equal(edited.oe_esferico, '+1,50')
    assert.equal(edited.oe_eixo, '')
})

function fixture() {
    const employee = { id: 7, store_id: 3, tenant_id: 'a', full_name: 'Ana', pin: '0123', is_active: true }
    const common = { employee_id: 7, store_id: 3, tenant_id: 'a', amount: 1.25, status: 'Pendente', created_at: '2025-04-01T02:59:59Z' }
    const tables = {
        employees: [employee, { ...employee, is_active: false, pin: '1234' }],
        commissions: [common, { ...common, employee_id: 8 }, { ...common, store_id: 9 }, { ...common, tenant_id: 'b' },
            { ...common, status: 'Estornado' }, { ...common, status: 'Cancelado' },
            { ...common, vendas: { created_at: '2025-02-01' } },
            { ...common, collection_operation_id: 1, vendas: { created_at: '2025-02-01' }, status: 'Pago' }],
        vendas: [], pagamentos: []
    }
    const db = { from(table) {
        let rows = tables[table]
        return {
            select() { return this }, order() { return this }, gte() { return this }, lte() { return this },
            eq(key, value) { rows = rows.filter(row => row[key] === value); return this },
            in(key, values) { rows = rows.filter(row => values.includes(row[key])); return this },
            limit(n) { return { data: rows.slice(0,n) } },
            range(start, end) { return { data: rows.slice(start, end+1) } },
            maybeSingle() { return { data: { settings: {} } } }
        }
    } }
    tables.stores = [{ id: 3 }]
    const { getMyCommission } = load('actions/commission.actions.ts', {
        '@/lib/server/operational-store': { operationalAccess({storeId}) {
            if (storeId !== 3) throw Error('denied')
            return { db, tenantId: 'a' }
        } },
        '@/lib/supabase/admin': { createAdminClient: () => db },
        '@/lib/commission-base': load('commission-base.ts')
    })
    return { getMyCommission, tables }
}

test('nega PIN inválido, inativo, ambíguo, loja sem acesso e período inválido', async () => {
    const { getMyCommission, tables } = fixture()
    for (const pin of ['bloqueado-uuid', '1234', '9999']) assert.ok((await getMyCommission(3, pin)).error)
    assert.ok((await getMyCommission(4, '0123')).error)
    assert.ok((await getMyCommission(3, '0123', '2025-13')).error)
    tables.employees.push({ ...tables.employees[0], id: 11 })
    assert.ok((await getMyCommission(3, '0123')).error)
})

test('somente a própria comissão na loja e empresa autorizadas, por data de venda ou recebimento', async () => {
    const { getMyCommission } = fixture()
    const { data } = await getMyCommission(3, '0123', '2025-03')
    assert.equal(data.name, 'Ana')
    assert.equal(data.entries.length, 2)
    assert.equal(data.entries.find(e => e.paid).category, 'Carnê')
    assert.equal(data.entries.reduce((n,e) => n + e.cents, 0), 250)
    assert.equal(JSON.stringify(data).includes('0123'), false)
})

test('previsão global deduz o pago sem somar de novo a pendência gravada', async () => {
    const { tables, getMyCommission } = fixture()
    const period = new Date(Date.now() - 10800000).toISOString().slice(0,7)
    const end = new Date(Date.UTC(+period.slice(0,4), +period.slice(5), 0)).toISOString().slice(0,10)
    tables.employees[0].comm_rate_store_total = 5
    tables.vendas.push({ store_id: 3, is_historical_import: false, id: 1, status: 'Fechada', valor_final: 200 })
    const row = { ...tables.commissions[0], created_at: end + 'T12:00:00Z', type: 'global_store', period_ref: period + '-01_' + end }
    tables.commissions = [{ ...row, amount: 20 }, { ...row, amount: 3, status: 'Pago' }]
    const { data } = await getMyCommission(3, '0123')
    assert.equal(data.entries.length, 2)
    assert.equal(data.entries.find(e => e.provisional).cents, 700)
    assert.equal(data.entries.find(e => e.paid).cents, 300)
})
