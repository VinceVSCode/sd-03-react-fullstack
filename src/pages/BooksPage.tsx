/** The books: a paged list with search and an availability filter. */

import { useAuth } from '../auth/useAuth.ts'
import Pagination from '../components/Pagination.tsx'
import SearchForm from '../components/SearchForm.tsx'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { useListParams } from '../hooks/useListParams.ts'

type Availability = '' | 'available' | 'lent'

const AVAILABLE: Record<Availability, boolean | undefined> = {
  '': undefined,
  available: true,
  lent: false,
}

export default function BooksPage() {
  const { api } = useAuth()
  const { params, offset, limit, update } = useListParams()
  const q = params.get('q') ?? ''
  const show = (params.get('show') ?? '') as Availability
  const available = AVAILABLE[show] ?? undefined

  const books = useApiData(
    (signal) => api.books.list({ q, available, limit, offset }, signal),
    `${q}|${show}|${offset}`,
  )

  return (
    <>
      <div className="page-head">
        <h1>Books</h1>
      </div>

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

      {books.error && <ErrorNotice message={books.error} onRetry={books.reload} />}
      {books.loading && !books.data && <Loading what="books" />}

      {books.data &&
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {books.data && (
        <Pagination
          label="books"
          total={books.data.total}
          limit={limit}
          offset={offset}
          onOffset={(next) => update({ offset: next })}
        />
      )}
    </>
  )
}
