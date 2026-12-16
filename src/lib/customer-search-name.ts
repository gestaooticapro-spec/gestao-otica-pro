// Mesmo tratamento de nomes em português usado em customers.receivable_search_name.
export function customerSearchName(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}
