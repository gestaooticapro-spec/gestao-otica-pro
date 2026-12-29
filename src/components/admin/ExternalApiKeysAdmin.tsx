'use client'

import { useMemo, useState, useTransition } from 'react'
import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  FileText,
  KeyRound,
  ShieldCheck,
} from 'lucide-react'
import {
  createExternalApiKey,
  revokeExternalApiKey,
  type ExternalApiKeysAdminData,
  type ExternalApiKeySummary,
} from '@/lib/actions/external-api-admin.actions'

function formatDateTimePtBr(iso: string | null): string {
  if (!iso) return 'Nunca usado'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(date)
}

function buildClientIntegrationGuide(origin: string, token: string, key: ExternalApiKeySummary): string {
  const storesList = key.allowedStoreIds
    .map((id, idx) => `- ${id}: ${key.allowedStoreNames[idx] ?? `Loja #${id}`}`)
    .join('\n')

  return [
    `# Integração API de Vendas (Somente Leitura) — MB Optical v1`,
    ``,
    `Base URL: ${origin}`,
    `Autenticação: Header \`Authorization: Bearer ${token}\``,
    `Identificação da chave: ${key.label} (${key.tenantName})`,
    `Lojas autorizadas:`,
    storesList,
    ``,
    `## Endpoints disponíveis`,
    `1. \`GET ${origin}/api/external/v1/stores\``,
    `   Retorna \`store_id\`, \`store_name\` e \`earliest_closed_at\`.`,
    ``,
    `2. \`GET ${origin}/api/external/v1/sellers?include_inactive=true\``,
    `   Retorna \`seller_id\`, \`store_id\`, \`store_name\`, \`seller_name\`, \`role\` e \`is_active\`.`,
    ``,
    `3. \`GET ${origin}/api/external/v1/sales\``,
    `   - Carga inicial (janelas de até 90 dias, paginada até 500 por página):`,
    `     \`GET ${origin}/api/external/v1/sales?from=2025-01-01&to=2025-03-31&page=1&page_size=500\``,
    `   - Sincronização incremental diária (3h–5h AM, inclui novas, canceladas, devolvidas, reabertas e valores alterados):`,
    `     \`GET ${origin}/api/external/v1/sales?updated_since=2026-12-28T03:00:00-03:00&page=1&page_size=500\``,
    ``,
    `## Regras do contrato`,
    `- Fuso horário: \`America/Sao_Paulo\` (-03:00).`,
    `- Valor: \`total_amount\` = \`valor_final\` (líquido, 2 casas decimais).`,
    `- Vendas históricas migradas (\`is_historical_import=true\`) excluídas por padrão. Use \`include_historical=true\` somente se precisar incluí-las.`,
    `- Venda sem vendedor sempre retorna \`seller_id: null\` e \`seller_name: null\` explícitos.`,
    `- Faça upsert idempotente por \`order_number\` (nunca delete registros ausentes).`,
    `- Zero PII: nenhum dado de cliente final ou receita é exposto.`,
    `- Limite: 60 requisições por minuto por token.`,
  ].join('\n')
}

export default function ExternalApiKeysAdmin({
  initialData,
}: {
  initialData: ExternalApiKeysAdminData
}) {
  const [keys, setKeys] = useState<ExternalApiKeySummary[]>(initialData.keys)
  const [selectedTenantId, setSelectedTenantId] = useState<string>(
    initialData.tenants[0]?.id ?? ''
  )
  const tenantStores = useMemo(
    () => initialData.stores.filter((store) => store.tenantId === selectedTenantId),
    [initialData.stores, selectedTenantId]
  )
  const [selectedStoreIds, setSelectedStoreIds] = useState<number[]>(() =>
    initialData.stores
      .filter((store) => store.tenantId === (initialData.tenants[0]?.id ?? ''))
      .map((store) => store.id)
  )
  const [label, setLabel] = useState('')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [revealed, setRevealed] = useState<{ token: string; key: ExternalApiKeySummary } | null>(null)
  const [copiedField, setCopiedField] = useState<'token' | 'guide' | null>(null)
  const [isPending, startTransition] = useTransition()
  const [revokingId, setRevokingId] = useState<string | null>(null)

  function handleTenantChange(nextTenantId: string) {
    setSelectedTenantId(nextTenantId)
    const nextStores = initialData.stores
      .filter((store) => store.tenantId === nextTenantId)
      .map((store) => store.id)
    setSelectedStoreIds(nextStores)
    setFeedback(null)
  }

  function toggleStore(storeId: number) {
    setSelectedStoreIds((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    )
  }

  function handleCopy(kind: 'token' | 'guide') {
    if (!revealed) return
    const text =
      kind === 'token'
        ? revealed.token
        : buildClientIntegrationGuide(window.location.origin, revealed.token, revealed.key)
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedField(kind)
      setTimeout(() => setCopiedField((current) => (current === kind ? null : current)), 2200)
    })
  }

  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)

    startTransition(async () => {
      const result = await createExternalApiKey({
        tenantId: selectedTenantId,
        label,
        allowedStoreIds: selectedStoreIds,
      })

      if (!result.success || !result.token || !result.key) {
        setFeedback({ type: 'error', text: result.message })
        return
      }

      setRevealed({ token: result.token, key: result.key })
      setKeys((prev) => [result.key!, ...prev])
      setLabel('')
      setFeedback({ type: 'success', text: result.message })
    })
  }

  function handleRevoke(key: ExternalApiKeySummary) {
    const confirmed = window.confirm(
      `Revogar o token "${key.label}" (${key.keyPrefix}...)? Integrações usando esta chave perderão acesso imediatamente.`
    )
    if (!confirmed) return

    setRevokingId(key.id)
    setFeedback(null)

    startTransition(async () => {
      const result = await revokeExternalApiKey(key.id)
      setRevokingId(null)

      if (!result.success) {
        setFeedback({ type: 'error', text: result.message })
        return
      }

      const revokedAt = new Date().toISOString()
      setKeys((prev) =>
        prev.map((item) => (item.id === key.id ? { ...item, revokedAt } : item))
      )
      setFeedback({ type: 'success', text: result.message })
    })
  }

  return (
    <div className="space-y-8">
      {initialData.migrationPending && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-200"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-amber-100">Migration pendente no Supabase</p>
              <p>{initialData.migrationMessage}</p>
            </div>
          </div>
        </div>
      )}

      {revealed && (
        <section className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-emerald-100">
                Token gerado: {revealed.key.label}
              </h2>
              <p className="text-sm text-emerald-200/90">
                Guarde este token em local seguro. Apenas o hash SHA-256 foi salvo no banco — ele não poderá ser exibido novamente.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-sm text-amber-300 break-all select-all">
            {revealed.token}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy('token')}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-2 text-sm font-medium text-emerald-100 hover:bg-emerald-500/30"
            >
              {copiedField === 'token' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedField === 'token' ? 'Token copiado' : 'Copiar token'}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('guide')}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-sm font-medium text-amber-200 hover:bg-amber-500/25"
            >
              {copiedField === 'guide' ? <Check className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              {copiedField === 'guide' ? 'Guia copiado' : 'Copiar guia para o cliente'}
            </button>
            <button
              type="button"
              onClick={() => setRevealed(null)}
              className="ml-auto inline-flex items-center rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-slate-100"
            >
              Ocultar token
            </button>
          </div>
        </section>
      )}

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-amber-300" />
          <h2 className="text-lg font-semibold text-slate-100">Gerar novo token somente leitura</h2>
        </div>

        <form onSubmit={handleCreate} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-300">Rede / Tenant</span>
              <select
                value={selectedTenantId}
                onChange={(event) => handleTenantChange(event.target.value)}
                disabled={isPending || initialData.tenants.length === 0}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-amber-300 focus:outline-none"
              >
                {initialData.tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-300">Identificação da integração</span>
              <input
                type="text"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="Ex.: Ótica Ocular — RH"
                maxLength={80}
                required
                disabled={isPending}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-300">Lojas autorizadas</span>
              {tenantStores.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStoreIds(
                      selectedStoreIds.length === tenantStores.length
                        ? []
                        : tenantStores.map((store) => store.id)
                    )
                  }
                  className="text-xs font-medium text-amber-300 hover:underline"
                >
                  {selectedStoreIds.length === tenantStores.length
                    ? 'Desmarcar todas'
                    : 'Selecionar todas'}
                </button>
              )}
            </div>

            {tenantStores.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhuma loja encontrada para este tenant.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {tenantStores.map((store) => {
                  const checked = selectedStoreIds.includes(store.id)
                  return (
                    <label
                      key={store.id}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition ${
                        checked
                          ? 'border-amber-400/60 bg-amber-500/10 text-slate-100'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStore(store.id)}
                        disabled={isPending}
                        className="h-4 w-4 accent-amber-400"
                      />
                      <span className="truncate">
                        <span className="mr-1.5 font-mono text-xs text-slate-500">#{store.id}</span>
                        {store.name}
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <p className="text-xs text-slate-400">
              Escopo fixo: <code className="text-amber-300">sales:read</code> — somente leitura, zero PII, limite de 60 req/min.
            </p>
            <button
              type="submit"
              disabled={isPending || initialData.migrationPending || selectedStoreIds.length === 0 || !label.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {isPending ? 'Gerando...' : 'Gerar Token'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-100">Tokens emitidos</h2>
          <span className="text-xs text-slate-400">{keys.length} registro(s)</span>
        </div>

        {keys.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-400">
            Nenhum token gerado ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Identificação</th>
                  <th className="px-4 py-3">Rede</th>
                  <th className="px-4 py-3">Lojas</th>
                  <th className="px-4 py-3">Prefixo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Último uso</th>
                  <th className="px-4 py-3">Criado em</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {keys.map((item) => {
                  const active = !item.revokedAt
                  return (
                    <tr key={item.id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium text-slate-100">{item.label}</td>
                      <td className="px-4 py-3 text-slate-300">{item.tenantName}</td>
                      <td className="px-4 py-3 text-slate-300">
                        <div className="flex flex-wrap gap-1">
                          {item.allowedStoreIds.map((storeId, idx) => (
                            <span
                              key={storeId}
                              className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs text-slate-300"
                            >
                              #{storeId} {item.allowedStoreNames[idx] ?? ''}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-amber-300">
                        {item.keyPrefix}…
                      </td>
                      <td className="px-4 py-3">
                        {active ? (
                          <span className="inline-flex rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-200">
                            Ativo
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-200">
                            Revogado
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {formatDateTimePtBr(item.lastUsedAt)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {formatDateTimePtBr(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {active ? (
                          <button
                            type="button"
                            onClick={() => handleRevoke(item)}
                            disabled={isPending && revokingId === item.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            {isPending && revokingId === item.id ? 'Revogando...' : 'Revogar'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {formatDateTimePtBr(item.revokedAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
