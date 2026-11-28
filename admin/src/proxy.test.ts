import { afterEach, beforeEach, expect, test } from 'vitest'
import { DISABLED_MESSAGE, writeOf } from './proxy.ts'
import { startAdmin, tokenFor } from './test/fakes.ts'

test('the requests that change data are recognised', () => {
  expect(writeOf('POST', '/books')).toEqual({ kind: 'book', action: 'create', id: null })
  expect(writeOf('PATCH', '/books/7')).toEqual({ kind: 'book', action: 'update', id: 7 })
  expect(writeOf('DELETE', '/members/3')).toEqual({ kind: 'member', action: 'delete', id: 3 })
  expect(writeOf('POST', '/loans')).toEqual({ kind: 'loan', action: 'create', id: null })
  expect(writeOf('POST', '/loans/4/return')).toEqual({ kind: 'loan', action: 'return', id: 4 })
  for (const [method, path] of [
    ['GET', '/books'],
    ['GET', '/books/7'],
    ['POST', '/auth/token'],
    ['PATCH', '/books/abc'],
    ['POST', '/books/7/return'],
    ['DELETE', '/health'],
  ] as const) {
    expect(writeOf(method, path)).toBeNull()
  }
})

let admin: Awaited<ReturnType<typeof startAdmin>>
beforeEach(async () => {
  admin = await startAdmin()
})
afterEach(() => admin.close())

async function asLibrarian(username: string, method: string, path: string, body?: unknown) {
  return fetch(`${admin.url}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await tokenFor(username)}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

test('requests and answers pass through unchanged', async () => {
  const answer = await fetch(`${admin.url}/books?limit=5`, { headers: { Authorization: 'Bearer abc' } })
  expect(answer.status).toBe(200)
  expect(answer.headers.get('content-type')).toBe('application/json')
  expect(admin.seen.at(-1)).toEqual({ method: 'GET', url: '/books?limit=5', authorization: 'Bearer abc' })
  expect(admin.store.list({ limit: 10, offset: 0 }).total).toBe(0)
})

test('a book a librarian adds, edits and deletes is recorded each time', async () => {
  const created = await (await asLibrarian('maria', 'POST', '/books', { isbn: '1', title: 'Dune' })).json() as { id: number }
  await asLibrarian('maria', 'PATCH', `/books/${created.id}`, { title: 'Dune Messiah' })
  const gone = await asLibrarian('maria', 'DELETE', `/books/${created.id}`)
  expect(gone.status).toBe(204)

  const { items } = admin.store.list({ limit: 10, offset: 0 })
  expect(items.map((c) => [c.action, c.kind, c.itemId, c.actor.username])).toEqual([
    ['delete', 'book', created.id, 'maria'],
    ['update', 'book', created.id, 'maria'],
    ['create', 'book', created.id, 'maria'],
  ])
  expect(items[2]).toMatchObject({ before: null, after: { title: 'Dune' } })
  expect(items[1]).toMatchObject({ before: { title: 'Dune' }, after: { title: 'Dune Messiah' } })
  expect(items[0]).toMatchObject({ before: { title: 'Dune Messiah' }, after: null })
})

test('a loan and its return are recorded', async () => {
  admin.library.rows.book.set(1, { id: 1, isbn: '1', title: 'Dune' })
  admin.library.rows.member.set(2, { id: 2, name: 'Maria', email: 'm@example.com' })
  const loan = await (await asLibrarian('nikos', 'POST', '/loans', { book_id: 1, member_id: 2 })).json() as { id: number }
  await asLibrarian('nikos', 'POST', `/loans/${loan.id}/return`)
  const [returned, lent] = admin.store.list({ limit: 10, offset: 0 }).items
  expect(lent).toMatchObject({ action: 'create', kind: 'loan', after: { returned_on: null } })
  expect(returned).toMatchObject({
    action: 'return',
    before: { returned_on: null },
    after: { returned_on: '2026-11-28' },
  })
})

test('a refused change is not recorded', async () => {
  const answer = await asLibrarian('maria', 'PATCH', '/books/999', { title: 'x' })
  expect(answer.status).toBe(404)
  expect(admin.store.list({ limit: 10, offset: 0 }).total).toBe(0)
})

test('a change without a valid token is passed on, but not recorded', async () => {
  await fetch(`${admin.url}/books`, { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } })
  const forged = await tokenFor('maria', 'not-the-secret-0123456789-0123456789')
  await fetch(`${admin.url}/books`, { method: 'POST', body: '{}', headers: { Authorization: `Bearer ${forged}` } })
  expect(admin.seen.filter((r) => r.method === 'POST')).toHaveLength(2)
  expect(admin.store.list({ limit: 10, offset: 0 }).total).toBe(0)
})

test('a disabled librarian cannot sign in, and their token stops working', async () => {
  admin.store.setDisabled('maria', true)
  const signIn = await fetch(`${admin.url}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'username=maria&password=whatever',
  })
  expect(signIn.status).toBe(401)
  expect(((await signIn.json()) as { detail: string }).detail).toBe(DISABLED_MESSAGE)
  const books = await asLibrarian('maria', 'GET', '/books')
  expect(books.status).toBe(401)
  expect(admin.seen).toHaveLength(0)

  const other = await asLibrarian('nikos', 'GET', '/books')
  expect(other.status).toBe(200)
})

test('when SD-02 does not answer, the app gets a 502 with a message', async () => {
  const alone = await startAdmin({ apiUrl: 'http://127.0.0.1:9' })
  try {
    const answer = await fetch(`${alone.url}/books`)
    expect(answer.status).toBe(502)
    expect(((await answer.json()) as { detail: string }).detail).toBe('The library API did not answer. Try again.')
    expect(alone.logs[0]).toContain('SD-02 did not answer GET /books')
  } finally {
    await alone.close()
  }
})

test('a request that is too large is refused', async () => {
  const answer = await fetch(`${admin.url}/books`, { method: 'POST', body: 'x'.repeat(1_000_001) })
  expect(answer.status).toBe(413)
})
