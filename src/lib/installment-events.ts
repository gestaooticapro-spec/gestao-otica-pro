const event = 'installment-payment-recorded'

function paymentChannel(storeId: number) {
  try {
    return new BroadcastChannel(event + ':' + storeId)
  } catch {
    return null
  }
}

export function notifyInstallmentChange(storeId: number) {
  window.dispatchEvent(new CustomEvent(event, { detail: storeId }))
  const channel = paymentChannel(storeId)
  channel?.postMessage('refresh')
  channel?.close()
}

export function watchInstallmentChanges(storeId: number, refresh: () => void) {
  const channel = paymentChannel(storeId)
  const onPayment = (e: Event) => {
    if ((e as CustomEvent).detail === storeId) refresh()
  }
  window.addEventListener(event, onPayment)
  channel?.addEventListener('message', refresh)
  return () => {
    channel?.close()
    window.removeEventListener(event, onPayment)
  }
}
