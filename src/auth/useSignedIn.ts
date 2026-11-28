/**
 * One signed-in session, kept in memory and in sessionStorage under `storageKey`, with
 * sign-out after 20 minutes. The librarian's and the admin's sign-ins both use it, each
 * with its own key, so they never mix.
 */

import { useCallback, useEffect, useReducer, useRef } from 'react'
import type { Token } from '../api/types.ts'
import { authReducer, type AuthAction, type AuthState } from './authReducer.ts'
import {
  clearSession,
  isExpired,
  loadSession,
  saveSession,
  sessionEnd,
  type Session,
} from './session.ts'

export function useSignedIn(storageKey: string) {
  const [state, dispatch] = useReducer(
    authReducer,
    storageKey,
    (key): AuthState => ({ session: loadSession(Date.now(), key), notice: null }),
  )

  // API clients read the session from this ref, so each client is created only once.
  // The ref and sessionStorage change together with the state, in `update`, so a screen
  // that loads data right after sign-in already sends the new token.
  const sessionRef = useRef<Session | null>(state.session)

  const update = useCallback(
    (action: AuthAction) => {
      const next = authReducer({ session: sessionRef.current, notice: null }, action).session
      sessionRef.current = next
      if (next) saveSession(next, storageKey)
      else clearSession(storageKey)
      dispatch(action)
    },
    [storageKey],
  )

  /** The token for the next request, or null (and sign-out) when the session is over. */
  const getToken = useCallback((): string | null => {
    const session = sessionRef.current
    if (!session) return null
    if (isExpired(session)) {
      update({ type: 'signedOut', reason: 'timeout' })
      return null
    }
    return session.token
  }, [update])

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

  /** Start a session with the token the API gave `username`. */
  const signIn = useCallback(
    (username: string, token: Token) =>
      update({
        type: 'signedIn',
        session: {
          token: token.access_token,
          username,
          expiresAt: sessionEnd(Date.now(), token.expires_in),
        },
      }),
    [update],
  )

  /** The API refused the token: sign out and say the session has ended. */
  const reject = useCallback(() => update({ type: 'signedOut', reason: 'rejected' }), [update])
  const logOut = useCallback(() => update({ type: 'signedOut', reason: 'manual' }), [update])
  const clearNotice = useCallback(() => dispatch({ type: 'noticeCleared' }), [])

  return { session: state.session, notice: state.notice, getToken, signIn, reject, logOut, clearNotice }
}
