import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatMeasurementsForClipboard,
  normalizeCustomerName,
  normalizePhoneDigits,
  normalizePrescriptionInput,
  TowerAckRequestSchema,
} from '../src/lib/tower/pre-attendance-contract'

test('normalizePrescriptionInput retorna null quando todos os campos estao vazios', () => {
  assert.equal(normalizePrescriptionInput(null), null)
  assert.equal(normalizePrescriptionInput({}), null)
  assert.equal(
    normalizePrescriptionInput({
      od: { sphere: '', cylinder: '  ', axis: null },
      oe: { sphere: undefined, cylinder: '', axis: '' },
      addition: '',
    }),
    null,
  )
})

test('normalizePrescriptionInput converte virgula para numero JSON estrito', () => {
  const result = normalizePrescriptionInput({
    od: { sphere: '-2,25', cylinder: '-0,75', axis: '90' },
    oe: { sphere: '+1,50', cylinder: '', axis: '' },
    addition: '2,00',
  })

  assert.deepEqual(result, {
    od: { sphere: -2.25, cylinder: -0.75, axis: 90 },
    oe: { sphere: 1.5, cylinder: null, axis: null },
    addition: 2,
  })
})

test('normalizePrescriptionInput rejeita eixo nao inteiro ou grau fora do limite', () => {
  assert.throws(
    () => normalizePrescriptionInput({ od: { axis: '90.5' } }),
    /numero inteiro/,
  )
  assert.throws(
    () => normalizePrescriptionInput({ od: { sphere: '-35' } }),
  )
})

test('formatMeasurementsForClipboard gera ficha tecnica legivel para colar em ERP externo', () => {
  const text = formatMeasurementsForClipboard({
    customerName: 'Maria Clara',
    lensMode: 'multifocal',
    referenceMm: 54,
    frontMeasurements: {
      dp: 63.5,
      dnpOD: 31.8,
      dnpOE: 31.7,
      altOD: 19.2,
      altOE: 19.0,
      ponte: 18,
      horizontal: 52,
      vertical: 41,
      diagonal: 55,
      diamOD: 68,
      diamOE: 67,
      palpebraOD: 9.5,
      palpebraOE: 9.4,
    },
    profileMeasurements: {
      vertexDistance: 12.5,
      pantoscopicAngle: 8.2,
    },
    attentionCodes: ['low_fitting_height'],
  })

  assert.match(text, /Diametro OD: 68.0 mm/)
  const current = formatMeasurementsForClipboard({
    customerName: 'Teste', lensMode: 'multifocal', referenceMm: 69.5,
    frontMeasurements: { diagonal: 53 }, profileMeasurements: {}, attentionCodes: [],
  })
  assert.match(current, /Diagonal: 53\.0 mm/)
  assert.doesNotMatch(current, /Diametro/)
  assert.match(text, /Cliente: Maria Clara/)
  assert.match(text, /Modo: Multifocal \(Ref\. 54\.0 mm\)/)
  assert.match(text, /DP: 63\.5 mm \| DNP OD: 31\.8 mm \| DNP OE: 31\.7 mm/)
  assert.match(text, /Distancia vertice: 12\.5 mm \| Angulo pantoscopico: 8\.2 deg/)
  assert.match(text, /Alertas: Altura de montagem baixa/)
})

test('TowerAckRequestSchema exige UUIDs e pelo menos 1 item', () => {
  const valid = TowerAckRequestSchema.safeParse({
    items: [
      {
        sessionId: '11111111-1111-4111-8111-111111111111',
        localCustomerId: '22222222-2222-4222-8222-222222222222',
        expectedUpdatedAt: '2026-12-02T14:00:00.000Z',
      },
    ],
  })
  assert.equal(valid.success, true)

  const missingVersion = TowerAckRequestSchema.safeParse({
    items: [{ sessionId: '11111111-1111-4111-8111-111111111111', localCustomerId: '22222222-2222-4222-8222-222222222222' }],
  })
  assert.equal(missingVersion.success, false)

  const empty = TowerAckRequestSchema.safeParse({ items: [] })
  assert.equal(empty.success, false)
})

test('normalizeCustomerName e normalizePhoneDigits limpam espacos e prefixo 55', () => {
  assert.equal(normalizeCustomerName('  Ana   Paula  Silva '), 'Ana Paula Silva')
  assert.equal(normalizePhoneDigits('+55 (11) 99888-7766'), '11998887766')
  assert.equal(normalizePhoneDigits('(11) 99888-7766'), '11998887766')
})
