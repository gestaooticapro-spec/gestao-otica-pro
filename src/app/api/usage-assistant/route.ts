import { NextResponse } from 'next/server'
import { createAsyncClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { canUseUsageAssistant, getUsageDestinations, parseUsageRequest, type UsageProfile, type UsageRole } from '@/lib/usage-assistant'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import { generateTowerUsageAnswer, generateUsageAnswer } from '@/lib/server/usage-assistant'
import { isBonusCredEnabledForStore } from '@/lib/payment-methods'
import type { StoreSettings } from '@/lib/store-modules'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const requests = new Map<string, { count: number; expires: number; pending: boolean }>()
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  let release: (() => void) | undefined
  try {
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin) return json({ error: 'Origem não permitida.' }, 403)
    if (Number(request.headers.get('content-length')) > 70000) return json({ error: 'A conversa está muito longa. Inicie uma nova conversa.' }, 413)
    const raw = await request.text()
    if (Buffer.byteLength(raw, 'utf8') > 70000) return json({ error: 'A conversa está muito longa. Inicie uma nova conversa.' }, 413)
    let body: unknown
    try { body = JSON.parse(raw) } catch { return json({ error: 'Não foi possível ler a pergunta.' }, 400) }
    const input = parseUsageRequest(body)
    if (!input) return json({ error: 'Confira a pergunta ou inicie uma nova conversa.' }, 400)

    let userId: string
    let dashboardAccess: {
      role: UsageRole
      settings: StoreSettings | null
      tenantFeatures: { indicated_by_enabled: boolean; daily_closing_email_enabled: boolean }
      bonusCredEnabled: boolean
    } | undefined
    if (input.scope === 'tower') {
      const session = await authorizeTowerPortalSession(input.storeId)
      if (!session.ok) {
        return json({ error: session.message }, session.code === 'unauthenticated' ? 401 : 403)
      }
      userId = session.userId
    } else {
      const supabase = await createAsyncClient()
      const { data: { user }, error } = await supabase.auth.getUser()
      if (error || !user) return json({ error: 'Sua sessão terminou. Entre novamente no sistema.' }, 401)
      userId = user.id
      const profile = await getProfileByAdmin(user.id) as UsageProfile | null
      const admin = createAdminClient()
      const { data: rawStore, error: storeError } = await admin.from('stores')
        .select('tenant_id, settings').eq('id', input.storeId).maybeSingle()
      if (storeError) return json({ error: 'Não foi possível verificar o acesso da loja. Tente novamente.' }, 503)
      const store = rawStore as { tenant_id: string | null; settings: StoreSettings | null } | null
      if (!store || !canUseUsageAssistant(profile, store, input.storeId)) return json({ error: 'Você não tem acesso a esta loja.' }, 403)
      let tenantFeatures = { indicated_by_enabled: false, daily_closing_email_enabled: false }
      if (store.tenant_id) {
        const { data: rawTenantFeatures } = await (admin.from('tenant_feature_settings') as any)
          .select('indicated_by_enabled, daily_closing_email_enabled')
          .eq('tenant_id', store.tenant_id)
          .maybeSingle()
        if (rawTenantFeatures) {
          tenantFeatures = {
            indicated_by_enabled: rawTenantFeatures.indicated_by_enabled === true,
            daily_closing_email_enabled: rawTenantFeatures.daily_closing_email_enabled === true,
          }
        }
      }
      dashboardAccess = {
        role: profile!.role as UsageRole,
        settings: store.settings,
        tenantFeatures,
        bonusCredEnabled: isBonusCredEnabledForStore(input.storeId),
      }
    }

    const now = Date.now()
    for (const [key, item] of requests) if (item.expires <= now && !item.pending) requests.delete(key)
    const key = `${userId}:${input.storeId}`
    const previous = requests.get(key)
    if (previous?.pending || (previous && previous.expires > now && previous.count >= 12)) {
      return json({ error: 'Aguarde um pouco antes de enviar outra pergunta.' }, 429)
    }
    const bucket = previous && previous.expires > now ? previous : { count: 0, expires: now + 60000, pending: false }
    bucket.count++
    bucket.pending = true
    requests.set(key, bucket)
    release = () => { bucket.pending = false }

    const conversation = {
      message: input.message,
      history: input.history,
      signal: request.signal,
      logUsage: ['localhost', '127.0.0.1', '::1', '[::1]'].includes(new URL(request.url).hostname),
    }
    if (!dashboardAccess) return json(await generateTowerUsageAnswer(conversation))

    const { role, settings, tenantFeatures, bonusCredEnabled } = dashboardAccess
    return json(await generateUsageAnswer({
      ...conversation,
      role,
      settings,
      tenantFeatures,
      bonusCredEnabled,
      destinations: getUsageDestinations(input.storeId, role, settings, {
        dailyClosingEnabled: tenantFeatures.daily_closing_email_enabled,
      }),
    }))
  } catch {
    return json({ error: 'Não consegui consultar a base agora. Tente novamente em alguns instantes.' }, 503)
  } finally {
    release?.()
  }
}
