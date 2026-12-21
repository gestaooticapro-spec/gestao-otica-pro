import test from 'node:test'
import assert from 'node:assert/strict'
import { preferredLab, matchLegacy, assignmentInput, type Laboratory } from '../src/lib/laboratories'
import { describeOpenOs } from '../src/lib/whatsapp/os-status'

const labs: Laboratory[] = [
    { id: 1, name: 'Antigo', preference: 'multi', active: false },
    { id: 2, name: 'Índio', preference: 'multi', active: true },
    { id: 3, name: 'Hoya', preference: 'vs', active: true },
]
test('Adição positiva, ausente, zero e laboratório desativado', () => {
    for (const addition of ['+2,00', '1.50']) assert.equal(preferredLab(labs, addition), 2)
    for (const addition of ['', '0,00', '+0.00']) assert.equal(preferredLab(labs, addition), 3)
    assert.equal(preferredLab(labs.slice(0, 1), '2'), undefined)
})
test('Legado só sugere vínculo inequívoco e ativo', () => {
    assert.equal(matchLegacy(labs, ' ÍNDIO ')?.id, 2)
    assert.equal(matchLegacy(labs, 'Antigo'), undefined)
    assert.equal(matchLegacy([...labs, labs[1]], 'Índio'), undefined)
    assert.equal(matchLegacy(labs, null), undefined)
})
test('Edição precisa indicar a revisão do vínculo', () => {
    const f = new FormData()
    f.set('laboratorio_id', '2')
    assert.equal(assignmentInput(f), null)
    f.set('lab_revision', '0')
    assert.deepEqual(assignmentInput(f), { id: 2, revision: 0 })
})
test('WhatsApp preserva produção na transferência e só indica retirada após montagem', () => {
    const os = {
        id: 1,
        created_at: '2026-12-20',
        dependente_name: null,
        armacao_com_cliente: false,
        dt_pedido_em: '2026-12-20',
        dt_montado_em: null,
        dt_lente_chegou: null,
        laboratorio_id: 1,
    }
    os.laboratorio_id = 2
    assert.equal(describeOpenOs('Ana', os).statusCode, 'lens_in_production')
    const arrived = { ...os, dt_lente_chegou: '2026-12-21' }
    assert.equal(describeOpenOs('Ana', arrived).statusCode, 'lens_arrived_assembling')
    assert.equal(describeOpenOs('Ana', { ...arrived, dt_montado_em: '2026-12-21' }).statusCode, 'ready_for_pickup')
})

test('Um laboratório ativo pode ser padrão dos dois tipos', () => {
    const both: Laboratory[] = [{ ...labs[1], preference: 'both' }]
    assert.equal(preferredLab(both, '+2,00'), 2)
    assert.equal(preferredLab(both, ''), 2)
})

test('A definir remove o vínculo somente quando a escolha vazia foi enviada', () => {
    const form = new FormData()
    form.set('lab_revision', '2')
    assert.equal(assignmentInput(form), null)
    form.set('laboratorio_id', '')
    assert.deepEqual(assignmentInput(form), { id: null, revision: 2 })
})
