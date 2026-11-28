/**
 * Passes every request that is not for the admin on to SD-02, unchanged, and records
 * each change a librarian makes: who, what, and the row before and after.
 *
 * It also refuses disabled librarians, both at sign-in and with a token they already
 * hold. (SD-02 itself has no such flag, so this works only through the app's address.)
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendError } from './http.ts'
import type { ItemKind, Library } from './library.ts'
import type { Action, AdminStore } from './store.ts'
import { bearerToken, librarianOf } from './tokens.ts'

export const DISABLED_MESSAGE = 'This librarian account is disabled. Ask the admin.'

/** A request that changes data: what kind, which action, and the id from the path. */
export interface Write {
  kind: ItemKind
  action: Extract<Action, 'create' | 'update' | 'delete' | 'return'>
  /** Null for a create: the id comes from SD-02's answer. */
  id: number | null
}

const KINDS: Record<string, ItemKind> = { books: 'book', members: 'member', loans: 'loan' }

/** The change a request makes, or null for one that changes nothing (or is not SD-02's). */
export function writeOf(method: string, path: string): Write | null {
  const parts = path.split('?')[0]?.split('/').filter(Boolean) ?? []
  const kind = KINDS[parts[0] ?? '']
  if (!kind) return null
  const id = parts[1] && /^\d{1,10}$/.test(parts[1]) ? Number(parts[1]) : null
  if (parts.length === 1 && method === 'POST') return { kind, action: 'create', id: null }
  if (parts.length === 2 && id !== null && method === 'PATCH') return { kind, action: 'update', id }
  if (parts.length === 2 && id !== null && method === 'DELETE') return { kind, action: 'delete', id }
  if (kind === 'loan' && parts.length === 3 && id !== null && parts[2] === 'return' && method === 'POST') {
    return { kind, action: 'return', id }
  }
  return null
}

// Headers that belong to one connection, or that fetch sets itself.
const SKIPPED = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-length',
  'content-encoding',
  'upgrade',
])

function forwardedHeaders(request: IncomingMessage): Headers {
  const headers = new Headers()
  for (const [name, value] of Object.entries(request.headers)) {
    if (SKIPPED.has(name) || value === undefined) continue
    headers.set(name, Array.isArray(value) ? value.join(', ') : value)
  }
  return headers
}

/** The username a sign-in request asks for (SD-02 takes a form), or null. */
function signInName(path: string, method: string, body: Buffer): string | null {
  if (method !== 'POST' || path.split('?')[0] !== '/auth/token') return null
  return new URLSearchParams(body.toString('utf8')).get('username')
}

export interface ProxyContext {
  apiUrl: string
  jwtSecret: string
  store: AdminStore
  library: Library
  log: (message: string) => void
}

export async function proxy(
  context: ProxyContext,
  request: IncomingMessage,
  response: ServerResponse,
  body: Buffer,
): Promise<void> {
  const method = request.method ?? 'GET'
  const path = request.url ?? '/'

  const asking = signInName(path, method, body)
  if (asking !== null && context.store.isDisabled(asking)) {
    sendError(response, 401, DISABLED_MESSAGE)
    return
  }
  const librarian = await librarianOf(bearerToken(request.headers.authorization), context.jwtSecret)
  if (librarian && context.store.isDisabled(librarian)) {
    sendError(response, 401, DISABLED_MESSAGE)
    return
  }

  // For a change by a signed-in librarian, keep the row as it was before.
  // If the database cannot be read, the request still goes through: the history then
  // lacks the earlier values, and that change cannot be reverted.
  const write = librarian ? writeOf(method, path) : null
  const before = write?.id
    ? await context.library.row(write.kind, write.id).catch((error: unknown) => {
        context.log(`Could not read ${write.kind} ${write.id} before a change: ${String(error)}`)
        return null
      })
    : null

  let answer: Response
  try {
    answer = await fetch(`${context.apiUrl}${path}`, {
      method,
      headers: forwardedHeaders(request),
      body: method === 'GET' || method === 'HEAD' ? undefined : new Uint8Array(body),
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    context.log(`SD-02 did not answer ${method} ${path}: ${String(error)}`)
    sendError(response, 502, 'The library API did not answer. Try again.')
    return
  }
  const answerBody = Buffer.from(await answer.arrayBuffer())

  if (write && librarian && answer.ok) {
    await record(context, write, librarian, before, answerBody).catch((error: unknown) =>
      context.log(`Could not record ${method} ${path} by ${librarian}: ${String(error)}`),
    )
  }

  const headers: Record<string, string> = {}
  answer.headers.forEach((value, name) => {
    if (!SKIPPED.has(name)) headers[name] = value
  })
  response.writeHead(answer.status, headers)
  response.end(answerBody)
}

/** Add the change to the history, with the row as it is now. */
async function record(
  context: ProxyContext,
  write: Write,
  librarian: string,
  before: Awaited<ReturnType<Library['row']>>,
  answerBody: Buffer,
): Promise<void> {
  const id = write.id ?? (JSON.parse(answerBody.toString('utf8')) as { id: number }).id
  const after = write.action === 'delete' ? null : await context.library.row(write.kind, id)
  context.store.add({
    actor: { role: 'librarian', username: librarian },
    action: write.action,
    kind: write.kind,
    itemId: id,
    before,
    after,
  })
}
