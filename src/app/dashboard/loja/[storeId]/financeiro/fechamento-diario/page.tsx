import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Lock } from 'lucide-react'
import { createAsyncClient } from '@/lib/supabase/server'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { getTenantFeatureSettingsForStore } from '@/lib/actions/tenant-features.actions'
import { getTodaySaoPauloIsoDate } from '@/lib/daily-closing/dates'
import { getConfiguredDailyClosingSupervisor } from '@/lib/daily-closing/email-supervisor'
import FechamentoDiarioInterface from '@/components/financeiro/FechamentoDiarioInterface'

export const dynamic = 'force-dynamic'

export default async function FechamentoDiarioPage({
  params,
}: {
  params: Promise<{ storeId: string }>
}) {
  const { storeId: storeIdStr } = await params
  const storeId = parseInt(storeIdStr, 10)
  if (!Number.isSafeInteger(storeId) || storeId <= 0) {
    return notFound()
  }

  const supabase = await createAsyncClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return redirect('/login')

  const profile = (await getProfileByAdmin(user.id)) as {
    role?: string | null
    store_id?: number | null
    tenant_id?: string | null
  } | null

  if (!profile?.tenant_id || !profile.role) {
    return redirect('/login?error=profile_incomplete')
  }

  if (!['admin', 'manager', 'store_operator'].includes(profile.role)) {
    return redirect('/dashboard/manager?error=access_denied')
  }

  if (profile.role !== 'admin' && Number(profile.store_id) !== storeId) {
    return redirect('/dashboard/manager?error=access_denied')
  }

  const admin = createAdminClient() as any
  const { data: storeRow } = await admin
    .from('stores')
    .select('id, tenant_id, name')
    .eq('id', storeId)
    .maybeSingle()

  if (!storeRow || storeRow.tenant_id !== profile.tenant_id) {
    return redirect('/dashboard/manager?error=access_denied')
  }

  const featureRes = await getTenantFeatureSettingsForStore(storeId)
  const isEnabled = featureRes.success && featureRes.data.daily_closing_email_enabled === true

  if (!isEnabled) {
    return (
      <div className="min-h-full bg-slate-950 text-slate-100 p-6 md:p-10">
        <div className="max-w-2xl mx-auto rounded-2xl border border-amber-500/30 bg-slate-900/80 p-8 shadow-xl">
          <div className="flex items-center gap-3 text-amber-300 mb-3">
            <Lock className="h-6 w-6 shrink-0" />
            <h1 className="text-xl font-bold">Fechamento Diário desativado para a empresa</h1>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed mb-6">
            O módulo de Fechamento Diário está desligado nas configurações da empresa. Para utilizá-lo,
            um gerente ou administrador deve ativar a opção correspondente em <strong>Configurações → Recursos da empresa</strong>.
          </p>
          <Link
            href={`/dashboard/loja/${storeId}`}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:bg-white/10 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao início da loja
          </Link>
        </div>
      </div>
    )
  }

  const supervisor = getConfiguredDailyClosingSupervisor()
  const todaySp = getTodaySaoPauloIsoDate()

  return (
    <FechamentoDiarioInterface
      storeId={storeId}
      storeName={storeRow.name || `Loja ${storeId}`}
      initialTodayDate={todaySp}
      emailSendingAvailable={supervisor.isRealProductionSupervisor}
      emailUnavailableReason={supervisor.unavailableReason}
    />
  )
}
