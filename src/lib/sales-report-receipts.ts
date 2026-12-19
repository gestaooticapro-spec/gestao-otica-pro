import { getInstallmentOutstanding, type InstallmentBalanceInput } from './installment-balance'

type Parcela = InstallmentBalanceInput & { id: number }
type Venda = {
  status: string
  is_historical_import: boolean
  historical_entry_amount: number | null
  valor_final: number
  valor_restante: number | null
  pagamentos: { parcela_id: number | null; forma_pagamento: string; valor_pago: number }[]
  financiamento_loja: { valor_total_financiado: number; financiamento_parcelas: Parcela[] }[]
}

export type BaixaImportada = {
  titulo: string
  parcelaId?: number
  valor: number
  forma: string | null
}
export type ComponentePago = { origem: string; valor: number }
const centavos = (valor: number | string | null | undefined) => Math.round(Number(valor ?? 0) * 100)

export function somarComposicao(itens: ComponentePago[]) {
  const grupos = new Map<string, number>()
  for (const { origem, valor } of itens) {
    grupos.set(origem, (grupos.get(origem) ?? 0) + centavos(valor))
  }
  return Array.from(grupos, ([origem, soma]) => ({ origem, valor: soma / 100 }))
}

export function calcularRecebimentos(
  venda: Venda, baixas: BaixaImportada[] = [], entradas: ComponentePago[] = [],
) {
  const itens: ComponentePago[] = []
  const parcelasComPagamento = new Set<number>()
  let direto = 0
  for (const p of venda.pagamentos) {
    const parcela = p.parcela_id != null
    if (p.parcela_id != null) parcelasComPagamento.add(p.parcela_id)
    else direto += centavos(p.valor_pago)
    itens.push({ origem: [parcela ? 'Carnê' : 'Direto', p.forma_pagamento].filter(Boolean).join(' · '), valor: p.valor_pago })
  }

  // A composição histórica é informativa. Nunca repetir uma entrada já lançada na venda.
  if (venda.is_historical_import && !direto) {
    if (entradas.length) itens.push(...entradas)
    else if (venda.historical_entry_amount) itens.push({ origem: 'Entrada importada', valor: venda.historical_entry_amount })
  }

  const titulos = new Set<string>()
  for (const baixa of baixas) {
    if (titulos.has(baixa.titulo)) continue
    titulos.add(baixa.titulo)
    if (baixa.parcelaId != null) {
      if (parcelasComPagamento.has(baixa.parcelaId)) continue
      parcelasComPagamento.add(baixa.parcelaId)
    }
    itens.push({ origem: ['Carnê importado', baixa.forma].filter(Boolean).join(' · '), valor: baixa.valor })
  }

  let financiado = 0
  let pendente = 0
  for (const contrato of venda.financiamento_loja) {
    financiado += centavos(contrato.valor_total_financiado)
    for (const parcela of contrato.financiamento_parcelas) {
      const status = parcela.status?.toLowerCase()
      if (status === 'pendente') pendente += centavos(getInstallmentOutstanding(parcela))
      // O pagamento já contém os juros. O valor da parcela é apenas uma alternativa para baixas antigas.
      if (!parcelasComPagamento.has(parcela.id) && (status === 'pago' || status === 'pendente') && Number(parcela.valor_pago) > 0) {
        itens.push({ origem: 'Carnê', valor: Number(parcela.valor_pago) })
      }
    }
  }

  const restante = venda.is_historical_import ? 0 : Math.max(0, venda.valor_restante == null
    ? centavos(venda.valor_final) - direto - financiado
    : centavos(venda.valor_restante))
  return {
    valor_pago: itens.reduce((total, item) => total + centavos(item.valor), 0) / 100,
    composicao: somarComposicao(itens),
    saldo_devedor: venda.status.toLowerCase() === 'cancelada' ? 0 : (restante + pendente) / 100,
  }
}
