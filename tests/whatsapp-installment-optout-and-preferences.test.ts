import assert from 'node:assert/strict'
import test from 'node:test'

import {
  canAccessStoreCustomerPreferences,
  computeCustomerWhatsAppPreferencesAvailability,
} from '../src/lib/whatsapp/customer-preferences'
import {
  buildPaymentReminderContextFromRow,
  installmentReminderPreferenceCommand,
} from '../src/lib/whatsapp/installment-reminder-optout'

test('buildPaymentReminderContextFromRow accepts sent reminders > 48h and <= 30d', () => {
  const sentAtMs = Date.parse('2026-12-15T12:00:15.295Z')
  const nowMs = Date.parse('2026-12-18T18:30:28.000Z') // ~78.5h later (Gladys case)

  const ctx = buildPaymentReminderContextFromRow(
    {
      id: 7522,
      installment_id: 4122,
      customer_id: 7735,
      outbound_message_id: 28263,
      remote_phone: '595981375529',
      due_date: '2026-12-17',
      sent_at: new Date(sentAtMs).toISOString(),
      status: 'sent',
      payload: {
        valorParcela: 213,
        numeroParcela: 3,
        totalParcelas: 4,
      },
    },
    nowMs
  )

  assert.ok(ctx)
  assert.equal(ctx.reminderId, 7522)
  assert.equal(ctx.installmentId, 4122)
  assert.equal(ctx.customerId, 7735)
  assert.equal(ctx.outboundMessageId, 28263)
  assert.equal(ctx.dueDate, '2026-12-17')
  assert.equal(ctx.amount, 213)
  assert.equal(ctx.installmentNumber, 3)
  assert.equal(ctx.totalInstallments, 4)
  assert.equal(ctx.sentAt, '2026-12-15T12:00:15.295Z')
})

test('buildPaymentReminderContextFromRow rejects expired, non-sent, or missing sent_at rows', () => {
  const nowMs = Date.parse('2026-12-18T18:30:28.000Z')
  const thirtyOneDaysAgo = new Date(nowMs - 31 * 24 * 60 * 60 * 1000).toISOString()

  assert.equal(
    buildPaymentReminderContextFromRow(
      { id: 1, status: 'sent', sent_at: thirtyOneDaysAgo, due_date: '2026-11-18' },
      nowMs
    ),
    null
  )

  assert.equal(
    buildPaymentReminderContextFromRow(
      { id: 2, status: 'cancelled', sent_at: new Date(nowMs - 1000).toISOString() },
      nowMs
    ),
    null
  )

  assert.equal(
    buildPaymentReminderContextFromRow(
      { id: 3, status: 'sent', sent_at: null },
      nowMs
    ),
    null
  )
})

test('installmentReminderPreferenceCommand parses opt-out, opt-in, and unrelated text', () => {
  assert.deepEqual(installmentReminderPreferenceCommand('PARAR'), {
    action: 'opt_out',
    requiresReminderContext: true,
  })
  assert.deepEqual(installmentReminderPreferenceCommand('parar!'), {
    action: 'opt_out',
    requiresReminderContext: true,
  })
  assert.deepEqual(installmentReminderPreferenceCommand('Não quero receber'), {
    action: 'opt_out',
    requiresReminderContext: true,
  })
  assert.deepEqual(installmentReminderPreferenceCommand('VOLTAR'), {
    action: 'opt_in',
    requiresReminderContext: false,
  })
  assert.equal(installmentReminderPreferenceCommand('Bom dia, tudo bem?'), null)
})

test('computeCustomerWhatsAppPreferencesAvailability ignores transient connection state when channel is active', () => {
  const baseSettings = {
    whatsapp_automation: {
      enabled: true,
      installment_due_reminder: { enabled: true },
      post_sale_followup: { enabled: true },
      birthday_greeting: { enabled: true },
    },
  } as any

  assert.deepEqual(
    computeCustomerWhatsAppPreferencesAvailability({
      hasActiveChannel: true,
      settings: baseSettings,
    }),
    {
      available: true,
      installmentRemindersAvailable: true,
      postSaleFollowupsAvailable: true,
      birthdayGreetingsAvailable: true,
    }
  )

  assert.deepEqual(
    computeCustomerWhatsAppPreferencesAvailability({
      hasActiveChannel: false,
      settings: baseSettings,
    }),
    {
      available: false,
      installmentRemindersAvailable: false,
      postSaleFollowupsAvailable: false,
      birthdayGreetingsAvailable: false,
    }
  )

  assert.deepEqual(
    computeCustomerWhatsAppPreferencesAvailability({
      hasActiveChannel: true,
      settings: {
        whatsapp_automation: {
          enabled: false,
          installment_due_reminder: { enabled: true },
          post_sale_followup: { enabled: true },
          birthday_greeting: { enabled: true },
        },
      } as any,
    }),
    {
      available: false,
      installmentRemindersAvailable: false,
      postSaleFollowupsAvailable: false,
      birthdayGreetingsAvailable: false,
    }
  )

  assert.deepEqual(
    computeCustomerWhatsAppPreferencesAvailability({
      hasActiveChannel: true,
      settings: {
        whatsapp_automation: {
          enabled: true,
          installment_due_reminder: { enabled: true },
          post_sale_followup: { enabled: false },
          birthday_greeting: { enabled: false },
        },
      } as any,
    }),
    {
      available: true,
      installmentRemindersAvailable: true,
      postSaleFollowupsAvailable: false,
      birthdayGreetingsAvailable: false,
    }
  )

  assert.deepEqual(
    computeCustomerWhatsAppPreferencesAvailability({
      hasActiveChannel: true,
      settings: {
        whatsapp_automation: {
          enabled: true,
          installment_due_reminder: { enabled: false },
          post_sale_followup: { enabled: false },
          birthday_greeting: { enabled: true },
        },
      } as any,
    }),
    {
      available: true,
      installmentRemindersAvailable: false,
      postSaleFollowupsAvailable: false,
      birthdayGreetingsAvailable: true,
    }
  )
})

test('canAccessStoreCustomerPreferences enforces tenant and role boundaries', () => {
  const tenantA = 'tenant-a'
  const tenantB = 'tenant-b'
  const store1 = { id: 1, tenant_id: tenantA }

  assert.equal(
    canAccessStoreCustomerPreferences({
      profile: { tenant_id: tenantA, store_id: 1, role: 'store_operator' },
      store: store1,
    }),
    true
  )
  assert.equal(
    canAccessStoreCustomerPreferences({
      profile: { tenant_id: tenantA, store_id: 2, role: 'admin' },
      store: store1,
    }),
    true
  )
  assert.equal(
    canAccessStoreCustomerPreferences({
      profile: { tenant_id: tenantB, store_id: 1, role: 'admin' },
      store: store1,
    }),
    false
  )
  assert.equal(
    canAccessStoreCustomerPreferences({
      profile: { tenant_id: tenantA, store_id: 1, role: 'tower_user' },
      store: store1,
    }),
    false
  )
  assert.equal(
    canAccessStoreCustomerPreferences({
      profile: { tenant_id: tenantA, store_id: 1, role: 'platform_admin' },
      store: store1,
    }),
    false
  )
  assert.equal(
    canAccessStoreCustomerPreferences({
      profile: { tenant_id: tenantA, store_id: 2, role: 'manager' },
      store: store1,
    }),
    false
  )
})
