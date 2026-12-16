import { test } from 'node:test'
import assert from 'node:assert/strict'
import { customerSearchName } from '../src/lib/customer-search-name'
import { notifyInstallmentChange, watchInstallmentChanges } from '../src/lib/installment-events'

test('normaliza acentos e separadores como na pesquisa de clientes', () => {
  assert.equal(customerSearchName('HÚMERO'), customerSearchName('Humero'))
  assert.equal(customerSearchName(' José  D’Ávila '), 'jose d avila')
  assert.equal(customerSearchName('João-Silva'), 'joao silva')
  assert.equal(customerSearchName('Andre\u0301'), 'andre')
})

test('a notificação local respeita a loja e a saída da tela', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true })
  let count = 0
  const stop = watchInstallmentChanges(14, () => count++)
  try {
    notifyInstallmentChange(15)
    assert.equal(count, 0)
    notifyInstallmentChange(14)
    assert.equal(count, 1)
    stop()
    notifyInstallmentChange(14)
    assert.equal(count, 1)
  } finally {
    stop()
    if (original) Object.defineProperty(globalThis, 'window', original)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
