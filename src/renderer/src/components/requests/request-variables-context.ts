// The active environment's variables for fields inside a Requests tab; null turns highlighting off.
import { createContext, useContext } from 'react'

export const RequestVariablesContext = createContext<Readonly<Record<string, string>> | null>(null)

export function useRequestVariables(): Readonly<Record<string, string>> | null {
  return useContext(RequestVariablesContext)
}
