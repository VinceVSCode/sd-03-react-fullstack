import { useContext } from 'react'
import { AuthContext, type AuthContextValue } from './context.ts'

/** The signed-in user, the API client, and sign-in and sign-out. Use inside <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth() must be used inside <AuthProvider>')
  return value
}
