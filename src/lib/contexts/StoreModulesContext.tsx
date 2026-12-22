'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_STORE_MODULES, StoreModules } from '@/lib/store-modules'
import { DEFAULT_MANUAL_READY_PICKUP_TEMPLATE } from '@/lib/whatsapp/manual-messages'

const ExternalAssemblyContext = createContext(false)
export const useExternalAssembly = () => useContext(ExternalAssemblyContext)

const ReadyPickupMessageContext = createContext<string>(DEFAULT_MANUAL_READY_PICKUP_TEMPLATE)
export const useReadyPickupMessageTemplate = () => useContext(ReadyPickupMessageContext)

const StoreModulesContext = createContext<StoreModules>(DEFAULT_STORE_MODULES)

export function StoreModulesProvider({
  children,
  externalAssembly = false,
  readyPickupMessageTemplate = DEFAULT_MANUAL_READY_PICKUP_TEMPLATE,
  modules,
}: {
  children: React.ReactNode
  externalAssembly?: boolean
  readyPickupMessageTemplate?: string
  modules: StoreModules
}) {
  return (
    <StoreModulesContext.Provider value={modules}>
      <ExternalAssemblyContext.Provider value={externalAssembly}>
        <ReadyPickupMessageContext.Provider value={readyPickupMessageTemplate}>
          {children}
        </ReadyPickupMessageContext.Provider>
      </ExternalAssemblyContext.Provider>
    </StoreModulesContext.Provider>
  )
}

export function useStoreModules() {
  return useContext(StoreModulesContext)
}
