import { formatIsoDateToBr, formatTimestampSaoPaulo } from '@/lib/daily-closing/dates'
import { getOperationalReportTables, lunchCoverageLabel } from '@/lib/daily-closing/operational-report-text'
import type {
  DailyClosingRevisionDto,
  MetricValue,
} from '@/lib/daily-closing/types'

export function escapeClosingHtml(value: string | null | undefined): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch] || ch))
}

export function renderOperationalClosingEmailHtml(
  storeName: string,
  date: string,
  ...report: Parameters<typeof getOperationalReportTables>
): string {
  const cell = 'padding:8px 12px;border:1px solid #e2e8f0;vertical-align:top;'
  const tables = getOperationalReportTables(...report).map(({title, rows, monetary, total, kind}) => {
    const isLostSale = kind === 'lost-sale'
    const isSale = kind === 'sales'
    const renderTable = (content: string) => `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">${content}</table>`
    const body = rows.map(([label, value, details]) => {
      if (label === lunchCoverageLabel) {
        const highlight = `${cell}background-color:#fee2e2;color:#991b1b;font-weight:bold;`
        return `<tr bgcolor="#fee2e2">
          <th scope="row" align="left" style="${highlight}">${escapeClosingHtml(label)}</th>
          <td style="${highlight}">${escapeClosingHtml(value || '—')}</td>
        </tr>`
      }
      const row = `<tr bgcolor="${isSale ? '#eff6ff' : isLostSale ? '#fff7ed' : '#ffffff'}">
        <th scope="row" align="left" style="${cell}background-color:${isSale ? '#eff6ff' : isLostSale ? '#fff7ed' : '#f8fafc'};font-weight:${monetary ? 'bold' : 'normal'};">${escapeClosingHtml(label)}</th>
        <td align="${monetary ? 'right' : 'left'}" style="${cell}${monetary ? 'font-weight:bold;' : ''}">${escapeClosingHtml(value || '—').replace(/\r?\n/g, '<br>')}</td>
      </tr>`
      if (!details?.length) return row
      const breakdown = details.map(([name, detail]) =>
        `<span style="display:inline-block;margin:0 12px 4px 0;">${escapeClosingHtml(name)} <strong>${escapeClosingHtml(detail)}</strong></span>`
      ).join(isSale ? '<br>' : ' ')
      return row + `<tr><td colspan="2" style="${cell}color:#475569;font-size:13px;">${breakdown}</td></tr>`
    })
    const heading = `<h2 style="border-left:4px solid ${isLostSale ? '#f97316' : '#3b82f6'};color:${isLostSale ? '#9a3412' : '#173968'};font-size:17px;margin:24px 0 10px;padding-left:10px;">${escapeClosingHtml(title)}</h2>`
    if (isSale && body.length) {
      return heading + body.map(sale => `<div style="margin-bottom:10px;">${renderTable(sale)}</div>`).join('')
    }
    return heading + `
      <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
        ${body.join('') || `<tr><td colspan="2" style="${cell}color:#475569;">Sem registros para exibir.</td></tr>`}
        ${total ? `<tr bgcolor="#eaf3ff"><th scope="row" align="left" style="${cell}">Total</th><td align="right" style="${cell}font-weight:bold;">${escapeClosingHtml(total)}</td></tr>` : ''}
      </table>`
  }).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Fechamento Diário</title></head>
    <body style="margin:0;background:#f1f5f9;color:#0f172a;font-family:Arial,sans-serif;">
      <div style="max-width:800px;margin:0 auto;padding:24px;background:#ffffff;">
        <div style="border-bottom:3px solid #0369a1;padding-bottom:12px;">
          <h1 style="margin:0 0 6px;color:#0c4a6e;font-size:24px;">Fechamento Diário — ${escapeClosingHtml(formatIsoDateToBr(date))}</h1>
          <p style="margin:0;color:#475569;font-size:14px;">${escapeClosingHtml(storeName)}</p>
        </div>
        ${tables}
      </div>
    </body></html>`
}

export function formatCentsBr(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'Indisponível'
  const val = cents / 100
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatSignedCentsBr(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'Indisponível'
  const sign = cents > 0 ? '+' : cents < 0 ? '-' : ''
  const abs = Math.abs(cents) / 100
  return `${sign}${abs.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
}

export function formatMetricBadgeText(metric: MetricValue): string {
  switch (metric.state) {
    case 'zero_no_ops':
      return 'Sem movimentação no período (R$ 0,00)'
    case 'zero_net_ops':
      return `Saldo líquido R$ 0,00 (${metric.count} operação(ões) compensadas)`
    case 'partial_subtotal':
      return `${formatCentsBr(metric.amountCents)} (Subtotal parcial)`
    case 'unavailable':
      return 'Indisponível'
    case 'value':
    default:
      return formatCentsBr(metric.amountCents)
  }
}

export function renderDailyClosingEmailSubject(storeName: string, closingDate: string, revisionNumber: number): string {
  const safeStore = String(storeName || 'Loja').replace(/[\r\n\t]+/g, ' ').trim()
  return `Fechamento Diário — ${safeStore} — ${formatIsoDateToBr(closingDate)} (Revisão #${revisionNumber})`
}

export function renderDailyClosingEmailHtml(params: {
  storeName: string
  revision: DailyClosingRevisionDto
}): string {
  const { storeName, revision } = params
  const summary = revision.systemSummary
  const manual = revision.manualFields
  const cashbox = revision.cashboxComparison
  const sales = summary.salesOfDay
  const rec = summary.receiptsOfDay

  const renderMetricRow = (label: string, metric: MetricValue, countLabel?: string) => {
    const valStr = formatMetricBadgeText(metric)
    const noteHtml = metric.reason
      ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${escapeClosingHtml(metric.reason)}</div>`
      : ''
    const extraCount = countLabel ? ` (${escapeClosingHtml(countLabel)})` : ''
    return `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#1e293b;font-weight:600;">${escapeClosingHtml(label)}${extraCount}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;color:#0f172a;font-weight:700;">
          ${escapeClosingHtml(valStr)}
          ${noteHtml}
        </td>
      </tr>`
  }

  const coverageRows = summary.coverage
    .map(
      (c) => `
      <tr>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(c.metricKey)} (${escapeClosingHtml(c.source)})</td>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(c.intervalLabel)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;color:${c.status === 'complete' ? '#047857' : c.status === 'partial' ? '#b45309' : '#b91c1c'};">
          ${escapeClosingHtml(c.status === 'complete' ? 'Completa' : c.status === 'partial' ? 'Parcial' : 'Indisponível')}
        </td>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">${escapeClosingHtml(c.reason || '—')}</td>
      </tr>`
    )
    .join('')

  const comparativeRows = summary.comparatives
    .map(
      (comp) => `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeClosingHtml(comp.label)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">
          <div><strong>Atual:</strong> ${escapeClosingHtml(comp.currentLabel)} — ${escapeClosingHtml(formatMetricBadgeText(comp.current))}</div>
          <div style="margin-top:2px;"><strong>Referência:</strong> ${escapeClosingHtml(comp.previousLabel)} — ${escapeClosingHtml(formatMetricBadgeText(comp.previous))}</div>
        </td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">
          ${comp.comparable && comp.deltaCents !== null
            ? `${escapeClosingHtml(formatSignedCentsBr(comp.deltaCents))}${comp.deltaPercent !== null ? ` (${comp.deltaPercent > 0 ? '+' : ''}${comp.deltaPercent}%)` : ' (percentual indisponível)'}`
            : escapeClosingHtml(comp.reason || 'Comparativo indisponível')}
        </td>
      </tr>`
    )
    .join('')

  const bucketRows = cashbox.buckets
    .map((b) => {
      const bg = b.isDivergent ? 'background-color:#FEF3C7;' : ''
      const badge = b.isDivergent
        ? '<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#F59E0B;color:#FFFFFF;font-size:11px;font-weight:700;">DIVERGENTE</span>'
        : ''
      return `
        <tr style="${bg}">
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeClosingHtml(b.label)} ${badge}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${b.manualAmountCents !== null ? escapeClosingHtml(formatCentsBr(b.manualAmountCents)) : 'Não informado'}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${b.linkedMovementsCount > 0 ? escapeClosingHtml(formatCentsBr(b.linkedCashboxCents)) : 'Sem vínculo'}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:${b.isDivergent ? '#92400E' : '#0f172a'};">
            ${b.differenceCents !== null ? escapeClosingHtml(formatSignedCentsBr(b.differenceCents)) : 'Sem comparação'}
          </td>
        </tr>
        ${b.note ? `<tr style="${bg}"><td colspan="4" style="padding:4px 10px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#475569;">${escapeClosingHtml(b.note)}</td></tr>` : ''}`
    })
    .join('')

  const drawer = cashbox.drawerCashComparison
  const drawerRowBg = drawer.isDivergent ? 'background-color:#FEF3C7;' : ''
  const lostSalesRows = manual.lostSales.length
    ? manual.lostSales
        .map(
          (ls) => `
          <tr>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(ls.description)}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(ls.customer_name || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(ls.attendant_name || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${ls.estimated_value_cents !== null && ls.estimated_value_cents !== undefined ? escapeClosingHtml(formatCentsBr(ls.estimated_value_cents)) : '—'}</td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="4" style="padding:8px 10px;color:#64748b;">Nenhuma venda perdida registrada nesta revisão.</td></tr>'

  const indicatedTopHtml = sales.indicatedBy.topNames.length
    ? `<ul style="margin:6px 0 0 18px;padding:0;">${sales.indicatedBy.topNames
        .map(
          (item) =>
            `<li style="margin-bottom:2px;"><strong>${escapeClosingHtml(item.name)}</strong>: ${item.count} venda(s) (${escapeClosingHtml(formatCentsBr(item.netAmountCents))})</li>`
        )
        .join('')}</ul>`
    : '<p style="margin:6px 0 0;color:#64748b;font-size:12px;">Nenhuma indicação nominal registrada neste dia.</p>'

  const warningsHtml = summary.warnings.length
    ? `
      <div style="margin:16px 0;padding:12px 14px;border-radius:8px;background:#FEF3C7;border:1px solid #D97706;color:#78350F;">
        <strong>Avisos de cobertura e conciliação:</strong>
        <ul style="margin:6px 0 0 18px;padding:0;">
          ${summary.warnings.map((w) => `<li style="margin-bottom:2px;">${escapeClosingHtml(w)}</li>`).join('')}
        </ul>
      </div>`
    : ''

  const directRec = rec.directByMethod || null
  const instRec = rec.installmentsByMethod || null
  const revBreak = rec.reversalsBreakdown
  const salesDetails = summary.salesDetails || []
  const salesDetailsRows = salesDetails.length
    ? salesDetails
        .map(
          (row) => `
          <tr>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;">${escapeClosingHtml(row.saleNumber)}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(row.customerName || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(row.sellerName || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(row.status)}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">
              ${row.indicatedByStatus === 'informed' && row.indicatedByName
                ? escapeClosingHtml(row.indicatedByName)
                : row.indicatedByStatus === 'none_explicit'
                  ? 'Não houve indicação'
                  : 'Ausente/Histórico'}
            </td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(row.itemsSummary || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(row.installmentsSummary || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeClosingHtml(row.paymentSummary || '—')}</td>
            <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${escapeClosingHtml(formatCentsBr(row.netAmountCents))}</td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="9" style="padding:8px 10px;color:#64748b;">Nenhuma venda movimentada nesta data civil.</td></tr>'

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeClosingHtml(renderDailyClosingEmailSubject(storeName, revision.closing_date, revision.revision_number))}</title>
</head>
<body style="font-family:Arial,Helvetica,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;">
  <div style="max-width:780px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;padding:24px;">
    <div style="border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px;">
      <h1 style="margin:0;font-size:20px;color:#0f172a;">Fechamento Diário — ${escapeClosingHtml(storeName)}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#334155;">
        Data civil (São Paulo): <strong>${escapeClosingHtml(formatIsoDateToBr(revision.closing_date))}</strong> |
        Revisão confirmada: <strong>#${revision.revision_number}</strong> |
        Autorizado por: <strong>${escapeClosingHtml(revision.created_by_employee_name)}</strong> |
        Registrado em: <strong>${escapeClosingHtml(formatTimestampSaoPaulo(revision.created_at))}</strong>
      </p>
    </div>

    ${warningsHtml}

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">1. Vendas do dia</h2>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Vendas abertas no dia (não compõem fechamento)</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${sales.openedCount}</td></tr>
      ${renderMetricRow('Fechamentos brutos do dia', sales.closedGrossAmount, `${sales.closedGrossAmount.count} ocorrência(s)`)}
      ${renderMetricRow('Saldo líquido de vendas concluídas (após reaberturas/refechamentos)', sales.closedNetAmount, `Reaberturas: ${sales.reopenedCount} (${formatCentsBr(sales.reopenedAmountCents)}) | Refechamentos: ${sales.reclosedCount} (${formatCentsBr(sales.reclosedAmountCents)})`)}
      ${renderMetricRow('Componente à vista (inclui cartão parcelado e entrada)', sales.cashSales)}
      ${renderMetricRow('Componente a prazo (carnê/crediário formalizado)', sales.installmentPlanSales)}
      ${renderMetricRow('Ticket médio líquido', sales.averageTicket)}
      ${renderMetricRow('Cancelamentos de venda (na data do evento)', sales.cancelledSales)}
      ${renderMetricRow('Devoluções registradas (na data do evento)', sales.returnedSales)}
      <tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Descartes de Pix provisório não concluído (fora de cancelamentos)</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${sales.provisionalPixDiscardedCount}</td></tr>
    </table>

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">2. Recebimentos e Caixa Monetário</h2>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${renderMetricRow('Pagamentos aplicados totais (inclui Crédito em Loja)', rec.appliedPaymentsTotal)}
      ${renderMetricRow('Caixa monetário efetivo recebido (exclui Crédito em Loja)', rec.monetaryCashInTotal)}
      ${renderMetricRow('Crédito em Loja utilizado (não compõe caixa monetário)', rec.storeCreditApplied)}
      ${renderMetricRow('Total Dinheiro (direto + parcelas)', rec.byMethod.cash)}
      ${renderMetricRow('Total Pix com liquidação verificada', rec.byMethod.pixVerified)}
      ${renderMetricRow('Pix baixado sem prova completa do provedor (exibido separadamente)', rec.byMethod.pixUnverifiedSettlement)}
      ${renderMetricRow('Total Cartão de Débito', rec.byMethod.debit)}
      ${renderMetricRow('Total Cartão de Crédito', rec.byMethod.creditCard)}
      ${renderMetricRow('Total Outros meios', rec.byMethod.other)}
      <tr><td colspan="2" style="padding:8px 10px;background:#f8fafc;font-weight:700;color:#334155;">A) Pagamentos diretos / entradas na venda</td></tr>
      ${directRec
        ? `
      ${renderMetricRow('Dinheiro (direto)', directRec.cash)}
      ${renderMetricRow('Pix verificado (direto)', directRec.pixVerified)}
      ${renderMetricRow('Pix direto sem prova completa do provedor', directRec.pixUnverifiedSettlement)}
      ${renderMetricRow('Cartão de Débito (direto)', directRec.debit)}
      ${renderMetricRow('Cartão de Crédito (direto)', directRec.creditCard)}
      ${renderMetricRow('Outros meios (direto)', directRec.other)}`
        : '<tr><td colspan="2" style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;">Snapshot legado sem separação específica de pagamentos diretos por meio.</td></tr>'}
      <tr><td colspan="2" style="padding:8px 10px;background:#f8fafc;font-weight:700;color:#334155;">B) Recebimentos de parcelas / carnê</td></tr>
      ${renderMetricRow('Recebimentos de parcelas (deduplicados)', rec.installmentReceipts.totalReceived, `Principal: ${formatCentsBr(rec.installmentReceipts.principalCents)} | Juros destacados: ${formatCentsBr(rec.installmentReceipts.interestCents)}`)}
      ${instRec
        ? `
      ${renderMetricRow('Dinheiro (parcelas)', instRec.cash)}
      ${renderMetricRow('Pix verificado (parcelas)', instRec.pixVerified)}
      ${renderMetricRow('Pix de parcelas sem prova completa do provedor', instRec.pixUnverifiedSettlement)}
      ${renderMetricRow('Cartão de Débito (parcelas)', instRec.debit)}
      ${renderMetricRow('Cartão de Crédito (parcelas)', instRec.creditCard)}
      ${renderMetricRow('Outros meios (parcelas)', instRec.other)}`
        : '<tr><td colspan="2" style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;">Snapshot legado sem separação específica de parcelas por meio.</td></tr>'}
      ${renderMetricRow('Estornos, exclusões e devoluções do dia', rec.reversalsAndRefunds, revBreak ? `Remoções pagto: ${revBreak.directPaymentRemovalsCount} (${formatCentsBr(revBreak.directPaymentRemovalsCents)}) | Estornos parcela: ${revBreak.installmentReversalsCount} (${formatCentsBr(revBreak.installmentReversalsCents)}) | Devoluções crédito: ${revBreak.saleReturnsCreditCount} (${formatCentsBr(revBreak.saleReturnsCreditCents)}) | Estorno carteira: ${revBreak.walletReversalsCount} (${formatCentsBr(revBreak.walletReversalsCents)}) | Saídas monetárias: ${revBreak.monetaryOutflowsCount} (${formatCentsBr(revBreak.monetaryOutflowsCents)})` : undefined)}
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Pix confirmado no provedor em conciliação pendente (sem baixa)</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${rec.pixPendingReconciliation.count} (${escapeClosingHtml(formatCentsBr(rec.pixPendingReconciliation.amountCents))})</td>
      </tr>
    </table>

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">2.1 Detalhamento de vendas movimentadas no dia</h2>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:6px 10px;text-align:left;">Venda</th>
          <th style="padding:6px 10px;text-align:left;">Cliente</th>
          <th style="padding:6px 10px;text-align:left;">Vendedor</th>
          <th style="padding:6px 10px;text-align:left;">Status</th>
          <th style="padding:6px 10px;text-align:left;">Indicado por</th>
          <th style="padding:6px 10px;text-align:left;">Itens</th>
          <th style="padding:6px 10px;text-align:left;">Carnê</th>
          <th style="padding:6px 10px;text-align:left;">Pagamentos</th>
          <th style="padding:6px 10px;text-align:right;">Valor líquido</th>
        </tr>
      </thead>
      <tbody>${salesDetailsRows}</tbody>
    </table>

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">3. Indicado por</h2>
    <p style="margin:0;font-size:13px;color:#334155;">
      Com indicação informada: <strong>${sales.indicatedBy.informedCount}</strong> |
      Sem indicação informada: <strong>${sales.indicatedBy.noneExplicitCount}</strong> |
      Ausência histórica / pré-ativação: <strong>${sales.indicatedBy.historicalAbsentCount}</strong>
    </p>
    ${indicatedTopHtml}

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">4. Comparativos de período</h2>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:6px 10px;text-align:left;">Indicador</th>
          <th style="padding:6px 10px;text-align:left;">Intervalos</th>
          <th style="padding:6px 10px;text-align:right;">Diferença</th>
        </tr>
      </thead>
      <tbody>${comparativeRows}</tbody>
    </table>

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">5. Dados manuais informados e Confronto com Livro Caixa</h2>
    <p style="margin:0 0 8px;font-size:12px;color:#475569;background:#f8fafc;border:1px solid #e2e8f0;padding:8px 10px;border-radius:6px;">
      Nota: os valores informados manualmente são independentes do Livro Caixa. A vinculação de saídas para depósito confronta apenas o lançamento registrado e <strong>não substitui comprovante bancário efetivo</strong>.
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:6px 10px;text-align:left;">Categoria</th>
          <th style="padding:6px 10px;text-align:right;">Informado</th>
          <th style="padding:6px 10px;text-align:right;">Livro Caixa vinculado</th>
          <th style="padding:6px 10px;text-align:right;">Diferença (Manual - Caixa)</th>
        </tr>
      </thead>
      <tbody>
        ${bucketRows}
        <tr style="${drawerRowBg}">
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">
            Dinheiro que permaneceu na gaveta
            ${drawer.isDivergent ? '<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#F59E0B;color:#FFFFFF;font-size:11px;font-weight:700;">DIVERGENTE</span>' : ''}
          </td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${drawer.manualAmountCents !== null ? escapeClosingHtml(formatCentsBr(drawer.manualAmountCents)) : 'Não informado'}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">
            ${drawer.cashboxCountSource === 'manual_count' && drawer.cashboxClosedCountCents !== null
              ? `${escapeClosingHtml(formatCentsBr(drawer.cashboxClosedCountCents))}<div style="font-size:11px;color:#475569;">Contagem manual (${escapeClosingHtml(drawer.countedByEmployeeName || 'autor registrado')}, ${escapeClosingHtml(formatTimestampSaoPaulo(drawer.countedAt))})</div>`
              : 'Sem contagem comparável'}
          </td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">
            ${drawer.comparable && drawer.differenceCents !== null ? escapeClosingHtml(formatSignedCentsBr(drawer.differenceCents)) : 'Sem comparação'}
          </td>
        </tr>
        ${drawer.note ? `<tr style="${drawerRowBg}"><td colspan="4" style="padding:4px 10px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#475569;">${escapeClosingHtml(drawer.note)}</td></tr>` : ''}
      </tbody>
    </table>

    <div style="margin-top:10px;font-size:12px;color:#334155;">
      <p style="margin:4px 0;"><strong>Responsável pelos depósitos:</strong> ${escapeClosingHtml(manual.depositResponsible || 'Não informado')}</p>
      <p style="margin:4px 0;"><strong>Responsável pelo almoço:</strong> ${escapeClosingHtml(manual.lunchResponsible || 'Não informado')}</p>
      <p style="margin:4px 0;"><strong>Retiradas (observações):</strong> ${escapeClosingHtml(manual.withdrawalsNotes || '—')}</p>
      <p style="margin:4px 0;"><strong>Pequenos gastos (observações):</strong> ${escapeClosingHtml(manual.smallExpensesNotes || '—')}</p>
      <p style="margin:4px 0;"><strong>Garantias solicitadas:</strong> ${escapeClosingHtml(manual.warrantyRequests || '—')}</p>
      <p style="margin:4px 0;"><strong>Observações relevantes:</strong> ${escapeClosingHtml(manual.relevantNotes || '—')}</p>
    </div>

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">6. Vendas perdidas registradas</h2>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:6px 10px;text-align:left;">O que foi perdido</th>
          <th style="padding:6px 10px;text-align:left;">Cliente</th>
          <th style="padding:6px 10px;text-align:left;">Atendente</th>
          <th style="padding:6px 10px;text-align:right;">Valor estimado</th>
        </tr>
      </thead>
      <tbody>${lostSalesRows}</tbody>
    </table>

    <h2 style="font-size:15px;margin:18px 0 8px;color:#0f172a;">7. Cobertura por métrica, fonte e intervalo</h2>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:6px 10px;text-align:left;">Métrica / Fonte</th>
          <th style="padding:6px 10px;text-align:left;">Intervalo</th>
          <th style="padding:6px 10px;text-align:left;">Situação</th>
          <th style="padding:6px 10px;text-align:left;">Observação</th>
        </tr>
      </thead>
      <tbody>${coverageRows}</tbody>
    </table>
  </div>
</body>
</html>`
}
