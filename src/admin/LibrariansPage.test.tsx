import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Librarian } from '../api/adminClient.ts'
import { mockApi } from '../test/mockApi.ts'
import { adminSignedIn, renderApp } from '../test/renderApp.tsx'

beforeEach(() => adminSignedIn())
afterEach(() => vi.unstubAllGlobals())

function mockLibrarians(start: Librarian[] = []) {
  const librarians = [...start]
  return {
    librarians,
    api: mockApi({
      'GET /admin/librarians': () => ({ body: { items: librarians } }),
      'POST /admin/librarians': ({ body }) => {
        const { username } = body as { username: string }
        if (librarians.some((l) => l.username === username)) {
          return { status: 409, body: { detail: `A librarian named "${username}" already exists.` } }
        }
        const created = { id: librarians.length + 1, username, created_at: '2026-11-28 10:00:00+00', disabled: false }
        librarians.push(created)
        return { status: 201, body: created }
      },
      'POST /admin/librarians/:id/disable': ({ params }) => {
        const found = librarians.find((l) => l.id === params.id)!
        found.disabled = true
        return { body: found }
      },
      'POST /admin/librarians/:id/enable': ({ params }) => {
        const found = librarians.find((l) => l.id === params.id)!
        found.disabled = false
        return { body: found }
      },
      'DELETE /admin/librarians/:id': ({ params }) => {
        librarians.splice(librarians.findIndex((l) => l.id === params.id), 1)
        return { status: 204 }
      },
    }),
  }
}

const MARIA: Librarian = { id: 1, username: 'maria', created_at: '2026-11-20 09:00:00+00', disabled: false }

test('Create librarian opens the form, which creates them and returns to the list', async () => {
  const { api } = mockLibrarians()
  const { user } = renderApp('/admin/librarians')
  expect(await screen.findByText('There are no librarians yet.')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Create librarian' }))

  await user.type(await screen.findByLabelText('Username'), 'nikos')
  await user.type(screen.getByLabelText('Password'), 'nikos-password')
  await user.type(screen.getByLabelText('Repeat the password'), 'nikos-password')
  await user.click(screen.getByRole('button', { name: 'Create librarian' }))

  expect(await screen.findByText('Created the librarian nikos.')).toBeInTheDocument()
  expect(within(screen.getByRole('row', { name: /nikos/ })).getByText('Active')).toBeInTheDocument()
  expect(api.calls.find((call) => call.key === 'POST /admin/librarians')?.body).toEqual({
    username: 'nikos',
    password: 'nikos-password',
  })
})

test('the form checks the username and passwords before sending', async () => {
  const { api } = mockLibrarians()
  const { user } = renderApp('/admin/librarians/new')
  await user.type(await screen.findByLabelText('Username'), 'a b')
  await user.type(screen.getByLabelText('Password'), 'short')
  await user.click(screen.getByRole('button', { name: 'Create librarian' }))
  expect(screen.getByText('3 to 50 characters: letters, digits, dots, dashes or underscores.', { selector: '.field-error' })).toBeInTheDocument()
  expect(screen.getByText('8 to 128 characters.')).toBeInTheDocument()

  await user.clear(screen.getByLabelText('Password'))
  await user.type(screen.getByLabelText('Password'), 'long-enough')
  await user.type(screen.getByLabelText('Repeat the password'), 'different!')
  await user.click(screen.getByRole('button', { name: 'Create librarian' }))
  expect(screen.getByText('The two passwords are not the same.')).toBeInTheDocument()
  expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
})

test('a username already used is refused with the message', async () => {
  mockLibrarians([MARIA])
  const { user } = renderApp('/admin/librarians/new')
  await user.type(await screen.findByLabelText('Username'), 'maria')
  await user.type(screen.getByLabelText('Password'), 'maria-password')
  await user.type(screen.getByLabelText('Repeat the password'), 'maria-password')
  await user.click(screen.getByRole('button', { name: 'Create librarian' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('A librarian named "maria" already exists.')
})

test('Disable and Enable switch a librarian, with a message', async () => {
  mockLibrarians([MARIA])
  const { user } = renderApp('/admin/librarians')
  await user.click(await screen.findByRole('button', { name: 'Disable maria' }))
  expect(await screen.findByText('Disabled maria. They cannot sign in until enabled again.')).toBeInTheDocument()
  expect(await screen.findByText('Disabled', { selector: '.badge' })).toHaveClass('badge-warn')

  await user.click(screen.getByRole('button', { name: 'Enable maria' }))
  expect(await screen.findByText('Enabled maria. They can sign in again.')).toBeInTheDocument()
  expect(await screen.findByText('Active', { selector: '.badge' })).toHaveClass('badge-ok')
})

test('a librarian is deleted after confirming', async () => {
  const { api } = mockLibrarians([MARIA])
  const { user } = renderApp('/admin/librarians')
  await user.click(await screen.findByRole('button', { name: 'Delete maria' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Delete this librarian?' })
  expect(within(dialog).getByText(/Their past changes stay in the history/)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Delete librarian' }))

  expect(await screen.findByText('Deleted maria.')).toBeInTheDocument()
  expect(await screen.findByText('There are no librarians yet.')).toBeInTheDocument()
  expect(api.calls.filter((call) => call.key === 'DELETE /admin/librarians/:id')).toHaveLength(1)
})
