import assert from 'node:assert/strict'
import test from 'node:test'
import { maskPhone, phoneForSave } from '../src/lib/phone-mask'

test('DDI brasileiro com e sem sinal, fixo e DDD 55 local', () => {
  for (const [raw, display] of [
    ['+55 (45) 99999-1234', '(45) 99999-1234'],
    ['5545999991234', '(45) 99999-1234'],
    ['+554532109876', '(45) 3210-9876'],
    ['555532109876', '(55) 3210-9876'],
    ['55999991234', '(55) 99999-1234'],
    ['4532109876', '(45) 3210-9876'],
    ['45999991234', '(45) 99999-1234'],
  ]) {
    assert.equal(maskPhone(raw), display)
    assert.equal(maskPhone(display, true), display)
    assert.equal(phoneForSave(display, raw), raw)
  }
})

test('digitação preserva o sinal e os últimos algarismos', () => {
  for (const raw of ['+5545999991234', '+554532109876', '+595981123456', '+441234567890']) {
    const typed = [...raw].reduce((before, char) => maskPhone(before + char), '')
    assert.equal(typed, maskPhone(raw))
    assert.equal(phoneForSave(maskPhone(typed, true), raw), raw)
  }
})

test('preserva internacionais, números incompletos e edições intencionais', () => {
  assert.equal(maskPhone('+595981123456'), '+595 981 123 456')
  assert.equal(maskPhone('+441234567890'), '+441234567890')
  assert.equal(phoneForSave(maskPhone('32109876', true)), '32109876')
  assert.equal(phoneForSave('', '+5545999991234'), '')
  assert.equal(phoneForSave('(45) 99999-4321', '+5545999991234'), '45999994321')
  assert.equal(phoneForSave('+44 1234 567890'), '+441234567890')
})
