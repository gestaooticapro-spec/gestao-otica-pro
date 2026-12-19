import type { NextRequest } from 'next/server'
import { authenticateTowerDevice } from '@/lib/server/tower-device-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { distributeKnowledge } from '@/lib/optical-knowledge/distribution'
import type { Database } from '@/lib/database.types'

type ReadPackages = Database['public']['Functions']['read_tower_optical_packages']
type ReadEditorial = Database['public']['Functions']['read_tower_editorial']
type OpticalReader = {
  rpc(name: 'read_tower_editorial', args: ReadEditorial['Args']): {
    abortSignal(signal: AbortSignal): PromiseLike<{ data: ReadEditorial['Returns']; error: unknown }>
  }
  rpc(name: 'read_tower_optical_packages', args: ReadPackages['Args']):
    PromiseLike<{ data: ReadPackages['Returns']; error: unknown }>
}

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

export async function GET(request: NextRequest) {
  const auth = await authenticateTowerDevice(request).catch(() => ({ status: 'unavailable' as const }))
  return distributeKnowledge(request.nextUrl.searchParams, auth, async (ids, reader, known) => {
    const admin = createAdminClient({ noStore: true }) as unknown as OpticalReader
    const { data, error } = await admin
      .rpc('read_tower_optical_packages', { p_editions: ids, p_reader: reader, p_known: known })
    if (error) throw error
    return data
  }, async known => {
    const admin = createAdminClient({ noStore: true }) as unknown as OpticalReader
    const { data, error } = await admin
      .rpc('read_tower_editorial', { p_known: known })
      .abortSignal(AbortSignal.timeout(2000))
    if (error) throw error
    return data
  })
}
