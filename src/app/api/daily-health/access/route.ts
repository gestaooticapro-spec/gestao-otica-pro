import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getDailyHealthManagerGrant } from '@/lib/daily-health-access'

const bodySchema = z.object({ storeId: z.coerce.number().int().positive() })

export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'Loja inválida' }, { status: 400 })

  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })

  const profile = await getProfileByAdmin(user.id) as { role?: string | null; store_id?: number | null } | null
  if (!profile || (profile.role !== 'admin' && Number(profile.store_id) !== body.data.storeId)) {
    return NextResponse.json({ error: 'Acesso negado para esta loja' }, { status: 403 })
  }

  const grant = await getDailyHealthManagerGrant(body.data.storeId)
  if (!grant) return NextResponse.json({ error: 'PIN de gerente necessário' }, { status: 403 })

  const admin = createAdminClient()
  const { error } = await (admin.from('daily_store_health_access_events') as any).insert({
    store_id: body.data.storeId,
    employee_id: grant.employeeId,
    user_id: user.id,
  })

  if (error) {
    console.error('[Daily health] access log failed', error)
    return NextResponse.json({ error: 'Não foi possível registrar o acesso' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
