// Caminho: src/lib/actions/employee.actions.ts
'use server'
import { operationalAccess } from '@/lib/server/operational-store'


import { Database } from '@/lib/database.types'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient, getProfileByAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

type Employee = Database['public']['Tables']['employees']['Row']
type EmployeeInsert = Database['public']['Tables']['employees']['Insert']

// --- Schema de Validação ---
const EmployeeSchema = z.object({
  id: z.coerce.number().optional(),
  store_id: z.coerce.number(),
  full_name: z.string().min(2, 'Nome deve ter pelo menos 2 letras.'),
  pin: z.string().min(4, 'O PIN deve ter pelo menos 4 números.'),
  role: z.enum(['vendedor', 'gerente', 'tecnico']).optional().default('vendedor'),
  comm_rate_guaranteed: z.coerce.number().min(0).optional(),
  commission_on_collection: z.boolean().optional(),
  comm_rate_store_credit: z.coerce.number().min(0).optional(),
  comm_rate_store_total: z.coerce.number().min(0).optional(),
  comm_rate_received: z.coerce.number().min(0).optional(),
  comm_rate_profit: z.coerce.number().min(0).optional(),
})

export type EmployeeActionResult = {
  success: boolean
  message: string
  errors?: Record<string, string[]>
}

function isEmployeesPrimaryKeyConflict(error: unknown) {
  if (!error || typeof error !== 'object') return false

  const maybeError = error as { code?: string; message?: string }
  return maybeError.code === '23505' && (maybeError.message || '').includes('employees_pkey')
}

async function getNextEmployeeId(supabaseAdmin: ReturnType<typeof createAdminClient>) {
  const { data, error } = await (supabaseAdmin.from('employees') as any)
    .select('id')
    .order('id', { ascending: false })
    .limit(1)

  if (error) throw error

  const currentMaxId = Array.isArray(data) && data[0]?.id ? Number(data[0].id) : 0
  return currentMaxId + 1
}

// --- Helper de Contexto Seguro ---
async function getManagerContext() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  const profile = await getProfileByAdmin(user.id)

  // Apenas Managers ou Admins podem gerenciar equipe
  // Cast 'as any' para garantir acesso às propriedades
  const p = profile as any;
  if (!p || (p.role !== 'manager' && p.role !== 'admin')) {
    throw new Error('Permissão negada. Apenas gerentes podem acessar esta área.')
  }

  return { profile: p, supabaseAdmin: createAdminClient() }
}

// 1. SALVAR (CRIAR / EDITAR)
export async function saveEmployee(
  prevState: EmployeeActionResult,
  formData: FormData
): Promise<EmployeeActionResult> {
  try {
    const { profile, supabaseAdmin } = await getManagerContext()
    const storeId = Number(formData.get('store_id') ?? profile.store_id)
    if (storeId !== profile.store_id && profile.role !== 'admin') {
      throw new Error('Sem permissão para editar colaboradores desta loja.')
    }
    const { data: store, error: storeError } = await (supabaseAdmin.from('stores') as any)
      .select('id').eq('id', storeId).eq('tenant_id', profile.tenant_id).single()
    if (storeError || !store) throw new Error('Loja indisponível para este usuário.')

    const rawFormData = {
      id: formData.get('id') ? parseInt(formData.get('id') as string) : undefined,
      store_id: storeId,
      full_name: formData.get('full_name'),
      pin: formData.get('pin'),
      role: formData.get('role'),
      comm_rate_guaranteed: formData.get('comm_rate_guaranteed'),
      commission_on_collection: formData.has('commission_on_collection') ? formData.get('commission_on_collection') === 'true' : undefined,
      comm_rate_store_credit: formData.get('comm_rate_store_credit'),
      comm_rate_store_total: formData.get('comm_rate_store_total'),
      comm_rate_received: formData.get('comm_rate_received'),
      comm_rate_profit: formData.get('comm_rate_profit'),
    }

    const validated = EmployeeSchema.safeParse(rawFormData)

    if (!validated.success) {
      return {
        success: false,
        message: 'Dados inválidos.',
        errors: validated.error.flatten().fieldErrors
      }
    }

    const { id, ...data } = validated.data

    // --- VERIFICAÇÃO DE PIN DUPLICADO ---
    // Cast 'as any' na chamada do banco
    const { data: existingRaw } = await (supabaseAdmin.from('employees') as any)
      .select('id, full_name')
      .eq('store_id', storeId)
      .eq('pin', data.pin)
      .maybeSingle()

    const existingEmployee = existingRaw as any;

    // Se achou alguém E (estamos criando novo OU editando e o ID é diferente do encontrado)
    if (existingEmployee && (!id || existingEmployee.id !== id)) {
      return {
        success: false,
        message: `Erro: O PIN ${data.pin} já pertence a ${existingEmployee.full_name}.`
      }
    }
    // -------------------------------------

    const payload: EmployeeInsert & { tenant_id: string } = { ...data, tenant_id: profile.tenant_id }

    if (id) {
      // ATUALIZAÇÃO: O payload já contém os novos campos graças ao spread '...data'
      const { error } = await (supabaseAdmin.from('employees') as any)
        .update(payload) // Payload completo com comissões
        .eq('id', id)
        .eq('store_id', storeId)
        .eq('tenant_id', profile.tenant_id)
        .select('id').single()

      if (error) throw error
    } else {
      const insertPayload = { ...payload, is_active: true }
      const { error } = await (supabaseAdmin.from('employees') as any)
        .insert(insertPayload)

      if (error) {
        if (!isEmployeesPrimaryKeyConflict(error)) throw error

        const nextId = await getNextEmployeeId(supabaseAdmin)
        const { error: retryError } = await (supabaseAdmin.from('employees') as any)
          .insert({ ...insertPayload, id: nextId })

        if (retryError) throw retryError
      }
    }

    revalidatePath(`/dashboard/loja/${storeId}/config`)
    revalidatePath(`/dashboard/loja/${storeId}/financeiro/comissoes`)
    revalidatePath(`/dashboard/loja/${storeId}/reports/avaliacoes`)
    return { success: true, message: 'Funcionário salvo com sucesso!' }

  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// 2. LISTAR FUNCIONÁRIOS
// 2. LISTAR FUNCIONÁRIOS (ATUALIZADO COM COLUNAS EXPLÍCITAS)
export async function getEmployees(
  storeId: number,
  options: { includeInactive?: boolean } = {}
): Promise<Employee[]> {
  const { db: supabaseAdmin } = await operationalAccess({storeId}, !!options.includeInactive)

  // Cast 'as any' na chamada
  let query = (supabaseAdmin.from('employees') as any)
    .select(`
      id, 
      store_id, 
      full_name, 
      ${options.includeInactive ? "pin," : ""}
      role, 
      is_active, 
      created_at,
      comm_rate_guaranteed,
      commission_on_collection,
      comm_rate_store_credit,
      comm_rate_store_total,
      comm_rate_received,
      comm_rate_profit,
      comm_tiers_json
    `)
    .eq('store_id', storeId)
    .order('full_name')

  if (!options.includeInactive) {
    query = query.eq('is_active', true)
  }

  const { data, error } = await query

  if (error) {
    console.error('Erro ao buscar funcionários:', error)
    return []
  }
  return data as Employee[]
}

// 3. ALTERAR STATUS (SOFT DELETE)
export async function toggleEmployeeStatus(
  employeeId: number,
  currentStatus: boolean,
  storeId: number
): Promise<EmployeeActionResult> {
  try {
    const { db: supabaseAdmin } = await operationalAccess({storeId}, true)

    // Cast 'as any' na chamada
    const { error } = await (supabaseAdmin.from('employees') as any)
      .update({ is_active: !currentStatus })
      .eq('id', employeeId)
      .eq('store_id', storeId)

    if (error) throw error

    revalidatePath(`/dashboard/loja/${storeId}/config`)
    revalidatePath(`/dashboard/loja/${storeId}/reports/avaliacoes`)
    return { success: true, message: `Funcionário ${!currentStatus ? 'ativado' : 'inativado'}.` }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
