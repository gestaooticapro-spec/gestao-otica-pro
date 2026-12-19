import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { ModeloRelatorio } from './modeloRelatorio'

export function gerarPdf(m: ModeloRelatorio) {
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4', unit: 'mm', compress: true })
  const direita = doc.internal.pageSize.getWidth() - 10
  doc.setProperties({ title: `${m.titulo} - ${m.loja}` })
  autoTable(doc, {
    margin: { top: 32, left: 10, right: 10, bottom: 14 },
    head: [m.colunas],
    body: m.linhas,
    styles: { fontSize: m.fonte, cellPadding: 1.2, valign: 'middle', textColor: 15 },
    headStyles: { fillColor: 232, textColor: 0, lineWidth: { bottom: 0.25 }, lineColor: 80 },
    alternateRowStyles: { fillColor: 248 },
    rowPageBreak: 'avoid',
    didParseCell: ({ cell, column, section }) => {
      cell.styles.cellWidth = m.larguras[column.index]
      if (column.index >= m.primeiraNumerica) cell.styles.halign = 'right'
      if (section === 'body' && m.abreviar.includes(column.index)) cell.styles.overflow = 'ellipsize'
    },
  })
  const paginas = doc.getNumberOfPages()
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina)
    doc.setTextColor(0).setFont('helvetica', 'bold').setFontSize(15)
    doc.text(m.titulo, 10, 14)
    doc.setFontSize(10).text(m.loja, direita, 14, { align: 'right' })
    doc.setFont('helvetica', 'normal').setFontSize(9)
    doc.text(m.subtitulo, 10, 20)
    doc.text(`Emitido em ${m.emissao}`, direita, 20, { align: 'right' })
    doc.setFont('helvetica', 'bold').text(m.resumo, 10, 27)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(65)
    doc.text(m.rodape, 10, 200)
    doc.text(`Página ${pagina} de ${paginas}`, direita, 200, { align: 'right' })
  }
  return doc
}
