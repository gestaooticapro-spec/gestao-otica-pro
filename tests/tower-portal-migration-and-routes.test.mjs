import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('migration da Etapa 1 cria tower_pre_attendances, tower_user e ack_tower_pre_attendance segura', async () => {
  const sql = await read('supabase/migrations/20261202120000_tower_portal_pre_attendances.sql')
  assert.match(sql, /profiles_role_check/)
  assert.match(sql, /'tower_user'/)
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.tower_pre_attendances/)
  assert.match(sql, /tower_pre_attendances ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON TABLE public\.tower_pre_attendances FROM PUBLIC, anon, authenticated/)
  assert.match(sql, /FUNCTION public\.ack_tower_pre_attendance/)
  assert.match(sql, /already_downloaded_by_other_device/)
  assert.match(sql, /stale_version/)
  assert.match(sql, /device_updated_at[\s\S]*NULL/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.ack_tower_pre_attendance[\s\S]*TO service_role/)
})

test('endpoints de pull e ack da Torre autenticam dispositivo e preservam no-store', async () => {
  const [pullRoute, ackRoute, syncRoute] = await Promise.all([
    read('src/app/api/tower/device/queued-attendances/route.ts'),
    read('src/app/api/tower/device/queued-attendances/ack/route.ts'),
    read('src/app/api/tower/device/sync/route.ts'),
  ])

  assert.match(pullRoute, /authenticateTowerDevice/)
  assert.match(pullRoute, /\.eq\('status', 'queued'\)/)
  assert.match(pullRoute, /Cache-Control.*no-store/)
  assert.doesNotMatch(pullRoute, /\.update\(/)

  assert.match(ackRoute, /authenticateTowerDevice/)
  assert.match(ackRoute, /TowerAckRequestSchema/)
  assert.match(ackRoute, /ack_tower_pre_attendance/)
  assert.match(ackRoute, /Cache-Control.*no-store/)

  assert.match(syncRoute, /tower_pre_attendances/)
})

test('rotas e helpers isolam tower_user fora do dashboard ERP e exigem tower_enabled', async () => {
  const [homePage, loginRoute, storeLayout, managerPage, portalAuth, webSession] = await Promise.all([
    read('src/app/page.tsx'),
    read('src/lib/auth/login-route.ts'),
    read('src/app/dashboard/loja/[storeId]/layout.tsx'),
    read('src/app/dashboard/manager/page.tsx'),
    read('src/lib/auth/tower-portal.ts'),
    read('src/lib/server/tower-device-web-session.ts'),
  ])

  assert.match(homePage, /TOWER_USER_ROLE/)
  assert.match(homePage, /redirect\('\/torre\/painel'\)/)
  assert.match(loginRoute, /TOWER_USER_ROLE/)
  assert.match(loginRoute, /route: '\/torre\/painel'/)
  assert.match(storeLayout, /role === 'tower_user'/)
  assert.match(storeLayout, /redirect\('\/torre\/painel'\)/)
  assert.match(managerPage, /role === 'tower_user'/)
  assert.match(portalAuth, /tower_enabled === true/)
  assert.match(webSession, /allowedUserRoles/)
  assert.match(webSession, /tower_enabled === true/)
})

test('endpoints /api/tower/portal/* usam authorizeTowerPortalSession', async () => {
  const [configRoute, catalogsRoute, aiRoute] = await Promise.all([
    read('src/app/api/tower/portal/configuration/route.ts'),
    read('src/app/api/tower/portal/catalogs/route.ts'),
    read('src/app/api/tower/portal/ai-suggestion-config/route.ts'),
  ])

  for (const source of [configRoute, catalogsRoute, aiRoute]) {
    assert.match(source, /authorizeTowerPortalSession/)
    assert.match(source, /Cache-Control.*no-store/)
  }
})

test('componentes novos do portal nao usam classes violet ou purple', async () => {
  const dirs = ['src/components/tower-portal', 'src/app/torre/painel']
  for (const dir of dirs) {
    const entries = await readdir(new URL(`../${dir}`, import.meta.url))
    for (const file of entries) {
      const content = await read(`${dir}/${file}`)
      assert.doesNotMatch(content, /\b(violet|purple)-/i, `Classe proibida encontrada em ${dir}/${file}`)
    }
  }
})
