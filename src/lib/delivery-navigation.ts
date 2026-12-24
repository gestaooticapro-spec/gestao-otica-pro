import { withReturnTo } from '@/lib/return-navigation'

export function buildDeliveryOsShortcutHref(
  storeId: number,
  osId: number,
  returnTo?: string | null
): string {
  const target = `/dashboard/loja/${storeId}/entrega?os=${osId}`
  return withReturnTo(target, returnTo)
}

export function parseDeliveryOsFilter(
  rawValue: string | null | undefined
): number | null {
  if (typeof rawValue !== 'string') return null
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null
  }

  return parsed
}

export function removeDeliveryOsFilterFromUrl(
  pathname: string,
  searchParams: { toString(): string }
): string {
  const params = new URLSearchParams(searchParams.toString())
  params.delete('os')

  const query = params.toString()
  return query ? `${pathname}?${query}` : pathname
}
