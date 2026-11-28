import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Change } from '../api/adminClient.ts'
import { pageOf } from '../test/data.ts'
import { mockApi } from '../test/mockApi.ts'
import { adminSignedIn, renderApp } from '../test/renderApp.tsx'

beforeEach(() => adminSignedIn())
afterEach(() => vi.unstubAllGlobals())

const DUNE = { id: 7, isbn: '9780000000019', title: 'Dune', author: 'Frank Herbert', published_year: 1965, created_at: 'x' }

function makeChange(id: number, fields: Partial<Change> = {}): Change {
  return {
    id,
    at: '2026-11-28T10:00:00.000Z',
    actor: { role: 'librarian', username: 'maria' },
    action: 'update',
    kind: 'book',
    itemId: 7,
    before: DUNE,
    after: { ...DUNE, title: 'Dune Messiah' },
    ...fields,
  }
}

function mockChanges(start: Change[], revert?: (id: number) => { status?: number; body?: unknown }) {
  const changes = [...start]
  return mockApi({
    'GET /admin/changes': (request) => {
      const username = request.query.get('username')
      const newestFirst = changes.filter((c) => !username || c.actor.username === username).toReversed()
      return pageOf(newestFirst, request)
    },
    'GET /admin/librarians': () => ({
      body: {
        items: [
          { id: 1, username: 'maria', created_at: '2026-11-20 09:00:00+00', disabled: false },
          { id: 2, username: 'nikos', created_at: '2026-11-21 09:00:00+00', disabled: false },
        ],
      },
    }),
    'POST /admin/changes/:id/revert': ({ params }) => {
      const id = params.id ?? 0
      const answer = revert?.(id)
      if (answer) return answer
      const change = changes.find((c) => c.id === id)!
      const done = makeChange(changes.length + 1, {
        actor: { role: 'admin', username: 'admin' },
        action: 'revert',
        revertOf: change.id,
        before: change.after,
        after: change.before,
      })
      change.reverted = { at: done.at, by: done.id }
      changes.push(done)
      return { body: { reverted: change, revert: done } }
    },
  })
}

test('the admin pages open on the history, newest first, with what changed', async () => {
  mockChanges([
    makeChange(1, { action: 'create', before: null, after: DUNE }),
    makeChange(2),
    makeChange(3, { actor: { role: 'admin', username: 'admin' }, kind: 'librarian', action: 'disable', before: { id: 2, username: 'nikos' }, after: { id: 2, username: 'nikos' } }),
  ])
  renderApp('/admin')
  expect(await screen.findByRole('heading', { name: 'Changes' })).toBeInTheDocument()
  const rows = (await screen.findAllByRole('row')).slice(1)
  expect(rows.map((row) => within(row).getAllByRole('cell')[0]?.textContent)).toEqual(['3', '2', '1'])
  expect(within(rows[0]!).getByText('Disabled the librarian nikos')).toBeInTheDocument()
  expect(within(rows[0]!).getByText('Admin')).toHaveClass('badge-admin')
  expect(within(rows[1]!).getByText('title: Dune → Dune Messiah')).toBeInTheDocument()
  // The admin's own action cannot be reverted; the librarian's can.
  expect(within(rows[0]!).queryByRole('button', { name: /Revert/ })).not.toBeInTheDocument()
  expect(within(rows[1]!).getByRole('button', { name: 'Revert change 2' })).toBeInTheDocument()
})

test('the history can show one librarian only', async () => {
  const api = mockChanges([makeChange(1), makeChange(2, { actor: { role: 'librarian', username: 'nikos' } })])
  const { user } = renderApp('/admin/changes')
  await screen.findByText('2')
  await user.selectOptions(screen.getByLabelText('Who'), 'nikos')
  expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument()
  expect(api.calls.at(-1)?.query.get('username')).toBe('nikos')
})

test('a change is reverted after confirming, and marked as reverted', async () => {
  const api = mockChanges([makeChange(1)])
  const { user } = renderApp('/admin/changes')
  await user.click(await screen.findByRole('button', { name: 'Revert change 1' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Revert this change?' })
  expect(within(dialog).getByText(/If it changed again since, the revert is refused/)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Revert change' }))

  expect(await screen.findByText('Reverted change 1: Edited the book “Dune Messiah”.')).toBeInTheDocument()
  expect(await screen.findByText('Reverted by 2')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Revert change 1' })).not.toBeInTheDocument()
  expect(api.calls.filter((call) => call.key === 'POST /admin/changes/:id/revert')).toHaveLength(1)
})

test('a refused revert shows why', async () => {
  mockChanges([makeChange(1)], () => ({
    status: 409,
    body: { detail: 'Book 7 was changed again after this change. Revert the later change first.', current: DUNE },
  }))
  const { user } = renderApp('/admin/changes')
  await user.click(await screen.findByRole('button', { name: 'Revert change 1' }))
  await user.click(screen.getByRole('button', { name: 'Revert change' }))
  expect(await screen.findByText('Book 7 was changed again after this change. Revert the later change first.')).toHaveClass(
    'notice-error',
  )
})

test('an empty history says so', async () => {
  mockChanges([])
  renderApp('/admin/changes?username=nikos')
  expect(await screen.findByText('No changes by nikos.')).toBeInTheDocument()
})
