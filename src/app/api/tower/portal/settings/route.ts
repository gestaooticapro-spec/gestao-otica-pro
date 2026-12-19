import { createHash, randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import { settingsDatabase } from '@/lib/server/tower-settings-db'
import { nextPortalPhases, settingsSchema } from '@/lib/tower/settings-link'

const input = z.object({
  action: z.enum(['connect','poll','verify','apply','close']),
  deviceId: z.string().uuid().optional(),
  revision: z.string().uuid().optional(),
  ciphertext: z.string().regex(/^[A-Za-z0-9+/]{342}==$/).optional(),
  settings: settingsSchema.optional(),
})
function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}
export async function POST(request: NextRequest) {
  const token = request.headers.get('x-tower-link') || ''
  if (!/^[a-f0-9]{64}$/.test(token)) return reply({}, 403)
  const auth = await authorizeTowerPortalSession()
  if (!auth.ok) return reply({}, 403)
  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return reply({message:'Revise os dados da configuração.'}, 400)
  const { action, deviceId, revision, ciphertext, settings } = parsed.data
  const admin = settingsDatabase()
  const scope = { tenant_id: auth.tenantId, store_id: auth.storeId }
  const { data: devices, error } = await admin.from('tower_devices')
    .select('id,device_label').match(scope).eq('status','active')
  if (error) return reply({},503)
  if (!deviceId) return reply({devices})
  if (!devices.some(d => d.id === deviceId)) return reply({},403)
  const target = { ...scope, device_id:deviceId }
  const owner = { ...target, user_id:auth.userId, token_hash:createHash('sha256').update(token).digest('hex') }
  const links = () => admin.from('tower_settings_links')
  const now = new Date().toISOString()
  if (action === 'connect') {
    await links().delete().match(target).lte('expires_at',now)
    const { error } = await links().insert({ ...owner, revision:randomUUID(), phase:'connect',
      expires_at:new Date(Date.now()+120000).toISOString(), payload:{} })
    if (error) return reply({message:error.code === '23505'
      ? 'Já existe uma conexão com esta Torre. Feche a outra aba ou aguarde a expiração.'
      : 'Conexão indisponível. Verifique a atualização do Portal.'},409)
    return reply({phase:'connect'})
  }
  if (action === 'close') {
    const {error} = await links().delete().match(owner).neq('phase','apply')
    return reply({},error ? 503 : 200)
  }
  const {data:link,error:readError} = await links().select('revision,phase,payload,expires_at')
    .match(owner).gt('expires_at',now).maybeSingle()
  if (readError) return reply({},503)
  if (!link) return reply({message:'Conexão encerrada. Conecte novamente.'},410)
  if (action === 'poll') {
    if (link.phase === 'ready' || link.phase === 'saved') {
      const { data, error } = await admin.from('global_catalog_versions')
        .select('versionId:id,laboratorio,versao,publishedAt:published_at')
        .eq('status','published').order('published_at',{ascending:false})
      if (error) return reply({},503)
      return reply({...link,catalogs:data})
    }
    return reply({...link,payload:['key','failed'].includes(link.phase) ? link.payload : {}})
  }
  if (!revision || link.revision !== revision || nextPortalPhases[link.phase] !== action ||
      (action === 'verify' ? !ciphertext : !settings)) return reply({},409)
  const {data} = await links().update({revision:randomUUID(),phase:action,
    payload:action === 'verify' ? {ciphertext} : settings!})
    .match(owner).eq('revision',revision).gt('expires_at',new Date().toISOString()).select('phase').maybeSingle()
  return data ? reply(data) : reply({},409)
}
