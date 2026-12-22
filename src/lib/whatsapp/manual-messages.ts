import type { WhatsAppManualMessagesSettings } from '@/lib/store-modules'

export const DEFAULT_MANUAL_READY_PICKUP_TEMPLATE =
  'Olá! Tudo bem? Aqui é da Ótica. Os óculos de {paciente} ficaram prontos! Quando puder, passe aqui para retirar e ajustar.'

export type WhatsAppManualMessagesConfig = {
  ready_for_pickup: string
}

export type ManualReadyPickupMessageContext = {
  patientName?: string | null
  customerName?: string | null
}

export function buildManualWhatsAppMessagesSettings(
  saved?: WhatsAppManualMessagesSettings | null
): WhatsAppManualMessagesConfig {
  return {
    ready_for_pickup: saved?.ready_for_pickup?.trim() || DEFAULT_MANUAL_READY_PICKUP_TEMPLATE,
  }
}

export function renderManualReadyPickupMessage(
  template: string | null | undefined,
  context: ManualReadyPickupMessageContext
): string {
  const baseTemplate = template?.trim() || DEFAULT_MANUAL_READY_PICKUP_TEMPLATE
  const patient = context.patientName?.trim() || context.customerName?.trim() || 'Consumidor'
  const holder = context.customerName?.trim() || patient
  const firstName = holder.split(/\s+/)[0] || 'cliente'

  return baseTemplate
    .replace(/\{paciente\}/gi, patient)
    .replace(/\{titular\}/gi, holder)
    .replace(/\{nome\}/gi, firstName)
}
