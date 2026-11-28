/**
 * The admin's API, under /admin (the browser reaches it as /api/admin):
 *
 *   GET    /admin/status                    whether the admin sign-in is on
 *   POST   /admin/login                     sign in: { username, password } -> a token
 *   GET    /admin/librarians                every librarian, with whether they are disabled
 *   POST   /admin/librarians                create one: { username, password }
 *   DELETE /admin/librarians/{id}           delete one
 *   POST   /admin/librarians/{id}/disable   stop them signing in (and their token working)
 *   POST   /admin/librarians/{id}/enable    let them in again
 *   GET    /admin/changes                   the history, newest first (?username, limit, offset)
 *   POST   /admin/changes/{id}/revert       undo a librarian's change (409 with the reason if not)
 *
 * Every route except status and login needs the admin's token.
 */

import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { HttpError, jsonOf, sendError, sendJson } from './http.ts'
import { Conflict, type Librarian, type Library } from './library.ts'
import { hashPassword } from './passwords.ts'
import { RevertRefused, revertChange } from './revert.ts'
import type { AdminStore, Change } from './store.ts'
import { bearerToken, type AdminTokens } from './tokens.ts'

export interface AdminContext {
  store: AdminStore
  library: Library
  tokens: AdminTokens
  admin: { username: string; password: string } | null
  adminOffReason: string | null
}

export const USERNAME_RULE = /^[A-Za-z0-9._-]{3,50}$/
export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 128

/** Compare two texts in a time that does not depend on where they differ. */
function sameText(a: string, b: string): boolean {
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(digest(a), digest(b))
}

/** A whole number from 1 to 2,147,483,647 from the path, or a 404. */
function idFrom(text: string | undefined): number {
  if (!text || !/^\d{1,10}$/.test(text) || Number(text) < 1 || Number(text) > 2_147_483_647) {
    throw new HttpError(404, 'Not found.')
  }
  return Number(text)
}

/** limit (1 to 100, default 20) and offset (0 or more) from the query. */
function pagingFrom(query: URLSearchParams): { limit: number; offset: number } {
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.get('limit') ?? '20', 10) || 20))
  const offset = Math.max(0, Number.parseInt(query.get('offset') ?? '0', 10) || 0)
  return { limit, offset }
}

function field(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null)?.[name]
  return typeof value === 'string' ? value : ''
}

function withStatus(store: AdminStore, librarian: Librarian) {
  return { ...librarian, disabled: store.isDisabled(librarian.username) }
}

async function librarianOr404(library: Library, id: number): Promise<Librarian> {
  const librarian = await library.librarian(id)
  if (!librarian) throw new HttpError(404, `Librarian ${id} does not exist.`)
  return librarian
}

/** Record something the admin did. */
function recordAdmin(context: AdminContext, admin: string, change: Omit<Change, 'id' | 'at' | 'actor'>) {
  return context.store.add({ actor: { role: 'admin', username: admin }, ...change })
}

export async function handleAdmin(
  context: AdminContext,
  request: IncomingMessage,
  response: ServerResponse,
  body: Buffer,
): Promise<void> {
  const method = request.method ?? 'GET'
  const url = new URL(request.url ?? '/', 'http://admin')
  const parts = url.pathname.split('/').filter(Boolean).slice(1) // after "admin"
  const route = `${method} /${parts.map((part, i) => (i === 1 && /^\d/.test(part) ? ':id' : part)).join('/')}`

  if (route === 'GET /status') {
    sendJson(response, 200, { enabled: context.admin !== null, reason: context.adminOffReason })
    return
  }
  if (route === 'POST /login') {
    if (!context.admin) throw new HttpError(503, context.adminOffReason ?? 'The admin is switched off.')
    const input = jsonOf(body)
    const rightName = sameText(field(input, 'username').trim(), context.admin.username)
    const rightPassword = sameText(field(input, 'password'), context.admin.password)
    if (!rightName || !rightPassword) throw new HttpError(401, 'Wrong admin username or password.')
    const { token, seconds } = await context.tokens.issue(context.admin.username)
    sendJson(response, 200, { access_token: token, token_type: 'bearer', expires_in: seconds })
    return
  }

  const admin = context.admin ? await context.tokens.check(bearerToken(request.headers.authorization)) : null
  if (!admin) throw new HttpError(401, 'Sign in as the admin first.')

  switch (route) {
    case 'GET /librarians': {
      const librarians = await context.library.librarians()
      sendJson(response, 200, { items: librarians.map((l) => withStatus(context.store, l)) })
      return
    }
    case 'POST /librarians': {
      const input = jsonOf(body)
      const username = field(input, 'username').trim()
      const password = field(input, 'password')
      const fields: Record<string, string> = {}
      if (!USERNAME_RULE.test(username)) {
        fields.username = '3 to 50 characters: letters, digits, dots, dashes or underscores.'
      }
      if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
        fields.password = `${MIN_PASSWORD} to ${MAX_PASSWORD} characters.`
      }
      if (Object.keys(fields).length > 0) {
        sendJson(response, 422, { detail: 'Please correct the fields shown.', fields })
        return
      }
      let created: Librarian
      try {
        created = await context.library.createLibrarian(username, await hashPassword(password))
      } catch (error) {
        if (error instanceof Conflict && error.rule === 'unique') {
          throw new HttpError(409, `A librarian named "${username}" already exists.`)
        }
        throw error
      }
      recordAdmin(context, admin, { action: 'create', kind: 'librarian', itemId: created.id, before: null, after: { ...created } })
      sendJson(response, 201, withStatus(context.store, created))
      return
    }
    case 'DELETE /librarians/:id': {
      const librarian = await librarianOr404(context.library, idFrom(parts[1]))
      await context.library.deleteLibrarian(librarian.id)
      if (context.store.isDisabled(librarian.username)) context.store.setDisabled(librarian.username, false)
      recordAdmin(context, admin, { action: 'delete', kind: 'librarian', itemId: librarian.id, before: { ...librarian }, after: null })
      response.writeHead(204).end()
      return
    }
    case 'POST /librarians/:id/disable':
    case 'POST /librarians/:id/enable': {
      const librarian = await librarianOr404(context.library, idFrom(parts[1]))
      const disable = route.endsWith('/disable')
      if (context.store.isDisabled(librarian.username) !== disable) {
        context.store.setDisabled(librarian.username, disable)
        recordAdmin(context, admin, {
          action: disable ? 'disable' : 'enable',
          kind: 'librarian',
          itemId: librarian.id,
          before: { ...librarian },
          after: { ...librarian },
        })
      }
      sendJson(response, 200, withStatus(context.store, librarian))
      return
    }
    case 'GET /changes': {
      const paging = pagingFrom(url.searchParams)
      const username = url.searchParams.get('username') || undefined
      sendJson(response, 200, { ...context.store.list({ username, ...paging }), ...paging })
      return
    }
    case 'POST /changes/:id/revert': {
      try {
        sendJson(response, 200, await revertChange(context.store, context.library, admin, idFrom(parts[1])))
      } catch (error) {
        if (!(error instanceof RevertRefused)) throw error
        sendJson(response, 409, { detail: error.message, current: error.current })
      }
      return
    }
    default:
      sendError(response, 404, 'Not found.')
  }
}
