import { redirect } from 'next/navigation'
import { requireTowerPortalAccess } from '@/lib/auth/tower-portal'
import {
  getTowerPortalHeaderStatus,
  listTowerPortalSessions,
  listTowerPreAttendances,
  searchTowerPortalCustomers,
} from '@/lib/actions/tower-portal.actions'
import { readTowerRemoteConfig } from '@/lib/server/tower-remote-config'
import TowerPortalWorkspace from '@/components/tower-portal/TowerPortalWorkspace'

export const dynamic = 'force-dynamic'

export default async function TowerPortalPage() {
  const session = await requireTowerPortalAccess()

  const [headerStatus, sessionsResult, customersResult, queueResult, remoteConfig] = await Promise.all([
    getTowerPortalHeaderStatus(),
    listTowerPortalSessions(),
    searchTowerPortalCustomers(''),
    listTowerPreAttendances(),
    readTowerRemoteConfig(session.storeId, session.tenantId),
  ])

  if (!headerStatus) {
    redirect('/login')
  }

  return (
    <TowerPortalWorkspace
      headerStatus={headerStatus}
      initialSessions={sessionsResult.data ?? []}
      initialCustomers={customersResult.data ?? []}
      initialQueue={queueResult.data ?? []}
      initialConfig={remoteConfig}
    />
  )
}
