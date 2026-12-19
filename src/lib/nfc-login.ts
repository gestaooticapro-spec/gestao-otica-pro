export const TRAY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{15,119}$/

export function nfcLoginDestination(route: string, params: URLSearchParams) {
  const match = /^\/dashboard\/loja\/([1-9]\d*)$/.exec(route)
  const envelope = params.get('envelope')
  if (!match || match[1] !== params.get('loja') || !envelope || !TRAY_ID_PATTERN.test(envelope)) return route
  return `/nfc/${match[1]}/bandeja/${envelope}`
}
