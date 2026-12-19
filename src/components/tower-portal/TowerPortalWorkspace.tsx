'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import {
  Activity, ArrowRight, Clock3, LogOut, MonitorCog, Plus, RefreshCw, Send, Users, Settings,
} from 'lucide-react'
import { logoutAndRedirect } from '@/lib/auth/logout'
import type {
  TowerPortalCustomerSummary,
  TowerPortalHeaderStatus,
  TowerPortalSessionListItem,
  TowerPreAttendanceItem,
} from '@/lib/actions/tower-portal.actions'
import { TowerUsageAssistant } from '@/components/help/UsageAssistant'
import TowerSessionsTab from '@/components/tower-portal/TowerSessionsTab'
import TowerCustomersMeasurementsTab from '@/components/tower-portal/TowerCustomersMeasurementsTab'
import TowerPreAttendanceTab from '@/components/tower-portal/TowerPreAttendanceTab'

const TowerSettingsTab = dynamic(() => import('./TowerSettingsTab'))
type TabId = 'sessions' | 'customers' | 'pre-attendance' | 'settings'
type Props = {
  headerStatus: TowerPortalHeaderStatus
  initialSessions: TowerPortalSessionListItem[]
  initialCustomers: TowerPortalCustomerSummary[]
  initialQueue: TowerPreAttendanceItem[]
}

const views = {
  sessions: {
    label: 'Atendimentos',
    description: 'Acompanhe as sessões da Torre e consulte grau, medidas e relatórios.',
    icon: Activity,
  },
  customers: {
    label: 'Clientes e medidas',
    description: 'Encontre um cliente para consultar medidas, imprimir fichas e compartilhar relatórios.',
    icon: Users,
  },
  'pre-attendance': {
    label: 'Pré-atendimentos',
    description: 'Prepare um atendimento no PC e acompanhe quando a Torre baixar o envio.',
    icon: Send,
  },
  settings: {
    label: 'Configurações',
    description: 'Gerencie o menu, as tabelas de preços e as preferências comerciais da Torre.',
    icon: Settings,
  },
} satisfies Record<TabId, { label: string; description: string; icon: typeof Activity }>

const viewIds = Object.keys(views) as TabId[]
const menuItemClass = 'relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center text-[11px] font-semibold transition-colors sm:flex-row sm:gap-2 sm:text-sm xl:justify-start xl:px-3'
const inactiveMenuItemClass = 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
const focusClass = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300'

function formatDateTime(value: string) {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
  }).format(parsed)
}

export default function TowerPortalWorkspace({ headerStatus, initialSessions, initialCustomers, initialQueue }: Props) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<TabId>('sessions')
  const [visited, setVisited] = useState<TabId[]>(['sessions'])
  const [measurementCustomerId, setMeasurementCustomerId] = useState<number | null>(null)
  const [queuedCount, setQueuedCount] = useState(headerStatus.queuedCount)
  const [refreshing, startRefreshing] = useTransition()
  const heading = useRef<HTMLHeadingElement>(null)
  const focusOnNavigation = useRef(false)

  useEffect(() => {
    setQueuedCount(headerStatus.queuedCount)
  }, [headerStatus])

  useEffect(() => {
    if (focusOnNavigation.current) heading.current?.focus()
    focusOnNavigation.current = false
  }, [activeTab])

  function openView(id: TabId) {
    if (id === activeTab) return
    focusOnNavigation.current = true
    setVisited(current => current.includes(id) ? current : [...current, id])
    setActiveTab(id)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 [color-scheme:dark] print:min-h-0 print:bg-white print:[color-scheme:light]">
      <a href="#portal-conteudo" className={`sr-only fixed left-4 top-4 z-50 rounded-lg bg-cyan-300 px-4 py-3 font-semibold text-slate-950 focus:not-sr-only print:hidden ${focusClass}`}>
        Ir para o conteúdo
      </a>
      <div className="mx-auto min-h-screen max-w-[1680px] xl:grid xl:grid-cols-[15.5rem_minmax(0,1fr)] print:block print:min-h-0">
        <aside className="border-b border-slate-800 bg-slate-900/70 xl:sticky xl:top-0 xl:flex xl:h-dvh xl:flex-col xl:self-start xl:border-b-0 xl:border-r print:hidden">
          <div className="flex min-w-0 items-center gap-3 px-4 py-4 sm:px-6 xl:py-8">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-cyan-300 text-slate-950">
              <MonitorCog className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">Portal da Torre</p>
              <p className="truncate text-xs text-slate-400">{headerStatus.storeName}</p>
            </div>
          </div>
          <nav aria-label="Navegação do Portal da Torre" className="grid grid-cols-2 gap-1.5 px-3 pb-3 sm:grid-cols-4 sm:px-5 xl:grid-cols-1 xl:gap-2">
            {viewIds.map(id => {
              const { icon: Icon, label } = views[id]
              const active = id === activeTab
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => openView(id)}
                  className={`${menuItemClass} ${focusClass} ${active
                    ? 'border-cyan-300/30 bg-cyan-300/10 text-cyan-100'
                    : inactiveMenuItemClass}`}
                >
                  {active && <span aria-hidden="true" className="absolute inset-y-3 left-0 w-0.5 rounded-r bg-cyan-300" />}
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                  {id === 'pre-attendance' && queuedCount > 0 && (
                    <span className="hidden rounded-md bg-cyan-300/10 px-1.5 text-xs tabular-nums text-cyan-100 xl:ml-auto xl:inline">
                      {queuedCount}<span className="sr-only"> na fila</span>
                    </span>
                  )}
                </button>
              )
            })}
            <TowerUsageAssistant storeId={headerStatus.storeId} storeName={headerStatus.storeName} className={`${menuItemClass} ${inactiveMenuItemClass} ${focusClass}`} />
          </nav>

          {headerStatus.userName && (
            <div className="mx-5 mb-6 mt-auto hidden items-center gap-3 border-t border-slate-800 pt-5 xl:flex">
              <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-800 text-sm font-bold text-cyan-200">
                {headerStatus.userName.trim().slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-200">{headerStatus.userName}</p>
                <p className="text-xs text-slate-400">Loja {headerStatus.storeId}</p>
              </div>
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-7 lg:px-9 print:hidden">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-800 bg-slate-900 text-cyan-200">
                <Clock3 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-medium text-slate-400">Última sincronização da Torre</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-slate-100">
                  {headerStatus.lastDeviceSyncAt ? formatDateTime(headerStatus.lastDeviceSyncAt) : 'Nenhum envio recebido'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => startRefreshing(() => router.refresh())} disabled={refreshing} className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-800 px-3 text-sm font-semibold text-slate-200 hover:bg-slate-900 disabled:opacity-60 ${focusClass}`}>
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
                {refreshing ? 'Atualizando…' : 'Atualizar'}
              </button>
              <button type="button" onClick={() => void logoutAndRedirect('/login')} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-300 hover:bg-slate-900 ${focusClass}`}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sair
              </button>
            </div>
          </header>

          <main id="portal-conteudo" className="relative mx-auto min-w-0 max-w-[1350px] px-4 pb-10 pt-6 sm:px-7 sm:pt-8 lg:px-9 print:max-w-none print:p-0">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8 print:hidden">
              <div className="min-w-0">
                <h1 ref={heading} tabIndex={-1} className="break-words text-3xl font-bold tracking-tight text-white focus:outline-none sm:text-[2.5rem] sm:leading-tight">
                  {views[activeTab].label}
                </h1>
                <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-slate-400">{views[activeTab].description}</p>
              </div>
              {activeTab !== 'pre-attendance' && activeTab !== 'settings' && (
                <button type="button" onClick={() => openView('pre-attendance')} className={`inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-cyan-200 ${focusClass}`}>
                  <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
                  Novo pré-atendimento
                  <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div hidden={activeTab !== 'sessions'}>
              <TowerSessionsTab
                initialSessions={initialSessions}
                queuedCount={queuedCount}
                onOpenQueue={() => openView('pre-attendance')}
                onOpenMeasurements={customerId => {
                  setMeasurementCustomerId(customerId)
                  openView('customers')
                }}
              />
            </div>
            {visited.includes('customers') && (
              <div hidden={activeTab !== 'customers'}>
                <TowerCustomersMeasurementsTab
                  storeName={headerStatus.storeName}
                  initialCustomers={initialCustomers}
                  initialCustomerId={measurementCustomerId}
                />
              </div>
            )}
            {activeTab === 'settings' && <TowerSettingsTab />}
            {visited.includes('pre-attendance') && (
              <div hidden={activeTab !== 'pre-attendance'}>
                <TowerPreAttendanceTab initialQueue={initialQueue} initialCustomers={initialCustomers} onQueueCountChange={setQueuedCount} />
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
