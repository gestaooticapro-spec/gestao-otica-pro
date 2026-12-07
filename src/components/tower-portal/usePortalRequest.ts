'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** Mantém o indicador ativo até a resposta e aplica apenas a solicitação mais recente. */
export function usePortalRequest() {
  const requestId = useRef(0)
  const [pending, setPending] = useState(false)

  useEffect(() => () => { requestId.current += 1 }, [])

  const run = useCallback(async <T,>(
    request: () => Promise<T>,
    onResult: (result: T) => void,
    onError: () => void,
  ) => {
    const id = ++requestId.current
    setPending(true)
    try {
      const result = await request()
      if (id === requestId.current) onResult(result)
    } catch {
      if (id === requestId.current) onError()
    } finally {
      if (id === requestId.current) setPending(false)
    }
  }, [])

  const cancel = useCallback(() => {
    requestId.current += 1
    setPending(false)
  }, [])

  return { pending, run, cancel }
}
