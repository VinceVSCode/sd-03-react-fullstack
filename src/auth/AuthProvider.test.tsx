import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi.ts'
import { signedIn } from '../test/renderApp.tsx'
import { AuthProvider } from './AuthProvider.tsx'
import { useAuth } from './useAuth.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

function Probe() {
  const { session, notice, api } = useAuth()
  return (
    <>
      <p>{session ? 'signed in' : `signed out: ${notice}`}</p>
      <button type="button" onClick={() => api.books.list().catch(() => undefined)}>
        Load
      </button>
    </>
  )
}

test('the app signs out when the API refuses the token', async () => {
  const api = mockApi({ 'GET /books': () => ({ status: 401, body: { detail: 'Not signed in' } }) })
  signedIn(5, 'old-token')
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
  expect(screen.getByText('signed in')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Load' }))
  expect(
    await screen.findByText('signed out: Your session has ended. Please sign in again.'),
  ).toBeInTheDocument()
  expect(api.calls[0]?.headers.authorization).toBe('Bearer old-token')
})

test('useAuth outside the provider says what is wrong', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  expect(() => render(<Probe />)).toThrow('useAuth() must be used inside <AuthProvider>')
})
