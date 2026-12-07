import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import test from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('contratos web v1 autenticam o token do equipamento e limitam o acesso por loja', async () => {
  const [access, customers, evaluations, context, sessions, commands, measurements, heatmaps, operationalCatalog, operationalCatalogLoader, recommendations, configuration, measurementMigration] = await Promise.all([
    read('src/app/api/tower/v1/web/access/route.ts'),
    read('src/app/api/tower/v1/web/customers/route.ts'),
    read('src/app/api/tower/v1/web/evaluations/route.ts'),
    read('src/app/api/tower/v1/web/session-context/route.ts'),
    read('src/app/api/tower/v1/web/sessions/route.ts'),
    read('src/app/api/tower/v1/web/sessions/commands/route.ts'),
    read('src/app/api/tower/v1/web/measurements/route.ts'),
    read('src/app/api/tower/v1/web/heatmaps/commands/route.ts'),
    read('src/app/api/tower/v1/web/operational-catalog/route.ts'),
    read('src/lib/server/tower-operational-catalog.ts'),
    read('src/app/api/tower/v1/web/recommendations/route.ts'),
    read('src/app/api/tower/v1/web/configuration/route.ts'),
    read('supabase/migrations/20260722100000_tower_web_measurements.sql'),
  ])

  for (const source of [access, customers, evaluations, context, sessions, commands, measurements, heatmaps, operationalCatalog, recommendations, configuration]) {
    assert.match(source, /Bearer /)
    assert.match(source, /authenticateTowerDeviceWebSessionToken/)
    assert.match(source, /parsed\.data\.storeId/)
  }

  assert.match(customers, /\.eq\('store_id', parsed\.data\.storeId\)/)
  assert.match(customers, /export async function POST/)
  assert.match(customers, /\.eq\('tenant_id', auth\.tenantId\)/)
  assert.match(customers, /Cliente ja estava cadastrado/)
  assert.match(evaluations, /pre_sale_analysis_enabled/)
  assert.match(evaluations, /\.eq\('tenant_id', auth\.tenantId\)/)
  assert.match(evaluations, /\.eq\('evaluated_customer_id', customer\.id\)/)
  assert.match(evaluations, /\.is\('exported_venda_id', null\)/)
  assert.match(context, /\.eq\('store_id', parsed\.data\.storeId\)/)
  assert.match(sessions, /tenant_id: auth\.tenantId/)
  assert.match(commands, /evaluation\.tenant_id !== auth\.tenantId/)
  assert.match(commands, /session\.status !== 'active'/)
  assert.match(commands, /tower_heatmap_sessions/)
  assert.match(access, /deviceId: auth\.deviceId/)
  assert.match(access, /data:\s*\{\s*ok: true as const/)
  assert.match(measurements, /save_tower_web_measurement/)
  assert.match(measurements, /p_result_id: parsed\.data\.operationId/)
  assert.match(heatmaps, /command: z\.literal\('get-or-create-tower-session'\)/)
  assert.match(heatmaps, /command: z\.literal\('get-completed-result'\)/)
  assert.match(heatmaps, /\.eq\('tenant_id', auth\.tenantId\)/)
  assert.match(heatmaps, /Esta sessao ja foi concluida com outro resultado/)
  assert.doesNotMatch(heatmaps, /O mapa visual ainda nao foi associado a cliente e avaliacao/)
  assert.match(heatmaps, /recommended_items/)
  assert.match(recommendations, /recommended_items: result\.recommendations/)
  assert.match(context, /data: \{ session, customer, evaluation \}/)
  assert.match(context, /receita_longe_od_esferico/)
  assert.match(context, /createAdminClient\(\{ noStore: true \}\)/)
  assert.doesNotMatch(
    commands,
    /prescription_snapshot: parsed\.data\.prescription, current_experience: 'thickness'/,
  )
  assert.match(operationalCatalog, /RESOURCE_NAMES = new Set\(\['catalog', 'geometries', 'frames'\]\)/)
  assert.match(operationalCatalogLoader, /\.from\('global_catalog_versions'\)/)
  assert.doesNotMatch(operationalCatalogLoader, /tenant_catalog_activations/)
  assert.match(operationalCatalogLoader, /global_lens_geometry/)
  assert.match(operationalCatalogLoader, /global_visagismo_frame_templates/)
  assert.match(recommendations, /Catalogo nao esta ativo para esta loja/)
  assert.match(recommendations, /\.eq\('tenant_id', tenantId\)/)
  assert.match(recommendations, /\.eq\('store_id', storeId\)/)
  assert.match(recommendations, /tower_heatmap_sessions/)
  assert.match(configuration, /readTowerRemoteConfig\(parsed\.data\.storeId, auth\.tenantId\)/)
  assert.match(configuration, /Cache-Control.*no-store/)
  assert.match(measurementMigration, /FOR UPDATE/)
  assert.match(measurementMigration, /existing_result\.id/)
  assert.match(measurementMigration, /REVOKE ALL ON FUNCTION public\.save_tower_web_measurement/)
})

test('gateway de IA autentica equipamento, valida payload e limita consumo por dispositivo', async () => {
  const [route, rateLimit, narratives] = await Promise.all([
    read('src/app/api/tower/v1/web/ai/route.ts'),
    read('src/lib/server/tower-activation-rate-limit.ts'),
    read('src/lib/actions/gemini-narratives.actions.ts'),
  ])

  assert.match(route, /MAX_BODY_BYTES = 4_000_000/)
  assert.match(route, /Bearer /)
  assert.match(route, /authenticateTowerDeviceWebSessionToken/)
  assert.match(route, /parsed\.data\.storeId/)
  assert.match(route, /consumeTowerAuthenticatedRateLimit/)
  assert.match(route, /'locate-measurement-points'/)
  assert.match(route, /'generate-lens-sales-assist'/)
  assert.match(route, /'interpret-lens-observation'/)
  assert.match(route, /comparison: GenericObjectSchema\.optional\(\)/)
  assert.match(route, /'generate-visagismo-narrative'/)
  assert.match(route, /export const maxDuration = 120/)
  assert.match(route, /narrativa de visagismo.*validada.*esgotada/)
  assert.match(route, /Retry-After/)
  assert.match(route, /Cache-Control.*no-store/)
  assert.match(rateLimit, /createHash\('sha256'\)\.update\(`\$\{deviceId\}:\$\{operation\}`/)
  assert.match(rateLimit, /tower-ai:\$\{operation\}/)
  assert.match(narratives, /reinforceExplicitObservationFeatures/)
  assert.match(narratives, /structuredComparison/)
  assert.match(narratives, /A IA nao altera a ordem, nao ranqueia novamente/)
  assert.match(narratives, /preferencia_lab, preferencia_marca/)
})

test('sync do dispositivo aceita todo o atendimento offline e a configuracao instala dados operacionais', async () => {
  const [sync, configuration, operationalCatalogLoader] = await Promise.all([
    read('src/app/api/tower/device/sync/route.ts'),
    read('src/app/api/tower/device/configuration/route.ts'),
    read('src/lib/server/tower-operational-catalog.ts'),
  ])

  assert.match(sync, /eventType: z\.literal\('tower_heatmap\.upsert'\)/)
  assert.match(sync, /eventType: z\.literal\('tower_evaluation\.upsert'\)/)
  assert.match(sync, /remoteCustomerId: z\.number\(\)\.int\(\)\.positive\(\)\.nullable\(\)\.optional\(\)/)
  assert.match(sync, /createdAt: z\.string\(\)\.datetime\(\{ offset: true \}\)/)
  assert.match(sync, /function isPermanentEventFailure/)
  assert.match(sync, /SyncBatchEnvelopeSchema/)
  assert.match(sync, /SyncEventSchema\.safeParse\(rawEvent\)/)
  assert.match(sync, /failureCode: 'TOWER_SYNC_EVENT_INVALID'/)
  assert.match(sync, /function publicFailureCode/)
  assert.match(sync, /TOWER_SYNC_REQUIRED_FIELD_MISSING/)
  assert.match(sync, /TOWER_SYNC_SERVER_SCHEMA_OUTDATED/)
  assert.match(sync, /genericDomainCode/)
  assert.match(sync, /TOWER_SYNC_\[A-Z_\]\+/)
  assert.match(sync, /function isPermanentFailureCode/)
  assert.match(sync, /permanentFailure: isPermanentEventFailure\(error\.message\)/)
  assert.match(sync, /localEvaluationId: z\.string\(\)\.uuid\(\)\.nullable\(\)\.optional\(\)/)
  assert.match(sync, /apply_tower_device_sync_event_with_queue/)
  assert.match(sync, /remoteEvaluationId/)
  assert.match(configuration, /loadRecommendationCatalogMulti/)
  assert.match(configuration, /loadStoreCustomers/)
  assert.match(configuration, /availableCatalogs/)
  assert.match(configuration, /export const revalidate = 0/)
  assert.match(configuration, /export const fetchCache = 'force-no-store'/)
  assert.match(configuration, /createAdminClient\(\{ noStore: true \}\)/)
  assert.match(configuration, /\.from\('global_catalog_versions'\)/)
  assert.match(configuration, /\.eq\('status', 'published'\)/)
  assert.match(configuration, /visagismoFrames,/)
  assert.match(configuration, /visagismoFrames = loadedFrames/)
  assert.match(configuration, /loadTowerOperationalFrames\(admin\)/)
  assert.doesNotMatch(configuration, /tenant_catalog_activations/)
  assert.doesNotMatch(configuration, /MeasurementGabarito/)
  assert.match(configuration, /const installedIds = selectedByTower \?\? \[\]/)
  assert.doesNotMatch(
    configuration,
    /const installedIds = selectedByTower \?\? catalogs\.map/,
  )
  assert.match(configuration, /loadTowerOperationalCatalog\(admin, storeId, installedIds\)/)
  assert.match(operationalCatalogLoader, /!selectedVersionIds\.length/)
  assert.match(operationalCatalogLoader, /selectedFamilyNames\.length === 0/)
  assert.match(operationalCatalogLoader, /\.in\('id', selectedVersionIds\)/)
  assert.match(operationalCatalogLoader, /\.eq\('status', 'published'\)/)
  assert.match(configuration, /operationalCatalog/)
  assert.match(configuration, /loadStoreCustomers\(admin, authentication\.device\.tenantId, storeId\)/)
  assert.match(configuration, /\.eq\('tenant_id', tenantId\)/)
  assert.match(configuration, /select\('id,full_name,fone_movel,created_at'\)/)
  assert.doesNotMatch(configuration, /fone_movel,updated_at/)
})

test('recuperacao de PIN autentica o dispositivo e consome codigo de uso unico', async () => {
  const route = await read('src/app/api/tower/device/admin-pin/recovery/route.ts')
  const contract = await read('src/lib/tower/admin-pin-recovery-contract.ts')
  assert.match(route, /authenticateTowerDevice/)
  assert.match(route, /consume_tower_admin_pin_recovery/)
  assert.match(route, /authentication\.device\.storeId/)
  assert.match(route, /hashTowerAdminPin/)
  assert.match(contract, /MBTOWER-PIN:1:/)
  assert.match(contract, /normalizeTowerPinRecoveryCode/)
})

test('publicacao de relatorio usa dispositivo, escopo, hash e expiracao sem alterar o sync', async () => {
  const [prepare, upload, finalize, publicRoute, publicPage, share, lensSimulation] = await Promise.all([
    read('src/app/api/tower/device/customer-reports/route.ts'),
    read('src/app/api/tower/device/customer-reports/[reportId]/assets/[assetId]/route.ts'),
    read('src/app/api/tower/device/customer-reports/[reportId]/finalize/route.ts'),
    read('src/app/api/public/tower-reports/[token]/route.ts'),
    read('src/app/relatorio/[token]/page.tsx'),
    read('src/lib/server/tower-customer-report-share.ts'),
    read('src/components/tower/TowerReportLensSimulation.tsx'),
  ])

  for (const route of [prepare, upload, finalize]) assert.match(route, /authenticateTowerDevice/)
  assert.match(prepare, /\.eq\('tenant_id', device\.tenantId\)/)
  assert.match(prepare, /\.eq\('store_id', device\.storeId\)/)
  assert.match(prepare, /snapshotHash/)
  assert.match(prepare, /audience: z\.literal\('customer'\)/)
  assert.doesNotMatch(prepare, /retailer_export/)
  assert.match(prepare, /snapshotSession/)
  assert.match(prepare, /A sessao do snapshot nao confere/)
  assert.match(prepare, /O cliente do snapshot nao confere/)
  for (const kind of ['visagismo_analysis', 'visagismo_final', 'measurement_front_annotated', 'measurement_profile_annotated', 'heatmap']) {
    assert.match(prepare, new RegExp(kind))
  }
  assert.match(upload, /MAX_ASSET_BYTES = 4 \* 1024 \* 1024/)
  assert.match(upload, /bytes\.length < 1 \|\| bytes\.length > MAX_ASSET_BYTES/)
  assert.doesNotMatch(upload, /request\.headers\.get\('content-length'\)/)
  assert.match(upload, /createHash\('sha256'\)/)
  assert.match(upload, /source_device_id/)
  assert.match(finalize, /TOWER_CUSTOMER_REPORT_TTL_SECONDS/)
  assert.match(finalize, /Ainda existem imagens pendentes/)
  assert.match(share, /createHmac\('sha256'/)
  assert.match(share, /TOWER_CUSTOMER_REPORT_SIGNED_ASSET_SECONDS = 5 \* 60/)
  assert.match(share, /status: 'expired'/)
  assert.match(publicRoute, /Cache-Control.*private, no-store/)
  assert.match(publicPage, /robots: \{ index: false, follow: false, nocache: true \}/)
  assert.doesNotMatch(publicPage, /JSON\.stringify/)
  assert.match(publicPage, /lensGeometry/)
  assert.match(publicPage, /displayFrontSag/)
  assert.match(publicPage, /savedRotation=/)
  assert.match(publicPage, /assetCaption/)
  assert.match(lensSimulation, /LensPhysicalView/)
  assert.match(lensSimulation, /fitToViewport/)
  assert.match(lensSimulation, /view="edge"/)
  assert.doesNotMatch(lensSimulation, /sampleCount/)
})

test('limpeza de relatorios usa cron autenticado e so neutraliza depois de remover o storage', async () => {
  const [route, share, vercel] = await Promise.all([
    read('src/app/api/internal/tower-report-cleanup/route.ts'),
    read('src/lib/server/tower-customer-report-share.ts'),
    read('vercel.json'),
  ])

  assert.match(route, /process\.env\.CRON_SECRET/)
  assert.match(route, /timingSafeEqual/)
  assert.match(route, /cleanupExpiredTowerCustomerReports/)
  assert.match(share, /status', \['published', 'expired'\]/)
  assert.match(share, /status', 'preparing'/)
  assert.match(share, /\.remove\(storagePaths\)/)
  assert.match(share, /const expiredSnapshot = \{ expired: true \}/)
  assert.ok(share.indexOf('.remove(storagePaths)') < share.indexOf('snapshot: expiredSnapshot'))
  assert.match(vercel, /\/api\/internal\/tower-report-cleanup/)
  assert.match(vercel, /15 5 \* \* \*/)
})

test('rotas reais bloqueiam publicação legada e relatório obsoleto após troca de titular', async () => {
  const require = createRequire(import.meta.url)
  const device = {
    id: '22222222-2222-4222-8222-222222222221',
    tenantId: '11111111-1111-4111-8111-111111111111',
    storeId: 7,
  }
  const sessionId = '33333333-3333-4333-8333-a33333333331'
  const localCustomerId = '44444444-4444-4444-8444-a44444444441'
  const reportId = '55555555-5555-4555-8555-555555555551'
  const readyReport = {
    id: reportId, status: 'preparing', tower_session_id: sessionId, customer_id: 10,
    tenant_id: device.tenantId, store_id: device.storeId, source_device_id: device.id,
    asset_manifest: [], created_at: '2026-12-05T12:00:00Z',
  }
  const legacyClaim = {
    id: sessionId, status: 'downloaded', customer_id: 10,
    tenant_id: device.tenantId, store_id: device.storeId, downloaded_by_device_id: device.id,
    claimed_local_customer_id: null, claimed_updated_at: null,
  }
  const verifiedClaim = {
    ...legacyClaim,
    claimed_local_customer_id: localCustomerId,
    claimed_updated_at: '2026-12-05T12:00:00.123456Z',
  }
  const bytes = Uint8Array.of(1, 2, 3)
  const image = {
    id: '66666666-6666-4666-8666-666666666661', kind: 'measurement_front', mimeType: 'image/jpeg',
    contentHash: createHash('sha256').update(bytes).digest('hex'), byteSize: bytes.length,
    capturedAt: '2026-12-05T12:00:00Z',
  }
  let asset = null
  let claim = legacyClaim
  let sessionCustomer = 10
  let transferBeforeUpdate = false
  const storedPaths = new Set()
  const attempts = new Map()
  let beforeRemoval
  let changeAtConfirmation = false
  let loseConfirmationResponse = false
  let storageWrites = 0
  let changeDuringUpload = false
  let storageRemovals = 0
  let report = null
  let claimLookupFails = false
  let publications = 0
  let retentionReports
  const admin = {
    rpc: async (name, args) => {
      if (name === 'list_abandoned_tower_report_uploads') {
        return { data: [...storedPaths]
          .filter(path => path !== asset?.storage_path && ![...attempts.values()].includes(path))
          .map(storage_path => ({ storage_path })) }
      }
      if (name !== 'confirm_tower_report_upload') return { data: 'acked' }
      if (changeAtConfirmation) sessionCustomer = 20
      const path = attempts.get(args.p_attempt_id)
      attempts.delete(args.p_attempt_id)
      if (sessionCustomer !== report.customer_id) return { data: 'stale' }
      if (asset.status === 'uploaded') return { data: 'superseded' }
      assert.ok(storedPaths.has(path))
      asset = { ...asset, status: 'uploaded', storage_path: path }
      if (loseConfirmationResponse) return { error: new Error('response lost after commit') }
      return { data: 'confirmed' }
    },
    storage: { from: () => ({
      upload: async (path, _bytes, { upsert }) => {
        assert.equal(upsert, false)
        assert.equal(storedPaths.has(path), false)
        storedPaths.add(path)
        storageWrites += 1
        if (changeDuringUpload) sessionCustomer = 20
        return {}
      },
      remove: async paths => {
        try { await beforeRemoval?.() } catch (error) { return { error } }
        paths.forEach(path => storedPaths.delete(path))
        storageRemovals += 1
        return {}
      },
      createSignedUrl: async path => ({ data: storedPaths.has(path) ? { signedUrl: 'http://storage.example.test/fixture' } : null }),
    }) },
    from(table) {
      if (retentionReports && table === 'tower_customer_report_shares') {
        const buildQuery = () => {
          const filters = []
          let update
          let limit = Infinity
          let orderKey
          const query = {
            select() { return query },
            eq(key, value) { filters.push(row => row[key] === value); return query },
            in(key, values) { filters.push(row => values.includes(row[key])); return query },
            neq(key, value) { filters.push(row => JSON.stringify(row[key]) !== value); return query },
            lte(key, value) { filters.push(row => row[key] !== null && row[key] <= value); return query },
            order(key) { orderKey ??= key; return query },
            limit(value) { limit = value; return query },
            update(value) { update = value; return query },
            maybeSingle() {
              const row = retentionReports.find(row => filters.every(matches => matches(row)))
              if (row && update) Object.assign(row, update)
              return { data: row ?? null }
            },
            then(resolve) {
              const rows = retentionReports.filter(row => filters.every(matches => matches(row)))
              if (orderKey) rows.sort((left, right) => left[orderKey].localeCompare(right[orderKey]))
              return Promise.resolve({ data: rows.slice(0, limit) }).then(resolve)
            },
          }
          return query
        }
        return {
          select: () => buildQuery().select(),
          update: value => buildQuery().update(value),
        }
      }
      const filters = []
      let update
      const query = {
        select() { return query },
        order() { return query },
        upsert([value]) { asset = { ...value, id: image.id }; return {} },
        eq(key, value) { filters.push([key, value]); return query },
        in(key, values) {
          if (table === 'tower_pre_attendances') assert.ok(values.includes(sessionId) && key === 'id')
          return query
        },
        lte() { return query },
        neq() { return query },
        limit() { return query },
        delete() {
          assert.equal(table, 'tower_customer_report_assets')
          return { eq(key, value) { if (asset?.[key] === value) asset = null; return {} } }
        },
        not(key, operator, value) { assert.deepEqual([key, operator, value], ['claimed_updated_at', 'is', null]); return query },
        maybeSingle() {
          if (table === 'tower_pre_attendances' && claimLookupFails) return { data: null, error: new Error('Unavailable') }
          const rows = {
            tower_sessions: { id: sessionId, status: 'active', customer_id: sessionCustomer, tenant_id: device.tenantId, store_id: device.storeId },
            tower_pre_attendances: claim,
            tower_customer_report_shares: report,
            tower_customer_report_assets: asset,
          }
          const row = rows[table]
          if (!row || !filters.every(([key, value]) => row[key] === value)) return { data: null }
          if (update) {
            if (transferBeforeUpdate) sessionCustomer = 20
            if (update.status === 'published' && report.customer_id !== sessionCustomer) {
              return { error: { message: 'TOWER_REPORT_STALE_CUSTOMER' } }
            }
            report = { ...report, ...update }
            if (update.status === 'published') publications += 1
          }
          return { data: row }
        },
        insert(value) {
          if (table === 'tower_report_upload_attempts') attempts.set(value.id, value.storage_path)
          else report = { ...value, created_at: readyReport.created_at }
          return {}
        },
        update(value) { update = value; return query },
        then(resolve) {
          if (table === 'tower_pre_attendances') {
            const present = claim?.claimed_updated_at && filters.every(([key, value]) => claim[key] === value)
            return Promise.resolve({ data: present ? [claim] : [] }).then(resolve)
          }
          if (table === 'tower_customer_report_shares') return Promise.resolve({ data: [] }).then(resolve)
          assert.equal(table, 'tower_customer_report_assets')
          const matchingAsset = asset && filters.every(([key, value]) => asset[key] === value)
          if (matchingAsset && update) asset = { ...asset, ...update }
          return Promise.resolve({ data: matchingAsset ? [asset] : [] }).then(resolve)
        },
      }
      return query
    }
  }
  const load = async (file, extra = {}) => {
    const source = await read(file)
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
    const exports = {}
    const dependencies = {
      'server-only': {},
      'next/server': { NextResponse: Response },
      '@/lib/supabase/admin': { createAdminClient: () => admin },
      '@/lib/server/tower-device-auth': { authenticateTowerDevice: async () => ({ status: 'authenticated', device }) },
      ...extra,
    }
    runInNewContext(outputText, {
      exports, Buffer, URL,
      process: { env: { TOWER_CUSTOMER_REPORT_SECRET: 'fixture-only-secret-'.repeat(3) } },
      require: id => dependencies[id] ?? require(id),
    }, { filename: file })
    return exports
  }

  const share = await load('src/lib/server/tower-customer-report-share.ts')
  const dependencies = { '@/lib/server/tower-customer-report-share': share }
  const prepare = (await load('src/app/api/tower/device/customer-reports/route.ts', dependencies)).POST
  const finalize = (await load('src/app/api/tower/device/customer-reports/[reportId]/finalize/route.ts', dependencies)).POST
  const upload = (await load('src/app/api/tower/device/customer-reports/[reportId]/assets/[assetId]/route.ts', dependencies)).PUT
  const request = {
    json: async () => ({
      reportId, sessionId, audience: 'customer', sourceReportId: reportId, sourceReportVersion: 1,
      selectedSections: ['customer'], snapshot: { session: { id: sessionId }, customer: { id: 10 } }, assets: [image],
    }),
    nextUrl: new URL('http://report.example.test'),
    arrayBuffer: async () => bytes.buffer,
    headers: new Headers({ 'content-type': image.mimeType }),
  }
  const context = { params: Promise.resolve({ reportId, assetId: image.id }) }

  const contract = await load('src/lib/tower/pre-attendance-contract.ts')
  const ack = (await load('src/app/api/tower/device/queued-attendances/ack/route.ts', {
    '@/lib/tower/pre-attendance-contract': contract,
  })).POST
  const ackRequest = { json: async () => ({ items: [{ sessionId, localCustomerId, expectedUpdatedAt: verifiedClaim.claimed_updated_at }] }) }
  const legacyAck = await (await ack(ackRequest)).json()
  assert.deepEqual(legacyAck.results, [{ sessionId, status: 'acked' }])
  claim = verifiedClaim
  const verifiedAck = await (await ack(ackRequest)).json()
  assert.deepEqual(verifiedAck.results, [{ sessionId, status: 'acked', claimVerified: true }])
  const upperCaseAck = await (await ack({ json: async () => ({ items: [{
    sessionId: sessionId.toUpperCase(), localCustomerId: localCustomerId.toUpperCase(),
    expectedUpdatedAt: verifiedClaim.claimed_updated_at,
  }] }) })).json()
  assert.deepEqual(upperCaseAck.results, [{ sessionId: sessionId.toUpperCase(), status: 'acked', claimVerified: true }])
  claim = legacyClaim

  assert.equal((await prepare(request)).status, 409)
  assert.equal(report, null)
  report = { ...readyReport }
  assert.equal((await upload(request, context)).status, 409)
  assert.equal((await finalize(request, context)).status, 409)
  assert.equal(report.status, 'preparing')
  assert.equal(publications, 0)
  claimLookupFails = true
  assert.equal((await finalize(request, context)).status, 503)
  claimLookupFails = false
  claim = { ...verifiedClaim, downloaded_by_device_id: localCustomerId }
  assert.equal((await finalize(request, context)).status, 409)

  for (const validClaim of [verifiedClaim, null]) {
    report = null
    asset = null
    claim = validClaim
    assert.equal((await prepare(request)).status, 201)
    sessionCustomer = 20
    assert.equal((await upload(request, context)).status, 409)
    assert.equal((await finalize(request, context)).status, 409)
    assert.equal(storageWrites, 0)
    assert.equal(report.status, 'preparing')
    sessionCustomer = 10
  }

  let pauseRemoval
  const removalPaused = new Promise(resolve => { pauseRemoval = resolve })
  let resumeRemoval
  const removalCanContinue = new Promise(resolve => { resumeRemoval = resolve })
  beforeRemoval = async () => { pauseRemoval(); await removalCanContinue }
  changeDuringUpload = true
  const firstUpload = upload(request, context)
  await removalPaused
  assert.equal(asset.status, 'expected')
  sessionCustomer = 10
  changeDuringUpload = false
  const secondUpload = await upload(request, context)
  resumeRemoval()
  assert.equal(secondUpload.status, 200)
  assert.equal((await firstUpload).status, 409)
  assert.equal(storageRemovals, 1)
  assert.equal(storedPaths.size, 1)
  assert.ok(storedPaths.has(asset.storage_path))
  beforeRemoval = undefined
  transferBeforeUpdate = true
  assert.equal((await finalize(request, context)).status, 409)
  assert.equal(report.status, 'preparing')
  assert.equal(publications, 0)
  transferBeforeUpdate = false
  sessionCustomer = 10

  for (const validClaim of [verifiedClaim, null]) {
    report = null
    claim = validClaim
    assert.equal((await prepare(request)).status, 201)
    assert.equal((await upload(request, context)).status, 200)
    const response = await finalize(request, context)
    assert.equal(response.status, 200)
    const { data } = await response.json()
    assert.match(data.url, /^http:\/\/report\.example\.test\/relatorio\//)
    assert.equal(report.status, 'published')
    const token = new URL(data.url).pathname.split('/').at(-1)
    assert.ok(await share.loadPublicTowerCustomerReport(token))
    sessionCustomer = 20
    assert.equal(await share.loadPublicTowerCustomerReport(token), null)
    sessionCustomer = 10
  }
  assert.equal(publications, 2)
  report = null
  claim = null
  assert.equal((await prepare(request)).status, 201)
  storedPaths.clear()
  changeAtConfirmation = true
  beforeRemoval = async () => { throw new Error('Storage unavailable') }
  assert.equal((await upload(request, context)).status, 409)
  assert.equal(asset.status, 'expected')
  assert.equal(storedPaths.size, 1)
  assert.equal((await share.cleanupExpiredTowerCustomerReports()).failed, 1)
  assert.equal(storedPaths.size, 1)
  beforeRemoval = undefined
  assert.equal((await share.cleanupExpiredTowerCustomerReports()).removedAssets, 1)
  assert.equal(storedPaths.size, 0)
  changeAtConfirmation = false
  sessionCustomer = 10

  loseConfirmationResponse = true
  assert.equal((await upload(request, context)).status, 503)
  assert.ok(storedPaths.has(asset.storage_path))
  loseConfirmationResponse = false
  assert.equal((await upload(request, context)).status, 200)

  // O ACK identifica a origem da fila. O titular válido é o da sessão atual.
  claim = verifiedClaim
  sessionCustomer = 20
  report = null
  asset = null
  const transferredRequest = {
    ...request,
    json: async () => ({
      reportId, sessionId, audience: 'customer', sourceReportId: reportId, sourceReportVersion: 1,
      selectedSections: ['customer'], snapshot: { session: { id: sessionId }, customer: { id: 20 } }, assets: [image],
    }),
  }
  assert.equal((await prepare(transferredRequest)).status, 201)
  assert.equal((await upload(transferredRequest, context)).status, 200)
  assert.equal((await finalize(transferredRequest, context)).status, 200)
  assert.equal(report.customer_id, 20)

  const now = new Date('2026-12-15T12:00:00Z')
  const alreadyCleaned = {
    id: localCustomerId, status: 'expired', expires_at: '2026-12-02T12:00:00.000Z', snapshot: { expired: true },
  }
  const stale = {
    ...report, status: 'preparing', expires_at: null, created_at: '2026-12-06T12:00:00.000Z',
    snapshot: { customer: { id: 20 } },
  }
  retentionReports = [alreadyCleaned, stale]
  const stalePath = asset.storage_path
  assert.ok(storedPaths.has(stalePath))
  const cleanup = await share.cleanupExpiredTowerCustomerReports({ now, maxReports: 1 })
  assert.equal(cleanup.cleaned, 1)
  assert.equal(JSON.stringify(stale.snapshot), '{"expired":true}')
  assert.equal(stale.status, 'expired')
  assert.equal(storedPaths.has(stalePath), false)
  assert.equal((await share.cleanupExpiredTowerCustomerReports({ now, maxReports: 1 })).inspected, 0)
})
