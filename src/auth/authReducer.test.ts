import { expect, test } from 'vitest'
import { authReducer, SIGN_OUT_NOTICES, type AuthState } from './authReducer.ts'

const SESSION = { token: 'abc', username: 'librarian', expiresAt: 1 }
const SIGNED_OUT: AuthState = { session: null, notice: null }
const SIGNED_IN: AuthState = { session: SESSION, notice: null }

test('signing in stores the session and clears the notice', () => {
  const state = authReducer({ session: null, notice: 'old' }, { type: 'signedIn', session: SESSION })
  expect(state).toEqual(SIGNED_IN)
})

test.each(['manual', 'timeout', 'rejected'] as const)('signing out (%s) says why', (reason) => {
  const state = authReducer(SIGNED_IN, { type: 'signedOut', reason })
  expect(state).toEqual({ session: null, notice: SIGN_OUT_NOTICES[reason] })
})

test('signing out twice keeps the first reason', () => {
  const once = authReducer(SIGNED_IN, { type: 'signedOut', reason: 'timeout' })
  expect(authReducer(once, { type: 'signedOut', reason: 'rejected' })).toBe(once)
})

test('the notice can be cleared', () => {
  const state = authReducer({ session: null, notice: 'x' }, { type: 'noticeCleared' })
  expect(state).toEqual(SIGNED_OUT)
  expect(authReducer(state, { type: 'noticeCleared' })).toBe(state)
})
