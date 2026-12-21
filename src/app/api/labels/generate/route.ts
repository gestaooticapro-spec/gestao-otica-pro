// API Route para gerar PDF ou ZPL de etiquetas
// Caminho: src/app/api/labels/generate/route.ts

import { NextRequest, NextResponse } from 'next/server'
import {
    generateLabelsPDF,
    generateZebraZPL,
    LABEL_TEMPLATES,
    LabelItem,
    LabelPrintOptions,
    ZEBRA_TEST_ITEMS
} from '@/lib/label-generator'

function clampNumber(value: unknown, min: number, max: number): number | undefined {
    if (value === undefined || value === null || value === '') return undefined
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return undefined
    return Math.min(max, Math.max(min, parsed))
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const {
            items,
            templateCode,
            startPosition,
            codeType,
            offsetX,
            offsetY,
            labelHeightMm,
            format,
            useTestItems
        } = body as {
            items?: LabelItem[]
            templateCode: string
            startPosition?: number
            codeType?: 'barcode' | 'qrcode'
            offsetX?: number
            offsetY?: number
            labelHeightMm?: number
            format?: 'pdf' | 'zpl'
            useTestItems?: boolean
        }

        const template = LABEL_TEMPLATES.find(t => t.code === templateCode)
        if (!template) {
            return NextResponse.json({ error: 'Template não encontrado.' }, { status: 400 })
        }

        const isThermalOptical = template.layoutMode === 'thermal-optical-double'
        const effectiveItems = useTestItems && isThermalOptical
            ? ZEBRA_TEST_ITEMS
            : (items ?? [])

        if (effectiveItems.length === 0) {
            return NextResponse.json({ error: 'Nenhum item para imprimir.' }, { status: 400 })
        }

        const printOptions: LabelPrintOptions = {
            offsetX: clampNumber(offsetX, -10, 10),
            offsetY: clampNumber(offsetY, -10, 10),
            labelHeightMm: clampNumber(labelHeightMm, 8, 30)
        }

        if (format === 'zpl') {
            if (!isThermalOptical) {
                return NextResponse.json({ error: 'Formato ZPL disponível apenas para modelos Zebra térmicos.' }, { status: 400 })
            }
            const zplContent = generateZebraZPL(effectiveItems, printOptions)
            return new NextResponse(zplContent, {
                headers: {
                    'Content-Type': 'text/plain; charset=utf-8',
                    'Content-Disposition': 'attachment; filename=etiquetas-zebra.zpl'
                }
            })
        }

        const defaultCodeType = isThermalOptical ? 'barcode' : 'barcode'
        const pdfBuffer = await generateLabelsPDF(
            effectiveItems,
            template,
            startPosition || 1,
            codeType || defaultCodeType,
            printOptions
        )
        const uint8Array = new Uint8Array(pdfBuffer)

        return new NextResponse(uint8Array, {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': 'inline; filename=etiquetas.pdf'
            }
        })
    } catch (error: any) {
        console.error('Erro ao gerar etiquetas:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
