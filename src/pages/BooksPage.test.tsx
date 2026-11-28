import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { bookMatches, makeBook, pageOf } from '../test/data.ts'
import { mockApi } from '../test/mockApi.ts'
import { renderApp, signedIn } from '../test/renderApp.tsx'

const BOOKS = [
  makeBook(1, { title: 'Dune', author: 'Frank Herbert' }),
  makeBook(2, { title: 'Emma', author: 'Jane Austen', available: false }),
  ...Array.from({ length: 12 }, (_, i) => makeBook(i + 3)),
]

beforeEach(() => signedIn())
afterEach(() => vi.unstubAllGlobals())

function mockBooks() {
  return mockApi({ 'GET /books': (request) => pageOf(BOOKS, request, bookMatches) })
}

function rowTitles(): string[] {
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  return rows.map((row) => within(row).getAllByRole('cell')[0]?.textContent ?? '')
}

test('the books are listed ten at a time, with their status', async () => {
  mockBooks()
  renderApp('/books')
  expect(screen.getByRole('status')).toHaveTextContent('Loading books…')
  expect(await screen.findByText('Dune')).toBeInTheDocument()
  expect(rowTitles()).toHaveLength(10)
  expect(screen.getByText('Showing 1–10 of 14')).toBeInTheDocument()
  const emma = screen.getByRole('row', { name: /Emma/ })
  expect(within(emma).getByText('On loan')).toBeInTheDocument()
})

test('Next and Previous move between pages', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books')
  await screen.findByText('Dune')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByText('Showing 11–14 of 14')).toBeInTheDocument()
  expect(rowTitles()).toEqual(['Book 11', 'Book 12', 'Book 13', 'Book 14'])
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  expect(api.calls.at(-1)?.query.get('offset')).toBe('10')

  await user.click(screen.getByRole('button', { name: 'Previous' }))
  expect(await screen.findByText('Showing 1–10 of 14')).toBeInTheDocument()
})

test('a search sends q and starts from the first page', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books?offset=10')
  await screen.findByText('Book 11')
  await user.type(screen.getByRole('searchbox'), 'austen')
  await user.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('Emma')).toBeInTheDocument()
  expect(rowTitles()).toEqual(['Emma'])
  expect(api.calls.at(-1)?.query.toString()).toBe('q=austen&limit=10&offset=0')

  await user.click(screen.getByRole('button', { name: 'Clear' }))
  expect(await screen.findByText('Showing 1–10 of 14')).toBeInTheDocument()
})

test('the filter shows only available books, or only books on loan', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books')
  await screen.findByText('Dune')
  await user.selectOptions(screen.getByLabelText('Show'), 'On loan')
  expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument()
  expect(rowTitles()).toEqual(['Emma'])
  expect(api.calls.at(-1)?.query.get('available')).toBe('false')
})

test('a search with no results says so', async () => {
  mockBooks()
  renderApp('/books?q=nothing')
  expect(await screen.findByText('No books match.')).toBeInTheDocument()
})

test('an error is shown, and Try again loads the list again', async () => {
  let fail = true
  mockApi({
    'GET /books': (request) =>
      fail ? { status: 500, body: null } : pageOf(BOOKS, request, bookMatches),
  })
  const { user } = renderApp('/books')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The library API had a problem (error 500). Try again.',
  )
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Dune')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a book is deleted after confirming, and the list reloads', async () => {
  const books = [makeBook(1, { title: 'Dune' }), makeBook(2, { title: 'Emma' })]
  const api = mockApi({
    'GET /books': (request) => pageOf(books, request, bookMatches),
    'DELETE /books/:id': ({ params }) => {
      books.splice(books.findIndex((b) => b.id === params.id), 1)
      return { status: 204 }
    },
  })
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('button', { name: 'Delete Dune' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Delete this book?' })
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
  await user.click(within(dialog).getByRole('button', { name: 'Delete book' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Deleted “Dune”.')
  expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument()
  expect(api.calls.filter((call) => call.key === 'DELETE /books/:id')).toHaveLength(1)
})

test('Cancel and Escape close the dialog without deleting', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('button', { name: 'Delete Dune' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Delete Dune' })).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Delete Dune' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(api.calls.some((call) => call.method === 'DELETE')).toBe(false)
})

test('a book with loans cannot be deleted, and the API says why', async () => {
  mockApi({
    'GET /books': (request) => pageOf(BOOKS, request, bookMatches),
    'DELETE /books/:id': () => ({
      status: 409,
      body: { detail: 'Book 2 has loans, so it cannot be deleted' },
    }),
  })
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('button', { name: 'Delete Emma' }))
  await user.click(screen.getByRole('button', { name: 'Delete book' }))
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Book 2 has loans, so it cannot be deleted',
  )
  expect(screen.getByText('Emma')).toBeInTheDocument()
})

test('a page past the end of the list moves to the last page', async () => {
  const api = mockBooks()
  renderApp('/books?offset=50')
  expect(await screen.findByText('Showing 11–14 of 14')).toBeInTheDocument()
  expect(rowTitles()).toEqual(['Book 11', 'Book 12', 'Book 13', 'Book 14'])
  expect(screen.queryByText('There are no books yet.')).not.toBeInTheDocument()
  expect(api.calls.at(-1)?.query.get('offset')).toBe('10')
})

test('a page in the address starts at a multiple of ten', async () => {
  mockBooks()
  renderApp('/books?offset=7')
  expect(await screen.findByText('Showing 1–10 of 14')).toBeInTheDocument()
  expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
})

test('deleting the only book on the last page moves to the page before', async () => {
  const books = Array.from({ length: 11 }, (_, i) => makeBook(i + 1))
  mockApi({
    'GET /books': (request) => pageOf(books, request, bookMatches),
    'DELETE /books/:id': ({ params }) => {
      books.splice(books.findIndex((b) => b.id === params.id), 1)
      return { status: 204 }
    },
  })
  const { user } = renderApp('/books?offset=10')
  await user.click(await screen.findByRole('button', { name: 'Delete Book 11' }))
  await user.click(screen.getByRole('button', { name: 'Delete book' }))
  expect(await screen.findByText('Showing 1–10 of 10')).toBeInTheDocument()
  expect(screen.getByText('Page 1 of 1')).toBeInTheDocument()
  expect(screen.queryByText('There are no books yet.')).not.toBeInTheDocument()
})

test('values in the address that SD-02 would refuse are cleaned up first', async () => {
  const api = mockBooks()
  renderApp(`/books?q=${'a'.repeat(250)}%00`)
  expect(await screen.findByText('No books match.')).toBeInTheDocument()
  expect(api.calls.at(-1)?.query.get('q')).toBe('a'.repeat(200))
})

test('a very large page number moves to the last page', async () => {
  mockBooks()
  renderApp('/books?offset=99999999999')
  expect(await screen.findByText('Showing 11–14 of 14')).toBeInTheDocument()
})

test('when another page fails to load, the old rows are not shown under the error', async () => {
  let fail = false
  mockApi({
    'GET /books': (request) =>
      fail ? { status: 500, body: null } : pageOf(BOOKS, request, bookMatches),
  })
  const { user } = renderApp('/books')
  await screen.findByText('Dune')
  fail = true
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('error 500')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.queryByText('Dune')).not.toBeInTheDocument()

  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Showing 11–14 of 14')).toBeInTheDocument()
})

test('when the same page fails to reload, its rows stay', async () => {
  const books = [makeBook(1, { title: 'Dune' }), makeBook(2, { title: 'Emma' })]
  let fail = false
  mockApi({
    'GET /books': (request) =>
      fail ? { status: 500, body: null } : pageOf(books, request, bookMatches),
    'DELETE /books/:id': ({ params }) => {
      books.splice(books.findIndex((b) => b.id === params.id), 1)
      fail = true
      return { status: 204 }
    },
  })
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('button', { name: 'Delete Dune' }))
  await user.click(screen.getByRole('button', { name: 'Delete book' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('error 500')
  expect(screen.getByRole('table')).toBeInTheDocument()
  expect(screen.getByText('Emma')).toBeInTheDocument()
})
