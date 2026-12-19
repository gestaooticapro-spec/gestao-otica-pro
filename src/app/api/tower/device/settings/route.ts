import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { authenticateTowerDevice } from '@/lib/server/tower-device-auth'
import { settingsDatabase } from '@/lib/server/tower-settings-db'
import { nextDevicePhases, settingsSchema } from '@/lib/tower/settings-link'

function reply(data: object, status = 200) {
  return NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}})
}
export async function POST(request: NextRequest) {
  const auth = await authenticateTowerDevice(request)
  if (auth.status !== 'authenticated') return reply({},auth.status === 'invalid' ? 401 : 503)
  const { id:device_id, tenantId:tenant_id, storeId:store_id } = auth.device
  const target = { device_id, tenant_id, store_id }
  const admin = settingsDatabase()
  const links = () => admin.from('tower_settings_links')
  const {data:link,error} = await links().select('revision,phase,token_hash,expires_at,payload').match(target).maybeSingle()
  if (error) return reply({},503)
  if (!link) return reply({active:false})
  if (Date.parse(link.expires_at) <= Date.now()) {
    await links().delete().match(target).eq('revision',link.revision)
    return reply({active:false})
  }
  const body = await request.json().catch(()=>null)
  if (body?.ack) {
    const {revision,phase,payload} = body.ack
    if (!nextDevicePhases[link.phase] || revision !== link.revision ||
        (phase !== 'failed' && nextDevicePhases[link.phase] !== phase)) return reply({},409)
    if (phase === 'failed' ? typeof payload?.message !== 'string' :
        phase === 'key' ? typeof payload?.key !== 'string' :
        !settingsSchema.safeParse(payload).success || !Array.isArray(payload.installed) || !Array.isArray(payload.brands)) {
      return reply({},400)
    }
    const lifetime = phase === 'ready' ? 600000 : phase === 'failed' ? 15000 : null
    const {data} = await links().update({revision:randomUUID(),phase,payload,
      ...(lifetime ? {expires_at:new Date(Date.now()+lifetime).toISOString()} : {})})
      .match(target).eq('revision',revision).gt('expires_at',new Date().toISOString()).select('phase').maybeSingle()
    return data ? reply({active:true}) : reply({},409)
  }
  const {phase,revision,token_hash,expires_at,payload} = link
  return reply({active:true, job:nextDevicePhases[phase]
    ? {phase,revision,channel:token_hash,expiresAt:expires_at,payload} : null})
}
