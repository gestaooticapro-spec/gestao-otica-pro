import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluateStoreFiscalSync, extractCertificateSyncMetadata } from '../src/lib/fiscal-certificate'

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

const baseStore = {
    cnpj: '11.222.333/0001-81',
    razao_social: 'Otica Exemplo LTDA',
    name: 'Otica Exemplo',
    email: 'loja@exemplo.com',
    inscricao_estadual: '1234567890',
    cep: '85900-000',
    street: 'Rua Principal',
    number: '100',
    neighborhood: 'Centro',
    city: 'Toledo',
    state: 'PR',
    codigo_municipio_ibge: '4127700',
    regime_tributario: null,
    csc_homologacao: null,
    csc_id_homologacao: null,
    csc_producao: null,
    csc_id_producao: null,
    certificate_thumbprint: null,
}

test('evaluateStoreFiscalSync pula sincronização em alterações não fiscais sem certificado', () => {
    const decision = evaluateStoreFiscalSync({
        current: baseStore,
        next: { ...baseStore, cnpj: '11222333000181', regime_tributario: '1' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: true,
    })

    assert.deepEqual(decision, { shouldSync: false, requireSuccess: false, reason: 'skip' })
})

test('evaluateStoreFiscalSync pula sincronização em alterações não fiscais com certificado', () => {
    const decision = evaluateStoreFiscalSync({
        current: { ...baseStore, certificate_thumbprint: 'THUMB-123' },
        next: { ...baseStore, cnpj: '11222333000181', regime_tributario: '1', certificate_thumbprint: 'THUMB-123' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: true,
    })

    assert.deepEqual(decision, { shouldSync: false, requireSuccess: false, reason: 'skip' })
})

test('evaluateStoreFiscalSync exige sucesso no envio de certificado', () => {
    const decision = evaluateStoreFiscalSync({
        current: baseStore,
        next: baseStore,
        hasCertificateUpload: true,
        fiscalModuleEnabled: false,
    })

    assert.deepEqual(decision, { shouldSync: true, requireSuccess: true, reason: 'certificate_upload' })
})

test('evaluateStoreFiscalSync exige sucesso ao alterar emitente ou fiscal de loja com certificado', () => {
    const addressDecision = evaluateStoreFiscalSync({
        current: { ...baseStore, certificate_thumbprint: 'THUMB-123' },
        next: { ...baseStore, street: 'Rua Nova', certificate_thumbprint: 'THUMB-123' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: true,
    })
    assert.deepEqual(addressDecision, { shouldSync: true, requireSuccess: true, reason: 'active_emitter_change' })

    const cscDecision = evaluateStoreFiscalSync({
        current: { ...baseStore, certificate_thumbprint: 'THUMB-123' },
        next: { ...baseStore, csc_producao: 'NOVO-CSC', certificate_thumbprint: 'THUMB-123' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: true,
    })
    assert.deepEqual(cscDecision, { shouldSync: true, requireSuccess: true, reason: 'active_emitter_change' })
})

test('evaluateStoreFiscalSync tenta sem bloquear quando loja sem certificado altera campo fiscal', () => {
    const decision = evaluateStoreFiscalSync({
        current: baseStore,
        next: { ...baseStore, inscricao_estadual: '9999999999' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: true,
    })

    assert.deepEqual(decision, { shouldSync: true, requireSuccess: false, reason: 'fiscal_fields_change' })
})

test('evaluateStoreFiscalSync pula quando loja sem certificado tem módulo fiscal desligado', () => {
    const decision = evaluateStoreFiscalSync({
        current: baseStore,
        next: { ...baseStore, csc_producao: 'NOVO-CSC' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: false,
    })

    assert.deepEqual(decision, { shouldSync: false, requireSuccess: false, reason: 'skip' })
})

test('evaluateStoreFiscalSync pula quando loja sem certificado altera apenas endereço ou nome fantasia', () => {
    const decision = evaluateStoreFiscalSync({
        current: baseStore,
        next: { ...baseStore, name: 'Nova Otica', street: 'Avenida B' },
        hasCertificateUpload: false,
        fiscalModuleEnabled: true,
    })

    assert.deepEqual(decision, { shouldSync: false, requireSuccess: false, reason: 'skip' })
})
