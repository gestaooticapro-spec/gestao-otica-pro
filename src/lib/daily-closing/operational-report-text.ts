import type { readOperationalNumbers } from '@/lib/actions/daily-closing.actions'
import type { OperationalReport } from './operational-report'

type Numbers = Awaited<ReturnType<typeof readOperationalNumbers>>
type Entry = OperationalReport['lostSales'][number]
type ReportRow = [label: string, value: string, details?: [string, string][]]
export const lunchCoverageLabel = 'Almoço Coberto Por'

export const money = (cents: number | null | undefined) =>
  cents == null
    ? 'Sem dados'
    : (cents / 100).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      })
const lostLabels = {
  client_type: 'Status do cliente',
  approached_by: 'Abordagem',
  prescription_info: 'Receita ou situação',
  requested_lens: 'Lente indicada',
  offered_lens: 'Lente oferecida',
  total_value: 'Valor ofertado',
  observations: 'Estratégias',
}

export function getOperationalReportSections(numbers: Numbers | null) {
  const summary = numbers?.summary
  const daySales = summary?.salesDetails ?? []
  const receipts = numbers?.receipts ?? []
  const receiptGroups = ([
    ['Recibos de vendas', receipts.filter(r => !r.installment)],
    ['Recibos de parcelas', receipts.filter(r => r.installment)],
  ] as const).map(([label, rows]) => ({
    label,
    rows,
    total: numbers ? money(rows.reduce((sum, receipt) => sum + receipt.cents, 0)) : undefined,
  }))
  const financed = daySales.filter(
    (row) => (row.financingComponentCents ?? 0) > 0,
  )
  const cards = [
    ['Caixa do Dia', numbers?.dayCash],
    ['Caixa do Mês', numbers?.monthCash],
    ['Vendas do Dia', summary?.salesOfDay.closedNetAmount],
    [
      'Vendas do Mês',
      summary?.comparatives.find((c) => c.key === 'mtd_vs_prev_month')?.current,
    ],
  ] as const
  return {summary, daySales, receiptGroups, financed, cards}
}

export function getOperationalReportTables(form: OperationalReport, numbers: Numbers | null) {
  const {
    withdrawalAmount1,
    withdrawalAmount2,
    withdrawalAmount3,
    withdrawalObservations,
    smallExpenses,
    smallExpensesObservations,
    depositAmountCash,
    depositAmountCheck,
    finalCashAmount,
    finalCheckAmount,
    depositedBy,
    lunchCoveredBy,
    warrantyDetails,
    observations,
    revisedBy,
    hadWarranty,
    lostSales: filledLostSales,
  } = form
  const {daySales, receiptGroups, financed, cards} = getOperationalReportSections(numbers)
  const tables: {
    title: string
    rows: ReportRow[]
    monetary?: boolean
    total?: string
    kind?: 'sales' | 'lost-sale'
  }[] = [
    {
      title: 'Resumo do Dia',
      monetary: true,
      rows: cards.map(([name, value]) => {
        const sales = name === 'Vendas do Dia' ? numbers?.summary.salesOfDay : numbers?.monthSales
        const details: [string, string][] = value && 'byMethod' in value
          ? Object.entries(value.byMethod).map(([method, cents]) => [method, money(cents)])
          : name.startsWith('Vendas') && sales && value?.amountCents != null
            ? [['À vista', money(sales.cashSales.amountCents)], ['A prazo', money(sales.installmentPlanSales.amountCents)]]
            : []
        return [
          name,
          money(value?.amountCents) +
            (value && 'coverage' in value && value.coverage === 'partial' ? ' (parcial)' : ''),
          details,
        ]
      }),
    },
    { title: 'Lançamentos Operacionais', rows: [
      ['Retirada 1', withdrawalAmount1],
      ['Retirada 2', withdrawalAmount2],
      ['Retirada 3', withdrawalAmount3],
      ['Obs. Retiradas', withdrawalObservations],
      ['Pequenos Gastos', smallExpenses],
      ['Obs. Pequenos Gastos', smallExpensesObservations],
      ['Depositado (Dinheiro)', depositAmountCash],
      ['Depositado (Cheque)', depositAmountCheck],
      ['Ficaram no Caixa (Din/Moedas)', finalCashAmount],
      ['Ficaram no Caixa (Cheques)', finalCheckAmount],
      ['Depósito Efetuado Por', depositedBy],
      [lunchCoverageLabel, lunchCoveredBy],
      ['Detalhes da garantia', warrantyDetails],
      ['Observações Relevantes', observations],
      [
        'Solicitação de garantia',
        hadWarranty === null ? '' : hadWarranty ? 'Sim' : 'Não',
      ],
    ] },
    {
      title: `Resumo por Venda (${daySales.length})`,
      kind: 'sales',
      monetary: true,
      rows: daySales.map(sale => [
        `${sale.saleNumber} · ${sale.customerName || 'Cliente'}`,
        money(sale.netAmountCents),
        [
          ['Produtos', sale.itemsSummary || '—'],
          ['Pagamento', sale.paymentSummary || '—'],
          ['Vendedor', sale.sellerName || '—'],
          ['Indicado por', sale.indicatedByName || (sale.indicatedByStatus === 'none_explicit' ? 'Não houve indicação' : '—')],
        ],
      ]),
    },
    ...receiptGroups.map(({label, rows, total}) => ({
      title: `${label} (${rows.length})`,
      monetary: true,
      total,
      rows: rows.map((r): [string, string] => [
        `Recibo #${r.id} · ${r.method || 'Recebimento'}`,
        money(r.cents),
      ]),
    })),
    {
      title: `Duplicatas (${financed.length})`,
      monetary: true,
      rows: financed.map(sale => [sale.saleNumber, money(sale.financingComponentCents)]),
    },
    ...filledLostSales.map((sale, index) => ({
      title: `Venda perdida ${index + 1}`,
      kind: 'lost-sale' as const,
      rows: Object.entries(sale)
        .filter(([, value]) => value)
        .map(([key, value]): [string, string] => [lostLabels[key as keyof Entry], value]),
    })),
    { title: 'Revisão', rows: [['Relatório revisado por', revisedBy]] },
  ]
  return tables
}

export function buildOperationalReportText(storeName: string, loadedDate: string, form: OperationalReport, numbers: Numbers | null) {
  return [
    storeName + ' — Fechamento de ' + loadedDate.split('-').reverse().join('/'),
    ...getOperationalReportTables(form, numbers).flatMap(({ title, rows, total }) => [
      '',
      title,
      ...rows.flatMap(([label, value, details]) => [
        label + ': ' + (value || '—'),
        ...(details ?? []).map(([name, amount]) => name + ': ' + amount),
      ]),
      ...(total ? ['Total: ' + total] : []),
    ]),
  ].join('\n')
}
