// node --env-file=.env.local --require tsx/cjs scripts/optical-editorial.cjs
// Default is a transactional rehearsal. Use --apply to commit reviewed copy.
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {Client} = require('pg')
const {hash} = require('../src/lib/optical-knowledge/contract.ts')
const {validEditorial} = require('../src/lib/optical-knowledge/editorial-validator.cjs')
const version = '20261218190000'
const name = 'optical_editorial'
const migration = readFileSync(join(__dirname,'../supabase/migrations/'+version+'_'+name+'.sql'),'utf8')

async function current(db,known='') {
  const {rows} = await db.query('select public.read_tower_editorial($1) as entry',[known])
  return rows[0].entry
}

async function publish(db,content,expected,reason) {
  if (!validEditorial(content)) throw Error('Conteúdo editorial inválido.')
  await db.query("select pg_advisory_xact_lock(hashtext('optical_knowledge.editorial'))")
  const before = await current(db)
  const digest = hash(content)
  if (before?.sha256 !== digest) {
    if (String(before?.revision ?? 0) !== String(expected)) throw Error('Confira a revisão editorial atual: '+before?.revision)
    if (!reason?.trim()) throw Error('Informe o motivo da revisão.')
    await db.query('insert into optical_knowledge.editorial_revisions(digest,content,reason) values ($1,$2::jsonb,$3)',
      [digest,JSON.stringify(content),reason])
  }
  const after = await current(db)
  const unchanged = await current(db,digest)
  if (after?.sha256 !== digest || hash(after.data) !== digest || unchanged?.revision !== after.revision ||
      unchanged.data !== null) throw Error('Falha na leitura da revisão publicada.')
  return {revision:after.revision,changed:before?.revision !== after.revision,sha256:digest}
}

async function main() {
  const args = process.argv.slice(2)
  const arg = k => args.includes(k) ? args[args.indexOf(k)+1] : undefined
  if (!process.env.SUPABASE_DB_URL) throw Error('Falta SUPABASE_DB_URL.')
  const db = new Client({connectionString:process.env.SUPABASE_DB_URL,ssl:{rejectUnauthorized:false},connectionTimeoutMillis:15000})
  await db.connect()
  try {
    await db.query('begin')
    await db.query("set local lock_timeout='5s'")
    await db.query("select pg_advisory_xact_lock(hashtext('optical_knowledge.editorial'))")
    const existing = await db.query('select name from supabase_migrations.schema_migrations where version=$1',[version])
    if (!existing.rows.length) {
      await db.query(migration)
      await db.query('insert into supabase_migrations.schema_migrations(version,name,statements) values ($1,$2,$3)',[version,name,[migration]])
    } else if (existing.rows[0].name !== name) throw Error('Identificador de migração ocupado.')
    const content = arg('--file') ? JSON.parse(readFileSync(arg('--file'),'utf8')) : require('../src/lib/optical-knowledge/editorial.json')
    const result = await publish(db,content,arg('--expected') ?? 0,arg('--reason') ??
      (!arg('--file') && !arg('--expected') ? 'Carga inicial das descrições revisadas.' : null))
    const commit = args.includes('--apply')
    await db.query(commit ? 'commit':'rollback')
    console.log({commit,...result,designs:Object.keys(content.designs).length,treatments:Object.keys(content.treatments).length})
  } catch (error) {
    await db.query('rollback').catch(()=>{})
    throw error
  } finally { await db.end() }
}
module.exports = {migration,publish,current}
if (require.main === module) main().catch(e=>{ console.error(e.message); process.exitCode=1 })
