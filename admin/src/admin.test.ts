import { afterEach, beforeEach, expect, test } from 'vitest'
import { DISABLED_MESSAGE } from './proxy.ts'
import { startAdmin, tokenFor } from './test/fakes.ts'

let admin: Awaited<ReturnType<typeof startAdmin>>
beforeEach(async () => {
  admin = await startAdmin()
})
afterEach(() => admin.close())

const ADMIN = { username: 'admin', password: 'admin-password-for-tests' }

type Answer = { status: number; body: Record<string, any> }

async function call(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<Answer> {
  const answer = await fetch(`${admin.url}/admin${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await answer.text()
  return { status: answer.status, body: text ? (JSON.parse(text) as Record<string, any>) : {} }
}

async function signIn(): Promise<string> {
  const { body } = await call('/login', { method: 'POST', body: ADMIN })
  return body.access_token as string
}

async function createLibrarian(token: string, username: string): Promise<Answer> {
  return call('/librarians', { method: 'POST', token, body: { username, password: `${username}-password` } })
}

test('the admin signs in with the username and password from the settings', async () => {
  const { status, body } = await call('/login', { method: 'POST', body: ADMIN })
  expect(status).toBe(200)
  expect(body).toMatchObject({ token_type: 'bearer', expires_in: 1200 })
  expect(admin.seen).toHaveLength(0) // never sent to SD-02
})

test('a wrong admin username or password is refused', async () => {
  for (const wrong of [{ ...ADMIN, password: 'nope' }, { ...ADMIN, username: 'root' }, {}]) {
    const { status, body } = await call('/login', { method: 'POST', body: wrong })
    expect(status).toBe(401)
    expect(body.detail).toBe('Wrong admin username or password.')
  }
})

test('without an admin in the settings, sign-in is switched off and says so', async () => {
  const off = await startAdmin({ admin: null })
  try {
    const status = (await fetch(`${off.url}/admin/status`).then((a) => a.json())) as unknown
    expect(status).toEqual({ enabled: false, reason: 'The admin is switched off.' })
    const answer = await fetch(`${off.url}/admin/login`, { method: 'POST', body: JSON.stringify(ADMIN) })
    expect(answer.status).toBe(503)
  } finally {
    await off.close()
  }
})

test('the admin routes need the admin token, not a librarian token', async () => {
  expect((await call('/librarians')).status).toBe(401)
  expect((await call('/changes', { token: await tokenFor('admin') })).status).toBe(401)
  expect((await call('/librarians', { token: await signIn() })).status).toBe(200)
})

test('the admin creates a librarian, who is listed and appears in the history', async () => {
  const token = await signIn()
  const { status, body } = await call('/librarians', {
    method: 'POST',
    token,
    body: { username: ' maria ', password: 'maria-password' },
  })
  expect(status).toBe(201)
  expect(body).toMatchObject({ username: 'maria', disabled: false })
  expect(admin.library.users.get(body.id as number)?.password_hash).toMatch(/^scrypt\$16384\$8\$1\$/)

  const list = await call('/librarians', { token })
  expect(list.body.items).toEqual([expect.objectContaining({ username: 'maria', disabled: false })])
  const history = await call('/changes', { token })
  expect(history.body.items[0]).toMatchObject({
    actor: { role: 'admin', username: 'admin' },
    action: 'create',
    kind: 'librarian',
    after: { username: 'maria' },
  })
})

test('a new librarian needs a valid username, a long enough password, and a free name', async () => {
  const token = await signIn()
  const bad = await call('/librarians', {
    method: 'POST',
    token,
    body: { username: 'a b', password: 'short' },
  })
  expect(bad.status).toBe(422)
  expect(Object.keys(bad.body.fields as object)).toEqual(['username', 'password'])

  await createLibrarian(token, 'maria')
  const twice = await createLibrarian(token, 'maria')
  expect(twice.status).toBe(409)
  expect(twice.body.detail).toBe('A librarian named "maria" already exists.')
})

test('disabling a librarian blocks them; enabling lets them back in', async () => {
  const token = await signIn()
  const { body: maria } = await createLibrarian(token, 'maria')
  const asMaria = async () =>
    fetch(`${admin.url}/books`, { headers: { Authorization: `Bearer ${await tokenFor('maria')}` } })

  const disabled = await call(`/librarians/${maria.id}/disable`, { method: 'POST', token })
  expect(disabled.body.disabled).toBe(true)
  const blocked = await asMaria()
  expect(blocked.status).toBe(401)
  expect(((await blocked.json()) as { detail: string }).detail).toBe(DISABLED_MESSAGE)

  const enabled = await call(`/librarians/${maria.id}/enable`, { method: 'POST', token })
  expect(enabled.body.disabled).toBe(false)
  expect((await asMaria()).status).toBe(200)

  const history = await call('/changes', { token })
  expect(history.body.items.map((c: { action: string }) => c.action)).toEqual([
    'enable',
    'disable',
    'create',
  ])
})

test('deleting a librarian removes them; their past changes stay in the history', async () => {
  const token = await signIn()
  const { body: maria } = await createLibrarian(token, 'maria')
  await fetch(`${admin.url}/books`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await tokenFor('maria')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ isbn: '1', title: 'Dune' }),
  })
  expect((await call(`/librarians/${maria.id}`, { method: 'DELETE', token })).status).toBe(204)
  expect((await call('/librarians', { token })).body.items).toEqual([])
  expect((await call(`/librarians/${maria.id}`, { method: 'DELETE', token })).status).toBe(404)

  const hers = await call('/changes?username=maria', { token })
  expect(hers.body).toMatchObject({ total: 1, items: [{ kind: 'book', action: 'create' }] })
})

test('the history is paged, newest first', async () => {
  const token = await signIn()
  for (const name of ['anna', 'bill', 'carl']) await createLibrarian(token, name)
  const page = await call('/changes?limit=2&offset=1', { token })
  expect(page.body).toMatchObject({ total: 3, limit: 2, offset: 1 })
  expect(page.body.items.map((c: { after: { username: string } }) => c.after.username)).toEqual([
    'bill',
    'anna',
  ])
})

test('an unknown admin address or id is a 404', async () => {
  const token = await signIn()
  expect((await call('/nothing', { token })).status).toBe(404)
  expect((await call('/librarians/abc/disable', { method: 'POST', token })).status).toBe(404)
  expect((await call('/librarians/99999999999/disable', { method: 'POST', token })).status).toBe(404)
})
