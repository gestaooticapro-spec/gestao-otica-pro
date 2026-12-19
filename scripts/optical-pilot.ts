import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript'
import { z } from 'zod'
import { hash, openKnowledge, opticalSchema } from '../src/lib/optical-knowledge/contract'
import { pilot } from '../src/lib/optical-knowledge/pilot'
import { expanded } from '../src/lib/optical-knowledge/editions'

// Local build artifact. Distribute the reader with the application, never as downloaded data.
const full = process.argv.includes('--expanded')
const out = full ? 'tmp/optical-expanded' : 'tmp/optical-pilot'
mkdirSync(out, { recursive: true })
function write(name: string, value: unknown) {
  writeFileSync(join(out, name + '.json'), JSON.stringify(value, null, 2) + '\n')
}

async function main() {
  const catalogPath = process.argv.slice(2).find(arg => arg !== '--expanded')
  const packages = full ? expanded : pilot
  const catalog = catalogPath
    ? JSON.parse(readFileSync(catalogPath, 'utf8'))
    : await (await import('../src/lib/server/lens-recommendation')).loadRecommendationCatalogMulti(packages.map(p => p.edition))
  const entries = packages.map(p => {
    const sha256 = hash(p)
    const reader = openKnowledge(p, sha256, catalog)
    return { edition: p.edition, manufacturer: p.manufacturer, offers: reader.count,
      sha256, facts: hash(p.designs), bindings: hash([p.links, p.treatments, p.technicalHash]) }
  })
  const reader = transpileModule(readFileSync('src/lib/optical-knowledge/contract.ts', 'utf8'), {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
  })
  writeFileSync(join(out, 'reader.cjs'), reader.outputText)
  write('schema', z.toJSONSchema(opticalSchema))
  for (const p of packages) write(hash(p), p)
  write('manifest', { format: 1, scope: 'pilot', entries })
  console.table(entries.map(({ manufacturer, offers }) => ({ manufacturer, offers })))
}

main().catch(error => { console.error(error); process.exitCode = 1 })
