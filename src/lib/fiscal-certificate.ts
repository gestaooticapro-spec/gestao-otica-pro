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
