import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before, beforeEach } from 'node:test'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

const migration = readFileSync(
  new URL('../supabase/migrations/20261202120000_tower_portal_pre_attendances.sql', import.meta.url),
  'utf8',
)

const db = new PGlite()

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const DEVICE_1 = '22222222-2222-4222-8222-222222222221'
const DEVICE_2 = '22222222-2222-4222-8222-222222222222'
const PRE_ID = '33333333-3333-4333-8333-333333333333'
const LOCAL_CUSTOMER_1 = '44444444-4444-4444-8444-444444444441'
const LOCAL_CUSTOMER_2 = '44444444-4444-4444-8444-444444444442'

before(async () => {
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;')
})

after(async () => {
  await db.close()
})

beforeEach(async () => {
  await db.exec(`
    DROP SCHEMA public CASCADE;
    CREATE SCHEMA public;

    CREATE TABLE public.tenants (id UUID PRIMARY KEY);
    CREATE TABLE public.stores (id BIGINT PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES public.tenants(id));
    CREATE TABLE public.customers (id BIGINT PRIMARY KEY, tenant_id UUID NOT NULL, store_id BIGINT NOT NULL, full_name TEXT NOT NULL);
    CREATE TABLE public.profiles (
      id UUID PRIMARY KEY,
      role TEXT CHECK (role IN ('admin', 'manager', 'store_operator', 'vendedor', 'tecnico') OR role = 'platform_admin')
    );
    CREATE TABLE public.tower_devices (
      id UUID PRIMARY KEY,
      tenant_id UUID NOT NULL,
      store_id BIGINT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.tower_sessions (
      id UUID PRIMARY KEY,
      tenant_id UUID NOT NULL,
      store_id BIGINT NOT NULL,
      source_device_id UUID NULL,
      customer_id BIGINT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      prescription_snapshot JSONB NULL,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      device_updated_at TIMESTAMPTZ NULL
    );
    CREATE TABLE public.tower_device_customer_mappings (
      device_id UUID NOT NULL,
      local_customer_id UUID NOT NULL,
      tenant_id UUID NOT NULL,
      store_id BIGINT NOT NULL,
      customer_id BIGINT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (device_id, local_customer_id)
    );

    INSERT INTO public.tenants VALUES ('${TENANT_ID}');
    INSERT INTO public.stores VALUES (1, '${TENANT_ID}');
    INSERT INTO public.customers VALUES (10, '${TENANT_ID}', 1, 'Cliente Teste');
    INSERT INTO public.tower_devices VALUES
      ('${DEVICE_1}', '${TENANT_ID}', 1, 'active'),
      ('${DEVICE_2}', '${TENANT_ID}', 1, 'active');
  `)

  await db.exec(migration)

  await db.exec(`
    INSERT INTO public.tower_pre_attendances (
      id, tenant_id, store_id, customer_id, created_by_name, prescription_snapshot, notes, status, created_at, updated_at
    ) VALUES (
      '${PRE_ID}',
      '${TENANT_ID}',
      1,
      10,
      'Operador PC',
      '{"od":{"sphere":-2.0,"cylinder":-0.5,"axis":90},"oe":{"sphere":-1.75,"cylinder":null,"axis":null},"addition":2.0}'::jsonb,
      'Prefere armacao leve',
      'queued',
      '2026-12-02T13:00:00.000Z',
      '2026-12-02T13:05:00.000Z'
    );
  `)
})

test('profiles_role_check aceita tower_user e migration e idempotente ao reaplicar', async () => {
  await db.exec(migration)
  await db.exec(`INSERT INTO public.profiles (id, role) VALUES ('55555555-5555-4555-8555-555555555555', 'tower_user')`)
  const res = await db.query(`SELECT role FROM public.profiles`)
  assert.equal(res.rows[0].role, 'tower_user')
})

test('ack_tower_pre_attendance faz transicao atomica, mantem device_updated_at NULL e garante retry idempotente', async () => {
  const ackRes = await db.query(
    `SELECT public.ack_tower_pre_attendance($1::uuid, $2::uuid, $3::uuid, $4::timestamptz) AS status`,
    [DEVICE_1, PRE_ID, LOCAL_CUSTOMER_1, '2026-12-02T13:05:00.000Z'],
  )
  assert.equal(ackRes.rows[0].status, 'acked')

  const pre = await db.query(`SELECT status, downloaded_by_device_id FROM public.tower_pre_attendances WHERE id = $1`, [PRE_ID])
  assert.equal(pre.rows[0].status, 'downloaded')
  assert.equal(pre.rows[0].downloaded_by_device_id, DEVICE_1)

  const session = await db.query(
    `SELECT id, customer_id, status, source_device_id, device_updated_at, prescription_snapshot FROM public.tower_sessions WHERE id = $1`,
    [PRE_ID],
  )
  assert.equal(Number(session.rows[0].customer_id), 10)
  assert.equal(session.rows[0].status, 'active')
  assert.equal(session.rows[0].source_device_id, DEVICE_1)
  assert.equal(session.rows[0].device_updated_at, null)
  assert.equal(session.rows[0].prescription_snapshot.od.sphere, -2)

  const mapping = await db.query(
    `SELECT customer_id FROM public.tower_device_customer_mappings WHERE device_id = $1 AND local_customer_id = $2`,
    [DEVICE_1, LOCAL_CUSTOMER_1],
  )
  assert.equal(Number(mapping.rows[0].customer_id), 10)

  // Retry idempotente do mesmo dispositivo
  const retryRes = await db.query(
    `SELECT public.ack_tower_pre_attendance($1::uuid, $2::uuid, $3::uuid, $4::timestamptz) AS status`,
    [DEVICE_1, PRE_ID, LOCAL_CUSTOMER_1, '2026-12-02T13:05:00.000Z'],
  )
  assert.equal(retryRes.rows[0].status, 'acked')

  // Segundo dispositivo da mesma loja recebe conflito claro
  const otherRes = await db.query(
    `SELECT public.ack_tower_pre_attendance($1::uuid, $2::uuid, $3::uuid, $4::timestamptz) AS status`,
    [DEVICE_2, PRE_ID, LOCAL_CUSTOMER_2, '2026-12-02T13:05:00.000Z'],
  )
  assert.equal(otherRes.rows[0].status, 'already_downloaded_by_other_device')
})

test('ack_tower_pre_attendance retorna stale_version, cancelled e not_found corretamente', async () => {
  const staleRes = await db.query(
    `SELECT public.ack_tower_pre_attendance($1::uuid, $2::uuid, $3::uuid, $4::timestamptz) AS status`,
    [DEVICE_1, PRE_ID, LOCAL_CUSTOMER_1, '2026-12-02T13:04:00.000Z'],
  )
  assert.equal(staleRes.rows[0].status, 'stale_version')

  await db.query(`UPDATE public.tower_pre_attendances SET status = 'cancelled' WHERE id = $1`, [PRE_ID])
  const cancelledRes = await db.query(
    `SELECT public.ack_tower_pre_attendance($1::uuid, $2::uuid, $3::uuid, $4::timestamptz) AS status`,
    [DEVICE_1, PRE_ID, LOCAL_CUSTOMER_1, '2026-12-02T13:05:00.000Z'],
  )
  assert.equal(cancelledRes.rows[0].status, 'cancelled')

  const missingRes = await db.query(
    `SELECT public.ack_tower_pre_attendance($1::uuid, $2::uuid, $3::uuid, NULL) AS status`,
    [DEVICE_1, '99999999-9999-4999-8999-999999999999', LOCAL_CUSTOMER_1],
  )
  assert.equal(missingRes.rows[0].status, 'not_found')
})
