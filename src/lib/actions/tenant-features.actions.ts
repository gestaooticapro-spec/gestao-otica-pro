'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { type TenantFeatureSettings } from '@/lib/tenant-features'

type StoreAccessProfile = {
  role: string | null
  store_id: number | null
  tenant_id: string | null
}

async function resolveAuthorizedTenantStore(
  storeId: number,
  options: { requireManagerOrAdmin?: boolean } = {}
) {
  if (!Number.isSafeInteger(storeId) || storeId <= 0) {
    throw new Error('Loja inválida.')
  }

  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  const profile = (await getProfileByAdmin(user.id)) as StoreAccessProfile | null
  if (!profile?.tenant_id) {
    throw new Error('Perfil sem empresa vinculada.')
  }

  if (options.requireManagerOrAdmin) {
    if (profile.role !== 'admin' && profile.role !== 'manager') {
      throw new Error('Apenas gerentes de loja ou administradores podem alterar recursos da empresa.')
    }
  }

  const admin = createAdminClient()
  const { data: store, error: storeError } = await (admin.from('stores') as any)
    .select('id, tenant_id')
    .eq('id', storeId)
    .eq('tenant_id', profile.tenant_id)
    .maybeSingle()

  if (storeError) {
    throw new Error('Falha ao validar a loja autorizada.')
  }
  if (!store) {
    throw new Error('Loja não encontrada nesta empresa.')
  }

  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) {
    throw new Error('Sem acesso à loja informada.')
  }

  if (profile.role === 'manager' && !Number.isSafeInteger(Number(profile.store_id))) {
    throw new Error('Gerente sem loja vinculada nesta empresa.')
  }

  return {
    userId: user.id,
    profile,
    tenantId: profile.tenant_id,
    storeId,
    admin,
  }
}

export async function getTenantFeatureSettingsForStore(storeId: number): Promise<
  | { success: true; data: TenantFeatureSettings }
  | { success: false; message: string }
> {
  try {
    const { tenantId, admin } = await resolveAuthorizedTenantStore(storeId)
    const { data, error } = await (admin.from('tenant_feature_settings') as any)
      .select('tenant_id, indicated_by_enabled, daily_closing_email_enabled, updated_at, updated_by_user_id')
      .eq('tenant_id', tenantId)
      .maybeSingle()

    if (error) {
      return {
        success: false,
        message: 'Não foi possível consultar as preferências da empresa no banco.',
      }
    }

    if (!data) {
      return {
        success: true,
        data: {
          tenant_id: tenantId,
          indicated_by_enabled: false,
          daily_closing_email_enabled: false,
          exists: false,
          updated_at: null,
          updated_by_user_id: null,
        },
      }
    }

    return {
      success: true,
      data: {
        tenant_id: String(data.tenant_id),
        indicated_by_enabled: data.indicated_by_enabled === true,
        daily_closing_email_enabled: data.daily_closing_email_enabled === true,
        exists: true,
        updated_at: data.updated_at || null,
        updated_by_user_id: data.updated_by_user_id || null,
      },
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao consultar recursos da empresa.',
    }
  }
}

export async function updateTenantFeatureSettingsForStore(
  storeId: number,
  patch: {
    indicated_by_enabled?: boolean | null
    daily_closing_email_enabled?: boolean | null
  }
): Promise<
  | { success: true; message: string; data: TenantFeatureSettings }
  | { success: false; message: string }
> {
  try {
    const { userId, tenantId, admin } = await resolveAuthorizedTenantStore(storeId, {
      requireManagerOrAdmin: true,
    })

    const { data, error } = await (admin as any).rpc('update_tenant_feature_settings', {
      p_tenant_id: tenantId,
      p_user_id: userId,
      p_indicated_by_enabled: patch.indicated_by_enabled ?? null,
      p_daily_closing_email_enabled: patch.daily_closing_email_enabled ?? null,
    })

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Não foi possível salvar os recursos da empresa.',
      }
    }

    const { data: tenantStores } = await (admin.from('stores') as any)
      .select('id')
      .eq('tenant_id', tenantId)

    const storeIds = Array.isArray(tenantStores) && tenantStores.length > 0
      ? tenantStores.map((row: { id: number }) => Number(row.id))
      : [storeId]

    for (const targetStoreId of storeIds) {
      revalidatePath(`/dashboard/loja/${targetStoreId}`, 'layout')
      revalidatePath(`/dashboard/loja/${targetStoreId}/config`)
      revalidatePath(`/dashboard/loja/${targetStoreId}/pdv-express`)
      revalidatePath(`/dashboard/loja/${targetStoreId}/atendimento`)
      revalidatePath(`/dashboard/loja/${targetStoreId}/financeiro/fechamento-diario`)
    }

    return {
      success: true,
      message: 'Recursos da empresa atualizados para todas as lojas.',
      data: {
        tenant_id: String(data.tenant_id || tenantId),
        indicated_by_enabled: data.indicated_by_enabled === true,
        daily_closing_email_enabled: data.daily_closing_email_enabled === true,
        exists: true,
        updated_at: data.updated_at || null,
        updated_by_user_id: data.updated_by_user_id || userId,
      },
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erro ao atualizar recursos da empresa.',
    }
  }
}
