/** The loans: open, returned or all, for everyone or for one book or member; and returns. */

import { useState } from 'react'
import { Link } from 'react-router'
import { messageOf } from '../api/errors.ts'
import type { Loan } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import Flash from '../components/Flash.tsx'
import Pagination from '../components/Pagination.tsx'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { idFrom } from '../api/ids.ts'
import { useListParams, usePageInRange } from '../hooks/useListParams.ts'
import { useNames, type Names } from '../hooks/useNames.ts'
import { formatDate } from '../text/dates.ts'

type Show = 'open' | 'returned' | 'all'
const OPEN: Record<Show, boolean | undefined> = { open: true, returned: false, all: undefined }

/** A valid id from the address, or undefined (an invalid one is ignored). */
function idParam(value: string | null): number | undefined {
  return idFrom(value) ?? undefined
}

export default function LoansPage() {
  const { api } = useAuth()
  const { params, offset, limit, update } = useListParams()
  const show: Show = params.get('show') === 'returned' || params.get('show') === 'all'
    ? (params.get('show') as Show)
    : 'open'
  const memberId = idParam(params.get('member_id'))
  const bookId = idParam(params.get('book_id'))

  const loans = useApiData(
    (signal) =>
      api.loans.list(
        { open: OPEN[show], member_id: memberId, book_id: bookId, limit, offset },
        signal,
      ),
    `${show}|${memberId}|${bookId}|${offset}`,
  )
  const movingPage = usePageInRange(loans.data, offset, update)
  const names = useNames(api, loans.data?.items, { book: bookId, member: memberId })

  const [returning, setReturning] = useState<Loan | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function giveBack(loan: Loan) {
    setBusy(true)
    try {
      await api.loans.giveBack(loan.id)
      setMessage({ ok: true, text: `${bookTitle(names, loan.book_id)} is back.` })
      loans.reload()
    } catch (reason) {
      setMessage({ ok: false, text: messageOf(reason) })
    } finally {
      setBusy(false)
      setReturning(null)
    }
  }

  const filterLabel = memberId
    ? `Loans of ${names.member(memberId)?.name ?? `member ${memberId}`}`
    : bookId
      ? `Loans of ${bookTitle(names, bookId)}`
      : null

  return (
    <>
      <div className="page-head">
        <h1>Loans</h1>
        <Link className="button button-primary" to="/loans/new">
          Lend a book
        </Link>
      </div>

      {message ? (
        <p className={message.ok ? 'notice notice-ok' : 'notice notice-error'} role="status">
          {message.text}
        </p>
      ) : (
        <Flash />
      )}

      <div className="toolbar">
        <label className="inline-field">
          <span>Show</span>
          <select
            value={show}
            onChange={(event) => update({ show: event.target.value === 'open' ? null : event.target.value })}
          >
            <option value="open">Open loans</option>
            <option value="returned">Returned</option>
            <option value="all">All loans</option>
          </select>
        </label>
        {filterLabel && (
          <span className="filter-chip">
            {filterLabel}
            <button
              className="button"
              type="button"
              onClick={() => update({ member_id: null, book_id: null })}
            >
              Show everyone
            </button>
          </span>
        )}
      </div>

      {loans.error && <ErrorNotice message={loans.error} onRetry={loans.retryable ? loans.reload : undefined} />}
      {((loans.loading && !loans.data) || movingPage) && <Loading what="loans" />}

      {loans.data && !movingPage &&
        (loans.data.items.length === 0 ? (
          <Empty>{show === 'open' ? 'No books are out on loan.' : 'No loans match.'}</Empty>
        ) : (
          <div className="table-wrap" aria-busy={loans.loading}>
            <table>
              <caption className="visually-hidden">Loans</caption>
              <thead>
                <tr>
                  <th scope="col">Book</th>
                  <th scope="col">Member</th>
                  <th scope="col">Lent</th>
                  <th scope="col">Due</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {loans.data.items.map((loan) => (
                  <tr key={loan.id}>
                    <td>{bookTitle(names, loan.book_id)}</td>
                    <td>
                      <Link to={`/loans?member_id=${loan.member_id}`}>
                        {names.member(loan.member_id)?.name ?? `Member ${loan.member_id}`}
                      </Link>
                    </td>
                    <td>{formatDate(loan.loaned_on)}</td>
                    <td>{formatDate(loan.due_on)}</td>
                    <td>
                      <LoanStatus loan={loan} />
                    </td>
                    <td className="actions">
                      {loan.returned_on === null && (
                        <button
                          className="button"
                          type="button"
                          aria-label={`Return ${bookTitle(names, loan.book_id)}`}
                          onClick={() => {
                            setMessage(null)
                            setReturning(loan)
                          }}
                        >
                          Return
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {loans.data && !movingPage && (
        <Pagination
          label="loans"
          total={loans.data.total}
          limit={limit}
          offset={offset}
          onOffset={(next) => update({ offset: next })}
        />
      )}

      {returning && (
        <ConfirmDialog
          title="Return this book?"
          confirmLabel="Mark as returned"
          busy={busy}
          onConfirm={() => giveBack(returning)}
          onCancel={() => setReturning(null)}
        >
          <p>
            {bookTitle(names, returning.book_id)}, lent to{' '}
            {names.member(returning.member_id)?.name ?? `member ${returning.member_id}`}, is
            marked as returned today. This cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

function bookTitle(names: Names, id: number): string {
  const book = names.book(id)
  return book ? `“${book.title}”` : `Book ${id}`
}

function LoanStatus({ loan }: { loan: Loan }) {
  if (loan.returned_on) {
    return <span className="badge badge-ok">Returned {formatDate(loan.returned_on)}</span>
  }
  if (loan.overdue) return <span className="badge badge-danger">Overdue</span>
  return <span className="badge badge-warn">Out</span>
}
