'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { getOperationalReportSections, money } from '@/lib/daily-closing/operational-report-text'
import { renderOperationalClosingEmailHtml } from '@/lib/daily-closing/html-renderer'
import BackButton from '@/components/ui/BackButton'
import EmployeeAuthModal from '@/components/modals/EmployeeAuthModal'
import { normalizeSingleRecipientEmail } from '@/lib/daily-closing/email-validation'
import {
  Calendar,
  ClipboardCheck,
  ChevronDown,
  DollarSign,
  TrendingUp,
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  Eye,
  Mail,
  Save,
} from 'lucide-react'
import {
  readOperationalClosing,
  readOperationalNumbers,
  saveOperationalClosing,
  saveDailyClosingRecipientAction,
  sendOperationalClosingEmail,
} from '@/lib/actions/daily-closing.actions'
import {
  reportSchema,
  lostSaleSchema,
  type OperationalReport,
} from '@/lib/daily-closing/operational-report'

type Entry = OperationalReport['lostSales'][number]
type Numbers = Awaited<ReturnType<typeof readOperationalNumbers>>
const inputClass =
  'block w-full rounded-xl border border-white/10 bg-slate-950 px-3 h-10 text-sm text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors'
const labelClass = 'block mb-1.5 text-xs font-bold tracking-wide text-slate-300'
const emptyLostSale = () => lostSaleSchema.parse({})
function formatCurrencyField(raw: string) {
  if (!raw.trim()) return ''
  const normalized = raw.includes(',')
    ? raw.replaceAll('.', '').replace(',', '.')
    : raw
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return raw
  return Number(normalized).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}
export default function FechamentoDiarioInterface({
  storeId,
  storeName,
  initialTodayDate,
  returnToOperatorMenu,
}: {
  storeId: number
  storeName: string
  initialTodayDate: string
  returnToOperatorMenu: boolean
}) {
  const [date, setDate] = useState(initialTodayDate)
  const [loadedDate, setLoadedDate] = useState('')
  const [form, setForm] = useState(() => reportSchema.parse({}))
  const [email, setEmail] = useState('')
  const [emailDraft, setEmailDraft] = useState('')
  const canSendReport = Boolean(email && emailDraft.trim() === email)
  const [recipientRevision, setRecipientRevision] = useState<number | null>(null)
  const [recipientToAuthorize, setRecipientToAuthorize] = useState<{email: string; revision: number} | null>(null)
  const [recipientSaving, setRecipientSaving] = useState(false)
  const [recipientMessage, setRecipientMessage] = useState('')
  const [version, setVersion] = useState<string>()
  const [sending, setSending] = useState(false)
  const [sendMessage, setSendMessage] = useState('')
  const [numbers, setNumbers] = useState<Numbers | null>(null)
  const [numbersStatus, setNumbersStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [preview, setPreview] = useState(false)
  const reportPreview = useRef<HTMLDialogElement>(null)
  const [dirty, setDirty] = useState(false)
  const sequence = useRef(0)
  const saving = useRef(false)
  const sendingRef = useRef(false)
  async function search(target: string) {
    if (!target || saving.current || sendingRef.current || recipientSaving) return
    if (dirty && !window.confirm('Descartar as alterações ainda não salvas?'))
      return
    const seq = ++sequence.current
    setBusy(true)
    setMessage('')
    setSendMessage('')
    setLoadedDate('')
    setNumbers(null)
    setDirty(false)
    setNumbersStatus('Carregando valores…')
    try {
      const data = await readOperationalClosing(storeId, target)
      if (sequence.current !== seq) return
      setForm({
        ...data.report,
        lostSales: data.report.lostSales.length
          ? data.report.lostSales
          : [emptyLostSale()],
      })
      setVersion(data.version)
      setEmail(data.email)
      setEmailDraft(data.email)
      setRecipientRevision(data.recipientRevision)
      setRecipientMessage(data.recipientRevision === null ? 'Não foi possível carregar o destinatário.' : '')
      setLoadedDate(target)
      void readOperationalNumbers(storeId, target)
        .then((data) => {
          if (sequence.current === seq) {
            setNumbers(data)
            setNumbersStatus('')
          }
        })
        .catch(() => {
          if (sequence.current === seq)
            setNumbersStatus('Valores do sistema indisponíveis.')
        })
    } catch {
      if (sequence.current === seq)
        setMessage('Não foi possível carregar o fechamento desta data.')
    } finally {
      if (sequence.current === seq) setBusy(false)
    }
  }
  async function saveRecipient(email: string, revision: number, authToken: string | null) {
    setRecipientSaving(true)
    try {
      const result = await saveDailyClosingRecipientAction({ storeId, email, expectedRevision: revision, authToken })
      setRecipientMessage(result.message)
      if (result.success) {
        setEmail(result.data.recipient_email)
        setEmailDraft(result.data.recipient_email)
        setRecipientRevision(result.data.revision)
      }
    } catch {
      setRecipientMessage('Não foi possível salvar o destinatário.')
    } finally {
      setRecipientSaving(false)
    }
  }
  useEffect(() => {
    void search(initialTodayDate)
    return () => {
      sequence.current++
    }
  }, [storeId, initialTodayDate])
  function edit<K extends keyof OperationalReport>(
    key: K,
    value: OperationalReport[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setDirty(true)
    setMessage('')
  }
  const {
    withdrawalAmount1,
    withdrawalAmount2,
    withdrawalAmount3,
    withdrawalObservations,
    smallExpenses,
    smallExpensesObservations,
    depositAmountCash,
    depositAmountCheck,
    finalCashAmount,
    finalCheckAmount,
    depositedBy,
    lunchCoveredBy,
    warrantyDetails,
    observations,
    revisedBy,
    hadWarranty,
    lostSales,
  } = form
  const filledLostSales = lostSales.filter((item) =>
    Object.values(item).some((value) => value.trim()),
  )
  const handleAddLostSale = () =>
    edit('lostSales', [...lostSales, emptyLostSale()])
  const handleRemoveLostSale = (index: number) =>
    edit(
      'lostSales',
      lostSales.filter((_, i) => i !== index),
    )
  const handleLostSaleChange = (
    index: number,
    field: keyof Entry,
    value: string,
  ) =>
    edit(
      'lostSales',
      lostSales.map((row, i) =>
        i === index ? { ...row, [field]: value } : row,
      ),
    )
  async function save() {
    if (saving.current || sendingRef.current || !loadedDate || date !== loadedDate) return
    if (!revisedBy.trim()) {
      document.getElementById('revisedBy')?.focus()
      setMessage('Informe quem revisou o relatório.')
      return
    }
    saving.current = true
    setBusy(true)
    setMessage('')
    try {
      setVersion(
        await saveOperationalClosing(
          storeId,
          loadedDate,
          { ...form, lostSales: filledLostSales },
          version,
        ),
      )
      setDirty(false)
      setMessage('Fechamento salvo. Você pode continuar editando e salvar novamente.')
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Não foi possível salvar.',
      )
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  const canSendSavedReport = canSendReport && Boolean(version) && !dirty && recipientRevision !== null && !recipientSaving

  async function sendReport() {
    if (!canSendSavedReport || !version || recipientRevision === null || saving.current || sendingRef.current || date !== loadedDate) return
    sendingRef.current = true
    setSending(true)
    setSendMessage('')
    try {
      await sendOperationalClosingEmail(storeId, loadedDate, version, recipientRevision)
      setSendMessage('Relatório aceito pelo servidor de e-mail.')
    } catch (error) {
      setSendMessage(error instanceof Error ? error.message : 'Não foi possível confirmar o envio.')
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }
  const {summary, daySales, receiptGroups, financed, cards} = getOperationalReportSections(numbers)
  useEffect(() => {
    const dialog = reportPreview.current
    if (preview && dialog && !dialog.open) dialog.showModal()
  }, [preview])
  return (
    <main className="min-h-screen bg-slate-950 [color-scheme:dark] p-4 text-slate-100 md:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex items-center gap-4">
          {returnToOperatorMenu ? (
            <Link
              className="p-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-slate-400 hover:text-white transition-all active:scale-95"
              href={`/dashboard/loja/${storeId}?menu=loja-vazia`}
              title="Voltar para Gestão & Interno"
              aria-label="Voltar para Gestão & Interno"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
          ) : (
            <BackButton fallbackHref={`/dashboard/loja/${storeId}`} />
          )}
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ClipboardCheck />
            Fechamento Diário
          </h1>
        </header>
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900 p-4 shadow-xl">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void search(date)
            }}
          >
            <label htmlFor="closing-date" className={labelClass}>
              Data do Fechamento
            </label>
            <div className="flex gap-3">
              <input
                id="closing-date"
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
              <button
                disabled={busy || sending || recipientSaving}
                className="flex items-center gap-2 rounded-xl bg-blue-600 font-bold hover:bg-blue-500 disabled:opacity-50 transition-colors px-4 py-2 text-white"
              >
                <Search size={16} />
                Buscar
              </button>
            </div>
          </form>
          <form
            className="w-full sm:w-auto sm:min-w-[20rem]"
            onSubmit={(e) => {
              e.preventDefault()
              if (recipientRevision === null || busy || recipientSaving) return
              const checked = normalizeSingleRecipientEmail(emailDraft)
              if (!checked.ok) {
                setRecipientMessage(checked.message)
                return
              }
              setRecipientToAuthorize({ email: checked.email, revision: recipientRevision })
              setRecipientMessage('')
            }}
          >
            <label htmlFor="closing-email" className={labelClass}>E-mail do destinatário</label>
            <div className="flex gap-2">
              <input
                id="closing-email"
                type="email"
                required
                maxLength={254}
                value={emailDraft}
                disabled={busy || sending || recipientSaving || recipientRevision === null}
                onChange={e => setEmailDraft(e.target.value)}
                className={inputClass}
              />
              <button
                type="submit"
                disabled={busy || sending || recipientSaving || recipientRevision === null || emailDraft.trim() === email}
                className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-bold hover:bg-white/10 disabled:opacity-50"
              >
                {recipientSaving ? 'Salvando…' : 'Salvar e-mail'}
              </button>
            </div>
            {recipientMessage && <p role="status" className="mt-2 text-sm text-slate-300">{recipientMessage}</p>}
          </form>
        </section>
        {recipientToAuthorize && (
          <EmployeeAuthModal
            isOpen
            storeId={storeId}
            title="Autorizar alteração do destinatário"
            purpose="daily_closing_recipient"
            authorizationContext={`daily_closing:recipient:${storeId}:${recipientToAuthorize.revision}:${recipientToAuthorize.email}`}
            onClose={() => setRecipientToAuthorize(null)}
            onSuccess={employee => void saveRecipient(
              recipientToAuthorize.email,
              recipientToAuthorize.revision,
              employee.authorization_token ?? null,
            )}
          />
        )}
        {message && (
          <p role="status" className="rounded-xl border border-white/10 bg-slate-900 p-3">
            {message}
          </p>
        )}
        {loadedDate && (
          <fieldset
            disabled={busy || sending || date !== loadedDate}
            className="min-w-0 space-y-5"
          >
            <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-xl">
              <h2 className="flex items-center gap-2 border-b border-white/10 bg-slate-800/60 p-4 font-bold text-white">
                <Calendar size={18} />
                Dados Gerados pelo Sistema
              </h2>
              <div className="space-y-2 p-4">
                {numbersStatus && <p role="status">{numbersStatus}</p>}
                <div className="grid items-start gap-3 sm:grid-cols-2">
                  {cards.map(([name, value]) => {
                    const cash = name.startsWith('Caixa')
                    const monthly = name.endsWith('Mês')
                    const sales = monthly ? numbers?.monthSales : summary?.salesOfDay
                    const first = monthly
                      ? loadedDate.slice(0, 8) + '01'
                      : loadedDate
                    const dateLabel = (iso: string) =>
                      iso.split('-').reverse().join('/')
                    const Icon = cash ? DollarSign : TrendingUp
                    return (
                      <details
                        key={name}
                        className="group rounded-xl border border-white/10 bg-slate-950/70 hover:border-white/20"
                      >
                        <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
                          <span
                            className={
                              cash
                                ? 'rounded-lg bg-emerald-500/15 p-2 text-emerald-300'
                                : 'rounded-lg bg-blue-500/15 p-2 text-blue-300'
                            }
                          >
                            <Icon size={18} />
                          </span>
                          <span>
                            <span className="block text-sm text-slate-300">
                              {name}{name === 'Caixa do Dia' && ` · ${dateLabel(loadedDate)}`}
                            </span>
                            <strong className="text-lg">
                              {money(value?.amountCents)}
                            </strong>
                            {value && 'coverage' in value && value.coverage === 'partial' && (
                              <small> · Parcial</small>
                            )}
                          </span>
                          <ChevronDown
                            size={16}
                            className="ml-auto text-slate-400 group-open:rotate-180"
                          />
                        </summary>
                        <div className="border-t border-white/10 px-4 py-2 text-sm text-slate-300">
                          {monthly ? dateLabel(first) + ' a ' : ''}
                          {dateLabel(loadedDate)}
                          {value?.amountCents != null && (
                            <span>
                              {' '}
                              · {value.count}{' '}
                              {cash ? 'recebimento(s)' : 'registro(s)'}
                            </span>
                          )}
                          {value && 'byMethod' in value &&
                            Object.entries(value.byMethod).map(([label, cents]) => (
                              <p key={label}>
                                {label} · {money(cents)}
                              </p>
                            ))}
                          {!cash && sales && (
                            <p>
                              {value?.amountCents == null
                                ? 'Histórico de vendas insuficiente para calcular este período.'
                                : <>À vista · {money(sales.cashSales.amountCents)} / A prazo · {money(sales.installmentPlanSales.amountCents)}</>}
                            </p>
                          )}
                        </div>
                      </details>
                    )
                  })}
                </div>
                {(
                  [
                    [
                      'Resumo por Venda',
                      daySales.map((r) => [
                        r.saleNumber + ' · ' + (r.customerName || 'Cliente'),
                        money(r.netAmountCents),
                      ]),
                    ],
                    ...receiptGroups.map(({label, rows: receipts, total}) => [
                      label,
                      receipts.map((r) => [
                        '#' + r.id + ' · ' + (r.method || 'Recebimento'),
                        money(r.cents),
                      ]),
                      total,
                    ] as const),
                    [
                      'Duplicatas',
                      financed.map((r) => [
                        r.saleNumber +
                          ' · ' +
                          (r.installmentsSummary || 'Venda a prazo'),
                        money(r.financingComponentCents),
                      ]),
                    ],
                  ] as const
                ).map(([label, rows, total]) => (
                  <details
                    key={label}
                    className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-sm"
                  >
                    <summary className="cursor-pointer">
                      {label} ({rows.length})
                      {total && <strong className="ml-2">Total {total}</strong>}
                    </summary>
                    {rows.length ? (
                      rows.map(([name, value], i) => (
                        <p
                          className="flex justify-between border-t border-white/10 py-2"
                          key={i}
                        >
                          <span>{name}</span>
                          {value}
                        </p>
                      ))
                    ) : (
                      <p className="pt-2 text-slate-400">
                        Sem registros para exibir.
                      </p>
                    )}
                  </details>
                ))}
              </div>
            </section>
            {/* === SEÇÃO 2: LANÇAMENTOS OPERACIONAIS === */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-xl">
              <div className="p-4 bg-slate-800/60 border-b border-white/10">
                <h2 className="text-lg font-bold text-white">
                  Lançamentos Operacionais
                </h2>
              </div>
              <div className="p-4 flex flex-col gap-4">
                {/* Linha 1: Retiradas e Pequenos Gastos */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="withdrawalAmount1"
                          className={labelClass}
                        >
                          Retirada 1
                        </label>
                        <input
                          id="withdrawalAmount1"
                          type="text"
                          inputMode="decimal"
                          className={inputClass}
                          value={withdrawalAmount1}
                          onChange={(e) =>
                            edit('withdrawalAmount1', e.target.value)
                          }
                          onBlur={() =>
                            edit(
                              'withdrawalAmount1',
                              withdrawalAmount1.trim()
                                ? formatCurrencyField(withdrawalAmount1)
                                : '',
                            )
                          }
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="withdrawalAmount2"
                          className={labelClass}
                        >
                          Retirada 2
                        </label>
                        <input
                          id="withdrawalAmount2"
                          type="text"
                          inputMode="decimal"
                          className={inputClass}
                          value={withdrawalAmount2}
                          onChange={(e) =>
                            edit('withdrawalAmount2', e.target.value)
                          }
                          onBlur={() =>
                            edit(
                              'withdrawalAmount2',
                              withdrawalAmount2.trim()
                                ? formatCurrencyField(withdrawalAmount2)
                                : '',
                            )
                          }
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="withdrawalAmount3"
                          className={labelClass}
                        >
                          Retirada 3
                        </label>
                        <input
                          id="withdrawalAmount3"
                          type="text"
                          inputMode="decimal"
                          className={inputClass}
                          value={withdrawalAmount3}
                          onChange={(e) =>
                            edit('withdrawalAmount3', e.target.value)
                          }
                          onBlur={() =>
                            edit(
                              'withdrawalAmount3',
                              withdrawalAmount3.trim()
                                ? formatCurrencyField(withdrawalAmount3)
                                : '',
                            )
                          }
                        />
                      </div>
                    </div>
                    <label
                      htmlFor="withdrawalObservations"
                      className={`${labelClass} mt-2`}
                    >
                      Obs. Retiradas
                    </label>
                    <textarea
                      id="withdrawalObservations"
                      rows={2}
                      className={`${inputClass} py-2 h-auto`}
                      value={withdrawalObservations}
                      onChange={(e) =>
                        edit('withdrawalObservations', e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="smallExpenses" className={labelClass}>
                      Pequenos Gastos
                    </label>
                    <input
                      id="smallExpenses"
                      type="text"
                      inputMode="decimal"
                      className={inputClass}
                      value={smallExpenses}
                      onChange={(e) => edit('smallExpenses', e.target.value)}
                      onBlur={() =>
                        edit(
                          'smallExpenses',
                          formatCurrencyField(smallExpenses),
                        )
                      }
                    />
                    <label
                      htmlFor="smallExpensesObservations"
                      className={`${labelClass} mt-2`}
                    >
                      Obs. Pequenos Gastos
                    </label>
                    <textarea
                      id="smallExpensesObservations"
                      rows={2}
                      className={`${inputClass} py-2 h-auto`}
                      value={smallExpensesObservations}
                      onChange={(e) =>
                        edit('smallExpensesObservations', e.target.value)
                      }
                    />
                  </div>
                </div>

                {/* Linha 2: Depósitos */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="depositAmountCash" className={labelClass}>
                      Depositado (Dinheiro)
                    </label>
                    <input
                      id="depositAmountCash"
                      type="text"
                      inputMode="decimal"
                      className={inputClass}
                      value={depositAmountCash}
                      onChange={(e) =>
                        edit('depositAmountCash', e.target.value)
                      }
                      onBlur={() =>
                        edit(
                          'depositAmountCash',
                          formatCurrencyField(depositAmountCash),
                        )
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="depositAmountCheck" className={labelClass}>
                      Depositado (Cheque)
                    </label>
                    <input
                      id="depositAmountCheck"
                      type="text"
                      inputMode="decimal"
                      className={inputClass}
                      value={depositAmountCheck}
                      onChange={(e) =>
                        edit('depositAmountCheck', e.target.value)
                      }
                      onBlur={() =>
                        edit(
                          'depositAmountCheck',
                          formatCurrencyField(depositAmountCheck),
                        )
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="depositedBy" className={labelClass}>
                      Depósito Efetuado Por
                    </label>
                    <input
                      id="depositedBy"
                      type="text"
                      className={inputClass}
                      value={depositedBy}
                      onChange={(e) => edit('depositedBy', e.target.value)}
                    />
                  </div>
                </div>

                {/* Linha 3: Ficaram no Caixa e Almoço */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="finalCashAmount" className={labelClass}>
                      Ficaram no Caixa (Din/Moedas)
                    </label>
                    <input
                      id="finalCashAmount"
                      type="text"
                      inputMode="decimal"
                      className={inputClass}
                      value={finalCashAmount}
                      onChange={(e) => edit('finalCashAmount', e.target.value)}
                      onBlur={() =>
                        edit(
                          'finalCashAmount',
                          formatCurrencyField(finalCashAmount),
                        )
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="finalCheckAmount" className={labelClass}>
                      Ficaram no Caixa (Cheques)
                    </label>
                    <input
                      id="finalCheckAmount"
                      type="text"
                      inputMode="decimal"
                      className={inputClass}
                      value={finalCheckAmount}
                      onChange={(e) => edit('finalCheckAmount', e.target.value)}
                      onBlur={() =>
                        edit(
                          'finalCheckAmount',
                          formatCurrencyField(finalCheckAmount),
                        )
                      }
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lunchCoveredBy"
                      className={`${labelClass} font-bold`}
                    >
                      Almoço Coberto Por
                    </label>
                    <input
                      id="lunchCoveredBy"
                      type="text"
                      className={`${inputClass} font-semibold`}
                      value={lunchCoveredBy}
                      onChange={(e) => edit('lunchCoveredBy', e.target.value)}
                    />
                  </div>
                </div>

                {/* Linha 4: Garantia */}
                <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4 items-start">
                  <div>
                    <p className={labelClass}>
                      Houve solicitação de garantia hoje?
                    </p>
                    <div className="flex items-center gap-6 h-10">
                      <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-200 cursor-pointer">
                        <input
                          type="radio"
                          name="hadWarranty"
                          className="h-4 w-4 accent-blue-500 focus:ring-blue-500"
                          checked={hadWarranty === true}
                          onChange={() => edit('hadWarranty', true)}
                        />
                        Sim
                      </label>
                      <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-200 cursor-pointer">
                        <input
                          type="radio"
                          name="hadWarranty"
                          className="h-4 w-4 accent-blue-500 focus:ring-blue-500"
                          checked={hadWarranty === false}
                          onChange={() => {
                            edit('hadWarranty', false)
                            edit('warrantyDetails', '')
                          }}
                        />
                        Não
                      </label>
                    </div>
                  </div>
                  {hadWarranty === true && (
                    <div className="ml-1 pl-3 border-l-2 border-blue-500/50">
                      <label htmlFor="warrantyDetails" className={labelClass}>
                        Detalhes da(s) garantia(s) do dia
                      </label>
                      <textarea
                        id="warrantyDetails"
                        rows={2}
                        className={`${inputClass} py-2 h-auto`}
                        value={warrantyDetails}
                        onChange={(e) =>
                          edit('warrantyDetails', e.target.value)
                        }
                      />
                    </div>
                  )}
                </div>

                {/* Linha 5: Observações Gerais */}
                <div>
                  <label htmlFor="observations" className={labelClass}>
                    Observações Relevantes
                  </label>
                  <textarea
                    id="observations"
                    rows={2}
                    className={`${inputClass} py-2 h-auto`}
                    value={observations}
                    onChange={(e) => edit('observations', e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* === SEÇÃO 3: VENDAS PERDIDAS === */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-xl">
              <div className="p-4 bg-slate-800/60 border-b border-white/10 flex justify-between items-center">
                <h2 className="text-lg font-bold text-white">
                  Vendas Perdidas ({filledLostSales.length})
                </h2>
                <button
                  onClick={handleAddLostSale}
                  className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-500 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar
                </button>
              </div>
              <div className="p-4 space-y-4">
                {lostSales.map((ls, index) => (
                  <div
                    key={index}
                    className="border border-white/10 rounded-xl p-4 bg-slate-950/60 relative"
                  >
                    <button
                      onClick={() => handleRemoveLostSale(index)}
                      className="absolute top-2 right-2 p-1 rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                      title="Remover"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <p className="text-sm font-semibold text-slate-200 mb-3">
                      Venda Perdida #{index + 1}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Status do Cliente</label>
                        <select
                          className={inputClass}
                          value={ls.client_type}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'client_type',
                              e.target.value,
                            )
                          }
                        >
                          <option value="">Selecione...</option>
                          <option value="Já é cliente da loja">
                            Já é cliente da loja
                          </option>
                          <option value="Cliente da rede">
                            Cliente da rede
                          </option>
                          <option value="Não é cliente">Não é cliente</option>
                          <option value="Indicado por cliente">
                            Indicado por cliente
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>
                          Abordagem (quem abordou)
                        </label>
                        <input
                          type="text"
                          className={inputClass}
                          value={ls.approached_by}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'approached_by',
                              e.target.value,
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>
                          Tinha Receita ou outra situação (informar médico)?
                        </label>
                        <input
                          type="text"
                          className={inputClass}
                          value={ls.prescription_info}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'prescription_info',
                              e.target.value,
                            )
                          }
                        />
                      </div>
                      <div>
                        <label className={labelClass}>
                          Lente indicada (solicitada)
                        </label>
                        <input
                          type="text"
                          className={inputClass}
                          value={ls.requested_lens}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'requested_lens',
                              e.target.value,
                            )
                          }
                        />
                      </div>
                      <div>
                        <label className={labelClass}>
                          Lente oferecida por nós
                        </label>
                        <input
                          type="text"
                          className={inputClass}
                          value={ls.offered_lens}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'offered_lens',
                              e.target.value,
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>
                          Valor total ofertado (incluindo armação)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          className={inputClass}
                          value={ls.total_value}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'total_value',
                              e.target.value,
                            )
                          }
                          onBlur={() =>
                            handleLostSaleChange(
                              index,
                              'total_value',
                              formatCurrencyField(ls.total_value),
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>
                          Informe o que foi feito (descontos/estratégias) para
                          evitar a saída:
                        </label>
                        <textarea
                          className={`${inputClass} h-auto py-2`}
                          rows={3}
                          value={ls.observations}
                          onChange={(e) =>
                            handleLostSaleChange(
                              index,
                              'observations',
                              e.target.value,
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* === SEÇÃO 4: RODAPÉ === */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-xl">
              <div className="p-4">
                <div className="mb-4">
                  <label htmlFor="revisedBy" className={labelClass}>
                    Relatório Revisado Por{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="revisedBy"
                    required
                    type="text"
                    className={inputClass}
                    value={revisedBy}
                    onChange={(e) => {
                      edit('revisedBy', e.target.value)
                      if (e.target.value.trim()) e.target.setCustomValidity('')
                    }}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    onClick={() => setPreview(true)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 font-bold text-slate-200 hover:bg-white/10 transition-colors p-3"
                  >
                    <Eye size={18} />
                    Visualizar Relatório
                  </button>
                  <button
                    onClick={save}
                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 font-bold hover:bg-blue-500 disabled:opacity-50 transition-colors p-3 text-white"
                  >
                    <Save size={18} />
                    {busy ? 'Salvando…' : 'Salvar Fechamento'}
                  </button>
                  <button
                    type="button"
                    onClick={sendReport}
                    disabled={!canSendSavedReport}
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 font-bold hover:bg-emerald-500 disabled:opacity-50 transition-colors p-3 text-white"
                  >
                    <Mail size={18} />
                    {sending ? 'Enviando…' : 'Enviar por E-mail'}
                  </button>
                </div>
                {sendMessage && <p role="status" className="mt-2 text-sm text-slate-200">{sendMessage}</p>}
                {!canSendSavedReport && !sending && (
                  <p className="mt-2 text-sm text-slate-400">
                    {!canSendReport ? 'Salve o e-mail do destinatário para enviar.' : 'Salve o fechamento antes de enviar.'}
                  </p>
                )}
              </div>
            </div>
          </fieldset>
        )}
        {preview && (
          <dialog
            ref={reportPreview}
            onClose={() => setPreview(false)}
            aria-labelledby="closing-preview-title"
            className="fixed inset-0 z-50 m-auto w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl border border-white/10 bg-slate-900 text-slate-100 shadow-2xl backdrop:bg-black/70"
          >
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <h2 id="closing-preview-title" className="text-lg font-bold">Prévia do e-mail</h2>
              <button
                type="button"
                onClick={() => reportPreview.current?.close()}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm font-bold hover:bg-white/10"
              >
                Fechar
              </button>
            </div>
            <iframe
              title="Corpo do e-mail do Fechamento Diário"
              sandbox=""
              srcDoc={renderOperationalClosingEmailHtml(storeName, loadedDate, { ...form, lostSales: filledLostSales }, numbers)}
              className="block h-[72dvh] w-full border-0 bg-white"
            />
          </dialog>
        )}
      </div>
    </main>
  )
}
