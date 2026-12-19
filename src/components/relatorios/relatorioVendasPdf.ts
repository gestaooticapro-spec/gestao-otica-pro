import type { ModeloRelatorio } from './modeloRelatorio'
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
}: Relatorio): ModeloRelatorio {
  return {
    titulo: 'Relatório de vendas',
    loja,
    subtitulo: `Período de ${dataCivil(inicio)} a ${dataCivil(fim)}`,
    emissao: new Date().toLocaleString('pt-BR'),
    resumo: `Vendas: ${vendas.length}      Total final: R$ ${moeda.format(totalGeral)}      Pago: R$ ${moeda.format(totalPago)}      Devedor: R$ ${moeda.format(totalDevedor)}`,
    rodape: 'Valores em reais (R$)    |    NF = nota fiscal emitida',
    fonte: 7,
    primeiraNumerica: 9,
    abreviar: [7],
    larguras: [17, 17, 19, 30, 21, 21, 21, 37, 18, 19, 19, 19, 19],
    colunas: [
      'Venda', 'Data', 'Fechamento', 'Cliente', 'Vendedor', 'Indicado por', 'Médico',
      'Produtos (resumo)', 'Status', 'Bruto', 'Final', 'Pago', 'Devedor',
    ],
    linhas: vendas.map(v => [
      `${v.id}${v.nf_emitida ? ' NF' : ''}`, data.format(new Date(v.data)),
      v.data_fechamento ? data.format(new Date(v.data_fechamento)) : '-',
      v.cliente, v.vendedor, v.indicado_por, v.medico,
      // Limita o trabalho de medição do AutoTable em importações com milhares de caracteres.
      v.itens_resumo.replace(/\s+/g, ' ').slice(0, 160),
      v.status, moeda.format(v.valor_total), moeda.format(v.valor_final),
      moeda.format(v.valor_pago), moeda.format(v.saldo_devedor),
    ]),
  }
}
