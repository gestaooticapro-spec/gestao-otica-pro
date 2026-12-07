import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const mig10 = read('supabase/migrations/20261207100000_tenant_feature_settings.sql')
const mig11 = read('supabase/migrations/20261207110000_sales_indicated_by_and_events.sql')
const atomicExpressMig = read('supabase/migrations/20261203150000_atomic_express_sale_payment.sql')

const TENANT_A = '10000000-0000-4000-8000-000000000001'
const TENANT_B = '20000000-0000-4000-8000-000000000002'
const ADMIN_A = '00000000-0000-4000-8000-000000000010'
const MANAGER_A_STORE2 = '00000000-0000-4000-8000-000000000011'
const OPERATOR_A_STORE1 = '00000000-0000-4000-8000-000000000012'
const MANAGER_B = '00000000-0000-4000-8000-000000000020'

async function setupDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table tenants (id uuid primary key, name text);
    create table stores (id bigint primary key, tenant_id uuid references tenants(id), name text, settings jsonb, cnpj text);
    create table profiles (id uuid primary key, tenant_id uuid, store_id bigint, role text);
    create table employees (id bigint primary key, store_id bigint, tenant_id uuid, full_name text, is_active boolean default true);
    create table customers (id bigint generated always as identity primary key, store_id bigint, tenant_id uuid, full_name text);
    create table products (id bigint primary key, store_id bigint, tenant_id uuid);
    create table vendas (
      id bigint generated always as identity primary key,
      tenant_id uuid not null,
      store_id bigint not null,
      customer_id bigint,
      employee_id bigint,
      created_by_user_id uuid,
      status text default 'Em Aberto',
      is_historical_import boolean default false,
      data_fechamento timestamptz,
      valor_total numeric(14,2) default 0,
      valor_desconto numeric(14,2) default 0,
      valor_final numeric(14,2) default 0,
      valor_restante numeric(14,2) default 0,
      created_at timestamptz default now()
    );
    create table venda_itens (
      id bigint generated always as identity primary key,
      tenant_id uuid,
      store_id bigint,
      venda_id bigint references vendas(id) on delete cascade,
      item_tipo text,
      descricao text not null,
      quantidade integer,
      valor_unitario numeric(14,2),
      valor_total_item numeric(14,2),
      product_id bigint
    );
    create table pagamentos (
      id bigint generated always as identity primary key,
      tenant_id uuid,
      store_id bigint,
      venda_id bigint references vendas(id) on delete cascade,
      customer_id bigint,
      employee_id bigint,
      created_by_user_id uuid,
      valor_pago numeric(14,2),
      forma_pagamento text,
      parcelas integer default 1,
      data_pagamento date,
      obs text,
      parcela_id bigint,
      receipt_operation_id bigint,
      created_at timestamptz default now()
    );
    create table financiamento_loja (
      id bigint generated always as identity primary key,
      tenant_id uuid,
      store_id bigint,
      venda_id bigint references vendas(id) on delete cascade,
      customer_id bigint,
      valor_total_financiado numeric(14,2) default 0
    );
    create table pix_sale_charges (
      id bigint generated always as identity primary key,
      tenant_id uuid, store_id bigint, venda_id bigint, status text, amount numeric(14,2)
    );
    create table pix_installment_charges (
      id bigint generated always as identity primary key,
      tenant_id uuid, store_id bigint, venda_id bigint, status text, amount numeric(14,2)
    );
    create table caixa_diario (
      id bigint generated always as identity primary key,
      tenant_id uuid, store_id bigint, status text, data_abertura timestamptz, data_fechamento timestamptz, saldo_final numeric(14,2)
    );

    insert into tenants values ('${TENANT_A}', 'Otica Alfa'), ('${TENANT_B}', 'Otica Beta');
    insert into stores (id, tenant_id, name) values (1, '${TENANT_A}', 'Loja 1'), (2, '${TENANT_A}', 'Loja 2'), (3, '${TENANT_B}', 'Loja Beta');
    insert into profiles values
      ('${ADMIN_A}', '${TENANT_A}', 1, 'admin'),
      ('${MANAGER_A_STORE2}', '${TENANT_A}', 2, 'manager'),
      ('${OPERATOR_A_STORE1}', '${TENANT_A}', 1, 'store_operator'),
      ('${MANAGER_B}', '${TENANT_B}', 3, 'manager');
    insert into employees values (1, 1, '${TENANT_A}', 'Alice Operadora', true), (2, 2, '${TENANT_A}', 'Bruno Gerente', true), (3, 3, '${TENANT_B}', 'Carlos Beta', true);
    insert into customers (store_id, tenant_id, full_name) values (1, '${TENANT_A}', 'Cliente Teste');
    insert into products values (7, 1, '${TENANT_A}');
  `)
  await db.exec(atomicExpressMig)
  await db.exec(mig10)
  await db.exec(mig11)
  return db
}

test('Tenant feature settings: defaults, atomic dependency, tenant isolation, and role checks', async () => {
  const db = await setupDb()
  try {
    // Default when no row exists -> both false
    const def = (await db.query('select get_tenant_feature_settings($1) res', [TENANT_A])).rows[0].res
    assert.equal(def.indicated_by_enabled, false)
    assert.equal(def.daily_closing_email_enabled, false)
    assert.equal(def.exists, false)

    // Store operator cannot change options
    await assert.rejects(
      db.query('select update_tenant_feature_settings($1, $2, true, false)', [TENANT_A, OPERATOR_A_STORE1]),
      /gerentes de loja ou administradores/i
    )

    // Manager from Tenant B cannot change Tenant A
    await assert.rejects(
      db.query('select update_tenant_feature_settings($1, $2, true, false)', [TENANT_A, MANAGER_B]),
      /sem acesso a esta empresa/i
    )

    // Enabling daily closing automatically enables indicated_by atomically
    const enabledBoth = (
      await db.query('select update_tenant_feature_settings($1, $2, null, true) res', [TENANT_A, MANAGER_A_STORE2])
    ).rows[0].res
    assert.equal(enabledBoth.daily_closing_email_enabled, true)
    assert.equal(enabledBoth.indicated_by_enabled, true)

    // Cannot turn off indicated_by while daily closing is active
    await assert.rejects(
      db.query('select update_tenant_feature_settings($1, $2, false, null)', [TENANT_A, MANAGER_A_STORE2]),
      /enquanto o Fechamento Diario estiver ativo/i
    )

    // Turning off daily closing preserves indicated_by as true
    const offClosing = (
      await db.query('select update_tenant_feature_settings($1, $2, null, false) res', [TENANT_A, ADMIN_A])
    ).rows[0].res
    assert.equal(offClosing.daily_closing_email_enabled, false)
    assert.equal(offClosing.indicated_by_enabled, true)

    // Now indicated_by can be disabled independently
    const offInd = (
      await db.query('select update_tenant_feature_settings($1, $2, false, null) res', [TENANT_A, ADMIN_A])
    ).rows[0].res
    assert.equal(offInd.indicated_by_enabled, false)

    // Tenant B remained untouched (isolated)
    const defB = (await db.query('select get_tenant_feature_settings($1) res', [TENANT_B])).rows[0].res
    assert.equal(defB.indicated_by_enabled, false)
    assert.equal(defB.daily_closing_email_enabled, false)
  } finally {
    await db.close()
  }
})

test('Indicado por insert trigger, pre-activation open sale continuity, and lifecycle events', async () => {
  const db = await setupDb()
  try {
    // 1. Pre-activation: open sale created with null indication & no indicated_by_enabled yet
    await db.query(`
      insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, status, valor_total, valor_final, valor_restante)
      values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'Em Aberto', 300, 300, 300)
    `)

    // Attempting to send indication when disabled fails
    await assert.rejects(
      db.query(`
        insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, indicado_por_status, indicado_por)
        values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'informed', 'Maria')
      `),
      /INDICATED_BY_DISABLED/
    )

    // 2. Activate indicated_by
    await db.query('select update_tenant_feature_settings($1, $2, true, false)', [TENANT_A, MANAGER_A_STORE2])

    // Old pre-activation open sale (id=1) can still be updated and closed without retroactive indication!
    await db.query(`update vendas set status = 'Fechada', data_fechamento = now(), valor_restante = 0 where id = 1`)
    const sale1 = (await db.query('select status, indicado_por_status, indicado_por from vendas where id = 1')).rows[0]
    assert.equal(sale1.status, 'Fechada')
    assert.equal(sale1.indicado_por_status, null)

    // New sale after activation requires indication status
    await assert.rejects(
      db.query(`
        insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, status, valor_total, valor_final)
        values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'Em Aberto', 200, 200)
      `),
      /INDICATED_BY_REQUIRED/
    )

    // Over-length > 120 chars rejected
    await assert.rejects(
      db.query(`
        insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, indicado_por_status, indicado_por)
        values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'informed', $1)
      `, ['X'.repeat(121)]),
      /INDICATED_BY_INVALID/
    )

    // Normalization collapses internal multiple whitespace on insert
    const inserted = (await db.query(`
      insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, status, indicado_por_status, indicado_por, valor_total, valor_final)
      values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'Fechada', 'informed', '   Dr.   Carlos   Silva  ', 500, 500)
      returning id, indicado_por, indicado_por_status
    `)).rows[0]
    assert.equal(inserted.indicado_por, 'Dr. Carlos Silva')

    // Reopen and reclose produce negative and positive lifecycle events linked by reverses_event_id
    await db.query('select reopen_sale_with_event($1, 1, $2, $3, $4, 1)', [inserted.id, TENANT_A, OPERATOR_A_STORE1, 'manual_reopen'])
    await db.query(`update vendas set status = 'Fechada', valor_final = 650 where id = $1`, [inserted.id])

    const evs = (
      await db.query('select event_type, signed_amount_cents, reverses_event_id from sale_lifecycle_events where venda_id = $1 order by id', [inserted.id])
    ).rows
    assert.deepEqual(
      evs.map((e) => [e.event_type, Number(e.signed_amount_cents)]),
      [
        ['opened', 50000],
        ['closed', 50000],
        ['reopened', -50000],
        ['reclosed', 65000],
      ]
    )
    assert.ok(evs[2].reverses_event_id)

    // Provisional Pix discard requires p_charge_id + CANCELLED charge + provisional origin
    await db.exec(`
      create table if not exists public.pix_sale_charges (
        id bigint generated by default as identity primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        venda_id bigint not null,
        status text not null
      );
    `)
    const nonProvisionalPixSale = (await db.query(`
      insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, status, indicado_por_status, valor_total, valor_final)
      values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'Em Aberto', 'none_explicit', 180, 180)
      returning id
    `)).rows[0]
    const nonProvChargeId = (await db.query(
      `insert into pix_sale_charges (tenant_id, store_id, venda_id, status) values ($1, 1, $2, 'CANCELLED') returning id`,
      [TENANT_A, nonProvisionalPixSale.id]
    )).rows[0].id
    await assert.rejects(
      db.query('select discard_express_pix_sale_atomic(1, $1, $2, $3, $4)', [TENANT_A, OPERATOR_A_STORE1, nonProvisionalPixSale.id, nonProvChargeId]),
      /Apenas vendas expressas Pix provisorias podem ser descartadas/i
    )

    const pixSale = (await db.query(`
      insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, status, indicado_por_status, valor_total, valor_final)
      values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'Em Aberto', 'none_explicit', 180, 180)
      returning id
    `)).rows[0]
    await db.query(
      `update sale_lifecycle_events set origin_context = 'express_pix' where venda_id = $1 and event_type = 'opened'`,
      [pixSale.id]
    )
    await assert.rejects(
      db.query('select discard_express_pix_sale_atomic(1, $1, $2, $3, null)', [TENANT_A, OPERATOR_A_STORE1, pixSale.id]),
      /cobranca Pix cancelada e obrigatorio/i
    )
    const pixChargeId = (await db.query(
      `insert into pix_sale_charges (tenant_id, store_id, venda_id, status) values ($1, 1, $2, 'CANCELLED') returning id`,
      [TENANT_A, pixSale.id]
    )).rows[0].id
    await db.query('select discard_express_pix_sale_atomic(1, $1, $2, $3, $4)', [TENANT_A, OPERATOR_A_STORE1, pixSale.id, pixChargeId])
    const pixEvs = (
      await db.query('select event_type, origin_context from sale_lifecycle_events where venda_id = $1 order by id', [pixSale.id])
    ).rows
    assert.deepEqual(
      pixEvs.map((e) => e.event_type),
      ['opened', 'provisional_pix_discarded']
    )

    // ACL check for internal helpers & triggers (Achado #15)
    const acl = (await db.query(`
      select
        has_function_privilege('anon', 'normalize_indicated_by_name(text)', 'EXECUTE') as anon_norm,
        has_function_privilege('authenticated', 'record_sale_close_event_internal(bigint, text, uuid, bigint, timestamptz)', 'EXECUTE') as auth_close
    `)).rows[0]
    assert.equal(acl.anon_norm, false)
    assert.equal(acl.auth_close, false)
  } finally {
    await db.close()
  }
})

test('Item 25 hardening: store.actions and settings.actions enforce session, role, and tenant_id', async () => {
  function compileTsModule(relPath, mocks) {
    const code = read(relPath)
    const transpiled = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText
    const req = createRequire(import.meta.url)
    const mod = { exports: {} }
    const sandbox = {
      module: mod,
      exports: mod.exports,
      console,
      Buffer,
      process,
      require: (id) => {
        if (id in mocks) return mocks[id]
        if (id.startsWith('@/') || id.startsWith('./') || id.startsWith('../')) return {}
        return req(id)
      },
    }
    runInNewContext(transpiled, sandbox, { filename: relPath })
    return mod.exports
  }

  let currentUser = { id: OPERATOR_A_STORE1 }
  let currentProfile = { role: 'store_operator', store_id: 1, tenant_id: TENANT_A }
  const fakeAdmin = {
    from: (table) => {
      let targetStoreId = 1
      const chain = {
        eq: (col, val) => {
          if (table === 'stores' && col === 'id') targetStoreId = Number(val)
          return chain
        },
        order: async () => ({ data: [], error: null }),
        single: async () =>
          table === 'stores' && targetStoreId === 99
            ? { data: { id: 99, tenant_id: TENANT_B, name: 'Store 99', settings: {} }, error: null }
            : { data: { id: 1, tenant_id: TENANT_A, name: 'Store 1', settings: { ai_suggestion_mode: 'hybrid' } }, error: null },
        maybeSingle: async () =>
          table === 'stores' && targetStoreId === 99
            ? { data: { id: 99, tenant_id: TENANT_B, name: 'Store 99', settings: {} }, error: null }
            : { data: { id: 1, tenant_id: TENANT_A, name: 'Store 1', settings: { ai_suggestion_mode: 'hybrid' } }, error: null },
        then: (resolve) => resolve({ data: [], error: null }),
      }
      return {
        select: () => chain,
        update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }),
      }
    },
    rpc: async (name) => {
      if (name === 'merge_store_settings_atomic') return { data: {}, error: null }
      return { data: null, error: null }
    },
  }

  const mocks = {
    'server-only': {},
    'next/cache': { revalidatePath: () => {} },
    '@/lib/supabase/server': { createClient: () => ({ auth: { getUser: async () => ({ data: { user: currentUser } }) } }) },
    '@/lib/supabase/admin': {
      createAdminClient: () => fakeAdmin,
      getProfileByAdmin: async () => currentProfile,
    },
    '@/lib/store-modules': {
      DEFAULT_STORE_SETTINGS: {},
      mergeStoreSettings: (a, b) => ({ ...(a || {}), ...(b || {}) }),
    },
    '@/lib/store-logo': { getStoreLogoPublicUrl: () => null },
    '@/lib/types/ai-config.types': {
      AI_SUGGESTION_CONFIG_DEFAULTS: {
        lab_preferences: [],
        store_profile: { investment_profile: 'equilibrado', tech_adoption: 'medio', aesthetic_priority: 'medio' },
        category_brand_preferences: {},
      },
      CLINICAL_CATEGORY_LABELS: {},
    },
    '@/lib/ai-suggestion-config': {
      sanitizeAiSuggestionConfig: (c) => c,
      syncLabPreferencesWithActiveCatalogs: (p) => p || [],
    },
  }

  const aiConfigInternal = compileTsModule('src/lib/server/store-ai-config.internal.ts', mocks)
  mocks['@/lib/server/store-ai-config.internal'] = aiConfigInternal
  const storeActions = compileTsModule('src/lib/actions/store.actions.ts', mocks)
  const settingsActions = compileTsModule('src/lib/actions/settings.actions.ts', mocks)

  // Unauthenticated caller cannot call getStoreProfile, updateStoreSettings, OR getAiSuggestionConfig
  currentUser = null
  assert.equal(await storeActions.getStoreProfile(1), null)
  const unauthUpdate = await storeActions.updateStoreSettings(1, {})
  assert.equal(unauthUpdate.success, false)
  await assert.rejects(() => storeActions.getAiSuggestionConfig(1), /Acesso negado/i)

  // Dedicated server-only helper still serves authenticated Torre device routes
  const internalCfg = await aiConfigInternal.loadStoreAiSuggestionConfigInternal(1)
  assert.equal(internalCfg.store_profile.investment_profile, 'equilibrado')

  // Store operator denied updateStoreSettings & settingsActions.updateStoreSettings & cross-tenant getStoreProfile
  currentUser = { id: OPERATOR_A_STORE1 }
  assert.equal(await storeActions.getStoreProfile(99), null)
  assert.equal((await storeActions.getAiSuggestionConfig(1)).store_profile.investment_profile, 'equilibrado')
  await assert.rejects(() => storeActions.getAiSuggestionConfig(99), /Acesso negado/i)
  const opDenied = await storeActions.updateStoreSettings(1, {})
  assert.equal(opDenied.success, false)
  const settingsDenied = await settingsActions.updateStoreSettings({ storeId: 99, settings: {} })
  assert.equal(settingsDenied.success, false)

  // Cross-tenant manager denied on store 99
  currentProfile = { role: 'manager', store_id: 1, tenant_id: TENANT_A }
  const crossTenantDenied = await storeActions.updateStoreSettings(99, {})
  assert.equal(crossTenantDenied.success, false)
})

test('Achado #9: merge_store_settings_service_atomic preserves concurrent settings keys and enforces service_role ACL', async () => {
  const db = await setupDb()
  try {
    await db.query(
      `update stores set settings = '{"ai_suggestion_mode": "hybrid", "company_theme": "dark"}'::jsonb where id = 1`
    )
    const merged = (
      await db.query(
        `select merge_store_settings_service_atomic(1, '{"ai_suggestion_config": {"lab_preferences": ["Essilor"]}}'::jsonb) res`
      )
    ).rows[0].res
    assert.equal(merged.ai_suggestion_mode, 'hybrid')
    assert.equal(merged.company_theme, 'dark')
    assert.deepEqual(merged.ai_suggestion_config, { lab_preferences: ['Essilor'] })

    const acl = (
      await db.query(`
        select
          has_function_privilege('anon', 'merge_store_settings_service_atomic(bigint, jsonb)', 'EXECUTE') as anon_exec,
          has_function_privilege('authenticated', 'merge_store_settings_service_atomic(bigint, jsonb)', 'EXECUTE') as auth_exec,
          has_function_privilege('service_role', 'merge_store_settings_service_atomic(bigint, jsonb)', 'EXECUTE') as svc_exec
      `)
    ).rows[0]
    assert.equal(acl.anon_exec, false)
    assert.equal(acl.auth_exec, false)
    assert.equal(acl.svc_exec, true)
  } finally {
    await db.close()
  }
})

test('Achado #11 (re-auditoria): record_sale_close_event_internal congela items_summary em closed e reclosed distintos', async () => {
  const db = await setupDb()
  try {
    await db.query('select update_tenant_feature_settings($1, $2, true, false)', [TENANT_A, MANAGER_A_STORE2])
    const sale = (await db.query(`
      insert into vendas (tenant_id, store_id, customer_id, employee_id, created_by_user_id, status, indicado_por_status, valor_total, valor_final)
      values ('${TENANT_A}', 1, 1, 1, '${OPERATOR_A_STORE1}', 'Em Aberto', 'none_explicit', 300, 300)
      returning id
    `)).rows[0]
    await db.query(`
      insert into venda_itens (tenant_id, store_id, venda_id, item_tipo, descricao, quantidade, valor_unitario, valor_total_item)
      values ('${TENANT_A}', 1, $1, 'Lente', 'Lente Antiga', 1, 300, 300)
    `, [sale.id])

    await db.query(`update vendas set status = 'Fechada' where id = $1`, [sale.id])
    await db.query('select reopen_sale_with_event($1, 1, $2, $3, $4, 1)', [sale.id, TENANT_A, OPERATOR_A_STORE1, 'manual_reopen'])
    await db.query(`update venda_itens set descricao = 'Lente Nova' where venda_id = $1`, [sale.id])
    await db.query(`update vendas set status = 'Fechada', valor_final = 350 where id = $1`, [sale.id])

    const closeEvs = (await db.query(`
      select event_type, metadata
      from sale_lifecycle_events
      where venda_id = $1 and event_type in ('closed', 'reclosed')
      order by id asc
    `, [sale.id])).rows

    assert.equal(closeEvs.length, 2)
    assert.equal(closeEvs[0].event_type, 'closed')
    assert.equal(closeEvs[0].metadata.items_summary, '1x Lente Antiga')
    assert.equal(Object.prototype.hasOwnProperty.call(closeEvs[0].metadata, 'installments_summary'), true)
    assert.equal(closeEvs[0].metadata.installments_summary, null)
    assert.equal(closeEvs[1].event_type, 'reclosed')
    assert.equal(closeEvs[1].metadata.items_summary, '1x Lente Nova')
    assert.equal(Object.prototype.hasOwnProperty.call(closeEvs[1].metadata, 'installments_summary'), true)
    assert.equal(closeEvs[1].metadata.installments_summary, null)
  } finally {
    await db.close()
  }
})
