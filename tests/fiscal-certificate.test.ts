import assert from 'node:assert/strict'
import test from 'node:test'
import { extractCertificateSyncMetadata } from '../src/lib/fiscal-certificate'

test('extrai serialNumber e validUntil da resposta aninhada da Nuvem Local', () => {
    const result = extractCertificateSyncMetadata({
        cnpj: '11222333000181',
        certificado: {
            id: 'cert-uuid-123',
            serialNumber: '0A1B2C3D4E',
            validUntil: '2027-06-15T23:59:59.000Z',
            active: true,
        },
        message: 'Certificado A1 validado e armazenado com sucesso.',
    })

    assert.deepEqual(result, {
        thumbprint: '0A1B2C3D4E',
        valid_until: '2027-06-15T23:59:59.000Z',
    })
})

test('usa certificado.id quando serialNumber está ausente na Nuvem Local', () => {
    const result = extractCertificateSyncMetadata({
        cnpj: '11222333000181',
        certificado: {
            id: 'cert-uuid-456',
            serialNumber: null,
            validUntil: '2027-09-01T12:00:00.000Z',
        },
    })

    assert.deepEqual(result, {
        thumbprint: 'cert-uuid-456',
        valid_until: '2027-09-01T12:00:00.000Z',
    })
})

test('mantém compatibilidade com resposta legada da Nuvem Fiscal', () => {
    const result = extractCertificateSyncMetadata({
        thumbprint: 'ABCDEF123456',
        data_validade: '2028-01-10T00:00:00Z',
    })

    assert.deepEqual(result, {
        thumbprint: 'ABCDEF123456',
        valid_until: '2028-01-10T00:00:00Z',
    })
})

test('retorna valid_until nulo quando a data é inválida preservando thumbprint', () => {
    const result = extractCertificateSyncMetadata({
        certificado: {
            serialNumber: 'SERIAL-99',
            validUntil: 'data-invalida',
        },
    })

    assert.deepEqual(result, {
        thumbprint: 'SERIAL-99',
        valid_until: null,
    })
})

test('retorna nulos para null, undefined ou objeto vazio', () => {
    assert.deepEqual(extractCertificateSyncMetadata(null), { thumbprint: null, valid_until: null })
    assert.deepEqual(extractCertificateSyncMetadata(undefined), { thumbprint: null, valid_until: null })
    assert.deepEqual(extractCertificateSyncMetadata({}), { thumbprint: null, valid_until: null })
})
