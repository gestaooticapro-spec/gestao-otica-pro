'use server'

import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  continueRecommendationConversation,
  startRecommendationConversation,
  type RecommendationCaseInput,
  type RecommendationConversationState,
} from '@/lib/server/lens-recommendation'
import { loadStoreAiSuggestionConfigInternal } from '@/lib/server/store-ai-config.internal'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { getAllLensGeometries } from '@/lib/actions/lens-geometry.actions'
import { getCompletedTowerHeatmapResult } from '@/lib/actions/tower-heatmap.actions'
import { authorizeTowerStoreAccess } from '@/lib/server/tower-device-web-session'

const RecommendationCaseSchema = z.object({
  storeId: z.number().int().positive().optional(),
  versionId: z.string().uuid(),
  versionIds: z.array(z.string().uuid()).optional(),
  idade: z.number().int().positive().optional().nullable(),
  marca_atual: z.string().optional().nullable(),
  esferico: z.number().nullable(),
  cilindrico: z.number().nullable(),
  adicao: z.number().optional().nullable(),
  receita: z.object({
    od: z.object({ esferico: z.number().finite().min(-30).max(30).nullable(), cilindrico: z.number().finite().min(-15).max(15).nullable(), eixo: z.number().finite().min(0).max(180).optional().nullable() }),
    oe: z.object({ esferico: z.number().finite().min(-30).max(30).nullable(), cilindrico: z.number().finite().min(-15).max(15).nullable(), eixo: z.number().finite().min(0).max(180).optional().nullable() }),
    olhos_utilizaveis: z.enum(['ambos', 'od', 'oe']).optional(),
  }).optional(),
  rotina_tags: z.array(z.string()).default([]),
  objetivo_tags: z.array(z.string()).default([]),
  desired_benefits: z.array(z.string()).default([]),
  preferred_features: z.array(z.string()).default([]),
  rejected_features: z.array(z.string()).default([]),
  budget_mode: z.enum(['economico', 'intermediario', 'premium']).optional().default('intermediario'),
  budget_signal: z.enum(['informado', 'nao_informado']).optional(),
  adaptation_difficulty: z.enum(['baixa', 'media', 'alta']).optional().nullable(),
  notes: z.string().optional().nullable(),
  targetPrice: z.number().optional().nullable(),
  topN: z.number().int().min(1).max(10).optional().default(3),
  heatmapSessionId: z.string().uuid().optional(),
})

const RecommendationConversationSchema = z.object({
  state: z.custom<RecommendationConversationState>(),
  userMessage: z.string().min(2),
  topN: z.number().int().min(1).max(10).optional().default(3),
})

export type LensRecommendationActionResult = {
  success: boolean
  message: string
  data?: unknown
}

async function ensureAuthenticated(storeId?: number) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    if (storeId) {
      const profile = await getProfileByAdmin(user.id) as { tenant_id?: string | null; store_id?: number | null; role?: string | null } | null
      if (!profile?.tenant_id || (profile.role !== 'admin' && Number(profile.store_id) !== Number(storeId))) {
        throw new Error('Acesso negado à loja.')
      }
      const { data: store } = await createAdminClient()
        .from('stores')
        .select('id, tenant_id')
        .eq('id', storeId)
        .maybeSingle() as { data: { id: number; tenant_id: string | null } | null }
      if (!store || store.tenant_id !== profile.tenant_id) {
        throw new Error('Loja não encontrada nesta empresa.')
      }
    }
    return
  }
  if (storeId) {
    const towerAccess = await authorizeTowerStoreAccess(storeId)
    if (towerAccess.ok) return
    throw new Error(towerAccess.message)
  }

  if (!user) {
    throw new Error('Usuário não autenticado.')
  }
}

function toCaseInput(payload: z.infer<typeof RecommendationCaseSchema>): RecommendationCaseInput {
  return {
    idade: payload.idade,
    marca_atual: payload.marca_atual,
    esferico: payload.esferico,
    cilindrico: payload.cilindrico,
    adicao: payload.adicao,
    receita: payload.receita,
    rotina_tags: payload.rotina_tags,
    objetivo_tags: payload.objetivo_tags,
    desired_benefits: payload.desired_benefits,
    preferred_features: payload.preferred_features,
    rejected_features: payload.rejected_features,
    budget_mode: payload.budget_mode,
    budget_signal: payload.budget_signal,
    adaptation_difficulty: payload.adaptation_difficulty,
    notes: payload.notes,
    targetPrice: payload.targetPrice ?? null,
  }
}

export async function generateLensRecommendationsAction(
  input: unknown,
): Promise<LensRecommendationActionResult> {
  try {
    const parsed = RecommendationCaseSchema.parse(input)
    await ensureAuthenticated(parsed.storeId)

    const aiConfig = parsed.storeId
      ? await loadStoreAiSuggestionConfigInternal(parsed.storeId)
      : undefined
    let heatmap: { samples: Array<{ x: number; y: number; targetX: number; targetY: number }>; geometries: Awaited<ReturnType<typeof getAllLensGeometries>> } | undefined

    if (parsed.heatmapSessionId && parsed.storeId) {
      const heatmapResult = await getCompletedTowerHeatmapResult({
        storeId: parsed.storeId,
        sessionId: parsed.heatmapSessionId,
      })
      if (heatmapResult.success && heatmapResult.data?.summary.isReliable) {
        heatmap = {
          samples: heatmapResult.data.targetSamples.map((sample) => ({
            x: sample.lensX,
            y: sample.lensY,
            targetX: sample.targetX,
            targetY: sample.targetY,
          })),
          geometries: await getAllLensGeometries(),
        }
      }
    }

    const result = await startRecommendationConversation({
      versionId: parsed.versionId,
      versionIds: parsed.versionIds,
      caseInput: toCaseInput(parsed),
      aiConfig,
      topN: parsed.topN,
      heatmap,
    })

    return {
      success: true,
      message: 'Recomendações geradas.',
      data: result,
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao gerar recomendações.',
    }
  }
}

export async function continueLensRecommendationConversationAction(
  input: unknown,
): Promise<LensRecommendationActionResult> {
  try {
    await ensureAuthenticated()
    const parsed = RecommendationConversationSchema.parse(input)

    const result = await continueRecommendationConversation({
      state: parsed.state,
      userMessage: parsed.userMessage,
      topN: parsed.topN,
    })

    return {
      success: true,
      message: 'Conversa de recomendação atualizada.',
      data: result,
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao continuar recomendação.',
    }
  }
}
