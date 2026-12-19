import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { VendaRelatorioItem } from '@/lib/actions/reports.actions'

type Relatorio = {
  loja: string
  inicio: string
  fim: string
  vendas: VendaRelatorioItem[]
  totalGeral: number
  totalPago: number
  totalDevedor: number
}

const moeda = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const data = new Intl.DateTimeFormat('pt-BR')
const dataCivil = (iso: string) => iso.split('-').reverse().join('/')

export function gerarRelatorioVendas({
  loja, inicio, fim, vendas, totalGeral, totalPago, totalDevedor,
}: Relatorio) {
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4', unit: 'mm', compress: true })
  const direita = doc.internal.pageSize.getWidth() - 10
  const emissao = new Date().toLocaleString('pt-BR')
  doc.setProperties({ title: `Relatório de vendas - ${loja}` })

  autoTable(doc, {
    margin: { top: 32, left: 10, right: 10, bottom: 12 },
    head: [[
      'Venda', 'Data', 'Fechamento', 'Cliente', 'Vendedor', 'Indicado por', 'Médico',
      'Produtos (resumo)', 'Status', 'Bruto', 'Final', 'Pago', 'Devedor',
    ]],
    body: vendas.map(v => [
      `${v.id}${v.nf_emitida ? ' NF' : ''}`, data.format(new Date(v.data)),
      v.data_fechamento ? data.format(new Date(v.data_fechamento)) : '-',
      v.cliente, v.vendedor, v.indicado_por, v.medico,
      // Limita o trabalho de medição do AutoTable em importações com milhares de caracteres.
      v.itens_resumo.replace(/\s+/g, ' ').slice(0, 160),
      v.status, moeda.format(v.valor_total), moeda.format(v.valor_final),
      moeda.format(v.valor_pago), moeda.format(v.saldo_devedor),
    ]),
    styles: { fontSize: 7, cellPadding: 1.2, valign: 'middle', textColor: '#172334' },
    headStyles: { fillColor: '#243b53', textColor: '#ffffff' },
    alternateRowStyles: { fillColor: '#eff3f7' },
    rowPageBreak: 'avoid',
    columnStyles: {
      0: { cellWidth: 17 }, 1: { cellWidth: 17 }, 2: { cellWidth: 19 },
      3: { cellWidth: 30 }, 4: { cellWidth: 21 }, 5: { cellWidth: 21 }, 6: { cellWidth: 21 },
      7: { overflow: 'ellipsize' }, 8: { cellWidth: 18 },
      9: { cellWidth: 19 }, 10: { cellWidth: 19 }, 11: { cellWidth: 19 }, 12: { cellWidth: 19 },
    },
    didParseCell: ({ cell, column }) => {
      if (column.index >= 9) cell.styles.halign = 'right'
    },
  })

  const paginas = doc.getNumberOfPages()
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina)
    doc.setTextColor('#172334').setFont('helvetica', 'bold').setFontSize(15)
    doc.text('Relatório de vendas', 10, 14)
    doc.setFontSize(10).text(loja, direita, 14, { align: 'right' })
    doc.setFont('helvetica', 'normal').setFontSize(9)
    doc.text(`Período de ${dataCivil(inicio)} a ${dataCivil(fim)}`, 10, 20)
    doc.text(`Emitido em ${emissao}`, direita, 20, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.text(`Vendas: ${vendas.length}      Total final: R$ ${moeda.format(totalGeral)}      Pago: R$ ${moeda.format(totalPago)}      Devedor: R$ ${moeda.format(totalDevedor)}`, 10, 27)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#475569')
    doc.text('Valores em reais (R$)    |    NF = nota fiscal emitida', 10, 202)
    doc.text(`Página ${pagina} de ${paginas}`, direita, 202, { align: 'right' })
  }
  return doc
}
