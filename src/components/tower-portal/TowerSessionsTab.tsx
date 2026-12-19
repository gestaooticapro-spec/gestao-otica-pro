'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePortalRequest } from './usePortalRequest'
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  RefreshCw,
  Send,
  CameraOff,
  CheckCircle2,
  Eye,
  ExternalLink,
  FileText,
  Loader2,
  Ruler,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  getTowerPortalSessionDetail,
  listTowerPortalSessions,
  type TowerPortalSessionDetail,
  type TowerPortalSessionListItem,
} from '@/lib/actions/tower-portal.actions'

type Props = {
  initialSessions: TowerPortalSessionListItem[]
  queuedCount: number
  onOpenQueue: () => void
  onOpenMeasurements: (customerId: number) => void
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  active: { label: 'Em andamento', className: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200' },
  completed: { label: 'Concluído', className: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' },
  discarded: { label: 'Descartado', className: 'border-slate-500/30 bg-slate-500/10 text-slate-300' },
  expired: { label: 'Expirado', className: 'border-amber-400/30 bg-amber-400/10 text-amber-200' },
}

const EXPERIENCE_LABELS: Record<string, string> = {
  look: 'Seu Jeito de Olhar',
  visagismo: 'Visagismo',
  campo_visual: 'Campo Visual',
  medidas: 'Medidas',
  thickness: 'Espessura das Lentes',
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed)
}

function formatDegree(value: unknown) {
  if (value === null || value === undefined || value === '') return '—'
  const num = typeof value === 'number' ? value : Number(String(value).replace(',', '.'))
  if (!Number.isFinite(num)) return String(value)
  return `${num >= 0 ? '+' : ''}${num.toFixed(2)}`
}

function formatAxis(value: unknown) {
  if (value === null || value === undefined || value === '') return '—'
  return `${value}°`
}

function formatMm(value: unknown, unit = 'mm') {
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) ? `${num.toFixed(1)} ${unit}` : '—'
}

const focusStyle = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300'

export default function TowerSessionsTab({ initialSessions, queuedCount, onOpenQueue, onOpenMeasurements }: Props) {
  const [filteredSessions, setFilteredSessions] = useState<TowerPortalSessionListItem[] | null>(null)
  const [appliedFilters, setAppliedFilters] = useState<NonNullable<Parameters<typeof listTowerPortalSessions>[0]> | null>(null)
  const sessions = filteredSessions ?? initialSessions
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialSessions[0]?.id ?? null)
  const [detail, setDetail] = useState<TowerPortalSessionDetail | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { pending: filtering, run: fetchSessions } = usePortalRequest()
  const { pending: loadingDetail, run: fetchDetails } = usePortalRequest()
  const detailPanel = useRef<HTMLElement>(null)
  const initialSource = useRef(initialSessions)
  const sessionId = sessions.some(item => item.id === selectedId) ? selectedId : sessions[0]?.id ?? null

  const loadDetails = useCallback((id: string) => {
    setDetail(null)
    void fetchDetails(() => getTowerPortalSessionDetail(id), result => {
      if (!result.success || !result.data) setMessage(result.message)
      else setDetail(result.data)
    }, () => setMessage('Não foi possível carregar o atendimento. Tente novamente.'))
  }, [fetchDetails])

  useEffect(() => {
    if (sessionId) loadDetails(sessionId)
  }, [sessionId, loadDetails, initialSessions])

  const loadFilteredSessions = useCallback((filters: NonNullable<typeof appliedFilters>) => {
    void fetchSessions(() => listTowerPortalSessions(filters), result => {
      if (!result.success || !result.data) setMessage(result.message)
      else {
        setFilteredSessions(result.data)
        setAppliedFilters(filters)
      }
    }, () => setMessage('Não foi possível atualizar a lista. Tente novamente.'))
  }, [fetchSessions])

  useEffect(() => {
    if (initialSource.current === initialSessions) return
    initialSource.current = initialSessions
    if (appliedFilters) loadFilteredSessions(appliedFilters)
  }, [initialSessions, appliedFilters, loadFilteredSessions])

  function runFilter(nextStatus: string, reset = false) {
    setStatus(nextStatus)
    setMessage(null)
    if (reset) {
      setQuery('')
      setDateFrom('')
      setDateTo('')
    }
    loadFilteredSessions(reset ? { query: '', status: '', dateFrom: '', dateTo: '' } : { query, status: nextStatus, dateFrom, dateTo })
  }

  function selectSession(id: string) {
    setMessage(null)
    setSelectedId(id)
    if (window.matchMedia('(max-width: 1023px)').matches) detailPanel.current?.focus()
  }

  const activeCount = initialSessions.filter(item => item.status === 'active').length
  const completedCount = initialSessions.filter(item => item.status === 'completed').length

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => runFilter('active')} disabled={filtering} className={`group flex min-h-[6.25rem] items-start gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left hover:border-cyan-300/40 disabled:opacity-60 ${focusStyle}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-cyan-300/10 text-cyan-200"><Activity className="h-4 w-4" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-300">Em andamento</span>
            <span className="mt-1 block text-2xl font-bold leading-none tabular-nums text-white">{activeCount}</span>
            <span className="mt-1 block text-xs text-slate-400">Nos atendimentos recentes</span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-cyan-200" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => runFilter('completed')} disabled={filtering} className={`group flex min-h-[6.25rem] items-start gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left hover:border-emerald-300/40 disabled:opacity-60 ${focusStyle}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-300/10 text-emerald-200"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-300">Concluídos</span>
            <span className="mt-1 block text-2xl font-bold leading-none tabular-nums text-white">{completedCount}</span>
            <span className="mt-1 block text-xs text-slate-400">Nos atendimentos recentes</span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-emerald-200" aria-hidden="true" />
        </button>
        <button type="button" onClick={onOpenQueue} className={`group flex min-h-[6.25rem] items-start gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left hover:border-amber-300/40 ${focusStyle}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-300/10 text-amber-200"><Send className="h-4 w-4" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-300">Na fila da Torre</span>
            <span className="mt-1 block text-2xl font-bold leading-none tabular-nums text-white">{queuedCount}</span>
            <span className="mt-1 block text-xs text-slate-400">Aguardando download</span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-amber-200" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={event => { event.preventDefault(); runFilter(status) }} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-11 min-w-0 flex-[1_1_15rem] items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 focus-within:border-cyan-300/70">
            <span className="sr-only">Buscar atendimentos</span>
            <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Nome, celular ou ID do atendimento"
              className="min-h-11 w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-slate-400"
            />
          </label>
          <button type="submit" disabled={filtering} className={`min-h-11 rounded-xl border border-slate-700 px-4 text-sm font-semibold text-slate-200 hover:border-cyan-300/50 hover:text-white disabled:opacity-60 ${focusStyle}`}>
            {filtering ? 'Buscando…' : 'Buscar'}
          </button>
          {(query || status || dateFrom || dateTo) && (
            <button type="button" disabled={filtering} onClick={() => runFilter('', true)} className={`min-h-11 rounded-lg px-3 text-sm font-medium text-cyan-200 hover:bg-white/5 ${focusStyle}`}>
              Limpar filtros
            </button>
          )}
        </div>
        <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-1.5">
          {[['', 'Todos'], ...Object.entries(STATUS_META).map(([id, meta]) => [id, meta.label])].map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={filtering}
              aria-pressed={status === id}
              onClick={() => runFilter(id)}
              className={`min-h-9 rounded-lg border px-3 text-xs font-semibold disabled:opacity-60 ${focusStyle} ${status === id
                ? 'border-cyan-300/35 bg-cyan-300/10 text-cyan-100'
                : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <details className="rounded-lg border border-slate-800 bg-slate-950/60">
          <summary className={`cursor-pointer rounded-lg px-3 py-2 text-sm text-slate-300 hover:text-white ${focusStyle}`}>
            <CalendarDays className="mx-1 inline h-4 w-4 text-cyan-200" aria-hidden="true" />
            Período {dateFrom || dateTo ? '· filtro em edição' : ''}
          </summary>
          <div className="flex flex-wrap items-end gap-3 px-3 pb-3 pt-1 text-sm">
            <label className="min-w-0 flex-1 text-slate-300">De
              <input type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} max={dateTo || undefined} className={`mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 ${focusStyle}`} />
            </label>
            <label className="min-w-0 flex-1 text-slate-300">Até
              <input type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} min={dateFrom || undefined} className={`mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 ${focusStyle}`} />
            </label>
            <button type="submit" disabled={filtering} className={`min-h-11 rounded-lg bg-cyan-300/10 px-4 font-semibold text-cyan-100 hover:bg-cyan-300/20 disabled:opacity-60 ${focusStyle}`}>Aplicar período</button>
          </div>
        </details>
      </form>

      {message && (
        <div role="alert" className="rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm font-semibold text-amber-100">
          {message}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(15rem,0.85fr)_minmax(0,1.6fr)]">
        <section aria-label="Lista de atendimentos" aria-busy={filtering} className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
            <h2 className="text-sm font-semibold text-white">Lista de atendimentos</h2>
            <span role="status" className="text-xs tabular-nums text-slate-400">{filtering ? 'Buscando…' : `${sessions.length} encontrados`}</span>
          </div>

          {!sessions.length ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center text-sm text-slate-500">
              Nenhum atendimento encontrado para os filtros informados.
            </div>
          ) : (
            <div className="max-h-[34rem] overflow-y-auto p-2 lg:max-h-[37rem]">
              {sessions.map((session) => {
                const statusInfo = STATUS_META[session.status] || STATUS_META.active
                const isSelected = sessionId === session.id
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => selectSession(session.id)}
                    className={`mb-1 w-full rounded-xl border p-3 text-left transition-colors ${focusStyle} ${
                      isSelected
                        ? 'border-cyan-300/35 bg-cyan-300/10'
                        : 'border-transparent bg-transparent hover:border-slate-700 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-white">
                          {session.customerName || 'Atendimento sem cliente vinculado'}
                        </p>
                        {session.customerPhone && (
                          <p className="mt-0.5 text-xs tabular-nums text-slate-400">{session.customerPhone}</p>
                        )}
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="tabular-nums">{formatDateTime(session.startedAt)}</span>
                      {session.currentExperience && (
                        <span className="rounded-md bg-white/5 px-2 py-0.5 text-slate-200">
                          {EXPERIENCE_LABELS[session.currentExperience] || session.currentExperience}
                        </span>
                      )}
                      {session.hasPrescription && (
                        <span className="rounded-md bg-sky-400/10 px-2 py-0.5 font-semibold text-sky-200">Grau</span>
                      )}
                      {session.measurementCount > 0 && (
                        <span className="rounded-md bg-emerald-400/10 px-2 py-0.5 font-semibold text-emerald-200">
                          {session.measurementCount} medida(s)
                        </span>
                      )}
                      {session.hasHeatmap && (
                        <span className="rounded-md bg-amber-300/10 px-2 py-0.5 font-semibold text-amber-200">
                          Campo Visual
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section ref={detailPanel} tabIndex={-1} aria-label="Detalhes do atendimento" aria-busy={loadingDetail} className={`min-w-0 scroll-mt-4 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-6 ${focusStyle}`}>
          {!sessionId && (
            <div className="grid min-h-64 content-center justify-items-center gap-3 text-center text-sm text-slate-400">
              <Eye className="h-6 w-6 text-cyan-200" aria-hidden="true" />
              Selecione um atendimento para consultar os detalhes.
            </div>
          )}

          {sessionId && loadingDetail && (
            <div role="status" className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-300">
              <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
              Carregando atendimento…
            </div>
          )}

          {sessionId && !loadingDetail && (!detail || detail.id !== sessionId) && (
            <div className="grid min-h-64 content-center justify-items-center gap-3 text-center">
              <button type="button" onClick={() => loadDetails(sessionId)} className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 text-sm font-semibold text-cyan-200 hover:bg-cyan-300/20 ${focusStyle}`}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Carregar detalhes
              </button>
            </div>
          )}

          {detail && detail.id === sessionId && !loadingDetail && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[.16em] text-cyan-300">
                    Sessão {detail.id.slice(0, 8)}
                  </p>
                  <h3 className="mt-1 text-xl font-black text-white">
                    {detail.customer?.fullName || 'Cliente não vinculado'}
                  </h3>
                  <p className="mt-1 text-xs tabular-nums text-slate-400">
                    Início: {formatDateTime(detail.startedAt)}
                    {detail.completedAt ? ` · Fim: ${formatDateTime(detail.completedAt)}` : ''}
                    {detail.customer?.mobilePhone ? ` · Celular: ${detail.customer.mobilePhone}` : ''}
                  </p>
                </div>
                {detail.customer && (
                  <button
                    type="button"
                    onClick={() => onOpenMeasurements(detail.customer!.id)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 text-xs font-bold text-cyan-200 hover:bg-cyan-300/20"
                  >
                    <Ruler className="h-4 w-4" />
                    Ver medidas do cliente
                  </button>
                )}
                {detail.currentExperience && (
                  <span className="rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-200">
                    Etapa: {EXPERIENCE_LABELS[detail.currentExperience] || detail.currentExperience}
                  </span>
                )}
              </div>

              {/* Receita / Grau */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-sky-300">
                  <FileText className="h-4 w-4" />
                  Grau registrado
                </p>
                {detail.prescriptionSnapshot ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-3 tabular-nums">
                    <div className="rounded-xl border border-white/5 bg-slate-900 p-3">
                      <p className="text-[10px] font-black uppercase text-slate-400">Olho Direito (OD)</p>
                      <p className="mt-1 text-sm font-bold text-white">
                        Esf {formatDegree(detail.prescriptionSnapshot.od?.sphere)} · Cil{' '}
                        {formatDegree(detail.prescriptionSnapshot.od?.cylinder)} · Eixo{' '}
                        {formatAxis(detail.prescriptionSnapshot.od?.axis)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/5 bg-slate-900 p-3">
                      <p className="text-[10px] font-black uppercase text-slate-400">Olho Esquerdo (OE)</p>
                      <p className="mt-1 text-sm font-bold text-white">
                        Esf {formatDegree(detail.prescriptionSnapshot.oe?.sphere)} · Cil{' '}
                        {formatDegree(detail.prescriptionSnapshot.oe?.cylinder)} · Eixo{' '}
                        {formatAxis(detail.prescriptionSnapshot.oe?.axis)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/5 bg-slate-900 p-3">
                      <p className="text-[10px] font-black uppercase text-slate-400">Adição</p>
                      <p className="mt-1 text-sm font-bold text-white">
                        {formatDegree(detail.prescriptionSnapshot.addition)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">Nenhum grau informado neste atendimento.</p>
                )}
              </div>

              {/* Avaliacao & Indicacoes */}
              {detail.awaitingRevision && (
                <p className="text-sm text-amber-300">Aguardando indicação da Torre para a revisão {detail.awaitingRevision}.</p>
              )}
              {detail.evaluation && (
                <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                  <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    {detail.evaluation.advanced ? 'Indicação avançada · Revisão ' + detail.evaluation.advanced.revision
                      : 'Avaliação e indicações · ' + (detail.evaluation.recommendedLensName || 'Em andamento')}
                  </p>
                  {detail.evaluation.advanced?.notices.map((text,i) => <p key={i} className="mt-2 text-xs text-amber-300">{text}</p>)}
                  {detail.evaluation.recommendedItems.length > 0 ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {detail.evaluation.recommendedItems.slice(0, 4).map((item, idx) => {
                        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
                        const technical = detail.evaluation?.advanced?.details.find(d=>d.configKey===row.configKey)
                        return (
                          <div key={idx} className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs">
                            <p className="font-black text-white">
                              {technical && (idx+1)+' · '}{String(row.familyName || row.lensName || `Opção ${idx + 1}`)}
                            </p>
                            {Boolean(row.offerLabel || row.treatmentName) && (
                              <p className="mt-1 text-slate-400">
                                {[row.offerLabel, row.treatmentName].filter(Boolean).map(String).join(' · ')}
                              </p>
                            )}
                            {technical && <>
                              <p className="my-2 font-bold text-emerald-300">{[row.sourceLaboratorio,
                                typeof row.finalPrice==='number' && row.finalPrice.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
                              ].filter(Boolean).map(String).join(' · ')}</p>
                              {technical.reasons.map((text,i)=><p key={i} className="mt-1 text-slate-200">{text}</p>)}
                              {technical.checks.map((text,i)=><p key={i} className="mt-1 text-amber-300">{text}</p>)}
                            </>}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Sem opcoes de lentes registradas na avaliacao.</p>
                  )}
                </div>
              )}

              {/* Campo Visual */}
              {detail.heatmap && (
                <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                  <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-amber-300">
                    <Activity className="h-4 w-4" />
                    Campo Visual ({detail.heatmap.status})
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {detail.heatmap.completedAt
                      ? `Concluido em ${formatDateTime(detail.heatmap.completedAt)}`
                      : 'Sessao de mapa visual registrada.'}
                  </p>
                </div>
              )}

              {/* Medidas */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-cyan-300">
                  <Ruler className="h-4 w-4" />
                  Medidas ({detail.measurements.length})
                </p>
                {!detail.measurements.length ? (
                  <p className="mt-2 text-sm text-slate-500">Nenhuma medida registrada nesta sessao.</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {detail.measurements.map((m) => (
                      <div key={m.id} className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs tabular-nums">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400">
                          <span className="font-black text-white">
                            Versão {m.version} · {m.lensMode === 'bifocal' ? 'Bifocal' : 'Multifocal'}
                          </span>
                          <span>{formatDateTime(m.createdAt)}</span>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3 text-slate-200">
                          <span>DP: {formatMm(m.frontMeasurements.dp)}</span>
                          <span>DNP OD: {formatMm(m.frontMeasurements.dnpOD)}</span>
                          <span>DNP OE: {formatMm(m.frontMeasurements.dnpOE)}</span>
                          <span>Alt OD: {formatMm(m.frontMeasurements.altOD)}</span>
                          <span>Alt OE: {formatMm(m.frontMeasurements.altOE)}</span>
                          <span>Ponte: {formatMm(m.frontMeasurements.ponte)}</span>
                          <span>Vértice: {formatMm(m.profileMeasurements.vertexDistance)}</span>
                          <span>Pantoscópico: {formatMm(m.profileMeasurements.pantoscopicAngle, '°')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Politica rigida de imagens */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-slate-300">
                    {detail.publishedReport ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <CameraOff className="h-4 w-4 text-slate-500" />
                    )}
                    Fotos e relatorio publicado
                  </p>
                  {detail.publishedReport?.sharePath && (
                    <a
                      href={detail.publishedReport.sharePath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-300/10 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-300/20"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir relatorio publicado
                    </a>
                  )}
                </div>

                {!detail.publishedReport ? (
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Por privacidade e economia de dados, fotos nao publicadas ficam exclusivamente no equipamento da Torre.
                  </p>
                ) : detail.publishedReport.assets.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Relatorio publicado sem anexos visuais carregados.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {detail.publishedReport.assets.map((asset) => (
                      <figure key={asset.id} className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
                        <img src={asset.url} alt={asset.kind} className="h-48 w-full object-contain bg-black/30" />
                        <figcaption className="px-3 py-2 text-[11px] text-slate-400">
                          {asset.kind} · {formatDateTime(asset.capturedAt)}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
