export function isMissingBarcode(code: string | null | undefined): boolean {
    const normalized = (code || '').trim().toUpperCase()
    return normalized === '' || normalized === 'SEM GTIN' || normalized === 'S/ GTIN'
}

export function buildSmartBarcodePrefix(
    costPrice: number | null | undefined,
    referenceDate: Date = new Date()
): string {
    const mm = String(referenceDate.getMonth() + 1).padStart(2, '0')
    const yy = String(referenceDate.getFullYear()).slice(-2)
    const numericCost = Number(costPrice)
    const custoRaw = Number.isFinite(numericCost) && numericCost > 0
        ? String(Math.round(numericCost * 100))
        : '00000'
    return `${mm}.${custoRaw}.${yy}.`
}

export function computeNextSmartBarcode(
    prefix: string,
    existingCodes: Iterable<string>
): string {
    const prefixUpper = prefix.toUpperCase()
    const used = new Set<string>()
    let maxSeq = 0

    for (const raw of existingCodes) {
        if (!raw) continue
        const normalized = String(raw).trim().toUpperCase()
        if (!normalized) continue
        used.add(normalized)

        if (normalized.startsWith(prefixUpper)) {
            const suffix = normalized.slice(prefixUpper.length)
            if (/^\d+$/.test(suffix)) {
                const parsed = Number.parseInt(suffix, 10)
                if (Number.isFinite(parsed) && parsed > maxSeq) {
                    maxSeq = parsed
                }
            }
        }
    }

    let seq = maxSeq + 1
    while (used.has(`${prefixUpper}${String(seq).padStart(3, '0')}`)) {
        seq++
    }

    return `${prefix}${String(seq).padStart(3, '0')}`
}
