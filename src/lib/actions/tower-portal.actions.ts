'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import {
  createTowerCustomerReportToken,
  hashTowerCustomerReportToken,
  TOWER_CUSTOMER_REPORT_BUCKET,
  TOWER_CUSTOMER_REPORT_SIGNED_ASSET_SECONDS,
} from '@/lib/server/tower-customer-report-share'
import {
  normalizeCustomerName,
  normalizePhoneDigits,
  normalizePrescriptionInput,
  type TowerPrescriptionFormInput,
  type TowerPrescriptionSnapshot,
} from '@/lib/tower/pre-attendance-contract'
import type { Json } from '@/lib/database.types'

export type TowerPortalHeaderStatus = {
  storeId: number
  storeName: string
  storeCity: string | null
  storeState: string | null
  storePhone: string | null
  userName: string | null
  userEmail: string | null
  role: string
  queuedCount: number
  lastDeviceSyncAt: string | null
}

type InterviewRevision = {id:string; customer_id:number; interview_revision:number; revision_pending:boolean}
function matchesRevision(row:InterviewRevision | null | undefined, customer:number | null, revision:unknown) {
  return row ? !row.revision_pending && row.customer_id === customer && row.interview_revision === revision : revision == null
}
const advancedResultSchema = z.object({
  revision:z.number().int().positive(), notices:z.array(z.string()),
  details:z.array(z.object({
    rank:z.number(), configKey:z.string(), reasons:z.array(z.string()), checks:z.array(z.string()),
  })).max(3),
})

export type TowerPortalSessionListItem = {
  id: string
  status: 'active' | 'completed' | 'discarded' | 'expired'
  currentExperience: string | null
  startedAt: string
  completedAt: string | null
  updatedAt: string
  customerId: number | null
  customerName: string | null
  customerPhone: string | null
  hasPrescription: boolean
  hasEvaluation: boolean
  recommendedLensName: string | null
  hasHeatmap: boolean
  heatmapStatus: string | null
  measurementCount: number
  hasPublishedReport: boolean
}

export type TowerPortalMeasurementItem = {
  id: string
  towerSessionId: string
  version: number
  lensMode: 'multifocal' | 'bifocal'
  referenceMm: number
  frontMeasurements: Record<string, unknown>
  profileMeasurements: Record<string, unknown>
  attentionCodes: unknown[]
  algorithmVersion: string
  createdAt: string
}

export type TowerPortalPublishedAsset = {
  id: string
  kind: string
  mimeType: string
  capturedAt: string
  url: string
}

export type TowerPortalSessionDetail = {
  awaitingRevision: number | null
  id: string
  status: string
  currentExperience: string | null
  startedAt: string
  completedAt: string | null
  discardedAt: string | null
  prescriptionSnapshot: TowerPrescriptionSnapshot | null
  customer: {
    id: number
    fullName: string
    mobilePhone: string | null
    phone: string | null
    email: string | null
  } | null
  evaluation: {
    id: number
    status: string
    recommendedLensName: string | null
    advanced: z.infer<typeof advancedResultSchema> | null
    recommendedItems: unknown[]
    receitaLongeOdEsferico: string | null
    receitaLongeOdCilindrico: string | null
    receitaLongeOdEixo: string | null
    receitaLongeOeEsferico: string | null
    receitaLongeOeCilindrico: string | null
    receitaLongeOeEixo: string | null
    receitaAdicao: string | null
    updatedAt: string
  } | null
  heatmap: {
    id: string
    status: string
    resultSummary: Record<string, unknown> | null
    completedAt: string | null
  } | null
  measurements: TowerPortalMeasurementItem[]
  publishedReport: {
    id: string
    audience: string
    publishedAt: string | null
    expiresAt: string | null
    sharePath: string | null
    assets: TowerPortalPublishedAsset[]
  } | null
}

export type TowerPortalCustomerSummary = {
  id: number
  fullName: string
  mobilePhone: string | null
  phone: string | null
  createdAt: string
}

export type TowerPortalCustomerMeasurementsData = {
  customer: TowerPortalCustomerSummary
  measurements: TowerPortalMeasurementItem[]
  publishedReports: Array<{
    id: string
    towerSessionId: string
    publishedAt: string | null
    expiresAt: string | null
    sharePath: string | null
  }>
}

export type TowerPreAttendanceItem = {
  id: string
  customerId: number
  customerName: string
  customerPhone: string | null
  createdByName: string | null
  prescriptionSnapshot: TowerPrescriptionSnapshot | null
  notes: string | null
  interviewRevision?: number
  revisionPending?: boolean
  status: 'draft' | 'queued' | 'downloaded' | 'cancelled'
  downloadedAt: string | null
  createdAt: string
  updatedAt: string
}

export type TowerPortalActionResult<T = undefined> = {
  success: boolean
  message: string
  data?: T
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function sanitizePostgrestLike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function buildVerifiedSharePath(report: {
  id: string
  created_at: string
  public_token_hash: string | null
}): string | null {
  if (!report.id || !report.created_at || !report.public_token_hash) return null
  try {
    const token = createTowerCustomerReportToken(report.id, report.created_at)
    if (hashTowerCustomerReportToken(token) !== report.public_token_hash) return null
    return `/relatorio/${token}`
  } catch {
    return null
  }
}

export async function getTowerPortalHeaderStatus(): Promise<TowerPortalHeaderStatus | null> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return null

  const admin = createAdminClient({ noStore: true })
  const [{ data: lastSyncRow }, { count: queuedCount }] = await Promise.all([
    (admin.from('tower_device_sync_events') as any)
      .select('processed_at')
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .order('processed_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    (admin.from('tower_pre_attendances') as any)
      .select('id', { count: 'exact', head: true })
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .or('status.eq.queued,revision_pending.eq.true'),
  ])

  return {
    storeId: auth.storeId,
    storeName: auth.storeName,
    storeCity: auth.storeCity,
    storeState: auth.storeState,
    storePhone: auth.storePhone,
    userName: auth.userName,
    userEmail: auth.userEmail,
    role: auth.role,
    queuedCount: Number(queuedCount || 0),
    lastDeviceSyncAt: (lastSyncRow as { processed_at?: string } | null)?.processed_at ?? null,
  }
}

export async function listTowerPortalSessions(filters?: {
  query?: string
  status?: string
  dateFrom?: string
  dateTo?: string
}): Promise<TowerPortalActionResult<TowerPortalSessionListItem[]>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  const admin = createAdminClient({ noStore: true })
  const rawQuery = filters?.query?.trim().slice(0, 160)
  const sessionSource = rawQuery
    ? (admin as any).rpc('search_tower_portal_sessions', {
        p_store_id: auth.storeId,
        p_tenant_id: auth.tenantId,
        p_query: rawQuery,
        p_digits: normalizePhoneDigits(rawQuery),
      })
    : admin.from('tower_sessions')
  let sessionQuery = sessionSource
    .select(
      'id, customer_id, optical_evaluation_id, prescription_snapshot, status, current_experience, started_at, completed_at, updated_at',
    )
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .order('started_at', { ascending: false })
    .limit(120)

  const statusFilter = filters?.status?.trim()
  if (statusFilter && ['active', 'completed', 'discarded', 'expired'].includes(statusFilter)) {
    sessionQuery = sessionQuery.eq('status', statusFilter)
  }
  if (filters?.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
    sessionQuery = sessionQuery.gte('started_at', `${filters.dateFrom}T00:00:00-03:00`)
  }
  if (filters?.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
    sessionQuery = sessionQuery.lte('started_at', `${filters.dateTo}T23:59:59.999-03:00`)
  }

  const { data: sessionRows, error } = await sessionQuery
  if (error) {
    return { success: false, message: 'Nao foi possivel carregar os atendimentos da Torre.' }
  }

  const sessions = (sessionRows || []) as Array<{
    id: string
    customer_id: number | null
    optical_evaluation_id: number | null
    prescription_snapshot: unknown
    status: 'active' | 'completed' | 'discarded' | 'expired'
    current_experience: string | null
    started_at: string
    completed_at: string | null
    updated_at: string
  }>

  if (!sessions.length) {
    return { success: true, message: 'OK', data: [] }
  }

  const sessionIds = sessions.map((row) => row.id)
  const customerIds = [...new Set(sessions.map((row) => row.customer_id).filter((id): id is number => Boolean(id)))]
  const evaluationIds = [...new Set(sessions.map((row) => row.optical_evaluation_id).filter((id): id is number => Boolean(id)))]
  const nowIso = new Date().toISOString()

  const [revisions, customersRes, evaluationsRes, heatmapsRes, measurementsRes, sharesRes] = await Promise.all([
    (admin.from('tower_pre_attendances') as any).select('id, customer_id, interview_revision, revision_pending')
      .eq('tenant_id', auth.tenantId).eq('store_id', auth.storeId).in('id', sessionIds).not('interview','is',null),
    customerIds.length
      ? (admin.from('customers') as any)
          .select('id, full_name, fone_movel, search_mobile_digits')
          .eq('store_id', auth.storeId)
          .eq('tenant_id', auth.tenantId)
          .in('id', customerIds)
      : Promise.resolve({ data: [] }),
    evaluationIds.length
      ? (admin.from('optical_evaluations') as any)
          .select('id, recommended_lens_name, revision:raw_payload_json->advancedRevision')
          .eq('store_id', auth.storeId)
          .eq('tenant_id', auth.tenantId)
          .in('id', evaluationIds)
      : Promise.resolve({ data: [] }),
    (admin.from('tower_heatmap_sessions') as any)
      .select('tower_session_id, status')
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .in('tower_session_id', sessionIds),
    (admin.from('tower_measurement_results') as any)
      .select('tower_session_id')
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .in('tower_session_id', sessionIds),
    (admin.from('tower_customer_report_shares') as any)
      .select('tower_session_id, status, expires_at')
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .eq('status', 'published')
      .gt('expires_at', nowIso)
      .in('tower_session_id', sessionIds),
  ])

  const customerMap = new Map<number, { full_name: string; fone_movel: string | null; search_mobile_digits: string | null }>()
  for (const row of (customersRes.data || []) as Array<{ id: number; full_name: string; fone_movel: string | null; search_mobile_digits: string | null }>) {
    customerMap.set(row.id, row)
  }

  const revisionMap = new Map<string, InterviewRevision>((revisions.data ?? []).map((r:InterviewRevision)=>[r.id,r]))
  const evaluationMap = new Map<number, { recommended_lens_name: string | null; revision?: number }>()
  for (const row of (evaluationsRes.data || []) as Array<{ id: number; recommended_lens_name: string | null }>) {
    evaluationMap.set(row.id, row)
  }

  const heatmapMap = new Map<string, string>()
  for (const row of (heatmapsRes.data || []) as Array<{ tower_session_id: string | null; status: string }>) {
    if (row.tower_session_id) heatmapMap.set(row.tower_session_id, row.status)
  }

  const measurementCounts = new Map<string, number>()
  for (const row of (measurementsRes.data || []) as Array<{ tower_session_id: string }>) {
    measurementCounts.set(row.tower_session_id, (measurementCounts.get(row.tower_session_id) || 0) + 1)
  }

  const publishedSessions = new Set<string>()
  for (const row of (sharesRes.data || []) as Array<{ tower_session_id: string }>) {
    publishedSessions.add(row.tower_session_id)
  }

  const items: TowerPortalSessionListItem[] = sessions
    .map((session) => {
      const customer = session.customer_id ? customerMap.get(session.customer_id) : undefined
      const evaluation = session.optical_evaluation_id ? evaluationMap.get(session.optical_evaluation_id) : undefined
      const current = matchesRevision(revisionMap.get(session.id), session.customer_id, evaluation?.revision)
      const heatmapStatus = heatmapMap.get(session.id) || null
      return {
        id: session.id,
        status: session.status,
        currentExperience: session.current_experience,
        startedAt: session.started_at,
        completedAt: session.completed_at,
        updatedAt: session.updated_at,
        customerId: session.customer_id,
        customerName: customer?.full_name ?? null,
        customerPhone: customer?.fone_movel ?? null,
        hasPrescription: Boolean(session.prescription_snapshot),
        hasEvaluation: Boolean(session.optical_evaluation_id && current),
        recommendedLensName: current ? evaluation?.recommended_lens_name ?? null : null,
        hasHeatmap: Boolean(heatmapStatus),
        heatmapStatus,
        measurementCount: measurementCounts.get(session.id) || 0,
        hasPublishedReport: publishedSessions.has(session.id),
      }
    })

  return { success: true, message: 'OK', data: items }
}

export async function getTowerPortalSessionDetail(
  sessionId: string,
): Promise<TowerPortalActionResult<TowerPortalSessionDetail>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  const parsedId = z.string().uuid().safeParse(sessionId)
  if (!parsedId.success) return { success: false, message: 'Identificador de atendimento invalido.' }

  const admin = createAdminClient({ noStore: true })
  const { data: session, error: sessionError } = await (admin.from('tower_sessions') as any)
    .select(
      'id, customer_id, optical_evaluation_id, prescription_snapshot, status, current_experience, started_at, completed_at, discarded_at',
    )
    .eq('id', parsedId.data)
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()

  if (sessionError || !session) {
    return { success: false, message: 'Atendimento da Torre nao encontrado nesta loja.' }
  }

  const nowIso = new Date().toISOString()

  const [revisionRes, customerRes, evaluationRes, heatmapRes, measurementsRes, shareRes] = await Promise.all([
    (admin.from('tower_pre_attendances') as any).select('id, customer_id, interview_revision, revision_pending')
      .eq('tenant_id', auth.tenantId).eq('store_id', auth.storeId).eq('id', session.id).not('interview','is',null).maybeSingle(),
    session.customer_id
      ? (admin.from('customers') as any)
          .select('id, full_name, fone_movel, phone, email')
          .eq('id', session.customer_id)
          .eq('store_id', auth.storeId)
          .eq('tenant_id', auth.tenantId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    session.optical_evaluation_id
      ? (admin.from('optical_evaluations') as any)
          .select(
            'id, status, recommended_lens_name, recommended_items, advanced:raw_payload_json->advancedResult, revision:raw_payload_json->advancedRevision, receita_longe_od_esferico, receita_longe_od_cilindrico, receita_longe_od_eixo, receita_longe_oe_esferico, receita_longe_oe_cilindrico, receita_longe_oe_eixo, receita_adicao, updated_at',
          )
          .eq('id', session.optical_evaluation_id)
          .eq('store_id', auth.storeId)
          .eq('tenant_id', auth.tenantId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    (admin.from('tower_heatmap_sessions') as any)
      .select('id, status, result_summary, completed_at')
      .eq('tower_session_id', session.id)
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    (admin.from('tower_measurement_results') as any)
      .select(
        'id, tower_session_id, version, lens_mode, reference_mm, front_measurements, profile_measurements, attention_codes, algorithm_version, created_at',
      )
      .eq('tower_session_id', session.id)
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .order('version', { ascending: false }),
    // Politica rigida de imagens: apenas relatorios explicitamente publicados e nao expirados.
    (admin.from('tower_customer_report_shares') as any)
      .select('id, audience, status, public_token_hash, published_at, expires_at, created_at')
      .eq('tower_session_id', session.id)
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .eq('status', 'published')
      .gt('expires_at', nowIso)
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  let publishedReport: TowerPortalSessionDetail['publishedReport'] = null
  const share = shareRes.data as {
    id: string
    audience: string
    public_token_hash: string | null
    published_at: string | null
    expires_at: string | null
    created_at: string
  } | null

  if (share) {
    const { data: assetRows } = await (admin.from('tower_customer_report_assets') as any)
      .select('id, kind, mime_type, storage_path, captured_at')
      .eq('report_id', share.id)
      .eq('status', 'uploaded')
      .order('created_at', { ascending: true })

    const signedAssets = await Promise.all(
      ((assetRows || []) as Array<{ id: string; kind: string; mime_type: string; storage_path: string; captured_at: string }>).map(
        async (asset) => {
          const { data: signed } = await admin.storage
            .from(TOWER_CUSTOMER_REPORT_BUCKET)
            .createSignedUrl(asset.storage_path, TOWER_CUSTOMER_REPORT_SIGNED_ASSET_SECONDS)
          if (!signed?.signedUrl) return null
          return {
            id: asset.id,
            kind: asset.kind,
            mimeType: asset.mime_type,
            capturedAt: asset.captured_at,
            url: signed.signedUrl,
          }
        },
      ),
    )

    publishedReport = {
      id: share.id,
      audience: share.audience,
      publishedAt: share.published_at,
      expiresAt: share.expires_at,
      sharePath: buildVerifiedSharePath(share),
      assets: signedAssets.filter((item): item is TowerPortalPublishedAsset => Boolean(item)),
    }
  }

  const customerRow = customerRes.data as {
    id: number
    full_name: string
    fone_movel: string | null
    phone: string | null
    email: string | null
  } | null

  const evalRow = evaluationRes.data as Record<string, unknown> | null
  const advanced = advancedResultSchema.safeParse(evalRow?.advanced)
  const current = matchesRevision(revisionRes.data, session.customer_id, evalRow?.revision)
    && (!evalRow?.revision || (advanced.success && advanced.data.revision === evalRow.revision))
  const heatmapRow = heatmapRes.data as {
    id: string
    status: string
    result_summary: unknown
    completed_at: string | null
  } | null

  return {
    success: true,
    message: 'OK',
    data: {
      id: session.id,
      status: session.status,
      currentExperience: session.current_experience,
      startedAt: session.started_at,
      completedAt: session.completed_at,
      discardedAt: session.discarded_at,
      prescriptionSnapshot: (session.prescription_snapshot ?? null) as TowerPrescriptionSnapshot | null,
      customer: customerRow
        ? {
            id: customerRow.id,
            fullName: customerRow.full_name,
            mobilePhone: customerRow.fone_movel,
            phone: customerRow.phone,
            email: customerRow.email,
          }
        : null,
      awaitingRevision: current ? null : revisionRes.data?.interview_revision ?? null,
      evaluation: evalRow && current
        ? {
            advanced: advanced.success ? advanced.data : null,
            id: Number(evalRow.id),
            status: String(evalRow.status || ''),
            recommendedLensName: (evalRow.recommended_lens_name as string | null) ?? null,
            recommendedItems: Array.isArray(evalRow.recommended_items) ? evalRow.recommended_items : [],
            receitaLongeOdEsferico: (evalRow.receita_longe_od_esferico as string | null) ?? null,
            receitaLongeOdCilindrico: (evalRow.receita_longe_od_cilindrico as string | null) ?? null,
            receitaLongeOdEixo: (evalRow.receita_longe_od_eixo as string | null) ?? null,
            receitaLongeOeEsferico: (evalRow.receita_longe_oe_esferico as string | null) ?? null,
            receitaLongeOeCilindrico: (evalRow.receita_longe_oe_cilindrico as string | null) ?? null,
            receitaLongeOeEixo: (evalRow.receita_longe_oe_eixo as string | null) ?? null,
            receitaAdicao: (evalRow.receita_adicao as string | null) ?? null,
            updatedAt: String(evalRow.updated_at || ''),
          }
        : null,
      heatmap: heatmapRow
        ? {
            id: heatmapRow.id,
            status: heatmapRow.status,
            resultSummary: heatmapRow.result_summary ? asRecord(heatmapRow.result_summary) : null,
            completedAt: heatmapRow.completed_at,
          }
        : null,
      measurements: ((measurementsRes.data || []) as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id),
        towerSessionId: String(row.tower_session_id),
        version: Number(row.version),
        lensMode: row.lens_mode === 'bifocal' ? 'bifocal' : 'multifocal',
        referenceMm: Number(row.reference_mm),
        frontMeasurements: asRecord(row.front_measurements),
        profileMeasurements: asRecord(row.profile_measurements),
        attentionCodes: Array.isArray(row.attention_codes) ? row.attention_codes : [],
        algorithmVersion: String(row.algorithm_version || ''),
        createdAt: String(row.created_at || ''),
      })),
      publishedReport,
    },
  }
}

export async function searchTowerPortalCustomers(
  query: string,
): Promise<TowerPortalActionResult<TowerPortalCustomerSummary[]>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  const admin = createAdminClient({ noStore: true })
  const termo = query.trim()

  let dbQuery = (admin.from('customers') as any)
    .select('id, full_name, fone_movel, phone, created_at')
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)

  if (termo) {
    const safePattern = `"%${sanitizePostgrestLike(termo)}%"`
    const terms = [`full_name.ilike.${safePattern}`]
    const digits = termo.replace(/\D/g, '')
    if (digits.length >= 3) {
      const variants = [digits]
      if (digits.startsWith('55') && [12, 13].includes(digits.length)) {
        variants.push(digits.slice(2))
      }
      for (const variant of variants) {
        terms.push(`search_mobile_digits.ilike.%${variant}%`, `search_phone_digits.ilike.%${variant}%`)
      }
    }
    dbQuery = dbQuery.or(terms.join(',')).order('full_name', { ascending: true }).limit(30)
  } else {
    dbQuery = dbQuery.order('created_at', { ascending: false }).limit(20)
  }

  const { data, error } = await dbQuery
  if (error) {
    return { success: false, message: 'Nao foi possivel buscar os clientes da loja.' }
  }

  const customers: TowerPortalCustomerSummary[] = ((data || []) as Array<Record<string, unknown>>).map((row) => ({
    id: Number(row.id),
    fullName: String(row.full_name || ''),
    mobilePhone: (row.fone_movel as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    createdAt: String(row.created_at || ''),
  }))

  return { success: true, message: 'OK', data: customers }
}

export async function getTowerPortalCustomerMeasurements(
  customerId: number,
): Promise<TowerPortalActionResult<TowerPortalCustomerMeasurementsData>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  if (!Number.isSafeInteger(customerId) || customerId <= 0) {
    return { success: false, message: 'Cliente invalido.' }
  }

  const admin = createAdminClient({ noStore: true })
  const { data: customerRow, error: customerError } = await (admin.from('customers') as any)
    .select('id, full_name, fone_movel, phone, created_at')
    .eq('id', customerId)
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()

  if (customerError || !customerRow) {
    return { success: false, message: 'Cliente nao encontrado nesta loja.' }
  }

  const nowIso = new Date().toISOString()
  const [measurementsRes, sharesRes] = await Promise.all([
    (admin.from('tower_measurement_results') as any)
      .select(
        'id, tower_session_id, version, lens_mode, reference_mm, front_measurements, profile_measurements, attention_codes, algorithm_version, created_at',
      )
      .eq('customer_id', customerId)
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .order('created_at', { ascending: false })
      .limit(30),
    (admin.from('tower_customer_report_shares') as any)
      .select('id, tower_session_id, public_token_hash, published_at, expires_at, created_at')
      .eq('customer_id', customerId)
      .eq('store_id', auth.storeId)
      .eq('tenant_id', auth.tenantId)
      .eq('status', 'published')
      .gt('expires_at', nowIso)
      .order('published_at', { ascending: false })
      .limit(10),
  ])

  const measurements: TowerPortalMeasurementItem[] = ((measurementsRes.data || []) as Array<Record<string, unknown>>).map(
    (row) => ({
      id: String(row.id),
      towerSessionId: String(row.tower_session_id),
      version: Number(row.version),
      lensMode: row.lens_mode === 'bifocal' ? 'bifocal' : 'multifocal',
      referenceMm: Number(row.reference_mm),
      frontMeasurements: asRecord(row.front_measurements),
      profileMeasurements: asRecord(row.profile_measurements),
      attentionCodes: Array.isArray(row.attention_codes) ? row.attention_codes : [],
      algorithmVersion: String(row.algorithm_version || ''),
      createdAt: String(row.created_at || ''),
    }),
  )

  const publishedReports = ((sharesRes.data || []) as Array<{
    id: string
    tower_session_id: string
    public_token_hash: string | null
    published_at: string | null
    expires_at: string | null
    created_at: string
  }>).map((row) => ({
    id: row.id,
    towerSessionId: row.tower_session_id,
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    sharePath: buildVerifiedSharePath(row),
  }))

  return {
    success: true,
    message: 'OK',
    data: {
      customer: {
        id: Number(customerRow.id),
        fullName: String(customerRow.full_name || ''),
        mobilePhone: (customerRow.fone_movel as string | null) ?? null,
        phone: (customerRow.phone as string | null) ?? null,
        createdAt: String(customerRow.created_at || ''),
      },
      measurements,
      publishedReports,
    },
  }
}

export async function listTowerPreAttendances(offset = 0): Promise<TowerPortalActionResult<TowerPreAttendanceItem[]>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }
  const start = Number.isSafeInteger(offset) && offset > 0 ? offset : 0

  const admin = createAdminClient({ noStore: true })
  const { data, error } = await (admin.from('tower_pre_attendances') as any)
    .select(
      'id, customer_id, created_by_name, prescription_snapshot, notes, status, interview_revision, revision_pending, downloaded_at, created_at, updated_at, customers(id, full_name, fone_movel)',
    )
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false })
    .range(start, start + 49)

  if (error) {
    return { success: false, message: 'Nao foi possivel carregar a fila de pre-atendimentos.' }
  }

  const items: TowerPreAttendanceItem[] = ((data || []) as Array<Record<string, unknown>>).map((row) => {
    const relatedCustomer = Array.isArray(row.customers) ? row.customers[0] : row.customers
    const customerObj = asRecord(relatedCustomer)
    return {
      id: String(row.id),
      customerId: Number(row.customer_id),
      customerName: String(customerObj.full_name || `Cliente #${row.customer_id}`),
      customerPhone: (customerObj.fone_movel as string | null) ?? null,
      createdByName: (row.created_by_name as string | null) ?? null,
      prescriptionSnapshot: (row.prescription_snapshot ?? null) as TowerPrescriptionSnapshot | null,
      notes: (row.notes as string | null) ?? null,
      interviewRevision: Number(row.interview_revision || 0),
      revisionPending: row.revision_pending === true,
      status: row.status === 'draft' ? 'draft' : row.status === 'downloaded' || row.status === 'cancelled' ? row.status : 'queued',
      downloadedAt: (row.downloaded_at as string | null) ?? null,
      createdAt: String(row.created_at || ''),
      updatedAt: String(row.updated_at || ''),
    }
  })

  return { success: true, message: 'OK', data: items }
}

const QuickPortalCustomerSchema = z.object({
  fullName: z.string().trim().min(3, 'Informe o nome completo (minimo 3 caracteres).').max(160),
  mobilePhone: z.string().trim().min(8, 'Informe o celular com DDD.'),
})

export async function quickCreateTowerPortalCustomer(input: {
  fullName: string
  mobilePhone: string
}): Promise<TowerPortalActionResult<TowerPortalCustomerSummary>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  const parsed = QuickPortalCustomerSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || 'Revise os dados do cliente.' }
  }

  const normalizedName = normalizeCustomerName(parsed.data.fullName)
  const phoneDigits = normalizePhoneDigits(parsed.data.mobilePhone)
  if (normalizedName.length < 3 || normalizedName.length > 160) {
    return { success: false, message: 'O nome deve ter entre 3 e 160 caracteres.' }
  }
  if (phoneDigits.length < 8 || phoneDigits.length > 20) {
    return { success: false, message: 'Informe um celular valido com DDD.' }
  }

  const admin = createAdminClient({ noStore: true })
  const { data: created, error: insertError } = await (admin as any)
    .rpc('create_tower_portal_customer', {
      p_store_id: auth.storeId,
      p_tenant_id: auth.tenantId,
      p_name: normalizedName,
      p_phone: phoneDigits,
    })
    .single()

  if (insertError?.message.includes('TOWER_SYNC_CUSTOMER_PHONE_CONFLICT')) {
    return { success: false, message: 'Ja existe um cliente cadastrado com este celular nesta loja.' }
  }
  if (insertError?.message.includes('TOWER_SYNC_CUSTOMER_NAME_CONFLICT')) {
    return { success: false, message: 'Ja existe um cliente cadastrado com este nome exato nesta loja.' }
  }
  if (insertError || !created) {
    return { success: false, message: 'Nao foi possivel cadastrar o cliente agora.' }
  }

  revalidatePath('/torre/painel')
  return {
    success: true,
    message: 'Cliente cadastrado com sucesso.',
    data: {
      id: Number(created.id),
      fullName: String(created.full_name || normalizedName),
      mobilePhone: (created.fone_movel as string | null) ?? phoneDigits,
      phone: (created.phone as string | null) ?? null,
      createdAt: String(created.created_at || ''),
    },
  }
}

export async function createTowerPreAttendance(input: {
  customerId: number
  prescription?: TowerPrescriptionFormInput | null
  notes?: string | null
}): Promise<TowerPortalActionResult<TowerPreAttendanceItem>> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  if (!Number.isSafeInteger(input.customerId) || input.customerId <= 0) {
    return { success: false, message: 'Selecione um cliente valido.' }
  }

  let prescriptionSnapshot: TowerPrescriptionSnapshot | null
  try {
    prescriptionSnapshot = normalizePrescriptionInput(input.prescription)
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Revise os valores do grau informado.',
    }
  }

  const notes = input.notes?.trim() ? input.notes.trim().slice(0, 600) : null
  const admin = createAdminClient({ noStore: true })

  const { data: customer, error: customerError } = await (admin.from('customers') as any)
    .select('id, full_name, fone_movel')
    .eq('id', input.customerId)
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .maybeSingle()

  if (customerError || !customer) {
    return { success: false, message: 'Cliente nao encontrado nesta loja.' }
  }

  const customerPhone = normalizePhoneDigits(customer.fone_movel || '')
  if (!customer.full_name?.trim() || customerPhone.length < 8 || customerPhone.length > 20) {
    return { success: false, message: 'O cliente precisa ter nome e celular valido para enviar para a Torre.' }
  }

  const { data: inserted, error: insertError } = await (admin.from('tower_pre_attendances') as any)
    .insert({
      tenant_id: auth.tenantId,
      store_id: auth.storeId,
      customer_id: customer.id,
      created_by_user_id: auth.userId,
      created_by_name: auth.userName,
      prescription_snapshot: prescriptionSnapshot as unknown as Json,
      notes,
      status: 'queued',
    })
    .select('id, customer_id, created_by_name, prescription_snapshot, notes, status, downloaded_at, created_at, updated_at')
    .single()

  if (insertError || !inserted) {
    return { success: false, message: 'Nao foi possivel enviar o pre-atendimento para a fila da Torre.' }
  }

  revalidatePath('/torre/painel')
  return {
    success: true,
    message: 'Pre-atendimento enviado para a fila da Torre.',
    data: {
      id: String(inserted.id),
      customerId: Number(inserted.customer_id),
      customerName: String(customer.full_name),
      customerPhone: (customer.fone_movel as string | null) ?? null,
      createdByName: (inserted.created_by_name as string | null) ?? null,
      prescriptionSnapshot: (inserted.prescription_snapshot ?? null) as TowerPrescriptionSnapshot | null,
      notes: (inserted.notes as string | null) ?? null,
      status: 'queued',
      downloadedAt: null,
      createdAt: String(inserted.created_at),
      updatedAt: String(inserted.updated_at),
    },
  }
}

export async function updateTowerPreAttendance(input: {
  id: string
  prescription?: TowerPrescriptionFormInput | null
  notes?: string | null
}): Promise<TowerPortalActionResult> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  const parsedId = z.string().uuid().safeParse(input.id)
  if (!parsedId.success) return { success: false, message: 'Pre-atendimento invalido.' }

  let prescriptionSnapshot: TowerPrescriptionSnapshot | null
  try {
    prescriptionSnapshot = normalizePrescriptionInput(input.prescription)
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Revise os valores do grau informado.',
    }
  }

  const notes = input.notes?.trim() ? input.notes.trim().slice(0, 600) : null
  const admin = createAdminClient({ noStore: true })

  const { data: updated, error } = await (admin.from('tower_pre_attendances') as any)
    .update({
      prescription_snapshot: prescriptionSnapshot as unknown as Json,
      notes,
    })
    .eq('id', parsedId.data)
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .eq('status', 'queued')
    .is('interview', null)
    .select('id')
    .maybeSingle()

  if (error) {
    return { success: false, message: 'Nao foi possivel atualizar o pre-atendimento.' }
  }
  if (!updated) {
    return {
      success: false,
      message: 'Este pre-atendimento ja foi baixado pela Torre ou cancelado e nao pode mais ser alterado.',
    }
  }

  revalidatePath('/torre/painel')
  return { success: true, message: 'Pre-atendimento atualizado na fila.' }
}

export async function cancelTowerPreAttendance(id: string): Promise<TowerPortalActionResult> {
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return { success: false, message: auth.message }

  const parsedId = z.string().uuid().safeParse(id)
  if (!parsedId.success) return { success: false, message: 'Pre-atendimento invalido.' }

  const admin = createAdminClient({ noStore: true })
  const { data: cancelled, error } = await (admin.from('tower_pre_attendances') as any)
    .update({ status: 'cancelled' })
    .eq('id', parsedId.data)
    .eq('store_id', auth.storeId)
    .eq('tenant_id', auth.tenantId)
    .in('status', ['queued','draft'])
    .select('id')
    .maybeSingle()

  if (error) {
    return { success: false, message: 'Nao foi possivel cancelar o pre-atendimento.' }
  }
  if (!cancelled) {
    return {
      success: false,
      message: 'Este pre-atendimento ja foi baixado pela Torre ou cancelado.',
    }
  }

  revalidatePath('/torre/painel')
  return { success: true, message: 'Pre-atendimento cancelado.' }
}
