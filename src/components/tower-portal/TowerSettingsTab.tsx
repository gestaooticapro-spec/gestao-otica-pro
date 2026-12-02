'use client'

import TowerRemoteConfigPanel from '@/components/tower/TowerRemoteConfigPanel'
import TowerRemoteCatalogPanel from '@/components/tower/TowerRemoteCatalogPanel'
import AiSuggestionConfigPanel from '@/components/config/AiSuggestionConfigPanel'
import type { TowerRemoteConfig } from '@/lib/tower/remote-config'

type Props = {
  storeId: number
  initialConfig: TowerRemoteConfig | null
}

export default function TowerSettingsTab({ storeId, initialConfig }: Props) {
  return (
    <div className="space-y-6">
      {initialConfig ? (
        <TowerRemoteConfigPanel
          storeId={storeId}
          endpoint="/api/tower/portal/configuration"
          initialConfig={initialConfig}
        />
      ) : (
        <div className="rounded-2xl border border-amber-300/20 bg-amber-300/10 p-5 text-sm text-amber-100">
          Nao foi possivel carregar a configuracao remota desta Torre.
        </div>
      )}

      <TowerRemoteCatalogPanel endpoint="/api/tower/portal/catalogs" />

      <section className="rounded-3xl border border-amber-300/15 bg-slate-900/80 p-6 sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-black uppercase tracking-[.16em] text-amber-300">Decisoes comerciais</p>
          <h2 className="mt-2 text-xl font-black text-white">Prioridades das sugestoes</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
            Estas estrelas e preferencias ajustam a ordem comercial depois da compatibilidade clinica.
          </p>
        </div>
        <AiSuggestionConfigPanel
          storeId={storeId}
          endpoint="/api/tower/portal/ai-suggestion-config"
          collapsible
        />
      </section>
    </div>
  )
}
