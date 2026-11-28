/** A typed client for the SD-02 Library API. */

import { ApiError, errorFromAnswer, NETWORK_ERROR_MESSAGE } from './errors.ts'
import type {
  Book,
  BookInput,
  Loan,
  LoanInput,
  Member,
  MemberInput,
  Page,
  Paging,
  Token,
} from './types.ts'

/** Where the API lives. The default `/api` is proxied to SD-02 by Vite (dev) and nginx (Docker). */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || '/api'

export interface ApiOptions {
  baseUrl?: string
  /** The current token, or null when nobody is signed in. */
  getToken?: () => string | null
  /** Called when the API refuses a token: it has expired or is no longer valid. */
  onUnauthorized?: () => void
}

type Query = Record<string, string | number | boolean | null | undefined>

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  query?: Query
  json?: unknown
  form?: Record<string, string>
  signal?: AbortSignal
}

/** Build "?a=1&b=x" from the values that are set. */
function queryString(query: Query = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

async function readJson(answer: Response): Promise<unknown> {
  const text = await answer.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * A function that sends one request: it adds the token, turns failures into an ApiError,
 * and calls `onUnauthorized` when the API refuses a token. Shared by the SD-02 client and
 * the admin client.
 */
export function createRequest(options: ApiOptions = {}) {
  const baseUrl = (options.baseUrl ?? API_BASE_URL).replace(/\/$/, '')

  return async function request<T>(path: string, req: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    let body: string | undefined
    if (req.json !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(req.json)
    } else if (req.form) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded'
      body = new URLSearchParams(req.form).toString()
    }
    const token = options.getToken?.() ?? null
    if (token) headers.Authorization = `Bearer ${token}`

    let answer: Response
    try {
      answer = await fetch(`${baseUrl}${path}${queryString(req.query)}`, {
        method: req.method ?? 'GET',
        headers,
        body,
        signal: req.signal,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new ApiError(0, NETWORK_ERROR_MESSAGE)
    }

    if (answer.status === 204) return undefined as T
    const data = await readJson(answer)
    if (answer.ok) return data as T

    if (answer.status === 401 && token) options.onUnauthorized?.()
    throw errorFromAnswer(answer.status, data)
  }
}

/** `{ signal }` when there is one, for spreading into request options. */
export const signal = (s?: AbortSignal) => (s ? { signal: s } : {})

export function createApi(options: ApiOptions = {}) {
  const request = createRequest(options)

  return {
    logIn(username: string, password: string): Promise<Token> {
      return request<Token>('/auth/token', {
        method: 'POST',
        form: { username, password },
      })
    },

    books: {
      list(query: Paging & { q?: string; available?: boolean } = {}, s?: AbortSignal) {
        return request<Page<Book>>('/books', { query, ...signal(s) })
      },
      get(id: number, s?: AbortSignal) {
        return request<Book>(`/books/${id}`, signal(s))
      },
      create(book: BookInput) {
        return request<Book>('/books', { method: 'POST', json: book })
      },
      update(id: number, changes: Partial<BookInput>) {
        return request<Book>(`/books/${id}`, { method: 'PATCH', json: changes })
      },
      remove(id: number) {
        return request<void>(`/books/${id}`, { method: 'DELETE' })
      },
    },

    members: {
      list(query: Paging & { q?: string } = {}, s?: AbortSignal) {
        return request<Page<Member>>('/members', { query, ...signal(s) })
      },
      get(id: number, s?: AbortSignal) {
        return request<Member>(`/members/${id}`, signal(s))
      },
      create(member: MemberInput) {
        return request<Member>('/members', { method: 'POST', json: member })
      },
      update(id: number, changes: Partial<MemberInput>) {
        return request<Member>(`/members/${id}`, { method: 'PATCH', json: changes })
      },
      remove(id: number) {
        return request<void>(`/members/${id}`, { method: 'DELETE' })
      },
    },

    loans: {
      list(
        query: Paging & { book_id?: number; member_id?: number; open?: boolean } = {},
        s?: AbortSignal,
      ) {
        return request<Page<Loan>>('/loans', { query, ...signal(s) })
      },
      create(loan: LoanInput) {
        return request<Loan>('/loans', { method: 'POST', json: loan })
      },
      giveBack(id: number) {
        return request<Loan>(`/loans/${id}/return`, { method: 'POST' })
      },
    },
  }
}

export type Api = ReturnType<typeof createApi>
