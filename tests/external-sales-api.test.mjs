import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatDateOnlyInSaoPaulo,
  formatIsoInSaoPaulo,
  isValidDateOnly,
  parseSalesQueryParams,
  saoPauloDateEndIso,
  saoPauloDateStartIso,
  serializeExternalSale,
} from '../src/lib/external-sales-api.ts'

test('isValidDateOnly accepts real calendar dates and rejects invalid ones', () => {
  assert.equal(isValidDateOnly('2025-01-01'), true)
  assert.equal(isValidDateOnly('2024-02-29'), true)
  assert.equal(isValidDateOnly('2025-02-29'), false)
  assert.equal(isValidDateOnly('2025-02-30'), false)
  assert.equal(isValidDateOnly('2025-13-01'), false)
  assert.equal(isValidDateOnly('01/01/2025'), false)
})

test('saoPauloDateStartIso and saoPauloDateEndIso convert UTC-03:00 boundaries accurately', () => {
  assert.equal(saoPauloDateStartIso('2025-01-01'), '2025-01-01T03:00:00.000Z')
  assert.equal(saoPauloDateEndIso('2025-01-01'), '2025-01-02T02:59:59.999Z')
  assert.equal(saoPauloDateEndIso('2025-01-31'), '2025-02-01T02:59:59.999Z')
  assert.equal(formatDateOnlyInSaoPaulo('2025-01-02T02:30:00.000Z'), '2025-01-01')
  assert.equal(formatIsoInSaoPaulo('2025-01-02T02:30:05.000Z'), '2025-01-01T23:30:05-03:00')
})

test('parseSalesQueryParams validates window mode within 90 days', () => {
  const params = new URLSearchParams({
    from: '2025-01-01',
    to: '2025-03-31', // 90 inclusive days (31 + 28 + 31)
    store_id: '2',
    page: '2',
    page_size: '500',
  })

  const parsed = parseSalesQueryParams(params)
  assert.equal(parsed.ok, true)
  if (!parsed.ok) return
  assert.equal(parsed.mode, 'window')
  assert.equal(parsed.fromIso, '2025-01-01T03:00:00.000Z')
  assert.equal(parsed.toIso, '2025-04-01T02:59:59.999Z')
  assert.equal(parsed.storeId, 2)
  assert.equal(parsed.includeHistorical, false)
  assert.equal(parsed.includeNonClosed, false)
  assert.equal(parsed.page, 2)
  assert.equal(parsed.pageSize, 500)
})

test('parseSalesQueryParams rejects range over 90 days, reversed dates, and invalid page_size', () => {
  const over90 = parseSalesQueryParams(new URLSearchParams({ from: '2025-01-01', to: '2025-04-01' }))
  assert.equal(over90.ok, false)

  const reversed = parseSalesQueryParams(new URLSearchParams({ from: '2025-03-10', to: '2025-03-01' }))
  assert.equal(reversed.ok, false)

  const missing = parseSalesQueryParams(new URLSearchParams({ from: '2025-01-01' }))
  assert.equal(missing.ok, false)

  const badPageSize = parseSalesQueryParams(
    new URLSearchParams({ from: '2025-01-01', to: '2025-01-31', page_size: '501' })
  )
  assert.equal(badPageSize.ok, false)
})

test('parseSalesQueryParams supports updated_since mode and enforces explicit timezone', () => {
  const withOffset = parseSalesQueryParams(
    new URLSearchParams({ updated_since: '2026-12-28T03:00:00-03:00' })
  )
  assert.equal(withOffset.ok, true)
  if (withOffset.ok && withOffset.mode === 'updated_since') {
    assert.equal(withOffset.updatedSinceIso, '2026-12-28T06:00:00.000Z')
    assert.equal(withOffset.includeHistorical, false)
  }

  const withUtc = parseSalesQueryParams(
    new URLSearchParams({ updated_since: '2026-12-28T06:00:00Z', include_historical: 'true' })
  )
  assert.equal(withUtc.ok, true)
  if (withUtc.ok && withUtc.mode === 'updated_since') {
    assert.equal(withUtc.updatedSinceIso, '2026-12-28T06:00:00.000Z')
    assert.equal(withUtc.includeHistorical, true)
  }

  const noTz = parseSalesQueryParams(
    new URLSearchParams({ updated_since: '2026-12-28T03:00:00' })
  )
  assert.equal(noTz.ok, false)

  const mixed = parseSalesQueryParams(
    new URLSearchParams({
      updated_since: '2026-12-28T03:00:00-03:00',
      from: '2026-12-01',
      to: '2026-12-28',
    })
  )
  assert.equal(mixed.ok, false)
})

test('serializeExternalSale outputs explicit null seller and zero PII fields', () => {
  const stores = new Map([[1, 'Ótica Ocular Matriz']])
  const sellers = new Map([[12, 'Maria Silva']])

  const withoutSeller = serializeExternalSale(
    {
      id: 14503,
      store_id: 1,
      employee_id: null,
      status: 'Fechada',
      valor_final: '320.456',
      data_fechamento: '2025-03-31T21:40:10.000Z',
      created_at: '2025-03-31T21:35:00.000Z',
      updated_at: '2025-03-31T21:40:10.000Z',
      is_historical_import: false,
    },
    stores,
    sellers
  )

  assert.equal('seller_id' in withoutSeller, true)
  assert.equal('seller_name' in withoutSeller, true)
  assert.equal(withoutSeller.seller_id, null)
  assert.equal(withoutSeller.seller_name, null)
  assert.equal(withoutSeller.total_amount, 320.46)
  assert.equal(withoutSeller.sale_date, '2025-03-31')
  assert.equal(withoutSeller.closed_at, '2025-03-31T18:40:10-03:00')
  assert.equal(withoutSeller.is_historical_import, false)

  assert.deepEqual(Object.keys(withoutSeller).sort(), [
    'closed_at',
    'created_at',
    'is_historical_import',
    'order_number',
    'sale_date',
    'seller_id',
    'seller_name',
    'status',
    'store_id',
    'store_name',
    'total_amount',
    'updated_at',
  ])

  const withSeller = serializeExternalSale(
    {
      id: 14504,
      store_id: 1,
      employee_id: 12,
      status: 'Cancelada',
      valor_final: 850.5,
      data_fechamento: '2025-03-31T21:10:05.000Z',
      created_at: '2025-03-31T20:55:00.000Z',
      updated_at: '2025-04-01T12:00:00.000Z',
      is_historical_import: true,
    },
    stores,
    sellers
  )

  assert.equal(withSeller.seller_id, 12)
  assert.equal(withSeller.seller_name, 'Maria Silva')
  assert.equal(withSeller.store_name, 'Ótica Ocular Matriz')
  assert.equal(withSeller.status, 'Cancelada')
  assert.equal(withSeller.is_historical_import, true)
})
