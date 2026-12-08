export function installmentLateNotice(fine: number, monthly: number) {
  const charges = []
  if (fine > 0) charges.push(`multa única de ${fine.toLocaleString('pt-BR')}%`)
  if (monthly > 0) charges.push(`juros simples de ${monthly.toLocaleString('pt-BR')}% ao mês, proporcionais aos dias de atraso, considerando mês de 30 dias`)
  return charges.length ? `Em caso de atraso, serão cobrados sobre o saldo vencido da parcela os seguintes encargos: ${charges.join(' e ')}.` : ''
}
