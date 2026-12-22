export const BONUSCRED_PAYMENT_METHOD = 'BonusCred' as const
export const DISCOVERY_1_STORE_ID = 14

export function isBonusCredEnabledForStore(storeId: number | string | null | undefined): boolean {
  return Number(storeId) === DISCOVERY_1_STORE_ID
}

export function isParcelablePaymentMethod(method: string | null | undefined): boolean {
  return (
    method === 'Cartão Crédito' ||
    method === 'Cheque-Pré' ||
    method === BONUSCRED_PAYMENT_METHOD
  )
}
