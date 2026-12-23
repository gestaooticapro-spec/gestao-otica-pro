import { z } from 'zod'

export const TowerPrescriptionEyeSchema = z.object({
  sphere: z.number().finite().min(-30).max(30).nullable(),
  cylinder: z.number().finite().min(-15).max(15).nullable(),
  axis: z.number().int().min(0).max(180).nullable(),
}).strict()

export const TowerPrescriptionSnapshotSchema = z.object({
  od: TowerPrescriptionEyeSchema,
  oe: TowerPrescriptionEyeSchema,
  addition: z.number().finite().min(0).max(5).nullable(),
}).strict()

export type TowerPrescriptionEye = z.infer<typeof TowerPrescriptionEyeSchema>
export type TowerPrescriptionSnapshot = z.infer<typeof TowerPrescriptionSnapshotSchema>

export type TowerPrescriptionEyeInput = {
  sphere?: number | string | null
  cylinder?: number | string | null
  axis?: number | string | null
}

export type TowerPrescriptionFormInput = {
  od?: TowerPrescriptionEyeInput | null
  oe?: TowerPrescriptionEyeInput | null
  addition?: number | string | null
}

export const TowerAckItemSchema = z.object({
  sessionId: z.string().uuid(),
  localCustomerId: z.string().uuid(),
  expectedUpdatedAt: z.string().datetime({ offset: true }),
}).strict()

export const TowerAckRequestSchema = z.object({
  items: z.array(TowerAckItemSchema).min(1).max(50),
}).strict()

export type TowerAckStatus =
  | 'acked'
  | 'already_downloaded_by_other_device'
  | 'cancelled'
  | 'stale_version'
  | 'customer_mapping_conflict'
  | 'legacy_claim_unverified'
  | 'not_found'

export function normalizeCustomerName(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function normalizePhoneDigits(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length >= 12 && digits.startsWith('55')) {
    return digits.slice(2)
  }
  return digits
}

function parseOptionalNumber(raw: number | string | null | undefined, label: string): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) throw new Error(`${label} invalido.`)
    return raw
  }
  const trimmed = raw.trim().replace(',', '.')
  if (!trimmed) return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) {
    throw new Error(`${label} invalido.`)
  }
  return parsed
}

function parseOptionalAxis(raw: number | string | null | undefined, label: string): number | null {
  const parsed = parseOptionalNumber(raw, label)
  if (parsed === null) return null
  if (!Number.isInteger(parsed)) {
    throw new Error(`${label} deve ser um numero inteiro entre 0 e 180.`)
  }
  return parsed
}

/**
 * Converte entradas de receita do formulario (strings com ponto/virgula ou numeros)
 * em JSON numerico estrito compatível com a Torre, retornando null quando vazio.
 */
export function normalizePrescriptionInput(
  input: TowerPrescriptionFormInput | null | undefined,
): TowerPrescriptionSnapshot | null {
  if (!input) return null

  const candidate: TowerPrescriptionSnapshot = {
    od: {
      sphere: parseOptionalNumber(input.od?.sphere, 'Esferico OD'),
      cylinder: parseOptionalNumber(input.od?.cylinder, 'Cilindrico OD'),
      axis: parseOptionalAxis(input.od?.axis, 'Eixo OD'),
    },
    oe: {
      sphere: parseOptionalNumber(input.oe?.sphere, 'Esferico OE'),
      cylinder: parseOptionalNumber(input.oe?.cylinder, 'Cilindrico OE'),
      axis: parseOptionalAxis(input.oe?.axis, 'Eixo OE'),
    },
    addition: parseOptionalNumber(input.addition, 'Adicao'),
  }

  const hasAnyValue = [
    candidate.od.sphere,
    candidate.od.cylinder,
    candidate.od.axis,
    candidate.oe.sphere,
    candidate.oe.cylinder,
    candidate.oe.axis,
    candidate.addition,
  ].some((value) => value !== null)

  if (!hasAnyValue) return null

  const parsed = TowerPrescriptionSnapshotSchema.safeParse(candidate)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Revise os valores do grau informado.')
  }
  return parsed.data
}

const ATTENTION_LABELS: Record<string, string> = {
  low_fitting_height: 'Altura de montagem baixa',
  high_vertex_distance: 'Distancia vertice elevada',
  high_pantoscopic_angle: 'Angulo pantoscopico elevado',
  dnp_difference: 'Diferenca relevante de DNP',
}

function formatMm(value: unknown, unit = 'mm'): string {
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) ? `${numeric.toFixed(1)} ${unit}` : '—'
}

export type MeasurementClipboardInput = {
  customerName?: string | null
  lensMode: string
  referenceMm: number
  createdAt?: string | null
  frontMeasurements: Record<string, unknown>
  profileMeasurements: Record<string, unknown>
  attentionCodes?: unknown[]
}

/** Formata medidas da Torre em texto limpo para colagem em qualquer ERP externo. */
export function formatMeasurementsForClipboard(input: MeasurementClipboardInput): string {
  const front = input.frontMeasurements || {}
  const profile = input.profileMeasurements || {}
  const alerts = (Array.isArray(input.attentionCodes) ? input.attentionCodes : [])
    .map((code) => ATTENTION_LABELS[String(code)] || String(code))
    .filter(Boolean)

  const lines = [
    input.customerName ? `Cliente: ${input.customerName}` : null,
    `Modo: ${input.lensMode === 'bifocal' ? 'Bifocal' : 'Multifocal'} (Ref. ${formatMm(input.referenceMm)})`,
    `DP: ${formatMm(front.dp)} | DNP OD: ${formatMm(front.dnpOD)} | DNP OE: ${formatMm(front.dnpOE)}`,
    `Altura OD: ${formatMm(front.altOD)} | Altura OE: ${formatMm(front.altOE)}`,
    `Armacao - Ponte: ${formatMm(front.ponte)} | Horizontal: ${formatMm(front.horizontal)} | Vertical: ${formatMm(front.vertical)} | Diagonal: ${formatMm(front.diagonal)}`,
    front.diamOD != null && front.diamOE != null ? `Diametro OD: ${formatMm(front.diamOD)} | Diametro OE: ${formatMm(front.diamOE)}` : null,
    `Palpebra OD: ${formatMm(front.palpebraOD)} | Palpebra OE: ${formatMm(front.palpebraOE)}`,
    `Distancia vertice: ${formatMm(profile.vertexDistance)} | Angulo pantoscopico: ${formatMm(profile.pantoscopicAngle, 'deg')}`,
    alerts.length > 0 ? `Alertas: ${alerts.join('; ')}` : null,
  ].filter((line): line is string => Boolean(line))

  return lines.join('\n')
}
