import { screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Book } from '../api/types.ts'
import { bookMatches, makeBook, pageOf } from '../test/data.ts'
import { mockApi } from '../test/mockApi.ts'
import { renderApp, signedIn } from '../test/renderApp.tsx'

beforeEach(() => signedIn())
afterEach(() => vi.unstubAllGlobals())

const DUNE = makeBook(1, { title: 'Dune', author: 'Frank Herbert', published_year: 1965 })

function mockBooks(books: Book[] = [DUNE]) {
  return mockApi({
    'GET /books': (request) => pageOf(books, request, bookMatches),
    'GET /books/:id': ({ params }) => {
      const book = books.find((b) => b.id === params.id)
      return book
        ? { body: book }
        : { status: 404, body: { detail: `Book ${params.id} does not exist` } }
    },
    'POST /books': ({ body }) => {
      const input = body as Book
      if (books.some((b) => b.isbn === input.isbn)) {
        return { status: 409, body: { detail: 'A book with this ISBN already exists' } }
      }
      const book = { ...input, id: books.length + 1, available: true }
      books.push(book)
      return { status: 201, body: book }
    },
    'PATCH /books/:id': ({ params, body }) => {
      const index = books.findIndex((b) => b.id === params.id)
      books[index] = { ...books[index]!, ...(body as Partial<Book>) }
      return { body: books[index] }
    },
  })
}

test('a new book is added, and the list says so', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('link', { name: 'Add a book' }))
  await user.type(screen.getByLabelText('ISBN'), '978-0-306-40615-7')
  await user.type(screen.getByLabelText('Title'), '  Signals ')
  await user.type(screen.getByLabelText('Author'), 'A. Writer')
  await user.click(screen.getByRole('button', { name: 'Add book' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Added “Signals”.')
  expect(await screen.findByText('Signals')).toBeInTheDocument()
  const sent = api.calls.find((call) => call.key === 'POST /books')
  expect(sent?.body).toEqual({
    isbn: '978-0-306-40615-7',
    title: 'Signals',
    author: 'A. Writer',
    published_year: null,
  })
})

test('empty fields and a wrong year are caught before anything is sent', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books/new')
  await user.type(screen.getByLabelText('Year published'), '99999')
  await user.click(screen.getByRole('button', { name: 'Add book' }))

  expect(screen.getByLabelText('ISBN')).toHaveAccessibleDescription(
    '10 or 13 digits; hyphens and spaces are fine. Enter the ISBN.',
  )
  expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByText('Enter the author.')).toBeInTheDocument()
  expect(screen.getByText('Enter a year from 1450 to 2100, or leave it empty.')).toBeInTheDocument()
  expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
})

test("the API's checks are shown next to the field", async () => {
  mockApi({
    'POST /books': () => ({
      status: 422,
      body: { detail: [{ loc: ['body', 'isbn'], msg: 'Value error, the ISBN check digit is wrong' }] },
    }),
  })
  const { user } = renderApp('/books/new')
  await user.type(screen.getByLabelText('ISBN'), '9780306406158')
  await user.type(screen.getByLabelText('Title'), 'T')
  await user.type(screen.getByLabelText('Author'), 'A')
  await user.click(screen.getByRole('button', { name: 'Add book' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Please correct: isbn.')
  expect(screen.getByText('the ISBN check digit is wrong')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add book' })).toBeEnabled()
})

test('an ISBN that is already taken is refused with a clear message', async () => {
  mockBooks()
  const { user } = renderApp('/books/new')
  await user.type(screen.getByLabelText('ISBN'), DUNE.isbn)
  await user.type(screen.getByLabelText('Title'), 'Copy')
  await user.type(screen.getByLabelText('Author'), 'B')
  await user.click(screen.getByRole('button', { name: 'Add book' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('A book with this ISBN already exists')
})

test('editing sends only the fields that changed', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books')
  await user.click(await screen.findByRole('link', { name: 'Edit Dune' }))
  const year = await screen.findByLabelText('Year published')
  expect(year).toHaveValue('1965')
  await user.clear(year)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Saved “Dune”.')
  const sent = api.calls.find((call) => call.key === 'PATCH /books/:id')
  expect(sent?.body).toEqual({ published_year: null })
})

test('a book that does not exist cannot be edited', async () => {
  mockBooks()
  renderApp('/books/99/edit')
  expect(await screen.findByRole('alert')).toHaveTextContent('Book 99 does not exist')
  expect(screen.getByRole('heading', { name: 'Book not found' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to the books' })).toHaveAttribute('href', '/books')
  // Trying again cannot help: the book does not exist.
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
})

test('an address that cannot name a book says so without asking the API', async () => {
  for (const id of ['abc', '0', '1.5', '99999999999']) {
    const api = mockBooks()
    const { unmount } = renderApp(`/books/${id}/edit`)
    expect(screen.getByRole('heading', { name: 'Book not found' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('There is no book at this address.')
    expect(screen.getByRole('link', { name: 'Back to the books' })).toBeInTheDocument()
    expect(api.calls).toHaveLength(0)
    unmount()
  }
})

test('when the API cannot be reached, Try again is offered', async () => {
  let fail = true
  mockApi({
    'GET /books/:id': () => (fail ? { status: 503, body: null } : { body: DUNE }),
  })
  const { user } = renderApp('/books/1/edit')
  expect(await screen.findByRole('alert')).toHaveTextContent('error 503')
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByDisplayValue('Dune')).toBeInTheDocument()
})

test('Cancel returns to the list without saving', async () => {
  const api = mockBooks()
  const { user } = renderApp('/books/new')
  await user.click(screen.getByRole('link', { name: 'Cancel' }))
  expect(await screen.findByRole('heading', { name: 'Books' })).toBeInTheDocument()
  expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
})
