import 'server-only'

import { redirect } from 'next/navigation'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createAsyncClient } from '@/lib/supabase/server'
import { PLATFORM_ADMIN_ROLE } from '@/lib/auth/platform-admin'

export const TOWER_USER_ROLE = 'tower_user' as const

const TOWER_PORTAL_ALLOWED_ROLES = new Set([
  TOWER_USER_ROLE,
  'admin',
  'manager',
  'store_operator',
])

type PortalProfileRow = {
  role: string | null
  tenant_id: string | null
  store_id: number | null
  full_name?: string | null
}

type PortalStoreRow = {
  id: number
  tenant_id: string
  name: string
  city: string | null
  state: string | null
  phone: string | null
  is_active: boolean
  settings: ({ tower_enabled?: unknown } & Record<string, unknown>) | null
}

export type TowerPortalSession = {
  ok: true
  userId: string
  userEmail: string | null
  userName: string | null
  role: string
  tenantId: string
  storeId: number
  storeName: string
  storeCity: string | null
  storeState: string | null
  storePhone: string | null
}

export type TowerPortalAuthFailure = {
  ok: false
  code: 'unauthenticated' | 'unauthorized_role' | 'invalid_store' | 'tower_disabled'
  message: string
}

export async function isTowerEnabledForStore(
  storeId: number,
  tenantId?: string | null,
): Promise<{ enabled: boolean; store: PortalStoreRow | null }> {
  if (!Number.isSafeInteger(storeId) || storeId <= 0) {
    return { enabled: false, store: null }
  }

  const admin = createAdminClient({ noStore: true })
  let query = admin
    .from('stores')
    .select('id, tenant_id, name, city, state, phone, is_active, settings')
    .eq('id', storeId)

  if (tenantId) {
    query = query.eq('tenant_id', tenantId)
  }

  const { data: rawStore, error } = await query.maybeSingle()
  const store = rawStore as PortalStoreRow | null
  if (error || !store || !store.is_active) {
    return { enabled: false, store: null }
  }

  return {
    enabled: store.settings?.tower_enabled === true,
    store,
  }
}

export async function authorizeTowerPortalSession(
  requestedStoreId?: number,
): Promise<TowerPortalSession | TowerPortalAuthFailure> {
  const supabase = await createAsyncClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false,
      code: 'unauthenticated',
      message: 'Sessao expirada. Faca login novamente.',
    }
  }

  const profile = (await getProfileByAdmin(user.id)) as PortalProfileRow | null
  if (!profile?.role || !profile.tenant_id || profile.role === PLATFORM_ADMIN_ROLE) {
    return {
      ok: false,
      code: 'unauthorized_role',
      message: 'Perfil sem permissao para o Portal da Torre.',
    }
  }

  if (!TOWER_PORTAL_ALLOWED_ROLES.has(profile.role)) {
    return {
      ok: false,
      code: 'unauthorized_role',
      message: 'Este usuario nao possui acesso ao Portal da Torre.',
    }
  }

  if (profile.role === TOWER_USER_ROLE) {
    if (!profile.store_id || profile.store_id <= 0) {
      return {
        ok: false,
        code: 'invalid_store',
        message: 'Usuario da Torre sem loja vinculada.',
      }
    }
    if (requestedStoreId !== undefined && profile.store_id !== requestedStoreId) {
      return {
        ok: false,
        code: 'invalid_store',
        message: 'Acesso restrito a loja vinculada a este usuario.',
      }
    }
  }

  const targetStoreId = requestedStoreId ?? profile.store_id
  if (!targetStoreId || !Number.isSafeInteger(targetStoreId) || targetStoreId <= 0) {
    return {
      ok: false,
      code: 'invalid_store',
      message: 'Loja da Torre nao informada.',
    }
  }

  if (profile.role !== 'admin' && profile.store_id !== targetStoreId) {
    return {
      ok: false,
      code: 'invalid_store',
      message: 'Acesso negado para esta loja.',
    }
  }

  const { enabled, store } = await isTowerEnabledForStore(targetStoreId, profile.tenant_id)
  if (!store) {
    return {
      ok: false,
      code: 'invalid_store',
      message: 'Loja nao encontrada ou inativa.',
    }
  }

  if (!enabled) {
    return {
      ok: false,
      code: 'tower_disabled',
      message: 'O Portal da Torre nao esta habilitado para esta loja.',
    }
  }

  const metadataName = typeof user.user_metadata?.full_name === 'string'
    ? user.user_metadata.full_name.trim()
    : null

  return {
    ok: true,
    userId: user.id,
    userEmail: user.email ?? null,
    userName: profile.full_name?.trim() || metadataName || user.email || null,
    role: profile.role,
    tenantId: store.tenant_id,
    storeId: store.id,
    storeName: store.name,
    storeCity: store.city,
    storeState: store.state,
    storePhone: store.phone,
  }
}

export async function requireTowerPortalAccess(requestedStoreId?: number): Promise<TowerPortalSession> {
  const session = await authorizeTowerPortalSession(requestedStoreId)
  if (session.ok) return session

  if (session.code === 'unauthenticated') {
    redirect('/login')
  }
  if (session.code === 'tower_disabled') {
    redirect('/login?error=tower_disabled')
  }
  redirect('/login?error=unauthorized_role')
}
