'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePortalRequest } from './usePortalRequest'
import {
  Check,
  ChevronRight,
  Copy,
  Loader2,
  MessageCircle,
  Printer,
  Ruler,
  Search,
  Share2,
} from 'lucide-react'
import {
  getTowerPortalCustomerMeasurements,
  searchTowerPortalCustomers,
  type TowerPortalCustomerMeasurementsData,
  type TowerPortalCustomerSummary,
  type TowerPortalMeasurementItem,
} from '@/lib/actions/tower-portal.actions'
import { formatMeasurementsForClipboard } from '@/lib/tower/pre-attendance-contract'

type Props = {
  storeName: string
  initialCustomers: TowerPortalCustomerSummary[]
  initialCustomerId: number | null
}

function formatDateTime(value: string) {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed)
}

function formatMm(value: unknown, unit = 'mm') {
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) ? `${num.toFixed(1)} ${unit}` : '—'
}

export default function TowerCustomersMeasurementsTab({ storeName, initialCustomers, initialCustomerId }: Props) {
  const [query, setQuery] = useState('')
  const [customers, setCustomers] = useState<TowerPortalCustomerSummary[]>(initialCustomers)
  const [selectedData, setSelectedData] = useState<TowerPortalCustomerMeasurementsData | null>(null)
  const [printingMeasurement, setPrintingMeasurement] = useState<TowerPortalMeasurementItem | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { pending: searching, run: fetchCustomers } = usePortalRequest()
  const { pending: loadingCustomer, run: fetchCustomer, cancel: cancelCustomer } = usePortalRequest()
  const customerPanel = useRef<HTMLElement>(null)

  const loadCustomer = useCallback((customerId: number, fromSession = false) => {
    setMessage(null)
    setSelectedData(null)
    setPrintingMeasurement(null)
    void fetchCustomer(() => getTowerPortalCustomerMeasurements(customerId), result => {
      if (!result.success || !result.data) {
        setMessage(result.message)
        return
      }
      if (fromSession) {
        setQuery(result.data.customer.fullName)
        setCustomers([result.data.customer])
      }
      setSelectedData(result.data)
      setPrintingMeasurement(result.data.measurements[0] ?? null)
    }, () => setMessage('Não foi possível carregar as medidas. Tente novamente.'))
  }, [fetchCustomer])

  useEffect(() => {
    if (initialCustomerId) loadCustomer(initialCustomerId, true)
  }, [initialCustomerId, loadCustomer])

  function handleSearch(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    void fetchCustomers(() => searchTowerPortalCustomers(query), result => {
      if (!result.success || !result.data) {
        setMessage(result.message)
        return
      }
      cancelCustomer()
      setCustomers(result.data)
      setSelectedData(null)
      setPrintingMeasurement(null)
    }, () => setMessage('Não foi possível buscar clientes. Tente novamente.'))
  }

  async function copyMeasurements(measurement: TowerPortalMeasurementItem) {
    const text = formatMeasurementsForClipboard({
      customerName: selectedData?.customer.fullName,
      lensMode: measurement.lensMode,
      referenceMm: measurement.referenceMm,
      createdAt: measurement.createdAt,
      frontMeasurements: measurement.frontMeasurements,
      profileMeasurements: measurement.profileMeasurements,
      attentionCodes: measurement.attentionCodes,
    })
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(measurement.id)
      window.setTimeout(() => setCopiedId(null), 2000)
    } catch {
      setMessage('Não foi possível copiar. Verifique a permissão da área de transferência.')
    }
  }

  async function copyShareLink(sharePath: string) {
    const fullUrl = new URL(sharePath, window.location.origin).toString()
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopiedId(`share-${sharePath}`)
      window.setTimeout(() => setCopiedId(null), 2000)
    } catch {
      setMessage('Não foi possível copiar. Verifique a permissão da área de transferência.')
    }
  }

  function shareWhatsApp(sharePath: string) {
    const fullUrl = new URL(sharePath, window.location.origin).toString()
    const customerName = selectedData?.customer.fullName || 'cliente'
    const text = `Ola ${customerName}! Segue o link do seu relatorio tecnico da Torre (${storeName}):\n\n${fullUrl}`
    const phoneDigits = (selectedData?.customer.mobilePhone || '').replace(/\D/g, '')
    const base = phoneDigits ? `https://wa.me/55${phoneDigits}` : 'https://wa.me/'
    window.open(`${base}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  function printSheet(measurement: TowerPortalMeasurementItem) {
    setPrintingMeasurement(measurement)
    window.setTimeout(() => window.print(), 60)
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4 print:hidden">
        <form
          onSubmit={handleSearch}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <label className="min-w-0 flex-[1_1_14rem] text-sm font-medium text-slate-300">
            Buscar por nome ou telefone
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 focus-within:border-cyan-300/70">
              <Search className="h-4 w-4 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ex.: Maria Silva ou 11999998888"
                className="min-h-11 w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-slate-400"
              />
            </div>
          </label>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-300 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-200 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Buscar
          </button>
        </form>

        {message && (
          <div role="alert" className="rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm font-semibold text-amber-100">
            {message}
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.6fr)]">
          <section aria-label="Lista de clientes" aria-busy={searching} className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <h2 className="text-sm font-semibold text-white">Clientes</h2>
              <span role="status" className="text-xs tabular-nums text-slate-400">{searching ? 'Buscando…' : `${customers.length} encontrados`}</span>
            </div>
            {!customers.length ? (
              <div className="rounded-2xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center text-sm text-slate-500">
                Nenhum cliente encontrado.
              </div>
            ) : (
              <div className="max-h-[35rem] space-y-1 overflow-y-auto p-2">
                {customers.map((customer) => {
                  const selected = selectedData?.customer.id === customer.id
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => {
                        loadCustomer(customer.id)
                        if (window.matchMedia('(max-width: 1023px)').matches) customerPanel.current?.focus()
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${
                        selected
                          ? 'border-cyan-300/50 bg-cyan-300/[.07]'
                          : 'border-transparent hover:border-slate-700 hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-white">{customer.fullName}</p>
                        <p className="mt-0.5 text-xs tabular-nums text-slate-400">
                          {customer.mobilePhone || customer.phone || 'Sem telefone'}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section ref={customerPanel} tabIndex={-1} aria-label="Medidas do cliente" aria-busy={loadingCustomer} className="min-w-0 scroll-mt-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 sm:p-6">
            {loadingCustomer && (
              <div role="status" className="flex min-h-64 items-center justify-center gap-2 text-slate-300">
                <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                Carregando medidas…
              </div>
            )}

            {!loadingCustomer && !selectedData && (
              <div className="grid min-h-64 content-center justify-items-center gap-3 text-center text-sm text-slate-400">
                <Ruler className="h-6 w-6 text-cyan-200" aria-hidden="true" />
                Selecione um cliente para consultar o histórico de medidas.
              </div>
            )}

            {!loadingCustomer && selectedData && (
              <div className="space-y-6">
                <div className="border-b border-white/10 pb-4">
                  <p className="text-[11px] font-black uppercase tracking-[.16em] text-cyan-300">
                    Cliente #{selectedData.customer.id}
                  </p>
                  <h3 className="mt-1 text-xl font-black text-white">{selectedData.customer.fullName}</h3>
                  <p className="mt-1 text-xs tabular-nums text-slate-400">
                    {selectedData.customer.mobilePhone || selectedData.customer.phone || 'Sem celular'}
                  </p>
                </div>

                {selectedData.publishedReports.length > 0 && (
                  <div className="rounded-2xl border border-emerald-300/20 bg-emerald-300/[.05] p-4">
                    <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-emerald-200">
                      <Share2 className="h-4 w-4" />
                      Relatorios publicados ativos
                    </p>
                    <div className="mt-3 space-y-2">
                      {selectedData.publishedReports.map((report) => (
                        <div
                          key={report.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-xs"
                        >
                          <span className="text-slate-300">
                            Publicado em {report.publishedAt ? formatDateTime(report.publishedAt) : '—'}
                          </span>
                          {report.sharePath && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void copyShareLink(report.sharePath!)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 font-bold text-white hover:bg-white/5"
                              >
                                {copiedId === `share-${report.sharePath}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                Copiar link
                              </button>
                              <button
                                type="button"
                                onClick={() => shareWhatsApp(report.sharePath!)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-400 px-2.5 font-black text-emerald-950 hover:bg-emerald-300"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-cyan-300">
                    <Ruler className="h-4 w-4" />
                    Historico de medidas ({selectedData.measurements.length})
                  </p>

                  {!selectedData.measurements.length ? (
                    <p className="mt-3 text-sm text-slate-500">Nenhuma medida sincronizada para este cliente.</p>
                  ) : (
                    <div className="mt-3 space-y-4">
                      {selectedData.measurements.map((m) => (
                        <article
                          key={m.id}
                          className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 tabular-nums"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-black text-white">
                                {m.lensMode === 'bifocal' ? 'Bifocal' : 'Multifocal'} · Versao {m.version}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-400">
                                {formatDateTime(m.createdAt)} · Ref. {formatMm(m.referenceMm)}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void copyMeasurements(m)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-cyan-300 px-3 text-xs font-black text-slate-950 hover:bg-cyan-200"
                              >
                                {copiedId === m.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                {copiedId === m.id ? 'Copiado' : 'Copiar medidas'}
                              </button>
                              <button
                                type="button"
                                onClick={() => printSheet(m)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-bold text-white hover:bg-white/5"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                Imprimir ficha tecnica
                              </button>
                            </div>
                          </div>

                          <div className="mt-4 grid gap-2 text-xs sm:grid-cols-4">
                            <Metric label="DP" value={formatMm(m.frontMeasurements.dp)} />
                            <Metric label="DNP OD" value={formatMm(m.frontMeasurements.dnpOD)} />
                            <Metric label="DNP OE" value={formatMm(m.frontMeasurements.dnpOE)} />
                            <Metric label="Altura OD" value={formatMm(m.frontMeasurements.altOD)} />
                            <Metric label="Altura OE" value={formatMm(m.frontMeasurements.altOE)} />
                            <Metric label="Ponte" value={formatMm(m.frontMeasurements.ponte)} />
                            <Metric label="Aro Horizontal" value={formatMm(m.frontMeasurements.horizontal)} />
                            <Metric label="Aro Vertical" value={formatMm(m.frontMeasurements.vertical)} />
                            <Metric label="Diagonal" value={formatMm(m.frontMeasurements.diagonal)} />
                            {m.frontMeasurements.diamOD != null && <Metric label="Diametro OD" value={formatMm(m.frontMeasurements.diamOD)} />}
                            {m.frontMeasurements.diamOE != null && <Metric label="Diametro OE" value={formatMm(m.frontMeasurements.diamOE)} />}
                            <Metric label="Palpebra OD" value={formatMm(m.frontMeasurements.palpebraOD)} />
                            <Metric label="Palpebra OE" value={formatMm(m.frontMeasurements.palpebraOE)} />
                            <Metric label="Dist. Vertice" value={formatMm(m.profileMeasurements.vertexDistance)} />
                            <Metric
                              label="Ang. Pantoscopico"
                              value={formatMm(m.profileMeasurements.pantoscopicAngle, '°')}
                            />
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Folha limpa para impressao da ficha tecnica */}
      {selectedData && printingMeasurement && (
        <div className="hidden print:block print:bg-white print:p-6 print:text-slate-900">
          <h1 className="text-xl font-black">Ficha Tecnica de Medidas — {storeName}</h1>
          <p className="mt-1 text-sm">
            Cliente: <strong>{selectedData.customer.fullName}</strong> ·{' '}
            {selectedData.customer.mobilePhone || selectedData.customer.phone || 'Sem telefone'}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Data: {formatDateTime(printingMeasurement.createdAt)} · Modo:{' '}
            {printingMeasurement.lensMode === 'bifocal' ? 'Bifocal' : 'Multifocal'} · Referencia:{' '}
            {formatMm(printingMeasurement.referenceMm)}
          </p>
          <hr className="my-4 border-slate-300" />
          <div className="grid grid-cols-3 gap-3 text-sm tabular-nums">
            <p><strong>DP:</strong> {formatMm(printingMeasurement.frontMeasurements.dp)}</p>
            <p><strong>DNP OD:</strong> {formatMm(printingMeasurement.frontMeasurements.dnpOD)}</p>
            <p><strong>DNP OE:</strong> {formatMm(printingMeasurement.frontMeasurements.dnpOE)}</p>
            <p><strong>Altura OD:</strong> {formatMm(printingMeasurement.frontMeasurements.altOD)}</p>
            <p><strong>Altura OE:</strong> {formatMm(printingMeasurement.frontMeasurements.altOE)}</p>
            <p><strong>Ponte:</strong> {formatMm(printingMeasurement.frontMeasurements.ponte)}</p>
            <p><strong>Horizontal:</strong> {formatMm(printingMeasurement.frontMeasurements.horizontal)}</p>
            <p><strong>Vertical:</strong> {formatMm(printingMeasurement.frontMeasurements.vertical)}</p>
            <p><strong>Diagonal:</strong> {formatMm(printingMeasurement.frontMeasurements.diagonal)}</p>
            {printingMeasurement.frontMeasurements.diamOD != null && <p><strong>Diametro OD:</strong> {formatMm(printingMeasurement.frontMeasurements.diamOD)}</p>}
            {printingMeasurement.frontMeasurements.diamOE != null && <p><strong>Diametro OE:</strong> {formatMm(printingMeasurement.frontMeasurements.diamOE)}</p>}
            <p><strong>Palpebra OD:</strong> {formatMm(printingMeasurement.frontMeasurements.palpebraOD)}</p>
            <p><strong>Palpebra OE:</strong> {formatMm(printingMeasurement.frontMeasurements.palpebraOE)}</p>
            <p><strong>Dist. Vertice:</strong> {formatMm(printingMeasurement.profileMeasurements.vertexDistance)}</p>
            <p>
              <strong>Ang. Pantoscopico:</strong>{' '}
              {formatMm(printingMeasurement.profileMeasurements.pantoscopicAngle, '°')}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-slate-900 px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-0.5 font-bold text-white">{value}</p>
    </div>
  )
}
