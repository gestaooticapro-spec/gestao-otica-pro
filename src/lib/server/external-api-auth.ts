import 'server-only'

import { createHash, randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { EXTERNAL_API_SCOPE_SALES_READ } from '@/lib/external-sales-api'

const RATE_LIMIT_MAX_REQUESTS = 60
const RATE_LIMIT_WINDOW_MS = 60_000

const rateLimitStore = new Map<string, { count: number; resetAt: number }>()

type ExternalApiKeyRow = {
  id: string
  tenant_id: string
  label: string
  allowed_store_ids: Array<number | string>
  scopes: string[]
  revoked_at: string | null
}

type AllowedStoreRow = {
  id: number
  name: string
}

export type ExternalApiAuthContext = {
  keyId: string
  tenantId: string
  label: string
  allowedStoreIds: number[]
  storeNameMap: Map<number, string>
  scopes: string[]
}

export type ExternalApiAuthResult =
  | { ok: true; context: ExternalApiAuthContext }
  | { ok: false; response: NextResponse }

export function hashExternalApiToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function generateExternalApiToken(): {
  token: string
  keyPrefix: string
  keyHash: string
} {
  const token = `mbo_live_${randomBytes(24).toString('base64url')}`
  return {
    token,
    keyPrefix: token.slice(0, 16),
    keyHash: hashExternalApiToken(token),
  }
}

function jsonNoStore(body: unknown, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

function checkRateLimit(keyId: string): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now()
  const existing = rateLimitStore.get(keyId)

  if (!existing || now >= existing.resetAt) {
    rateLimitStore.set(keyId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    // Opportunistic cleanup to keep map bounded.
    if (rateLimitStore.size > 500) {
      for (const [id, entry] of rateLimitStore.entries()) {
        if (now >= entry.resetAt) rateLimitStore.delete(id)
      }
    }
    return { allowed: true }
  }

  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    return { allowed: false, retryAfterSeconds }
  }

  existing.count += 1
  return { allowed: true }
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? request.headers.get('Authorization')
  if (!header) return null
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim())
  if (!match) return null
  const token = match[1].trim()
  return token.length > 0 ? token : null
}

export async function authenticateExternalApiRequest(
  request: Request,
  requiredScope = EXTERNAL_API_SCOPE_SALES_READ
): Promise<ExternalApiAuthResult> {
  const token = extractBearerToken(request)
  if (!token) {
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Unauthorized', message: 'Missing or invalid Authorization Bearer token.' },
        401
      ),
    }
  }

  const keyHash = hashExternalApiToken(token)
  const admin = createAdminClient()

  const { data: keyData, error: keyError } = await (admin.from('external_api_keys') as any)
    .select('id, tenant_id, label, allowed_store_ids, scopes, revoked_at')
    .eq('key_hash', keyHash)
    .is('revoked_at', null)
    .maybeSingle()

  if (keyError) {
    console.error('[external-api-auth] Failed to validate API key:', keyError.message)
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Internal Server Error', message: 'Authentication service unavailable.' },
        500
      ),
    }
  }

  const key = keyData as ExternalApiKeyRow | null
  if (!key) {
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Unauthorized', message: 'Invalid or revoked API token.' },
        401
      ),
    }
  }

  const scopes = Array.isArray(key.scopes) ? key.scopes : []
  if (!scopes.includes(requiredScope)) {
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Forbidden', message: `API token lacks required scope '${requiredScope}'.` },
        403
      ),
    }
  }

  const rateLimit = checkRateLimit(key.id)
  if (!rateLimit.allowed) {
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Too Many Requests', message: 'Rate limit exceeded (60 requests per minute).' },
        429,
        { 'Retry-After': String(rateLimit.retryAfterSeconds) }
      ),
    }
  }

  const configuredStoreIds = (Array.isArray(key.allowed_store_ids) ? key.allowed_store_ids : [])
    .map((id) => Number(id))
    .filter((id) => Number.isSafeInteger(id) && id > 0)

  if (configuredStoreIds.length === 0) {
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Forbidden', message: 'API token has no authorized stores.' },
        403
      ),
    }
  }

  const { data: storesData, error: storesError } = await admin
    .from('stores')
    .select('id, name')
    .eq('tenant_id', key.tenant_id)
    .in('id', configuredStoreIds)
    .order('id', { ascending: true })

  if (storesError) {
    console.error('[external-api-auth] Failed to load authorized stores:', storesError.message)
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Internal Server Error', message: 'Failed to verify authorized stores.' },
        500
      ),
    }
  }

  const stores = (storesData ?? []) as AllowedStoreRow[]
  if (stores.length === 0) {
    return {
      ok: false,
      response: jsonNoStore(
        { error: 'Forbidden', message: 'No active stores authorized for this API token.' },
        403
      ),
    }
  }

  const allowedStoreIds = stores.map((store) => Number(store.id))
  const storeNameMap = new Map<number, string>(
    stores.map((store) => [Number(store.id), store.name])
  )

  // Fire-and-forget usage timestamp update so auth latency stays low.
  void Promise.resolve(
    (admin.from('external_api_keys') as any)
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', key.id)
  ).catch((err: unknown) => {
    console.warn('[external-api-auth] Failed to update last_used_at:', err)
  })

  return {
    ok: true,
    context: {
      keyId: key.id,
      tenantId: key.tenant_id,
      label: key.label,
      allowedStoreIds,
      storeNameMap,
      scopes,
    },
  }
}

export function resolveAuthorizedStoreIds(
  context: ExternalApiAuthContext,
  requestedStoreId: number | null
): { ok: true; storeIds: number[] } | { ok: false; response: NextResponse } {
  if (requestedStoreId === null) {
    return { ok: true, storeIds: context.allowedStoreIds }
  }

  if (!context.allowedStoreIds.includes(requestedStoreId)) {
    return {
      ok: false,
      response: jsonNoStore(
        {
          error: 'Forbidden',
          message: `Store ${requestedStoreId} is not authorized for this API token.`,
        },
        403
      ),
    }
  }

  return { ok: true, storeIds: [requestedStoreId] }
}
