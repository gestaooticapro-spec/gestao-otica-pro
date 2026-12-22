import test from 'node:test'
import assert from 'node:assert/strict'
import { BitArray, Code128Reader } from '@zxing/library'
import { CODE128_PATTERNS, encodeCode128B, sanitizeCode128B } from '../src/lib/code128'
import {
    generateLabelsPDF,
    generateZebraZPL,
    LABEL_TEMPLATES,
    LabelItem
} from '../src/lib/label-generator'
import {
    buildSmartBarcodePrefix,
    computeNextSmartBarcode,
    isMissingBarcode
} from '../src/lib/smart-barcode'

const SAMPLE_ITEMS: LabelItem[] = [
    { productName: 'ARMAÇÃO', barcode: 'VZ2559 C4', price: 199.0, ref: 'VZ2559 C4', quantity: 1 },
    { productName: 'ARMAÇÃO', barcode: 'RB5228 2000', price: 249.9, ref: 'RB5228 2000', quantity: 1 },
    { productName: 'SOLAR', barcode: 'HB90123 C1', price: 389.0, ref: 'HB90123 C1', quantity: 1 },
    { productName: 'ARMAÇÃO', barcode: 'PR14WV 1AB', price: 1290.0, ref: 'PR14WV 1AB', quantity: 1 },
    { productName: 'PANTHEON RECEITUARIO MODELO LONGO', barcode: '12.00000.26.008', price: 299.0, ref: '12.00000.26.008', quantity: 1 }
]

function decodeModulesWithZxing(modules: boolean[]): string {
    const quietZone = 10
    const total = quietZone + modules.length + quietZone
    const row = new BitArray(total)

    for (let i = 0; i < modules.length; i++) {
        if (modules[i]) {
            row.set(quietZone + i)
        }
    }

    const reader = new Code128Reader()
    const result = reader.decodeRow(0, row, new Map())
    return result.getText()
}

test('CODE128_PATTERNS has 107 valid ISO/IEC 15417 entries', () => {
    assert.equal(CODE128_PATTERNS.length, 107)

    for (let i = 0; i <= 105; i++) {
        const pattern = CODE128_PATTERNS[i]
        assert.equal(pattern.length, 6, `pattern ${i} should have 6 digits`)
        const sum = [...pattern].reduce((acc, ch) => acc + Number(ch), 0)
        assert.equal(sum, 11, `pattern ${i} should sum to 11`)
    }

    const stop = CODE128_PATTERNS[106]
    assert.equal(stop, '2331112')
    assert.equal([...stop].reduce((acc, ch) => acc + Number(ch), 0), 13)
})

test('encodeCode128B round-trips sample store barcodes via zxing', () => {
    for (const item of SAMPLE_ITEMS) {
        assert.ok(item.barcode, `item ${item.productName} must have barcode`)
        const encoded = encodeCode128B(item.barcode)
        assert.ok(encoded, `failed to encode ${item.barcode}`)
        assert.equal(encoded.sanitized, item.barcode)
        const decoded = decodeModulesWithZxing(encoded.modules)
        assert.equal(decoded, item.barcode)
    }
})

test('encodeCode128B round-trips all printable ASCII 32..126 via zxing', () => {
    const chars: string[] = []
    for (let code = 32; code <= 126; code++) {
        chars.push(String.fromCharCode(code))
    }

    for (let start = 0; start < chars.length; start += 15) {
        const rawChunk = chars.slice(start, start + 15).join('')
        const expected = rawChunk.trim()
        const encoded = encodeCode128B(expected)
        assert.ok(encoded, `failed to encode chunk "${expected}"`)
        const decoded = decodeModulesWithZxing(encoded.modules)
        assert.equal(decoded, expected)
    }
})

test('sanitizeCode128B strips accents and non-printable characters', () => {
    assert.equal(sanitizeCode128B('  ARMAÇÃO-01\n  '), 'ARMACAO-01')
    assert.equal(encodeCode128B('   '), null)
})

test('generateLabelsPDF produces 5 landscape pages of 95x12mm for Zebra GC420t', async () => {
    const zebraTemplate = LABEL_TEMPLATES.find(t => t.code === 'ZEBRA_OTICA_95X12')
    assert.ok(zebraTemplate, 'ZEBRA_OTICA_95X12 template must exist')

    const pdfBuffer = await generateLabelsPDF(SAMPLE_ITEMS, zebraTemplate, 1, 'barcode')
    assert.ok(pdfBuffer.length > 500)

    const pdfText = pdfBuffer.toString('latin1')
    const pageMatches = pdfText.match(/\/Type\s*\/Page\b(?!s)/g) ?? []
    assert.equal(pageMatches.length, 5, 'PDF should contain exactly 5 pages')

    const mediaBoxes = [...pdfText.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
    assert.ok(mediaBoxes.length >= 1, 'PDF should expose MediaBox dimensions')

    const expectedWidthPt = (95 / 25.4) * 72   // ~269.29 pt
    const expectedHeightPt = (12 / 25.4) * 72  // ~34.02 pt

    for (const match of mediaBoxes) {
        const widthPt = Number(match[1])
        const heightPt = Number(match[2])
        assert.ok(
            Math.abs(widthPt - expectedWidthPt) < 0.5,
            `expected width ~${expectedWidthPt.toFixed(2)}pt, got ${widthPt}`
        )
        assert.ok(
            Math.abs(heightPt - expectedHeightPt) < 0.5,
            `expected height ~${expectedHeightPt.toFixed(2)}pt, got ${heightPt}`
        )
    }
})

test('generateZebraZPL generates valid blocks and caps long product names at 21 chars', () => {
    const zpl = generateZebraZPL(SAMPLE_ITEMS)
    const startCount = (zpl.match(/\^XA/g) ?? []).length
    const endCount = (zpl.match(/\^XZ/g) ?? []).length

    assert.equal(startCount, 5)
    assert.equal(endCount, 5)
    assert.ok(zpl.includes('ARMAÇÃO'))
    assert.ok(zpl.includes('R$ 199,00'))
    assert.ok(zpl.includes('R$ 1.290,00'))
    assert.ok(zpl.includes('12.00000.26.008'))
    assert.ok(zpl.includes('^BCN'))

    // Verify long name was shortened to <= 21 characters and uses smaller font
    assert.ok(zpl.includes('^A0N,18,14^FB200,1,0,L^FDPANTHEON RECEITUARIO^FS'))
    assert.ok(!zpl.includes('PANTHEON RECEITUARIO MODELO LONGO'))
})

test('isMissingBarcode detects empty and placeholder GTIN values', () => {
    assert.equal(isMissingBarcode(null), true)
    assert.equal(isMissingBarcode(undefined), true)
    assert.equal(isMissingBarcode(''), true)
    assert.equal(isMissingBarcode('   '), true)
    assert.equal(isMissingBarcode('SEM GTIN'), true)
    assert.equal(isMissingBarcode('sem gtin'), true)
    assert.equal(isMissingBarcode('S/ GTIN'), true)
    assert.equal(isMissingBarcode('12.00000.26.008'), false)
    assert.equal(isMissingBarcode('VZ2559 C4'), false)
})

test('buildSmartBarcodePrefix matches system MM.CUSTO.AA. convention', () => {
    const refDate = new Date(2026, 11, 22) // Dezembro de 2026
    assert.equal(buildSmartBarcodePrefix(null, refDate), '12.00000.26.')
    assert.equal(buildSmartBarcodePrefix(0, refDate), '12.00000.26.')
    assert.equal(buildSmartBarcodePrefix(45.5, refDate), '12.4550.26.')
    assert.equal(buildSmartBarcodePrefix(19.99, refDate), '12.1999.26.')
})

test('computeNextSmartBarcode avoids gaps and allocates unique batch codes', () => {
    const prefix = '12.4550.26.'
    assert.equal(computeNextSmartBarcode(prefix, []), '12.4550.26.001')
    assert.equal(
        computeNextSmartBarcode(prefix, ['12.4550.26.001', '12.4550.26.003']),
        '12.4550.26.004'
    )

    const allocated = new Set<string>(['12.4550.26.001'])
    const batch: string[] = []
    for (let i = 0; i < 5; i++) {
        const next = computeNextSmartBarcode(prefix, allocated)
        assert.equal(allocated.has(next), false)
        allocated.add(next)
        batch.push(next)
    }

    assert.deepEqual(batch, [
        '12.4550.26.002',
        '12.4550.26.003',
        '12.4550.26.004',
        '12.4550.26.005',
        '12.4550.26.006'
    ])
})
