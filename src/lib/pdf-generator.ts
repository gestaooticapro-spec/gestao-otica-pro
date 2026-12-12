import type { InstallmentReceiptLine } from '@/lib/installment-receipt-allocation'
import jsPDF from 'jspdf'
import { Database } from '@/lib/database.types'
import { loadStoreLogoDataUrl } from '@/lib/store-logo.server'
import { getFinancialSummaryInstallmentStatus, getFinancialSummaryInstallmentTotals, type FinancialSummaryInstallment } from '@/lib/financial-summary-document'
import type { CarneReceiptSummary } from '@/lib/carne-receipt-summary'

type Pagamento = Database['public']['Tables']['pagamentos']['Row']
type Venda = Database['public']['Tables']['vendas']['Row']
type Cliente = Database['public']['Tables']['customers']['Row']
type Item = Database['public']['Tables']['venda_itens']['Row']

interface ReceiptData {
  pagamentos: Pagamento[]
  venda: Venda
  cliente: Cliente | null
  itens: Item[]
}

// ==========================================
// 🎯 CONFIGURAÇÃO DE COORDENADAS (Milímetros)
// ==========================================

// 1. Campos de Texto
const NOME_X = 144
const NOME_Y = 56

// DATA
const DATA_X = 246
const DATA_Y = 65

const VALOR_NUMERICO_X = 185
const VALOR_NUMERICO_Y = 66

const VALOR_EXTENSO_X = 185
const VALOR_EXTENSO_Y = 90

// Observações
const OBS_X = 239
const OBS_Y = 73
const OBS_LARGURA_MAXIMA = 45

// 2. Segurança (Reimpressão)
const REIMPRESSAO_X = 144
const REIMPRESSAO_Y = 50

// 3. Checkboxes
const CHECK_FIXO_X = 208
const CHECK_FIXO_Y = 71

const PAGAMENTO_COLUNA_X = 208
const Y_CHEQUE = 81
const Y_DINHEIRO = 86
const Y_CARTAO = 91
const Y_PIX = 96

// ==========================================

export async function generateReceiptPDF(data: ReceiptData): Promise<Buffer> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  })

  // --- 1. AGREGAR DADOS DOS PAGAMENTOS SELECIONADOS ---
  // O usuário quer que, se selecionar múltiplos, some tudo num só recibo.

  const totalValor = data.pagamentos.reduce((acc, p) => acc + p.valor_pago, 0)

  // Pega a data mais recente entre os pagamentos selecionados
  const dataMaisRecente = data.pagamentos.reduce((latest, p) => {
    return new Date(p.created_at) > new Date(latest) ? p.created_at : latest
  }, data.pagamentos[0]?.created_at || new Date().toISOString())

  // Verifica se algum já foi impresso para marcar como reimpressão
  const isReimpressao = data.pagamentos.some(p => p.receipt_printed_at)

  // Coleta todas as formas de pagamento para marcar os X correspondentes
  const formasPagamento = data.pagamentos.map(p => p.forma_pagamento.toLowerCase().trim())

  // IDs para observação
  const idsPagamentos = data.pagamentos.map(p => p.id).join(', ')


  // --- FUNÇÃO CARIMBO (Desenha o conteúdo de uma via) ---
  const desenharVia = () => {
    // Fonte Courier, Negrito, Tamanho 12
    doc.setFont('courier', 'bold')
    doc.setFontSize(12)

    // Lógica de Reimpressão ou 2ª Via
    if (isReimpressao) {
      doc.text('*** REIMPRESSÃO ***', REIMPRESSAO_X, REIMPRESSAO_Y)
    }

    // 1. NOME
    const nomeCliente = data.cliente?.full_name || 'Consumidor Final'
    doc.text(nomeCliente.toUpperCase(), NOME_X, NOME_Y)

    // 2. DATA (Da transação mais recente)
    const dateObj = new Date(dataMaisRecente)
    const dia = String(dateObj.getDate()).padStart(2, '0')
    const mes = String(dateObj.getMonth() + 1).padStart(2, '0')
    const ano = String(dateObj.getFullYear())

    const diaX = DATA_X + 4
    const mesX = diaX + 10
    const anoX = mesX + 8

    doc.text(dia, diaX, DATA_Y)
    doc.text(mes, mesX, DATA_Y)
    doc.text(ano, anoX, DATA_Y)

    // 3. VALOR TOTAL (Sem R$)
    const valorFormatado = totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })
    doc.text(valorFormatado, VALOR_NUMERICO_X, VALOR_NUMERICO_Y)

    // 4. EXTENSO (Do valor total)
    doc.setFontSize(11)
    doc.text(`${valorFormatado}`, VALOR_EXTENSO_X, VALOR_EXTENSO_Y)
    doc.setFontSize(12)

    // 5. OBSERVAÇÕES
    // Mostra IDs agrupados se houver mais de um
    const labelIds = data.pagamentos.length > 1 ? 'Pgtos' : 'Pgto'
    const textoObs = `Ref. ${labelIds} #${idsPagamentos} - Venda #${data.venda.id}`

    doc.setFontSize(10)
    doc.text(textoObs, OBS_X, OBS_Y, {
      maxWidth: OBS_LARGURA_MAXIMA,
      align: 'left'
    })
    doc.setFontSize(12)

    // 6. CHECKBOX FIXO
    doc.text('X', CHECK_FIXO_X, CHECK_FIXO_Y)

    // 7. FORMAS DE PAGAMENTO (Marca todas as presentes)
    // Se tiver misto (ex: dinheiro e cartão), marca os dois

    if (formasPagamento.some(f => f.includes('cheque'))) {
      doc.text('X', PAGAMENTO_COLUNA_X, Y_CHEQUE)
    }
    if (formasPagamento.some(f => f.includes('dinheiro'))) {
      doc.text('X', PAGAMENTO_COLUNA_X, Y_DINHEIRO)
    }
    if (formasPagamento.some(f => f.includes('crédito') || f.includes('debito') || f.includes('cartão'))) {
      doc.text('X', PAGAMENTO_COLUNA_X, Y_CARTAO)
    }
    if (formasPagamento.some(f => f.includes('pix'))) {
      doc.text('X', PAGAMENTO_COLUNA_X, Y_PIX)
    }
  }

  // --- EXECUÇÃO (GERA 1 RECIBO UNIFICADO EM 2 VIAS) ---

  // 1ª Via
  desenharVia()

  // 2ª Via (Restaurada conforme solicitado)
  doc.addPage()
  desenharVia()

  return Buffer.from(doc.output('arraybuffer'))
}

export interface InstallmentReceiptData {
  allocation?: { installments: InstallmentReceiptLine[]; interest: number }
  customerName: string
  installmentNumber: number
  totalInstallments: number
  amount: number
  dueDate: string
  paymentDate: string
  isReprint?: boolean
  receiptTitle?: string
  referenceLabel?: string
  referenceValue?: string
  declarationText?: string
  footerNote?: string
  contractSummary?: CarneReceiptSummary | null
  store: {
    name: string
    legalName?: string | null
    phone?: string | null
    whatsapp?: string | null
    email?: string | null
    street?: string | null
    number?: string | null
    neighborhood?: string | null
    city?: string | null
    state?: string | null
    cep?: string | null
    logoFile?: string | null
  }
}

export interface CustomerFinancialSummaryPdfData {
  customerName: string
  store: InstallmentReceiptData['store']
  selectionNote?: string
  totals: {
    parcelasPagas: number
    parcelasPendentes: number
    totalParcelas: number
    valorPago: number
    valorRestante: number
    valorTotalFinanciado: number
  }
  nextDue: {
    data: string | null
    valor: number
    numeroParcela: number
  } | null
  financiamentos: Array<{
    id: number
    vendaId: number
    dataVenda: string
    dependenteNames: string[]
    totalParcelas: number
    parcelasPagas: number
    parcelasPendentes: number
    valorFinanciado: number
    parcelas: FinancialSummaryInstallment[]
  }>
}

export interface CustomerPrescriptionSummaryPdfData {
  customerName: string
  subjectLabel: string
  store: InstallmentReceiptData['store']
  prescriptions: Array<{
    id: number
    dataCompra: string
    longeOdEsf: string | null
    longeOdCil: string | null
    longeOdEixo: string | null
    longeOeEsf: string | null
    longeOeCil: string | null
    longeOeEixo: string | null
    pertoOdEsf: string | null
    pertoOdCil: string | null
    pertoOdEixo: string | null
    pertoOeEsf: string | null
    pertoOeCil: string | null
    pertoOeEixo: string | null
    adicao: string | null
    medico: string | null
  }>
}

function formatDateBR(dateStr: string) {
  if (!dateStr) return ''
  if (dateStr.length === 10 && dateStr.includes('-')) {
    const [year, month, day] = dateStr.split('-')
    return `${day}/${month}/${year}`
  }

  return new Date(dateStr).toLocaleDateString('pt-BR', {
    timeZone: 'UTC',
  })
}

function formatMoneyBR(value: number) {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

function formatPhoneBR(value?: string | null) {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return String(value || '').trim()
}

function formatCepBR(value?: string | null) {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`
  }
  return String(value || '').trim()
}

function buildStoreAddress(store: InstallmentReceiptData['store']) {
  const firstLine = [store.street, store.number].filter(Boolean).join(', ')
  const secondLine = [
    store.neighborhood,
    [store.city, store.state].filter(Boolean).join('/'),
    formatCepBR(store.cep),
  ].filter(Boolean).join(' - ')

  return [firstLine, secondLine].filter(Boolean)
}

export async function generateCustomerFinancialSummaryPDF(data: CustomerFinancialSummaryPdfData): Promise<Buffer> {
  const generatedAt = new Date().toLocaleDateString('pt-BR')
  const rowHeight = 4.6
  const blockHeaderHeight = 18
  const tableHeaderHeight = 6
  const totalsHeight = 8
  const blockGap = 3
  const headerAreaHeight = 34
  const topPadding = 10
  const bottomPadding = 8
  const contentHeight = data.financiamentos.reduce((total, financiamento) => {
    const blockHeight = blockHeaderHeight + tableHeaderHeight + (financiamento.parcelas.length * rowHeight) + totalsHeight + 4
    return total + blockHeight + blockGap
  }, 0)
  const pageHeight = Math.max(85, topPadding + headerAreaHeight + contentHeight + bottomPadding)
  const doc = new jsPDF({ orientation: pageHeight > 150 ? 'portrait' : 'landscape', unit: 'mm', format: [150, pageHeight] })
  const pageWidth = doc.internal.pageSize.getWidth()
  const logoDataUrl = await loadStoreLogoDataUrl(data.store.logoFile)
  const contentLeft = logoDataUrl ? 28 : 10

  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, pageWidth, 21, 'F')

  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(8, 4.5, 16, 12, 2, 2, 'F')
    try {
      const properties = doc.getImageProperties(logoDataUrl)
      const maxWidth = 12
      const maxHeight = 8
      const scale = Math.min(maxWidth / properties.width, maxHeight / properties.height)
      const drawWidth = properties.width * scale
      const drawHeight = properties.height * scale
      const drawX = 8 + ((16 - drawWidth) / 2)
      const drawY = 4.5 + ((12 - drawHeight) / 2)
      doc.addImage(logoDataUrl, drawX, drawY, drawWidth, drawHeight, undefined, 'FAST')
    } catch {
      doc.addImage(logoDataUrl, 10, 6.5, 11, 7, undefined, 'FAST')
    }
  }

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.2)
  doc.text(data.store.name || 'Financeiro da Loja', contentLeft, 8)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.2)
  const storeIdentity = data.store.legalName && data.store.legalName !== data.store.name
    ? data.store.legalName
    : null
  if (storeIdentity) {
    doc.text(storeIdentity, contentLeft, 11.4)
  }

  const addressBlock = buildStoreAddress(data.store).join(' | ')
  if (addressBlock) {
    const addressLines = doc.splitTextToSize(addressBlock, 58)
    doc.setFontSize(4.7)
    doc.text(addressLines.slice(0, 2), contentLeft, 15)
  }

  const contactParts = [formatPhoneBR(data.store.whatsapp), formatPhoneBR(data.store.phone)].filter(Boolean)
  let contactLine = contactParts.join(' | ')
  if (data.store.email) {
    contactLine = contactLine ? `${contactLine}\n${data.store.email}` : data.store.email
  }
  if (contactLine) {
    const contactLines = doc.splitTextToSize(contactLine, 46)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(4.7)
    doc.text(contactLines.slice(0, 3), pageWidth - 8, 8, { align: 'right' })
  }

  doc.setTextColor(17, 24, 39)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  doc.text(`${data.customerName} - emitido em ${generatedAt}`, 10, 29)

  let y = 34

  for (const financiamento of data.financiamentos) {
    const estimatedHeight = blockHeaderHeight + tableHeaderHeight + (financiamento.parcelas.length * rowHeight) + totalsHeight + 4

    const dependenteText = financiamento.dependenteNames.length > 0
      ? `Dependente(s): ${financiamento.dependenteNames.join(', ')}`
      : null

    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(226, 232, 240)
    doc.roundedRect(10, y, pageWidth - 20, estimatedHeight - 2, 2.5, 2.5, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(15, 23, 42)
    doc.text(`Venda #${financiamento.vendaId}`, 13, y + 4.8)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.8)
    doc.setTextColor(71, 85, 105)
    doc.text(
      `Data da venda: ${formatDateBR(financiamento.dataVenda)}`,
      13,
      y + 8.5
    )
    if (dependenteText) {
      doc.text(dependenteText, 13, y + 12.2)
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.5)
    doc.setTextColor(100, 116, 139)
    doc.text('N', 13, y + 17.2)
    doc.text('VENC.', 20, y + 17.2)
    doc.text('VALOR', 39, y + 17.2)
    doc.text('DT PGTO', 59, y + 17.2)
    doc.text('VLR PAGO', 80, y + 17.2)
    doc.text('SALDO', 100, y + 17.2)
    doc.text('STATUS', 120, y + 17.2)

    doc.setLineWidth(0.2)
    doc.line(12, y + 18.5, pageWidth - 12, y + 18.5)

    let rowY = y + 22
    const totals = getFinancialSummaryInstallmentTotals(financiamento.parcelas)

    for (const parcela of financiamento.parcelas) {
      doc.setDrawColor(226, 232, 240)
      doc.line(12, rowY + 2.7, pageWidth - 12, rowY + 2.7)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(5.4)
      doc.setTextColor(51, 65, 85)
      doc.text(String(parcela.numeroParcela), 13, rowY)
      doc.text(formatDateBR(parcela.dataVencimento), 20, rowY)
      doc.text(formatMoneyBR(parcela.valor), 39, rowY)
      doc.text(parcela.dataPagamento ? formatDateBR(parcela.dataPagamento) : '-', 59, rowY)
      doc.text(formatMoneyBR(parcela.valorPago), 80, rowY)
      doc.text(formatMoneyBR(parcela.valorRestante), 100, rowY)
      if (parcela.valorTransferido > 0.01) doc.setFontSize(4.6)
      doc.text(parcela.valorTransferido > 0.01
        ? `Transf. ${parcela.valorTransferido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
        : getFinancialSummaryInstallmentStatus(parcela), 120, rowY)

      rowY += rowHeight
    }

    doc.setDrawColor(203, 213, 225)
    doc.line(12, rowY + 0.5, pageWidth - 12, rowY + 0.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.6)
    doc.setTextColor(30, 41, 59)
    doc.text(`Total do carne: ${formatMoneyBR(financiamento.valorFinanciado)}`, 13, rowY + 4.4)
    doc.text(`Pago: ${formatMoneyBR(totals.valorPago)}`, 65, rowY + 4.4)
    doc.text(`Pendente: ${formatMoneyBR(totals.valorRestante)}`, pageWidth - 13, rowY + 4.4, { align: 'right' })

    y = rowY + 7
  }

  return Buffer.from(doc.output('arraybuffer'))
}

export async function generateCustomerPrescriptionSummaryPDF(data: CustomerPrescriptionSummaryPdfData): Promise<Buffer> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [85, 150] })
  const generatedAt = new Date().toLocaleDateString('pt-BR')
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const logoDataUrl = await loadStoreLogoDataUrl(data.store.logoFile)
  const contentLeft = logoDataUrl ? 28 : 10

  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, pageWidth, 21, 'F')

  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(8, 4.5, 16, 12, 2, 2, 'F')
    try {
      const properties = doc.getImageProperties(logoDataUrl)
      const maxWidth = 12
      const maxHeight = 8
      const scale = Math.min(maxWidth / properties.width, maxHeight / properties.height)
      const drawWidth = properties.width * scale
      const drawHeight = properties.height * scale
      const drawX = 8 + ((16 - drawWidth) / 2)
      const drawY = 4.5 + ((12 - drawHeight) / 2)
      doc.addImage(logoDataUrl, drawX, drawY, drawWidth, drawHeight, undefined, 'FAST')
    } catch {
      doc.addImage(logoDataUrl, 10, 6.5, 11, 7, undefined, 'FAST')
    }
  }

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.2)
  doc.text(data.store.name || 'Receitas da Loja', contentLeft, 8)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.2)
  const storeIdentity = data.store.legalName && data.store.legalName !== data.store.name
    ? data.store.legalName
    : null
  if (storeIdentity) {
    doc.text(storeIdentity, contentLeft, 11.4)
  }

  const addressBlock = buildStoreAddress(data.store).join(' | ')
  if (addressBlock) {
    const addressLines = doc.splitTextToSize(addressBlock, 58)
    doc.setFontSize(4.7)
    doc.text(addressLines.slice(0, 2), contentLeft, 15)
  }

  const contactParts = [formatPhoneBR(data.store.whatsapp), formatPhoneBR(data.store.phone)].filter(Boolean)
  let contactLine = contactParts.join(' | ')
  if (data.store.email) {
    contactLine = contactLine ? `${contactLine}\n${data.store.email}` : data.store.email
  }
  if (contactLine) {
    const contactLines = doc.splitTextToSize(contactLine, 46)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(4.7)
    doc.text(contactLines.slice(0, 3), pageWidth - 8, 8, { align: 'right' })
  }

  doc.setTextColor(17, 24, 39)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  doc.text(`${data.customerName} - emitida em ${generatedAt}`, 10, 29)

  let y = 34
  const bottomLimit = pageHeight - 8

  for (const rx of data.prescriptions) {
    const hasPerto = Boolean(
      rx.pertoOdEsf || rx.pertoOdCil || rx.pertoOdEixo || rx.pertoOeEsf || rx.pertoOeCil || rx.pertoOeEixo
    )
    const hasAdicao = Boolean(rx.adicao)
    const cardHeight = hasPerto ? (hasAdicao ? 25 : 22) : (hasAdicao ? 19 : 16)

    if (y + cardHeight > bottomLimit) {
      doc.addPage()
      y = 10
    }

    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(226, 232, 240)
    doc.roundedRect(10, y, pageWidth - 20, cardHeight, 3, 3, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    doc.setTextColor(15, 23, 42)
    const cardTitle = data.subjectLabel.trim() !== data.customerName.trim()
      ? `${data.subjectLabel} - ${(rx.dataCompra ? formatDateBR(rx.dataCompra) : "Data do exame não informada")}`
      : (rx.dataCompra ? formatDateBR(rx.dataCompra) : "Data do exame não informada")
    doc.text(cardTitle, 13, y + 4.5)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.4)
    doc.setTextColor(51, 65, 85)
    doc.text(
      `OD: ESF ${rx.longeOdEsf || '-'} | CIL ${rx.longeOdCil || '-'} | EIXO ${rx.longeOdEixo || '-'}`,
      13,
      y + 9
    )
    doc.text(
      `OE: ESF ${rx.longeOeEsf || '-'} | CIL ${rx.longeOeCil || '-'} | EIXO ${rx.longeOeEixo || '-'}`,
      13,
      y + 13
    )

    if (hasPerto) {
      doc.text(
        `OD: ESF ${rx.pertoOdEsf || '-'} | CIL ${rx.pertoOdCil || '-'} | EIXO ${rx.pertoOdEixo || '-'}`,
        13,
        y + 17
      )
      doc.text(
        `OE: ESF ${rx.pertoOeEsf || '-'} | CIL ${rx.pertoOeCil || '-'} | EIXO ${rx.pertoOeEixo || '-'}`,
        13,
        y + 21
      )
      if (hasAdicao) {
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(30, 41, 59)
        doc.text(`Adicao: ${rx.adicao}`, 13, y + 25)
      }
    } else if (hasAdicao) {
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(30, 41, 59)
      doc.text(`Adicao: ${rx.adicao}`, 13, y + 17)
    }

    y += cardHeight + 3
  }

  return Buffer.from(doc.output('arraybuffer'))
}

export async function generateInstallmentReceiptPDF(data: InstallmentReceiptData): Promise<Buffer> {
  const allocation = data.allocation
  const detailsHeight = allocation ? 17 + 5 * (allocation.installments.length + (allocation.interest > 0 ? 1 : 0)) : 0
  const receiptHeight = 89 + detailsHeight
  const doc = new jsPDF({ orientation: receiptHeight > 150 ? 'portrait' : 'landscape', unit: 'mm', format: [150, receiptHeight] })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const amount = formatMoneyBR(Number(data.amount))
  const dueDate = formatDateBR(data.dueDate)
  const paymentDate = formatDateBR(data.paymentDate)
  const storeAddressLines = buildStoreAddress(data.store)
  const storePhones = [
    formatPhoneBR(data.store.whatsapp),
    formatPhoneBR(data.store.phone),
  ].filter(Boolean)
  const receiptGeneratedAt = new Date().toLocaleDateString('pt-BR')
  const logoDataUrl = await loadStoreLogoDataUrl(data.store.logoFile)
  const contentLeft = logoDataUrl ? 28 : 10
  const referenceLabel = allocation ? 'RECEBIMENTO DO CARNÊ' : data.referenceLabel || 'PARCELA'
  const referenceValue = allocation
    ? `${allocation.installments.length} ${allocation.installments.length === 1 ? 'parcela' : 'parcelas'} neste recebimento`
    : data.referenceValue || `${data.installmentNumber} de ${data.totalInstallments}`
  const receiptTitle = data.receiptTitle || 'RECIBO DE PAGAMENTO'
  const declaration = data.declarationText || (allocation
    ? 'O recebimento foi distribuído entre as parcelas abaixo.'
    : 'Comprovante do pagamento referente à parcela identificada acima.')
  const footerNote = data.footerNote || 'Documento não fiscal. Comprovante de recebimento.'

  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, pageWidth, 21, 'F')

  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(8, 4.5, 16, 12, 2, 2, 'F')
    try {
      const properties = doc.getImageProperties(logoDataUrl)
      const maxWidth = 12
      const maxHeight = 8
      const scale = Math.min(
        maxWidth / properties.width,
        maxHeight / properties.height,
      )
      const drawWidth = properties.width * scale
      const drawHeight = properties.height * scale
      const drawX = 8 + ((16 - drawWidth) / 2)
      const drawY = 4.5 + ((12 - drawHeight) / 2)
      doc.addImage(logoDataUrl, drawX, drawY, drawWidth, drawHeight, undefined, 'FAST')
    } catch {
      doc.addImage(logoDataUrl, 10, 6.5, 11, 7, undefined, 'FAST')
    }
  }

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.2)
  doc.text(data.store.name || 'Recibo da Loja', contentLeft, 8)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.8)
  const storeIdentity = data.store.legalName && data.store.legalName !== data.store.name
    ? data.store.legalName
    : null
  if (storeIdentity) {
    doc.text(storeIdentity, contentLeft, 11.8)
  }
  const addressBlock = storeAddressLines.join(' | ')
  if (addressBlock) {
    const addressLines = doc.splitTextToSize(addressBlock, 58)
    doc.text(addressLines.slice(0, 2), contentLeft, 15)
  }

  let contactLine = storePhones.join(' | ')
  if (data.store.email) {
    contactLine = contactLine ? `${contactLine} | ${data.store.email}` : data.store.email
  }
  if (contactLine) {
    const contactLines = doc.splitTextToSize(contactLine, 42)
    doc.setFontSize(5.6)
    doc.text(contactLines.slice(0, 2), pageWidth - 8, 8, { align: 'right' })
  }

  doc.setTextColor(17, 24, 39)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.4)
  doc.text(receiptTitle, 10, 27)

  doc.setFontSize(6.2)
  doc.setTextColor(100, 116, 139)
  doc.text(`Emitido em ${receiptGeneratedAt}`, pageWidth - 10, 27, { align: 'right' })

  if (data.isReprint) {
    doc.setDrawColor(234, 88, 12)
    doc.setTextColor(234, 88, 12)
    doc.roundedRect(pageWidth - 39, 14, 29, 5, 2, 2)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6)
    doc.text('REIMPRESSÃO', pageWidth - 24.5, 17.3, { align: 'center' })
  }

  doc.setTextColor(17, 24, 39)
  doc.setDrawColor(226, 232, 240)
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(10, 31, 78, 18, 3, 3, 'FD')
  doc.roundedRect(92, 31, pageWidth - 102, 18, 3, 3, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.1)
  doc.setTextColor(100, 116, 139)
  doc.text('CLIENTE', 14, 35.8)
  doc.text(referenceLabel, 14, 45.8)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.4)
  doc.setTextColor(15, 23, 42)
  const customerLines = doc.splitTextToSize(data.customerName || 'Consumidor Final', 70)
  doc.text(customerLines.slice(0, 2), 14, 39)
  doc.setFontSize(7.6)
  doc.text(referenceValue, 14, 48.2)

  doc.setFontSize(6.1)
  doc.setTextColor(100, 116, 139)
  if (!allocation) doc.text('VENCIMENTO', 96, 35.8)
  doc.text('PAGO EM', 96, 41.8)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.6)
  doc.setTextColor(15, 23, 42)
  if (!allocation) doc.text(dueDate, 96, 39)
  doc.text(paymentDate, 96, 44.2)

  doc.setFillColor(239, 246, 255)
  doc.setDrawColor(147, 197, 253)
  doc.roundedRect(10, 52.5, pageWidth - 20, 12.5, 3, 3, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.1)
  doc.setTextColor(37, 99, 235)
  doc.text('VALOR RECEBIDO', 14, 57.5)
  doc.setFontSize(14)
  doc.setTextColor(30, 41, 59)
  doc.text(amount, 14, 62.8)

  if (data.contractSummary) {
    const summaryLines = [
      ['Contrato', formatMoneyBR(data.contractSummary.contractAmount)],
      [allocation ? 'Total já pago' : 'Pago', formatMoneyBR(data.contractSummary.paidAmount)],
      [allocation ? 'Saldo atual' : 'Falta', formatMoneyBR(data.contractSummary.remainingAmount)],
    ]
    summaryLines.forEach(([label, value], index) => {
      const lineY = 56.4 + (index * 3.1)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(5.2)
      doc.setTextColor(100, 116, 139)
      doc.text(label, pageWidth - 46, lineY)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.2)
      doc.setTextColor(30, 41, 59)
      doc.text(value, pageWidth - 16, lineY, { align: 'right' })
    })
  }

  doc.setTextColor(51, 65, 85)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.3)
  const declarationLines = doc.splitTextToSize(declaration, pageWidth - 24)
  doc.text(declarationLines.slice(0, 2), 10, 69.5, {
    maxWidth: pageWidth - 24,
    lineHeightFactor: 1,
  })

  if (allocation) {
    const headerY = 79
    doc.setFillColor(241, 245, 249)
    doc.rect(10, headerY - 3.6, pageWidth - 20, 5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.4)
    doc.text('Parcela', 12, headerY)
    doc.text('Vencimento', 34, headerY)
    doc.text('Principal aplicado', 91, headerY, { align: 'right' })
    doc.text('Situação após o pagamento', 101, headerY)
    doc.setFont('helvetica', 'normal')
    allocation.installments.forEach((row, i) => {
      const y = headerY + 5 * (i + 1)
      const label = row.status === 'settled' ? 'Quitada' : row.status === 'partial' ? 'Pagamento parcial' : 'Somente juros'
      doc.text(String(row.number), 12, y)
      doc.text(formatDateBR(row.dueDate), 34, y)
      doc.text(formatMoneyBR(row.principal), 91, y, { align: 'right' })
      doc.text(label, 101, y)
    })
    if (allocation.interest > 0) {
      const y = headerY + 5 * (allocation.installments.length + 1)
      doc.text('Juros recebidos', 12, y)
      doc.text(formatMoneyBR(allocation.interest), 91, y, { align: 'right' })
    }
  }

  doc.setDrawColor(203, 213, 225)
  doc.line(10, pageHeight - 12, pageWidth - 10, pageHeight - 12)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(5.8)
  doc.setTextColor(100, 116, 139)
  doc.text('Observacoes', 10, pageHeight - 8)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.6)
  doc.setTextColor(51, 65, 85)
  doc.text(footerNote, 10, pageHeight - 4)

  doc.setFontSize(5.4)
  doc.setTextColor(148, 163, 184)
  doc.text('Recibo digital gerado para envio via WhatsApp.', pageWidth - 10, pageHeight - 4, { align: 'right' })

  return Buffer.from(doc.output('arraybuffer'))
}
