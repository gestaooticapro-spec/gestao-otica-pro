import assert from 'node:assert/strict'
import test from 'node:test'
import {
  READY_PICKUP_WHATSAPP_SOURCES,
  extractReadyPickupOsId,
  formatReadyPickupNotice,
  isReadyPickupWhatsAppSource,
} from '../src/lib/whatsapp/ready-pickup-notice'

test('isReadyPickupWhatsAppSource recognizes all 5 ready pickup sources and rejects others', () => {
  const expected = [
    'entrega.ready_pickup_button',
    'gaveta.ready_pickup_button',
    'laboratorio.ready_pickup_button',
    'lab_tracking_modal.ready_pickup_button',
    'nfc.ready_pickup_button',
  ]

  assert.deepEqual([...READY_PICKUP_WHATSAPP_SOURCES], expected)
  for (const source of expected) {
    assert.equal(isReadyPickupWhatsAppSource(source), true)
    assert.equal(isReadyPickupWhatsAppSource(`  ${source}  `), true)
  }

  assert.equal(isReadyPickupWhatsAppSource('laboratorio.frame_request_button'), false)
  assert.equal(isReadyPickupWhatsAppSource('assistance.tracking_button'), false)
  assert.equal(isReadyPickupWhatsAppSource(''), false)
})

test('extractReadyPickupOsId returns positive integer osId or null', () => {
  assert.equal(extractReadyPickupOsId({ osId: 123 }), 123)
  assert.equal(extractReadyPickupOsId({ osId: '456' }), 456)
  assert.equal(extractReadyPickupOsId({ osId: ' 789 ' }), 789)
  assert.equal(extractReadyPickupOsId({ osId: 0 }), null)
  assert.equal(extractReadyPickupOsId({ osId: -5 }), null)
  assert.equal(extractReadyPickupOsId({ osId: 12.5 }), null)
  assert.equal(extractReadyPickupOsId({ osId: 'abc' }), null)
  assert.equal(extractReadyPickupOsId({ osId: '' }), null)
  assert.equal(extractReadyPickupOsId(null), null)
  assert.equal(extractReadyPickupOsId([]), null)
  assert.equal(extractReadyPickupOsId({ vendaId: 10 }), null)
})

test('formatReadyPickupNotice returns null when never notified', () => {
  assert.equal(formatReadyPickupNotice(null, 0), null)
  assert.equal(formatReadyPickupNotice(undefined, undefined), null)
  assert.equal(formatReadyPickupNotice('', 0), null)
  assert.equal(formatReadyPickupNotice(null, -2), null)
})

test('formatReadyPickupNotice formats single and multiple notices with valid dates', () => {
  const iso = '2026-12-24T15:30:00.000Z'
  const expectedDate = new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  })

  const single = formatReadyPickupNotice(iso, 1)
  assert.ok(single)
  assert.equal(single.count, 1)
  assert.equal(single.label, `Já avisado em ${expectedDate}`)
  assert.match(single.title, /\(1 vez\)$/)

  const singleFromTimestampOnly = formatReadyPickupNotice(iso, 0)
  assert.ok(singleFromTimestampOnly)
  assert.equal(singleFromTimestampOnly.count, 1)
  assert.equal(singleFromTimestampOnly.label, `Já avisado em ${expectedDate}`)

  const multiple = formatReadyPickupNotice(iso, 3)
  assert.ok(multiple)
  assert.equal(multiple.count, 3)
  assert.equal(multiple.label, `Já avisado (3x) · ${expectedDate}`)
  assert.match(multiple.title, /\(3 vezes\)$/)
})

test('formatReadyPickupNotice handles invalid date gracefully', () => {
  const single = formatReadyPickupNotice('not-a-date', 1)
  assert.ok(single)
  assert.equal(single.label, 'Já avisado')
  assert.equal(single.title, 'Cliente já avisado (1 vez)')

  const multiple = formatReadyPickupNotice('invalid', 2)
  assert.ok(multiple)
  assert.equal(multiple.label, 'Já avisado (2x)')
  assert.equal(multiple.title, 'Cliente já avisado (2 vezes)')

  const countOnly = formatReadyPickupNotice(null, 2)
  assert.ok(countOnly)
  assert.equal(countOnly.label, 'Já avisado (2x)')
  assert.equal(countOnly.title, 'Cliente já avisado (2 vezes)')
})
