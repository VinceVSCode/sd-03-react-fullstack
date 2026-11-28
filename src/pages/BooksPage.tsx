/** The books: a paged list with search and an availability filter, and delete. */

import { useState } from 'react'
import { Link } from 'react-router'
import { messageOf } from '../api/errors.ts'
import type { Book } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import Flash from '../components/Flash.tsx'
import Pagination from '../components/Pagination.tsx'
import SearchForm from '../components/SearchForm.tsx'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { searchText, useListParams, usePageInRange } from '../hooks/useListParams.ts'

type Availability = '' | 'available' | 'lent'

const AVAILABLE: Record<Availability, boolean | undefined> = {
  '': undefined,
  available: true,
  lent: false,
}

export default function BooksPage() {
  const { api } = useAuth()
  const { params, offset, limit, update } = useListParams()
  const q = searchText(params)
  const show = (params.get('show') ?? '') as Availability
  const available = AVAILABLE[show] ?? undefined

  const books = useApiData(
    (signal) => api.books.list({ q, available, limit, offset }, signal),
    `${q}|${show}|${offset}`,
  )
  const movingPage = usePageInRange(books.data, offset, update)

  const [deleting, setDeleting] = useState<Book | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function deleteBook(book: Book) {
    setBusy(true)
    try {
      await api.books.remove(book.id)
      setMessage({ ok: true, text: `Deleted “${book.title}”.` })
      books.reload()
    } catch (reason) {
      setMessage({ ok: false, text: messageOf(reason) })
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Books</h1>
        <Link className="button button-primary" to="/books/new">
          Add a book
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
        <SearchForm
          key={q}
          value={q}
          label="Search books by title or author"
          placeholder="Title or author"
          onSearch={(text) => update({ q: text })}
        />
        <label className="inline-field">
          <span>Show</span>
          <select value={show} onChange={(event) => update({ show: event.target.value })}>
            <option value="">All books</option>
            <option value="available">Available</option>
            <option value="lent">On loan</option>
          </select>
        </label>
      </div>

      {books.error && <ErrorNotice message={books.error} onRetry={books.retryable ? books.reload : undefined} />}
      {((books.loading && !books.data) || movingPage) && <Loading what="books" />}

      {books.data && !movingPage &&
        (books.data.items.length === 0 ? (
          <Empty>{q || show ? 'No books match.' : 'There are no books yet.'}</Empty>
        ) : (
          <div className="table-wrap" aria-busy={books.loading}>
            <table>
              <caption className="visually-hidden">Books</caption>
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Author</th>
                  <th scope="col">Year</th>
                  <th scope="col">ISBN</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {books.data.items.map((book) => (
                  <tr key={book.id}>
                    <td>{book.title}</td>
                    <td>{book.author}</td>
                    <td>{book.published_year ?? '—'}</td>
                    <td className="mono">{book.isbn}</td>
                    <td>
                      <span className={book.available ? 'badge badge-ok' : 'badge badge-warn'}>
                        {book.available ? 'Available' : 'On loan'}
                      </span>
                    </td>
                    <td className="actions">
                      {book.available ? (
                        <Link
                          className="button"
                          to={`/loans/new?book_id=${book.id}`}
                          aria-label={`Lend ${book.title}`}
                        >
                          Lend
                        </Link>
                      ) : (
                        <Link
                          className="button"
                          to={`/loans?book_id=${book.id}`}
                          aria-label={`Loan of ${book.title}`}
                        >
                          Loan
                        </Link>
                      )}
                      <Link
                        className="button"
                        to={`/books/${book.id}/edit`}
                        aria-label={`Edit ${book.title}`}
                      >
                        Edit
                      </Link>
                      <button
                        className="button button-danger"
                        type="button"
                        aria-label={`Delete ${book.title}`}
                        onClick={() => {
                          setMessage(null)
                          setDeleting(book)
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {books.data && !movingPage && (
        <Pagination
          label="books"
          total={books.data.total}
          limit={limit}
          offset={offset}
          onOffset={(next) => update({ offset: next })}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this book?"
          confirmLabel="Delete book"
          busy={busy}
          onConfirm={() => deleteBook(deleting)}
          onCancel={() => setDeleting(null)}
        >
          <p>
            “{deleting.title}” by {deleting.author} will be removed from the catalogue. A book
            that has ever been lent cannot be deleted.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
