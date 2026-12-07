'use server'

import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import {
  adaptExpressAttemptBodyToV2,
  normalizeExpressCarneBody,
  normalizeExpressDirectBody,
  normalizeExpressPixBody,
  type ExpressAttemptItemInput,
  type NormalizedExpressBodyV2,
} from '@/lib/express-attempt-body'
import { type IndicatedByInput } from '@/lib/tenant-features'

const UUID_SCHEMA = z.string().uuid()

const ItemSchema = z.object({
  originalId: z.number().int().positive(),
  type: z.enum(['produtos_gerais', 'armacoes']),
  description: z.string().min(1),
  price: z.number().min(0).finite(),
  quantity: z.number().int().positive(),
})

const IndicatedBySchema = z
  .object({
    status: z.enum(['informed', 'none_explicit']),
    name: z.string().max(120).nullable().optional(),
  })
  .nullable()
  .optional()

const ReserveSchema = z.discriminatedUnion('modality', [
  z.object({
    storeId: z.number().int().positive(),
    attemptKey: UUID_SCHEMA,
    modality: z.literal('direct'),
    employeeId: z.number().int().positive(),
    items: z.array(ItemSchema).min(1),
    amount: z.number().positive().finite(),
    method: z.string().min(1),
    installments: z.number().int().min(1).max(12).default(1),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().nullable().optional(),
    indicatedBy: IndicatedBySchema,
  }),
  z.object({
    storeId: z.number().int().positive(),
    attemptKey: UUID_SCHEMA,
    modality: z.literal('pix'),
    employeeId: z.number().int().positive(),
    items: z.array(ItemSchema).min(1),
    amount: z.number().positive().finite(),
    indicatedBy: IndicatedBySchema,
  }),
  z.object({
    storeId: z.number().int().positive(),
    attemptKey: UUID_SCHEMA,
    modality: z.literal('carne'),
    employeeId: z.number().int().positive(),
    customerId: z.number().int().positive(),
    items: z.array(ItemSchema).min(1),
    indicatedBy: IndicatedBySchema,
  }),
])

async function getAuthorizedExpressContext(storeId: number) {
  if (!Number.isSafeInteger(storeId) || storeId <= 0) {
    throw new Error('Loja inválida.')
  }
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  const profile = (await getProfileByAdmin(user.id)) as {
    tenant_id?: string | null
    store_id?: number | null
    role?: string | null
  } | null
  if (!profile?.tenant_id) throw new Error('Perfil sem empresa vinculada.')

  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) {
    throw new Error('Sem acesso à loja informada.')
  }

  const admin = createAdminClient()
  const { data: store } = await (admin.from('stores') as any)
    .select('id, tenant_id')
    .eq('id', storeId)
    .eq('tenant_id', profile.tenant_id)
    .maybeSingle()

  if (!store) throw new Error('Loja não encontrada nesta empresa.')

  return {
    userId: user.id,
    tenantId: profile.tenant_id,
    storeId,
    admin,
  }
}

export type ExpressAttemptStatusView = {
  found: boolean
  status: 'reserved' | 'committed' | 'failed_before_sale' | 'closed_no_sale' | 'expired' | null
  modality: 'direct' | 'pix' | 'carne' | null
  payloadVersion: number
  normalizedBody: NormalizedExpressBodyV2 | null
  bodyDiscarded: boolean
  saleId: number | null
  paymentId: number | null
  saleStatus: string | null
  pixChargeStatus: string | null
  reservedAt: string | null
  expiresAt: string | null
  terminatedAt: string | null
}

function toStatusView(raw: Record<string, unknown>): ExpressAttemptStatusView {
  const modality =
    raw.modality === 'direct' || raw.modality === 'pix' || raw.modality === 'carne'
      ? raw.modality
      : null
  const payloadVersion = Number(raw.payload_version || 2)
  const adapted = adaptExpressAttemptBodyToV2(payloadVersion, modality, raw.normalized_body)

  return {
    found: raw.found !== false,
    status: (raw.status as ExpressAttemptStatusView['status']) || null,
    modality,
    payloadVersion,
    normalizedBody: adapted,
    bodyDiscarded: raw.body_discarded === true,
    saleId: raw.sale_id != null ? Number(raw.sale_id) : null,
    paymentId: raw.payment_id != null ? Number(raw.payment_id) : null,
    saleStatus: typeof raw.sale_status === 'string' ? raw.sale_status : null,
    pixChargeStatus: typeof raw.pix_charge_status === 'string' ? raw.pix_charge_status : null,
    reservedAt: typeof raw.reserved_at === 'string' ? raw.reserved_at : null,
    expiresAt: typeof raw.expires_at === 'string' ? raw.expires_at : null,
    terminatedAt: typeof raw.terminated_at === 'string' ? raw.terminated_at : null,
  }
}

export async function reserveExpressSaleAttempt(
  input: z.input<typeof ReserveSchema>
): Promise<
  | {
      success: true
      outcome: 'reserved' | 'committed'
      replayed?: boolean
      attempt: ExpressAttemptStatusView
    }
  | { success: false; expired?: boolean; message: string }
> {
  try {
    const parsed = ReserveSchema.parse(input)
    const { userId, tenantId, storeId, admin } = await getAuthorizedExpressContext(parsed.storeId)

    try {
      await (admin as any).rpc('discard_expired_express_attempt_bodies', {})
    } catch {
      // Opportunistic purge must not block reservation
    }

    let normalizedBody: NormalizedExpressBodyV2
    if (parsed.modality === 'direct') {
      normalizedBody = normalizeExpressDirectBody({
        employeeId: parsed.employeeId,
        items: parsed.items as ExpressAttemptItemInput[],
        amount: parsed.amount,
        method: parsed.method,
        installments: parsed.installments,
        paidOn: parsed.paidOn,
        note: parsed.note ?? null,
        indicatedBy: (parsed.indicatedBy as IndicatedByInput | null | undefined) ?? null,
      })
    } else if (parsed.modality === 'pix') {
      normalizedBody = normalizeExpressPixBody({
        employeeId: parsed.employeeId,
        items: parsed.items as ExpressAttemptItemInput[],
        amount: parsed.amount,
        indicatedBy: (parsed.indicatedBy as IndicatedByInput | null | undefined) ?? null,
      })
    } else {
      normalizedBody = normalizeExpressCarneBody({
        employeeId: parsed.employeeId,
        customerId: parsed.customerId,
        items: parsed.items as ExpressAttemptItemInput[],
        indicatedBy: (parsed.indicatedBy as IndicatedByInput | null | undefined) ?? null,
      })
    }

    const { data, error } = await (admin as any).rpc('reserve_express_sale_attempt', {
      p_tenant_id: tenantId,
      p_store_id: storeId,
      p_user_id: userId,
      p_attempt_key: parsed.attemptKey,
      p_modality: parsed.modality,
      p_payload_version: 2,
      p_normalized_body: normalizedBody,
      p_ttl_seconds: 1800,
    })

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Não foi possível reservar a tentativa da Venda Expressa.',
      }
    }

    if (data.outcome === 'expired' || data.expired === true) {
      return {
        success: false,
        expired: true,
        message: data.message || 'A reserva desta tentativa expirou. Inicie uma nova tentativa.',
      }
    }

    const outcome = data.outcome === 'committed' ? 'committed' : 'reserved'
    return {
      success: true,
      outcome,
      replayed: Boolean(data.replayed),
      attempt: toStatusView({ ...data, found: true }),
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao reservar tentativa.',
    }
  }
}

export async function getExpressSaleAttemptStatus(
  storeId: number,
  attemptKey: string
): Promise<
  | { success: true; attempt: ExpressAttemptStatusView }
  | { success: false; message: string }
> {
  try {
    const validKey = UUID_SCHEMA.parse(attemptKey)
    const { userId, tenantId, admin } = await getAuthorizedExpressContext(storeId)
    try {
      await (admin as any).rpc('discard_expired_express_attempt_bodies', {})
    } catch {
      // Opportunistic purge must not block recovery check
    }
    const { data, error } = await (admin as any).rpc('get_express_sale_attempt', {
      p_tenant_id: tenantId,
      p_store_id: storeId,
      p_user_id: userId,
      p_attempt_key: validKey,
    })

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Não foi possível consultar o estado da tentativa.',
      }
    }

    return {
      success: true,
      attempt: toStatusView(data),
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao consultar tentativa.',
    }
  }
}

export async function closeExpressSaleAttemptAction(input: {
  storeId: number
  attemptKey: string
  closeExistingReservation?: boolean
  reason?: string
}): Promise<
  | {
      success: true
      outcome:
        | 'closed_no_sale'
        | 'reservation_found'
        | 'already_committed'
        | 'expired'
        | 'failed_before_sale'
      canStartNew: boolean
      attempt: ExpressAttemptStatusView
    }
  | { success: false; message: string }
> {
  try {
    const validKey = UUID_SCHEMA.parse(input.attemptKey)
    const { userId, tenantId, storeId, admin } = await getAuthorizedExpressContext(input.storeId)

    const { data, error } = await (admin as any).rpc('close_express_sale_attempt', {
      p_tenant_id: tenantId,
      p_store_id: storeId,
      p_user_id: userId,
      p_attempt_key: validKey,
      p_close_existing_reservation: input.closeExistingReservation === true,
      p_reason: input.reason || 'operator_closed_attempt',
    })

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Não foi possível encerrar a tentativa.',
      }
    }

    return {
      success: true,
      outcome: data.outcome,
      canStartNew: data.can_start_new === true,
      attempt: toStatusView({ ...data, found: true }),
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao encerrar tentativa.',
    }
  }
}
