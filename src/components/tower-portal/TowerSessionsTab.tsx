'use client'

import { useState, useTransition } from 'react'
import {
  Activity,
  CameraOff,
  CheckCircle2,
  Eye,
  ExternalLink,
  FileText,
  Filter,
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
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  active: { label: 'Em andamento', className: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200' },
  completed: { label: 'Concluido', className: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' },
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

export default function TowerSessionsTab({ initialSessions }: Props) {
  const [sessions, setSessions] = useState<TowerPortalSessionListItem[]>(initialSessions)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialSessions[0]?.id ?? null)
  const [detail, setDetail] = useState<TowerPortalSessionDetail | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [filtering, startFiltering] = useTransition()
  const [loadingDetail, startLoadingDetail] = useTransition()

  function runFilter(event?: React.FormEvent) {
    event?.preventDefault()
    setMessage(null)
    startFiltering(async () => {
      const result = await listTowerPortalSessions({ query, status, dateFrom, dateTo })
      if (!result.success || !result.data) {
        setMessage(result.message)
        return
      }
      setSessions(result.data)
      if (result.data.length > 0 && !result.data.some((item) => item.id === selectedId)) {
        setSelectedId(result.data[0].id)
        setDetail(null)
      }
    })
  }

  function selectSession(sessionId: string) {
    setSelectedId(sessionId)
    setMessage(null)
    startLoadingDetail(async () => {
      const result = await getTowerPortalSessionDetail(sessionId)
      if (!result.success || !result.data) {
        setMessage(result.message)
        return
      }
      setDetail(result.data)
    })
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={runFilter}
        className="grid gap-3 rounded-2xl border border-white/10 bg-slate-900/80 p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_0.9fr_0.8fr_0.8fr_auto]"
      >
        <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">
          Buscar cliente ou telefone
          <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950 px-3">
            <Search className="h-4 w-4 text-slate-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nome, celular ou UUID"
              className="h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
            />
          </div>
        </label>

        <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="mt-1.5 h-10 w-full rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none"
          >
            <option value="">Todos</option>
            <option value="active">Em andamento</option>
            <option value="completed">Concluido</option>
            <option value="discarded">Descartado</option>
            <option value="expired">Expirado</option>
          </select>
        </label>

        <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">
          De
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => setDateFrom(event.target.value)}
            className="mt-1.5 h-10 w-full rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none"
          />
        </label>

        <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">
          Ate
          <input
            type="date"
            value={dateTo}
            onChange={(event) => setDateTo(event.target.value)}
            className="mt-1.5 h-10 w-full rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none"
          />
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={filtering}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-xs font-black uppercase tracking-wide text-slate-950 transition hover:bg-cyan-200 disabled:opacity-50"
          >
            {filtering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Filter className="h-4 w-4" />}
            Filtrar
          </button>
        </div>
      </form>

      {message && (
        <div className="rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm font-bold text-amber-100">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black uppercase tracking-[.16em] text-slate-400">
              Sessoes sincronizadas ({sessions.length})
            </h2>
          </div>

          {!sessions.length ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center text-sm text-slate-500">
              Nenhum atendimento encontrado para os filtros informados.
            </div>
          ) : (
            <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1">
              {sessions.map((session) => {
                const statusInfo = STATUS_META[session.status] || STATUS_META.active
                const isSelected = selectedId === session.id
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => selectSession(session.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? 'border-cyan-300/50 bg-cyan-300/[.07]'
                        : 'border-white/10 bg-slate-900/75 hover:border-white/20 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-white">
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

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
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

        <section className="rounded-3xl border border-white/10 bg-slate-900/75 p-5 sm:p-7">
          {!selectedId && (
            <div className="grid min-h-[340px] place-items-center text-center text-sm text-slate-500">
              Selecione um atendimento a esquerda para consultar grau, medidas e relatorios.
            </div>
          )}

          {selectedId && loadingDetail && (
            <div className="grid min-h-[340px] place-items-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}

          {selectedId && !loadingDetail && (!detail || detail.id !== selectedId) && (
            <div className="grid min-h-[260px] place-items-center gap-3 text-center">
              <p className="text-sm text-slate-400">Clique em abrir detalhes para carregar este atendimento.</p>
              <button
                type="button"
                onClick={() => selectSession(selectedId)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 text-xs font-black text-cyan-200 hover:bg-cyan-300/20"
              >
                <Eye className="h-4 w-4" />
                Carregar detalhes da sessao
              </button>
            </div>
          )}

          {detail && detail.id === selectedId && !loadingDetail && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[.16em] text-cyan-300">
                    Sessao {detail.id.slice(0, 8)}
                  </p>
                  <h3 className="mt-1 text-xl font-black text-white">
                    {detail.customer?.fullName || 'Cliente nao vinculado'}
                  </h3>
                  <p className="mt-1 text-xs tabular-nums text-slate-400">
                    Inicio: {formatDateTime(detail.startedAt)}
                    {detail.completedAt ? ` · Fim: ${formatDateTime(detail.completedAt)}` : ''}
                    {detail.customer?.mobilePhone ? ` · Celular: ${detail.customer.mobilePhone}` : ''}
                  </p>
                </div>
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
                      <p className="text-[10px] font-black uppercase text-slate-400">Adicao</p>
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
              {detail.evaluation && (
                <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                  <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    Avaliacao e indicacoes ({detail.evaluation.recommendedLensName || 'Em andamento'})
                  </p>
                  {detail.evaluation.recommendedItems.length > 0 ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {detail.evaluation.recommendedItems.slice(0, 4).map((item, idx) => {
                        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
                        return (
                          <div key={idx} className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs">
                            <p className="font-black text-white">
                              {String(row.familyName || row.lensName || `Opcao ${idx + 1}`)}
                            </p>
                            {Boolean(row.offerLabel || row.treatmentName) && (
                              <p className="mt-1 text-slate-400">
                                {[row.offerLabel, row.treatmentName].filter(Boolean).map(String).join(' · ')}
                              </p>
                            )}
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
                            Versao {m.version} · {m.lensMode === 'bifocal' ? 'Bifocal' : 'Multifocal'}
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
                          <span>Vertice: {formatMm(m.profileMeasurements.vertexDistance)}</span>
                          <span>Pantoscopico: {formatMm(m.profileMeasurements.pantoscopicAngle, '°')}</span>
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
