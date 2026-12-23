'use server'

import { phoneForSave } from '@/lib/phone-mask'
import { customerSearchName } from '@/lib/customer-search-name'
import { createClient } from '@/lib/supabase/server'
import { Database } from '@/lib/database.types'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

// Importamos os helpers administrativos para bypassar o RLS (leitura e escrita)
import { getProfileByAdmin, createAdminClient } from '@/lib/supabase/admin'
import { documentDigits, isValidCnpj, isValidCpf } from '@/lib/customer-document'
import { type StoreSettings } from '@/lib/store-modules'
import {
  canAccessStoreCustomerPreferences,
  computeCustomerWhatsAppPreferencesAvailability,
} from '@/lib/whatsapp/customer-preferences'
import { getPhoneVariants, phonesMatch, toEvolutionNumber } from '@/lib/whatsapp/phone'

type Customer = Database['public']['Tables']['customers']['Row']

// --- Funções Helper do CPF ---
function legacyValidaCPF(cpf: string | null | undefined): boolean {
  if (!cpf) return false
  const cpfLimpo = documentDigits(cpf)
  if (cpfLimpo.length !== 11 || /^(\d)\1+$/.test(cpfLimpo)) return false

  let soma = 0,
    resto
  for (let i = 1; i <= 9; i++)
    soma += parseInt(cpfLimpo.substring(i - 1, i)) * (11 - i)

  resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(cpfLimpo.substring(9, 10))) return false

  soma = 0
  for (let i = 1; i <= 10; i++)
    soma += parseInt(cpfLimpo.substring(i - 1, i)) * (12 - i)
  resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(cpfLimpo.substring(10, 11))) return false

  return true
}

const validaCPF = isValidCpf

// --- Esquema de Validação ---
function normalizeCpf(cpf: string | null | undefined) {
  return cpf ? cpf.replace(/\D/g, '') : ''
}

const CustomerSchema = z.object({
  id: z.coerce.number().optional(),
  store_id: z.coerce.number(),
  person_type: z.enum(['PF', 'PJ']).default('PF'),
  razao_social: z.string().optional().nullable(),
  nome_fantasia: z.string().optional().nullable(),
  full_name: z.string().min(3, { message: 'Nome completo é obrigatório.' }),
  rg: z.string().optional().nullable(),
  cpf: z.string().optional().nullable(),
  cnpj: z.string().optional().nullable(),
  inscricao_estadual: z.string().optional().nullable(),
  birth_date: z.string().nullable().optional(),
  naturalidade: z.string().optional().nullable(),
  estado_civil: z.string().optional().nullable(),
  pai: z.string().optional().nullable(),
  mae: z.string().optional().nullable(),
  conjuge_nome: z.string().optional().nullable(),
  conjuge_nascimento: z.string().nullable().optional(),
  conjuge_naturalidade: z.string().optional().nullable(),
  conjuge_trabalho: z.string().optional().nullable(),
  conjuge_fone: z.string().optional().nullable(),
  rua: z.string().optional().nullable(),
  numero: z.string().optional().nullable(),
  bairro: z.string().optional().nullable(),
  complemento: z.string().optional().nullable(),
  cidade: z.string().optional().nullable(),
  uf: z.string().optional().nullable(),
  cep: z.string().optional().nullable(),
  codigo_municipio_ibge: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  fone_movel: z.string().optional().nullable(),
  email: z.string().email({ message: 'E-mail inválido.' }).optional().or(z.literal('')).nullable(),
  obs_residencial: z.string().optional().nullable(),
  comercial_trabalho: z.string().optional().nullable(),
  comercial_cargo: z.string().optional().nullable(),
  comercial_endereco: z.string().optional().nullable(),
  comercial_fone: z.string().optional().nullable(),
  comercial_renda: z.coerce.number().optional().nullable(),
  obs_comercial: z.string().optional().nullable(),
  ref_comercio_1: z.string().optional().nullable(),
  ref_comercio_2: z.string().optional().nullable(),
  ref_pessoal_1: z.string().optional().nullable(),
  ref_pessoal_2: z.string().optional().nullable(),
  obs_debito: z.string().optional().nullable(),
  faixa_etaria: z.string().optional().nullable(),
})

export type CustomerActionResult = {
  success: boolean
  message: string
  data?: Customer
  errors?: Record<string, string[]>
}

export type CustomerWhatsAppMessagePreferences = {
  available: boolean
  installmentRemindersAvailable: boolean
  postSaleFollowupsAvailable: boolean
  birthdayGreetingsAvailable: boolean
  remotePhone: string | null
  installmentRemindersEnabled: boolean
  postSaleFollowupsEnabled: boolean
  birthdayGreetingsEnabled: boolean
  updatedAt: string | null
}

function isMissingBirthdayPreferenceColumn(error: unknown) {
  const err = error as { code?: string; message?: string } | null
  return err?.code === '42703' || String(err?.message || '').includes('birthday_greetings_enabled')
}

function readCheckboxValue(formData: FormData, key: string) {
  return formData.get(key) === 'true'
}

async function upsertCustomerWhatsAppPreferences(input: {
  tenantId: string
  storeId: number
  phone: string | null | undefined
  installmentRemindersAvailable: boolean
  postSaleFollowupsAvailable: boolean
  birthdayGreetingsAvailable: boolean
  installmentRemindersEnabled: boolean
  postSaleFollowupsEnabled: boolean
  birthdayGreetingsEnabled: boolean
}) {
  const remotePhone = toEvolutionNumber(input.phone)
  if (!remotePhone) return

  const supabaseAdmin = createAdminClient()
  const phoneVariants = [...getPhoneVariants(remotePhone)]
  const { data: rows, error: loadError } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
    .select('id, remote_phone')
    .eq('store_id', input.storeId)
    .in('remote_phone', phoneVariants)
  if (loadError) throw loadError

  const now = new Date().toISOString()
  const values: Record<string, unknown> = {
    updated_at: now,
  }
  if (input.installmentRemindersAvailable) {
    values.installment_reminders_enabled = input.installmentRemindersEnabled
    values.installment_reminders_changed_at = now
  }
  if (input.postSaleFollowupsAvailable) {
    values.post_sale_followups_enabled = input.postSaleFollowupsEnabled
    values.post_sale_followups_changed_at = now
  }
  if (input.birthdayGreetingsAvailable) {
    values.birthday_greetings_enabled = input.birthdayGreetingsEnabled
    values.birthday_greetings_changed_at = now
  }
  const matching = (rows || []).filter((row: { remote_phone?: string | null }) => phonesMatch(row.remote_phone, remotePhone))
  if (matching.length) {
    for (const row of matching as Array<{ id: number }>) {
      let { error } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
        .update(values)
        .eq('id', row.id)
      if (error && isMissingBirthdayPreferenceColumn(error)) {
        const legacyValues = { ...values }
        delete legacyValues.birthday_greetings_enabled
        delete legacyValues.birthday_greetings_changed_at
        ;({ error } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
          .update(legacyValues)
          .eq('id', row.id))
      }
      if (error) throw error
    }
    return
  }

  const insertPayload: Record<string, unknown> = {
    tenant_id: input.tenantId,
    store_id: input.storeId,
    remote_phone: remotePhone,
    installment_reminders_enabled: input.installmentRemindersAvailable ? input.installmentRemindersEnabled : true,
    installment_reminders_changed_at: now,
    post_sale_followups_enabled: input.postSaleFollowupsAvailable ? input.postSaleFollowupsEnabled : true,
    post_sale_followups_changed_at: now,
    birthday_greetings_enabled: input.birthdayGreetingsAvailable ? input.birthdayGreetingsEnabled : true,
    birthday_greetings_changed_at: now,
    updated_at: now,
  }
  let { error } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
    .insert(insertPayload)
  if (error && isMissingBirthdayPreferenceColumn(error)) {
    delete insertPayload.birthday_greetings_enabled
    delete insertPayload.birthday_greetings_changed_at
    ;({ error } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
      .insert(insertPayload))
  }
  if (error) throw error
}

export async function getCustomerWhatsAppMessagePreferences(
  storeId: number,
  customerId: number | null,
  phoneOverride?: string | null
): Promise<CustomerWhatsAppMessagePreferences> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  const profile = await getProfileByAdmin(user.id) as any
  if (!profile?.tenant_id || profile.role === 'tower_user' || profile.role === 'platform_admin') {
    throw new Error('Sem permissão para esta loja.')
  }

  const supabaseAdmin = createAdminClient()
  const [{ data: store, error: storeError }, { data: channels, error: channelError }, customerResult] = await Promise.all([
    (supabaseAdmin.from('stores') as any).select('id, tenant_id, settings').eq('id', storeId).single(),
    (supabaseAdmin.from('whatsapp_store_channels') as any).select('id').eq('store_id', storeId).eq('provider', 'evolution').eq('is_active', true).limit(1),
    customerId
      ? (supabaseAdmin.from('customers') as any).select('fone_movel, phone').eq('id', customerId).eq('store_id', storeId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (storeError) throw storeError
  if (channelError) throw channelError
  if (customerResult.error) throw customerResult.error

  if (!canAccessStoreCustomerPreferences({ profile, store })) {
    throw new Error('Sem permissão para esta loja.')
  }

  const settings = ((store?.settings || {}) as StoreSettings) || {}
  const {
    available,
    installmentRemindersAvailable,
    postSaleFollowupsAvailable,
    birthdayGreetingsAvailable,
  } = computeCustomerWhatsAppPreferencesAvailability({
    hasActiveChannel: Boolean(channels?.length),
    settings,
  })
  const remotePhone = toEvolutionNumber(phoneOverride || customerResult.data?.fone_movel || customerResult.data?.phone)

  if (!remotePhone || !available) {
    return {
      available,
      installmentRemindersAvailable,
      postSaleFollowupsAvailable,
      birthdayGreetingsAvailable,
      remotePhone: remotePhone || null,
      installmentRemindersEnabled: true,
      postSaleFollowupsEnabled: true,
      birthdayGreetingsEnabled: true,
      updatedAt: null,
    }
  }

  let { data: rows, error } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
    .select('remote_phone, installment_reminders_enabled, post_sale_followups_enabled, birthday_greetings_enabled, updated_at')
    .eq('store_id', storeId)
    .in('remote_phone', [...getPhoneVariants(remotePhone)])
  if (error && isMissingBirthdayPreferenceColumn(error)) {
    ;({ data: rows, error } = await (supabaseAdmin.from('whatsapp_message_preferences') as any)
      .select('remote_phone, installment_reminders_enabled, post_sale_followups_enabled, updated_at')
      .eq('store_id', storeId)
      .in('remote_phone', [...getPhoneVariants(remotePhone)]))
  }
  if (error) throw error
  const preference = (rows || []).find((row: { remote_phone?: string | null }) => phonesMatch(row.remote_phone, remotePhone))

  return {
    available: true,
    installmentRemindersAvailable,
    postSaleFollowupsAvailable,
    birthdayGreetingsAvailable,
    remotePhone,
    installmentRemindersEnabled: preference?.installment_reminders_enabled !== false,
    postSaleFollowupsEnabled: preference?.post_sale_followups_enabled !== false,
    birthdayGreetingsEnabled: preference?.birthday_greetings_enabled !== false,
    updatedAt: preference?.updated_at || null,
  }
}

async function validateCustomerNameDuplicatePolicy({
  supabaseAdmin,
  storeId,
  fullName,
  personType,
  cpf,
  cnpj,
  currentCustomerId,
}: {
  supabaseAdmin: ReturnType<typeof createAdminClient>
  storeId: number
  fullName: string
  personType: 'PF' | 'PJ'
  cpf: string | null | undefined
  cnpj: string | null | undefined
  currentCustomerId?: FormDataEntryValue | number | null
}): Promise<CustomerActionResult | null> {
  let queryDuplicidade = (supabaseAdmin
    .from('customers') as any)
    .select('id, cpf, cnpj, person_type')
    .eq('store_id', storeId)
    .ilike('full_name', fullName.trim())

  if (currentCustomerId) {
    queryDuplicidade = queryDuplicidade.neq('id', currentCustomerId)
  }

  const { data: duplicados } = await queryDuplicidade.limit(10)

  if (!duplicados || duplicados.length === 0) return null

  const documentAtual = personType === 'PJ' ? documentDigits(cnpj) : normalizeCpf(cpf)
  const documentLabel = personType === 'PJ' ? 'CNPJ' : 'CPF'
  const documentValido = personType === 'PJ' ? isValidCnpj(documentAtual) : validaCPF(documentAtual)

  if (!documentValido) {
    return {
      success: false,
      message: `Ja existe cliente cadastrado com o nome "${fullName}". Para cadastrar homonimo, informe um ${documentLabel} valido e diferente.`
    }
  }

  const conflitoDocumento = duplicados.find((cliente: any) => documentDigits(personType === 'PJ' ? cliente.cnpj : cliente.cpf) === documentAtual)
  if (conflitoDocumento) {
    return { success: false, message: `Erro: Ja existe um cliente com este ${documentLabel}.` }
  }

  const duplicadoSemDocumentoConfiavel = duplicados.find((cliente: any) => cliente.person_type === 'PJ'
    ? !isValidCnpj(cliente.cnpj)
    : !validaCPF(normalizeCpf(cliente.cpf)))
  if (duplicadoSemDocumentoConfiavel) {
    return {
      success: false,
      message: `Ja existe cliente com o nome "${fullName}" sem documento valido. Atualize o cadastro existente antes de criar um homonimo.`
    }
  }

  return null
}

//================================================================
// 1. ACTION: SALVAR CLIENTE (NOVO E EDIÇÃO)
//================================================================
export async function saveCustomerDetails(
  prevState: CustomerActionResult,
  formData: FormData
): Promise<CustomerActionResult> {
  const supabase = createClient()
  const customerId = formData.get('id')

  // 1. Obter Usuário Logado
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Usuário não autenticado.' }

  // 2. Obter Perfil
  const profile = await getProfileByAdmin(user.id) as any

  if (!profile?.tenant_id || profile.role === 'tower_user' || profile.role === 'platform_admin') {
    return { success: false, message: 'Perfil do usuário incompleto ou sem permissão para o ERP.' }
  }

  const supabaseAdmin = createAdminClient();
  const requestedStoreId = Number(formData.get('store_id'))
  let store_id = Number(profile.store_id)
  if (profile.role === 'admin' && Number.isInteger(requestedStoreId) && requestedStoreId > 0) {
    const { data: targetStore, error: targetStoreError } = await (supabaseAdmin.from('stores') as any)
      .select('id, tenant_id')
      .eq('id', requestedStoreId)
      .maybeSingle()
    if (targetStoreError || !canAccessStoreCustomerPreferences({ profile, store: targetStore })) {
      return { success: false, message: 'Sem permissão para esta loja.' }
    }
    store_id = requestedStoreId
  } else if (!Number.isInteger(store_id) || store_id <= 0) {
    return { success: false, message: 'Perfil do usuário incompleto ou sem permissão para o ERP.' }
  }

  const { tenant_id } = profile

  // 3. Pré-processar CPF
  const emptyToNull = (value: FormDataEntryValue | null) => value === '' ? null : value
  const personType = formData.get('person_type') === 'PJ' ? 'PJ' : 'PF'
  const razaoSocial = String(formData.get('razao_social') || '').trim()
  const nomeFantasia = String(formData.get('nome_fantasia') || '').trim()
  const fullName = personType === 'PJ' ? razaoSocial : String(formData.get('full_name') || '').trim()
  const cpfToSave = personType === 'PF' ? documentDigits(formData.get('cpf') as string) || null : null
  const cnpjToSave = personType === 'PJ' ? documentDigits(formData.get('cnpj') as string) || null : null

  const validatedFields = CustomerSchema.safeParse({
    id: customerId,
    store_id: store_id,
    person_type: personType,
    full_name: fullName,
    razao_social: personType === 'PJ' ? (razaoSocial || null) : null,
    nome_fantasia: personType === 'PJ' ? (nomeFantasia || null) : null,
    rg: emptyToNull(formData.get('rg')),
    cpf: cpfToSave,
    cnpj: cnpjToSave,
    inscricao_estadual: emptyToNull(formData.get('inscricao_estadual')),
    birth_date: emptyToNull(formData.get('birth_date')),
    naturalidade: emptyToNull(formData.get('naturalidade')),
    estado_civil: emptyToNull(formData.get('estado_civil')),
    pai: emptyToNull(formData.get('pai')),
    mae: emptyToNull(formData.get('mae')),
    conjuge_nome: emptyToNull(formData.get('conjuge_nome')),
    conjuge_nascimento: emptyToNull(formData.get('conjuge_nascimento')),
    conjuge_naturalidade: emptyToNull(formData.get('conjuge_naturalidade')),
    conjuge_trabalho: emptyToNull(formData.get('conjuge_trabalho')),
    conjuge_fone: emptyToNull(formData.get('conjuge_fone')),
    rua: emptyToNull(formData.get('rua')),
    numero: emptyToNull(formData.get('numero')),
    bairro: emptyToNull(formData.get('bairro')),
    complemento: emptyToNull(formData.get('complemento')),
    cidade: emptyToNull(formData.get('cidade')),
    uf: emptyToNull(formData.get('uf')),
    cep: emptyToNull(formData.get('cep')),
    codigo_municipio_ibge: emptyToNull(formData.get('codigo_municipio_ibge')),
    phone: emptyToNull(formData.get('phone')),
    fone_movel: formData.get('fone_movel'),
    email: emptyToNull(formData.get('email')),
    obs_residencial: emptyToNull(formData.get('obs_residencial')),
    comercial_trabalho: emptyToNull(formData.get('comercial_trabalho')),
    comercial_cargo: emptyToNull(formData.get('comercial_cargo')),
    comercial_endereco: emptyToNull(formData.get('comercial_endereco')),
    comercial_fone: emptyToNull(formData.get('comercial_fone')),
    comercial_renda: emptyToNull(formData.get('comercial_renda')),
    obs_comercial: emptyToNull(formData.get('obs_comercial')),
    ref_comercio_1: emptyToNull(formData.get('ref_comercio_1')),
    ref_comercio_2: emptyToNull(formData.get('ref_comercio_2')),
    ref_pessoal_1: emptyToNull(formData.get('ref_pessoal_1')),
    ref_pessoal_2: emptyToNull(formData.get('ref_pessoal_2')),
    obs_debito: emptyToNull(formData.get('obs_debito')),
    faixa_etaria: emptyToNull(formData.get('faixa_etaria')),
  })

  if (!validatedFields.success) {
    return {
      success: false,
      message: 'Erro de validação. Verifique os campos.',
      errors: validatedFields.error.flatten().fieldErrors,
    }
  }

  const { id: _, store_id: __, ...customerData } = validatedFields.data

  const dataToSave: any = {
    ...customerData,
    full_name: customerData.full_name.trim(),
    razao_social: personType === 'PJ' ? razaoSocial : null,
    nome_fantasia: personType === 'PJ' ? (nomeFantasia || null) : null,
    store_id: store_id,
    tenant_id: tenant_id,
  }

  if (personType === 'PF' && cpfToSave && !validaCPF(cpfToSave)) {
    return { success: false, message: 'CPF invalido.' }
  }
  if (personType === 'PJ' && !cnpjToSave) return { success: false, message: 'CNPJ obrigatorio para cliente PJ.' }
  if (personType === 'PJ' && !razaoSocial) return { success: false, message: 'Razao social obrigatoria para cliente PJ.' }
  if (personType === 'PJ' && !isValidCnpj(cnpjToSave)) return { success: false, message: 'CNPJ invalido.' }

  const duplicatePolicyError = await validateCustomerNameDuplicatePolicy({
    supabaseAdmin,
    storeId: store_id,
    fullName: dataToSave.full_name,
    personType,
    cpf: cpfToSave,
    cnpj: cnpjToSave,
    currentCustomerId: customerId,
  })

  if (duplicatePolicyError) {
    return duplicatePolicyError
  }

  // --- TRAVA DE SEGURANÇA ---
  let queryDuplicidade = (supabaseAdmin
    .from('customers') as any)
    .select('id')
    .eq('store_id', store_id)
    .ilike('full_name', dataToSave.full_name)

  if (customerId) {
    queryDuplicidade = queryDuplicidade.neq('id', customerId)
  }

  const duplicados = [] as any[]

  if (false && duplicados && duplicados.length > 0) {
    return {
      success: false,
      message: `Atenção: Já existe um cliente cadastrado com o nome "${dataToSave.full_name}".`
    }
  }

  try {
    let error;
    let savedData: Customer | null = null;

    if (customerId) {
      const { data, error: updateError } = await (supabaseAdmin.from('customers') as any)
        .update(dataToSave)
        .eq('id', customerId)
        .eq('store_id', store_id)
        .select()
        .single();
      error = updateError;
      savedData = data;
    } else {
      const { data, error: insertError } = await (supabaseAdmin.from('customers') as any)
        .insert(dataToSave)
        .select()
        .single();
      error = insertError;
      savedData = data;
    }

    if (error) {
      if (error.message.includes('customers_cpf_key') || error.message.includes('customers_cnpj_key') || error.message.includes('customers_store_cnpj_key')) {
        return { success: false, message: `Erro: Já existe um cliente com este ${personType === 'PJ' ? 'CNPJ' : 'CPF'} nesta loja.` }
      }
      throw new Error(error.message)
    }

    if (formData.get('whatsapp_preferences_enabled') === 'true') {
      await upsertCustomerWhatsAppPreferences({
        tenantId: tenant_id,
        storeId: store_id,
        phone: dataToSave.fone_movel || dataToSave.phone,
        installmentRemindersAvailable: formData.get('installment_reminders_available') === 'true',
        postSaleFollowupsAvailable: formData.get('post_sale_followups_available') === 'true',
        birthdayGreetingsAvailable: formData.get('birthday_greetings_available') === 'true',
        installmentRemindersEnabled: readCheckboxValue(formData, 'installment_reminders_enabled'),
        postSaleFollowupsEnabled: readCheckboxValue(formData, 'post_sale_followups_enabled'),
        birthdayGreetingsEnabled: readCheckboxValue(formData, 'birthday_greetings_enabled'),
      })
    }

    revalidatePath(`/dashboard/loja/${store_id}/clientes`);

    return { success: true, message: 'Cliente salvo com sucesso!', data: savedData! }

  } catch (error: any) {
    return { success: false, message: `Erro no banco de dados: ${error.message}` }
  }
}

//================================================================
// 2. ACTION: DELETAR CLIENTE
//================================================================

export async function deleteCustomer(
  customerId: number,
  storeId: number,
  pathname: string,
): Promise<CustomerActionResult> {
  const supabaseAdmin = createAdminClient();

  try {
    const { error: deleteError } = await (supabaseAdmin.from('customers') as any)
      .delete()
      .eq('id', customerId)

    if (deleteError) throw new Error(deleteError.message)

    revalidatePath(pathname || `/dashboard/loja/${storeId}/clientes`)
    return { success: true, message: 'Cliente deletado com sucesso.' }
  } catch (error: any) {
    return { success: false, message: `Erro ao deletar: ${error.message}` }
  }
}

// ================================================================
// 3. ACTION: CADASTRO RÁPIDO (BALCÃO)
// ================================================================
const QuickCustomerSchema = z.object({
  store_id: z.coerce.number(),
  full_name: z.string().min(3, "Nome muito curto."),
  fone_movel: z.string().min(8, "Telefone inválido."),
})

export async function createQuickCustomer(formData: FormData): Promise<CustomerActionResult> {
  const supabaseAdmin = createAdminClient()
  const { data: { user } } = await createClient().auth.getUser()

  if (!user) return { success: false, message: 'Sem permissão.' }

  const profile = await getProfileByAdmin(user.id) as any

  const rawData = {
    store_id: formData.get('store_id'),
    full_name: formData.get('full_name'),
    fone_movel: formData.get('fone_movel')
  }

  const validated = QuickCustomerSchema.safeParse(rawData)

  if (!validated.success) {
    return { success: false, message: 'Dados inválidos.', errors: validated.error.flatten().fieldErrors }
  }

  const { store_id, full_name, fone_movel } = validated.data

  if (!profile?.tenant_id || profile.role === 'tower_user' || profile.role === 'platform_admin' || (profile.role !== 'admin' && Number(profile.store_id) !== store_id)) {
    return { success: false, message: 'Sem permissão para cadastrar cliente nesta loja.' }
  }

  try {
    const { data: existe } = await (supabaseAdmin.from('customers') as any)
      .select('id')
      .eq('store_id', store_id)
      .ilike('full_name', full_name.trim())
      .maybeSingle()

    if (existe) {
      return { success: false, message: 'Já existe um cliente com este nome exato.' }
    }

    const { data: newCustomer, error } = await (supabaseAdmin.from('customers') as any).insert({
      tenant_id: profile?.tenant_id,
      store_id,
      full_name: full_name.trim(),
      fone_movel: phoneForSave(fone_movel),
      created_at: new Date().toISOString()
    }).select().single()

    if (error) throw error

    revalidatePath(`/dashboard/loja/${store_id}/clientes`)
    return { success: true, message: 'Cliente cadastrado!', data: newCustomer }

  } catch (e: any) {
    return { success: false, message: e.message }
  }
}

// ================================================================
// 4. ACTION: BUSCAR PERFIL DO CLIENTE (PARA IA)
// ================================================================
export async function getCustomerProfile(storeId: number, query: string) {
  const supabaseAdmin = createAdminClient()

  // 1. Buscar Cliente (Nome ou CPF)
  let clienteQuery = (supabaseAdmin.from('customers') as any)
    .select('*')
    .eq('store_id', storeId)

  // Se for CPF (apenas números)
  if (/^\d+$/.test(query)) {
    clienteQuery = clienteQuery.or(`cpf.ilike.%${query}%,cnpj.ilike.%${query}%`)
  } else {
    clienteQuery = clienteQuery.ilike('receivable_search_name', `%${customerSearchName(query) || query}%`)
  }

  const { data: clientes } = await clienteQuery.limit(3) // Traz até 3 para desambiguação

  if (!clientes || clientes.length === 0) {
    return null
  }

  // Se achou mais de um, retorna lista simplificada para a IA perguntar "Qual deles?"
  if (clientes.length > 1) {
    return {
      multiplos: true,
      candidatos: clientes.map((c: any) => ({ id: c.id, nome: c.razao_social || c.full_name, nome_fantasia: c.nome_fantasia, cpf_cnpj: c.person_type === 'PJ' ? c.cnpj : c.cpf }))
    }
  }

  const cliente = clientes[0]

  // 2. Buscar Histórico de Vendas (Últimas 5)
  const { data: vendas } = await (supabaseAdmin.from('vendas') as any)
    .select('id, created_at, valor_final, status, products_summary')
    .eq('customer_id', cliente.id)
    .order('created_at', { ascending: false })
    .limit(5)

  // 3. Calcular Total Gasto (LTV simplificado)
  const { data: todasVendas } = await (supabaseAdmin.from('vendas') as any)
    .select('valor_final')
    .eq('customer_id', cliente.id)
    .eq('status', 'Fechada')

  const totalGasto = todasVendas?.reduce((acc: number, v: any) => acc + (v.valor_final || 0), 0) || 0

  return {
    multiplos: false,
    perfil: {
      id: cliente.id,
      nome: cliente.razao_social || cliente.full_name,
      razao_social: cliente.razao_social || null,
      nome_fantasia: cliente.nome_fantasia || null,
      cpf_cnpj: cliente.person_type === 'PJ' ? cliente.cnpj : cliente.cpf,
      telefone: cliente.fone_movel || cliente.phone,
      endereco: `${cliente.rua || ''}, ${cliente.numero || ''} - ${cliente.bairro || ''}`,
      total_gasto: totalGasto,
      ultima_compra: vendas?.[0]?.created_at || null,
      historico_recente: vendas?.map((v: any) => ({
        data: v.created_at,
        valor: v.valor_final,
        status: v.status,
        resumo: v.products_summary
      }))
    }
  }
}

// ================================================================
// 5a. ACTION: ATUALIZAÇÃO RÁPIDA (NOME, CPF, CELULAR, ENDEREÇO)
// ================================================================
export async function updateCustomerQuickInfo(
  customerId: number,
  storeId: number,
  data: {
    full_name: string
    person_type?: 'PF' | 'PJ'
    cpf: string
    cnpj?: string
    razao_social?: string
    nome_fantasia?: string
    inscricao_estadual?: string
    fone_movel: string
    rua: string
    numero: string
    bairro: string
    cidade: string
    uf: string
    cep: string
  }
): Promise<{ success: boolean; message: string }> {
  const supabaseAdmin = createAdminClient()

  if (!data.full_name || data.full_name.trim().length < 2) {
    return { success: false, message: 'Nome inválido.' }
  }

  const { data: currentCustomer, error: currentCustomerError } = await (supabaseAdmin.from('customers') as any)
    .select('person_type')
    .eq('id', customerId)
    .eq('store_id', storeId)
    .single()

  if (currentCustomerError || !currentCustomer) {
    return { success: false, message: 'Cliente nao encontrado.' }
  }

  const personType = data.person_type || currentCustomer.person_type || 'PF'
  const cpfLimpo = personType === 'PF' ? documentDigits(data.cpf) : ''
  const cnpjLimpo = personType === 'PJ' ? documentDigits(data.cnpj) : ''
  if (personType === 'PJ' && !isValidCnpj(cnpjLimpo)) return { success: false, message: 'CNPJ invalido.' }
  if (personType === 'PJ' && !(data.razao_social || data.full_name).trim()) return { success: false, message: 'Razao social invalida.' }
  if (cpfLimpo && !validaCPF(cpfLimpo)) {
    return { success: false, message: 'CPF inválido.' }
  }

  const duplicatePolicyError = await validateCustomerNameDuplicatePolicy({
    supabaseAdmin,
    storeId,
    fullName: data.full_name,
    personType,
    cpf: cpfLimpo,
    cnpj: cnpjLimpo,
    currentCustomerId: customerId,
  })

  if (duplicatePolicyError) {
    return { success: false, message: duplicatePolicyError.message }
  }

  if (cpfLimpo || cnpjLimpo) {
    const { data: dup } = await (supabaseAdmin.from('customers') as any)
      .select('id')
      .eq('store_id', storeId)
      .eq(personType === 'PJ' ? 'cnpj' : 'cpf', personType === 'PJ' ? cnpjLimpo : cpfLimpo)
      .neq('id', customerId)
      .limit(1)
    if (dup && dup.length > 0) {
      return { success: false, message: `Este ${personType === 'PJ' ? 'CNPJ' : 'CPF'} já está cadastrado para outro cliente.` }
    }
  }

  const { error } = await (supabaseAdmin.from('customers') as any)
    .update({
      full_name: data.full_name.trim(),
      person_type: personType,
      cpf: cpfLimpo || null,
      cnpj: cnpjLimpo || null,
      razao_social: personType === 'PJ' ? (data.razao_social || data.full_name).trim() : null,
      nome_fantasia: personType === 'PJ' ? (data.nome_fantasia?.trim() || null) : null,
      inscricao_estadual: data.inscricao_estadual?.replace(/\D/g, '') || null,
      fone_movel: data.fone_movel.trim() || null,
      rua: data.rua.trim() || null,
      numero: data.numero.trim() ? parseInt(data.numero) : null,
      bairro: data.bairro.trim() || null,
      cidade: data.cidade.trim() || null,
      uf: data.uf.trim() || null,
      cep: data.cep.replace(/\D/g, '') || null,
    })
    .eq('id', customerId)

  if (error) {
    if (error.code === '23505') return { success: false, message: `${personType === 'PJ' ? 'CNPJ' : 'CPF'} já cadastrado nesta loja.` }
    return { success: false, message: `Erro: ${error.message}` }
  }

  revalidatePath(`/dashboard/loja/${storeId}/vendas`)
  return { success: true, message: 'Dados atualizados.' }
}

// ================================================================
// 5b. ACTION: ATUALIZAR DADOS CRÍTICOS (CPF/FONE)
// ================================================================
export async function updateCustomerCriticalData(
  customerId: number,
  cpf: string,
  fone: string,
  pathname: string
): Promise<{ success: boolean; message: string }> {
  const supabaseAdmin = createAdminClient()

  // 1. Validar CPF
  if (false && !validaCPF(cpf)) {
    return { success: false, message: 'CPF Inválido.' }
  }

  const cpfLimpo = documentDigits(cpf)
  const foneLimpo = phoneForSave(fone) // Remove máscara do telefone

  try {
    // 1.5 Buscar o store_id do cliente atual
    const { data: currentCustomer, error: fetchError } = await (supabaseAdmin.from('customers') as any)
      .select('store_id, person_type')
      .eq('id', customerId)
      .single()

    if (fetchError || !currentCustomer) {
      return { success: false, message: 'Cliente não encontrado para atualização.' }
    }

    // 2. Verificar duplicidade de CPF na mesma LOJA (exceto o próprio)
    if (currentCustomer.person_type === 'PJ' ? !isValidCnpj(cpfLimpo) : !validaCPF(cpfLimpo)) {
      return { success: false, message: `${currentCustomer.person_type === 'PJ' ? 'CNPJ' : 'CPF'} invalido.` }
    }

    const { data: duplicados } = await (supabaseAdmin.from('customers') as any)
      .select('id')
      .eq('store_id', currentCustomer.store_id)
      .eq(currentCustomer.person_type === 'PJ' ? 'cnpj' : 'cpf', cpfLimpo)
      .neq('id', customerId)
      .limit(1)

    if (duplicados && duplicados.length > 0) {
      return { success: false, message: `Este ${currentCustomer.person_type === 'PJ' ? 'CNPJ' : 'CPF'} já está em uso por outro cliente nesta loja.` }
    }

    // 3. Atualizar
    const { error } = await (supabaseAdmin.from('customers') as any)
      .update(currentCustomer.person_type === 'PJ' ? { cnpj: cpfLimpo, fone_movel: foneLimpo } : { cpf: cpfLimpo, fone_movel: foneLimpo })
      .eq('id', customerId)

    if (error) {
      if (error.message.includes('unique constraint') || error.code === '23505') {
        return { success: false, message: `Este ${currentCustomer.person_type === 'PJ' ? 'CNPJ' : 'CPF'} já está cadastrado nesta loja.` }
      }
      throw error
    }

    revalidatePath(pathname)
    return { success: true, message: 'Dados atualizados com sucesso!' }
  } catch (error: any) {
    return { success: false, message: `Erro ao atualizar: ${error.message}` }
  }
}
