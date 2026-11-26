/** "Showing 11–20 of 57", with Previous and Next. */

interface Props {
  total: number
  limit: number
  offset: number
  onOffset: (offset: number) => void
  /** What is listed, for screen readers: "books", "members"... */
  label: string
}

export default function Pagination({ total, limit, offset, onOffset, label }: Props) {
  if (total === 0) return null
  const first = Math.min(offset + 1, total)
  const last = Math.min(offset + limit, total)
  const page = Math.floor(offset / limit) + 1
  const pages = Math.max(1, Math.ceil(total / limit))

  return (
    <nav className="pagination" aria-label={`Pages of ${label}`}>
      <span>
        Showing {first}–{last} of {total}
      </span>
      <span className="pagination-buttons">
        <button
          className="button"
          type="button"
          disabled={offset === 0}
          onClick={() => onOffset(Math.max(0, offset - limit))}
        >
          Previous
        </button>
        <span className="muted">
          Page {page} of {pages}
        </span>
        <button
          className="button"
          type="button"
          disabled={offset + limit >= total}
          onClick={() => onOffset(offset + limit)}
        >
          Next
        </button>
      </span>
    </nav>
  )
}
