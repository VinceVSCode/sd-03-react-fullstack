/**
 * Book titles and member names for the loans on screen.
 *
 * A loan from the API holds only book_id and member_id, so each book and member is
 * fetched once and remembered while the page is open.
 */

import { useEffect, useState } from 'react'
import type { Api } from '../api/client.ts'
import type { Book, Loan, Member } from '../api/types.ts'

export interface Names {
  book: (id: number) => Book | undefined
  member: (id: number) => Member | undefined
}

/** `also` adds ids that are not in the loans, such as the member a list is filtered by. */
export function useNames(
  api: Api,
  loans: Loan[] | undefined,
  also: { book?: number | undefined; member?: number | undefined } = {},
): Names {
  const [books, setBooks] = useState<ReadonlyMap<number, Book>>(new Map())
  const [members, setMembers] = useState<ReadonlyMap<number, Member>>(new Map())

  const bookIds = (loans ?? []).map((loan) => loan.book_id).concat(also.book ?? [])
  const memberIds = (loans ?? []).map((loan) => loan.member_id).concat(also.member ?? [])
  const missingBooks = unique(bookIds).filter((id) => !books.has(id))
  const missingMembers = unique(memberIds).filter((id) => !members.has(id))
  const key = `${missingBooks.join(',')}|${missingMembers.join(',')}`

  useEffect(() => {
    if (key === '|') return undefined
    const controller = new AbortController()
    const [bookText = '', memberText = ''] = key.split('|')
    void fetchAll(ids(bookText), (id) => api.books.get(id, controller.signal)).then((found) => {
      if (!controller.signal.aborted) setBooks((current) => merged(current, found))
    })
    void fetchAll(ids(memberText), (id) => api.members.get(id, controller.signal)).then((found) => {
      if (!controller.signal.aborted) setMembers((current) => merged(current, found))
    })
    return () => controller.abort()
  }, [api, key])

  return { book: (id) => books.get(id), member: (id) => members.get(id) }
}

function unique(values: number[] = []): number[] {
  return [...new Set(values)].sort((a, b) => a - b)
}

function ids(text: string): number[] {
  return text ? text.split(',').map(Number) : []
}

/** Fetch each id; one that fails is left out, and the screen shows its number instead. */
async function fetchAll<T extends { id: number }>(
  list: number[],
  get: (id: number) => Promise<T>,
): Promise<T[]> {
  const results = await Promise.allSettled(list.map(get))
  return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
}

function merged<T extends { id: number }>(
  current: ReadonlyMap<number, T>,
  found: T[],
): ReadonlyMap<number, T> {
  if (found.length === 0) return current
  const next = new Map(current)
  for (const item of found) next.set(item.id, item)
  return next
}
