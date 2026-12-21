// ARQUIVO: src/lib/label-generator.ts
import jsPDF from 'jspdf'
import QRCode from 'qrcode'
import { encodeCode128B, sanitizeCode128B } from './code128'

// Label sheet templates (dimensions in mm)
export type LabelTemplate = {
    name: string
    code: string
    layoutMode?: 'sheet' | 'thermal-optical-double'
    flapWidth?: number
    columns: number
    rows: number
    labelWidth: number
    labelHeight: number
    marginTop: number
    marginLeft: number
    gapHorizontal: number
    gapVertical: number
    pageWidth: number
    pageHeight: number
}

export type LabelPrintOptions = {
    offsetX?: number
    offsetY?: number
    labelHeightMm?: number
}

export const LABEL_TEMPLATES: LabelTemplate[] = [
    {
        name: 'Zebra GC420t · Óculos/Gravatinha (95×12mm)',
        code: 'ZEBRA_OTICA_95X12',
        layoutMode: 'thermal-optical-double',
        columns: 1,
        rows: 1,
        labelWidth: 95,
        labelHeight: 12,
        flapWidth: 29.5,
        marginTop: 0,
        marginLeft: 0,
        gapHorizontal: 0,
        gapVertical: 0,
        pageWidth: 95,
        pageHeight: 12
    },
    {
        name: 'Pimaco 6180 (3x10)',
        code: '6180',
        columns: 3,
        rows: 10,
        labelWidth: 25.4,
        labelHeight: 66.7,
        marginTop: 12.7,
        marginLeft: 4.7,
        gapHorizontal: 3.2,
        gapVertical: 0,
        pageWidth: 210,
        pageHeight: 297
    },
    {
        name: 'Pimaco 6080 (3x8)',
        code: '6080',
        columns: 3,
        rows: 8,
        labelWidth: 25.4,
        labelHeight: 33.9,
        marginTop: 12.7,
        marginLeft: 4.7,
        gapHorizontal: 3.2,
        gapVertical: 0,
        pageWidth: 210,
        pageHeight: 297
    },
    {
        name: 'Pimaco 6280 (2x5)',
        code: '6280',
        columns: 2,
        rows: 5,
        labelWidth: 88.9,
        labelHeight: 50.8,
        marginTop: 12.7,
        marginLeft: 12.2,
        gapHorizontal: 8,
        gapVertical: 0,
        pageWidth: 210,
        pageHeight: 297
    },
    {
        name: 'Joalheria 25x10mm (7x29)',
        code: 'JOALHERIA',
        columns: 7,
        rows: 29,
        labelWidth: 25,
        labelHeight: 10,
        marginTop: 3,
        marginLeft: 5,
        gapHorizontal: 2.14,
        gapVertical: 0,
        pageWidth: 210,
        pageHeight: 297
    }
]

export type LabelItem = {
    productName: string
    barcode: string | null
    price: number
    ref: string | null
    quantity: number
}

export const ZEBRA_TEST_ITEMS: LabelItem[] = [
    { productName: 'ARMAÇÃO', barcode: 'VZ2559 C4', price: 199.0, ref: 'VZ2559 C4', quantity: 1 },
    { productName: 'ARMAÇÃO', barcode: 'RB5228 2000', price: 249.9, ref: 'RB5228 2000', quantity: 1 },
    { productName: 'SOLAR', barcode: 'HB90123 C1', price: 389.0, ref: 'HB90123 C1', quantity: 1 },
    { productName: 'ARMAÇÃO', barcode: 'PR14WV 1AB', price: 1290.0, ref: 'PR14WV 1AB', quantity: 1 },
    { productName: 'ARMAÇÃO INF', barcode: '0000123456', price: 149.0, ref: '0000123456', quantity: 1 }
]

const DOT_MM_203_DPI = 25.4 / 203

function formatPriceBRL(price: number): string {
    return `R$ ${Number(price || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`
}

function fitTextToWidth(
    doc: jsPDF,
    text: string,
    maxWidth: number,
    initialFontSize: number,
    minFontSize: number
): { text: string; fontSize: number } {
    let fontSize = initialFontSize
    doc.setFontSize(fontSize)

    while (fontSize > minFontSize && doc.getTextWidth(text) > maxWidth) {
        fontSize = Math.max(minFontSize, Number((fontSize - 0.5).toFixed(1)))
        doc.setFontSize(fontSize)
    }

    if (doc.getTextWidth(text) <= maxWidth) {
        return { text, fontSize }
    }

    let truncated = text
    while (truncated.length > 1 && doc.getTextWidth(truncated + '..') > maxWidth) {
        truncated = truncated.slice(0, -1)
    }
    return { text: truncated.length > 1 ? truncated + '..' : truncated, fontSize }
}

// Vector Code 128B barcode drawing (ISO/IEC 15417)
function drawBarcode(
    doc: jsPDF,
    code: string,
    x: number,
    y: number,
    width: number,
    height: number,
    options?: {
        showText?: boolean
        snapTo203Dpi?: boolean
        textFontSize?: number
    }
) {
    if (!code || code.trim() === '') return

    const encoded = encodeCode128B(code)
    if (!encoded) return

    const showText = options?.showText !== false
    const snapTo203Dpi = options?.snapTo203Dpi === true

    let moduleWidth = width / encoded.totalModules
    if (snapTo203Dpi) {
        const maxIntDots = Math.floor(width / (encoded.totalModules * DOT_MM_203_DPI))
        if (maxIntDots >= 1) {
            moduleWidth = maxIntDots * DOT_MM_203_DPI
        }
    }

    const totalBarcodeWidth = encoded.totalModules * moduleWidth
    const startX = x + Math.max(0, (width - totalBarcodeWidth) / 2)

    doc.setFillColor(0, 0, 0)
    for (const bar of encoded.bars) {
        doc.rect(startX + bar.x * moduleWidth, y, bar.width * moduleWidth, height, 'F')
    }

    if (showText) {
        const fontSize = options?.textFontSize ?? Math.min(6, width * 0.08)
        doc.setFontSize(fontSize)
        doc.setFont('courier', 'normal')
        doc.text(encoded.sanitized, x + width / 2, y + height + fontSize * 0.4, { align: 'center' })
    }
}

async function drawThermalOpticalLabel(
    doc: jsPDF,
    item: LabelItem,
    _pageWidth: number,
    pageHeight: number,
    flapWidth: number,
    codeType: 'barcode' | 'qrcode',
    options: LabelPrintOptions
) {
    const offsetX = options.offsetX ?? 0
    const offsetY = options.offsetY ?? 0

    // Aba Esquerda (0 .. flapWidth): Nome do produto + Preço
    const leftMargin = 3.0
    const leftRightMargin = 1.5
    const leftUsableW = flapWidth - leftMargin - leftRightMargin
    const leftX = offsetX + leftMargin

    doc.setTextColor(0, 0, 0)
    doc.setFont('helvetica', 'bold')
    const rawName = (item.productName || 'ARMAÇÃO').trim().toUpperCase()
    const fittedName = fitTextToWidth(doc, rawName, leftUsableW, 7.5, 5.5)
    doc.setFontSize(fittedName.fontSize)
    doc.text(fittedName.text, leftX, offsetY + Math.max(3.6, pageHeight * 0.35))

    const priceText = formatPriceBRL(item.price)
    doc.setFont('helvetica', 'bold')
    const fittedPrice = fitTextToWidth(doc, priceText, leftUsableW, 8.5, 6.5)
    doc.setFontSize(fittedPrice.fontSize)
    doc.text(fittedPrice.text, leftX, offsetY + pageHeight - Math.max(1.8, pageHeight * 0.17))

    // Aba Direita (flapWidth .. flapWidth * 2): Código de barras / QR + código legível
    const codeValue = (item.barcode || item.ref || '').trim()
    if (!codeValue) return

    const rightX = flapWidth + 1.5 + offsetX
    const rightUsableW = flapWidth - 3.0
    const rightCenterX = flapWidth + flapWidth / 2 + offsetX

    if (codeType === 'qrcode') {
        const qrSize = Math.min(pageHeight - 2.4, 9.5)
        const qrY = offsetY + (pageHeight - qrSize) / 2
        await drawQRCode(doc, codeValue, rightX, qrY, qrSize)

        const textX = rightX + qrSize + 1.2
        const textMaxW = Math.max(4, rightUsableW - qrSize - 1.2)
        doc.setFont('helvetica', 'bold')
        const fittedCode = fitTextToWidth(doc, codeValue, textMaxW, 6.0, 4.0)
        doc.setFontSize(fittedCode.fontSize)
        doc.text(fittedCode.text, textX, offsetY + pageHeight / 2 + 1.0)
    } else {
        const barcodeY = offsetY + Math.max(1.0, pageHeight * 0.1)
        const barcodeHeight = Math.max(4.5, pageHeight * 0.48)
        drawBarcode(doc, codeValue, rightX, barcodeY, rightUsableW, barcodeHeight, {
            showText: false,
            snapTo203Dpi: true
        })

        doc.setFont('helvetica', 'bold')
        const fittedCode = fitTextToWidth(doc, codeValue, rightUsableW, 6.5, 4.5)
        doc.setFontSize(fittedCode.fontSize)
        doc.text(fittedCode.text, rightCenterX, offsetY + pageHeight - Math.max(1.4, pageHeight * 0.14), {
            align: 'center'
        })
    }
}

async function drawQRCode(doc: jsPDF, code: string, x: number, y: number, size: number) {
    if (!code || code.trim() === '') return

    try {
        const qrDataUrl = await QRCode.toDataURL(code, {
            margin: 0,
            errorCorrectionLevel: 'M', // Médio, bom equilíbrio de tamanho e dados
            color: {
                dark: '#000000',
                light: '#FFFFFF'
            }
        })
        doc.addImage(qrDataUrl, 'PNG', x, y, size, size)
    } catch (err) {
        console.error('Error generating QR code:', err)
    }
}

async function drawLabelContent(
    doc: jsPDF,
    item: LabelItem,
    x: number,
    y: number,
    width: number,
    height: number,
    codeType: 'barcode' | 'qrcode' = 'barcode'
) {
    const padding = 1
    const innerX = x + padding
    const innerY = y + padding
    const innerW = width - padding * 2
    const innerH = height - padding * 2

    // Product name (top)
    const nameFontSize = Math.min(7, innerW * 0.1)
    doc.setFontSize(nameFontSize)
    doc.setFont('helvetica', 'bold')

    const maxChars = Math.floor(innerW / (nameFontSize * 0.22))
    const truncatedName = item.productName.length > maxChars
        ? item.productName.substring(0, maxChars - 2) + '..'
        : item.productName

    doc.text(truncatedName, innerX + innerW / 2, innerY + nameFontSize * 0.4, { align: 'center' })

    // Reference (if exists)
    let refOffset = 0
    if (item.ref) {
        refOffset = nameFontSize * 0.45
        doc.setFontSize(Math.max(4, nameFontSize - 2))
        doc.setFont('helvetica', 'normal')
        doc.text(`Ref: ${item.ref}`, innerX + innerW / 2, innerY + nameFontSize * 0.4 + refOffset, { align: 'center' })
    }

    // Barcode (middle)
    if (item.barcode) {
        if (codeType === 'qrcode') {
            const qrSize = Math.min(innerW * 0.45, innerH * 0.45) // Define um quadrado
            const qrX = innerX + (innerW - qrSize) / 2
            const qrY = innerY + nameFontSize * 0.7 + refOffset + 0.5
            await drawQRCode(doc, item.barcode, qrX, qrY, qrSize)
        } else {
            const barcodeY = innerY + nameFontSize * 0.6 + refOffset + 1
            const barcodeHeight = Math.min(innerH * 0.35, 8)
            drawBarcode(doc, item.barcode, innerX + 1, barcodeY, innerW - 2, barcodeHeight)
        }
    }

    // Price (bottom)
    const priceFontSize = Math.min(9, innerW * 0.12)
    doc.setFontSize(priceFontSize)
    doc.setFont('helvetica', 'bold')
    const priceText = `R$ ${item.price.toFixed(2).replace('.', ',')}`
    doc.text(priceText, innerX + innerW / 2, innerY + innerH - 1, { align: 'center' })
}

export async function generateLabelsPDF(
    items: LabelItem[],
    template: LabelTemplate,
    startPosition: number = 1,
    codeType: 'barcode' | 'qrcode' = 'barcode',
    options: LabelPrintOptions = {}
): Promise<Buffer> {
    const isThermalOptical = template.layoutMode === 'thermal-optical-double'
    const effectiveHeight = isThermalOptical && options.labelHeightMm
        ? options.labelHeightMm
        : template.pageHeight
    const orientation: 'portrait' | 'landscape' = template.pageWidth > effectiveHeight ? 'landscape' : 'portrait'

    const doc = new jsPDF({
        orientation,
        unit: 'mm',
        format: [template.pageWidth, effectiveHeight]
    })

    // Flatten items into individual labels
    const allLabels: LabelItem[] = []
    for (const item of items) {
        for (let i = 0; i < item.quantity; i++) {
            allLabels.push(item)
        }
    }

    if (isThermalOptical) {
        const flapWidth = template.flapWidth ?? 29.5
        for (let labelIdx = 0; labelIdx < allLabels.length; labelIdx++) {
            if (labelIdx > 0) {
                doc.addPage([template.pageWidth, effectiveHeight], orientation)
            }
            await drawThermalOpticalLabel(
                doc,
                allLabels[labelIdx],
                template.pageWidth,
                effectiveHeight,
                flapWidth,
                codeType,
                options
            )
        }
        return Buffer.from(doc.output('arraybuffer'))
    }

    const labelsPerPage = template.columns * template.rows
    let currentPosition = startPosition - 1 // 0-indexed

    let isFirstPage = true

    for (let labelIdx = 0; labelIdx < allLabels.length; labelIdx++) {
        // Check if we need a new page
        if (currentPosition >= labelsPerPage) {
            doc.addPage()
            currentPosition = 0
            isFirstPage = false
        } else if (labelIdx === 0 && !isFirstPage) {
            doc.addPage()
        }

        // Calculate row and column
        const col = currentPosition % template.columns
        const row = Math.floor(currentPosition / template.columns)

        // Calculate position
        const x = template.marginLeft + col * (template.labelWidth + template.gapHorizontal)
        const y = template.marginTop + row * (template.labelHeight + template.gapVertical)

        // Draw label content
        await drawLabelContent(doc, allLabels[labelIdx], x, y, template.labelWidth, template.labelHeight, codeType)

        currentPosition++
    }

    return Buffer.from(doc.output('arraybuffer'))
}

function sanitizeZplText(text: string): string {
    return text.replace(/[\^~]/g, ' ').replace(/[\r\n]+/g, ' ').trim()
}

export function generateZebraZPL(
    items: LabelItem[],
    options: LabelPrintOptions = {}
): string {
    const DOTS_PER_MM = 8 // 203 dpi
    const heightMm = options.labelHeightMm ?? 12
    const offsetXDots = Math.round((options.offsetX ?? 0) * DOTS_PER_MM)
    const offsetYDots = Math.round((options.offsetY ?? 0) * DOTS_PER_MM)
    const labelLengthDots = Math.round(heightMm * DOTS_PER_MM)
    const flapWidthDots = Math.round(29.5 * DOTS_PER_MM) // 236 dots

    const nameYDots = Math.max(8, Math.round(heightMm * 0.14 * DOTS_PER_MM))
    const priceYDots = Math.max(nameYDots + 26, Math.round(heightMm * 0.56 * DOTS_PER_MM))
    const barYDots = Math.max(6, Math.round(heightMm * 0.10 * DOTS_PER_MM))
    const barHeightDots = Math.max(36, Math.round(heightMm * 0.48 * DOTS_PER_MM))
    const codeTextYDots = Math.min(labelLengthDots - 20, barYDots + barHeightDots + 6)

    const blocks: string[] = []

    for (const item of items) {
        const qty = Math.max(0, Math.floor(item.quantity || 0))
        const rawName = sanitizeZplText((item.productName || 'ARMAÇÃO').toUpperCase())
        const priceText = sanitizeZplText(formatPriceBRL(item.price))
        const codeValue = sanitizeCode128B(item.barcode || item.ref || '')
        const codeDisplay = sanitizeZplText((item.barcode || item.ref || '').trim())

        for (let i = 0; i < qty; i++) {
            const lines: string[] = [
                '^XA',
                '^CI28',
                '^PW760',
                `^LL${labelLengthDots}`,
                `^LH${offsetXDots},${offsetYDots}`,
                `^FO24,${nameYDots}^A0N,22,22^FB200,1,0,L^FD${rawName}^FS`,
                `^FO24,${priceYDots}^A0N,26,26^FB200,1,0,L^FD${priceText}^FS`
            ]

            if (codeValue) {
                const encoded = encodeCode128B(codeValue)
                const moduleWidthDots = encoded && encoded.totalModules * 2 <= 212 ? 2 : 1
                const barWidthDots = encoded ? encoded.totalModules * moduleWidthDots : 160
                const barXDots = flapWidthDots + Math.max(12, Math.round((flapWidthDots - barWidthDots) / 2))

                lines.push(
                    `^BY${moduleWidthDots},2,${barHeightDots}`,
                    `^FO${barXDots},${barYDots}^BCN,${barHeightDots},N,N,N^FD${codeValue}^FS`,
                    `^FO${flapWidthDots + 12},${codeTextYDots}^A0N,18,18^FB212,1,0,C^FD${codeDisplay}^FS`
                )
            }

            lines.push('^XZ')
            blocks.push(lines.join('\n'))
        }
    }

    return blocks.join('\n')
}
