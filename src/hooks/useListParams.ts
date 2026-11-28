/**
 * A list's search, filters and page, kept in the address (?q=dune&offset=10).
 * A reload, a shared link and the Back button all keep them.
 */

import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router'
import type { Page } from '../api/types.ts'

export const PAGE_SIZE = 10

type Changes = Record<string, string | number | null>

export function useListParams() {
  const [params, setParams] = useSearchParams()

  // A page always starts at a multiple of the page size (?offset=7 is the first page).
  const asked = Math.max(0, Number.parseInt(params.get('offset') ?? '0', 10) || 0)
  const offset = Math.floor(asked / PAGE_SIZE) * PAGE_SIZE

  /**
   * Change some values. Any change other than the page goes back to the first page.
   * `replace` swaps the current history entry, so Back does not return to it.
   */
  const update = useCallback(
    (changes: Changes, options?: { replace?: boolean }) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (!('offset' in changes)) next.delete('offset')
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '' || value === 0) next.delete(key)
            else next.set(key, String(value))
          }
          return next
        },
        { replace: options?.replace },
      )
    },
    [setParams],
  )

  return { params, offset, limit: PAGE_SIZE, update }
}

/** The offset of the last page of a list of `total` items. */
export function lastPageOffset(total: number, limit: number = PAGE_SIZE): number {
  return total > 0 ? Math.floor((total - 1) / limit) * limit : 0
}

/**
 * Moves a page that lies past the end of its list (for example after its last item was
 * deleted, or from an old link) to the list's last page. Returns true until the last page
 * has loaded, so the screen can show "Loading" instead of an empty list.
 *
 * It looks at the answer's own offset, not the address: while the last page loads, the
 * screen still holds the empty answer from the page past the end.
 */
export function usePageInRange(
  page: Page<unknown> | null,
  offset: number,
  update: (changes: Changes, options?: { replace?: boolean }) => void,
): boolean {
  const pastEnd = page !== null && page.items.length === 0 && page.total > 0 && page.offset > 0
  const last = page ? lastPageOffset(page.total) : 0

  useEffect(() => {
    if (pastEnd && offset !== last) update({ offset: last }, { replace: true })
  }, [pastEnd, offset, last, update])

  return pastEnd
}
