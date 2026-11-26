/** Made-up records for tests, and a fake list endpoint with search and paging. */

import type { Book, Loan, Member, Page } from '../api/types.ts'
import type { MockRequest } from './mockApi.ts'

export function makeBook(id: number, changes: Partial<Book> = {}): Book {
  return {
    id,
    isbn: `978000000${String(id).padStart(3, '0')}0`,
    title: `Book ${id}`,
    author: `Author ${id}`,
    published_year: 1900 + id,
    available: true,
    ...changes,
  }
}

export function makeMember(id: number, changes: Partial<Member> = {}): Member {
  return {
    id,
    name: `Member ${id}`,
    email: `member${id}@example.com`,
    joined_on: '2026-01-15',
    ...changes,
  }
}

export function makeLoan(id: number, changes: Partial<Loan> = {}): Loan {
  return {
    id,
    book_id: 1,
    member_id: 1,
    loaned_on: '2026-11-20',
    due_on: '2026-12-04',
    returned_on: null,
    overdue: false,
    ...changes,
  }
}

/**
 * Answer a list request like SD-02: filter with `matches`, then page with limit and offset.
 * `matches` gets each item and the request's query.
 */
export function pageOf<T>(
  items: T[],
  request: MockRequest,
  matches: (item: T, query: URLSearchParams) => boolean = () => true,
): { body: Page<T> } {
  const limit = Number(request.query.get('limit') ?? 20)
  const offset = Number(request.query.get('offset') ?? 0)
  const found = items.filter((item) => matches(item, request.query))
  return { body: { items: found.slice(offset, offset + limit), total: found.length, limit, offset } }
}

/** SD-02's book search: q in the title or author (any case), and the availability filter. */
export function bookMatches(book: Book, query: URLSearchParams): boolean {
  const q = query.get('q')?.toLowerCase()
  const available = query.get('available')
  if (q && !`${book.title} ${book.author}`.toLowerCase().includes(q)) return false
  if (available !== null && String(book.available) !== available) return false
  return true
}
