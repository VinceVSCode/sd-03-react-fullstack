import { createContext } from 'react'
import type { AdminApi } from '../api/adminClient.ts'
import type { Session } from '../auth/session.ts'

export interface AdminContextValue {
  session: Session | null
  notice: string | null
  /** The admin API client. It sends the admin's token, and signs out when it is refused. */
  api: AdminApi
  /** Sign in as the admin. Throws an ApiError when refused. */
  logIn: (username: string, password: string) => Promise<void>
  logOut: () => void
  clearNotice: () => void
}

export const AdminContext = createContext<AdminContextValue | null>(null)
