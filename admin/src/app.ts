/**
 * The admin service's request handler: /admin/... is the admin's own API, and every
 * other request goes on to SD-02 through the proxy.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { HttpError, readBody, sendError } from './http.ts'
import type { Library } from './library.ts'
import { proxy } from './proxy.ts'
import type { AdminStore } from './store.ts'

export interface Services {
  apiUrl: string
  jwtSecret: string
  store: AdminStore
  library: Library
  log: (message: string) => void
}

export function createHandler(services: Services) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      const body = await readBody(request)
      await proxy(services, request, response, body)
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
