import { getStoreModules, type StoreSettings } from '@/lib/store-modules'

export type CustomerPreferencesProfile = {
  tenant_id?: string | null
  store_id?: number | null
  role?: string | null
}

export type CustomerPreferencesStore = {
  id: number
  tenant_id?: string | null
}

export type CustomerWhatsAppPreferencesAvailability = {
  available: boolean
  installmentRemindersAvailable: boolean
  postSaleFollowupsAvailable: boolean
  birthdayGreetingsAvailable: boolean
}

export function canAccessStoreCustomerPreferences(input: {
  profile: CustomerPreferencesProfile | null | undefined
  store: CustomerPreferencesStore | null | undefined
}): boolean {
  const { profile, store } = input
  if (!profile?.tenant_id || !store?.tenant_id) return false
  if (store.tenant_id !== profile.tenant_id) return false
  if (profile.role === 'tower_user' || profile.role === 'platform_admin') return false
  if (profile.role === 'admin') return true
  return Number(profile.store_id) === Number(store.id)
}

export function computeCustomerWhatsAppPreferencesAvailability(input: {
  hasActiveChannel: boolean
  settings: StoreSettings
}): CustomerWhatsAppPreferencesAvailability {
  const modules = getStoreModules(input.settings)
  const automationAvailable =
    input.hasActiveChannel && input.settings.whatsapp_automation?.enabled !== false
  const installmentRemindersAvailable =
    automationAvailable &&
    modules.installments &&
    input.settings.whatsapp_automation?.installment_due_reminder?.enabled === true
  const postSaleFollowupsAvailable =
    automationAvailable &&
    modules.postSales &&
    input.settings.whatsapp_automation?.post_sale_followup?.enabled === true
  const birthdayGreetingsAvailable =
    automationAvailable &&
    input.settings.whatsapp_automation?.birthday_greeting?.enabled === true

  return {
    available: installmentRemindersAvailable || postSaleFollowupsAvailable || birthdayGreetingsAvailable,
    installmentRemindersAvailable,
    postSaleFollowupsAvailable,
    birthdayGreetingsAvailable,
  }
}
