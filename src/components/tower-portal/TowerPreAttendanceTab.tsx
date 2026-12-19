'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { blankInterview, filterAnswers, pendingInterview, type Interview } from '@/lib/tower/advanced-interview'
import { loadInterview, saveInterview } from '@/lib/actions/tower-interview.actions'
import { normalizePrescriptionInput } from '@/lib/tower/pre-attendance-contract'
import { DegreeInput } from '@/components/ui/DegreeInput'
import { usePortalRequest } from './usePortalRequest'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  UserRound,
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

const AdvancedInterview=dynamic(()=>import('./AdvancedInterview'))
const InterviewSummary=dynamic(()=>import('./AdvancedInterview').then(m=>m.InterviewSummary))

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
    odSphere: formatDegreeDraft(snapshot.od?.sphere),
    odCylinder: formatDegreeDraft(snapshot.od?.cylinder),
    odAxis: snapshot.od?.axis !== null && snapshot.od?.axis !== undefined ? String(snapshot.od.axis) : '',
    oeSphere: formatDegreeDraft(snapshot.oe?.sphere),
    oeCylinder: formatDegreeDraft(snapshot.oe?.cylinder),
    oeAxis: snapshot.oe?.axis !== null && snapshot.oe?.axis !== undefined ? String(snapshot.oe.axis) : '',
    addition: formatDegreeDraft(snapshot.addition),
  }
}

function formatDegreeDraft(value: number | null | undefined) {
  if (value === null || value === undefined) return ''
  return value.toLocaleString('pt-BR', { signDisplay: 'always', minimumFractionDigits: 2, maximumFractionDigits: 20, useGrouping: false })
}

function hasPrescriptionValue(value: string) {
  return value.trim() !== '' && value !== '+' && value !== '-'
}

function toPrescriptionInput(draft: PrescriptionDraftState): TowerPrescriptionFormInput {
  const degree = (value: string) => hasPrescriptionValue(value) ? value : null
  return {
    od: { sphere: degree(draft.odSphere), cylinder: degree(draft.odCylinder), axis: draft.odAxis },
    oe: { sphere: degree(draft.oeSphere), cylinder: degree(draft.oeCylinder), axis: draft.oeAxis },
    addition: degree(draft.addition),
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
  const [more,setMore]=useState(initialQueue.length===50)
  const [customers, setCustomers] = useState<TowerPortalCustomerSummary[]>(initialCustomers)
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<TowerPortalCustomerSummary | null>(null)

  const [showQuickCreate, setShowQuickCreate] = useState(false)
  const [quickName, setQuickName] = useState('')
  const [quickPhone, setQuickPhone] = useState('')

  const [prescription, setPrescription] = useState<PrescriptionDraftState>({ ...EMPTY_PRESCRIPTION })
  const [advanced,setAdvanced]=useState(false)
  const [interview,setInterview]=useState<Interview>(blankInterview)
  const [original,setOriginal]=useState<TowerPreAttendanceItem|null>(null)
  const [notes, setNotes] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string; submission?: boolean } | null>(null)

  const { pending: searching, run: fetchCustomers } = usePortalRequest()
  const [creatingCustomer, setCreatingCustomer] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [refreshingQueue, setRefreshingQueue] = useState(false)
  const [queueFilter, setQueueFilter] = useState<TowerPreAttendanceItem['status'] | 'all'>('all')
  const [cancelTarget, setCancelTarget] = useState<TowerPreAttendanceItem | null>(null)
  const cancelDialog = useRef<HTMLDialogElement>(null)
  const formHeading = useRef<HTMLHeadingElement>(null)
  const prescriptionDetails = useRef<HTMLDetailsElement>(null)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  const [lastQueue,setLastQueue]=useState(initialQueue)
  if(lastQueue!==initialQueue){
    setLastQueue(initialQueue)
    setQueue(initialQueue)
    setMore(initialQueue.length===50)
  }

  useEffect(() => {
    if (!editingId) return
    if (prescriptionDetails.current) prescriptionDetails.current.open = true
    formHeading.current?.focus()
  }, [editingId])

  useEffect(() => {
    if (cancelTarget && !cancelDialog.current?.open) cancelDialog.current?.showModal()
  }, [cancelTarget])

  function syncQueue(nextQueue: TowerPreAttendanceItem[]) {
    setQueue(nextQueue)
    onQueueCountChange?.(nextQueue.filter((item) => item.status === 'queued'||item.revisionPending).length)
  }

  async function refreshQueue(append=false) {
    setRefreshingQueue(true)
    try {
      const result = await listTowerPreAttendances(append?queue.length:0)
      if (result.success && result.data) {
        setMore(result.data.length===50)
        syncQueue(append ? [...queue,...result.data.filter(next=>!queue.some(row=>row.id===next.id))] : result.data)
      }
      else setMessage({ type: 'err', text: result.message })
    } catch {
      setMessage({ type: 'err', text: 'Não foi possível atualizar a fila. Tente novamente.' })
    } finally {
      setRefreshingQueue(false)
    }
  }

  function handleCustomerSearch(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    void fetchCustomers(() => searchTowerPortalCustomers(customerSearch), result => {
      if (!result.success || !result.data) setMessage({ type: 'err', text: result.message })
      else setCustomers(result.data)
    }, () => setMessage({ type: 'err', text: 'Não foi possível buscar clientes. Tente novamente.' }))
  }

  async function handleQuickCreate(event: React.FormEvent) {
    event.preventDefault()
    if (creatingCustomer) return
    setMessage(null)
    setCreatingCustomer(true)
    try {
      const result = await quickCreateTowerPortalCustomer({ fullName: quickName, mobilePhone: quickPhone })
      if (!result.success || !result.data) {
        setMessage({ type: 'err', text: result.message })
        return
      }
      const customer = result.data
      setCustomers(previous => [customer, ...previous.filter(item => item.id !== customer.id)])
      setSelectedCustomer(customer)
      setQuickName('')
      setQuickPhone('')
      setShowQuickCreate(false)
      setMessage({ type: 'ok', text: result.message })
    } catch {
      setMessage({ type: 'err', text: 'Não foi possível cadastrar o cliente. Tente novamente.' })
    } finally {
      setCreatingCustomer(false)
    }
  }

  async function startEditing(item: TowerPreAttendanceItem) {
    if (item.status==='cancelled'||(item.status==='downloaded'&&!item.interviewRevision)) return
    if ((advanced || editingId) && !window.confirm('Descartar o formulário aberto e carregar este atendimento?')) return
    let value:Interview|null=null
    if(item.interviewRevision){
      setBusyItemId(item.id)
      try {value=await loadInterview(item.id,item.updatedAt)} catch {value=null}
      finally {setBusyItemId(null)}
      if(!value){setMessage({type:'err',text:'Não foi possível abrir a entrevista. Atualize a fila e tente novamente.'});return}
    }
    setOriginal(item)
    setInterview(value||blankInterview())
    setAdvanced(!!value)
    setShowQuickCreate(false)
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
    setAdvanced(false)
    setInterview(blankInterview())
    setOriginal(null)
    setEditingId(null)
    setPrescription({ ...EMPTY_PRESCRIPTION })
    setNotes('')
    if (prescriptionDetails.current) prescriptionDetails.current.open = false
  }

  async function storeAdvanced(draft:boolean){
    if(!selectedCustomer || submitting || busyItemId || refreshingQueue) return
    setSubmitting(true)
    try {
      const result=await saveInterview({
        id:editingId,expectedUpdatedAt:original?.updatedAt??null,customerId:selectedCustomer.id,draft,
        interview,prescription:toPrescriptionInput(prescription),notes,
      })
      if(result.success){
        resetForm()
        setSelectedCustomer(null)
        setQueueFilter(draft?'draft':original?.status==='downloaded'?'downloaded':'queued')
        await refreshQueue()
      }
      setMessage({type:result.success?'ok':'err',submission:true,text:result.message})
    } catch {setMessage({type:'err',submission:true,text:'Falha na conexão. Confira a fila antes de reenviar.'})}
    finally {setSubmitting(false)}
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting || refreshingQueue || busyItemId) return
    if(advanced) return storeAdvanced(false)
    setMessage(null)
    if (!editingId && !selectedCustomer) {
      setMessage({ submission: true, type: 'err', text: 'Selecione ou cadastre um cliente antes de enviar para a Torre.' })
      return
    }

    setSubmitting(true)
    try {
      if (editingId) {
        const result = await updateTowerPreAttendance({
          id: editingId,
          prescription: toPrescriptionInput(prescription),
          notes,
        })
        if (!result.success) {
          await refreshQueue()
          setMessage({ submission: true, type: 'err', text: result.message })
          return
        }
        await refreshQueue()
        resetForm()
        setSelectedCustomer(null)
        setMessage({ submission: true, type: 'ok', text: result.message })
        return
      }

      const result = await createTowerPreAttendance({
        customerId: selectedCustomer!.id,
        prescription: toPrescriptionInput(prescription),
        notes,
      })
      if (!result.success || !result.data) {
        setMessage({ submission: true, type: 'err', text: result.message })
        return
      }
      syncQueue([result.data, ...queue])
      resetForm()
      setSelectedCustomer(null)
      setQueueFilter('queued')
      setMessage({ submission: true, type: 'ok', text: result.message })
    } catch {
      setMessage({ submission: true, type: 'err', text: 'Não foi possível salvar o pré-atendimento. Tente novamente.' })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCancel(id: string) {
    setBusyItemId(id)
    setMessage(null)
    try {
      const result = await cancelTowerPreAttendance(id)
      setMessage({ type: result.success ? 'ok' : 'err', text: result.message })
      await refreshQueue()
      if (editingId === id) {
        resetForm()
        setSelectedCustomer(null)
      }
    } catch {
      setMessage({ type: 'err', text: 'Não foi possível cancelar o envio. Tente novamente.' })
    } finally {
      setBusyItemId(null)
    }
  }

  const feedback = message && (
    <p role={message.type === 'err' ? 'alert' : 'status'} className={`rounded-xl border px-3.5 py-3 text-sm ${message.type === 'ok'
      ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
      : 'border-amber-300/25 bg-amber-300/10 text-amber-100'}`}>
      {message.text}
    </p>
  )

  const busy = submitting || !!busyItemId || refreshingQueue
  const filteredQueue = queueFilter === 'all' ? queue : queue.filter(item => item.status === queueFilter)
  const hasPrescription = Object.values(prescription).some(hasPrescriptionValue)
  let pending:string[]=[]
  if(advanced){
    try {pending=pendingInterview(interview,normalizePrescriptionInput(toPrescriptionInput(prescription)))}
    catch {pending=['valores da receita']}
    if(!selectedCustomer) pending.unshift('cliente')
  }
  const queueFilters = [
    { id:'draft',label:'Rascunhos' },
    { id: 'all', label: 'Todos' },
    { id: 'queued', label: 'Na fila' },
    { id: 'downloaded', label: 'Baixados' },
    { id: 'cancelled', label: 'Cancelados' },
  ] as const

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <section aria-labelledby="tower-composer-title" className={'min-w-0 rounded-2xl border border-slate-800 bg-slate-900/70 '+(advanced?'lg:col-span-2':'')}>
        <div className="flex items-center gap-3 border-b border-slate-800 p-4 sm:px-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cyan-300/10 text-cyan-200">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 ref={formHeading} tabIndex={-1} id="tower-composer-title" className="font-bold text-white focus:outline-none">
              {editingId ? 'Editar pré-atendimento' : 'Preparar envio'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">{editingId ? 'Atualize o grau ou a observação.' : 'Selecione o cliente e inclua os dados que tiver.'}</p>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          {!message?.submission && feedback}
          <div role="group" aria-label="Modalidade" className="flex flex-wrap gap-2">
            {['Convencional','Indicação avançada'].map((label,i)=><button key={label} type="button" aria-pressed={advanced===(i===1)}
              className={advanced===(i===1)?primaryButton:secondaryButton} disabled={busy||!!editingId}
              onClick={()=>{
                if(!i && advanced){
                  if(!window.confirm('Descartar apenas a entrevista e manter cliente, receita e observação?'))return
                  setInterview(blankInterview())
                }
                setAdvanced(i===1)
                if(prescriptionDetails.current) prescriptionDetails.current.open=i===1
              }}>{label}</button>)}
          </div>
          {advanced&&<p className="text-sm text-slate-300">Confirme a receita, o motivo e a finalidade. Explore só o que ajudar a entender este atendimento. O envio exige uma Torre compatível.</p>}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Cliente</h3>
              {!editingId && !selectedCustomer && (
                <button type="button" disabled={creatingCustomer} aria-expanded={showQuickCreate} onClick={() => setShowQuickCreate(previous => !previous)} className={secondaryButton}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {showQuickCreate ? 'Voltar à busca' : 'Cadastrar cliente'}
                </button>
              )}
            </div>
            {selectedCustomer ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-300/25 bg-cyan-300/10 p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <UserRound className="h-4 w-4 shrink-0 text-cyan-200" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold text-white">{selectedCustomer.fullName}</p>
                    <p className="mt-1 text-xs text-slate-300">{selectedCustomer.mobilePhone || selectedCustomer.phone || 'Sem telefone'}</p>
                  </div>
                </div>
                {!editingId && <button type="button" disabled={busy} onClick={() => {if(!advanced||window.confirm("Trocar de cliente e limpar os dados preenchidos?")){resetForm();setSelectedCustomer(null)}}} className={secondaryButton}>Trocar cliente</button>}
              </div>
            ) : showQuickCreate ? (
              <form onSubmit={handleQuickCreate} aria-busy={creatingCustomer} className="space-y-3 rounded-xl border border-slate-700 bg-slate-950/50 p-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <label className="text-sm text-slate-300">Nome completo
                    <input required minLength={3} autoComplete="name" value={quickName} onChange={event => setQuickName(event.target.value)} className={fieldStyle} />
                  </label>
                  <label className="text-sm text-slate-300">Celular com DDD
                    <input required minLength={8} autoComplete="tel-national" type="tel" value={quickPhone} onChange={event => setQuickPhone(event.target.value)} className={fieldStyle} />
                  </label>
                </div>
                <button type="submit" disabled={creatingCustomer} className={primaryButton}>
                  {creatingCustomer ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                  {creatingCustomer ? 'Cadastrando…' : 'Cadastrar e selecionar'}
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handleCustomerSearch} className="flex flex-wrap gap-2">
                  <label className="flex min-w-0 flex-[1_1_12rem] items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 focus-within:border-cyan-300/60">
                    <span className="sr-only">Buscar cliente por nome ou telefone</span>
                    <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <input type="search" value={customerSearch} onChange={event => setCustomerSearch(event.target.value)} placeholder="Nome ou celular do cliente" className="min-h-11 w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-slate-400" />
                  </label>
                  <button type="submit" disabled={searching} className={secondaryButton}>{searching ? 'Buscando…' : 'Buscar'}</button>
                </form>
                <div aria-busy={searching} className="max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/40 p-1">
                  {customers.map(customer => (
                    <button key={customer.id} type="button" onClick={() => setSelectedCustomer(customer)} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-800/70 ${focusStyle}`}>
                      <span className="min-w-0 flex-1 break-words text-sm font-semibold text-white">{customer.fullName}</span>
                      <span className="text-xs text-slate-400">{customer.mobilePhone || customer.phone || 'Sem telefone'}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-cyan-200" aria-hidden="true" />
                    </button>
                  ))}
                  {!customers.length && <p role="status" className="px-3 py-4 text-sm text-slate-400">Nenhum cliente encontrado.</p>}
                </div>
              </>
            )}
          </div>

          <div className={advanced?'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.48fr)]':''}>
          <form onKeyDown={e=>{if(advanced&&e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()}} onSubmit={handleSubmit} className="space-y-4 border-t border-slate-800 pt-4" aria-busy={submitting}>
            <fieldset disabled={busy} className="min-w-0 space-y-4">
            <details ref={prescriptionDetails} className="rounded-xl border border-slate-800 bg-slate-950/50">
              <summary className={`cursor-pointer rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-200 hover:text-white ${focusStyle}`}>
                <span className="ml-1">{advanced?'Receita *':'Receita (opcional)'}</span>
                {hasPrescription && <span className="ml-2 text-xs font-normal text-cyan-200">Preenchida</span>}
              </summary>
              <div className="space-y-4 px-3.5 pb-4">
                {([['od', 'Olho direito'], ['oe', 'Olho esquerdo']] as const).map(([eye, label]) => (
                  <fieldset key={eye}>
                    <legend className="mb-1 text-xs font-semibold text-cyan-200">{label}</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {([['Sphere', 'Esférico'], ['Cylinder', 'Cilíndrico'], ['Axis', 'Eixo']] as const).map(([kind, fieldLabel]) => {
                        const key = `${eye}${kind}` as const
                        return <Field key={key} kind={kind} name={kind === 'Cylinder' ? eye + '_cilindrico' : key} label={fieldLabel} value={prescription[key]} onChange={value => setPrescription(previous => ({ ...previous, [key]: value }))} />
                      })}
                    </div>
                  </fieldset>
                ))}
                <div className="max-w-[10rem]">
                  <Field kind="Addition" name="addition" label="Adição" value={prescription.addition} onChange={value => setPrescription(previous => ({ ...previous, addition: value }))} />
                </div>
              </div>
            </details>

            {advanced&&<AdvancedInterview key={editingId||'new'} value={interview} onChange={v=>setInterview(filterAnswers(v))}/>}
            <label className="block text-sm text-slate-300">
              Observação para o consultor <span className="text-slate-400">(opcional)</span>
              <textarea rows={3} maxLength={600} value={notes} onChange={event => setNotes(event.target.value)} placeholder="O que é importante lembrar durante o atendimento?" className={`${fieldStyle} resize-y py-2.5`} />
              <span className="mt-1 block text-right text-xs tabular-nums text-slate-400">{notes.length}/600</span>
            </label>
            </fieldset>
            <div className="flex flex-wrap items-center gap-2">
              {advanced&&(!editingId||original?.status==='draft')&&<button type="button" disabled={busy||!selectedCustomer} className={secondaryButton} onClick={()=>void storeAdvanced(true)}>Salvar rascunho</button>}
              <button type="submit" disabled={busy || !selectedCustomer || pending.length>0} className={primaryButton}>
                {submitting ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                {submitting ? 'Salvando…' : original?.status==='downloaded'?'Enviar revisão':editingId && original?.status!=='draft' ? 'Salvar alterações' : 'Enviar para a Torre'}
              </button>
              {(editingId || advanced) && (
                <button type="button" disabled={submitting} onClick={() => { resetForm(); setSelectedCustomer(null) }} className={secondaryButton}>Cancelar edição</button>
              )}
              {!selectedCustomer && <p className="text-xs text-slate-400">Selecione um cliente para enviar.</p>}
            </div>
          </form>
          {advanced&&<InterviewSummary v={interview} pending={pending}/>}
          </div>
          {message?.submission && feedback}
        </div>
      </section>

      <section aria-label="Fila de pré-atendimentos" aria-busy={refreshingQueue} className={'min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 '+(advanced?'lg:col-span-2':'')}>
        <div className="space-y-3 border-b border-slate-800 p-4 sm:px-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white">Fila de envios</h2>
              <p role="status" className="mt-1 text-sm text-slate-400">{filteredQueue.length} {filteredQueue.length === 1 ? 'envio' : 'envios'}</p>
            </div>
            <button type="button" disabled={busy} onClick={() => { setMessage(null); void refreshQueue() }} className={secondaryButton}>
              <RefreshCw className={`h-4 w-4 ${refreshingQueue ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
              {refreshingQueue ? 'Atualizando…' : 'Atualizar fila'}
            </button>
          </div>
          <div role="group" aria-label="Situação do envio" className="flex flex-wrap gap-1">
            {queueFilters.map(filter => {
              const current = queueFilter === filter.id
              const count = filter.id === 'all' ? queue.length : queue.filter(item => item.status === filter.id).length
              return (
                <button key={filter.id} type="button" aria-pressed={current} onClick={() => setQueueFilter(filter.id)} className={`min-h-9 rounded-lg border px-2.5 text-xs font-semibold ${focusStyle} ${current
                  ? 'border-cyan-300/35 bg-cyan-300/10 text-cyan-100'
                  : 'border-transparent text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  {filter.label} <span className="ml-0.5 tabular-nums">{count}</span>
                </button>
              )
            })}
          </div>
        </div>

        {more&&<button type="button" className={secondaryButton+' mx-4 mb-3'} disabled={busy}
          onClick={()=>void refreshQueue(true)}>Carregar envios anteriores</button>}
        {filteredQueue.length ? (
          <ol className="max-h-[39rem] divide-y divide-slate-800 overflow-y-auto">
            {filteredQueue.map(item => {
              const queued = item.status === 'queued'
              const downloaded = item.status === 'downloaded'
              const Icon = queued ? Send : downloaded ? Lock : X
              return (
                <li key={item.id} className={`p-4 sm:px-5 ${editingId === item.id ? 'bg-cyan-300/5' : ''}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-white">{item.customerName}</p>
                      <p className="mt-1 text-xs text-slate-400">{formatDateTime(item.createdAt)}{item.customerPhone ? ` · ${item.customerPhone}` : ''}</p>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${queued
                      ? 'bg-amber-300/10 text-amber-200'
                      : downloaded ? 'bg-emerald-300/10 text-emerald-200' : 'bg-slate-800 text-slate-300'}`}>
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {item.status==='draft'?'Rascunho':item.revisionPending?'Revisão pendente':queued ? 'Na fila' : downloaded ? 'Baixado' : 'Cancelado'}
                    </span>
                  </div>
                  {!!item.interviewRevision&&<p className="mt-2 text-xs font-semibold text-cyan-200">Indicação avançada · Revisão {item.interviewRevision}</p>}
                  {item.prescriptionSnapshot && (
                    <p className="mt-2 text-xs tabular-nums text-cyan-200">
                      OD {formatDegree(item.prescriptionSnapshot.od?.sphere)} / {formatDegree(item.prescriptionSnapshot.od?.cylinder)}
                      {' · OE '}{formatDegree(item.prescriptionSnapshot.oe?.sphere)} / {formatDegree(item.prescriptionSnapshot.oe?.cylinder)}
                      {item.prescriptionSnapshot.addition !== null ? ` · Adição ${formatDegree(item.prescriptionSnapshot.addition)}` : ''}
                    </p>
                  )}
                  {item.notes && <p className="mt-2 break-words text-sm text-slate-300">{item.notes}</p>}
                  {downloaded && <p className="mt-2 text-xs text-slate-400">Baixado pela Torre em {formatDateTime(item.downloadedAt)}</p>}
                  {(queued||item.status==='draft'||(downloaded&&!!item.interviewRevision)) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={busy || creatingCustomer} onClick={() => startEditing(item)} className={secondaryButton} aria-label={`Editar envio de ${item.customerName}`}>
                        <Edit3 className="h-4 w-4" aria-hidden="true" /> {downloaded?'Revisar entrevista':item.status==='draft'?'Continuar':'Editar'}
                      </button>
                      {!downloaded&&<button type="button" disabled={busy} onClick={() => setCancelTarget(item)} className={`${secondaryButton} text-rose-200 hover:border-rose-400/50`} aria-label={`Cancelar envio de ${item.customerName}`}>
                        Cancelar envio
                      </button>}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="grid min-h-48 content-center justify-items-center gap-3 px-5 text-center">
            <CheckCircle2 className="h-6 w-6 text-cyan-200" aria-hidden="true" />
            <p className="text-sm text-slate-400">{queueFilter === 'all' ? 'Nenhum pré-atendimento enviado.' : 'Nenhum envio nessa situação.'}</p>
          </div>
        )}
      </section>

      <dialog ref={cancelDialog} onClose={() => setCancelTarget(null)} aria-labelledby="tower-confirm-title" aria-describedby="tower-confirm-description" className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white backdrop:bg-slate-950/80">
        <h2 id="tower-confirm-title" className="text-lg font-bold">Cancelar pré-atendimento?</h2>
        {cancelTarget && <p id="tower-confirm-description" className="mt-2 text-sm text-slate-300">O envio de <strong className="text-white">{cancelTarget.customerName}</strong> será retirado da fila da Torre.</p>}
        <form method="dialog" className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="submit" autoFocus className={secondaryButton}>Manter envio</button>
          <button type="button" className={`inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-300 px-4 text-sm font-bold text-slate-950 hover:bg-rose-200 ${focusStyle}`} onClick={() => {
            if (!cancelTarget) return
            const id = cancelTarget.id
            cancelDialog.current?.close()
            void handleCancel(id)
          }}>Confirmar cancelamento</button>
        </form>
      </dialog>
    </div>
  )
}

const focusStyle = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300'
const fieldStyle = `mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white placeholder:text-slate-400 ${focusStyle}`
const secondaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:bg-white/5 disabled:opacity-50 ${focusStyle}`
const primaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-50 ${focusStyle}`

function Field({ kind, name, label, value, onChange }: {
  kind: 'Sphere' | 'Cylinder' | 'Axis' | 'Addition'
  name: string
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const className = `${fieldStyle} tabular-nums`
  return (
    <label className="min-w-0 text-xs text-slate-300">
      {label}
      {kind === 'Axis' ? (
        <input name={name} inputMode="numeric" value={value} onChange={event => onChange(event.target.value)} className={className} />
      ) : (
        <DegreeInput name={name} value={value} onChange={onChange} className={className} />
      )}
    </label>
  )
}
