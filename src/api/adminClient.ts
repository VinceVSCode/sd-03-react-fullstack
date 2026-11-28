/** A typed client for the admin service's API (/api/admin). */

import { API_BASE_URL, createRequest, signal, type ApiOptions } from './client.ts'
import type { Page, Paging, Token } from './types.ts'

/** One database row as the history keeps it: dates and times are text. */
export type Row = Record<string, string | number | null>

export interface Librarian {
  id: number
  username: string
  created_at: string
  disabled: boolean
}

export type ChangeKind = 'book' | 'member' | 'loan' | 'librarian'
export type ChangeAction = 'create' | 'update' | 'delete' | 'return' | 'disable' | 'enable' | 'revert'

export interface Change {
  id: number
  at: string
  actor: { role: 'librarian' | 'admin'; username: string }
  action: ChangeAction
  kind: ChangeKind
  itemId: number
  before: Row | null
  after: Row | null
  revertOf?: number
  reverted?: { at: string; by: number }
}

export interface AdminStatus {
  enabled: boolean
  /** Why the admin is switched off, when it is. */
  reason: string | null
}

export function createAdminApi(options: ApiOptions = {}) {
  const request = createRequest({ ...options, baseUrl: `${options.baseUrl ?? API_BASE_URL}/admin` })

  return {
    status(s?: AbortSignal) {
      return request<AdminStatus>('/status', signal(s))
    },
    logIn(username: string, password: string) {
      return request<Token>('/login', { method: 'POST', json: { username, password } })
    },

    librarians: {
      list(s?: AbortSignal) {
        return request<{ items: Librarian[] }>('/librarians', signal(s))
      },
      create(username: string, password: string) {
        return request<Librarian>('/librarians', { method: 'POST', json: { username, password } })
      },
      remove(id: number) {
        return request<void>(`/librarians/${id}`, { method: 'DELETE' })
      },
      setDisabled(id: number, disabled: boolean) {
        return request<Librarian>(`/librarians/${id}/${disabled ? 'disable' : 'enable'}`, {
          method: 'POST',
        })
      },
    },

    changes: {
      list(query: Paging & { username?: string } = {}, s?: AbortSignal) {
        return request<Page<Change>>('/changes', { query, ...signal(s) })
      },
      revert(id: number) {
        return request<{ reverted: Change; revert: Change }>(`/changes/${id}/revert`, {
          method: 'POST',
        })
      },
    },
  }
}

export type AdminApi = ReturnType<typeof createAdminApi>
