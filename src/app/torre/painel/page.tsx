import { redirect } from 'next/navigation'
import { requireTowerPortalAccess } from '@/lib/auth/tower-portal'
import {
  getTowerPortalHeaderStatus,
  listTowerPortalSessions,
  listTowerPreAttendances,
  searchTowerPortalCustomers,
} from '@/lib/actions/tower-portal.actions'
import TowerPortalWorkspace from '@/components/tower-portal/TowerPortalWorkspace'

export const dynamic = 'force-dynamic'

export default async function TowerPortalPage() {
  await requireTowerPortalAccess()

  const [headerStatus, sessionsResult, customersResult, queueResult] = await Promise.all([
    getTowerPortalHeaderStatus(),
    listTowerPortalSessions(),
    searchTowerPortalCustomers(''),
    listTowerPreAttendances(),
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
    />
  )
}
