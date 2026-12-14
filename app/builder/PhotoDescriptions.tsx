'use client'
import { createContext, useContext, type ReactNode } from 'react'

const ByAddress = createContext<Record<string, string>>({})

/** Hands the page's photo descriptions to the pictures inside it. */
export function PhotoDescriptions({ byAddress, children }: { byAddress?: Record<string, string>; children: ReactNode }) {
  return <ByAddress.Provider value={byAddress ?? {}}>{children}</ByAddress.Provider>
}

/** The words for a picture: the ones the block was given, otherwise the photo's own description. */
export function useDescribe(): (src: unknown, given?: string) => string {
  const byAddress = useContext(ByAddress)
  return (src, given) => given || (typeof src === 'string' ? byAddress[src] ?? '' : '')
}
