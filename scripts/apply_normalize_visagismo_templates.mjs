import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const BACKUP_FILE = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(repoRoot, 'tmp', 'backups', 'global_visagismo_frame_templates-20261203-195450.json')

const DRYRUN_FILE = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(repoRoot, 'tmp', 'backups', 'global_visagismo_frame_templates-normalized-dryrun.json')

const LAYERS = ['outerRight', 'innerRight', 'outerLeft', 'innerLeft', 'secondaryRight', 'secondaryLeft', 'bridge']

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
  return typeof value === 'object' && value !== null && Number.isFinite(value.x) && Number.isFinite(value.y)
}

function extractPoints(layer) {
  if (Array.isArray(layer)) return layer.filter(isPoint).map((p) => ({ x: p.x, y: p.y }))
  if (layer && typeof layer === 'object' && Array.isArray(layer.points)) {
    return layer.points.filter(isPoint).map((p) => ({ x: p.x, y: p.y }))
  }
  return []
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
    if (d0 <= 3.0 && dEnd <= 3.0) return (p0.y + pEnd.y) / 2
    if (d0 <= 3.0) return p0.y
    if (dEnd <= 3.0) return pEnd.y
  }
  if (bridgeLayer.length > 0) {
    const ys = bridgeLayer.map((p) => p.y)
    return (Math.min(...ys) + Math.max(...ys)) / 2
  }
  return fallbackY
}

function measureRow(row) {
  const cal = row.calibration && typeof row.calibration === 'object' ? row.calibration : {}
  const vbWidth = Number(row.viewbox_width) || 140
  const vbHeight = Number(row.viewbox_height) || 60
  const axisX = Number.isFinite(cal.symmetryAxisX) ? cal.symmetryAxisX : vbWidth / 2
  const layers = extractAllLayers(row)
  const visual = fullVisualPoints(layers, axisX)
  const bounds = getBounds(visual)
  const bridgeY = detectBridgeY(layers.outerRight, layers.bridge, axisX, (bounds.minY + bounds.maxY) / 2)
  const clipped = bounds.minX < 0 || bounds.maxX > vbWidth || bounds.minY < 0 || bounds.maxY > vbHeight
  return {
    slug: row.slug,
    realWidthMm: row.real_width_mm,
    viewBox: `${vbWidth}x${vbHeight}`,
    outerW: Number(bounds.width.toFixed(2)),
    bridgeY: Number(bridgeY.toFixed(2)),
    clipped,
  }
}

async function main() {
  const backup = JSON.parse(readFileSync(BACKUP_FILE, 'utf8'))
  const dryrun = JSON.parse(readFileSync(DRYRUN_FILE, 'utf8'))

  if (!Array.isArray(backup.rows) || backup.rows.length !== backup.rowCount) {
    throw new Error('Backup invalido: contagem de linhas inconsistente.')
  }

  const computedHash = createHash('sha256').update(JSON.stringify(backup.rows)).digest('hex')
  if (computedHash !== backup.sha256) {
    throw new Error(`SHA-256 do backup nao confere (esperado ${backup.sha256}, obtido ${computedHash}).`)
  }

  if (!Array.isArray(dryrun.rows) || dryrun.rows.length !== backup.rows.length) {
    throw new Error('Dry-run invalido: quantidade de linhas difere do backup.')
  }

  const backupKeySet = new Set(backup.rows.map((r) => `${r.id}::${r.slug}`))
  for (const row of dryrun.rows) {
    if (!backupKeySet.has(`${row.id}::${row.slug}`)) {
      throw new Error(`Linha do dry-run nao corresponde ao backup: ${row.id} (${row.slug})`)
    }
  }

  const { data: liveKeys, error: listError } = await supabase
    .from('global_visagismo_frame_templates')
    .select('id, slug')
    .order('sort_order', { ascending: true })

  if (listError) {
    throw new Error(`Falha ao consultar linhas atuais: ${listError.message}`)
  }

  if (!liveKeys || liveKeys.length !== backup.rows.length) {
    throw new Error(`Quantidade de linhas no banco (${liveKeys?.length ?? 0}) difere do backup (${backup.rows.length}).`)
  }

  for (const live of liveKeys) {
    if (!backupKeySet.has(`${live.id}::${live.slug}`)) {
      throw new Error(`Divergencia de id/slug no banco: ${live.id} (${live.slug})`)
    }
  }

  let updatedCount = 0
  for (const row of dryrun.rows) {
    const { error: updateError } = await supabase
      .from('global_visagismo_frame_templates')
      .update({
        real_width_mm: row.real_width_mm,
        viewbox_width: row.viewbox_width,
        viewbox_height: row.viewbox_height,
        calibration: row.calibration,
        source_paths: row.source_paths,
        generated_paths: row.generated_paths,
        preview_svg_path: row.preview_svg_path,
      })
      .eq('id', row.id)

    if (updateError) {
      throw new Error(`Falha ao atualizar ${row.slug} (${row.id}): ${updateError.message}`)
    }
    updatedCount += 1
  }

  const { data: verifiedRows, error: verifyError } = await supabase
    .from('global_visagismo_frame_templates')
    .select('*')
    .order('sort_order', { ascending: true })

  if (verifyError) {
    throw new Error(`Falha ao reler registros apos update: ${verifyError.message}`)
  }

  const summary = verifiedRows.map(measureRow)
  console.table(summary)

  const invalid = summary.filter(
    (item) =>
      item.realWidthMm !== 172 ||
      item.viewBox !== '140x60' ||
      Math.abs(item.outerW - 104) > 0.1 ||
      Math.abs(item.bridgeY - 26.5) > 0.1 ||
      item.clipped,
  )

  console.log(`BACKUP_SHA256_OK: ${computedHash}`)
  console.log(`UPDATED_COUNT: ${updatedCount}`)
  console.log(`VERIFIED_ROWS: ${summary.length}`)
  console.log(`INVALID_COUNT: ${invalid.length}`)

  if (invalid.length > 0) {
    console.error('Registros fora da especificacao:', JSON.stringify(invalid))
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err.message || err)
  process.exit(1)
})
