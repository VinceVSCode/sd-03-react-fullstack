/** Every screen's loading and error states, and what happens when a session or a page fails. */

import { screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { NETWORK_ERROR_MESSAGE } from './api/errors.ts'
import { makeBook, makeMember, pageOf } from './test/data.ts'
import { mockApi, mockNetworkDown, type MockReply } from './test/mockApi.ts'
import { renderApp, signedIn } from './test/renderApp.tsx'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Each screen, the address that opens it, and what it says while it loads. */
const SCREENS = [
  { name: 'book list', path: '/books', loading: 'Loading books…' },
  { name: 'member list', path: '/members', loading: 'Loading members…' },
  { name: 'loan list', path: '/loans', loading: 'Loading loans…' },
  { name: 'book form', path: '/books/1/edit', loading: 'Loading the book…' },
  { name: 'member form', path: '/members/1/edit', loading: 'Loading the member…' },
  { name: 'lend form', path: '/loans/new?book_id=1', loading: 'Loading the loan…' },
]

/** Answer every GET the same way. */
function everyGet(reply: () => MockReply | Promise<MockReply>) {
  return mockApi({
    'GET /books': reply,
    'GET /books/:id': reply,
    'GET /members': reply,
    'GET /members/:id': reply,
    'GET /loans': reply,
  })
}

describe.each(SCREENS)('the $name', ({ path, loading }) => {
  test('says it is loading while the API answers', async () => {
    signedIn()
    let answer: (reply: MockReply) => void = () => undefined
    everyGet(() => new Promise<MockReply>((resolve) => (answer = resolve)))
    renderApp(path)
    expect(await screen.findByRole('status')).toHaveTextContent(loading)
    answer({ status: 500 })
  })

  test('shows a server error, with Try again', async () => {
    signedIn()
    everyGet(() => ({ status: 503 }))
    renderApp(path)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The library API had a problem (error 503). Try again.',
    )
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  test('says so when the API cannot be reached', async () => {
    signedIn()
    mockNetworkDown()
    renderApp(path)
    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE)
  })
})

test('a session the API refuses mid-page returns to sign-in, then back to the page', async () => {
  signedIn(10, 'revoked-token')
  mockApi({
    'GET /members': (request) =>
      request.headers.authorization === 'Bearer fresh-token'
        ? pageOf([makeMember(1, { name: 'Maria Demo' })], request)
        : { status: 401, body: { detail: 'Not signed in' } },
    'POST /auth/token': () => ({
      body: { access_token: 'fresh-token', token_type: 'bearer', expires_in: 1800 },
    }),
  })
  const { user } = renderApp('/members')
  expect(await screen.findByText('Your session has ended. Please sign in again.')).toHaveRole(
    'status',
  )
  await user.type(screen.getByLabelText('Username'), 'librarian')
  await user.type(screen.getByLabelText('Password'), 'right')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText('Maria Demo')).toBeInTheDocument()
})

test('a page that crashes shows a message, and the other pages still work', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  signedIn()
  mockApi({
    // An answer the app does not expect: no items list.
    'GET /books': () => ({ body: { total: 1, limit: 10, offset: 0 } }),
    'GET /members': (request) => pageOf([makeMember(1, { name: 'Maria Demo' })], request),
  })
  const { user } = renderApp('/books')
  expect(await screen.findByRole('heading', { name: 'Something went wrong on this page.' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Members' }))
  expect(await screen.findByText('Maria Demo')).toBeInTheDocument()
})

test('a slow old answer never replaces a newer one', async () => {
  signedIn()
  let releaseFirst: (reply: MockReply) => void = () => undefined
  mockApi({
    'GET /books': (request) =>
      request.query.get('q') === 'slow'
        ? new Promise<MockReply>((resolve) => (releaseFirst = resolve))
        : pageOf([makeBook(2, { title: 'Fresh result' })], request),
  })
  const { user } = renderApp('/books?q=slow')
  await user.clear(screen.getByRole('searchbox'))
  await user.type(screen.getByRole('searchbox'), 'new')
  await user.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('Fresh result')).toBeInTheDocument()

  releaseFirst({ body: { items: [makeBook(1, { title: 'Stale result' })], total: 1, limit: 10, offset: 0 } })
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(screen.queryByText('Stale result')).not.toBeInTheDocument()
})
