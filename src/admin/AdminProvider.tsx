/**
 * Holds the signed-in admin, apart from the librarian's sign-in (its own key in
 * sessionStorage), with the same 20-minute session.
 */

import { useCallback, useMemo, type ReactNode } from 'react'
import { createAdminApi } from '../api/adminClient.ts'
import { ADMIN_STORAGE_KEY } from '../auth/session.ts'
import { useSignedIn } from '../auth/useSignedIn.ts'
import { AdminContext, type AdminContextValue } from './adminContext.ts'

export function AdminProvider({ children }: { children: ReactNode }) {
  const { session, notice, getToken, signIn, reject, logOut, clearNotice } =
    useSignedIn(ADMIN_STORAGE_KEY)

  const api = useMemo(() => createAdminApi({ getToken, onUnauthorized: reject }), [getToken, reject])

  const logIn = useCallback(
    async (username: string, password: string) => signIn(username, await api.logIn(username, password)),
    [api, signIn],
  )

  const value = useMemo<AdminContextValue>(
    () => ({ session, notice, api, logIn, logOut, clearNotice }),
    [session, notice, api, logIn, logOut, clearNotice],
  )

  return <AdminContext value={value}>{children}</AdminContext>
}
