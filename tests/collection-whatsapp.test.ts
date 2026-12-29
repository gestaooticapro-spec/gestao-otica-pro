import assert from 'node:assert/strict'
import test from 'node:test'
import { formatCollection } from '../src/lib/whatsapp/collection-message'
import { runInstallmentReminderJob } from '../src/lib/whatsapp/installment-reminders'

const phone = '5511999999999'
const item = { id: 10, due: '2026-12-19', balance: 300, fine: 6, interest: 1 }
const quote = { name: 'Cliente Teste', day: '2026-12-29', phone, items: [item] }

test('valor do dia em centavos, saldo parcial, troca de telefone e quitação', () => {
  assert.equal(formatCollection(quote, phone)?.total, 307)
  assert.equal(formatCollection({ ...quote, items: [item, { ...item, id: 11, balance: 10.21, fine: 0, interest: 0.03 }] }, phone)?.total, 317.24)
  assert.equal(formatCollection(quote, '5511988888888'), null)
  assert.equal(formatCollection({ ...quote, items: null }, phone), null)
})

test('reenvio consulta novamente as parcelas da venda antes de enviar e não repete a reserva', async t => {
  const old = { ...process.env }
  const original = global.fetch
  t.after(() => { global.fetch = original; process.env = old })
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test',
    WHATSAPP_AUTOMATION_ADMIN_URL: 'https://wa.invalid', WHATSAPP_INTERNAL_SECRET: 'test' })
  const history = { id: 1, store_id: 14, tenant_id: 't', customer_id: 7, venda_id: 8, proxima_acao: '2026-12-28',
    whatsapp_phone: phone, whatsapp_installments: [10], whatsapp_status: 'scheduled' }
  const sent: string[] = []
  let paid = false, blocked = false, replaced = false
  let params
  global.fetch = async (url, options) => {
    const u = new URL(String(url))
    const body = options?.body ? JSON.parse(String(options.body)) : {}
    const table = u.pathname.split('/').pop()
    const json = (value: unknown) => Response.json(value)
    if (table === 'whatsapp_store_channels') return json(u.searchParams.has('store_id') ? [{
      id: 9, instance_key: 'test', stores: { settings: { whatsapp_automation: { installment_due_reminder: { enabled: true } } } },
    }] : [])
    if (table === 'cobranca_historico') {
      if (u.searchParams.has('whatsapp_status') && u.searchParams.get('whatsapp_status') !== 'eq.' + history.whatsapp_status) return json([])
      Object.assign(history, body)
      const current = replaced && u.searchParams.has('customer_id') ? { ...history, id: 2 } : history
      return json(new Headers(options?.headers).get('accept')?.includes('object') ? current : [current])
    }
    if (table === 'whatsapp_message_preferences' && blocked) return json([{ remote_phone: phone }])
    if (table === 'collection_whatsapp_quote') {
      params = body
      return json(paid ? null : quote)
    }
    if (table === 'whatsapp_outbound_messages') return json({ id: 21 })
    if (table === 'send') {
      sent.push(body.text)
      return json({ sent: true })
    }
    return json([])
  }
  const run = () => runInstallmentReminderJob(new Date('2026-12-29T14:00:00Z'))
  await run()
  assert.equal(history.whatsapp_status, 'sent')
  assert.deepEqual(params, { p_store: 14, p_tenant: 't', p_customer: 7, p_sale: 8, p_ids: [10] })
  assert.match(sent[0], /29\/12\/2026.*307,00/)
  await run()
  for (const scenario of ['paid', 'blocked', 'replaced']) {
    history.whatsapp_status = 'scheduled'
    paid = scenario === 'paid'
    blocked = scenario === 'blocked'
    replaced = scenario === 'replaced'
    await run()
    assert.equal(history.whatsapp_status, 'cancelled')
  }
  assert.equal(sent.length, 1)
})
