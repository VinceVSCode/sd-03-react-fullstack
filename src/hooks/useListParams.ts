/**
 * A list's search, filters and page, kept in the address (?q=dune&offset=10).
 * A reload, a shared link and the Back button all keep them.
 */

import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

export const PAGE_SIZE = 10

export function useListParams() {
  const [params, setParams] = useSearchParams()

  const offset = Math.max(0, Number.parseInt(params.get('offset') ?? '0', 10) || 0)

  /** Change some values. Any change other than the page goes back to the first page. */
  const update = useCallback(
    (changes: Record<string, string | number | null>) => {
      setParams((current) => {
        const next = new URLSearchParams(current)
        if (!('offset' in changes)) next.delete('offset')
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '' || value === 0) next.delete(key)
          else next.set(key, String(value))
        }
        return next
      })
    },
    [setParams],
  )

  return { params, offset, limit: PAGE_SIZE, update }
}
