'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePlatformAdmin } from '@/lib/auth/platform-admin'
import { createAdminClient } from '@/lib/supabase/admin'
import { EXTERNAL_API_SCOPE_SALES_READ } from '@/lib/external-sales-api'
import { generateExternalApiToken } from '@/lib/server/external-api-auth'

export type ExternalApiTenantOption = {
  id: string
  name: string
}

export type ExternalApiStoreOption = {
  id: number
  tenantId: string
  name: string
}

export type ExternalApiKeySummary = {
  id: string
  tenantId: string
  tenantName: string
  label: string
  keyPrefix: string
  allowedStoreIds: number[]
  allowedStoreNames: string[]
  scopes: string[]
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
}

export type ExternalApiKeysAdminData = {
  migrationPending: boolean
  migrationMessage: string | null
  tenants: ExternalApiTenantOption[]
  stores: ExternalApiStoreOption[]
  keys: ExternalApiKeySummary[]
}

export type CreateExternalApiKeyInput = {
  tenantId: string
  label: string
  allowedStoreIds: number[]
}

export type CreateExternalApiKeyResult = {
  success: boolean
  message: string
  token?: string
  key?: ExternalApiKeySummary
}

export type RevokeExternalApiKeyResult = {
  success: boolean
  message: string
}

type TenantRow = { id: string; name: string }
type StoreRow = { id: number; tenant_id: string; name: string }
type KeyRow = {
  id: string
  tenant_id: string
  label: string
  key_prefix: string
  allowed_store_ids: Array<number | string>
  scopes: string[]
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

const createKeySchema = z.object({
  tenantId: z.string().uuid('Selecione uma rede/tenant válida.'),
  label: z
    .string()
    .trim()
    .min(3, 'Informe uma identificação com pelo menos 3 caracteres.')
    .max(80, 'Identificação deve ter no máximo 80 caracteres.'),
  allowedStoreIds: z
    .array(z.number().int().positive())
    .min(1, 'Selecione pelo menos uma loja autorizada.'),
})

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  if (error.code === '42P01' || error.code === 'PGRST205') return true
  const message = (error.message ?? '').toLowerCase()
  return message.includes('external_api_keys') && (
    message.includes('does not exist') || message.includes('could not find the table')
  )
}

export async function getExternalApiKeysData(): Promise<ExternalApiKeysAdminData> {
  await requirePlatformAdmin()
  const admin = createAdminClient()

  const [tenantsRes, storesRes, keysRes] = await Promise.all([
    (admin.from('tenants') as any).select('id, name').order('name', { ascending: true }),
    admin.from('stores').select('id, tenant_id, name').order('name', { ascending: true }),
    (admin.from('external_api_keys') as any)
      .select(
        'id, tenant_id, label, key_prefix, allowed_store_ids, scopes, last_used_at, revoked_at, created_at'
      )
      .order('created_at', { ascending: false }),
  ])

  const tenants = ((tenantsRes.data ?? []) as TenantRow[]).map((t) => ({
    id: t.id,
    name: t.name,
  }))
  const stores = ((storesRes.data ?? []) as StoreRow[]).map((s) => ({
    id: Number(s.id),
    tenantId: s.tenant_id,
    name: s.name,
  }))

  const tenantMap = new Map(tenants.map((t) => [t.id, t.name]))
  const storeMap = new Map(stores.map((s) => [s.id, s.name]))

  if (keysRes.error) {
    if (isMissingTableError(keysRes.error)) {
      return {
        migrationPending: true,
        migrationMessage:
          'A tabela external_api_keys ainda não existe no banco. Execute a migration supabase/migrations/20261228220000_external_sales_api.sql no Supabase antes de gerar tokens.',
        tenants,
        stores,
        keys: [],
      }
    }
    throw new Error(`Falha ao carregar chaves de API externa: ${keysRes.error.message}`)
  }

  const keys: ExternalApiKeySummary[] = ((keysRes.data ?? []) as KeyRow[]).map((row) => {
    const storeIds = (Array.isArray(row.allowed_store_ids) ? row.allowed_store_ids : [])
      .map((id) => Number(id))
      .filter((id) => Number.isSafeInteger(id) && id > 0)

    return {
      id: row.id,
      tenantId: row.tenant_id,
      tenantName: tenantMap.get(row.tenant_id) ?? row.tenant_id,
      label: row.label,
      keyPrefix: row.key_prefix,
      allowedStoreIds: storeIds,
      allowedStoreNames: storeIds.map((id) => storeMap.get(id) ?? `Loja #${id}`),
      scopes: Array.isArray(row.scopes) ? row.scopes : [],
      lastUsedAt: row.last_used_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    }
  })

  return {
    migrationPending: false,
    migrationMessage: null,
    tenants,
    stores,
    keys,
  }
}

export async function createExternalApiKey(
  input: CreateExternalApiKeyInput
): Promise<CreateExternalApiKeyResult> {
  const { user } = await requirePlatformAdmin()

  const parsed = createKeySchema.safeParse({
    tenantId: input.tenantId,
    label: input.label,
    allowedStoreIds: Array.from(new Set(input.allowedStoreIds.map(Number))),
  })
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
    }
  }

  const admin = createAdminClient()

  const [{ data: tenantData }, { data: storesData, error: storesError }] = await Promise.all([
    (admin.from('tenants') as any)
      .select('id, name')
      .eq('id', parsed.data.tenantId)
      .maybeSingle(),
    admin
      .from('stores')
      .select('id, name, tenant_id')
      .eq('tenant_id', parsed.data.tenantId)
      .in('id', parsed.data.allowedStoreIds),
  ])

  const tenant = tenantData as TenantRow | null
  if (!tenant) {
    return { success: false, message: 'Rede/tenant não encontrado.' }
  }

  if (storesError) {
    return { success: false, message: 'Não foi possível validar as lojas selecionadas.' }
  }

  const validStores = (storesData ?? []) as StoreRow[]
  if (validStores.length !== parsed.data.allowedStoreIds.length) {
    return {
      success: false,
      message: 'Uma ou mais lojas selecionadas não pertencem à rede informada.',
    }
  }

  const { token, keyPrefix, keyHash } = generateExternalApiToken()
  const scopes = [EXTERNAL_API_SCOPE_SALES_READ]

  const { data: insertedData, error: insertError } = await (admin.from('external_api_keys') as any)
    .insert({
      tenant_id: tenant.id,
      label: parsed.data.label,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      allowed_store_ids: validStores.map((s) => Number(s.id)),
      scopes,
      created_by_user_id: user.id,
    })
    .select(
      'id, tenant_id, label, key_prefix, allowed_store_ids, scopes, last_used_at, revoked_at, created_at'
    )
    .single()

  if (insertError) {
    if (isMissingTableError(insertError)) {
      return {
        success: false,
        message:
          'A tabela external_api_keys ainda não existe. Aplique a migration 20261228220000_external_sales_api.sql no Supabase primeiro.',
      }
    }
    return {
      success: false,
      message: `Não foi possível gerar o token: ${insertError.message}`,
    }
  }

  const row = insertedData as KeyRow
  const storeIds = validStores.map((s) => Number(s.id))
  const storeNameMap = new Map(validStores.map((s) => [Number(s.id), s.name]))

  revalidatePath('/admin/integracoes')

  return {
    success: true,
    message: 'Token gerado com sucesso. Copie agora — ele não será exibido novamente.',
    token,
    key: {
      id: row.id,
      tenantId: row.tenant_id,
      tenantName: tenant.name,
      label: row.label,
      keyPrefix: row.key_prefix,
      allowedStoreIds: storeIds,
      allowedStoreNames: storeIds.map((id) => storeNameMap.get(id) ?? `Loja #${id}`),
      scopes: Array.isArray(row.scopes) ? row.scopes : scopes,
      lastUsedAt: row.last_used_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    },
  }
}

export async function revokeExternalApiKey(keyId: string): Promise<RevokeExternalApiKeyResult> {
  await requirePlatformAdmin()

  const parsedId = z.string().uuid('ID de chave inválido.').safeParse(keyId)
  if (!parsedId.success) {
    return { success: false, message: 'Identificador de chave inválido.' }
  }

  const admin = createAdminClient()
  const { data, error } = await (admin.from('external_api_keys') as any)
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', parsedId.data)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle()

  if (error) {
    return {
      success: false,
      message: `Falha ao revogar token: ${error.message}`,
    }
  }

  if (!data) {
    return {
      success: false,
      message: 'Token não encontrado ou já revogado.',
    }
  }

  revalidatePath('/admin/integracoes')
  return { success: true, message: 'Token revogado com sucesso.' }
}
