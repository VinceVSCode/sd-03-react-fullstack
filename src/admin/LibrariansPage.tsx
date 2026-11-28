/** The librarians: who can sign in, and whether they are disabled. */

import { useAdmin } from './useAdmin.ts'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { formatDate } from '../text/dates.ts'

export default function LibrariansPage() {
  const { api } = useAdmin()
  const librarians = useApiData((signal) => api.librarians.list(signal), 'librarians')

  return (
    <>
      <div className="page-head">
        <h1>Librarians</h1>
      </div>

      {librarians.error && (
        <ErrorNotice
          message={librarians.error}
          onRetry={librarians.retryable ? librarians.reload : undefined}
        />
      )}
      {librarians.loading && !librarians.data && <Loading what="librarians" />}

      {librarians.data &&
        (librarians.data.items.length === 0 ? (
          <Empty>There are no librarians yet.</Empty>
        ) : (
          <div className="table-wrap" aria-busy={librarians.loading}>
            <table>
              <caption className="visually-hidden">Librarians</caption>
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Added</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {librarians.data.items.map((librarian) => (
                  <tr key={librarian.id}>
                    <td>{librarian.username}</td>
                    <td>{formatDate(librarian.created_at.slice(0, 10))}</td>
                    <td>
                      {librarian.disabled ? (
                        <span className="badge badge-warn">Disabled</span>
                      ) : (
                        <span className="badge badge-ok">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </>
  )
}
