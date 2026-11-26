/** The whole sign-in to sign-out flow, through the real pages and routes. */

import { act, screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi.ts'
import { renderApp, signedIn } from '../test/renderApp.tsx'

const TOKEN = { access_token: 'abc', token_type: 'bearer', expires_in: 1800 }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function mockLogin() {
  return mockApi({
    'POST /auth/token': ({ body }) => {
      const { username, password } = body as Record<string, string>
      return username === 'librarian' && password === 'right'
        ? { body: TOKEN }
        : { status: 401, body: { detail: 'Wrong username or password' } }
    },
  })
}

async function signIn(user: UserEvent, password = 'right') {
  await user.type(screen.getByLabelText('Username'), ' librarian ')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

test('a wrong password shows the API message and stays on the sign-in page', async () => {
  mockLogin()
  const { user } = renderApp('/login')
  await signIn(user, 'wrong')
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password')
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
})

test('signing in opens the books, and shows who is signed in', async () => {
  mockLogin()
  const { user } = renderApp('/login')
  await signIn(user)
  expect(await screen.findByRole('heading', { name: 'Books' })).toBeInTheDocument()
  expect(screen.getByText(/librarian · session ends at/)).toBeInTheDocument()
})

test('a page that needs sign-in returns there after signing in', async () => {
  mockLogin()
  const { user } = renderApp('/loans')
  expect(screen.getByRole('heading', { name: 'Library sign-in' })).toBeInTheDocument()
  await signIn(user)
  expect(await screen.findByRole('heading', { name: 'Loans' })).toBeInTheDocument()
})

test('a reload keeps the session', () => {
  signedIn()
  renderApp('/members')
  expect(screen.getByRole('heading', { name: 'Members' })).toBeInTheDocument()
})

test('signing out returns to the sign-in page and forgets the session', async () => {
  signedIn()
  const { user } = renderApp('/books')
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(screen.getByRole('status')).toHaveTextContent('You have signed out.')
  expect(sessionStorage.getItem('library.session')).toBeNull()
})

test('the session ends 20 minutes after sign-in', () => {
  vi.useFakeTimers({ now: Date.UTC(2026, 10, 26, 9, 0) })
  signedIn(20)
  renderApp('/books')
  act(() => vi.advanceTimersByTime(19 * 60_000))
  expect(screen.getByRole('heading', { name: 'Books' })).toBeInTheDocument()

  act(() => vi.advanceTimersByTime(60_000))
  expect(screen.getByRole('status')).toHaveTextContent(
    'Your session ended after 20 minutes. Please sign in again.',
  )
})

test('the navigation links open each page', async () => {
  signedIn()
  const { user } = renderApp('/books')
  await user.click(screen.getByRole('link', { name: 'Members' }))
  expect(screen.getByRole('heading', { name: 'Members' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Members' })).toHaveAttribute('aria-current', 'page')
  await user.click(screen.getByRole('link', { name: 'Loans' }))
  expect(screen.getByRole('heading', { name: 'Loans' })).toBeInTheDocument()
})

test('an unknown address shows "Page not found"', () => {
  signedIn()
  renderApp('/nothing-here')
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
})
