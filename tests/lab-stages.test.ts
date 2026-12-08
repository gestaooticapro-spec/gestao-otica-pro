import assert from 'node:assert/strict'
import test from 'node:test'
import { getAutoAdvanceField, getLabDropDestinations, getLabStage } from '../src/lib/lab-stages'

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
