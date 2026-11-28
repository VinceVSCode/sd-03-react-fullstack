/**
 * The admin service's request handler: /admin/... is the admin's own API, and every
 * other request goes on to SD-02 through the proxy.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleAdmin } from './admin.ts'
import { HttpError, readBody, sendError } from './http.ts'
import type { Library } from './library.ts'
import { proxy } from './proxy.ts'
import type { AdminStore } from './store.ts'
import { AdminTokens } from './tokens.ts'

export interface Services {
  apiUrl: string
  jwtSecret: string
  store: AdminStore
  library: Library
  log: (message: string) => void
  /** The admin's sign-in, or null when the admin is switched off. */
  admin: { username: string; password: string } | null
  adminOffReason: string | null
  sessionMinutes: number
}

/** Whether a path is the admin's own API: /admin or /admin/... */
function isAdminPath(url: string | undefined): boolean {
  return /^\/admin(\/|\?|$)/.test(url ?? '')
}

export function createHandler(services: Services) {
  const admin = { ...services, tokens: new AdminTokens(services.sessionMinutes) }
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      const body = await readBody(request)
      if (isAdminPath(request.url)) await handleAdmin(admin, request, response, body)
      else await proxy(services, request, response, body)
    } catch (error) {
      if (error instanceof HttpError) {
        sendError(response, error.status, error.message)
        return
      }
      services.log(`${request.method} ${request.url} failed: ${String(error)}`)
      if (!response.headersSent) sendError(response, 500, 'The admin service had a problem.')
      else response.end()
    }
  }
}
