/**
 * The librarians: who can sign in, and whether they are disabled. The admin creates,
 * disables, enables and deletes them here.
 */

import { useState } from 'react'
import { Link } from 'react-router'
import type { Librarian } from '../api/adminClient.ts'
import { messageOf } from '../api/errors.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import Flash from '../components/Flash.tsx'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { formatDate } from '../text/dates.ts'
import { useAdmin } from './useAdmin.ts'

export default function LibrariansPage() {
  const { api } = useAdmin()
  const librarians = useApiData((signal) => api.librarians.list(signal), 'librarians')

  const [deleting, setDeleting] = useState<Librarian | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  /** Run one action, then show its message and load the list again. */
  async function act(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await action()
      setMessage({ ok: true, text: done })
      librarians.reload()
    } catch (reason) {
      setMessage({ ok: false, text: messageOf(reason) })
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  const setDisabled = (librarian: Librarian, disabled: boolean) =>
    act(
      () => api.librarians.setDisabled(librarian.id, disabled),
      disabled
        ? `Disabled ${librarian.username}. They cannot sign in until enabled again.`
        : `Enabled ${librarian.username}. They can sign in again.`,
    )

  return (
    <>
      <div className="page-head">
        <h1>Librarians</h1>
        <Link className="button button-primary" to="/admin/librarians/new">
          Create librarian
        </Link>
      </div>

      <Flash />
      {message && (
        <p className={message.ok ? 'notice notice-ok' : 'notice notice-error'} role="status">
          {message.text}
        </p>
      )}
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
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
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
                    <td className="actions">
                      <button
                        className="button"
                        type="button"
                        disabled={busy}
                        onClick={() => setDisabled(librarian, !librarian.disabled)}
                        aria-label={`${librarian.disabled ? 'Enable' : 'Disable'} ${librarian.username}`}
                      >
                        {librarian.disabled ? 'Enable' : 'Disable'}
                      </button>
                      <button
                        className="button button-danger"
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleting(librarian)}
                        aria-label={`Delete ${librarian.username}`}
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

      {deleting && (
        <ConfirmDialog
          title="Delete this librarian?"
          confirmLabel="Delete librarian"
          busy={busy}
          onConfirm={() =>
            act(() => api.librarians.remove(deleting.id), `Deleted ${deleting.username}.`)
          }
          onCancel={() => setDeleting(null)}
        >
          <p>
            {deleting.username} will no longer be able to sign in, and is signed out at their next
            action. Their past changes stay in the history.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
