// Run with node --env-file=.env.local --require tsx/cjs. Default is a full rollback.
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { Client } = require('pg')
const { hash, openKnowledge, opticalSchema } = require('../src/lib/optical-knowledge/contract.ts')
const version = '20261216180000'
const name = 'optical_knowledge'
const migration = readFileSync(join(__dirname, '../supabase/migrations/', version + '_' + name + '.sql'), 'utf8')

async function install(client) {
  const existing = await client.query('select name, statements from supabase_migrations.schema_migrations where version=$1',[version])
  if (existing.rows.length) {
    if (existing.rows[0].name !== name) throw Error('Versão da migração ocupada.')
    return
  }
  await client.query(migration)
  await client.query('insert into supabase_migrations.schema_migrations(version,name,statements) values ($1,$2,$3)',
    [version,name,[migration]])
}

// Called within a transaction. New editions never change the revision of an older edition.
async function publish(client, input, reason, expected = null) {
  const data = opticalSchema.parse(input)
  const digest = hash(data)
  const { rows: active } = await client.query(
    "select id from public.global_catalog_versions where id=$1 and status='published' and laboratorio=$2 for share",
    [data.edition,data.manufacturer])
  if (active.length !== 1) throw Error('Edição indisponível ou laboratório divergente.')
  const { rows } = await client.query(
    'select package_hash from optical_knowledge.publications where edition=$1 and reader=$2 order by id desc limit 1',
    [data.edition,data.format])
  const current = rows[0]?.package_hash ?? null
  if (current === digest) return false
  if (current !== expected) throw Error('A revisão mudou. Confira o conteúdo atual antes de publicar.')
  const { rows: [publication] } = await client.query(`
    insert into optical_knowledge.publications
      (edition,reader,manufacturer,package_hash,technical_hash,treatments,missing_grades,reason)
    values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [data.edition,data.format,data.manufacturer,digest,data.technicalHash,JSON.stringify(data.treatments),
      data.missingGrades ? JSON.stringify(data.missingGrades) : null,reason])
  const designs = JSON.stringify(data.designs.map(facts => ({ digest:hash(facts), facts })))
  await client.query(`
    insert into optical_knowledge.design_revisions(digest,design_key,facts)
    select d->>'digest', d->'facts'->>'key', d->'facts' from jsonb_array_elements($1::jsonb) d
    on conflict (digest) do nothing`,[designs])
  await client.query(`
    insert into optical_knowledge.publication_designs(publication_id,position,design_key,digest)
    select $1, ord, d->'facts'->>'key', d->>'digest' from jsonb_array_elements($2::jsonb) with ordinality a(d,ord)`,
    [publication.id,designs])
  const inserted = await client.query(`
    insert into optical_knowledge.family_links(publication_id,position,family_id,design_key,choices,exceptions)
    select $1, ord, f.id, l->>'design', l->'choices', l->'exceptions'
    from jsonb_array_elements($2::jsonb) with ordinality a(l,ord)
    join public.global_lens_families f on f.id=(l->>'family')::uuid and f.version_id=$3
    where not exists (
      select 1 from jsonb_object_keys(l->'exceptions') x(id)
      where not exists (select 1 from public.global_lens_offers o where o.id=x.id::uuid and o.family_id=f.id)
    )`,[publication.id,JSON.stringify(data.links),data.edition])
  if (inserted.rowCount !== data.links.length && inserted.affectedRows !== data.links.length) throw Error('Vínculo comercial inválido.')
  return true
}

async function readPublished(client, ids, reader, known = []) {
  const result = await client.query('select public.read_tower_optical_packages($1,$2,$3) as packages',[ids,reader,known])
  return result.rows[0].packages
}

async function verify(client, packages) {
  for (const p of packages) {
    const [row] = await readPublished(client,[p.edition],p.format)
    if (row?.sha256 !== hash(p) || hash(opticalSchema.parse(row.data)) !== row.sha256) {
      throw Error('Reconstrução divergente em ' + p.edition)
    }
    const [cached] = await readPublished(client,[p.edition],p.format,[row.sha256])
    if (cached.data !== null || cached.sha256 !== row.sha256) throw Error('Manifesto incremental divergente.')
  }
}

async function main() {
  const args = process.argv.slice(2)
  const value = flag => args.includes(flag) ? args[args.indexOf(flag)+1] : undefined
  const file = value('--file')
  const initial = args.includes('--bootstrap')
  const edition = value('--export')
  if ([file,initial,edition].filter(Boolean).length !== 1 || !process.env.SUPABASE_DB_URL) {
    throw Error('Informe --bootstrap, --export ou --file e configure a conexão.')
  }
  const client = new Client({ connectionString:process.env.SUPABASE_DB_URL, ssl:{rejectUnauthorized:false}, connectionTimeoutMillis:15000 })
  if (edition) {
    const output = value('--output')
    if (!output || args.includes('--apply')) throw Error('Informe --output para exportar em um novo arquivo.')
    await client.connect()
    try {
      const [entry] = await readPublished(client,[edition],Number(value('--reader') ?? 2))
      if (!entry?.data || hash(opticalSchema.parse(entry.data)) !== entry.sha256) throw Error('Revisão não disponível.')
      writeFileSync(output, JSON.stringify(entry.data,null,2)+'\n',{flag:'wx'})
      console.log({ edition, expected: entry.sha256 })
    } finally { await client.end() }
    return
  }
  const packages = initial ? [
    ...require('../src/lib/optical-knowledge/pilot.ts').pilot,
    ...require('../src/lib/optical-knowledge/editions.ts').expanded,
  ] : [opticalSchema.parse(JSON.parse(readFileSync(file,'utf8')))]
  const reason = initial ? 'Importação inicial das revisões ópticas conferidas em 16/12/2026.' : value('--reason')
  if (!reason?.trim()) throw Error('Informe --reason.')
  const ids = [...new Set(packages.map(p => p.edition))]
  const { loadRecommendationCatalogMulti } = require('../src/lib/server/lens-recommendation.ts')
  const catalog = await loadRecommendationCatalogMulti(ids)
  const pairs = new Map()
  for (const pair of catalog.compatibilities) {
    if (!pairs.has(pair.offer_id)) pairs.set(pair.offer_id,[])
    pairs.get(pair.offer_id).push(pair.treatment_id)
  }
  for (const p of packages) {
    const reader = openKnowledge(p,hash(p),catalog)
    for (const offer of catalog.offers.filter(o => o.sourceVersionId === p.edition)) {
      for (const treatment of pairs.get(offer.id) ?? [undefined]) {
        if (!reader.describe(offer.id,treatment) && p.format === 2) throw Error('Existem ofertas sem revisão nesta edição.')
      }
    }
  }
  await client.connect()
  try {
    await client.query('begin')
    await client.query("set local lock_timeout='5s'")
    await client.query("select pg_advisory_xact_lock(hashtext('optical_knowledge.publication'))")
    if (initial) await install(client)
    let added = 0
    for (const p of packages) if (await publish(client,p,reason,value('--expected'))) added++
    await verify(client,packages)
    const { rows } = await client.query(`select
      (select count(*) from optical_knowledge.publications) publications,
      (select count(*) from optical_knowledge.design_revisions) design_revisions,
      (select count(*) from optical_knowledge.family_links) family_links`)
    const commit = args.includes('--apply')
    await client.query(commit ? 'commit' : 'rollback')
    console.log({ commit, added, verified:packages.length, ...rows[0] })
  } catch (error) {
    await client.query('rollback').catch(()=>{})
    throw error
  } finally { await client.end() }
}

module.exports = { migration, publish, readPublished, verify }
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode=1 })
