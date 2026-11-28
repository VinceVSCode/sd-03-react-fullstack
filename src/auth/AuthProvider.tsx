/** Holds the signed-in librarian for the whole app, and ends the session on time. */

import { useCallback, useMemo, type ReactNode } from 'react'
import { createApi } from '../api/client.ts'
import { AuthContext, type AuthContextValue } from './context.ts'
import { STORAGE_KEY } from './session.ts'
import { useSignedIn } from './useSignedIn.ts'

export function AuthProvider({ children }: { children: ReactNode }) {
  const { session, notice, getToken, signIn, reject, logOut, clearNotice } = useSignedIn(STORAGE_KEY)

  const api = useMemo(() => createApi({ getToken, onUnauthorized: reject }), [getToken, reject])

  const logIn = useCallback(
    async (username: string, password: string) => signIn(username, await api.logIn(username, password)),
    [api, signIn],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ session, notice, api, logIn, logOut, clearNotice }),
    [session, notice, api, logIn, logOut, clearNotice],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
