import Link from 'next/link'
import LogoutButton from '@/components/LogoutButton'
import ExternalApiKeysAdmin from '@/components/admin/ExternalApiKeysAdmin'
import { getExternalApiKeysData } from '@/lib/actions/external-api-admin.actions'

export const dynamic = 'force-dynamic'

export default async function ExternalApiIntegrationsPage() {
  const data = await getExternalApiKeysData()

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-6 text-slate-50 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-4">
            <Link
              href="/admin/torres"
              className="text-sm font-semibold text-amber-300 hover:underline"
            >
              ← Torres
            </Link>
            <span className="text-slate-700">|</span>
            <span className="text-sm font-semibold text-slate-200">
              Integrações — API Externa v1
            </span>
          </div>
          <div className="min-w-[6rem]">
            <LogoutButton />
          </div>
        </header>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-slate-50">
            Tokens de API Externa (Somente Leitura)
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
            Emita e revogue chaves Bearer com escopo <code className="text-amber-300">sales:read</code> para sistemas externos de RH, BI ou metas. Nenhum dado pessoal (PII) de cliente ou receita é exposto.
          </p>
        </div>

        <ExternalApiKeysAdmin initialData={data} />
      </div>
    </main>
  )
}
