import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { EstoqueReportItem } from '@/lib/actions/reports.actions'

type Relatorio = {
  loja: string
  marca: string
  somentePositivo: boolean
  produtos: EstoqueReportItem[]
  totalEstoque: number
  totalCusto: number
  totalVendaEstimada: number
}

const moeda = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const linha = (texto: string) => texto.replace(/\s+/g, ' ').trim().slice(0, 180) || '-'

export function gerarRelatorioEstoque({
  loja, marca, somentePositivo, produtos, totalEstoque, totalCusto, totalVendaEstimada,
}: Relatorio) {
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4', unit: 'mm', compress: true })
  const direita = doc.internal.pageSize.getWidth() - 10
  const emissao = new Date().toLocaleString('pt-BR')
  const filtro = somentePositivo ? 'Somente estoque positivo' : 'Todos os saldos'
  doc.setProperties({ title: `Estoque detalhado - ${loja}` })

  autoTable(doc, {
    margin: { top: 32, left: 10, right: 10, bottom: 14 },
    head: [['ID', 'Tipo', 'Categoria', 'Marca', 'Produto', 'Custo unit.', 'Venda unit.', 'Estoque', 'Venda estimada']],
    body: produtos.map(p => [
      String(p.id), p.tipo_produto, linha(p.categoria), linha(p.marca), linha(p.nome),
      moeda.format(p.preco_custo), moeda.format(p.preco_venda), String(p.estoque_atual),
      moeda.format(p.valor_total_venda_estimado),
    ]),
    styles: { fontSize: 8, cellPadding: 1.3, valign: 'middle', textColor: '#172334' },
    headStyles: { fillColor: '#243b53', textColor: '#ffffff' },
    alternateRowStyles: { fillColor: '#eff3f7' },
    rowPageBreak: 'avoid',
    columnStyles: {
      0: { cellWidth: 18 }, 1: { cellWidth: 19 },
      2: { cellWidth: 30, overflow: 'ellipsize' },
      3: { cellWidth: 32, overflow: 'ellipsize' },
      4: { overflow: 'ellipsize' },
      5: { cellWidth: 25 }, 6: { cellWidth: 25 }, 7: { cellWidth: 19 }, 8: { cellWidth: 32 },
    },
    didParseCell: ({ cell, column }) => {
      if (column.index >= 5) cell.styles.halign = 'right'
    },
  })

  const paginas = doc.getNumberOfPages()
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina)
    doc.setTextColor('#172334').setFont('helvetica', 'bold').setFontSize(15)
    doc.text('Estoque detalhado', 10, 14)
    doc.setFontSize(10).text(loja, direita, 14, { align: 'right' })
    doc.setFont('helvetica', 'normal').setFontSize(9)
    doc.text(`${marca || 'Todas as marcas'}    |    ${filtro}`, 10, 20)
    doc.text(`Emitido em ${emissao}`, direita, 20, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.text(`Produtos: ${produtos.length}      Unidades: ${totalEstoque}      Custo total: R$ ${moeda.format(totalCusto)}      Venda estimada: R$ ${moeda.format(totalVendaEstimada)}`, 10, 27)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#475569')
    doc.text('Valores em reais (R$)', 10, 200)
    doc.text(`Página ${pagina} de ${paginas}`, direita, 200, { align: 'right' })
  }
  return doc
}
