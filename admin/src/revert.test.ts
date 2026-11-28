import { afterEach, beforeEach, expect, test } from 'vitest'
import { sameRow } from './revert.ts'
import { startAdmin, tokenFor } from './test/fakes.ts'

let admin: Awaited<ReturnType<typeof startAdmin>>
let adminToken: string

beforeEach(async () => {
  admin = await startAdmin()
  const login = await fetch(`${admin.url}/admin/login`, {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'admin-password-for-tests' }),
  })
  adminToken = ((await login.json()) as { access_token: string }).access_token
})
afterEach(() => admin.close())

/** A request by the librarian "maria", through the admin service to the fake SD-02. */
async function maria(method: string, path: string, body?: unknown): Promise<Record<string, any>> {
  const answer = await fetch(`${admin.url}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await tokenFor('maria')}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await answer.text()
  return text ? (JSON.parse(text) as Record<string, any>) : {}
}

/** The id of the newest change in the history. */
function lastChange(): number {
  return admin.store.list({ limit: 1, offset: 0 }).items[0]!.id
}

async function revert(id: number): Promise<{ status: number; body: Record<string, any> }> {
  const answer = await fetch(`${admin.url}/admin/changes/${id}/revert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  })
  return { status: answer.status, body: (await answer.json()) as Record<string, any> }
}

const book = (id: number) => admin.library.rows.book.get(id)

test('rows are the same when every value is', () => {
  expect(sameRow({ id: 1, title: 'Dune' }, { title: 'Dune', id: 1 })).toBe(true)
  expect(sameRow({ id: 1, title: 'Dune' }, { id: 1, title: 'Emma' })).toBe(false)
  expect(sameRow(null, null)).toBe(true)
  expect(sameRow(null, { id: 1 })).toBe(false)
})

test('reverting an edit puts the earlier values back, and is recorded', async () => {
  const created = await maria('POST', '/books', { isbn: '1', title: 'Dune' })
  await maria('PATCH', `/books/${created.id}`, { title: 'Dune Messiah' })
  const edit = lastChange()

  const { status, body } = await revert(edit)
  expect(status).toBe(200)
  expect(book(created.id)?.title).toBe('Dune')
  expect(body.reverted).toMatchObject({ id: edit, reverted: { by: body.revert.id } })
  expect(body.revert).toMatchObject({
    actor: { role: 'admin', username: 'admin' },
    action: 'revert',
    revertOf: edit,
    before: { title: 'Dune Messiah' },
    after: { title: 'Dune' },
  })
})

test('a change that is already reverted cannot be reverted again', async () => {
  await maria('POST', '/books', { isbn: '1', title: 'Dune' })
  const create = lastChange()
  expect((await revert(create)).status).toBe(200)
  const again = await revert(create)
  expect(again.status).toBe(409)
  expect(again.body.detail).toMatch(/already reverted/)
})

test('a change to an item that changed again is refused, until the later change is reverted', async () => {
  const created = await maria('POST', '/books', { isbn: '1', title: 'Dune' })
  const create = lastChange()
  await maria('PATCH', `/books/${created.id}`, { title: 'Dune Messiah' })
  const edit = lastChange()

  const refused = await revert(create)
  expect(refused.status).toBe(409)
  expect(refused.body.detail).toBe(
    `Book ${created.id} was changed again after this change. Revert the later change first.`,
  )
  expect(refused.body.current).toMatchObject({ title: 'Dune Messiah' })
  expect(book(created.id)).toBeDefined()

  expect((await revert(edit)).status).toBe(200)
  expect((await revert(create)).status).toBe(200)
  expect(book(created.id)).toBeUndefined()
})

test('reverting a delete brings the item back with its id', async () => {
  const created = await maria('POST', '/members', { name: 'Anna', email: 'anna@example.com' })
  await maria('DELETE', `/members/${created.id}`)
  expect((await revert(lastChange())).status).toBe(200)
  expect(admin.library.rows.member.get(created.id)).toMatchObject({ email: 'anna@example.com' })
})

test('a revert the database refuses says why, and changes nothing', async () => {
  const anna = await maria('POST', '/members', { name: 'Anna', email: 'anna@example.com' })
  await maria('DELETE', `/members/${anna.id}`)
  const deletion = lastChange()
  await maria('POST', '/members', { name: 'Anna Again', email: 'anna@example.com' })

  const refused = await revert(deletion)
  expect(refused.status).toBe(409)
  expect(refused.body.detail).toBe(
    `Another member now uses this email, so Member ${anna.id} cannot get it back.`,
  )
  expect(admin.library.rows.member.has(anna.id)).toBe(false)
  expect(admin.store.get(deletion)?.reverted).toBeUndefined()
})

test('a book with loans cannot have its creation reverted', async () => {
  const created = await maria('POST', '/books', { isbn: '1', title: 'Dune' })
  const create = lastChange()
  admin.library.rows.member.set(1, { id: 1, name: 'Nikos', email: 'n@example.com' })
  await maria('POST', '/loans', { book_id: created.id, member_id: 1 })

  const refused = await revert(create)
  expect(refused.status).toBe(409)
  expect(refused.body.detail).toBe(
    `Book ${created.id} has loans now, so it cannot be removed. Revert or return those first.`,
  )
})

test('loans: reverting a return opens the loan again; reverting a loan removes it', async () => {
  admin.library.rows.book.set(1, { id: 1, isbn: '1', title: 'Dune' })
  admin.library.rows.member.set(2, { id: 2, name: 'Maria', email: 'm@example.com' })
  const loan = await maria('POST', '/loans', { book_id: 1, member_id: 2 })
  const lend = lastChange()
  await maria('POST', `/loans/${loan.id}/return`)

  expect((await revert(lastChange())).status).toBe(200)
  expect(admin.library.rows.loan.get(loan.id)?.returned_on).toBeNull()
  expect((await revert(lend)).status).toBe(200)
  expect(admin.library.rows.loan.has(loan.id)).toBe(false)
})

test('a return cannot be reverted while the book is out on another loan', async () => {
  admin.library.rows.book.set(1, { id: 1, isbn: '1', title: 'Dune' })
  admin.library.rows.member.set(2, { id: 2, name: 'Maria', email: 'm@example.com' })
  const loan = await maria('POST', '/loans', { book_id: 1, member_id: 2 })
  await maria('POST', `/loans/${loan.id}/return`)
  const giveBack = lastChange()
  await maria('POST', '/loans', { book_id: 1, member_id: 2 })

  const refused = await revert(giveBack)
  expect(refused.status).toBe(409)
  expect(refused.body.detail).toBe(
    'This book is out on another loan now, so this loan cannot be open again.',
  )
})

test("the admin's own actions, and unknown changes, cannot be reverted", async () => {
  await fetch(`${admin.url}/admin/librarians`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ username: 'maria', password: 'maria-password' }),
  })
  const own = await revert(lastChange())
  expect(own.status).toBe(409)
  expect(own.body.detail).toMatch(/Only librarians' changes/)
  expect((await revert(999)).status).toBe(404)
})

test('a change whose earlier values were not recorded cannot be reverted', async () => {
  admin.store.add({
    actor: { role: 'librarian', username: 'maria' },
    action: 'update',
    kind: 'book',
    itemId: 5,
    before: null,
    after: { id: 5 },
  })
  const refused = await revert(lastChange())
  expect(refused.status).toBe(409)
  expect(refused.body.detail).toMatch(/earlier values were not recorded/)
})
