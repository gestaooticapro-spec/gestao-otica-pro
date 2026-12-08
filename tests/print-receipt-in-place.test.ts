import assert from 'node:assert/strict'
import test from 'node:test'
import { printReceiptInPlace } from '../src/lib/print-receipt-in-place'

test('receipt prints inside the sale, then restores focus when the dialog closes', async (t) => {
  let printed = 0
  let removed = 0
  let restored = 0
  class Element { focus() { restored++ } isConnected = true }
  const receiptWindow = Object.assign(new EventTarget(), { print: () => { printed++ } })
  const frame = Object.assign(new EventTarget(), {
    style: {}, setAttribute() {}, remove() { removed++ },
    contentWindow: receiptWindow, contentDocument: { getElementById: () => ({}) as object | null },
  })
  const focus = new Element()
  const globals = { window: { setTimeout }, HTMLElement: Element, document: {
    activeElement: focus, createElement: () => frame, body: { append() {} },
  } }
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : Reflect.deleteProperty(globalThis, key))
  }
  const printing = printReceiptInPlace('/print/recibo/123')
  frame.dispatchEvent(new Event('load'))
  await printing // Chrome may omit afterprint. The buttons are already available.
  assert.equal(printed, 1)
  assert.equal(removed, 0)
  receiptWindow.dispatchEvent(new Event('afterprint'))
  await printing
  assert.equal(removed, 1)
  assert.equal(restored, 1)

  frame.contentDocument.getElementById = () => null
  const failed = printReceiptInPlace('/print/recibo/456')
  frame.dispatchEvent(new Event('load'))
  await assert.rejects(failed, /carregar o recibo/)
  assert.equal(printed, 1)
  assert.equal(removed, 2)
  let releaseCount = 0
  const pdf = printReceiptInPlace('blob:receipt', true, () => releaseCount++)
  frame.dispatchEvent(new Event('load'))
  await pdf
  assert.equal(releaseCount, 0)
  receiptWindow.dispatchEvent(new Event('afterprint'))
  assert.equal(releaseCount, 1)

})
