'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_STORE_MODULES, StoreModules } from '@/lib/store-modules'
import { DEFAULT_MANUAL_READY_PICKUP_TEMPLATE } from '@/lib/whatsapp/manual-messages'
import { DEFAULT_BIRTHDAY_GREETING_TEMPLATE } from '@/lib/whatsapp/birthday-greeting'

const ExternalAssemblyContext = createContext(false)
export const useExternalAssembly = () => useContext(ExternalAssemblyContext)

const ReadyPickupMessageContext = createContext<string>(DEFAULT_MANUAL_READY_PICKUP_TEMPLATE)
export const useReadyPickupMessageTemplate = () => useContext(ReadyPickupMessageContext)

const BirthdayGreetingMessageContext = createContext<string>(DEFAULT_BIRTHDAY_GREETING_TEMPLATE)
export const useBirthdayGreetingTemplate = () => useContext(BirthdayGreetingMessageContext)

const StoreModulesContext = createContext<StoreModules>(DEFAULT_STORE_MODULES)

export function StoreModulesProvider({
  children,
  externalAssembly = false,
  readyPickupMessageTemplate = DEFAULT_MANUAL_READY_PICKUP_TEMPLATE,
  birthdayGreetingTemplate = DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
  modules,
}: {
  children: React.ReactNode
  externalAssembly?: boolean
  readyPickupMessageTemplate?: string
  birthdayGreetingTemplate?: string
  modules: StoreModules
}) {
  return (
    <StoreModulesContext.Provider value={modules}>
      <ExternalAssemblyContext.Provider value={externalAssembly}>
        <ReadyPickupMessageContext.Provider value={readyPickupMessageTemplate}>
          <BirthdayGreetingMessageContext.Provider value={birthdayGreetingTemplate}>
            {children}
          </BirthdayGreetingMessageContext.Provider>
        </ReadyPickupMessageContext.Provider>
      </ExternalAssemblyContext.Provider>
    </StoreModulesContext.Provider>
  )
}

export function useStoreModules() {
  return useContext(StoreModulesContext)
}
