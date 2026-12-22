const test = require('node:test')
const assert = require('node:assert/strict')
const { nfcLoginDestination } = require('../src/lib/nfc-login')
const tray = 'envelope-1234567890'

test('retorno após login só aceita o envelope da loja de destino', () => {
  const route = '/dashboard/loja/1'
  const params = new URLSearchParams({ loja: '1', envelope: tray })
  assert.equal(nfcLoginDestination(route, params), '/nfc/1/bandeja/' + tray)
  for (const other of ['/dashboard/loja/2', '/torre/painel', '/admin/torres']) {
    assert.equal(nfcLoginDestination(other, params), other)
  }
  params.set('envelope', '../outro/caminho')
  assert.equal(nfcLoginDestination(route, params), route)
  assert.equal(nfcLoginDestination(route, new URLSearchParams()), route)
})

test('aviso de retirada por NFC respeita sessão, contato e etapa', async t => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.invalid'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test'
  let user = null
  const server = require.resolve('../src/lib/supabase/server')
  require.cache[server] = { exports: {
    createClient: () => ({ auth: { getUser: async () => ({ data: { user } }) } }),
  } }
  const { getTrayContext } = require('../src/lib/actions/nfc.actions')
  const os = { id: 12, customer_id: 5, dt_lente_chegou: '2026-12-10', os_enviada_ao_lab: false }
  const rows = {
    service_orders: os,
    stores: { settings: {} },
    nfc_trays: { id: tray, status: 'active', current_service_order_id: 12 },
    profiles: { role: 'store_operator', store_id: 2 },
    customers: { fone_movel: ' ', phone: null },
  }
  let contacts = 0
  t.mock.method(global, 'fetch', async url => {
    const table = new URL(url).pathname.split('/').pop()
    if (table === 'customers') contacts++
    return Response.json([rows[table]])
  })
  const read = () => getTrayContext(tray, 1)
  assert.equal((await read()).pickupWhatsApp, 'login')
  user = { id: 'test' }
  assert.equal((await read()).pickupWhatsApp, 'denied')
  assert.equal(contacts, 0)
  rows.profiles.store_id = 1
  assert.equal((await read()).pickupWhatsApp, 'no_phone')
  rows.customers.phone = '11999999999'
  const ready = await read()
  assert.equal(ready.nextAction, 'MONTAGEM_CONCLUIDA')
  assert.equal(ready.pickupWhatsApp, 'ready')
  assert.equal(ready.os.customer_phone, rows.customers.phone)
  os.dt_montado_em = '2026-12-11'
  assert.equal((await read()).pickupWhatsApp, 'ready')
  os.os_enviada_ao_lab = true
  assert.equal((await read()).pickupWhatsApp, undefined)
  os.dt_montado_no_lab = '2026-12-11'
  assert.equal((await read()).pickupWhatsApp, 'ready')
  rows.stores.settings = {
    whatsapp_manual_messages: {
      ready_for_pickup: 'Oi, {nome}! Os óculos de {paciente} já chegaram na Ótica Teste!',
    },
  }
  const customReady = await read()
  assert.equal(
    customReady.readyPickupMessageTemplate,
    'Oi, {nome}! Os óculos de {paciente} já chegaram na Ótica Teste!'
  )
  user = null
  assert.equal((await read()).readyPickupMessageTemplate, undefined)
  user = { id: 'test' }
  rows.profiles.store_id = 2
  assert.equal((await read()).readyPickupMessageTemplate, undefined)
})
