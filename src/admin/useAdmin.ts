import { useContext } from 'react'
import { AdminContext, type AdminContextValue } from './adminContext.ts'

/** The signed-in admin, the admin API client, sign-in and sign-out. Use inside <AdminProvider>. */
export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext)
  if (!value) throw new Error('useAdmin() must be used inside <AdminProvider>')
  return value
}
