import { createAdminClient } from '@/lib/supabase/admin'
import { toEvolutionNumber } from './phone'

type Item = { id: number; due: string; balance: number; fine: number; interest: number }
type Quote = { name: string; phone: string; day: string; items: Item[] | null }
const dateBR = (day: string) => day.split('-').reverse().join('/')
const reais = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatCollection(quote: Quote | null, expectedPhone: string) {
  const phone = toEvolutionNumber(quote?.phone)
  if (!quote?.items?.length || !/^\d{10,15}$/.test(phone) || phone !== toEvolutionNumber(expectedPhone)) return null
  const items = quote.items
  const sum = (key: 'balance' | 'fine' | 'interest') =>
    items.reduce((total, item) => total + Math.round(item[key] * 100), 0)
  const balance = sum('balance'), fine = sum('fine'), interest = sum('interest')
  const total = balance + fine + interest
  if (!Number.isSafeInteger(total) || balance <= 0) return null
  const subject = items.length === 1
    ? `uma parcela vencida em ${dateBR(items[0].due)}`
    : `${items.length} parcelas vencidas (primeiro vencimento em ${dateBR(items[0].due)})`
  const text = [
    `Olá, ${quote.name.trim().split(/\s+/)[0]}! Identificamos ${subject} em aberto na ótica.`,
    '',
    `Saldo em atraso: ${reais(balance)}`,
    `Multa: ${reais(fine)}`,
    `Juros: ${reais(interest)}`,
    `*Total atualizado em ${dateBR(quote.day)}: ${reais(total)}*`,
    '',
    'Se já pagou, desconsidere esta mensagem. Se precisar de ajuda, fale com a nossa equipe.',
  ].join('\n')
  return { phone, day: quote.day, text, total: total / 100, ids: items.map(item => item.id) }
}

export async function currentCollection(input: {
  store: number; tenant: string; customer: number; phone: string; sale?: number; ids?: number[]
}) {
  const db = createAdminClient({ noStore: true })
  const { data, error } = await (db as any).rpc('collection_whatsapp_quote', {
    p_store: input.store, p_tenant: input.tenant, p_customer: input.customer,
    p_sale: input.sale ?? null, p_ids: input.ids ?? null,
  })
  if (error) throw new Error('Não foi possível atualizar a cobrança. Tente novamente.')
  return formatCollection(data, input.phone)
}
