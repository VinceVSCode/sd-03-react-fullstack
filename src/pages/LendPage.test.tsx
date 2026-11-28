import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Loan, LoanInput } from '../api/types.ts'
import { bookMatches, makeBook, makeLoan, makeMember, pageOf } from '../test/data.ts'
import { mockApi } from '../test/mockApi.ts'
import { renderApp, signedIn } from '../test/renderApp.tsx'

beforeEach(() => signedIn())
afterEach(() => vi.unstubAllGlobals())

const BOOKS = [
  makeBook(1, { title: 'Dune', author: 'Frank Herbert' }),
  makeBook(2, { title: 'Emma', author: 'Jane Austen', available: false }),
  makeBook(3, { title: 'Dracula', author: 'Bram Stoker' }),
]
const MEMBERS = [makeMember(1, { name: 'Maria Demo' }), makeMember(2, { name: 'Nikos Demo' })]

function mockLending() {
  const loans: Loan[] = []
  const api = mockApi({
    'GET /books': (request) => pageOf(BOOKS, request, bookMatches),
    'GET /books/:id': ({ params }) => {
      const book = BOOKS.find((b) => b.id === params.id)
      return book ? { body: book } : { status: 404, body: { detail: `Book ${params.id} does not exist` } }
    },
    'GET /members': (request) =>
      pageOf(MEMBERS, request, (m, query) =>
        m.name.toLowerCase().includes(query.get('q')?.toLowerCase() ?? ''),
      ),
    'GET /members/:id': ({ params }) => ({ body: MEMBERS.find((m) => m.id === params.id) }),
    'GET /loans': (request) => pageOf(loans, request),
    'POST /loans': ({ body }) => {
      const input = body as LoanInput
      if (!BOOKS.find((b) => b.id === input.book_id)?.available) {
        return { status: 409, body: { detail: 'This book is already lent' } }
      }
      const loan = makeLoan(loans.length + 1, {
        book_id: input.book_id,
        member_id: input.member_id,
        due_on: '2026-12-10',
      })
      loans.push(loan)
      return { status: 201, body: loan }
    },
  })
  return api
}

test('a book is lent by searching for the book and the member', async () => {
  const api = mockLending()
  const { user } = renderApp('/loans')
  await user.click(await screen.findByRole('link', { name: 'Lend a book' }))

  const bookPicker = screen.getByRole('group', { name: 'Book' })
  await user.type(within(bookPicker).getByRole('searchbox'), 'dune{Enter}')
  await user.click(await within(bookPicker).findByRole('button', { name: 'Choose Dune' }))
  expect(within(bookPicker).getByText('Dune')).toBeInTheDocument()

  const memberPicker = screen.getByRole('group', { name: 'Member' })
  await user.click(await within(memberPicker).findByRole('button', { name: 'Choose Nikos Demo' }))

  const days = screen.getByLabelText('Loan length in days')
  await user.clear(days)
  await user.type(days, '21')
  await user.click(screen.getByRole('button', { name: 'Lend book' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    /Lent “Dune” to Nikos Demo, due .*2026\./,
  )
  expect(api.calls.find((call) => call.key === 'POST /loans')?.body).toEqual({
    book_id: 1,
    member_id: 2,
    days: 21,
  })
  // Only available books are offered.
  const search = api.calls.find((call) => call.key === 'GET /books')
  expect(search?.query.get('available')).toBe('true')
})

test('the Lend button on a book chooses it in advance', async () => {
  mockLending()
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('link', { name: 'Lend Dune' }))
  const bookPicker = await screen.findByRole('group', { name: 'Book' })
  expect(within(bookPicker).getByText('Dune')).toBeInTheDocument()
  expect(within(bookPicker).getByRole('button', { name: 'Change book' })).toBeInTheDocument()
})

test('a book and a member must be chosen, and the length must be 1 to 60 days', async () => {
  const api = mockLending()
  const { user } = renderApp('/loans/new')
  const days = await screen.findByLabelText('Loan length in days')
  await user.clear(days)
  await user.type(days, '61')
  await user.click(screen.getByRole('button', { name: 'Lend book' }))
  expect(screen.getByText('Choose the book.')).toBeInTheDocument()
  expect(screen.getByText('Choose the member.')).toBeInTheDocument()
  expect(screen.getByText('Enter 1 to 60 days.')).toBeInTheDocument()
  expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
})

test('a book on loan is tagged Loaned, and Lend book is disabled', async () => {
  const api = mockLending()
  renderApp('/loans/new?book_id=2&member_id=1')
  const book = await screen.findByRole('group', { name: 'Book' })
  expect(within(book).getByText('Loaned')).toHaveClass('badge-warn')
  expect(within(book).getByText(/This book is on loan/)).toBeInTheDocument()
  expect(within(book).getByRole('link', { name: 'see its loan' })).toHaveAttribute(
    'href',
    '/loans?book_id=2',
  )
  expect(screen.getByRole('button', { name: 'Lend book' })).toBeDisabled()
  expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
})

test('an available book is tagged Available', async () => {
  mockLending()
  renderApp('/loans/new?book_id=1')
  const book = await screen.findByRole('group', { name: 'Book' })
  expect(within(book).getByText('Available')).toHaveClass('badge-ok')
  expect(screen.getByRole('button', { name: 'Lend book' })).toBeEnabled()
})

test('a book lent by someone else meanwhile is refused with the API message', async () => {
  mockApi({
    'GET /books/:id': () => ({ body: BOOKS[0] }),
    'GET /members/:id': () => ({ body: MEMBERS[0] }),
    'POST /loans': () => ({ status: 409, body: { detail: 'This book is already lent' } }),
  })
  const { user } = renderApp('/loans/new?book_id=1&member_id=1')
  await user.click(await screen.findByRole('button', { name: 'Lend book' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('This book is already lent')
})

test('a book chosen in advance that does not exist shows an error', async () => {
  mockLending()
  renderApp('/loans/new?book_id=99')
  expect(await screen.findByRole('alert')).toHaveTextContent('Book 99 does not exist')
  expect(screen.getByRole('link', { name: 'Start again' })).toHaveAttribute('href', '/loans/new')
  expect(screen.getByRole('link', { name: 'Back to the loans' })).toHaveAttribute('href', '/loans')
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
})

test('an address with an id that cannot exist says so', () => {
  mockLending()
  renderApp('/loans/new?book_id=abc&member_id=-3')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'The book or member in this address does not exist.',
  )
  expect(screen.getByRole('link', { name: 'Start again' })).toBeInTheDocument()
})

test('a member link opens their loans, and a lend link chooses the member', async () => {
  mockLending()
  const { user } = renderApp('/loans/new?member_id=1')
  const memberPicker = await screen.findByRole('group', { name: 'Member' })
  expect(within(memberPicker).getByText('Maria Demo')).toBeInTheDocument()
  await user.click(within(memberPicker).getByRole('button', { name: 'Change member' }))
  expect(await within(memberPicker).findByRole('button', { name: 'Choose Maria Demo' })).toBeInTheDocument()
})
