/**
 * Test helpers: an in-memory library database with SD-02's rules, a fake SD-02 that
 * writes to it, SD-02-style tokens, and the admin service running on a free port.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { SignJWT } from 'jose'
import { createHandler } from '../app.ts'
import { Conflict, type ItemKind, type Librarian, type Library } from '../library.ts'
import { AdminStore, type Row } from '../store.ts'

export const SECRET = 'a-secret-for-the-tests-only-0123456789'

/** A token like the ones SD-02 gives a librarian. */
export async function tokenFor(username: string, secret = SECRET): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(username)
    .setIssuedAt()
    .setExpirationTime('30m')
    .sign(new TextEncoder().encode(secret))
}

/** The library database in memory, with the rules SD-02's database enforces. */
export class FakeLibrary implements Library {
  readonly rows: Record<ItemKind, Map<number, Row>> = {
    book: new Map(),
    member: new Map(),
    loan: new Map(),
  }
  readonly users = new Map<number, Librarian & { password_hash: string }>()
  private nextId = 100

  newId(): number {
    return this.nextId++
  }

  /** Throw a Conflict when `row` would break a rule, as PostgreSQL would. */
  private check(kind: ItemKind, row: Row): void {
    const others = [...this.rows[kind].values()].filter((other) => other.id !== row.id)
    if (kind === 'book' && others.some((other) => other.isbn === row.isbn)) {
      throw new Conflict('unique', 'books_isbn_key')
    }
    if (kind === 'member' && others.some((other) => other.email === row.email)) {
      throw new Conflict('unique', 'members_email_key')
    }
    if (kind === 'loan') {
      if (!this.rows.book.has(Number(row.book_id))) throw new Conflict('in use', 'loans_book_id_fkey')
      if (!this.rows.member.has(Number(row.member_id))) {
        throw new Conflict('in use', 'loans_member_id_fkey')
      }
      if (row.returned_on === null && others.some((o) => o.book_id === row.book_id && o.returned_on === null)) {
        throw new Conflict('unique', 'uq_loans_open_book')
      }
    }
  }

  async row(kind: ItemKind, id: number): Promise<Row | null> {
    const row = this.rows[kind].get(id)
    return row ? { ...row } : null
  }

  async insert(kind: ItemKind, row: Row): Promise<void> {
    if (this.rows[kind].has(Number(row.id))) throw new Conflict('unique', `${kind}s_pkey`)
    this.check(kind, row)
    this.rows[kind].set(Number(row.id), { ...row })
  }

  async update(kind: ItemKind, row: Row): Promise<void> {
    if (!this.rows[kind].has(Number(row.id))) return
    this.check(kind, row)
    this.rows[kind].set(Number(row.id), { ...row })
  }

  async remove(kind: ItemKind, id: number): Promise<void> {
    if (kind !== 'loan') {
      const column = kind === 'book' ? 'book_id' : 'member_id'
      if ([...this.rows.loan.values()].some((loan) => loan[column] === id)) {
        throw new Conflict('in use', `loans_${column}_fkey`)
      }
    }
    this.rows[kind].delete(id)
  }

  async librarians(): Promise<Librarian[]> {
    return [...this.users.values()].map(({ id, username, created_at }) => ({ id, username, created_at }))
  }

  async librarian(id: number): Promise<Librarian | null> {
    const user = this.users.get(id)
    return user ? { id: user.id, username: user.username, created_at: user.created_at } : null
  }

  async createLibrarian(username: string, passwordHash: string): Promise<Librarian> {
    if ([...this.users.values()].some((user) => user.username === username)) {
      throw new Conflict('unique', 'users_username_key')
    }
    const user = { id: this.newId(), username, password_hash: passwordHash, created_at: '2026-11-28 10:00:00+00' }
    this.users.set(user.id, user)
    return { id: user.id, username, created_at: user.created_at }
  }

  async deleteLibrarian(id: number): Promise<void> {
    this.users.delete(id)
  }
}

async function bodyOf(request: IncomingMessage): Promise<Record<string, unknown>> {
  const parts: Buffer[] = []
  for await (const part of request) parts.push(part as Buffer)
  const text = Buffer.concat(parts).toString('utf8')
  return text ? (JSON.parse(text) as Record<string, unknown>) : {}
}

/**
 * A small SD-02: it signs in anyone, and creates, changes and deletes books, members and
 * loans in the FakeLibrary. It records every request it gets in `seen`.
 */
export function fakeSd02(library: FakeLibrary) {
  const seen: { method: string; url: string; authorization?: string | undefined }[] = []
  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      // SD-02 answers a broken rule with 409.
      response.writeHead(error instanceof Conflict ? 409 : 500, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ detail: String(error) }))
    })
  })
  async function handle(request: IncomingMessage, response: ServerResponse) {
    const method = request.method ?? 'GET'
    const url = request.url ?? '/'
    seen.push({ method, url, authorization: request.headers.authorization })
    const send = (status: number, body?: unknown) => {
      response.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' })
      response.end(body === undefined ? '' : JSON.stringify(body))
    }
    const parts = url.split('?')[0]!.split('/').filter(Boolean)
    const kind = ({ books: 'book', members: 'member', loans: 'loan' } as Record<string, ItemKind>)[parts[0] ?? '']
    const id = Number(parts[1])

    if (method === 'POST' && url === '/auth/token') return send(200, { access_token: 'sd02-token' })
    if (!kind) return send(404, { detail: 'Not Found' })
    if (method === 'GET') return send(200, { items: [...library.rows[kind].values()], total: library.rows[kind].size })
    if (method === 'POST' && parts.length === 1) {
      const row = { id: library.newId(), ...(await bodyOf(request)) } as Row
      if (kind === 'loan') Object.assign(row, { loaned_on: '2026-11-28', due_on: '2026-12-12', returned_on: null })
      await library.insert(kind, row)
      return send(201, row)
    }
    const row = library.rows[kind].get(id)
    if (!row) return send(404, { detail: `${kind} ${id} does not exist` })
    if (method === 'PATCH') {
      const updated = { ...row, ...(await bodyOf(request)) } as Row
      await library.update(kind, updated)
      return send(200, updated)
    }
    if (method === 'DELETE') {
      await library.remove(kind, id)
      return send(204)
    }
    if (method === 'POST' && parts[2] === 'return') {
      const returned = { ...row, returned_on: '2026-11-28' }
      await library.update(kind, returned)
      return send(200, returned)
    }
    return send(405, { detail: 'Method Not Allowed' })
  }
  return { server, seen }
}

function listen(server: Server): Promise<string> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
    })
  })
}

/** The admin service in front of a fake SD-02, both on free ports. Call `close` after. */
export async function startAdmin(
  options: { admin?: { username: string; password: string } | null; apiUrl?: string } = {},
) {
  const library = new FakeLibrary()
  const sd02 = fakeSd02(library)
  const apiUrl = options.apiUrl ?? (await listen(sd02.server))
  const store = new AdminStore(null)
  const logs: string[] = []
  const admin =
    options.admin === undefined ? { username: 'admin', password: 'admin-password-for-tests' } : options.admin
  const server = createServer(
    createHandler({
      apiUrl,
      jwtSecret: SECRET,
      store,
      library,
      log: (message) => logs.push(message),
      admin,
      adminOffReason: admin ? null : 'The admin is switched off.',
      sessionMinutes: 20,
    }),
  )
  const url = await listen(server)
  return {
    url,
    library,
    store,
    seen: sd02.seen,
    logs,
    close: async () => {
      server.closeAllConnections()
      sd02.server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      if (sd02.server.listening) await new Promise((resolve) => sd02.server.close(resolve))
    },
  }
}
