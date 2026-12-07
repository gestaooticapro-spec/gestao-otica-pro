'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_TENANT_FEATURE_FLAGS } from '@/lib/tenant-features'

export type TenantFeatureFlags = {
  indicated_by_enabled: boolean
  daily_closing_email_enabled: boolean
}

type TenantFeaturesContextValue = TenantFeatureFlags & {
  currentUserId: string | null
}

const TenantFeaturesContext = createContext<TenantFeaturesContextValue>({
  ...DEFAULT_TENANT_FEATURE_FLAGS,
  currentUserId: null,
})

export function TenantFeaturesProvider({
  children,
  features,
  currentUserId = null,
}: {
  children: React.ReactNode
  features: TenantFeatureFlags
  currentUserId?: string | null
}) {
  return (
    <TenantFeaturesContext.Provider value={{ ...features, currentUserId }}>
      {children}
    </TenantFeaturesContext.Provider>
  )
}

export function useTenantFeatures(): TenantFeatureFlags {
  const { indicated_by_enabled, daily_closing_email_enabled } = useContext(TenantFeaturesContext)
  return { indicated_by_enabled, daily_closing_email_enabled }
}

export function useCurrentUserId(): string | null {
  return useContext(TenantFeaturesContext).currentUserId
}
