import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Loan } from '../api/types.ts'
import { makeBook, makeLoan, makeMember, pageOf } from '../test/data.ts'
import { mockApi } from '../test/mockApi.ts'
import { renderApp, signedIn } from '../test/renderApp.tsx'

beforeEach(() => signedIn())
afterEach(() => vi.unstubAllGlobals())

const BOOKS = [makeBook(1, { title: 'Dune' }), makeBook(2, { title: 'Emma' }), makeBook(3, { title: 'Ulysses' })]
const MEMBERS = [makeMember(1, { name: 'Maria Demo' }), makeMember(2, { name: 'Nikos Demo' })]

function loans(): Loan[] {
  return [
    makeLoan(3, { book_id: 1, member_id: 1, due_on: '2026-12-04' }),
    makeLoan(2, { book_id: 2, member_id: 2, due_on: '2026-11-20', overdue: true }),
    makeLoan(1, { book_id: 3, member_id: 1, returned_on: '2026-11-10' }),
  ]
}

function loanMatches(loan: Loan, query: URLSearchParams): boolean {
  const open = query.get('open')
  if (open !== null && String(loan.returned_on === null) !== open) return false
  if (query.get('member_id') && loan.member_id !== Number(query.get('member_id'))) return false
  if (query.get('book_id') && loan.book_id !== Number(query.get('book_id'))) return false
  return true
}

function mockLoans(list: Loan[] = loans()) {
  return mockApi({
    'GET /loans': (request) => pageOf(list, request, loanMatches),
    'GET /books/:id': ({ params }) => ({ body: BOOKS.find((b) => b.id === params.id) }),
    'GET /members/:id': ({ params }) => ({ body: MEMBERS.find((m) => m.id === params.id) }),
    'POST /loans/:id/return': ({ params }) => {
      const loan = list.find((l) => l.id === params.id)!
      if (loan.returned_on) {
        return { status: 409, body: { detail: `This loan was already returned on ${loan.returned_on}` } }
      }
      loan.returned_on = '2026-11-26'
      loan.overdue = false
      return { body: loan }
    },
  })
}

test('open loans are listed with the book title, the member and their status', async () => {
  const api = mockLoans()
  renderApp('/loans')
  const dune = await screen.findByRole('row', { name: /“Dune”/ })
  expect(within(dune).getByRole('link', { name: 'Maria Demo' })).toBeInTheDocument()
  expect(within(dune).getByText('Out')).toBeInTheDocument()
  const emma = await screen.findByRole('row', { name: /“Emma”/ })
  expect(within(emma).getByText('Overdue')).toBeInTheDocument()
  expect(screen.queryByText('“Ulysses”')).not.toBeInTheDocument()
  expect(api.calls[0]?.query.get('open')).toBe('true')
  // Each book and member is fetched once, however many loans mention it.
  expect(api.calls.filter((call) => call.key === 'GET /members/:id')).toHaveLength(2)
})

test('the list can show returned loans, or all of them', async () => {
  mockLoans()
  const { user } = renderApp('/loans')
  await screen.findByText('“Dune”')
  await user.selectOptions(screen.getByLabelText('Show'), 'Returned')
  const ulysses = await screen.findByRole('row', { name: /“Ulysses”/ })
  expect(within(ulysses).getByText(/Returned/)).toBeInTheDocument()
  expect(within(ulysses).queryByRole('button', { name: /Return/ })).not.toBeInTheDocument()

  await user.selectOptions(screen.getByLabelText('Show'), 'All loans')
  expect(await screen.findByText('Showing 1–3 of 3')).toBeInTheDocument()
})

test("a member's loans are shown, and Show everyone removes the filter", async () => {
  const api = mockLoans()
  const { user } = renderApp('/loans?member_id=1&show=all')
  expect(await screen.findByText('Loans of Maria Demo')).toBeInTheDocument()
  expect(await screen.findByText('Showing 1–2 of 2')).toBeInTheDocument()
  expect(api.calls[0]?.query.get('member_id')).toBe('1')

  await user.click(screen.getByRole('button', { name: 'Show everyone' }))
  expect(await screen.findByText('Showing 1–3 of 3')).toBeInTheDocument()
})

test('a book is returned after confirming', async () => {
  mockLoans()
  const { user } = renderApp('/loans')
  await user.click(await screen.findByRole('button', { name: 'Return “Dune”' }))
  const dialog = screen.getByRole('alertdialog', { name: 'Return this book?' })
  expect(dialog).toHaveTextContent('“Dune”, lent to Maria Demo, is marked as returned today.')
  await user.click(within(dialog).getByRole('button', { name: 'Mark as returned' }))

  expect(await screen.findByRole('status')).toHaveTextContent('“Dune” is back.')
  expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument()
})

test('a return the API refuses shows its message', async () => {
  const list = loans()
  mockLoans(list)
  const { user } = renderApp('/loans')
  await user.click(await screen.findByRole('button', { name: 'Return “Dune”' }))
  list[0]!.returned_on = '2026-11-25' // returned meanwhile, in another tab
  await user.click(screen.getByRole('button', { name: 'Mark as returned' }))
  expect(await screen.findByRole('status')).toHaveTextContent(
    'This loan was already returned on 2026-11-25',
  )
})

test('with no open loans, the page says so', async () => {
  mockLoans([])
  renderApp('/loans')
  expect(await screen.findByText('No books are out on loan.')).toBeInTheDocument()
})

test('a page of loans past the end moves to the last page', async () => {
  mockLoans()
  renderApp('/loans?show=all&offset=40')
  expect(await screen.findByText(/^Showing 1–\d+ of \d+$/)).toBeInTheDocument()
  expect(screen.queryByText('No loans match.')).not.toBeInTheDocument()
})
