'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Clock3,
  LogOut,
  MonitorCog,
  RefreshCw,
  Send,
  Settings2,
  Users,
} from 'lucide-react'
import { logoutAndRedirect } from '@/lib/auth/logout'
import type {
  TowerPortalCustomerSummary,
  TowerPortalHeaderStatus,
  TowerPortalSessionListItem,
  TowerPreAttendanceItem,
} from '@/lib/actions/tower-portal.actions'
import type { TowerRemoteConfig } from '@/lib/tower/remote-config'
import TowerSessionsTab from '@/components/tower-portal/TowerSessionsTab'
import TowerCustomersMeasurementsTab from '@/components/tower-portal/TowerCustomersMeasurementsTab'
import TowerPreAttendanceTab from '@/components/tower-portal/TowerPreAttendanceTab'
import TowerSettingsTab from '@/components/tower-portal/TowerSettingsTab'

type TabId = 'sessions' | 'customers' | 'pre-attendance' | 'settings'

type Props = {
  headerStatus: TowerPortalHeaderStatus
  initialSessions: TowerPortalSessionListItem[]
  initialCustomers: TowerPortalCustomerSummary[]
  initialQueue: TowerPreAttendanceItem[]
  initialConfig: TowerRemoteConfig | null
}

function formatDateTime(value: string | null) {
  if (!value) return 'Nenhum envio sincronizado ainda'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed)
}

export default function TowerPortalWorkspace({
  headerStatus,
  initialSessions,
  initialCustomers,
  initialQueue,
  initialConfig,
}: Props) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<TabId>('sessions')
  const [queuedCount, setQueuedCount] = useState(headerStatus.queuedCount)
  const [refreshing, startRefreshing] = useTransition()

  function handleRefresh() {
    startRefreshing(() => {
      router.refresh()
    })
  }

  const tabs: Array<{ id: TabId; label: string; icon: typeof Activity; badge?: number }> = [
    { id: 'sessions', label: 'Atendimentos da Torre', icon: Activity },
    { id: 'customers', label: 'Clientes & Medidas', icon: Users },
    { id: 'pre-attendance', label: 'Pre-Atendimento', icon: Send, badge: queuedCount },
    { id: 'settings', label: 'Configuracoes da Torre', icon: Settings2 },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="print:hidden border-b border-white/10 bg-slate-900/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-300">
              <MonitorCog className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-black tracking-tight text-white sm:text-lg">
                  Portal da Torre — {headerStatus.storeName}
                </h1>
                <span className="rounded-full border border-white/10 bg-slate-950 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Loja #{headerStatus.storeId}
                </span>
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5 text-cyan-300" />
                  Ultimo envio da Torre: <strong className="text-slate-200">{formatDateTime(headerStatus.lastDeviceSyncAt)}</strong>
                </span>
                {headerStatus.userName && (
                  <span>· Operador: <strong className="text-slate-300">{headerStatus.userName}</strong></span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-xs font-bold text-slate-200 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => void logoutAndRedirect('/login')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-xs font-bold text-slate-300 hover:bg-white/5"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>

        <nav
          aria-label="Navegacao do Portal da Torre"
          className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-3 sm:px-6"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  active
                    ? 'bg-cyan-300 text-slate-950'
                    : 'border border-white/10 bg-slate-950/50 text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${
                      active ? 'bg-slate-950 text-cyan-200' : 'bg-amber-300/20 text-amber-200'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        {activeTab === 'sessions' && <TowerSessionsTab initialSessions={initialSessions} />}
        {activeTab === 'customers' && (
          <TowerCustomersMeasurementsTab
            storeName={headerStatus.storeName}
            initialCustomers={initialCustomers}
          />
        )}
        {activeTab === 'pre-attendance' && (
          <TowerPreAttendanceTab
            initialQueue={initialQueue}
            initialCustomers={initialCustomers}
            onQueueCountChange={setQueuedCount}
          />
        )}
        {activeTab === 'settings' && (
          <TowerSettingsTab storeId={headerStatus.storeId} initialConfig={initialConfig} />
        )}
      </main>
    </div>
  )
}
