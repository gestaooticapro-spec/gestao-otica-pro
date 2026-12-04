import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const BACKUP_FILE = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(repoRoot, 'tmp', 'backups', 'global_visagismo_frame_templates-20261203-195450.json')

const VIEW_BOX = { width: 140, height: 60 }
const TARGET_DRAW_WIDTH = 104
const TARGET_CENTER_X = 70
const TARGET_BRIDGE_Y = 26.5
const TARGET_EFFECTIVE_MM = 128
const TARGET_REAL_WIDTH_MM = Math.round((TARGET_EFFECTIVE_MM * VIEW_BOX.width) / TARGET_DRAW_WIDTH) // 172 mm

const LAYERS = ['outerRight', 'innerRight', 'outerLeft', 'innerLeft', 'secondaryRight', 'secondaryLeft', 'bridge']

function isPoint(value) {
  return typeof value === 'object' && value !== null && Number.isFinite(value.x) && Number.isFinite(value.y)
}

function extractPoints(layer) {
  if (Array.isArray(layer)) return layer.filter(isPoint).map((p) => ({ x: p.x, y: p.y }))
  if (layer && typeof layer === 'object' && Array.isArray(layer.points)) {
    return layer.points.filter(isPoint).map((p) => ({ x: p.x, y: p.y }))
  }
  return []
}

function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function mirrorPoints(points, axisX) {
  return points.map((p) => ({ x: axisX * 2 - p.x, y: p.y }))
}

function makeMirroredFullPathPoints(points, axisX) {
  if (points.length === 0) return []
  if (points.length === 1) return points
  const firstDist = Math.abs(points[0].x - axisX)
  const lastDist = Math.abs(points[points.length - 1].x - axisX)
  const rightHalf = firstDist < lastDist ? [...points].reverse() : points
  const mirroredLeftHalf = mirrorPoints(rightHalf, axisX).reverse()
  return [...rightHalf, ...mirroredLeftHalf.slice(1)]
}

function pointsToLinePath(points, closed) {
  const body = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')
  return closed && points.length > 2 ? `${body} Z` : body
}

function pointsToSmoothOpenPath(points) {
  if (points.length < 3) return pointsToLinePath(points, false)
  const commands = [`M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`]
  commands.push(`L ${midpoint(points[0], points[1]).x.toFixed(2)} ${midpoint(points[0], points[1]).y.toFixed(2)}`)
  for (let i = 1; i < points.length - 1; i += 1) {
    const cur = points[i]
    const next = points[i + 1]
    const mid = midpoint(cur, next)
    commands.push(`Q ${cur.x.toFixed(2)} ${cur.y.toFixed(2)} ${mid.x.toFixed(2)} ${mid.y.toFixed(2)}`)
  }
  const last = points[points.length - 1]
  commands.push(`L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`)
  return commands.join(' ')
}

function pointsToSmoothPath(points, closed) {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  if (!closed) return pointsToSmoothOpenPath(points)
  if (points.length < 3) return pointsToLinePath(points, false)
  const first = points[0]
  const last = points[points.length - 1]
  const commands = [`M ${midpoint(last, first).x.toFixed(2)} ${midpoint(last, first).y.toFixed(2)}`]
  points.forEach((cur, i) => {
    const next = points[(i + 1) % points.length]
    const mid = midpoint(cur, next)
    commands.push(`Q ${cur.x.toFixed(2)} ${cur.y.toFixed(2)} ${mid.x.toFixed(2)} ${mid.y.toFixed(2)}`)
  })
  commands.push('Z')
  return commands.join(' ')
}

function getBounds(points) {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
}

function detectBridgeY(outerRight, bridgeLayer, axisX, fallbackY) {
  if (outerRight.length >= 2) {
    const p0 = outerRight[0]
    const pEnd = outerRight[outerRight.length - 1]
    const d0 = Math.abs(p0.x - axisX)
    const dEnd = Math.abs(pEnd.x - axisX)
    if (d0 <= 3.0 && dEnd <= 3.0) {
      return (p0.y + pEnd.y) / 2
    }
    if (d0 <= 3.0) return p0.y
    if (dEnd <= 3.0) return pEnd.y
  }
  if (bridgeLayer.length > 0) {
    const ys = bridgeLayer.map((p) => p.y)
    return (Math.min(...ys) + Math.max(...ys)) / 2
  }
  return fallbackY
}

function extractAllLayers(row) {
  const sp = row.source_paths && typeof row.source_paths === 'object' ? row.source_paths : {}
  const map = {}
  for (const layer of LAYERS) {
    map[layer] = extractPoints(sp[layer])
  }
  return map
}

function fullVisualPoints(layers, axisX) {
  const outerFull = makeMirroredFullPathPoints(layers.outerRight, axisX)
  const innerLeft = layers.innerLeft.length > 0 ? layers.innerLeft : mirrorPoints(layers.innerRight, axisX)
  const secondaryLeft = layers.secondaryLeft.length > 0 ? layers.secondaryLeft : mirrorPoints(layers.secondaryRight, axisX)
  return [...outerFull, ...layers.innerRight, ...innerLeft, ...layers.secondaryRight, ...secondaryLeft, ...layers.bridge]
}

function normalizeRow(row) {
  const cal = row.calibration && typeof row.calibration === 'object' ? row.calibration : {}
  const origAxisX = Number.isFinite(cal.symmetryAxisX)
    ? cal.symmetryAxisX
    : isPoint(cal.leftEdge) && isPoint(cal.rightEdge)
      ? (cal.leftEdge.x + cal.rightEdge.x) / 2
      : VIEW_BOX.width / 2

  const origLayers = extractAllLayers(row)
  const origVisual = fullVisualPoints(origLayers, origAxisX)
  const origBounds = getBounds(origVisual)
  const origBridgeY = detectBridgeY(origLayers.outerRight, origLayers.bridge, origAxisX, (origBounds.minY + origBounds.maxY) / 2)

  const scale = TARGET_DRAW_WIDTH / Math.max(origBounds.width, 0.0001)
  const origCenterX = (origBounds.minX + origBounds.maxX) / 2

  const transform = (p) => ({
    x: Number((TARGET_CENTER_X + (p.x - origCenterX) * scale).toFixed(2)),
    y: Number((TARGET_BRIDGE_Y + (p.y - origBridgeY) * scale).toFixed(2)),
  })

  const nextLayers = {}
  for (const layer of LAYERS) {
    nextLayers[layer] = origLayers[layer].map(transform)
  }

  const nextVisual = fullVisualPoints(nextLayers, TARGET_CENTER_X)
  const nextBounds = getBounds(nextVisual)
  const nextBridgeY = detectBridgeY(nextLayers.outerRight, nextLayers.bridge, TARGET_CENTER_X, TARGET_BRIDGE_Y)

  const construction = row.generated_paths?.construction === 'rimless' || row.generated_paths?.construction === 'semi-rimless'
    ? row.generated_paths.construction
    : 'full-rim'

  const outerFullPoints = makeMirroredFullPathPoints(nextLayers.outerRight, TARGET_CENTER_X)
  const generatedInnerLeft = nextLayers.innerLeft.length > 0
    ? nextLayers.innerLeft
    : mirrorPoints(nextLayers.innerRight, TARGET_CENTER_X)
  const generatedSecondaryLeft = nextLayers.secondaryLeft.length > 0
    ? nextLayers.secondaryLeft
    : mirrorPoints(nextLayers.secondaryRight, TARGET_CENTER_X)

  const leftEdge = { x: Number(nextBounds.minX.toFixed(2)), y: 30 }
  const rightEdge = { x: Number(nextBounds.maxX.toFixed(2)), y: 30 }

  const nextSourcePaths = Object.fromEntries(
    LAYERS.map((layer) => [
      layer,
      {
        points: nextLayers[layer],
        path: pointsToSmoothPath(nextLayers[layer], layer !== 'bridge'),
      },
    ]),
  )

  const nextGeneratedPaths = {
    outerFullPath: pointsToSmoothPath(outerFullPoints, false),
    innerRightPath: pointsToSmoothPath(nextLayers.innerRight, true),
    innerLeftPath: pointsToSmoothPath(generatedInnerLeft, true),
    secondaryRightPath: pointsToSmoothPath(nextLayers.secondaryRight, false),
    secondaryLeftPath: pointsToSmoothPath(generatedSecondaryLeft, false),
    construction,
  }

  const normalizedRow = {
    ...row,
    real_width_mm: TARGET_REAL_WIDTH_MM,
    viewbox_width: VIEW_BOX.width,
    viewbox_height: VIEW_BOX.height,
    calibration: {
      leftEdge,
      rightEdge,
      unitToMm: Number((TARGET_EFFECTIVE_MM / TARGET_DRAW_WIDTH).toFixed(4)),
      symmetryAxisX: TARGET_CENTER_X,
    },
    source_paths: nextSourcePaths,
    generated_paths: nextGeneratedPaths,
    preview_svg_path: nextGeneratedPaths.outerFullPath || null,
  }

  return {
    slug: row.slug,
    name: row.name,
    construction,
    before: {
      realWidthMm: row.real_width_mm,
      effMm: Number(((row.real_width_mm ?? 132) * (origBounds.width / (row.viewbox_width ?? 140))).toFixed(1)),
      width: Number(origBounds.width.toFixed(1)),
      height: Number(origBounds.height.toFixed(1)),
      minY: Number(origBounds.minY.toFixed(1)),
      maxY: Number(origBounds.maxY.toFixed(1)),
      bridgeY: Number(origBridgeY.toFixed(1)),
      generatedPaths: row.generated_paths ?? {},
    },
    after: {
      realWidthMm: TARGET_REAL_WIDTH_MM,
      effMm: Number((TARGET_REAL_WIDTH_MM * (nextBounds.width / VIEW_BOX.width)).toFixed(1)),
      width: Number(nextBounds.width.toFixed(1)),
      height: Number(nextBounds.height.toFixed(1)),
      minY: Number(nextBounds.minY.toFixed(1)),
      maxY: Number(nextBounds.maxY.toFixed(1)),
      bridgeY: Number(nextBridgeY.toFixed(1)),
      clipped: nextBounds.minY < 0.5 || nextBounds.maxY > 59.5,
      generatedPaths: nextGeneratedPaths,
    },
    normalizedRow,
  }
}

function escapeXml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function ensureClosedSvgPath(pathStr) {
  if (!pathStr || typeof pathStr !== 'string') return ''
  const trimmed = pathStr.trim()
  if (!trimmed) return ''
  return /[Zz]\s*$/.test(trimmed) ? trimmed : `${trimmed} Z`
}

function renderFrameBoxSvg(generatedPaths, construction, xOffset, yOffset, boxW, boxH) {
  const sx = boxW / VIEW_BOX.width
  const sy = boxH / VIEW_BOX.height
  const isRimless = construction === 'rimless'
  const isSemi = construction === 'semi-rimless'
  const outerRaw = generatedPaths.outerFullPath || ''
  const outer = ensureClosedSvgPath(outerRaw)
  const ir = ensureClosedSvgPath(generatedPaths.innerRightPath || '')
  const il = ensureClosedSvgPath(generatedPaths.innerLeftPath || '')
  const sr = generatedPaths.secondaryRightPath || ''
  const sl = generatedPaths.secondaryLeftPath || ''

  const fillPath = outer && !isRimless && !isSemi ? [outer, ir, il].filter(Boolean).join(' ') : ''
  const semiFill = outer && isSemi ? outer : ''

  return `
  <g transform="translate(${xOffset}, ${yOffset})">
    <rect x="0" y="0" width="${boxW}" height="${boxH}" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
    <g transform="scale(${sx.toFixed(4)}, ${sy.toFixed(4)})">
      <line x1="18" y1="0" x2="18" y2="60" stroke="#cbd5e1" stroke-width="0.5" stroke-dasharray="2 2"/>
      <line x1="122" y1="0" x2="122" y2="60" stroke="#cbd5e1" stroke-width="0.5" stroke-dasharray="2 2"/>
      <line x1="70" y1="0" x2="70" y2="60" stroke="#94a3b8" stroke-width="0.5" stroke-dasharray="2 2"/>
      <line x1="0" y1="${TARGET_BRIDGE_Y}" x2="140" y2="${TARGET_BRIDGE_Y}" stroke="#0891b2" stroke-width="0.65" stroke-dasharray="3 2"/>
      <line x1="0" y1="30" x2="140" y2="30" stroke="#ef4444" stroke-width="0.75" stroke-dasharray="2 2"/>
      ${ir ? `<path d="${ir}" fill="#bae6fd" fill-opacity="0.28" stroke="none"/>` : ''}
      ${il ? `<path d="${il}" fill="#bae6fd" fill-opacity="0.28" stroke="none"/>` : ''}
      ${fillPath ? `<path d="${fillPath}" fill="#1e293b" fill-opacity="0.82" fill-rule="evenodd" stroke="none"/>` : ''}
      ${semiFill ? `<path d="${semiFill}" fill="#1e293b" fill-opacity="0.52" fill-rule="evenodd" stroke="none"/>` : ''}
      ${outerRaw ? `<path d="${outerRaw}" fill="none" stroke="#0f172a" stroke-width="${isRimless ? 1.5 : 0.9}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${ir ? `<path d="${ir}" fill="none" stroke="#0f172a" stroke-width="${isRimless ? 0.65 : 0.8}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${il ? `<path d="${il}" fill="none" stroke="#0f172a" stroke-width="${isRimless ? 0.65 : 0.8}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${sr ? `<path d="${sr}" fill="none" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${sl ? `<path d="${sl}" fill="none" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    </g>
  </g>`
}

function buildContactSheetSvg(items) {
  const cols = 2
  const rowsCount = Math.ceil(items.length / cols)
  const pad = 20
  const cardW = 620
  const cardH = 158
  const gapX = 18
  const gapY = 14
  const headerH = 68
  const totalW = pad * 2 + cols * cardW + (cols - 1) * gapX
  const totalH = headerH + pad + rowsCount * cardH + (rowsCount - 1) * gapY + pad
  const boxW = 280
  const boxH = 120

  const cards = items.map((item, idx) => {
    const col = idx % cols
    const rowIdx = Math.floor(idx / cols)
    const x = pad + col * (cardW + gapX)
    const y = headerH + rowIdx * (cardH + gapY)
    const deltaY = Number((item.after.bridgeY - item.before.bridgeY).toFixed(1))
    const sign = deltaY >= 0 ? '+' : ''
    return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1"/>
      <text x="14" y="21" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="#f8fafc">${escapeXml(item.name)}</text>
      <text x="606" y="21" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#94a3b8">Ponte Y: ${item.before.bridgeY} → ${item.after.bridgeY} (${sign}${deltaY}) | Efetiva: ${item.before.effMm} → ${item.after.effMm} mm | Y: ${item.after.minY}..${item.after.maxY}</text>
      <text x="14" y="34" font-family="Segoe UI, Arial, sans-serif" font-size="10" font-weight="700" fill="#f87171">ANTES (larg ${item.before.width} | real ${item.before.realWidthMm}mm)</text>
      <text x="326" y="34" font-family="Segoe UI, Arial, sans-serif" font-size="10" font-weight="700" fill="#34d399">DEPOIS (larg ${item.after.width} | real ${item.after.realWidthMm}mm)</text>
      ${renderFrameBoxSvg(item.before.generatedPaths, item.construction, 14, 38, boxW, boxH)}
      ${renderFrameBoxSvg(item.after.generatedPaths, item.construction, 326, 38, boxW, boxH)}
    </g>`
  }).join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <rect x="0" y="0" width="${totalW}" height="${totalH}" fill="#020617"/>
  <text x="20" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="700" fill="#f8fafc">Prévia Dry-Run — Normalização dos 20 Gabaritos de Armações (Antes × Depois)</text>
  <text x="20" y="52" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#cbd5e1">Linha vermelha (y=30): centro dos olhos na Torre  |  Linha ciano (y=${TARGET_BRIDGE_Y}): altura nasal padrão  |  Largura desenhada: ${TARGET_DRAW_WIDTH}u (efetiva ${TARGET_EFFECTIVE_MM} mm com real_width_mm=${TARGET_REAL_WIDTH_MM})</text>
  ${cards}
</svg>`
}

async function main() {
  const backup = JSON.parse(readFileSync(BACKUP_FILE, 'utf8'))
  const results = backup.rows.map(normalizeRow)

  const summary = results.map((r) => ({
    slug: r.slug,
    effMmBefore: r.before.effMm,
    effMmAfter: r.after.effMm,
    wBefore: r.before.width,
    wAfter: r.after.width,
    bridgeBefore: r.before.bridgeY,
    bridgeAfter: r.after.bridgeY,
    yRangeAfter: `${r.after.minY}..${r.after.maxY}`,
    clipped: r.after.clipped,
  }))
  console.table(summary)

  const outDir = path.join(repoRoot, 'tmp', 'backups')
  const dryRunJsonPath = path.join(outDir, 'global_visagismo_frame_templates-normalized-dryrun.json')
  const svgPath = path.join(outDir, 'visagismo-normalizacao-preview.svg')
  const pngPath = path.join(outDir, 'visagismo-normalizacao-preview.png')
  const htmlPath = path.join(outDir, 'visagismo-normalizacao-preview.html')

  writeFileSync(dryRunJsonPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    sourceBackup: BACKUP_FILE,
    parameters: {
      viewBox: VIEW_BOX,
      targetDrawWidth: TARGET_DRAW_WIDTH,
      targetBridgeY: TARGET_BRIDGE_Y,
      targetEffectiveMm: TARGET_EFFECTIVE_MM,
      targetRealWidthMm: TARGET_REAL_WIDTH_MM,
    },
    rows: results.map((r) => r.normalizedRow),
  }, null, 2) + '\n', 'utf8')

  const contactSvg = buildContactSheetSvg(results)
  writeFileSync(svgPath, contactSvg, 'utf8')
  await sharp(Buffer.from(contactSvg)).png({ compressionLevel: 9 }).toFile(pngPath)

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prévia Normalização Gabaritos</title><style>body{margin:0;background:#020617;display:flex;justify-content:center;padding:16px}svg{max-width:100%;height:auto}</style></head><body>${contactSvg}</body></html>`
  writeFileSync(htmlPath, html, 'utf8')

  console.log('DRY_RUN_JSON:', dryRunJsonPath)
  console.log('PREVIEW_PNG:', pngPath)
  console.log('PREVIEW_HTML:', htmlPath)
  console.log('ANY_CLIPPED:', results.some((r) => r.after.clipped))
}

main().catch((err) => {
  console.error('Erro na previa de normalizacao:', err)
  process.exit(1)
})
