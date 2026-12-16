'use client'

import { useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ClipboardList, ShoppingBag, Trash2, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import type { preSalePage } from '@/lib/server/pre-sales'
import { changePreSale, type DraftOperation } from '@/lib/actions/pre-sales.actions'
import AddItemFormExperimental, { type CatalogLensPrefill } from './AddItemFormExperimental'
import { SectionCard, SimpleModal, SingleServiceOrderCard } from './VendaInterfaceExperimental'

type Page = NonNullable<Awaited<ReturnType<typeof preSalePage>>>
const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'})
const labels: Record<DraftOperation,string> = {
    promote:'Promover para venda',cancel:'Cancelar pré-atendimento',transfer:'Transferir para outro vendedor',
    item:'Adicionar produto',order:'Salvar OS',terms:'Salvar negociação',removeItem:'Remover produto',removeOrder:'Remover OS'
}
const button = 'rounded-xl border border-white/10 px-4 py-3 text-sm font-bold hover:bg-white/10 disabled:opacity-40'
const input = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-white'
const byKey = (a:{order_key:string},b:{order_key:string}) => Number(a.order_key)-Number(b.order_key)

export default function PreSaleWorkspace({page,initialCatalogLens}:{page:Page,initialCatalogLens:CatalogLensPrefill|null}) {
    const {draft:s,settings,employees,dependents,doctors} = page
    const router = useRouter()
    const [refreshing,refresh] = useTransition()
    const [saving,setSaving] = useState(false)
    const [product,setProduct] = useState(Boolean(initialCatalogLens))
    const [offer,setOffer] = useState(initialCatalogLens)
    const [collapsed,setCollapsed] = useState(false)
    const [editor,setEditor] = useState<number|null>(null)
    const [discount,setDiscount] = useState(String(s.discount))
    const [notes,setNotes] = useState(s.notes || '')
    const [operation,setOperation] = useState<DraftOperation>('item')
    const dialog = useRef<HTMLDialogElement>(null)
    const pending = useRef<((data:FormData|null)=>void)|null>(null)
    const busy = saving || refreshing
    const list = `/dashboard/loja/${s.store_id}/vendas?mode=negociacoes`
    const dirty = Number(discount)!==Number(s.discount) || notes!==(s.notes || '')
    const items = [...s.pre_sale_items].sort((a,b)=>Number(a.item_key)-Number(b.item_key))
    const orders = useMemo(()=>[...s.pre_sale_service_orders].sort(byKey).map(o=>({
        ...o.fields,id:Number(o.order_key),dependente_id:o.dependent_id,protocolo_fisico:o.protocol,
        links:((o.fields.links || []) as {item_id:string,uso:string}[]).map(l=>({venda_item_id:Number(l.item_id),uso_na_os:l.uso}))
    })),[s.pre_sale_service_orders])
    const total = items.reduce((n,i)=>n+Math.round(i.quantity*i.unit_price*100),0)/100
    const missing = s.stock_reservations.reduce((n,r)=>n+r.requested-r.held,0)
    const days = Math.floor((Date.now()-Date.parse(s.created_at))/86400000)
    const current = orders.find(o=>o.id===editor)

    async function run(op:DraftOperation,form=new FormData(),exit=false) {
        const failed = (message:string)=>({success:false,message,timestamp:Date.now()})
        if (busy || pending.current) return failed('Aguarde a operação atual.')
        if (dirty && op==='promote') return failed('Salve o desconto e as observações antes de promover.')
        setOperation(op)
        const auth = await new Promise<FormData|null>(resolve=>{
            pending.current=resolve
            dialog.current!.showModal()
        })
        if (!auth) return failed('')
        setSaving(true)
        try {
            if (op==='transfer') form.set('employee_id',String(auth.get('employee_id')))
            if (op==='cancel') form.set('reason',String(auth.get('reason') || ''))
            if (op==='terms') {
                form.set('discount',discount || '0')
                form.set('notes',notes)
            }
            const result = await changePreSale(s.store_id,s.id,s.revision,crypto.randomUUID(),String(auth.get('pin')),op,form)
            if (result.success) {
                toast.success(result.message)
                if (op==='item') { setProduct(false); setOffer(null) }
                if (op==='order') setEditor(null)
                refresh(()=>{
                    if (op==='cancel' || exit) router.replace(list)
                    else if (op==='promote' || (op==='item' && offer)) router.replace(`/dashboard/loja/${s.store_id}/vendas/${s.id}/experimental`)
                    router.refresh()
                })
            }
            return result
        } catch {
            return failed('Conexão interrompida. Reabra o atendimento na lista para conferir o resultado.')
        } finally { setSaving(false) }
    }
    async function action(op:DraftOperation,id?:string,exit=false) {
        const form = new FormData()
        if (id) form.set('id',id)
        const result = await run(op,form,exit)
        if (!result.success && result.message) toast.error(result.message)
    }
    function leave() {
        if (dirty) void action('terms',undefined,true)
        else router.push(list)
    }

    return <main className="flex h-[calc(100dvh-64px)] flex-col bg-slate-950 text-slate-100">
        <header className="flex flex-wrap items-center gap-4 border-b border-amber-400/30 bg-amber-400/10 px-6 py-4">
            <button onClick={leave} disabled={busy} className={button} aria-label="Voltar à lista"><ArrowLeft size={18}/></button>
            <div className="flex-1">
                <h1 className="text-lg font-black uppercase tracking-wider text-amber-300">Pré-atendimento #{s.id}</h1>
                <p className="text-sm">{s.customers.full_name} · {s.employees.full_name}</p>
            </div>
            <span className="text-sm text-amber-200">{days===0?'Iniciado hoje':days===1?'Há 1 dia':'Há '+days+' dias'}</span>
            {!s.employees.is_active && <button className={button} disabled={busy} onClick={()=>action('transfer')}>Vendedor inativo · Transferir</button>}
        </header>
        <div className="flex-1 overflow-y-auto bg-gradient-to-br from-amber-900/10 via-slate-900 to-slate-950 p-4 lg:p-6">
            <div className="mx-auto grid max-w-[1700px] gap-4 xl:grid-cols-2">
                <SectionCard compact title="Produtos" icon={ShoppingBag} theme="blue" onAdd={busy?undefined:()=>setProduct(true)}>
                    {!items.length && <p className="p-5 text-center text-sm text-slate-400">Adicione os produtos para reservar o estoque disponível.</p>}
                    {items.map(i=>{
                        const rows = s.stock_reservations.filter(r=>r.item_key===i.item_key)
                        return <div key={i.item_key} className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
                            <div className="min-w-0 flex-1">
                                <p className="font-bold">{i.description}</p>
                                <p className="text-xs text-slate-400">{i.quantity} × {money.format(i.unit_price)} · {i.unit}</p>
                                {rows.map(r=><p key={r.order_key+':'+r.eye} className={r.requested>r.held?'text-xs text-amber-300':'text-xs text-emerald-300'}>
                                    {r.eye && r.eye+' · '}Reservado {r.held} de {r.requested}{r.requested>r.held && ' · A providenciar '+(r.requested-r.held)}
                                </p>)}
                            </div>
                            <strong>{money.format(i.quantity*i.unit_price)}</strong>
                            <button disabled={busy} aria-label={'Remover '+i.description} className="p-2 text-rose-300" onClick={()=>action('removeItem',i.item_key)}><Trash2 size={16}/></button>
                        </div>
                    })}
                </SectionCard>
                <SectionCard compact title="OS" icon={Wrench} onAdd={busy || (settings?.service_order_mode==='single' && orders.length) ? undefined : ()=>{setCollapsed(false);setEditor(0)}}>
                    {!orders.length && <p className="p-5 text-center text-sm text-slate-400">Prepare a receita, as medidas e o protocolo. A produção começa após a promoção.</p>}
                    {orders.map((o,n)=><div key={o.id} className="flex items-center gap-2 border-b border-white/10 p-3">
                        <button className="flex-1 text-left" disabled={busy} onClick={()=>{setCollapsed(false);setEditor(o.id)}}>
                            <strong>OS {n+1} · {o.protocolo_fisico || 'Sem protocolo'}</strong>
                            <p className="text-xs text-slate-400">{dependents.find(d=>d.id===o.dependente_id)?.full_name || s.customers.full_name} · Editar</p>
                        </button>
                        <button disabled={busy} className="p-2 text-rose-300" aria-label="Remover OS" onClick={()=>action('removeOrder',String(o.id))}><Trash2 size={16}/></button>
                    </div>)}
                </SectionCard>
                <section className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-5 xl:col-span-2">
                    <h2 className="flex items-center gap-2 font-bold text-amber-200"><ClipboardList size={18}/> Negociação</h2>
                    <div className="grid gap-3 text-sm sm:grid-cols-[1fr_12rem_auto] sm:items-end">
                        <label>Observações<input className={input} value={notes} maxLength={5000} onChange={e=>setNotes(e.target.value)}/></label>
                        <label>Desconto (R$)<input className={input} type="number" min="0" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label>
                        <button className={button} disabled={busy || !dirty} onClick={()=>action('terms')}>Salvar alterações</button>
                    </div>
                    {missing>0 && <p className="text-sm text-amber-300">Unidades a providenciar: {missing}. É possível continuar sem saldo.</p>}
                </section>
            </div>
        </div>
        <footer className="flex flex-wrap items-center gap-3 border-t border-amber-400/30 bg-slate-900 px-5 py-4">
            <button className={button+' text-rose-300'} disabled={busy} onClick={()=>action('cancel')}>Cancelar pré-atendimento</button>
            <strong className="ml-auto text-xl">{money.format(total-Number(discount))}</strong>
            <button className={button} disabled={busy} onClick={leave}>Salvar e sair</button>
            <button className={button+' bg-emerald-600 hover:bg-emerald-500'} disabled={busy || total<=Number(discount) || !s.employees.is_active} onClick={()=>action('promote')}>Promover para venda</button>
        </footer>
        <SimpleModal isOpen={product} onClose={()=>{setProduct(false);setOffer(null)}} title="Adicionar produto" productLayout>
            <AddItemFormExperimental vendaId={s.id} storeId={s.store_id} disabled={busy} lensSaleUnitMode={settings?.lens_sale_unit_mode===true}
                initialCatalogLens={offer} onItemAdded={async()=>{}} saveItem={(_,form)=>run('item',form)} />
        </SimpleModal>
        {editor!==null && <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/95 p-4">
            <div className="mx-auto max-w-7xl rounded-2xl border border-amber-300/20 bg-slate-900 p-4">
                <button disabled={busy} className={button} onClick={()=>setEditor(null)}>Voltar sem salvar</button>
                <SingleServiceOrderCard key={editor} venda={s} customer={s.customers} employees={employees} dependentes={dependents} oftalmologistas={doctors}
                    vendaItens={items.map(i=>({id:Number(i.item_key),item_tipo:i.kind,descricao:i.description,quantidade:i.quantity,unidade:i.unit}))}
                    serviceOrders={orders} serviceOrder={current} orderCount={orders.length} orderIndex={orders.findIndex(o=>o.id===editor)}
                    onPreviousOrder={()=>current && setEditor(orders[(orders.indexOf(current)+orders.length-1)%orders.length].id)}
                    onNextOrder={()=>current && setEditor(orders[(orders.indexOf(current)+1)%orders.length].id)}
                    isCollapsed={collapsed} onToggleCollapsed={()=>setCollapsed(c=>!c)} disabled={busy}
                    onDataReload={async()=>{}} onCancelDraft={()=>setEditor(null)} draftAction={(_,form)=>run('order',form)} />
            </div>
        </div>}
        <dialog ref={dialog} className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-amber-400/25 bg-slate-900 p-6 text-white backdrop:bg-black/75"
            onClose={event=>{event.currentTarget.querySelector("form")?.reset();pending.current?.(null);pending.current=null}}>
            <form className="space-y-4" onSubmit={event=>{
                event.preventDefault()
                pending.current?.(new FormData(event.currentTarget))
                pending.current=null
                event.currentTarget.reset()
                dialog.current?.close()
            }}>
                <h2 className="text-lg font-bold text-amber-200">{labels[operation]}</h2>
                <p className="text-sm">{s.customers.full_name} · #{s.id}</p>
                {operation==='promote' && <p>Venda de {money.format(total-Number(discount))} para {s.employees.full_name}. Unidades a providenciar: {missing}.</p>}
                {operation==='cancel' && <label className="block text-sm">As reservas serão liberadas e as receitas preservadas.<input className={input} name="reason" placeholder="Motivo do cancelamento"/></label>}
                {operation==='transfer' && <select className={input} required name="employee_id"><option value="">Escolha o vendedor</option>
                    {employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select>}
                <label className="block text-sm">{operation==='transfer'?'PIN do gerente':'PIN do funcionário'}
                    <input className={input} type="password" inputMode="numeric" name="pin" autoFocus autoComplete="off" required pattern="[0-9]{4,6}" maxLength={6}/></label>
                <div className="flex justify-end gap-2">
                    <button type="button" className={button} onClick={()=>dialog.current?.close()}>Voltar</button>
                    <button className={button+' bg-amber-500 text-slate-950 hover:bg-amber-400'}>Confirmar</button>
                </div>
            </form>
        </dialog>
    </main>
}
