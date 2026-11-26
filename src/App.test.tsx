import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { useAuth } from './auth/useAuth.ts'
import { mockApi } from './test/mockApi.ts'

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

async function signIn(password = 'right') {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Username'), ' librarian ')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  return user
}

test('a wrong password shows the API message and stays on the sign-in page', async () => {
  mockLogin()
  render(<App />)
  await signIn('wrong')
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password')
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
})

test('signing in shows who is signed in, and a reload keeps the session', async () => {
  mockLogin()
  const { unmount } = render(<App />)
  await signIn()
  expect(await screen.findByText('Signed in as librarian.')).toBeInTheDocument()

  unmount() // like a reload: the app starts again from sessionStorage
  render(<App />)
  expect(screen.getByText('Signed in as librarian.')).toBeInTheDocument()
})

test('signing out returns to the sign-in page and forgets the session', async () => {
  mockLogin()
  render(<App />)
  const user = await signIn()
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(screen.getByRole('status')).toHaveTextContent('You have signed out.')
  expect(sessionStorage.getItem('library.session')).toBeNull()
})

test('the session ends 20 minutes after sign-in', () => {
  const now = Date.UTC(2026, 10, 26, 9, 0)
  vi.useFakeTimers({ now })
  sessionStorage.setItem(
    'library.session',
    JSON.stringify({ token: 'abc', username: 'librarian', expiresAt: now + 20 * 60_000 }),
  )
  render(<App />)
  act(() => vi.advanceTimersByTime(19 * 60_000))
  expect(screen.getByText('Signed in as librarian.')).toBeInTheDocument()

  act(() => vi.advanceTimersByTime(60_000))
  expect(screen.getByRole('status')).toHaveTextContent(
    'Your session ended after 20 minutes. Please sign in again.',
  )
})

function Probe() {
  const { session, api } = useAuth()
  return (
    <>
      <p>{session ? 'signed in' : 'signed out'}</p>
      <button type="button" onClick={() => api.books.list().catch(() => undefined)}>
        Load
      </button>
    </>
  )
}

test('the app signs out when the API refuses the token', async () => {
  const api = mockApi({ 'GET /books': () => ({ status: 401, body: { detail: 'Not signed in' } }) })
  sessionStorage.setItem(
    'library.session',
    JSON.stringify({ token: 'old', username: 'librarian', expiresAt: Date.now() + 60_000 }),
  )
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
  expect(screen.getByText('signed in')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Load' }))
  expect(await screen.findByText('signed out')).toBeInTheDocument()
  expect(api.calls[0]?.headers.authorization).toBe('Bearer old')
})
