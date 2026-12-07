
'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'

async function openEmailSession() {
  const { hash, pathname, search } = window.location
  const params = new URLSearchParams(hash.slice(1))
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  const type = params.get('type')

  // Os links do Auth administrativo chegam com tokens no fragmento.
  // Retire-os da URL antes de iniciar o cliente PKCE usado pelo aplicativo.
  if (hash) window.history.replaceState(null, '', pathname + search)
  if (!accessToken || !refreshToken || !['invite', 'magiclink', 'recovery'].includes(type ?? '')) return null

  try {
    const client = createClient()
    const { data, error } = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
    return error || !data.session ? null : client
  } catch {
    return null
  }
}

export default function TowerPortalPasswordPage() {
  const sessionSetup = useRef<Promise<ReturnType<typeof createClient> | null> | null>(null)
  const [supabase, setSupabase] = useState<ReturnType<typeof createClient> | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    sessionSetup.current ??= openEmailSession()
    let active = true
    void sessionSetup.current.then((client) => {
      if (!active) return
      if (client) {
        setSupabase(client)
        setReady(true)
      } else {
        setError('O link expirou ou é inválido. Peça um novo link ao responsável pela Torre.')
      }
    })
    return () => { active = false }
  }, [])

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password') ?? '')
    if (password !== data.get('confirmation')) {
      setError('As senhas precisam ser iguais.')
      return
    }

    setBusy(true)
    setError('')
    const { error: saveError } = await supabase.auth.updateUser({ password })
    if (saveError) {
      setError('Não foi possível definir a senha. Verifique o link e os requisitos da senha.')
      setBusy(false)
      return
    }
    window.location.assign('/')
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6 text-slate-900">
      <h1 className="text-2xl font-bold">Definir senha do Portal da Torre</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {ready && (
        <form className="grid gap-4" onSubmit={savePassword}>
          <label className="grid gap-1">
            Nova senha
            <input className="rounded border border-slate-400 px-3 py-2" name="password" type="password"
              autoComplete="new-password" minLength={8} required />
          </label>
          <label className="grid gap-1">
            Confirme a senha
            <input className="rounded border border-slate-400 px-3 py-2" name="confirmation" type="password"
              autoComplete="new-password" minLength={8} required />
          </label>
          <button className="rounded bg-slate-900 px-3 py-2 font-semibold text-white" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar senha'}
          </button>
        </form>
      )}
      <a href="/login" className="underline">Ir para o login</a>
    </main>
  )
}

