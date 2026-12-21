'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { getNewSaleBillingGuard } from '@/lib/billing/billing-guard'
import { catalogSaleUnit } from '@/lib/server/catalog-sale-unit'
import { calcularERegistrarComissao } from '@/lib/server/commission-calculation'
import { preSaleActor, readPreSale, writePreSale, type DraftData, type PreSaleItem, type PreSaleOrder } from '@/lib/server/pre-sales'
import { operationalAccess } from '@/lib/server/operational-store'
import { checkLensStock } from './stock.actions'
import { atualizarRankingCliente } from './vendas.actions'

export async function catalogPreSales(storeId:number) {
    const {db,tenantId} = await operationalAccess({storeId})
    const {data,error} = await (db as any).from('pre_sales').select('id,created_at,customers(full_name)')
        .eq('tenant_id',tenantId).eq('store_id',storeId).eq('status','open').order('created_at',{ascending:false})
    if (error) throw new Error('Falha ao listar negociações.')
    return data.map((row:{id:number})=>({...row,preSale:true}))
}

const itemSchema = z.object({
    item_tipo: z.enum(['Armacao','Solar','Lente','Servico','Tratamento','Outro']),
    descricao: z.string().trim().min(1).max(500),
    quantidade: z.coerce.number().int().positive().max(10000),
    valor_unitario: z.coerce.number().nonnegative().finite(),
    unidade: z.enum(['Par','Unidade']),
})
const linkSchema = z.array(z.object({ item_id:z.coerce.string().regex(/^\d+$/), uso:z.enum(['armacao','lente_od','lente_oe']) })).max(3)

async function parseItem(storeId:number, form:FormData, key:string): Promise<PreSaleItem> {
    const item = itemSchema.parse(Object.fromEntries(form))
    const kind = item.item_tipo
    const product = Number(form.get(kind==='Lente' ? 'lente_id' : kind==='Tratamento' ? 'tratamento_id' : 'armacao_id')) || undefined
    const raw = form.get('catalog_offer_snapshot')
    const offer = raw ? z.object({globalOfferId:z.string().min(1),displayName:z.string(),originalPrice:z.number().nonnegative(),
        laboratorio:z.string().nullish(),versao:z.string().nullish()}).parse(JSON.parse(String(raw))) : null
    if (offer) {
        const unit = await catalogSaleUnit(storeId,offer.globalOfferId)
        if (!unit || kind!=='Lente' || product || (unit==='pair_only' && item.unidade!=='Par')) throw Error('Revise a oferta e a unidade de venda da lente.')
    } else if (!product && !['Servico','Outro'].includes(kind)) throw Error('Selecione o produto da loja.')
    const {db,tenantId} = await operationalAccess({storeId})
    const {data,error} = await (db as any).from('stores').select('settings').eq('id',storeId).eq('tenant_id',tenantId).single()
    if (error) throw Error('Não foi possível ler a configuração da loja.')
    const split = !offer && kind==='Lente' && data.settings?.lens_sale_unit_mode===true
    const price = split ? item.valor_unitario/2 : item.valor_unitario
    return {key,kind,product_id:product,description:item.descricao,quantity:split?2:item.quantidade,
        unit:split?'Unidade':item.unidade,unit_price:price,details:{
            original_price:offer?.originalPrice ?? price, lens_sale_unit_mode:split,
            ...(offer && {catalog_offer:{ source:'price_table',global_offer_id:offer.globalOfferId,display_name:offer.displayName,
                laboratorio:offer.laboratorio,versao:offer.versao,original_price:offer.originalPrice,applied_price:price }})
        }}
}

function parseOrder(form:FormData, previous:PreSaleOrder|undefined, key:string, items:PreSaleItem[]): PreSaleOrder {
    const links = linkSchema.parse(JSON.parse(String(form.get('item_links_json') || '[]')))
    if (new Set(links.map(link=>link.uso)).size!==links.length) throw Error('Vínculos duplicados na OS.')
    for (const link of links) {
        const item = items.find(i=>i.key===link.item_id)
        if (!item || !(link.uso==='armacao' ? ['Solar','Armacao'].includes(item.kind) : item.kind==='Lente')) throw Error('Produto inválido na OS.')
    }
    const fields: Record<string, unknown> = {links,armacao_com_cliente:form.has('armacao_com_cliente'),
        evaluation_id:previous?.fields.evaluation_id}
    for (const name of ["oftalmologista_id","data_receita","receita_longe_od_esferico","receita_longe_od_cilindrico","receita_longe_od_eixo","receita_longe_oe_esferico","receita_longe_oe_cilindrico","receita_longe_oe_eixo","receita_perto_od_esferico","receita_perto_od_cilindrico","receita_perto_od_eixo","receita_perto_oe_esferico","receita_perto_oe_cilindrico","receita_perto_oe_eixo","receita_adicao","medida_dnp_od","medida_dnp_oe","medida_altura_od","medida_altura_oe","medida_diametro_od","medida_diametro_oe","medida_horizontal","medida_vertical","medida_diagonal","medida_ponte","obs_os","dt_prometido_para"]) {
        const value = String(form.get(name) ?? '').trim()
        fields[name] = !value || value==='-' || value==='+' ? null : value
    }
    const laboratory = Number(form.get('laboratorio_id'))
    if (Number.isSafeInteger(laboratory) && laboratory>0) fields.laboratorio_id=laboratory
    if (form.get('laboratorio_id') === '') fields.laboratorio_id = null
    if (form.has('lab_nome')) fields.lab_nome = String(form.get('lab_nome') ?? '').trim() || null
    if (!form.has('lab_nome') && !form.has('laboratorio_id')) {
        fields.lab_nome = previous?.fields.lab_nome
        fields.laboratorio_id = previous?.fields.laboratorio_id
    }
    if (fields.dt_prometido_para) fields.dt_prometido_para += 'T12:00:00-03:00'
    const dependent = Number(form.get('dependente_id')) || undefined
    return {key, fields, protocol:String(form.get('protocolo_fisico') || '').trim() || undefined,
        dependent_id:dependent, prescription_id:Number(form.get('manual_prescription_id')) ||
            ((previous?.dependent_id || undefined)===dependent ? previous?.prescription_id : undefined)}
}

// A consulta normal só vê o saldo livre. Reaproveite a própria variante já separada
// quando o produto e os dados ópticos daquele olho não mudaram.
async function bindEyes(sale:DraftData, items:PreSaleItem[], orders:PreSaleOrder[]) {
    for (const order of orders) {
        for (const link of linkSchema.parse(order.fields.links ?? [])) {
            const item = items.find(i=>i.key===link.item_id)
            if (!item) throw Error('Desvincule o produto da OS antes de removê-lo.')
            if (link.uso==='armacao') continue
            const eye = link.uso==='lente_od'?'OD':'OE'
            const before = sale.pre_sale_service_orders.find(o=>o.order_key===order.key)
            const prefix = 'receita_longe_' + eye.toLowerCase() + '_'
            const unchanged = [prefix+'esferico',prefix+'cilindrico',prefix+'eixo','receita_adicao']
                .every(k=>before?.fields[k]===order.fields[k])
            const held = unchanged && sale.stock_reservations.find(r=>r.order_key===order.key && r.eye===eye && r.item_key===item.key && r.held)
            let variant = held ? held.variant_id ?? undefined : undefined
            const degree = (key:string) => {
                const raw = String(order.fields[key] ?? '').replace(',','.')
                return raw && Number.isFinite(Number(raw)) ? Number(raw) : null
            }
            const sphere = degree(prefix+'esferico')
            if (!variant && item.product_id && sphere!==null) {
                const matches = await checkLensStock(sale.store_id,sphere,degree(prefix+'cilindrico') ?? 0,item.product_id,
                    degree('receita_adicao'),eye,degree(prefix+'eixo'))
                variant = matches.exact.find(match=>match.product_id===item.product_id && match.match_type==='gold')?.variant_id
            }
            item.eyes ??= []
            item.eyes.push({eye,order_key:order.key,variant_id:variant})
            if (item.eyes.length>item.quantity*(item.unit==='Par'?2:1)) throw Error('Quantidade de lentes insuficiente para os olhos vinculados.')
        }
    }
}

export type DraftOperation = 'item'|'order'|'removeItem'|'removeOrder'|'terms'|'cancel'|'transfer'|'promote'
export async function changePreSale(storeId:number,id:number,revision:number,request:string,pin:string,op:DraftOperation,form:FormData) {
    const path = `/dashboard/loja/${storeId}/vendas`
    try {
        if (!Number.isSafeInteger(id) || !Number.isSafeInteger(revision) || !z.string().uuid().safeParse(request).success)
            throw Error('Identificação do atendimento inválida.')
        const existing = {id,revision}
        let message = 'Pré-atendimento salvo.'
        if (op==='promote') {
            const {db,user,actor} = await preSaleActor(storeId,pin)
            const guard = await getNewSaleBillingGuard(storeId)
            if (guard.blocked) throw Error(guard.message || 'Novas vendas bloqueadas para a loja.')
            const {data,error} = await (db as any).rpc('promote_pre_sale',{p_user:user.id,p_store:storeId,p_actor:actor.id,p_id:id,p_revision:revision,p_request:request})
            if (error || data?.id!==id) throw Error(error?.message || 'Confira o histórico antes de tentar novamente.')
            message = 'Venda aberta.'
            if (!data.replayed) {
                const effects = await Promise.allSettled([calcularERegistrarComissao(id),atualizarRankingCliente(String(data.customer_id))])
                if (effects.some(e=>e.status==='rejected')) message='Venda aberta. Confira a comissão e o ranking.'
            }
        } else if (op==='cancel' || op==='transfer') {
            await writePreSale(storeId,request,pin,op==='cancel'
                ? {...existing,action:'cancel',reason:String(form.get('reason')||'').trim().slice(0,500)}
                : {...existing,action:'transfer',employee_id:Number(form.get('employee_id'))})
            message = op==='cancel'?'Atendimento cancelado. Reservas liberadas.':'Vendedor atualizado.'
        } else {
            const sale = await readPreSale(storeId,id)
            if (!sale || sale.revision!==revision) throw Error('Este atendimento mudou. Recarregue antes de continuar.')
            const items:PreSaleItem[] = sale.pre_sale_items.map(i=>({key:i.item_key,kind:i.kind,description:i.description,
                product_id:i.product_id,quantity:i.quantity,unit_price:i.unit_price,unit:i.unit,details:i.details,
                variant_id:sale.stock_reservations.find(r=>r.item_key===i.item_key && !r.eye)?.variant_id ?? undefined}))
            const orders:PreSaleOrder[] = sale.pre_sale_service_orders.map(o=>({key:o.order_key,protocol:o.protocol,
                dependent_id:o.dependent_id,prescription_id:o.prescription_id,fields:o.fields}))
            const key = String(form.get('id')||'')
            const next = String(revision+1)
            let discount = Number(sale.discount)
            let notes = sale.notes ?? ''
            if (op==='item') items.push(await parseItem(storeId,form,next))
            else if (op==='terms') {
                discount = z.coerce.number().nonnegative().finite().parse(form.get('discount'))
                notes = String(form.get('notes')||'').trim().slice(0,5000)
            } else if (op==='removeItem') {
                const index = items.findIndex(i=>i.key===key)
                if (index<0) throw Error('Produto não encontrado.')
                items.splice(index,1)
            } else if (op==='order' || op==='removeOrder') {
                const index = orders.findIndex(o=>o.key===key)
                if ((key || op==='removeOrder') && index<0) throw Error('OS não encontrada.')
                if (op==='removeOrder') {
                    if (orders[index].fields.evaluation_id) throw Error('Mantenha a OS vinculada à avaliação.')
                    orders.splice(index,1)
                } else orders[index<0 ? orders.length : index] = parseOrder(form,orders[index],key||next,items)
            } else throw Error('Operação inválida.')
            if (Math.round(discount*100)>items.reduce((n,i)=>n+Math.round(i.quantity*i.unit_price*100),0))
                throw Error('Reduza o desconto para não ultrapassar o total dos produtos.')
            await bindEyes(sale,items,orders)
            const result = await writePreSale(storeId,request,pin,{...existing,action:'save',customer_id:sale.customer_id,items,orders,discount,notes})
            if (result.missing) message = `Salvo. Unidades a providenciar: ${result.missing}.`
        }
        revalidatePath(path,'layout')
        revalidatePath(`/dashboard/loja/${storeId}`)
        return {success:true,message,timestamp:Date.now()}
    } catch(error) {
        return {success:false,message:error instanceof z.ZodError ? 'Confira os dados informados.' :
            error instanceof Error ? error.message : 'Erro ao salvar o atendimento.',timestamp:Date.now()}
    }
}
