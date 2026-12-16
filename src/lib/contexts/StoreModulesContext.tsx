'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_STORE_MODULES, StoreModules } from '@/lib/store-modules'

const ExternalAssemblyContext = createContext(false)
export const useExternalAssembly = () => useContext(ExternalAssemblyContext)

const StoreModulesContext = createContext<StoreModules>(DEFAULT_STORE_MODULES)

export function StoreModulesProvider({
  children,
  externalAssembly = false,
  modules,
}: {
  children: React.ReactNode
  externalAssembly?: boolean
  modules: StoreModules
}) {
  return (
    <StoreModulesContext.Provider value={modules}>
      <ExternalAssemblyContext.Provider value={externalAssembly}>{children}</ExternalAssemblyContext.Provider>
    </StoreModulesContext.Provider>
  )
}

export function useStoreModules() {
  return useContext(StoreModulesContext)
}
