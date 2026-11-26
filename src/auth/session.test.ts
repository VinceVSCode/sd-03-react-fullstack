import { expect, test } from 'vitest'
import {
  clearSession,
  isExpired,
  loadSession,
  saveSession,
  SESSION_MINUTES,
  sessionEnd,
  type Session,
} from './session.ts'

const NOW = Date.UTC(2026, 10, 26, 9, 0)
const MINUTE = 60_000
const SESSION: Session = { token: 'abc', username: 'librarian', expiresAt: NOW + 20 * MINUTE }

test('a session lasts 20 minutes from sign-in', () => {
  expect(SESSION_MINUTES).toBe(20)
  expect(sessionEnd(NOW, 30 * 60)).toBe(NOW + 20 * MINUTE)
})

test('a session never outlives its token', () => {
  expect(sessionEnd(NOW, 5 * 60)).toBe(NOW + 5 * MINUTE)
})

test('a saved session is loaded again, as after a reload', () => {
  saveSession(SESSION)
  expect(loadSession(NOW + 19 * MINUTE)).toEqual(SESSION)
})

test('an ended session is not loaded, and is removed', () => {
  saveSession(SESSION)
  expect(isExpired(SESSION, NOW + 20 * MINUTE)).toBe(true)
  expect(loadSession(NOW + 20 * MINUTE)).toBeNull()
  expect(sessionStorage.length).toBe(0)
})

test('damaged or missing data means signed out', () => {
  expect(loadSession(NOW)).toBeNull()
  sessionStorage.setItem('library.session', '{not json')
  expect(loadSession(NOW)).toBeNull()
  sessionStorage.setItem('library.session', JSON.stringify({ token: '', username: 'x', expiresAt: NOW + MINUTE }))
  expect(loadSession(NOW)).toBeNull()
})

test('signing out clears the saved session', () => {
  saveSession(SESSION)
  clearSession()
  expect(loadSession(NOW)).toBeNull()
})
