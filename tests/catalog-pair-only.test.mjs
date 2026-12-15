import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'

test('Hoya por par preserva as outras ofertas e impede venda avulsa na inclusão e na edição', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const id = '00000000-0000-4000-8000-000000000001'
  const other = '00000000-0000-4000-8000-000000000002'
  await db.exec(`
    create table global_catalog_versions(id int primary key, versao text);
    create table global_lens_families(id int primary key, version_id int, nome text);
    create table global_lens_offers(id uuid primary key, family_id int, source_page_reference text, features jsonb);
    create table venda_itens(unidade text, quantidade int, detalhes_avulsos jsonb);
    insert into global_catalog_versions values (1,'HOYA Novembro 2026');
    insert into global_lens_families values (1,1,'Hoyalux iD MySelf'), (2,1,'Outra');
    insert into global_lens_offers values
      ('${id}',1,'HOYA Novembro 2026 p. 22','{"solar":true}'),
      ('${other}',2,'HOYA Novembro 2026 p. 22','{}');
  `)
  const migration = readFileSync(new URL('../supabase/migrations/20261214190000_catalog_pair_only.sql', import.meta.url), 'utf8')
  await db.exec(migration)
  await db.exec(migration)
  assert.deepEqual((await db.query('select features from global_lens_offers order by id')).rows,
    [{ features: { solar: true, sale_unit: 'pair_only' } }, { features: {} }])
  const add = (unit, qty, key, offer) => db.query('insert into venda_itens values ($1,$2,$3)', [
    unit, qty, JSON.stringify({ [key]: { global_offer_id: offer } }),
  ])
  for (const key of ['catalog_offer', 'selected_recommendation']) {
    await add('Par', 1, key, id)
    await add('Par', 2, key, id)
    await assert.rejects(add('Unidade', 1, key, id), { code: '23514' })
    await assert.rejects(add(null, 1, key, id), { code: '23514' })
    await assert.rejects(add('Par', 0, key, id), { code: '23514' })
    await add('Unidade', 1, key, other)
  }
  await assert.rejects(db.exec("update venda_itens set unidade = 'Unidade' where unidade = 'Par'"), { code: '23514' })
  await db.exec("insert into venda_itens values ('Unidade',1,null)")
})
