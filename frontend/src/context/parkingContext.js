import { createContext, useContext } from 'react'

export const ParkingContext = createContext(null)

export function useParking() {
  const context = useContext(ParkingContext)
  if (!context) throw new Error('useParking must be used within a ParkingProvider')
  return context
}
