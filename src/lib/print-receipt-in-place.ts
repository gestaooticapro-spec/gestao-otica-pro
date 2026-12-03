export function printReceiptInPlace(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const previouslyFocused = document.activeElement
    const frame = document.createElement('iframe')
    frame.title = 'Impressão do recibo'
    frame.tabIndex = -1
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0'

    const cleanup = () => {
      frame.remove()
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
    const fail = (error: unknown) => {
      clearTimeout(loadTimeout)
      cleanup()
      reject(error)
    }
    const loadTimeout = window.setTimeout(() => fail(new Error('Tempo excedido ao carregar o recibo.')), 20000)

    frame.addEventListener('load', () => {
      clearTimeout(loadTimeout)
      try {
        const receiptWindow = frame.contentWindow
        if (!receiptWindow || !frame.contentDocument?.getElementById('receipt-print-ready')) {
          throw new Error('Não foi possível carregar o recibo.')
        }
        receiptWindow.addEventListener('afterprint', cleanup, { once: true })
        receiptWindow.print()
        resolve()
      } catch (error) {
        fail(error)
      }
    }, { once: true })
    frame.addEventListener('error', fail, { once: true })
    frame.src = url
    document.body.append(frame)
  })
}
