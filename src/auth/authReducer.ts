/** The signed-in user state. Every change goes through this one reducer. */

import type { Session } from './session.ts'

export type SignOutReason = 'manual' | 'timeout' | 'rejected'

export interface AuthState {
  session: Session | null
  /** A message for the sign-in page, such as why the last session ended. */
  notice: string | null
}

export type AuthAction =
  | { type: 'signedIn'; session: Session }
  | { type: 'signedOut'; reason: SignOutReason }
  | { type: 'noticeCleared' }

export const SIGN_OUT_NOTICES: Record<SignOutReason, string | null> = {
  manual: 'You have signed out.',
  timeout: 'Your session ended after 20 minutes. Please sign in again.',
  rejected: 'Your session has ended. Please sign in again.',
}

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'signedIn':
      return { session: action.session, notice: null }
    case 'signedOut':
      // Signing out twice (for example a timer and a 401 together) keeps the first notice.
      if (!state.session) return state
      return { session: null, notice: SIGN_OUT_NOTICES[action.reason] }
    case 'noticeCleared':
      return state.notice ? { ...state, notice: null } : state
  }
}
