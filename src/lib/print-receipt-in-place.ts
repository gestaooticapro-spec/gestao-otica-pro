export function printReceiptInPlace(url: string, pdf = false, release?: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const previouslyFocused = document.activeElement
    const frame = document.createElement('iframe')
    frame.title = 'Impressão do recibo'
    frame.tabIndex = -1
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0'

    let timer: number
    let finished = false
    const cleanup = (restoreFocus = true) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      frame.remove()
      release?.()
      if (restoreFocus && previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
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
        if (!receiptWindow || (!pdf && !frame.contentDocument?.getElementById('receipt-print-ready'))) {
          throw new Error('Não foi possível carregar o recibo.')
        }
        // Keep the document alive for asynchronous PDF preview. Cleanup never gates the caller.
        timer = window.setTimeout(() => cleanup(false), 120000)
        receiptWindow.addEventListener('afterprint', () => cleanup(), { once: true })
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
