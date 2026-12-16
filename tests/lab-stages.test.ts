import assert from 'node:assert/strict'
import test from 'node:test'
import { EXTERNAL_STAGES, externalTrackingPatch, getRegressField, getAutoAdvanceField, getLabDropDestinations, getLabStage } from '../src/lib/lab-stages'

const receivedLenses = {
  dt_pedido_em: null,
  dt_lente_chegou: '2026-12-01',
  dt_montado_em: null,
  dt_montado_no_lab: null,
  dt_recebido_na_loja: null,
  os_enviada_ao_lab: true,
}

test('montagem externa aguarda o retorno à loja para liberar a entrega', () => {
  assert.equal(getLabStage(receivedLenses), 'montagem_externa')
  const assembled = { ...receivedLenses, dt_montado_no_lab: '2026-12-02' }
  assert.equal(getLabStage(assembled), 'aguardando_retorno')
  assert.equal(getAutoAdvanceField(getLabStage(assembled)), 'dt_recebido_na_loja')
  assert.equal(getLabStage({ ...assembled, dt_recebido_na_loja: '2026-12-03' }), 'oculos_montado')
})

test('montagem local e registros anteriores com montagem finalizada chegam à entrega', () => {
  const local = { ...receivedLenses, os_enviada_ao_lab: false }
  assert.equal(getAutoAdvanceField(getLabStage(local)), 'dt_montado_em')
  assert.equal(getLabStage({ ...local, dt_montado_em: '2026-12-02' }), 'oculos_montado')
  assert.equal(getLabStage({ ...receivedLenses, dt_montado_em: '2026-12-02' }), 'montagem_externa')
})

test('soltar em Lentes chegaram confirma a chegada mesmo para montagem externa', () => {
  const requested = { ...receivedLenses, dt_pedido_em: '2026-12-01', dt_lente_chegou: null }
  const external = getLabDropDestinations(requested)
  assert.equal(external.arrivalAlias, 'lentes_chegaram')
  assert.equal(external.next, 'montagem_externa')
  assert.equal(getAutoAdvanceField(external.current), 'dt_lente_chegou')
  assert.equal(getLabStage(receivedLenses), external.next)
  assert.equal(getLabDropDestinations(receivedLenses).arrivalAlias, undefined)
  const local = getLabDropDestinations({ ...requested, os_enviada_ao_lab: false })
  assert.equal(local.next, 'lentes_chegaram')
  assert.equal(local.arrivalAlias, undefined)
})

test('sem laboratório próprio há apenas três etapas, sem descartar datas antigas',()=>{
  assert.deepEqual(EXTERNAL_STAGES,['falta_pedir','lentes_pedidas','oculos_montado'])
  for (const sent of [true,false]) {
    const fresh={...receivedLenses,dt_lente_chegou:null,os_enviada_ao_lab:sent}
    assert.equal(getLabStage(fresh,true),'falta_pedir')
    assert.equal(getLabDropDestinations(fresh,true).next,'lentes_pedidas')
    const ordered={...fresh,dt_pedido_em:'2026-12-01'}
    assert.equal(getLabDropDestinations(ordered,true).next,'oculos_montado')
    assert.equal(getLabDropDestinations(ordered,true).previous,'falta_pedir')
    assert.equal(getAutoAdvanceField('lentes_pedidas',true),'dt_recebido_na_loja')
    const ready={...ordered,...externalTrackingPatch(ordered,ordered.dt_pedido_em,'2026-12-02',null)}
    assert.equal(getLabStage(ready,true),'oculos_montado')
    assert.equal(getLabDropDestinations(ready,true).previous,'lentes_pedidas')
    assert.equal(getRegressField('oculos_montado',undefined,true),'dt_recebido_na_loja')
    assert.equal(getLabStage(ready,false),'oculos_montado')
    assert.equal(getLabStage({...receivedLenses,os_enviada_ao_lab:sent},true),'lentes_pedidas')
  }
  const old={...receivedLenses,dt_montado_no_lab:'2026-12-02'}
  assert.equal(getLabStage(old,true),'lentes_pedidas')
  assert.equal(getLabDropDestinations(old,true).previous,undefined)
  assert.equal(getLabStage(old,false),'aguardando_retorno')
  assert.throws(()=>externalTrackingPatch(null,null,'2026-12-01',null),/pedido/)
  assert.throws(()=>externalTrackingPatch(null,'2026-12-01',null,'2026-12-02'),/chegada/)
})
