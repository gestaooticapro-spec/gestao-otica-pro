import type { ModeloRelatorio } from './modeloRelatorio'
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
}: Relatorio): ModeloRelatorio {
  return {
    titulo: 'Estoque detalhado',
    loja,
    subtitulo: `${marca || 'Todas as marcas'}    |    ${somentePositivo ? 'Somente estoque positivo' : 'Todos os saldos'}`,
    emissao: new Date().toLocaleString('pt-BR'),
    resumo: `Produtos: ${produtos.length}      Unidades: ${totalEstoque}      Custo total: R$ ${moeda.format(totalCusto)}      Venda estimada: R$ ${moeda.format(totalVendaEstimada)}`,
    rodape: 'Valores em reais (R$)',
    fonte: 8,
    primeiraNumerica: 5,
    abreviar: [2, 3, 4],
    larguras: [18, 19, 30, 32, 77, 25, 25, 19, 32],
    colunas: ['ID', 'Tipo', 'Categoria', 'Marca', 'Produto', 'Custo unit.', 'Venda unit.', 'Estoque', 'Venda estimada'],
    linhas: produtos.map(p => [
      String(p.id), p.tipo_produto, linha(p.categoria), linha(p.marca), linha(p.nome),
      moeda.format(p.preco_custo), moeda.format(p.preco_venda), String(p.estoque_atual),
      moeda.format(p.valor_total_venda_estimado),
    ]),
  }
}
