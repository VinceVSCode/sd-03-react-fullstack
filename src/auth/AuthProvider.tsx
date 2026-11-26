/** Holds the signed-in user for the whole app, and ends the session on time. */

import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import { createApi } from '../api/client.ts'
import { authReducer, type AuthAction, type AuthState } from './authReducer.ts'
import { AuthContext, type AuthContextValue } from './context.ts'
import {
  clearSession,
  isExpired,
  loadSession,
  saveSession,
  sessionEnd,
  type Session,
} from './session.ts'

function initialState(): AuthState {
  return { session: loadSession(), notice: null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, undefined, initialState)

  // The API client reads the session from this ref, so the client is created only once.
  // The ref and sessionStorage change together with the state, in `update`, so a screen
  // that loads data right after sign-in already sends the new token.
  const sessionRef = useRef<Session | null>(state.session)

  const update = useCallback((action: AuthAction) => {
    const next = authReducer({ session: sessionRef.current, notice: null }, action).session
    sessionRef.current = next
    if (next) saveSession(next)
    else clearSession()
    dispatch(action)
  }, [])

  const api = useMemo(
    () =>
      // The ref is read only when a request is sent, never during render.
      // oxlint-disable-next-line react/refs
      createApi({
        getToken: () => {
          const session = sessionRef.current
          if (!session) return null
          if (isExpired(session)) {
            update({ type: 'signedOut', reason: 'timeout' })
            return null
          }
          return session.token
        },
        onUnauthorized: () => update({ type: 'signedOut', reason: 'rejected' }),
      }),
    [update],
  )

  // Sign out when the 20 minutes are up. A sleeping laptop delays timers, so also check
  // whenever the tab becomes visible again.
  useEffect(() => {
    const session = state.session
    if (!session) return undefined
    const signOutIfExpired = () => {
      if (isExpired(session)) update({ type: 'signedOut', reason: 'timeout' })
    }
    const timer = window.setTimeout(signOutIfExpired, Math.max(0, session.expiresAt - Date.now()))
    document.addEventListener('visibilitychange', signOutIfExpired)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', signOutIfExpired)
    }
  }, [state.session, update])

  const logIn = useCallback(
    async (username: string, password: string) => {
      const token = await api.logIn(username, password)
      update({
        type: 'signedIn',
        session: {
          token: token.access_token,
          username,
          expiresAt: sessionEnd(Date.now(), token.expires_in),
        },
      })
    },
    [api, update],
  )

  const logOut = useCallback(() => update({ type: 'signedOut', reason: 'manual' }), [update])
  const clearNotice = useCallback(() => dispatch({ type: 'noticeCleared' }), [])

  const value = useMemo<AuthContextValue>(
    () => ({ session: state.session, notice: state.notice, api, logIn, logOut, clearNotice }),
    [state.session, state.notice, api, logIn, logOut, clearNotice],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
