import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildDeliveryOsShortcutHref,
  parseDeliveryOsFilter,
  removeDeliveryOsFilterFromUrl,
} from '../src/lib/delivery-navigation'

test('buildDeliveryOsShortcutHref builds href with and without returnTo', () => {
  assert.equal(
    buildDeliveryOsShortcutHref(3, 142),
    '/dashboard/loja/3/entrega?os=142'
  )

  assert.equal(
    buildDeliveryOsShortcutHref(3, 142, '/dashboard/loja/3/gaveta'),
    '/dashboard/loja/3/entrega?os=142&returnTo=%2Fdashboard%2Floja%2F3%2Fgaveta'
  )

  assert.equal(
    buildDeliveryOsShortcutHref(3, 142, '/dashboard/loja/3/laboratorio?view=labs'),
    '/dashboard/loja/3/entrega?os=142&returnTo=%2Fdashboard%2Floja%2F3%2Flaboratorio%3Fview%3Dlabs'
  )

  assert.equal(
    buildDeliveryOsShortcutHref(3, 142, null),
    '/dashboard/loja/3/entrega?os=142'
  )
})

test('parseDeliveryOsFilter accepts only positive safe integers', () => {
  assert.equal(parseDeliveryOsFilter('142'), 142)
  assert.equal(parseDeliveryOsFilter(' 7 '), 7)
  assert.equal(parseDeliveryOsFilter('0'), null)
  assert.equal(parseDeliveryOsFilter('-10'), null)
  assert.equal(parseDeliveryOsFilter('12.5'), null)
  assert.equal(parseDeliveryOsFilter(''), null)
  assert.equal(parseDeliveryOsFilter('   '), null)
  assert.equal(parseDeliveryOsFilter('abc'), null)
  assert.equal(parseDeliveryOsFilter(null), null)
  assert.equal(parseDeliveryOsFilter(undefined), null)
})

test('removeDeliveryOsFilterFromUrl removes only os param and preserves others', () => {
  assert.equal(
    removeDeliveryOsFilterFromUrl(
      '/dashboard/loja/3/entrega',
      new URLSearchParams('os=142')
    ),
    '/dashboard/loja/3/entrega'
  )

  assert.equal(
    removeDeliveryOsFilterFromUrl(
      '/dashboard/loja/3/entrega',
      new URLSearchParams('os=142&returnTo=%2Fdashboard%2Floja%2F3%2Fgaveta&tab=ok')
    ),
    '/dashboard/loja/3/entrega?returnTo=%2Fdashboard%2Floja%2F3%2Fgaveta&tab=ok'
  )
})
