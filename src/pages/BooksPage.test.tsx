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
