'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  History,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import EmployeeAuthModal from '@/components/modals/EmployeeAuthModal'
import {
  getDailyClosingHtmlPreviewAction,
  getDailyClosingWorkspaceState,
  prepareDailyClosingPreview,
  reconcileDailyClosingEmailAction,
  saveDailyClosingRecipientAction,
  saveDailyClosingRevisionAction,
  searchSavedDailyClosing,
  sendDailyClosingEmailAction,
} from '@/lib/actions/daily-closing.actions'
import { normalizeSingleRecipientEmail } from '@/lib/daily-closing/email-validation'
import type {
  CashboxLinkBucket,
  CashboxMovementCandidate,
  DailyClosingEmailAttemptDto,
  DailyClosingPreviewResult,
  DailyClosingRecipientDto,
  DailyClosingRecipientHistoryDto,
  DailyClosingRevisionDto,
  DailyClosingSummary,
  LostSaleInput,
  ManualClosingFields,
  MetricValue,
  RevisionDiffItem,
} from '@/lib/daily-closing/types'

type Props = {
  storeId: number
  storeName: string
  initialTodayDate: string
  emailSendingAvailable: boolean
  emailUnavailableReason: string | null
}

type PendingPinIntent =
  | { kind: 'access' }
  | { kind: 'save'; closingDate: string; previewId: string }
  | { kind: 'recipient'; email: string; expectedRevision: number }
  | {
      kind: 'send'
      closingDate: string
      revisionId: number
      recipientRevision: number
      attemptKey: string
    }

const DEFAULT_MANUAL_FIELDS: ManualClosingFields = {
  withdrawalsCents: null,
  withdrawalsNotes: '',
  smallExpensesCents: null,
  smallExpensesNotes: '',
  cashDepositCents: null,
  checkDepositCents: null,
  depositResponsible: '',
  cashRemainingCents: null,
  lunchResponsible: '',
  warrantyRequests: '',
  relevantNotes: '',
  lostSales: [],
}

function formatCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'Indisponível'
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return ''
  return (cents / 100).toFixed(2)
}

function inputToCents(raw: string): number | null {
  const cleaned = raw.replace(',', '.').trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num < 0) return null
  return Math.round(num * 100)
}

function formatDateBr(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

function formatDateTimeSp(iso: string | null | undefined): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

function MetricStateBadge({ metric }: { metric: MetricValue }) {
  if (metric.state === 'unavailable') {
    return (
      <span className="inline-flex items-center rounded-md bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
        Indisponível
      </span>
    )
  }
  if (metric.state === 'partial_subtotal') {
    return (
      <span className="inline-flex items-center rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
        Subtotal parcial
      </span>
    )
  }
  if (metric.state === 'zero_net_ops') {
    return (
      <span className="inline-flex items-center rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
        Saldo líquido R$ 0,00 ({metric.count} ops)
      </span>
    )
  }
  if (metric.state === 'zero_no_ops') {
    return (
      <span className="inline-flex items-center rounded-md bg-slate-700/60 border border-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
        Sem movimentação
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
      Cobertura completa
    </span>
  )
}

export default function FechamentoDiarioInterface({
  storeId,
  storeName,
  initialTodayDate,
  emailSendingAvailable,
  emailUnavailableReason,
}: Props) {
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [authorizedEmployee, setAuthorizedEmployee] = useState<{ id: number; full_name: string } | null>(null)
  const [pinModalOpen, setPinModalOpen] = useState(true)
  const [pinIntent, setPinIntent] = useState<PendingPinIntent>({ kind: 'access' })

  const [selectedDate, setSelectedDate] = useState(initialTodayDate)
  const [recentClosings, setRecentClosings] = useState<
    Array<{ closing_date: string; current_revision: number; updated_at: string }>
  >([])
  const [recipient, setRecipient] = useState<DailyClosingRecipientDto | null>(null)
  const [recipientHistory, setRecipientHistory] = useState<DailyClosingRecipientHistoryDto[]>([])
  const [recipientInput, setRecipientInput] = useState('')
  const [recipientMsg, setRecipientMsg] = useState<string | null>(null)

  // Consultation (read-only saved snapshot) vs Preview (live calculation)
  const [savedRevision, setSavedRevision] = useState<DailyClosingRevisionDto | null>(null)
  const [revisionHistory, setRevisionHistory] = useState<DailyClosingRevisionDto[]>([])
  const [revisionDiffs, setRevisionDiffs] = useState<
    Array<{ revisionNumber: number; diffs: RevisionDiffItem[] }>
  >([])
  const [emailAttempts, setEmailAttempts] = useState<DailyClosingEmailAttemptDto[]>([])
  const [liveRecalculation, setLiveRecalculation] = useState<DailyClosingSummary | null>(null)
  const [diffFromLive, setDiffFromLive] = useState<RevisionDiffItem[]>([])
  const [preview, setPreview] = useState<DailyClosingPreviewResult | null>(null)
  const [viewMode, setViewMode] = useState<'saved' | 'preview'>('preview')

  // Editable manual fields & cashbox links for preview/confirmation
  const [manualFields, setManualFields] = useState<ManualClosingFields>(DEFAULT_MANUAL_FIELDS)
  const [editingAmount, setEditingAmount] = useState<{ field: string; value: string } | null>(null)
  const [linkSelections, setLinkSelections] = useState<
    Record<number, { bucket: CashboxLinkBucket; declaredPurpose: string; justification: string }>
  >({})
  const [availableMovements, setAvailableMovements] = useState<CashboxMovementCandidate[]>([])

  // Lost sale draft inputs
  const [newLostDesc, setNewLostDesc] = useState('')
  const [newLostCustomer, setNewLostCustomer] = useState('')
  const [newLostAttendant, setNewLostAttendant] = useState('')
  const [newLostValue, setNewLostValue] = useState('')
  const [newLostNotes, setNewLostNotes] = useState('')

  // HTML preview modal
  const [htmlPreview, setHtmlPreview] = useState<{ subject: string; html: string } | null>(null)

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null)
  const [isPending, startTransition] = useTransition()

  const buildSelectedLinksPayload = () =>
    Object.entries(linkSelections).map(([movIdStr, info]) => ({
      link_bucket: info.bucket,
      caixa_movimentacao_id: Number(movIdStr),
      declared_purpose: info.declaredPurpose || null,
      operator_justification: info.justification || null,
    }))

  const hydrateFromSaved = (rev: DailyClosingRevisionDto) => {
    setManualFields(rev.manualFields)
    const nextLinks: typeof linkSelections = {}
    for (const bucket of rev.cashboxComparison.buckets) {
      for (const lk of bucket.links) {
        nextLinks[lk.caixa_movimentacao_id] = {
          bucket: lk.link_bucket,
          declaredPurpose: lk.declared_purpose || '',
          justification: lk.operator_justification || '',
        }
      }
    }
    setLinkSelections(nextLinks)
  }

  const loadWorkspaceAndDate = async (token: string, dateToLoad: string) => {
    const ws = await getDailyClosingWorkspaceState(storeId, token)
    if (!ws.success) {
      setFeedback({ type: 'err', text: ws.message })
      return
    }
    setAuthorizedEmployee(ws.data.authorizedEmployee)
    setRecipient(ws.data.recipient)
    setRecipientInput(ws.data.recipient?.recipient_email || '')
    setRecipientHistory(ws.data.recipientHistory)
    setRecentClosings(ws.data.recentClosings)

    const saved = await searchSavedDailyClosing(storeId, dateToLoad, token)
    if (saved.success) {
      setSavedRevision(saved.data.currentRevision)
      setRevisionHistory(saved.data.revisions)
      setRevisionDiffs(saved.data.diffsWithPrevious)
      setEmailAttempts(saved.data.attempts)
      setLiveRecalculation(saved.data.liveRecalculation || null)
      setDiffFromLive(saved.data.diffFromLive || [])
      if (saved.data.currentRevision) {
        hydrateFromSaved(saved.data.currentRevision)
        setViewMode('saved')
      } else {
        setManualFields(DEFAULT_MANUAL_FIELDS)
        setLinkSelections({})
        setViewMode('preview')
      }
    }
  }

  const handlePinSuccess = (emp: { id: number; full_name: string; authorization_token?: string }) => {
    const token = emp.authorization_token || ''
    setPinModalOpen(false)

    if (!token) {
      setFeedback({ type: 'err', text: 'Token de autorização não recebido.' })
      return
    }

    if (pinIntent.kind === 'access') {
      setAccessToken(token)
      setAuthorizedEmployee({ id: emp.id, full_name: emp.full_name })
      startTransition(async () => {
        await loadWorkspaceAndDate(token, selectedDate)
      })
      return
    }

    if (pinIntent.kind === 'save') {
      const targetPreview = preview
      if (!targetPreview || targetPreview.previewId !== pinIntent.previewId) {
        setFeedback({ type: 'err', text: 'Prévia desatualizada. Gere uma nova prévia antes de confirmar.' })
        return
      }
      startTransition(async () => {
        const res = await saveDailyClosingRevisionAction({
          storeId,
          closingDate: targetPreview.closingDate,
          previewId: targetPreview.previewId,
          previewHash: targetPreview.previewHash,
          baseRevisionNumber: targetPreview.baseRevisionNumber,
          manualFields: targetPreview.manualFields,
          cashboxLinks: buildSelectedLinksPayload(),
          authToken: token,
        })
        if (!res.success) {
          if (res.code === 'PREVIEW_BASE_CHANGED') {
            if (res.freshPreview) {
              setPreview(res.freshPreview)
              setAvailableMovements(res.freshPreview.availableMovements)
              setViewMode('preview')
            } else {
              setPreview(null)
            }
            setFeedback({
              type: 'warn',
              text: res.message,
            })
          } else {
            setFeedback({ type: 'err', text: res.message })
          }
          return
        }
        setFeedback({ type: 'ok', text: res.message })
        setPreview(null)
        if (accessToken) {
          await loadWorkspaceAndDate(accessToken, targetPreview.closingDate)
        }
      })
      return
    }

    if (pinIntent.kind === 'recipient') {
      startTransition(async () => {
        const res = await saveDailyClosingRecipientAction({
          storeId,
          email: pinIntent.email,
          expectedRevision: pinIntent.expectedRevision,
          authToken: token,
        })
        if (!res.success) {
          setRecipientMsg(res.message)
          return
        }
        setRecipient(res.data)
        setRecipientInput(res.data.recipient_email)
        setRecipientMsg('Destinatário salvo com sucesso.')
        if (accessToken) {
          const ws = await getDailyClosingWorkspaceState(storeId, accessToken)
          if (ws.success) setRecipientHistory(ws.data.recipientHistory)
        }
      })
      return
    }

    if (pinIntent.kind === 'send') {
      startTransition(async () => {
        const res = await sendDailyClosingEmailAction({
          storeId,
          closingDate: pinIntent.closingDate,
          revisionId: pinIntent.revisionId,
          attemptKey: pinIntent.attemptKey,
          authToken: token,
        })
        setFeedback({
          type: res.success ? 'ok' : res.unavailable ? 'warn' : 'err',
          text: res.message,
        })
        if (accessToken) {
          const saved = await searchSavedDailyClosing(storeId, pinIntent.closingDate, accessToken)
          if (saved.success) setEmailAttempts(saved.data.attempts)
        }
      })
    }
  }

  const handleConsultSavedDate = () => {
    if (!accessToken) {
      setPinIntent({ kind: 'access' })
      setPinModalOpen(true)
      return
    }
    setFeedback(null)
    setPreview(null)
    startTransition(async () => {
      await loadWorkspaceAndDate(accessToken, selectedDate)
    })
  }

  const handlePreparePreview = () => {
    if (!accessToken) {
      setPinIntent({ kind: 'access' })
      setPinModalOpen(true)
      return
    }
    setFeedback(null)
    startTransition(async () => {
      const res = await prepareDailyClosingPreview({
        storeId,
        closingDate: selectedDate,
        manualFields,
        cashboxLinks: buildSelectedLinksPayload(),
        authToken: accessToken,
      })
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message })
        return
      }
      setPreview(res.data)
      setAvailableMovements(res.data.availableMovements)
      setViewMode('preview')
      setFeedback({
        type: 'ok',
        text: `Prévia calculada para ${formatDateBr(selectedDate)}. Confira os números e divergências antes de confirmar com PIN.`,
      })
    })
  }

  const handleRequestSaveWithPin = () => {
    if (!preview) {
      setFeedback({ type: 'warn', text: 'Gere primeiro a prévia do dia para conferir antes de salvar.' })
      return
    }
    setPinIntent({
      kind: 'save',
      closingDate: preview.closingDate,
      previewId: preview.previewId,
    })
    setPinModalOpen(true)
  }

  const handleAddLostSale = () => {
    const desc = newLostDesc.trim()
    if (!desc) {
      setFeedback({ type: 'warn', text: 'Informe a descrição do que foi perdido antes de adicionar.' })
      return
    }
    const item: LostSaleInput = {
      description: desc,
      customer_name: newLostCustomer.trim() || null,
      attendant_name: newLostAttendant.trim() || null,
      estimated_value_cents: inputToCents(newLostValue),
      notes: newLostNotes.trim() || null,
    }
    setManualFields((prev) => ({ ...prev, lostSales: [...prev.lostSales, item] }))
    setPreview(null)
    setNewLostDesc('')
    setNewLostCustomer('')
    setNewLostAttendant('')
    setNewLostValue('')
    setNewLostNotes('')
  }

  const handleSaveRecipientClick = () => {
    const check = normalizeSingleRecipientEmail(recipientInput)
    if (!check.ok) {
      setRecipientMsg(check.message)
      return
    }
    setRecipientMsg(null)
    setPinIntent({
      kind: 'recipient',
      email: check.email,
      expectedRevision: recipient?.revision ?? 0,
    })
    setPinModalOpen(true)
  }

  const handleViewSavedHtml = () => {
    if (!accessToken || !savedRevision) return
    startTransition(async () => {
      const res = await getDailyClosingHtmlPreviewAction({
        storeId,
        revisionId: savedRevision.id,
        authToken: accessToken,
      })
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message })
        return
      }
      setHtmlPreview(res.data)
    })
  }

  const handleSendEmailClick = () => {
    if (!savedRevision) {
      setFeedback({ type: 'warn', text: 'Confirme e salve uma revisão deste fechamento antes de enviar.' })
      return
    }
    if (!recipient) {
      setFeedback({ type: 'warn', text: 'Cadastre um e-mail destinatário único para a loja antes de enviar.' })
      return
    }
    setPinIntent({
      kind: 'send',
      closingDate: savedRevision.closing_date,
      revisionId: savedRevision.id,
      recipientRevision: recipient.revision,
      attemptKey: crypto.randomUUID(),
    })
    setPinModalOpen(true)
  }

  const activeSummary = viewMode === 'saved' && savedRevision
    ? savedRevision.systemSummary
    : preview?.summary || savedRevision?.systemSummary || null

  const activeComparison = viewMode === 'saved' && savedRevision
    ? savedRevision.cashboxComparison
    : preview?.cashboxComparison || savedRevision?.cashboxComparison || null

  const modalContext =
    pinIntent.kind === 'access'
      ? `daily_closing:access:${storeId}`
      : pinIntent.kind === 'save'
        ? `daily_closing:save:${storeId}:${pinIntent.closingDate}:${pinIntent.previewId}`
        : pinIntent.kind === 'recipient'
          ? `daily_closing:recipient:${storeId}:${pinIntent.expectedRevision}:${pinIntent.email}`
          : `daily_closing:send:${storeId}:${pinIntent.closingDate}:${pinIntent.revisionId}:${pinIntent.recipientRevision}:${pinIntent.attemptKey}`

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 p-4 md:p-8 space-y-6">
      <EmployeeAuthModal
        storeId={storeId}
        isOpen={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        onSuccess={handlePinSuccess}
        purpose={
          pinIntent.kind === 'access'
            ? 'daily_closing_access'
            : pinIntent.kind === 'save'
              ? 'daily_closing_save'
              : pinIntent.kind === 'recipient'
                ? 'daily_closing_recipient'
                : 'daily_closing_send'
        }
        authorizationContext={modalContext}
        title={
          pinIntent.kind === 'access'
            ? 'Acesso ao Fechamento Diário'
            : pinIntent.kind === 'save'
              ? 'Confirmar Revisão do Fechamento'
              : pinIntent.kind === 'recipient'
                ? 'Alterar Destinatário da Loja'
                : 'Autorizar Envio Manual do Fechamento'
        }
        description="Digite o PIN de funcionário ativo da loja para registrar a autoria desta operação."
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/70 p-5 shadow-xl">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Link
              href={`/dashboard/loja/${storeId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Loja
            </Link>
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              {storeName}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Fechamento Diário
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Fuso operacional: América/São Paulo •{' '}
            {authorizedEmployee
              ? `Operador autenticado: ${authorizedEmployee.full_name}`
              : 'Aguardando autenticação por PIN'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value)
                setPreview(null)
              }}
              className="bg-transparent text-sm font-semibold text-white outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleConsultSavedDate}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:bg-white/10 disabled:opacity-50 transition"
          >
            <Search className="h-4 w-4" />
            Consultar salvo
          </button>
          <button
            type="button"
            onClick={handlePreparePreview}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/15 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-50 transition"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Preparar prévia / Recalcular
          </button>
        </div>
      </div>

      {!accessToken ? (
        <div className="rounded-2xl border border-amber-500/30 bg-slate-900/80 p-8 text-center">
          <KeyRound className="h-8 w-8 text-amber-400 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-white mb-1">Autenticação necessária</h2>
          <p className="text-sm text-slate-400 mb-4">
            Informe o PIN de um funcionário ativo da loja para consultar ou registrar o Fechamento Diário.
          </p>
          <button
            type="button"
            onClick={() => {
              setPinIntent({ kind: 'access' })
              setPinModalOpen(true)
            }}
            className="rounded-xl bg-cyan-500/20 border border-cyan-500/30 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-cyan-300 hover:bg-cyan-500/30"
          >
            Informar PIN
          </button>
        </div>
      ) : (
        <>
          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center gap-2.5 ${
                feedback.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : feedback.type === 'warn'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Recent saved closings & Saved-vs-Preview toggle */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase text-slate-400 mr-1">Modo de visualização:</span>
              <button
                type="button"
                disabled={!savedRevision}
                onClick={() => setViewMode('saved')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'saved' && savedRevision
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-white/5 text-slate-400 border border-white/10 disabled:opacity-40'
                }`}
              >
                Revisão salva {savedRevision ? `(#${savedRevision.revision_number})` : '(nenhuma)'}
              </button>
              <button
                type="button"
                disabled={!preview}
                onClick={() => setViewMode('preview')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'preview' && preview
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'bg-white/5 text-slate-400 border border-white/10 disabled:opacity-40'
                }`}
              >
                Prévia atual {preview ? '(pronta para confirmar)' : '(não calculada)'}
              </button>
            </div>

            {recentClosings.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400 font-semibold mr-1">Salvos recentes:</span>
                {recentClosings.slice(0, 5).map((rc) => (
                  <button
                    key={rc.closing_date}
                    type="button"
                    onClick={() => {
                      setSelectedDate(rc.closing_date)
                      setPreview(null)
                      startTransition(async () => {
                        await loadWorkspaceAndDate(accessToken, rc.closing_date)
                      })
                    }}
                    className={`rounded-md px-2 py-1 border text-[11px] font-semibold transition ${
                      selectedDate === rc.closing_date
                        ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {formatDateBr(rc.closing_date)} (rev.{rc.current_revision})
                  </button>
                ))}
              </div>
            )}
          </div>

          {viewMode === 'saved' && savedRevision && diffFromLive.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-amber-300 font-bold text-sm">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  A revisão salva (#{savedRevision.revision_number}) difere do recálculo ao vivo atual:
                </span>
                {liveRecalculation && (
                  <button
                    type="button"
                    onClick={handlePreparePreview}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-100 hover:bg-amber-500/30"
                  >
                    Abrir nova prévia ao vivo
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {diffFromLive.map((d, i) => (
                  <div key={i} className="rounded-lg bg-slate-950/60 border border-amber-500/20 p-2">
                    <span className="font-bold text-amber-200">{d.field}:</span>{' '}
                    <span className="text-slate-400">{d.previousValue}</span> →{' '}
                    <span className="text-white font-semibold">{d.currentValue}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview && preview.diffFromSaved.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                <AlertTriangle className="h-4 w-4" />
                Diferenças detectadas entre a revisão salva (#{preview.baseRevisionNumber}) e a prévia atual:
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {preview.diffFromSaved.map((d, i) => (
                  <div key={i} className="rounded-lg bg-slate-950/60 border border-amber-500/20 p-2">
                    <span className="font-bold text-amber-200">{d.field}:</span>{' '}
                    <span className="text-slate-400">{d.previousValue}</span> →{' '}
                    <span className="text-white font-semibold">{d.currentValue}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* System Summary Sections */}
          {activeSummary ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Sales of day */}
              <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider text-white">
                    1. Vendas do Dia ({formatDateBr(activeSummary.closingDate)})
                  </h2>
                  <span className="text-xs text-slate-400">
                    Cobertura geral: <strong className="text-slate-200">{activeSummary.overallCoverageStatus}</strong>
                  </span>
                </div>

                {activeSummary.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                    {activeSummary.warnings.map((w, idx) => (
                      <div key={idx}>• {w}</div>
                    ))}
                  </div>
                )}

                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <span className="text-slate-300">Vendas abertas no dia (não fechadas)</span>
                    <span className="font-bold text-white">{activeSummary.salesOfDay.openedCount}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">Fechamentos brutos</div>
                      <MetricStateBadge metric={activeSummary.salesOfDay.closedGrossAmount} />
                    </div>
                    <span className="font-bold text-white">{formatCents(activeSummary.salesOfDay.closedGrossAmount.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">
                        Saldo líquido concluído (Reaberturas: {activeSummary.salesOfDay.reopenedCount}, Refechamentos: {activeSummary.salesOfDay.reclosedCount})
                      </div>
                      <MetricStateBadge metric={activeSummary.salesOfDay.closedNetAmount} />
                    </div>
                    <span className="font-black text-emerald-300">{formatCents(activeSummary.salesOfDay.closedNetAmount.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">À vista (inclui cartão parcelado + entrada)</div>
                      <MetricStateBadge metric={activeSummary.salesOfDay.cashSales} />
                    </div>
                    <span className="font-bold text-white">{formatCents(activeSummary.salesOfDay.cashSales.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">
                        A prazo (Carnê formalizado | Entradas: {formatCents(activeSummary.salesOfDay.installmentPlanSales.downPaymentsCents)})
                      </div>
                      <MetricStateBadge metric={activeSummary.salesOfDay.installmentPlanSales} />
                    </div>
                    <span className="font-bold text-white">{formatCents(activeSummary.salesOfDay.installmentPlanSales.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">Cancelamentos / Devoluções na data do evento</div>
                      <MetricStateBadge metric={activeSummary.salesOfDay.cancelledSales} />
                    </div>
                    <span className="font-bold text-rose-300">
                      {formatCents(activeSummary.salesOfDay.cancelledSales.amountCents)} / {formatCents(activeSummary.salesOfDay.returnedSales.amountCents)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-400 text-xs">Descartes Pix provisório (fora de cancelamentos)</span>
                    <span className="font-bold text-slate-300">{activeSummary.salesOfDay.provisionalPixDiscardedCount}</span>
                  </div>
                </div>

                {/* Indicado por */}
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs space-y-1.5">
                  <div className="font-bold uppercase tracking-wider text-slate-300">Indicado por</div>
                  <div className="flex flex-wrap gap-3 text-slate-300">
                    <span>Informado: <strong>{activeSummary.salesOfDay.indicatedBy.informedCount}</strong></span>
                    <span>Sem indicação: <strong>{activeSummary.salesOfDay.indicatedBy.noneExplicitCount}</strong></span>
                    <span>Ausência histórica: <strong>{activeSummary.salesOfDay.indicatedBy.historicalAbsentCount}</strong></span>
                  </div>
                  {activeSummary.salesOfDay.indicatedBy.topNames.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activeSummary.salesOfDay.indicatedBy.topNames.map((n) => (
                        <span key={n.name} className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[11px]">
                          {n.name}: {n.count} ({formatCents(n.netAmountCents)})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Receipts */}
              <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                  2. Recebimentos e Caixa Monetário
                </h2>
                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">Pagamentos aplicados totais (inclui Crédito em Loja)</div>
                      <MetricStateBadge metric={activeSummary.receiptsOfDay.appliedPaymentsTotal} />
                    </div>
                    <span className="font-black text-white">{formatCents(activeSummary.receiptsOfDay.appliedPaymentsTotal.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <div>
                      <div className="text-slate-300">Caixa monetário efetivo (exclui Crédito em Loja)</div>
                      <MetricStateBadge metric={activeSummary.receiptsOfDay.monetaryCashInTotal} />
                    </div>
                    <span className="font-black text-emerald-300">{formatCents(activeSummary.receiptsOfDay.monetaryCashInTotal.amountCents)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <span className="text-slate-300">Crédito em Loja utilizado (não monetário)</span>
                    <span className="font-bold text-slate-200">{formatCents(activeSummary.receiptsOfDay.storeCreditApplied.amountCents)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    <div className="rounded-lg bg-slate-950/60 border border-white/5 p-2.5">
                      <div className="text-slate-400">Dinheiro</div>
                      <div className="font-bold text-white mt-0.5">{formatCents(activeSummary.receiptsOfDay.byMethod.cash.amountCents)}</div>
                    </div>
                    <div className="rounded-lg bg-slate-950/60 border border-white/5 p-2.5">
                      <div className="text-slate-400">Pix liquidado verificado</div>
                      <div className="font-bold text-white mt-0.5">{formatCents(activeSummary.receiptsOfDay.byMethod.pixVerified.amountCents)}</div>
                    </div>
                    <div className="rounded-lg bg-slate-950/60 border border-white/5 p-2.5">
                      <div className="text-slate-400">Débito</div>
                      <div className="font-bold text-white mt-0.5">{formatCents(activeSummary.receiptsOfDay.byMethod.debit.amountCents)}</div>
                    </div>
                    <div className="rounded-lg bg-slate-950/60 border border-white/5 p-2.5">
                      <div className="text-slate-400">Crédito (à vista/parcelado)</div>
                      <div className="font-bold text-white mt-0.5">{formatCents(activeSummary.receiptsOfDay.byMethod.creditCard.amountCents)}</div>
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300 font-semibold">Parcelas recebidas ({activeSummary.receiptsOfDay.installmentReceipts.operationsCount} ops)</span>
                      <span className="font-bold text-white">{formatCents(activeSummary.receiptsOfDay.installmentReceipts.totalReceived.amountCents)}</span>
                    </div>
                    <div className="text-slate-400">
                      Principal: {formatCents(activeSummary.receiptsOfDay.installmentReceipts.principalCents)} | Juros destacados: {formatCents(activeSummary.receiptsOfDay.installmentReceipts.interestCents)}
                    </div>
                    {activeSummary.receiptsOfDay.directByMethod && activeSummary.receiptsOfDay.installmentsByMethod && (
                      <div className="text-slate-400 pt-1 border-t border-white/5">
                        Direto: Dinheiro {formatCents(activeSummary.receiptsOfDay.directByMethod.cash.amountCents)} • Pix {formatCents(activeSummary.receiptsOfDay.directByMethod.pixVerified.amountCents)} • Déb {formatCents(activeSummary.receiptsOfDay.directByMethod.debit.amountCents)} • Créd {formatCents(activeSummary.receiptsOfDay.directByMethod.creditCard.amountCents)}
                        <br />
                        Parcelas: Dinheiro {formatCents(activeSummary.receiptsOfDay.installmentsByMethod.cash.amountCents)} • Pix {formatCents(activeSummary.receiptsOfDay.installmentsByMethod.pixVerified.amountCents)} • Déb {formatCents(activeSummary.receiptsOfDay.installmentsByMethod.debit.amountCents)} • Créd {formatCents(activeSummary.receiptsOfDay.installmentsByMethod.creditCard.amountCents)}
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300 font-semibold">Estornos e devoluções ({activeSummary.receiptsOfDay.reversalsAndRefunds.count} ops)</span>
                      <span className="font-bold text-rose-300">{formatCents(activeSummary.receiptsOfDay.reversalsAndRefunds.amountCents)}</span>
                    </div>
                    {activeSummary.receiptsOfDay.reversalsBreakdown && (
                      <div className="text-slate-400">
                        Remoções pagto: {activeSummary.receiptsOfDay.reversalsBreakdown.directPaymentRemovalsCount} ({formatCents(activeSummary.receiptsOfDay.reversalsBreakdown.directPaymentRemovalsCents)}) •
                        Estornos parcela: {activeSummary.receiptsOfDay.reversalsBreakdown.installmentReversalsCount} ({formatCents(activeSummary.receiptsOfDay.reversalsBreakdown.installmentReversalsCents)}) •
                        Devolução crédito: {activeSummary.receiptsOfDay.reversalsBreakdown.saleReturnsCreditCount} ({formatCents(activeSummary.receiptsOfDay.reversalsBreakdown.saleReturnsCreditCents)}) •
                        Estorno carteira: {activeSummary.receiptsOfDay.reversalsBreakdown.walletReversalsCount} ({formatCents(activeSummary.receiptsOfDay.reversalsBreakdown.walletReversalsCents)})
                      </div>
                    )}
                  </div>
                  {activeSummary.receiptsOfDay.pixPendingReconciliation.count > 0 && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                      Pix confirmado em conciliação pendente (sem baixa): {activeSummary.receiptsOfDay.pixPendingReconciliation.count} (
                      {formatCents(activeSummary.receiptsOfDay.pixPendingReconciliation.amountCents)})
                    </div>
                  )}
                  {activeSummary.receiptsOfDay.byMethod.pixUnverifiedSettlement.count > 0 && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                      Pix baixado sem instante autenticado do provedor (fora do total diário):{' '}
                      {formatCents(activeSummary.receiptsOfDay.byMethod.pixUnverifiedSettlement.amountCents)}
                    </div>
                  )}
                </div>
              </section>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 text-sm text-slate-300">
              Nenhum fechamento salvo para {formatDateBr(selectedDate)}. Clique em{' '}
              <strong>Preparar prévia / Recalcular</strong> para carregar o cálculo ao vivo e preparar a confirmação.
            </div>
          )}

          {/* Per-sale details table */}
          {activeSummary && (
            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                2.1 Detalhamento de Vendas Movimentadas no Dia ({(activeSummary.salesDetails || []).length})
              </h2>
              {(activeSummary.salesDetails || []).length === 0 ? (
                <p className="text-xs text-slate-400">Nenhuma venda movimentada nesta data civil.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400 uppercase">
                        <th className="py-2 pr-3">Venda</th>
                        <th className="py-2 pr-3">Cliente</th>
                        <th className="py-2 pr-3">Vendedor</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Indicado por</th>
                        <th className="py-2 pr-3">Itens</th>
                        <th className="py-2 pr-3">Carnê</th>
                        <th className="py-2 pr-3">Pagamentos</th>
                        <th className="py-2 text-right">Valor líquido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeSummary.salesDetails || []).map((row) => (
                        <tr key={row.vendaId} className="border-b border-white/5 text-slate-200">
                          <td className="py-2 pr-3 font-bold text-white">{row.saleNumber}</td>
                          <td className="py-2 pr-3">{row.customerName || '—'}</td>
                          <td className="py-2 pr-3">{row.sellerName || '—'}</td>
                          <td className="py-2 pr-3">{row.status}</td>
                          <td className="py-2 pr-3">
                            {row.indicatedByStatus === 'informed' && row.indicatedByName
                              ? row.indicatedByName
                              : row.indicatedByStatus === 'none_explicit'
                                ? 'Não houve indicação'
                                : 'Ausente/Histórico'}
                          </td>
                          <td className="py-2 pr-3 text-slate-300">{row.itemsSummary || '—'}</td>
                          <td className="py-2 pr-3 text-slate-300">{row.installmentsSummary || '—'}</td>
                          <td className="py-2 pr-3 text-slate-400">{row.paymentSummary}</td>
                          <td className="py-2 text-right font-bold text-white">{formatCents(row.netAmountCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Comparatives */}
          {activeSummary && (
            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                3. Comparativos de Período
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {activeSummary.comparatives.map((c) => (
                  <div key={c.key} className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-1">
                    <div className="font-bold text-white">{c.label}</div>
                    <div className="text-slate-300">
                      Atual ({c.currentLabel}): <strong>{formatCents(c.current.amountCents)}</strong> ({c.current.coverage})
                    </div>
                    <div className="text-slate-300">
                      Ref. ({c.previousLabel}): <strong>{formatCents(c.previous.amountCents)}</strong> ({c.previous.coverage})
                    </div>
                    <div className="pt-1 font-bold text-cyan-300">
                      {c.comparable && c.deltaCents !== null
                        ? `Diferença: ${c.deltaCents >= 0 ? '+' : ''}${formatCents(c.deltaCents)}${c.deltaPercent !== null ? ` (${c.deltaPercent > 0 ? '+' : ''}${c.deltaPercent}%)` : ' (percentual indisponível)'}`
                        : c.reason || 'Comparativo indisponível'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Manual form + Lost Sales + Cashbox Links */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Manual form & Lost sales */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                4. Valores Manuais e Compras Perdidas
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Retiradas / Sangrias (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editingAmount?.field === "withdrawalsCents" ? editingAmount.value : centsToInput(manualFields.withdrawalsCents)}
                    onFocus={(e) => setEditingAmount({ field: "withdrawalsCents", value: e.target.value })}
                    onBlur={() => setEditingAmount(null)}
                    onChange={(e) => {
                      setEditingAmount({ field: "withdrawalsCents", value: e.target.value })
                      setManualFields((p) => ({ ...p, withdrawalsCents: inputToCents(e.target.value) }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Pequenos gastos no caixa (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editingAmount?.field === "smallExpensesCents" ? editingAmount.value : centsToInput(manualFields.smallExpensesCents)}
                    onFocus={(e) => setEditingAmount({ field: "smallExpensesCents", value: e.target.value })}
                    onBlur={() => setEditingAmount(null)}
                    onChange={(e) => {
                      setEditingAmount({ field: "smallExpensesCents", value: e.target.value })
                      setManualFields((p) => ({ ...p, smallExpensesCents: inputToCents(e.target.value) }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Depósito em dinheiro (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editingAmount?.field === "cashDepositCents" ? editingAmount.value : centsToInput(manualFields.cashDepositCents)}
                    onFocus={(e) => setEditingAmount({ field: "cashDepositCents", value: e.target.value })}
                    onBlur={() => setEditingAmount(null)}
                    onChange={(e) => {
                      setEditingAmount({ field: "cashDepositCents", value: e.target.value })
                      setManualFields((p) => ({ ...p, cashDepositCents: inputToCents(e.target.value) }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Depósito em cheque (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editingAmount?.field === "checkDepositCents" ? editingAmount.value : centsToInput(manualFields.checkDepositCents)}
                    onFocus={(e) => setEditingAmount({ field: "checkDepositCents", value: e.target.value })}
                    onBlur={() => setEditingAmount(null)}
                    onChange={(e) => {
                      setEditingAmount({ field: "checkDepositCents", value: e.target.value })
                      setManualFields((p) => ({ ...p, checkDepositCents: inputToCents(e.target.value) }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Dinheiro contado na gaveta (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editingAmount?.field === "cashRemainingCents" ? editingAmount.value : centsToInput(manualFields.cashRemainingCents)}
                    onFocus={(e) => setEditingAmount({ field: "cashRemainingCents", value: e.target.value })}
                    onBlur={() => setEditingAmount(null)}
                    onChange={(e) => {
                      setEditingAmount({ field: "cashRemainingCents", value: e.target.value })
                      setManualFields((p) => ({ ...p, cashRemainingCents: inputToCents(e.target.value) }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Responsável pelos depósitos</label>
                  <input
                    type="text"
                    value={manualFields.depositResponsible}
                    onChange={(e) => {
                      setManualFields((p) => ({ ...p, depositResponsible: e.target.value }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Responsável pelo almoço</label>
                  <input
                    type="text"
                    value={manualFields.lunchResponsible}
                    onChange={(e) => {
                      setManualFields((p) => ({ ...p, lunchResponsible: e.target.value }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Garantias solicitadas</label>
                  <input
                    type="text"
                    value={manualFields.warrantyRequests}
                    onChange={(e) => {
                      setManualFields((p) => ({ ...p, warrantyRequests: e.target.value }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-400 font-semibold mb-1">Observações relevantes do dia</label>
                  <textarea
                    rows={2}
                    value={manualFields.relevantNotes}
                    onChange={(e) => {
                      setManualFields((p) => ({ ...p, relevantNotes: e.target.value }))
                      setPreview(null)
                    }}
                    className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Lost sales */}
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Compras perdidas ({manualFields.lostSales.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="sm:col-span-2 block text-slate-400 font-semibold">O que foi perdido *
                  <input
                    type="text"
                    value={newLostDesc}
                    onChange={(e) => setNewLostDesc(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                  </label>
                  <label className="block text-slate-400 font-semibold">Cliente
                  <input
                    type="text"
                    value={newLostCustomer}
                    onChange={(e) => setNewLostCustomer(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                  </label>
                  <label className="block text-slate-400 font-semibold">Valor estimado (R$)
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newLostValue}
                    onChange={(e) => setNewLostValue(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-500"
                  />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddLostSale}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/15 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" /> Adicionar compra perdida
                  </button>
                </div>

                {manualFields.lostSales.length > 0 && (
                  <div className="space-y-1.5">
                    {manualFields.lostSales.map((ls, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg bg-slate-950/70 border border-white/10 px-3 py-2 text-xs">
                        <div>
                          <div className="font-semibold text-white">{ls.description}</div>
                          <div className="text-slate-400">
                            {ls.customer_name || 'Sem cliente'} • {ls.estimated_value_cents !== null && ls.estimated_value_cents !== undefined ? formatCents(ls.estimated_value_cents) : 'Sem estimativa'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setManualFields((p) => ({
                              ...p,
                              lostSales: p.lostSales.filter((_, i) => i !== idx),
                            }))
                            setPreview(null)
                          }}
                          className="text-rose-400 hover:text-rose-300 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Livro Caixa links & confrontation */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                5. Confronto com Livro Caixa e Gaveta
              </h2>
              <p className="text-xs text-slate-400">
                Selecione manualmente as saídas do Livro Caixa que correspondem a retiradas, gastos ou depósitos. Depósito vinculado ao caixa não comprova crédito bancário efetivo.
              </p>

              {availableMovements.length > 0 && (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {availableMovements.map((mov) => {
                    const selected = linkSelections[mov.id]
                    return (
                      <div key={mov.id} className="rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-white">{mov.descricao}</span>{' '}
                            <span className="text-slate-400">({mov.forma_pagamento || 'Não informado'} • {formatCents(mov.valor_cents)} • Cat: {mov.categoria || 'Livre'})</span>
                          </div>
                          <select
                            value={selected?.bucket || ''}
                            onChange={(e) => {
                              const val = e.target.value as CashboxLinkBucket | ''
                              setPreview(null)
                              setLinkSelections((prev) => {
                                const next = { ...prev }
                                if (!val) {
                                  delete next[mov.id]
                                } else {
                                  next[mov.id] = {
                                    bucket: val,
                                    declaredPurpose: prev[mov.id]?.declaredPurpose || '',
                                    justification: prev[mov.id]?.justification || '',
                                  }
                                }
                                return next
                              })
                            }}
                            className="rounded border border-white/10 bg-slate-900 px-2 py-1 text-white"
                          >
                            <option value="">Não vincular</option>
                            <option value="withdrawals">Retiradas / Sangrias</option>
                            <option value="small_expenses">Pequenos gastos</option>
                            <option value="cash_deposit">Depósito em dinheiro</option>
                            <option value="check_deposit">Depósito em cheque</option>
                          </select>
                        </div>
                        {selected && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <input
                              type="text"
                              placeholder="Finalidade declarada (obrigatória se sem categoria)"
                              value={selected.declaredPurpose}
                              onChange={(e) => {
                                const v = e.target.value
                                setPreview(null)
                                setLinkSelections((prev) => ({
                                  ...prev,
                                  [mov.id]: { ...prev[mov.id], declaredPurpose: v },
                                }))
                              }}
                              className="rounded border border-white/10 bg-slate-900 px-2 py-1 text-white outline-none focus:border-cyan-500"
                            />
                            <input
                              type="text"
                              placeholder="Justificativa do operador (obrigatória se sem categoria)"
                              value={selected.justification}
                              onChange={(e) => {
                                const v = e.target.value
                                setPreview(null)
                                setLinkSelections((prev) => ({
                                  ...prev,
                                  [mov.id]: { ...prev[mov.id], justification: v },
                                }))
                              }}
                              className="rounded border border-white/10 bg-slate-900 px-2 py-1 text-white outline-none focus:border-cyan-500"
                            />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {activeComparison && (
                <div className="space-y-2 text-xs">
                  {activeComparison.buckets.map((b) => (
                    <div
                      key={b.bucket}
                      className={`rounded-xl border p-3 ${
                        b.isDivergent
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                          : 'border-white/10 bg-slate-950/60 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1.5">
                          <Link2 className="h-3.5 w-3.5" />
                          {b.label}
                        </span>
                        <span>
                          {b.differenceCents !== null ? `Dif: ${formatCents(b.differenceCents)}` : 'Sem comparação'}
                        </span>
                      </div>
                      <div className="text-[11px] opacity-85 mt-1">
                        Manual: {b.manualAmountCents !== null ? formatCents(b.manualAmountCents) : 'Não informado'} |
                        Vinculado: {b.linkedMovementsCount > 0 ? formatCents(b.linkedCashboxCents) : 'Nenhum movimento'}
                      </div>
                      <div className="text-[11px] opacity-75 mt-0.5">{b.note}</div>
                    </div>
                  ))}

                  <div
                    className={`rounded-xl border p-3 ${
                      activeComparison.drawerCashComparison.isDivergent
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                        : 'border-white/10 bg-slate-950/60 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>Dinheiro na gaveta vs Contagem do Caixa</span>
                      <span>
                        {activeComparison.drawerCashComparison.comparable
                          ? `Dif: ${formatCents(activeComparison.drawerCashComparison.differenceCents)}`
                          : 'Sem comparação'}
                      </span>
                    </div>
                    <div className="text-[11px] opacity-85 mt-1">
                      Origem: {activeComparison.drawerCashComparison.cashboxCountSource}
                      {activeComparison.drawerCashComparison.countedAt
                        ? ` (${formatDateTimeSp(activeComparison.drawerCashComparison.countedAt)})`
                        : ''}
                    </div>
                    <div className="text-[11px] opacity-75 mt-0.5">
                      {activeComparison.drawerCashComparison.note}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePreparePreview}
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Gerar prévia atualizada
                </button>
                <button
                  type="button"
                  onClick={handleRequestSaveWithPin}
                  disabled={isPending || !preview}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600/80 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" /> Confirmar e salvar revisão com PIN
                </button>
              </div>
            </section>
          </div>

          {/* Recipient & Manual Email Dispatch */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-white">
                <Mail className="h-4 w-4 text-cyan-400" />
                6. Destinatário Único da Loja
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  placeholder="gestor@otica.com.br"
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={handleSaveRecipientClick}
                  disabled={isPending}
                  className="rounded-xl border border-cyan-500/30 bg-cyan-500/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/30"
                >
                  Salvar destinatário (PIN)
                </button>
              </div>
              {recipientMsg && (
                <div className="text-xs font-medium text-amber-200">{recipientMsg}</div>
              )}
              {recipient && (
                <div className="text-xs text-slate-400">
                  Atual: <strong className="text-white">{recipient.recipient_email}</strong> (Rev. #{recipient.revision} por {recipient.updated_by_employee_name} em {formatDateTimeSp(recipient.updated_at)})
                </div>
              )}
              {recipientHistory.length > 0 && (
                <div className="text-[11px] text-slate-400 space-y-1 border-t border-white/10 pt-2">
                  <div className="font-bold text-slate-300">Histórico de destinatário:</div>
                  {recipientHistory.slice(0, 4).map((h) => (
                    <div key={h.id}>
                      Rev.{h.revision}: {h.recipient_email} ({h.updated_by_employee_name} • {formatDateTimeSp(h.created_at)})
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-white">
                  <Send className="h-4 w-4 text-emerald-400" />
                  7. Envio Manual por E-mail
                </div>
                {savedRevision && (
                  <button
                    type="button"
                    onClick={handleViewSavedHtml}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <Eye className="h-3.5 w-3.5" /> Visualizar HTML salvo
                  </button>
                )}
              </div>

              {!emailSendingAvailable && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 p-3 text-xs text-amber-200 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Envio indisponível nesta infraestrutura</div>
                    <div className="mt-0.5 opacity-90">{emailUnavailableReason}</div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleSendEmailClick}
                disabled={isPending || !savedRevision || !recipient || !emailSendingAvailable}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-600/80 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" /> Enviar revisão salva agora (PIN)
              </button>

              {emailAttempts.length > 0 && (
                <div className="space-y-1.5 border-t border-white/10 pt-3 text-xs">
                  <div className="font-bold text-slate-300">Tentativas de envio desta data:</div>
                  {emailAttempts.map((att) => (
                    <div key={att.id} className="rounded-lg bg-slate-950/70 border border-white/10 p-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">
                          Gen #{att.generation} • Rev #{att.revision_number} → {att.recipient_email}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Despacho: {att.dispatch_state} | Entrega: {att.delivery_outcome} | Executor: {att.executor_state}
                        </div>
                      </div>
                      {emailSendingAvailable && att.blocks_new_send && accessToken && (
                        <button
                          type="button"
                          onClick={() => {
                            startTransition(async () => {
                              const r = await reconcileDailyClosingEmailAction({
                                storeId,
                                attemptId: att.id,
                                authToken: accessToken,
                              })
                              setFeedback({ type: r.success ? 'ok' : 'warn', text: r.message })
                            })
                          }}
                          className="rounded border border-cyan-500/30 bg-cyan-500/15 px-2 py-1 text-[11px] font-bold text-cyan-300"
                        >
                          Reconciliar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Revision history */}
          {revisionHistory.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-white">
                <History className="h-4 w-4 text-slate-400" />
                Histórico de Revisões Salvas ({formatDateBr(selectedDate)})
              </div>
              <div className="space-y-2 text-xs">
                {revisionHistory.map((rev) => {
                  const diffEntry = revisionDiffs.find((d) => d.revisionNumber === rev.revision_number)
                  return (
                    <div key={rev.id} className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-white">
                          Revisão #{rev.revision_number} — por {rev.created_by_employee_name}
                        </span>
                        <span className="text-slate-400">{formatDateTimeSp(rev.created_at)}</span>
                      </div>
                      {diffEntry && diffEntry.diffs.length > 0 && (
                        <div className="mt-1.5 text-amber-200 space-y-0.5">
                          {diffEntry.diffs.map((d, i) => (
                            <div key={i}>
                              • {d.field}: {d.previousValue} → {d.currentValue}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* HTML preview modal */}
      {htmlPreview && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <FileText className="h-4 w-4 text-cyan-400" />
                {htmlPreview.subject}
              </div>
              <button
                type="button"
                onClick={() => setHtmlPreview(null)}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                Fechar
              </button>
            </div>
            <iframe
              title="Pré-visualização HTML do Fechamento Diário"
              srcDoc={htmlPreview.html}
              className="w-full flex-1 min-h-[60vh] bg-white"
            />
          </div>
        </div>
      )}
    </div>
  )
}
