import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

function compileTsModule(relPath, mocks = {}) {
  const code = read(relPath)
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText
  const req = createRequire(import.meta.url)
  const mod = { exports: {} }
  const sandbox = {
    module: mod,
    exports: mod.exports,
    console: { ...console, error: () => {} },
    Buffer,
    process,
    Error,
    require: (id) => {
      if (id in mocks) return mocks[id]
      if (id.startsWith('@/') || id.startsWith('./') || id.startsWith('../')) return {}
      return req(id)
    },
  }
  runInNewContext(transpiled, sandbox, { filename: relPath })
  return mod.exports
}

const tenantFeatures = compileTsModule('src/lib/tenant-features.ts')

function loadVendasActions(state) {
  const revalidated = []
  const updateCalls = []

  const fakeDb = {
    from: (table) => {
      const filters = {}
      let pendingUpdate = null
      let mode = 'select'
      let sawIsHistoricalNeq = false

      const chain = {
        select: () => chain,
        update: (payload) => {
          mode = 'update'
          pendingUpdate = payload
          return chain
        },
        eq: (col, val) => {
          filters[col] = val
          return chain
        },
        neq: (col, val) => {
          if (col === 'is_historical_import') sawIsHistoricalNeq = true
          filters[`neq:${col}`] = val
          return chain
        },
        maybeSingle: async () => {
          if (table === 'tenant_feature_settings') {
            if (state.featureError) return { data: null, error: { message: state.featureError } }
            return {
              data: state.featureEnabled == null ? null : { indicated_by_enabled: state.featureEnabled },
              error: null,
            }
          }
          if (table === 'vendas') {
            if (mode === 'select') {
              if (state.saleError) return { data: null, error: { message: state.saleError } }
              if (!state.sale) return { data: null, error: null }
              if (
                Number(filters.id) !== state.sale.id ||
                Number(filters.store_id) !== state.sale.store_id ||
                filters.tenant_id !== state.sale.tenant_id
              ) {
                return { data: null, error: null }
              }
              return { data: { ...state.sale }, error: null }
            }
            if (mode === 'update') {
              assert.equal(
                sawIsHistoricalNeq,
                false,
                'Update must not use .neq("is_historical_import", true) because NULL rows would be excluded'
              )
              updateCalls.push({ filters: { ...filters }, payload: { ...pendingUpdate } })
              if (state.updateError) return { data: null, error: { message: state.updateError } }
              if (state.updateReturnsNull) return { data: null, error: null }
              if (state.sale.status !== filters.status) return { data: null, error: null }
              state.sale = {
                ...state.sale,
                indicado_por_status: pendingUpdate.indicado_por_status,
                indicado_por: pendingUpdate.indicado_por,
              }
              return {
                data: {
                  id: state.sale.id,
                  indicado_por_status: state.sale.indicado_por_status,
                  indicado_por: state.sale.indicado_por,
                },
                error: null,
              }
            }
          }
          return { data: null, error: null }
        },
      }
      return chain
    },
  }

  const actions = compileTsModule('src/lib/actions/vendas.actions.ts', {
    'next/cache': {
      revalidatePath: (path, type) => revalidated.push(type ? [path, type] : [path]),
    },
    '@/lib/tenant-features': tenantFeatures,
    '@/lib/server/operational-store': {
      operationalAccess: async ({ storeId }) => {
        if (state.accessError) throw new Error(state.accessError)
        return { db: fakeDb, storeId, tenantId: state.tenantId }
      },
    },
  })

  return { actions, revalidated, updateCalls }
}

function makeBaseState(overrides = {}) {
  return {
    tenantId: 'tenant-1',
    featureEnabled: true,
    sale: {
      id: 42,
      store_id: 7,
      tenant_id: 'tenant-1',
      status: 'Em Aberto',
      is_historical_import: null,
      indicado_por_status: 'informed',
      indicado_por: 'Maria Silva',
    },
    ...overrides,
  }
}

const plain = (value) => JSON.parse(JSON.stringify(value))

test('parseIndicatedByInlineValue normalizes names and maps blank text to none_explicit', () => {
  assert.deepEqual(plain(tenantFeatures.parseIndicatedByInlineValue('  João   da   Silva  ')), {
    status: 'informed',
    name: 'João da Silva',
  })
  assert.deepEqual(plain(tenantFeatures.parseIndicatedByInlineValue('')), {
    status: 'none_explicit',
    name: null,
  })
  assert.deepEqual(plain(tenantFeatures.parseIndicatedByInlineValue('   \t\n  ')), {
    status: 'none_explicit',
    name: null,
  })
  assert.deepEqual(plain(tenantFeatures.parseIndicatedByInlineValue(null)), {
    status: 'none_explicit',
    name: null,
  })
})

test('updateVendaIndicatedBy supports informed -> informed, informed -> none_explicit, none_explicit -> informed, and NULL is_historical_import', async () => {
  const state = makeBaseState()
  const { actions, revalidated, updateCalls } = loadVendasActions(state)

  // informed -> informed (with whitespace normalization)
  const res1 = await actions.updateVendaIndicatedBy(42, 7, '  Ana   Souza ')
  assert.equal(res1.success, true)
  assert.deepEqual(plain(res1.data), {
    indicado_por_status: 'informed',
    indicado_por: 'Ana Souza',
  })
  assert.equal(updateCalls.length, 1)
  assert.deepEqual(plain(revalidated), [
    ['/dashboard/loja/7/vendas'],
    ['/dashboard/loja/7/vendas/42/experimental'],
    ['/dashboard/loja/7/financeiro/relatorios', 'layout'],
    ['/dashboard/loja/7/financeiro/fechamento-diario'],
  ])

  // unchanged -> short-circuits without update
  const resSame = await actions.updateVendaIndicatedBy(42, 7, 'Ana  Souza')
  assert.equal(resSame.success, true)
  assert.equal(updateCalls.length, 1)

  // informed -> none_explicit (cleared)
  const res2 = await actions.updateVendaIndicatedBy(42, 7, '   ')
  assert.equal(res2.success, true)
  assert.deepEqual(plain(res2.data), {
    indicado_por_status: 'none_explicit',
    indicado_por: null,
  })
  assert.equal(updateCalls.length, 2)

  // none_explicit -> informed
  const res3 = await actions.updateVendaIndicatedBy(42, 7, 'Dr. Carlos')
  assert.equal(res3.success, true)
  assert.deepEqual(plain(res3.data), {
    indicado_por_status: 'informed',
    indicado_por: 'Dr. Carlos',
  })
  assert.equal(updateCalls.length, 3)
})

test('updateVendaIndicatedBy rejects invalid inputs, disabled feature, non-open sales, historical imports, access errors, and race condition', async () => {
  // Invalid IDs
  {
    const { actions } = loadVendasActions(makeBaseState())
    assert.equal((await actions.updateVendaIndicatedBy(0, 7, 'A')).success, false)
    assert.equal((await actions.updateVendaIndicatedBy(42, -1, 'A')).success, false)
  }

  // > 120 chars
  {
    const { actions, updateCalls } = loadVendasActions(makeBaseState())
    const tooLong = 'x'.repeat(121)
    const res = await actions.updateVendaIndicatedBy(42, 7, tooLong)
    assert.equal(res.success, false)
    assert.match(res.message, /120/)
    assert.equal(updateCalls.length, 0)
  }

  // Non-open statuses
  for (const status of ['Fechada', 'Cancelada', 'Devolvida']) {
    const state = makeBaseState()
    state.sale.status = status
    const { actions, updateCalls } = loadVendasActions(state)
    const res = await actions.updateVendaIndicatedBy(42, 7, 'Outro Nome')
    assert.equal(res.success, false)
    assert.match(res.message, /Em Aberto/)
    assert.equal(updateCalls.length, 0)
  }

  // Historical import
  {
    const state = makeBaseState()
    state.sale.is_historical_import = true
    const { actions, updateCalls } = loadVendasActions(state)
    const res = await actions.updateVendaIndicatedBy(42, 7, 'Outro Nome')
    assert.equal(res.success, false)
    assert.match(res.message, /histórica/)
    assert.equal(updateCalls.length, 0)
  }

  // Feature disabled
  {
    const state = makeBaseState({ featureEnabled: false })
    const { actions, updateCalls } = loadVendasActions(state)
    const res = await actions.updateVendaIndicatedBy(42, 7, 'Outro Nome')
    assert.equal(res.success, false)
    assert.match(res.message, /desativado/)
    assert.equal(updateCalls.length, 0)
  }

  // Access denied
  {
    const state = makeBaseState({ accessError: 'Registro fora da loja autorizada.' })
    const { actions, updateCalls } = loadVendasActions(state)
    const res = await actions.updateVendaIndicatedBy(42, 7, 'Outro Nome')
    assert.equal(res.success, false)
    assert.match(res.message, /fora da loja/)
    assert.equal(updateCalls.length, 0)
  }

  // Concurrent status change (update returns null)
  {
    const state = makeBaseState({ updateReturnsNull: true })
    const { actions } = loadVendasActions(state)
    const res = await actions.updateVendaIndicatedBy(42, 7, 'Outro Nome')
    assert.equal(res.success, false)
    assert.match(res.message, /não está mais Em Aberto/)
  }
})
