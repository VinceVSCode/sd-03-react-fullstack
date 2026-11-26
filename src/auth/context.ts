import { createContext } from 'react'
import type { Api } from '../api/client.ts'
import type { Session } from './session.ts'

export interface AuthContextValue {
  session: Session | null
  notice: string | null
  /** The API client. It sends the current token, and signs out when the API refuses it. */
  api: Api
  /** Sign in. Throws an ApiError when the API refuses. */
  logIn: (username: string, password: string) => Promise<void>
  logOut: () => void
  clearNotice: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
