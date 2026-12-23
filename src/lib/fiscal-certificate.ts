export type CertificateSyncMetadata = {
    thumbprint: string | null
    valid_until: string | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null
}

function readFirstNonEmptyString(
    sources: Array<Record<string, unknown> | null>,
    keys: readonly string[]
): string | null {
    for (const source of sources) {
        if (!source) continue
        for (const key of keys) {
            const raw = source[key]
            if (typeof raw === 'string') {
                const trimmed = raw.trim()
                if (trimmed) return trimmed
            }
        }
    }
    return null
}

function readFirstValidDateString(
    sources: Array<Record<string, unknown> | null>,
    keys: readonly string[]
): string | null {
    for (const source of sources) {
        if (!source) continue
        for (const key of keys) {
            const raw = source[key]
            if (typeof raw !== 'string') continue
            const trimmed = raw.trim()
            if (trimmed && !Number.isNaN(Date.parse(trimmed))) {
                return trimmed
            }
        }
    }
    return null
}

export function extractCertificateSyncMetadata(payload: unknown): CertificateSyncMetadata {
    const root = asRecord(payload)
    if (!root) {
        return { thumbprint: null, valid_until: null }
    }

    const nested = asRecord(root.certificado)
    const sources = nested ? [nested, root] : [root]

    const thumbprint = readFirstNonEmptyString(sources, [
        'thumbprint',
        'serialNumber',
        'serial_number',
        'id',
    ])

    const valid_until = readFirstValidDateString(sources, [
        'data_validade',
        'validUntil',
        'valid_until',
        'not_after',
        'notAfter',
    ])

    return { thumbprint, valid_until }
}

export type StoreFiscalSyncFields = {
    cnpj?: string | null
    razao_social?: string | null
    name?: string | null
    email?: string | null
    inscricao_estadual?: string | null
    cep?: string | null
    street?: string | null
    number?: string | null
    neighborhood?: string | null
    city?: string | null
    state?: string | null
    codigo_municipio_ibge?: string | null
    regime_tributario?: string | null
    csc_homologacao?: string | null
    csc_id_homologacao?: string | null
    csc_producao?: string | null
    csc_id_producao?: string | null
    certificate_thumbprint?: string | null
}

export type StoreFiscalSyncInput = {
    current: StoreFiscalSyncFields
    next: StoreFiscalSyncFields
    hasCertificateUpload: boolean
    fiscalModuleEnabled: boolean
}

export type StoreFiscalSyncDecision = {
    shouldSync: boolean
    requireSuccess: boolean
    reason: 'certificate_upload' | 'active_emitter_change' | 'fiscal_fields_change' | 'skip'
}

const normText = (value: unknown) => String(value ?? '').trim()
const normDigits = (value: unknown) => String(value ?? '').replace(/\D/g, '')
const normState = (value: unknown) => String(value ?? '').trim().toUpperCase()
const normRegime = (value: unknown) => String(value ?? '').trim() || '1'

export function evaluateStoreFiscalSync(input: StoreFiscalSyncInput): StoreFiscalSyncDecision {
    if (input.hasCertificateUpload) {
        return { shouldSync: true, requireSuccess: true, reason: 'certificate_upload' }
    }

    const nextCnpj = normDigits(input.next.cnpj)
    if (!nextCnpj) {
        return { shouldSync: false, requireSuccess: false, reason: 'skip' }
    }

    const fiscalFieldsChanged =
        normDigits(input.current.cnpj) !== nextCnpj ||
        normText(input.current.razao_social) !== normText(input.next.razao_social) ||
        normDigits(input.current.inscricao_estadual) !== normDigits(input.next.inscricao_estadual) ||
        normRegime(input.current.regime_tributario) !== normRegime(input.next.regime_tributario) ||
        normText(input.current.csc_homologacao) !== normText(input.next.csc_homologacao) ||
        normText(input.current.csc_id_homologacao) !== normText(input.next.csc_id_homologacao) ||
        normText(input.current.csc_producao) !== normText(input.next.csc_producao) ||
        normText(input.current.csc_id_producao) !== normText(input.next.csc_id_producao)

    const emitterProfileChanged =
        normText(input.current.name) !== normText(input.next.name) ||
        normText(input.current.email) !== normText(input.next.email) ||
        normDigits(input.current.cep) !== normDigits(input.next.cep) ||
        normText(input.current.street) !== normText(input.next.street) ||
        normText(input.current.number) !== normText(input.next.number) ||
        normText(input.current.neighborhood) !== normText(input.next.neighborhood) ||
        normText(input.current.city) !== normText(input.next.city) ||
        normState(input.current.state) !== normState(input.next.state) ||
        normDigits(input.current.codigo_municipio_ibge) !== normDigits(input.next.codigo_municipio_ibge)

    const hasConfiguredCertificate = Boolean(normText(input.current.certificate_thumbprint))

    if (hasConfiguredCertificate && (fiscalFieldsChanged || emitterProfileChanged)) {
        return { shouldSync: true, requireSuccess: true, reason: 'active_emitter_change' }
    }

    if (!hasConfiguredCertificate && input.fiscalModuleEnabled && fiscalFieldsChanged) {
        return { shouldSync: true, requireSuccess: false, reason: 'fiscal_fields_change' }
    }

    return { shouldSync: false, requireSuccess: false, reason: 'skip' }
}
