/** The shapes the SD-02 API sends and accepts. Dates are ISO strings such as "2026-11-26". */

export interface Book {
  id: number
  isbn: string
  title: string
  author: string
  published_year: number | null
  available: boolean
}

export interface BookInput {
  isbn: string
  title: string
  author: string
  published_year: number | null
}

export interface Member {
  id: number
  name: string
  email: string
  joined_on: string
}

export interface MemberInput {
  name: string
  email: string
}

export interface Loan {
  id: number
  book_id: number
  member_id: number
  loaned_on: string
  due_on: string
  returned_on: string | null
  overdue: boolean
}

export interface LoanInput {
  book_id: number
  member_id: number
  /** Days until the book is due: 1 to 60. The API uses 14 when it is left out. */
  days?: number
}

/** One page of a list. */
export interface Page<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface Token {
  access_token: string
  token_type: string
  /** Seconds until the token expires. */
  expires_in: number
}

/** Paging for every list: `limit` is 1 to 100, `offset` counts from 0. */
export type Paging = {
  limit?: number
  offset?: number
}
