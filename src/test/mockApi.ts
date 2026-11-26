/**
 * A fake SD-02 API for tests: replaces fetch, so the real client code runs end to end.
 *
 *   const api = mockApi({ 'GET /books/:id': ({ params }) => ({ body: book(params.id) }) })
 *   ...
 *   expect(api.calls).toContainEqual(expect.objectContaining({ key: 'GET /books/:id' }))
 */

import { vi } from 'vitest'

export interface MockRequest {
  method: string
  path: string
  params: Record<string, number>
  query: URLSearchParams
  /** The parsed JSON body, or the form fields as an object. */
  body: unknown
  headers: Record<string, string>
}

export interface MockReply {
  status?: number
  body?: unknown
}

type Handler = (request: MockRequest) => MockReply | Promise<MockReply>

export interface MockCall extends MockRequest {
  /** The route that answered, for example "GET /books/:id". */
  key: string
}

/** Match "/books/12" against "/books/:id". Returns the numbers in the path, or null. */
function match(pattern: string, path: string): Record<string, number> | null {
  const want = pattern.split('/')
  const got = path.split('/')
  if (want.length !== got.length) return null
  const params: Record<string, number> = {}
  for (let i = 0; i < want.length; i += 1) {
    const part = want[i] ?? ''
    if (part.startsWith(':')) params[part.slice(1)] = Number(got[i])
    else if (part !== got[i]) return null
  }
  return params
}

function parseBody(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== 'string') return undefined
  const type = new Headers(init.headers).get('Content-Type') ?? ''
  if (type.includes('application/json')) return JSON.parse(init.body)
  return Object.fromEntries(new URLSearchParams(init.body))
}

export function mockApi(routes: Record<string, Handler>) {
  const calls: MockCall[] = []

  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    const path = url.pathname.replace(/^\/api/, '')

    for (const [key, handler] of Object.entries(routes)) {
      const [routeMethod, pattern = ''] = key.split(' ')
      if (routeMethod !== method) continue
      const params = match(pattern, path)
      if (!params) continue
      const request: MockRequest = {
        method,
        path,
        params,
        query: url.searchParams,
        body: parseBody(init),
        headers: Object.fromEntries(new Headers(init?.headers)),
      }
      calls.push({ ...request, key })
      const reply = await handler(request)
      const status = reply.status ?? 200
      const text = reply.body === undefined ? null : JSON.stringify(reply.body)
      return new Response(status === 204 ? null : text, {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({ detail: `No mock for ${method} ${path}` }), {
      status: 501,
    })
  })

  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetch: fetchMock }
}

/** A fetch that cannot reach the server, like a stopped API. */
export function mockNetworkDown() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }),
  )
}
