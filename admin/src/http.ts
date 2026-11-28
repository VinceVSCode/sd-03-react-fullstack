/** Small helpers for Node's HTTP server: read a request body, send JSON. */

import type { IncomingMessage, ServerResponse } from 'node:http'

/** The largest request body accepted. The library's requests are a few hundred bytes. */
export const MAX_BODY = 1_000_000

export class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

/** The whole request body, or an HttpError 413 when it is too large. */
export async function readBody(request: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of request) {
    const chunk = part as Buffer
    size += chunk.length
    if (size > MAX_BODY) throw new HttpError(413, 'The request is too large.')
    parts.push(chunk)
  }
  return Buffer.concat(parts)
}

/** The body as JSON, or an HttpError 422 when it is not JSON. */
export function jsonOf(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString('utf8') || 'null')
  } catch {
    throw new HttpError(422, 'The request body is not valid JSON.')
  }
}

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const text = body === undefined ? '' : JSON.stringify(body)
  response.writeHead(status, text ? { 'Content-Type': 'application/json' } : {})
  response.end(text)
}

/** Answer like SD-02 does: `{"detail": "..."}`. */
export function sendError(response: ServerResponse, status: number, detail: string): void {
  sendJson(response, status, { detail })
}
