import test from 'node:test'
import assert from 'node:assert/strict'
import { PixPayload, isValidCpf, normalizePixKey } from '../src/lib/pix'

function parseTlv(input: string): Record<string, string> {
  const fields: Record<string, string> = {}
  let offset = 0

  while (offset < input.length) {
    const id = input.slice(offset, offset + 2)
    const length = Number(input.slice(offset + 2, offset + 4))
    assert.ok(Number.isInteger(length) && length >= 0, `Tamanho inválido para tag ${id}`)
    const start = offset + 4
    const end = start + length
    assert.ok(end <= input.length, `Conteúdo truncado para tag ${id}`)
    fields[id] = input.slice(start, end)
    offset = end
  }

  return fields
}

function computeCrc16CcittFalse(payload: string): string {
  let crc = 0xffff

  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff
      } else {
        crc = (crc << 1) & 0xffff
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function assertValidCrc(payload: string) {
  assert.ok(payload.length > 8, 'Payload Pix muito curto')
  assert.equal(payload.slice(-8, -4), '6304', 'Tag CRC16 ausente ou mal posicionada')
  const withoutCrc = payload.slice(0, -4)
  const embeddedCrc = payload.slice(-4)
  assert.equal(embeddedCrc, computeCrc16CcittFalse(withoutCrc), 'CRC16 inválido')
}

test('gera BR Code válido para o caso real da Ótica Ocular Assis', () => {
  const pix = new PixPayload(
    '44998883289',
    'CM OCULAR COMERCIO DE ARTIGOS DE OTICA LTDA',
    'Assis Chateaubriand',
    100,
    '19745532'
  )

  const payload = pix.getPayload()
  assertValidCrc(payload)

  const fields = parseTlv(payload)
  const merchantAccount = parseTlv(fields['26'])
  const additionalData = parseTlv(fields['62'])

  assert.equal(fields['00'], '01')
  assert.equal(merchantAccount['00'], 'br.gov.bcb.pix')
  assert.equal(merchantAccount['01'], '+5544998883289')
  assert.equal(fields['52'], '0000')
  assert.equal(fields['53'], '986')
  assert.equal(fields['54'], '100.00')
  assert.equal(fields['58'], 'BR')
  assert.equal(fields['59'], 'CM OCULAR COMERCIO DE ART')
  assert.equal(fields['60'], 'ASSIS CHATEAUBR')
  assert.equal(additionalData['05'], '19745532')
})

test('normaliza chaves de telefone em múltiplos formatos para E.164 com +55', () => {
  assert.equal(normalizePixKey('+5544998883289'), '+5544998883289')
  assert.equal(normalizePixKey('+55 (44) 99888-3289'), '+5544998883289')
  assert.equal(normalizePixKey('5544998883289'), '+5544998883289')
  assert.equal(normalizePixKey('(44) 99888-3289'), '+5544998883289')
  assert.equal(normalizePixKey('4435286891'), '+554435286891')
})

test('preserva CPF válido sem adicionar +55', () => {
  assert.equal(isValidCpf('52998224725'), true)
  assert.equal(isValidCpf('44998883289'), false)
  assert.equal(isValidCpf('11111111111'), false)

  assert.equal(normalizePixKey('52998224725'), '52998224725')
  assert.equal(normalizePixKey('529.982.247-25'), '52998224725')
})

test('preserva CNPJ sem adicionar +55', () => {
  assert.equal(normalizePixKey('01997929000108'), '01997929000108')
  assert.equal(normalizePixKey('05880085/0001-63'), '05880085000163')
})

test('normaliza e-mail e chave aleatória UUID em minúsculo', () => {
  assert.equal(normalizePixKey('  Financeiro@OticaOcular.com.BR  '), 'financeiro@oticaocular.com.br')
  assert.equal(
    normalizePixKey('  123E4567-E89B-12D3-A456-426614174000  '),
    '123e4567-e89b-12d3-a456-426614174000'
  )
})

test('remove espaços finais após truncamento, sanitiza txid e valida chave/valor', () => {
  const pix = new PixPayload(
    '+5544998883289',
    'AB CD EF GH IJ KL MN OP QR ST',
    'AB CD EF GH IJ KL',
    0,
    'txid-123!@#_456'
  )

  const payload = pix.getPayload()
  assertValidCrc(payload)

  const fields = parseTlv(payload)
  const additionalData = parseTlv(fields['62'])

  assert.equal(fields['54'], undefined)
  assert.equal(fields['59'], 'AB CD EF GH IJ KL MN OP Q')
  assert.equal(fields['59'].endsWith(' '), false)
  assert.equal(fields['60'], 'AB CD EF GH IJ')
  assert.equal(fields['60'].endsWith(' '), false)
  assert.equal(additionalData['05'], 'txid123456')

  assert.throws(() => new PixPayload('   ', 'Loja', 'Cidade', 10), /Chave Pix inválida/)
})
