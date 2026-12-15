type Version = {
  id: string
  laboratorio: string
  versao: string
  status: string
  publishedAt: string | null
  createdAt: string
}

export function catalogUpdates(versions: Version[], activeIds: string[]) {
  const date = (v: Version) => Date.parse(v.publishedAt || v.createdAt)
  const published = versions.filter(v => v.status === 'published')
  const active = new Set(activeIds)
  const updates = []
  for (const current of versions.filter(v => active.has(v.id))) {
    // Uma tabela antiga pode ter sido republicada depois da atual.
    const latest = published.filter(v => v.laboratorio === current.laboratorio &&
      Date.parse(v.createdAt) > Date.parse(current.createdAt))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || date(b) - date(a))[0]
    if (latest && !active.has(latest.id)) {
      updates.push({ current, latest })
    }
  }
  return updates
}

export type CatalogUpdate = ReturnType<typeof catalogUpdates>[number]
