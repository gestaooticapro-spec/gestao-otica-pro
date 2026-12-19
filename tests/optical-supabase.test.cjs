// Disposable PostgreSQL. Install with npm run test:wallet:setup.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PGlite } = require('../.test-tools/wallet-validation/node_modules/@electric-sql/pglite')
const { migration, publish, verify, readPublished } = require('../scripts/optical-publication.cjs')
const { expanded } = require('../src/lib/optical-knowledge/editions.ts')
const { pilot } = require('../src/lib/optical-knowledge/pilot.ts')
const { hash } = require('../src/lib/optical-knowledge/contract.ts')

test('publicação óptica isolada, histórico, privilégios e sincronização incremental',async t => {
  const db = new PGlite()
  t.after(()=>db.close())
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table global_catalog_versions(id uuid primary key, laboratorio text, status text);
    create table global_lens_families(id uuid primary key,version_id uuid);
    create table global_lens_offers(id uuid primary key,family_id uuid);
  `)
  await db.exec(migration)
  for (const p of expanded) {
    await db.query("insert into global_catalog_versions values ($1,$2,'published')",[p.edition,p.manufacturer])
    for(const l of p.links) {
      await db.query('insert into global_lens_families values ($1,$2)',[l.family,p.edition])
      for (const id of Object.keys(l.exceptions)) {
        await db.query('insert into global_lens_offers values ($1,$2)',[id,l.family])
      }
    }
  }
  const packages = [...pilot,...expanded]
  await db.transaction(async tx => {
    for (const p of packages) assert.equal(await publish(tx,p,'inicial'),true)
    for (const p of packages) assert.equal(await publish(tx,p,'repetição'),false)
    await verify(tx,packages)
  })
  const original = expanded[0]
  const changed = structuredClone(original)
  changed.designs[0].purpose += ' Revisão de teste.'
  await assert.rejects(db.transaction(tx => publish(tx,changed,'desatualizada')),/revisão mudou/)
  await db.transaction(tx => publish(tx,changed,'correção isolada',hash(original)))
  await verify(db,[...pilot,changed,...expanded.slice(1)])
  const history = await db.query('select optical_knowledge.package(p) as data from optical_knowledge.publications p where edition=$1 and reader=2 order by id',[changed.edition])
  assert.deepEqual(history.rows.map(r=>hash(r.data)),[hash(original),hash(changed)])
  await assert.rejects(db.exec("update optical_knowledge.design_revisions set facts='{}'"),/immutable/)
  const incorrect = structuredClone(changed)
  incorrect.links[0].family = expanded[1].links[0].family
  await assert.rejects(db.transaction(tx => publish(tx,incorrect,'vínculo inválido',hash(changed))),/Vínculo/)
  await verify(db,[changed])
  const ids = [original.edition]
  for(const role of ['anon','authenticated','service_role']) {
    await db.exec('set role '+role)
    await assert.rejects(db.exec('select * from optical_knowledge.publications'),/permission denied/)
    if (role === 'service_role') {
      const [entry] = await readPublished(db,ids,2,[hash(original)])
      assert.equal(entry.sha256,hash(changed))
      assert.equal(hash(entry.data),hash(changed))
    } else await assert.rejects(readPublished(db,ids,2),/permission denied/)
    await db.exec('reset role')
  }
  await db.query("update global_catalog_versions set status='archived' where id=$1",ids)
  assert.deepEqual(await readPublished(db,ids,2),[])
})
