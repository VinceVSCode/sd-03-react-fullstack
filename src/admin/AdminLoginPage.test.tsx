import { screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Librarian } from '../api/adminClient.ts'
import { mockApi } from '../test/mockApi.ts'
import { adminSignedIn, renderApp, signedIn } from '../test/renderApp.tsx'

afterEach(() => vi.unstubAllGlobals())

const LIBRARIANS: Librarian[] = [
  { id: 1, username: 'librarian', created_at: '2026-11-20 09:00:00+00', disabled: false },
  { id: 2, username: 'maria', created_at: '2026-11-27 10:30:00+00', disabled: true },
]

function mockAdmin(options: { enabled?: boolean } = {}) {
  return mockApi({
    'GET /admin/status': () => ({
      body:
        options.enabled === false
          ? { enabled: false, reason: 'The admin is switched off. Set ADMIN_USERNAME and ADMIN_PASSWORD in .env, then restart.' }
          : { enabled: true, reason: null },
    }),
    'POST /admin/login': ({ body }) => {
      const { username, password } = body as { username: string; password: string }
      return username === 'admin' && password === 'right-password-here'
        ? { body: { access_token: 'admin-token', token_type: 'bearer', expires_in: 1200 } }
        : { status: 401, body: { detail: 'Wrong admin username or password.' } }
    },
    'GET /admin/librarians': ({ headers }) =>
      headers.authorization === 'Bearer admin-token'
        ? { body: { items: LIBRARIANS } }
        : { status: 401, body: { detail: 'Sign in as the admin first.' } },
  })
}

test('the admin pages ask for the admin sign-in first', async () => {
  mockAdmin()
  renderApp('/admin/librarians')
  expect(await screen.findByRole('heading', { name: 'Admin sign-in' })).toBeInTheDocument()
  expect(await screen.findByLabelText('Username')).toBeInTheDocument()
})

test("a librarian's sign-in does not open the admin pages", async () => {
  signedIn()
  mockAdmin()
  renderApp('/admin')
  expect(await screen.findByRole('heading', { name: 'Admin sign-in' })).toBeInTheDocument()
})

test('the admin signs in and sees the librarians, with their status', async () => {
  const api = mockAdmin()
  const { user } = renderApp('/admin/librarians')
  await user.type(await screen.findByLabelText('Username'), 'admin')
  await user.type(screen.getByLabelText('Password'), 'right-password-here')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(await screen.findByRole('heading', { name: 'Librarians' })).toBeInTheDocument()
  expect(await screen.findByText('maria')).toBeInTheDocument()
  expect(within(screen.getByRole('row', { name: /maria/ })).getByText('Disabled')).toHaveClass('badge-warn')
  expect(within(screen.getByRole('row', { name: /librarian/ })).getByText('Active')).toHaveClass('badge-ok')
  expect(screen.getByText('Admin')).toHaveClass('badge-admin')
  expect(api.calls.find((call) => call.key === 'POST /admin/login')?.body).toEqual({
    username: 'admin',
    password: 'right-password-here',
  })
})

test('a wrong admin password is refused with the message', async () => {
  mockAdmin()
  const { user } = renderApp('/admin/login')
  await user.type(await screen.findByLabelText('Username'), 'admin')
  await user.type(screen.getByLabelText('Password'), 'wrong')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong admin username or password.')
})

test('when the admin is switched off, the page says why and shows no form', async () => {
  mockAdmin({ enabled: false })
  renderApp('/admin/login')
  expect(await screen.findByRole('alert')).toHaveTextContent('Set ADMIN_USERNAME and ADMIN_PASSWORD in .env')
  expect(screen.queryByLabelText('Username')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Librarian sign-in' })).toHaveAttribute('href', '/login')
})

test('an admin token the service refuses signs the admin out', async () => {
  adminSignedIn(20, 'stale-token')
  mockAdmin()
  renderApp('/admin/librarians')
  expect(await screen.findByRole('heading', { name: 'Admin sign-in' })).toBeInTheDocument()
  expect(screen.getByText('Your session has ended. Please sign in again.')).toBeInTheDocument()
  expect(sessionStorage.getItem('library.admin')).toBeNull()
})

test('signing out of the admin pages keeps the librarian signed in', async () => {
  signedIn()
  adminSignedIn()
  mockAdmin()
  const { user } = renderApp('/admin/librarians')
  await screen.findByText('maria')
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('heading', { name: 'Admin sign-in' })).toBeInTheDocument()
  expect(sessionStorage.getItem('library.session')).not.toBeNull()
})

test('an unknown admin address has a way back', async () => {
  adminSignedIn()
  mockAdmin()
  renderApp('/admin/nothing')
  expect(await screen.findByText('There is no admin page at this address.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to the admin pages' })).toHaveAttribute('href', '/admin')
})
