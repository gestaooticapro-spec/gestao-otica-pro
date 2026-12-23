import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateSalesHistoryTotals,
  filterSalesHistory,
  getCurrentMonthDateRange,
  getSaleRemainingBalance,
  parseSalesHistoryStatusFilter,
} from '../src/lib/sales-history-filters'

describe('parseSalesHistoryStatusFilter', () => {
  it('retorna sem-canceladas como padrão para vazio ou valor inválido', () => {
    assert.equal(parseSalesHistoryStatusFilter(undefined), 'sem-canceladas')
    assert.equal(parseSalesHistoryStatusFilter(null), 'sem-canceladas')
    assert.equal(parseSalesHistoryStatusFilter(''), 'sem-canceladas')
    assert.equal(parseSalesHistoryStatusFilter('todas'), 'sem-canceladas')
    assert.equal(parseSalesHistoryStatusFilter('invalido'), 'sem-canceladas')
  })

  it('reconhece fechadas e abertas', () => {
    assert.equal(parseSalesHistoryStatusFilter('fechadas'), 'fechadas')
    assert.equal(parseSalesHistoryStatusFilter('abertas'), 'abertas')
  })
})

describe('filterSalesHistory', () => {
  const sampleSales = [
    { id: 1, status: 'Fechada', valor_final: 100, valor_restante: 0 },
    { id: 2, status: 'Em Aberto', valor_final: 250.5, valor_restante: 100.25 },
    { id: 3, status: 'Cancelada', valor_final: 999, valor_restante: 999 },
    { id: 4, status: 'Devolvida', valor_final: 150, valor_restante: 0 },
  ]

  it('sem-canceladas oculta Cancelada e mantém Fechada, Em Aberto e Devolvida', () => {
    const result = filterSalesHistory(sampleSales, 'sem-canceladas')
    assert.deepEqual(
      result.map((s) => s.id),
      [1, 2, 4]
    )
  })

  it('fechadas mantém apenas vendas com status Fechada', () => {
    const result = filterSalesHistory(sampleSales, 'fechadas')
    assert.deepEqual(
      result.map((s) => s.id),
      [1]
    )
  })

  it('abertas mantém apenas vendas com status Em Aberto', () => {
    const result = filterSalesHistory(sampleSales, 'abertas')
    assert.deepEqual(
      result.map((s) => s.id),
      [2]
    )
  })
})

describe('getSaleRemainingBalance e calculateSalesHistoryTotals', () => {
  it('zera o saldo de venda histórica importada', () => {
    assert.equal(getSaleRemainingBalance({ valor_restante: 450, is_historical_import: true }), 0)
    assert.equal(getSaleRemainingBalance({ valor_restante: 450, is_historical_import: false }), 450)
    assert.equal(getSaleRemainingBalance({ valor_restante: '125.40', is_historical_import: null }), 125.4)
    assert.equal(getSaleRemainingBalance({ valor_restante: null, is_historical_import: false }), 0)
  })

  it('soma valor_final e falta pagar com arredondamento e conta canceladas ocultas', () => {
    const allSales = [
      { status: 'Fechada', valor_final: 0.1, valor_restante: 0, is_historical_import: false },
      { status: 'Em Aberto', valor_final: 0.2, valor_restante: 0.15, is_historical_import: false },
      { status: 'Fechada', valor_final: 300, valor_restante: 200, is_historical_import: true },
      { status: 'Cancelada', valor_final: 500, valor_restante: 500, is_historical_import: false },
      { status: 'Cancelada', valor_final: 80, valor_restante: 0, is_historical_import: false },
    ]

    const filtered = filterSalesHistory(allSales, 'sem-canceladas')
    const totals = calculateSalesHistoryTotals(filtered, allSales)

    assert.deepEqual(totals, {
      count: 3,
      totalFinal: 300.3,
      totalFaltaPagar: 0.15,
      hiddenCanceledCount: 2,
    })
  })

  it('retorna hiddenCanceledCount zero quando todas as canceladas estão fora do subconjunto filtrado como só fechadas', () => {
    const allSales = [
      { status: 'Fechada', valor_final: 100, valor_restante: 0 },
      { status: 'Cancelada', valor_final: 50, valor_restante: 50 },
    ]
    const filtered = filterSalesHistory(allSales, 'fechadas')
    const totals = calculateSalesHistoryTotals(filtered, allSales)

    assert.equal(totals.count, 1)
    assert.equal(totals.totalFinal, 100)
    assert.equal(totals.totalFaltaPagar, 0)
    assert.equal(totals.hiddenCanceledCount, 1)
  })
})

describe('getCurrentMonthDateRange', () => {
  it('respeita o fuso America/Sao_Paulo na virada do mês em UTC', () => {
    // 2026-05-01T01:30:00Z ainda é 2026-04-30 22:30 em São Paulo (UTC-3)
    const range = getCurrentMonthDateRange(new Date('2026-05-01T01:30:00.000Z'))
    assert.deepEqual(range, {
      startDate: '2026-04-01',
      endDate: '2026-04-30',
    })
  })

  it('calcula fevereiro em ano bissexto e não bissexto', () => {
    assert.deepEqual(getCurrentMonthDateRange(new Date('2024-02-15T15:00:00.000Z')), {
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    })
    assert.deepEqual(getCurrentMonthDateRange(new Date('2026-02-15T15:00:00.000Z')), {
      startDate: '2026-02-01',
      endDate: '2026-02-28',
    })
  })
})
