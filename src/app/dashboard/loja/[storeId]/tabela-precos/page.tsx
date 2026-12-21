import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ShieldAlert, Tag } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getProfileByAdmin } from '@/lib/supabase/admin'
import { Suspense } from 'react'
import { readCatalogs, readGeometryNames, readLab } from '@/lib/server/price-table'
import type { PriceTableCatalogOption } from '@/lib/price-table'
import CatalogNotice from '@/components/catalog/CatalogNotice'
import CatalogPreview from '@/components/catalog/CatalogPreview'
import PriceTableHeader from '@/components/catalog/PriceTableHeader'
import PriceTableInterface from '@/components/catalog/PriceTableInterface'
import PriceTableLensSearchInterface from '@/components/catalog/PriceTableLensSearchInterface'
import { isStoreModuleEnabledForStore } from '@/lib/store-modules.server'
import ModuleDisabledState from '@/components/modules/ModuleDisabledState'

export const dynamic = 'force-dynamic'

export default async function StorePriceTablePage(
  props: {
    params: Promise<{ storeId: string }>
    searchParams?: Promise<{
      preview?: string
      versionId?: string
      scope?: string
      q?: string
      clinical?: string
      material?: string
      altura?: string
      indice?: string
      feature?: string
      section?: string
    }>
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const storeId = parseInt(params.storeId, 10)
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return redirect('/login')

  const profile = (await getProfileByAdmin(user.id)) as any
  const allowedRoles = ['admin', 'manager', 'store_operator', 'vendedor', 'tecnico']
  const canView =
    allowedRoles.includes(profile?.role) &&
    (profile?.role === 'admin' || profile?.store_id === storeId)
  const canManage = (profile?.role === 'admin' || profile?.role === 'manager') && canView

  if (!canView) {
    return (
      <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-slate-950 p-6">
        <div className="max-w-md rounded-3xl border border-white/10 border-t-4 border-t-red-500 bg-slate-900 p-8 text-center shadow-xl">
          <ShieldAlert className="mx-auto mb-4 h-16 w-16 text-red-500" />
          <h1 className="mb-2 text-2xl font-black uppercase tracking-tight text-white">
            Acesso Negado
          </h1>
          <p className="mb-6 text-slate-400">
            Você não tem permissão para acessar esta página.
          </p>
          <Link
            href={`/dashboard/loja/${storeId}`}
            className="inline-flex rounded-xl border border-white/10 bg-slate-800 px-5 py-3 font-bold text-white transition hover:bg-slate-700"
          >
            Voltar para o início
          </Link>
        </div>
      </div>
    )
  }

  const globalTablesEnabled = await isStoreModuleEnabledForStore(storeId, 'globalTables')
  if (!globalTablesEnabled) {
    return (
      <ModuleDisabledState
        storeId={storeId}
        moduleLabel="Tabelas Globais"
        backHref={`/dashboard/loja/${storeId}`}
      />
    )
  }

  const { activeCatalogs, versions, updates } = await readCatalogs(storeId)
  const preview = updates.find(update => update.latest.id === searchParams?.preview)
  const selected = activeCatalogs.find(c => c.versionId === searchParams?.versionId) ?? activeCatalogs[0]
  const catalogKey = [storeId, ...activeCatalogs.map(c => c.activationId + ':' + c.activatedAt)].join('|')
  const scope = searchParams?.scope === 'lente' ? 'lente' : 'laboratorio'
  const initialLabFilters = {
    search: typeof searchParams?.q === 'string' ? searchParams.q : '',
    clinicalFilter: typeof searchParams?.clinical === 'string' ? searchParams.clinical : null,
    materialFilter: typeof searchParams?.material === 'string' ? searchParams.material : null,
    indiceFilter:
      typeof searchParams?.indice === 'string' && searchParams.indice.trim() !== ''
        ? Number(searchParams.indice)
        : null,
    alturaFilter: searchParams?.altura && Number.isFinite(Number(searchParams.altura)) ? Number(searchParams.altura) : null,
    featureFilter:
      typeof searchParams?.feature === 'string' && searchParams.feature.trim() !== ''
        ? searchParams.feature
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
        : [],
    sectionFilter: typeof searchParams?.section === 'string' ? searchParams.section : null,
  }
  const currentTableParams = new URLSearchParams()
  currentTableParams.set('scope', scope)
  if (typeof searchParams?.versionId === 'string' && searchParams.versionId.trim()) {
    currentTableParams.set('versionId', searchParams.versionId.trim())
  }
  if (typeof searchParams?.q === 'string' && searchParams.q.trim()) {
    currentTableParams.set('q', searchParams.q.trim())
  }
  if (typeof searchParams?.clinical === 'string' && searchParams.clinical.trim()) {
    currentTableParams.set('clinical', searchParams.clinical.trim())
  }
  if (typeof searchParams?.material === 'string' && searchParams.material.trim()) {
    currentTableParams.set('material', searchParams.material.trim())
  }
  if (typeof searchParams?.indice === 'string' && searchParams.indice.trim()) {
    currentTableParams.set('indice', searchParams.indice.trim())
  }
  if (typeof searchParams?.feature === 'string' && searchParams.feature.trim()) {
    currentTableParams.set('feature', searchParams.feature.trim())
  }
  if (typeof searchParams?.section === 'string' && searchParams.section.trim()) {
    currentTableParams.set('section', searchParams.section.trim())
  }
  if (initialLabFilters.alturaFilter != null) currentTableParams.set('altura', String(initialLabFilters.alturaFilter))
  const returnTo = `/dashboard/loja/${storeId}/tabela-precos?${currentTableParams.toString()}`

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <PriceTableHeader
          storeId={storeId}
          scope={scope}
          versions={versions}
          activeCatalogs={activeCatalogs}
          canManage={canManage}
          updates={canManage ? updates : []}
          preview={preview}
        />

        {preview ? (
          <Suspense key={preview.latest.id} fallback={<p role="status">Carregando preços…</p>}>
            <CatalogPreview update={preview} />
          </Suspense>
        ) : canManage && updates.length > 0 && (
          <CatalogNotice storeId={storeId} userId={user.id} updates={updates} />
        )}

        {!preview && scope === 'laboratorio' && !selected ? (
          <div className="flex items-center justify-center px-2 py-4 text-white">
            <div className="max-w-2xl rounded-[2rem] border border-white/10 bg-slate-900/80 p-8 text-center shadow-[0_25px_80px_rgba(2,6,23,0.45)]">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-cyan-500/10 text-cyan-200">
                <Tag className="h-8 w-8" />
              </div>
              <h1 className="text-3xl font-black tracking-tight text-white">
                Ative pelo menos uma tabela primeiro
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Na parte superior direita, clique em “Tabelas disponíveis”. Escolha uma ou mais
                tabelas de preços e ative-as para esta loja. Depois, volte a esta tela para
                consultar os valores.
              </p>
            </div>
          </div>
        ) : null}

        {scope === 'lente' && !selected ? (
          <div className="flex items-center justify-center px-2 py-4 text-white">
            <div className="max-w-2xl rounded-[2rem] border border-white/10 bg-slate-900/80 p-8 text-center shadow-[0_25px_80px_rgba(2,6,23,0.45)]">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-cyan-500/10 text-cyan-200">
                <Tag className="h-8 w-8" />
              </div>
              <h1 className="text-3xl font-black tracking-tight text-white">
                Ative pelo menos uma tabela primeiro
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Na parte superior direita, clique em “Tabelas disponíveis”. Escolha uma ou mais
                tabelas e ative-as para esta loja. Depois, volte a esta tela para pesquisar entre
                os laboratórios.
              </p>
            </div>
          </div>
        ) : null}

        {!preview && scope === 'laboratorio' && selected && (
          <Suspense key={catalogKey + returnTo} fallback={<p role="status" className="p-5 text-slate-300">Carregando famílias de lentes…</p>}>
            <LabTable storeId={storeId} selected={selected} catalogs={activeCatalogs} filters={initialLabFilters} returnTo={returnTo} />
          </Suspense>
        )}
        {!preview && scope === 'lente' && selected && (
          <PriceTableLensSearchInterface key={catalogKey} storeId={storeId} activeCount={activeCatalogs.length} />
        )}
      </div>
    </div>
  )
}

async function LabTable({ storeId, selected, catalogs, filters, returnTo }: {
  storeId: number
  selected: PriceTableCatalogOption
  catalogs: PriceTableCatalogOption[]
  filters: React.ComponentProps<typeof PriceTableInterface>['initialFilters']
  returnTo: string
}) {
  const [data, names] = await Promise.all([readLab(storeId, catalogs, selected), readGeometryNames()])
  return <PriceTableInterface data={data} embedded initialFilters={filters} geometryFamilyNames={names} returnTo={returnTo} />
}
