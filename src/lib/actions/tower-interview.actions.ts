'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizeTowerPortalSession } from '@/lib/auth/tower-portal'
import type { Database } from '@/lib/database.types'
import { filterAnswers, interviewSchema, pendingInterview, type Interview } from '@/lib/tower/advanced-interview'
import { normalizePhoneDigits, normalizePrescriptionInput, type TowerPrescriptionFormInput } from '@/lib/tower/pre-attendance-contract'

type Tables = Pick<Database['public']['Tables'],'tower_pre_attendances'> & {
  customers: {
    Row: {id:number; tenant_id:string; store_id:number; full_name:string; fone_movel:string|null}
    Insert: never
    Update: never
    Relationships: []
  }
}
function storeDb(){
  return createAdminClient({noStore:true}) as unknown as SupabaseClient<{
    public:{Tables:Tables; Views:Record<never,never>; Functions:Record<never,never>}
  }>
}

export async function loadInterview(id:string,updatedAt:string){
  const auth=await authorizeTowerPortalSession()
  if(!auth.ok || !z.string().uuid().safeParse(id).success) return null
  const {data}=await storeDb().from('tower_pre_attendances').select('interview')
    .match({id,tenant_id:auth.tenantId,store_id:auth.storeId,updated_at:updatedAt})
    .neq('status','cancelled').maybeSingle()
  const parsed=interviewSchema.safeParse(data?.interview)
  return parsed.success ? parsed.data : null
}

export async function saveInterview(input:{
  id:string|null; expectedUpdatedAt:string|null; customerId:number; draft:boolean
  prescription:TowerPrescriptionFormInput; notes:string; interview:Interview
}){
  const auth=await authorizeTowerPortalSession()
  if(!auth.ok) return {success:false,message:auth.message}
  const fail=(message:string)=>({success:false,message})
  const parsed=interviewSchema.safeParse(input.interview)
  if(!parsed.success) return fail('Revise a idade, o tamanho dos textos e as respostas da entrevista.')
  if(!Number.isSafeInteger(input.customerId) || typeof input.notes!=='string' || typeof input.draft!=='boolean')
    return fail('Confira o cliente e as observações.')
  const interview=filterAnswers(parsed.data)
  let rx
  try {rx=normalizePrescriptionInput(input.prescription)}
  catch {return fail('Revise os valores da receita antes de salvar.')}
  const pending=pendingInterview(interview,rx)
  if(!input.draft && pending.length) return fail('Falta confirmar '+pending.join(', ')+'.')
  const admin=storeDb()
  const scope={store_id:auth.storeId,tenant_id:auth.tenantId}
  const {data:customer}=await admin.from('customers').select('id,full_name,fone_movel')
    .match({...scope,id:input.customerId}).maybeSingle()
  if(!customer) return fail('Cliente indisponível nesta loja.')
  if(!input.draft && (!customer.full_name?.trim() || !/^[0-9]{8,20}$/.test(normalizePhoneDigits(customer.fone_movel||''))))
    return fail('Confira o nome e o celular do cliente antes de enviar.')
  const values={interview,prescription_snapshot:rx,notes:input.notes.trim().slice(0,600)||null}
  const status=input.draft?'draft' as const:'queued' as const
  const table=()=>admin.from('tower_pre_attendances')
  const conflict=()=>fail('O atendimento mudou. Atualize a fila e abra a versão atual antes de editar.')
  if(input.id!==null){
    if(!z.string().uuid().safeParse(input.id).success || !input.expectedUpdatedAt) return conflict()
    const target={...scope,id:input.id,customer_id:customer.id,updated_at:input.expectedUpdatedAt}
    const {data:current}=await table().select('status,interview_revision').match(target).maybeSingle()
    if(!current || !current.interview_revision || current.status==='cancelled' ||
       (input.draft && current.status!=='draft')) return conflict()
    const {data,error}=await table().update({...values,status:current.status==='downloaded'?'downloaded':status})
      .match(target).select('id').maybeSingle()
    if(error) return fail('Não foi possível salvar a revisão. Os dados continuam no formulário.')
    if(!data) return conflict()
  }else{
    const {error}=await table().insert({...scope,...values,status,customer_id:customer.id,
      created_by_user_id:auth.userId,created_by_name:auth.userName})
    if(error) return fail('Não foi possível salvar a entrevista. Os dados continuam no formulário.')
  }
  revalidatePath('/torre/painel')
  return {success:true,message:input.draft?'Rascunho salvo. Abra Rascunhos para continuar.':
    'Entrevista salva. O download exige uma Torre compatível com a indicação avançada.'}
}

export async function interviewFamilies(){
  const auth=await authorizeTowerPortalSession()
  if(!auth.ok) return []
  const {expanded}=await import('@/lib/optical-knowledge/editions')
  return Array.from(new Set(expanded.flatMap(p=>p.designs.flatMap(d=>[
    p.manufacturer+' · '+d.title,...d.variants.map(v=>p.manufacturer+' · '+d.title+' · '+v.title),
  ])))).sort((a,b)=>a.localeCompare(b,'pt-BR'))
}
