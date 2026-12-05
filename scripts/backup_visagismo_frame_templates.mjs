import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

dotenv.config({ path: path.join(repoRoot, '.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Variaveis de ambiente do Supabase ausentes em .env.local.')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function isPoint(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y)
  )
}

function extractPoints(layer) {
  if (Array.isArray(layer)) return layer.filter(isPoint)
  if (layer && typeof layer === 'object' && Array.isArray(layer.points)) {
    return layer.points.filter(isPoint)
  }
  return []
}

function mirrorPoints(points, axisX) {
  return points.map((p) => ({ x: axisX * 2 - p.x, y: p.y }))
}

function makeMirroredFull(points, axisX) {
  if (points.length < 2) return points
  const firstDist = Math.abs(points[0].x - axisX)
  const lastDist = Math.abs(points[points.length - 1].x - axisX)
  const rightHalf = firstDist < lastDist ? [...points].reverse() : points
  const leftHalf = mirrorPoints(rightHalf, axisX).reverse()
  return [...rightHalf, ...leftHalf.slice(1)]
}

function analyzeRow(row) {
  const cal = row.calibration && typeof row.calibration === 'object' ? row.calibration : {}
  const leftEdge = isPoint(cal.leftEdge) ? cal.leftEdge : null
  const rightEdge = isPoint(cal.rightEdge) ? cal.rightEdge : null
  const axisX = Number.isFinite(cal.symmetryAxisX)
    ? cal.symmetryAxisX
    : leftEdge && rightEdge
      ? (leftEdge.x + rightEdge.x) / 2
      : (Number(row.viewbox_width ?? 140) / 2)

  const sp = row.source_paths && typeof row.source_paths === 'object' ? row.source_paths : {}
  const outerRight = extractPoints(sp.outerRight)
  const innerRight = extractPoints(sp.innerRight)
  const fullOuter = outerRight.length > 1 ? makeMirroredFull(outerRight, axisX) : []

  const allPts = fullOuter.length > 0 ? fullOuter : innerRight
  let bounds = null
  if (allPts.length > 0) {
    const xs = allPts.map((p) => p.x)
    const ys = allPts.map((p) => p.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    bounds = {
      minX: Number(minX.toFixed(2)),
      maxX: Number(maxX.toFixed(2)),
      minY: Number(minY.toFixed(2)),
      maxY: Number(maxY.toFixed(2)),
      width: Number((maxX - minX).toFixed(2)),
      height: Number((maxY - minY).toFixed(2)),
      centerY: Number(((minY + maxY) / 2).toFixed(2)),
    }
  }

  // Estimate nasal bridge Y from outerRight endpoints nearest to symmetry axis
  let bridgeTopY = null
  let bridgeBottomY = null
  let bridgeMidY = null
  if (outerRight.length >= 2) {
    const nearAxis = [...outerRight]
      .sort((a, b) => Math.abs(a.x - axisX) - Math.abs(b.x - axisX))
      .slice(0, 4)
      .filter((p) => Math.abs(p.x - axisX) <= 6)
    const candidate = nearAxis.length >= 2 ? nearAxis : [outerRight[0], outerRight[outerRight.length - 1]]
    const ys = candidate.map((p) => p.y)
    bridgeTopY = Number(Math.min(...ys).toFixed(2))
    bridgeBottomY = Number(Math.max(...ys).toFixed(2))
    bridgeMidY = Number(((bridgeTopY + bridgeBottomY) / 2).toFixed(2))
  }

  return {
    slug: row.slug,
    name: row.name,
    active: row.is_active,
    realWidthMm: row.real_width_mm,
    viewBox: `${row.viewbox_width ?? 140}x${row.viewbox_height ?? 60}`,
    outerW: bounds?.width ?? null,
    outerH: bounds?.height ?? null,
    yRange: bounds ? `${bounds.minY}..${bounds.maxY}` : null,
    centerY: bounds?.centerY ?? null,
    bridgeTopY,
    bridgeBottomY,
    bridgeMidY,
    edgeY: leftEdge && rightEdge ? Number(((leftEdge.y + rightEdge.y) / 2).toFixed(2)) : null,
  }
}

async function main() {
  const { data, error } = await supabase
    .from('global_visagismo_frame_templates')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  if (error) {
    console.error('Erro ao consultar global_visagismo_frame_templates:', error.message)
    process.exit(1)
  }

  const rows = data ?? []
  const now = new Date()
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('')

  const backupDir = path.join(repoRoot, 'tmp', 'backups')
  mkdirSync(backupDir, { recursive: true })
  const backupPath = path.join(backupDir, `global_visagismo_frame_templates-${stamp}.json`)

  const rowsJson = JSON.stringify(rows)
  const sha256 = createHash('sha256').update(rowsJson).digest('hex')

  const payload = {
    exportedAt: now.toISOString(),
    table: 'global_visagismo_frame_templates',
    rowCount: rows.length,
    sha256,
    rows,
  }

  writeFileSync(backupPath, JSON.stringify(payload, null, 2) + '\n', 'utf8')

  console.log(`BACKUP_FILE: ${backupPath}`)
  console.log(`ROW_COUNT: ${rows.length}`)
  console.log(`SHA256: ${sha256}`)
  console.log('--- GEOMETRY_SUMMARY ---')
  console.table(rows.map(analyzeRow))
}

main().catch((err) => {
  console.error('Falha inesperada no backup:', err instanceof Error ? err.message : String(err))
  process.exit(1)
})
