import { z } from 'zod'
import type { TowerDeviceAuthenticationResult } from '../server/tower-device-auth'
import { hash, opticalSchema } from './contract'
import { validEditorial } from './editorial-validator.cjs'
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const manifest = z.array(z.strictObject({
  edition: z.uuid(), sha256: digest.nullable(), data: opticalSchema.nullable(),
})).max(64)

const selection = z.array(z.uuid()).min(1).max(64)
const revisions = z.array(digest).max(64)
const editorialRevision = z.strictObject({
  format: z.literal(1), revision: z.number().int().positive(), sha256: digest, data: z.unknown(),
})

function reply(status: number, body: object = {}) {
  return Response.json({ success: status === 200, ...body }, {
    status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' },
  })
}

// The authenticated device chooses published editions, just as in configuration v1.
// There is no implicit discovery or commercial activation through this route.
export async function distributeKnowledge(
  params: URLSearchParams,
  auth: TowerDeviceAuthenticationResult,
  published: (ids: string[], reader: number, known: string[]) => Promise<unknown>,
  readEditorial?: (known: string) => Promise<unknown>,
) {
  if (auth.status !== 'authenticated') return reply(auth.status === 'invalid' ? 401 : 503)
  const ids = selection.safeParse(params.get('catalogs')?.split(','))
  const known = revisions.safeParse(params.get('known')?.split(',') ?? [])
  const previous = params.get('knownEditorial') ?? ''
  if (params.getAll('knownEditorial').length > 1 || (previous && !digest.safeParse(previous).success)) return reply(400)
  if (!ids.success || !known.success || params.getAll('catalogs').length !== 1 ||
      params.getAll('known').length > 1 || new Set(ids.data).size !== ids.data.length) return reply(400)

  try {
    const reader = params.get('reader') === '2' ? 2 : 1
    const rows = manifest.parse(await published(ids.data, reader, known.data))
    const allowed = new Set(rows.map(row => row.edition))
    if (allowed.size !== rows.length || rows.some(r => !ids.data.includes(r.edition))) return reply(503)
    if (ids.data.some(id => !allowed.has(id))) return reply(409)
    const entries = []
    for (const { edition, sha256, data } of rows) {
      if (sha256 === null && data === null) continue // Published catalog outside the reviewed set
      if (!sha256) return reply(503)
      if (data && (data.edition !== edition || data.format !== reader || hash(data) !== sha256)) return reply(503)
      if (known.data.includes(sha256)) entries.push({ edition, sha256 })
      else if (data) entries.push({ edition, sha256, data })
      else return reply(503)
    }
    const { id: deviceId, storeId, tenantId } = auth.device
    // A missing editorial migration must never prevent a technical update.
    let editorial
    if (reader === 2 && entries.length && readEditorial && params.get('editorial') === '1') {
      try {
        const row = editorialRevision.parse(await readEditorial(previous))
        if (row.sha256 === previous && row.data === null) {
          editorial = { ...row, data: undefined }
        } else if (validEditorial(row.data) && hash(row.data) === row.sha256) {
          editorial = row
        } else throw new Error('Revisão editorial inconsistente.')
      } catch {
        console.warn('[Torre] Revisão editorial indisponível. Mantendo textos locais.')
      }
    }
    return reply(200, {
      format: 1, scope: { deviceId, storeId, tenantId }, catalogs: ids.data, entries, editorial,
    })
  } catch {
    return reply(503)
  }
}
