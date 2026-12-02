'use client'

import { useState, useTransition } from 'react'
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Lock,
  Plus,
  Search,
  Send,
  UserPlus,
  X,
} from 'lucide-react'
import {
  cancelTowerPreAttendance,
  createTowerPreAttendance,
  listTowerPreAttendances,
  quickCreateTowerPortalCustomer,
  searchTowerPortalCustomers,
  updateTowerPreAttendance,
  type TowerPortalCustomerSummary,
  type TowerPreAttendanceItem,
} from '@/lib/actions/tower-portal.actions'
import type { TowerPrescriptionFormInput } from '@/lib/tower/pre-attendance-contract'

type Props = {
  initialQueue: TowerPreAttendanceItem[]
  initialCustomers: TowerPortalCustomerSummary[]
  onQueueCountChange?: (queuedCount: number) => void
}

type PrescriptionDraftState = {
  odSphere: string
  odCylinder: string
  odAxis: string
  oeSphere: string
  oeCylinder: string
  oeAxis: string
  addition: string
}

const EMPTY_PRESCRIPTION: PrescriptionDraftState = {
  odSphere: '',
  odCylinder: '',
  odAxis: '',
  oeSphere: '',
  oeCylinder: '',
  oeAxis: '',
  addition: '',
}

function toDraftState(snapshot: TowerPreAttendanceItem['prescriptionSnapshot']): PrescriptionDraftState {
  if (!snapshot) return { ...EMPTY_PRESCRIPTION }
  return {
    odSphere: snapshot.od?.sphere !== null && snapshot.od?.sphere !== undefined ? String(snapshot.od.sphere) : '',
    odCylinder: snapshot.od?.cylinder !== null && snapshot.od?.cylinder !== undefined ? String(snapshot.od.cylinder) : '',
    odAxis: snapshot.od?.axis !== null && snapshot.od?.axis !== undefined ? String(snapshot.od.axis) : '',
    oeSphere: snapshot.oe?.sphere !== null && snapshot.oe?.sphere !== undefined ? String(snapshot.oe.sphere) : '',
    oeCylinder: snapshot.oe?.cylinder !== null && snapshot.oe?.cylinder !== undefined ? String(snapshot.oe.cylinder) : '',
    oeAxis: snapshot.oe?.axis !== null && snapshot.oe?.axis !== undefined ? String(snapshot.oe.axis) : '',
    addition: snapshot.addition !== null && snapshot.addition !== undefined ? String(snapshot.addition) : '',
  }
}

function toPrescriptionInput(draft: PrescriptionDraftState): TowerPrescriptionFormInput {
  return {
    od: { sphere: draft.odSphere, cylinder: draft.odCylinder, axis: draft.odAxis },
    oe: { sphere: draft.oeSphere, cylinder: draft.oeCylinder, axis: draft.oeAxis },
    addition: draft.addition,
  }
}

function formatDateTime(value: string | null) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed)
}

function formatDegree(value: number | null | undefined) {
  if (value === null || value === undefined) return '—'
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}`
}

export default function TowerPreAttendanceTab({ initialQueue, initialCustomers, onQueueCountChange }: Props) {
  const [queue, setQueue] = useState<TowerPreAttendanceItem[]>(initialQueue)
  const [customers, setCustomers] = useState<TowerPortalCustomerSummary[]>(initialCustomers)
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<TowerPortalCustomerSummary | null>(null)

  const [showQuickCreate, setShowQuickCreate] = useState(false)
  const [quickName, setQuickName] = useState('')
  const [quickPhone, setQuickPhone] = useState('')

  const [prescription, setPrescription] = useState<PrescriptionDraftState>({ ...EMPTY_PRESCRIPTION })
  const [notes, setNotes] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [searching, startSearching] = useTransition()
  const [creatingCustomer, startCreatingCustomer] = useTransition()
  const [submitting, startSubmitting] = useTransition()
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  function syncQueue(nextQueue: TowerPreAttendanceItem[]) {
    setQueue(nextQueue)
    onQueueCountChange?.(nextQueue.filter((item) => item.status === 'queued').length)
  }

  async function refreshQueue() {
    const result = await listTowerPreAttendances()
    if (result.success && result.data) {
      syncQueue(result.data)
    }
  }

  function handleCustomerSearch(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    startSearching(async () => {
      const result = await searchTowerPortalCustomers(customerSearch)
      if (!result.success || !result.data) {
        setMessage({ type: 'err', text: result.message })
        return
      }
      setCustomers(result.data)
    })
  }

  function handleQuickCreate(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    startCreatingCustomer(async () => {
      const result = await quickCreateTowerPortalCustomer({
        fullName: quickName,
        mobilePhone: quickPhone,
      })
      if (!result.success || !result.data) {
        setMessage({ type: 'err', text: result.message })
        return
      }
      setCustomers((prev) => [result.data!, ...prev])
      setSelectedCustomer(result.data)
      setQuickName('')
      setQuickPhone('')
      setShowQuickCreate(false)
      setMessage({ type: 'ok', text: result.message })
    })
  }

  function startEditing(item: TowerPreAttendanceItem) {
    if (item.status !== 'queued') return
    setEditingId(item.id)
    setSelectedCustomer({
      id: item.customerId,
      fullName: item.customerName,
      mobilePhone: item.customerPhone,
      phone: null,
      createdAt: item.createdAt,
    })
    setPrescription(toDraftState(item.prescriptionSnapshot))
    setNotes(item.notes || '')
    setMessage(null)
  }

  function resetForm() {
    setEditingId(null)
    setPrescription({ ...EMPTY_PRESCRIPTION })
    setNotes('')
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    if (!editingId && !selectedCustomer) {
      setMessage({ type: 'err', text: 'Selecione ou cadastre um cliente antes de enviar para a Torre.' })
      return
    }

    startSubmitting(async () => {
      if (editingId) {
        const result = await updateTowerPreAttendance({
          id: editingId,
          prescription: toPrescriptionInput(prescription),
          notes,
        })
        if (!result.success) {
          setMessage({ type: 'err', text: result.message })
          await refreshQueue()
          return
        }
        await refreshQueue()
        resetForm()
        setMessage({ type: 'ok', text: result.message })
        return
      }

      const result = await createTowerPreAttendance({
        customerId: selectedCustomer!.id,
        prescription: toPrescriptionInput(prescription),
        notes,
      })
      if (!result.success || !result.data) {
        setMessage({ type: 'err', text: result.message })
        return
      }
      syncQueue([result.data, ...queue])
      resetForm()
      setSelectedCustomer(null)
      setMessage({ type: 'ok', text: result.message })
    })
  }

  async function handleCancel(id: string) {
    setBusyItemId(id)
    setMessage(null)
    try {
      const result = await cancelTowerPreAttendance(id)
      setMessage({ type: result.success ? 'ok' : 'err', text: result.message })
      await refreshQueue()
      if (editingId === id) resetForm()
    } finally {
      setBusyItemId(null)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="space-y-5 rounded-3xl border border-white/10 bg-slate-900/75 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[.16em] text-cyan-300">
              {editingId ? 'Editando pre-atendimento na fila' : 'Novo envio PC -> Tablet'}
            </p>
            <h2 className="mt-1 text-lg font-black text-white">
              {editingId ? 'Atualizar grau ou observacao' : 'Enviar pre-atendimento para a Torre'}
            </h2>
          </div>
          {!editingId && (
            <button
              type="button"
              onClick={() => setShowQuickCreate((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-3 text-xs font-black text-cyan-200 hover:bg-cyan-300/20"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {showQuickCreate ? 'Fechar cadastro' : 'Cadastro rapido'}
            </button>
          )}
        </div>

        {message && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-bold ${
              message.type === 'ok'
                ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
                : 'border-amber-300/25 bg-amber-300/10 text-amber-100'
            }`}
          >
            {message.text}
          </div>
        )}

        {showQuickCreate && !editingId && (
          <form onSubmit={handleQuickCreate} className="space-y-3 rounded-2xl border border-cyan-300/20 bg-slate-950/70 p-4">
            <p className="text-xs font-black uppercase tracking-[.14em] text-cyan-200">Cadastrar novo cliente</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-bold uppercase text-slate-400">
                Nome completo *
                <input
                  value={quickName}
                  onChange={(event) => setQuickName(event.target.value)}
                  required
                  minLength={3}
                  placeholder="Ex.: Joao Carlos Pereira"
                  className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none"
                />
              </label>
              <label className="block text-[11px] font-bold uppercase text-slate-400">
                Celular com DDD *
                <input
                  value={quickPhone}
                  onChange={(event) => setQuickPhone(event.target.value)}
                  required
                  minLength={8}
                  placeholder="(11) 99999-8888"
                  className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={creatingCustomer}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-cyan-300 px-4 text-xs font-black text-slate-950 hover:bg-cyan-200 disabled:opacity-50"
            >
              {creatingCustomer ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Salvar e selecionar cliente
            </button>
          </form>
        )}

        {!editingId && (
          <div className="space-y-2.5">
            <form onSubmit={handleCustomerSearch} className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-slate-950 px-3">
                <Search className="h-4 w-4 text-slate-500" />
                <input
                  value={customerSearch}
                  onChange={(event) => setCustomerSearch(event.target.value)}
                  placeholder="Buscar cliente por nome ou celular..."
                  className="h-10 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="h-10 rounded-xl border border-white/10 px-4 text-xs font-black text-white hover:bg-white/5 disabled:opacity-50"
              >
                {searching ? 'Buscando...' : 'Buscar'}
              </button>
            </form>

            {selectedCustomer ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300/30 bg-emerald-300/10 px-4 py-2.5 text-sm">
                <div>
                  <p className="font-black text-emerald-100">{selectedCustomer.fullName}</p>
                  <p className="text-xs tabular-nums text-emerald-200/80">
                    {selectedCustomer.mobilePhone || selectedCustomer.phone || 'Sem celular'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="rounded-lg border border-white/10 p-1.5 text-emerald-100 hover:bg-white/10"
                  title="Trocar cliente"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 p-2">
                {customers.map((customer) => (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => setSelectedCustomer(customer)}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-white/5"
                  >
                    <span className="font-bold text-white">{customer.fullName}</span>
                    <span className="tabular-nums text-slate-400">{customer.mobilePhone || customer.phone || '—'}</span>
                  </button>
                ))}
                {!customers.length && (
                  <p className="p-3 text-center text-xs text-slate-500">
                    Nenhum cliente listado. Use a busca ou clique em Cadastro rapido.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
            <p className="text-xs font-black uppercase tracking-[.14em] text-slate-300">
              Grau (opcional)
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="OD Esferico" value={prescription.odSphere} placeholder="-2.00" onChange={(v) => setPrescription((p) => ({ ...p, odSphere: v }))} />
              <Field label="OD Cilindrico" value={prescription.odCylinder} placeholder="-0.50" onChange={(v) => setPrescription((p) => ({ ...p, odCylinder: v }))} />
              <Field label="OD Eixo" value={prescription.odAxis} placeholder="90" onChange={(v) => setPrescription((p) => ({ ...p, odAxis: v }))} />
              <Field label="OE Esferico" value={prescription.oeSphere} placeholder="-1.75" onChange={(v) => setPrescription((p) => ({ ...p, oeSphere: v }))} />
              <Field label="OE Cilindrico" value={prescription.oeCylinder} placeholder="-0.25" onChange={(v) => setPrescription((p) => ({ ...p, oeCylinder: v }))} />
              <Field label="OE Eixo" value={prescription.oeAxis} placeholder="80" onChange={(v) => setPrescription((p) => ({ ...p, oeAxis: v }))} />
            </div>
            <div className="mt-3 max-w-[180px]">
              <Field label="Adicao" value={prescription.addition} placeholder="+2.00" onChange={(v) => setPrescription((p) => ({ ...p, addition: v }))} />
            </div>
          </div>

          <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">
            Observacao para o consultor (opcional)
            <textarea
              rows={2}
              maxLength={600}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ex.: Cliente prefere armacao leve, usa computador 8h/dia."
              className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-cyan-300 px-5 text-sm font-black text-slate-950 hover:bg-cyan-200 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {editingId ? 'Salvar alteracoes na fila' : 'Enviar para a Torre'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="h-11 rounded-xl border border-white/15 px-4 text-xs font-bold text-slate-300 hover:bg-white/5"
              >
                Cancelar edicao
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/75 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-black uppercase tracking-[.16em] text-slate-400">
            Pre-atendimentos enviados ({queue.length})
          </h2>
        </div>

        {!queue.length ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">
            Nenhum pre-atendimento enviado ainda.
          </div>
        ) : (
          <div className="max-h-[720px] space-y-3 overflow-y-auto pr-1">
            {queue.map((item) => {
              const isQueued = item.status === 'queued'
              const isDownloaded = item.status === 'downloaded'
              const busy = busyItemId === item.id
              return (
                <article key={item.id} className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white">{item.customerName}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-slate-400">
                        {item.customerPhone || 'Sem celular'} · Enviado em {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${
                        isQueued
                          ? 'border-amber-300/30 bg-amber-300/10 text-amber-200'
                          : isDownloaded
                            ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200'
                            : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
                      }`}
                    >
                      {isDownloaded ? <Lock className="h-3 w-3" /> : isQueued ? <CheckCircle2 className="h-3 w-3" /> : null}
                      {isQueued ? 'Na fila' : isDownloaded ? 'Baixado pela Torre' : 'Cancelado'}
                    </span>
                  </div>

                  {item.prescriptionSnapshot && (
                    <p className="mt-2.5 text-xs tabular-nums text-cyan-200">
                      OD {formatDegree(item.prescriptionSnapshot.od?.sphere)} /{' '}
                      {formatDegree(item.prescriptionSnapshot.od?.cylinder)} · OE{' '}
                      {formatDegree(item.prescriptionSnapshot.oe?.sphere)} /{' '}
                      {formatDegree(item.prescriptionSnapshot.oe?.cylinder)}
                      {item.prescriptionSnapshot.addition !== null
                        ? ` · Add ${formatDegree(item.prescriptionSnapshot.addition)}`
                        : ''}
                    </p>
                  )}

                  {item.notes && <p className="mt-2 text-xs text-slate-300">{item.notes}</p>}

                  {isDownloaded && (
                    <p className="mt-2.5 text-[11px] text-slate-500">
                      Baixado em {formatDateTime(item.downloadedAt)} · Registro somente leitura no PC.
                    </p>
                  )}

                  {isQueued && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startEditing(item)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-bold text-white hover:bg-white/5 disabled:opacity-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCancel(item.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-400/25 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                        Cancelar
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function Field({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string
  value: string
  placeholder: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
      {label}
      <input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-9 w-full rounded-xl border border-white/10 bg-slate-900 px-3 text-sm tabular-nums text-white outline-none focus:border-cyan-300/50"
      />
    </label>
  )
}
