import type { Metadata } from 'next'
import { requireTowerPortalAccess } from '@/lib/auth/tower-portal'

export const metadata: Metadata = {
  title: 'Portal da Torre | Neosmart',
  robots: { index: false, follow: false },
}

export default async function TowerPortalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireTowerPortalAccess()
  return <>{children}</>
}
