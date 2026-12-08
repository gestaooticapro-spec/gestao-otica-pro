'use server'

import { getStoreProfile } from './store.actions'
import { createAdminClient } from '@/lib/supabase/admin'
import { installmentLateNotice } from '@/lib/installment-late-notice'
import type { StoreSettings } from '@/lib/store-modules'

export async function getNewInstallmentLateNotice(storeId: number) {
  const store = await getStoreProfile(storeId)
  if (!store) throw new Error('Não foi possível consultar as condições do carnê.')
  const rates = (store.settings as StoreSettings | null)?.installment_late_rates
  return installmentLateNotice(Number(rates?.fine || 0), Number(rates?.monthly || 0))
}

export async function getInstallmentLateCharges(storeId: number, installmentId: number, day: string) {
  if (!Number.isSafeInteger(installmentId) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !(await getStoreProfile(storeId))) {
    throw new Error('Loja ou parcela inválida.')
  }
  const { data, error } = await (createAdminClient() as any).rpc('quote_installment_late_charges', {
    p_store: storeId, p_installment: installmentId, p_day: day,
  })
  if (error) throw new Error('Não foi possível calcular os encargos.')
  return data as { fine: number; interest: number; balance: number } | null
}
