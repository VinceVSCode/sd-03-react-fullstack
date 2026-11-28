/**
 * The history of changes, newest first: what each librarian added, edited, deleted,
 * lent or took back, and what the admin did. A librarian's change can be reverted.
 */

import { useState } from 'react'
import type { Change } from '../api/adminClient.ts'
import { messageOf } from '../api/errors.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import Pagination from '../components/Pagination.tsx'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { useListParams, usePageInRange } from '../hooks/useListParams.ts'
import { canRevert, changedFields, describeChange } from './describe.ts'
import { useAdmin } from './useAdmin.ts'

const WHEN = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function ChangesPage() {
  const { api } = useAdmin()
  const { params, offset, limit, update } = useListParams()
  const username = params.get('username') ?? ''

  const changes = useApiData(
    (signal) => api.changes.list({ username: username || undefined, limit, offset }, signal),
    `${username}|${offset}`,
  )
  const movingPage = usePageInRange(changes.data, offset, update)
  const librarians = useApiData((signal) => api.librarians.list(signal), 'librarians')

  // The filter lists every librarian, and keeps a name from the address that is no longer
  // one (a deleted librarian's changes stay in the history).
  const names = [...new Set([...(librarians.data?.items.map((l) => l.username) ?? []), username])]
    .filter(Boolean)
    .sort()

  const [reverting, setReverting] = useState<Change | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function revert(change: Change) {
    setBusy(true)
    try {
      await api.changes.revert(change.id)
      setMessage({ ok: true, text: `Reverted change ${change.id}: ${describeChange(change)}.` })
      changes.reload()
    } catch (reason) {
      setMessage({ ok: false, text: messageOf(reason) })
    } finally {
      setBusy(false)
      setReverting(null)
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Changes</h1>
      </div>

      <div className="toolbar">
        <label className="inline-field">
          <span>Who</span>
          <select value={username} onChange={(event) => update({ username: event.target.value })}>
            <option value="">Everyone</option>
            {names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {message && (
        <p className={message.ok ? 'notice notice-ok' : 'notice notice-error'} role="status">
          {message.text}
        </p>
      )}
      {changes.error && (
        <ErrorNotice message={changes.error} onRetry={changes.retryable ? changes.reload : undefined} />
      )}
      {((changes.loading && !changes.data) || movingPage) && <Loading what="the changes" />}

      {changes.data && !movingPage &&
        (changes.data.items.length === 0 ? (
          <Empty>{username ? `No changes by ${username}.` : 'No changes yet.'}</Empty>
        ) : (
          <div className="table-wrap" aria-busy={changes.loading}>
            <table>
              <caption className="visually-hidden">Changes</caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">What</th>
                  <th scope="col">
                    <span className="visually-hidden">Status and actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {changes.data.items.map((change) => (
                  <tr key={change.id}>
                    <td>{change.id}</td>
                    <td>{WHEN.format(new Date(change.at))}</td>
                    <td>
                      {change.actor.username}
                      {change.actor.role === 'admin' && (
                        <>
                          {' '}
                          <span className="badge badge-admin">Admin</span>
                        </>
                      )}
                    </td>
                    <td>
                      {describeChange(change)}
                      <FieldList change={change} />
                    </td>
                    <td className="actions">
                      {change.reverted && (
                        <span className="badge badge-muted">Reverted by {change.reverted.by}</span>
                      )}
                      {canRevert(change) && (
                        <button
                          className="button"
                          type="button"
                          disabled={busy}
                          onClick={() => setReverting(change)}
                          aria-label={`Revert change ${change.id}`}
                        >
                          Revert
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {changes.data && !movingPage && (
        <Pagination
          label="changes"
          total={changes.data.total}
          limit={limit}
          offset={offset}
          onOffset={(next) => update({ offset: next })}
        />
      )}

      {reverting && (
        <ConfirmDialog
          title="Revert this change?"
          confirmLabel="Revert change"
          busy={busy}
          onConfirm={() => revert(reverting)}
          onCancel={() => setReverting(null)}
        >
          <p>
            {describeChange(reverting)} ({reverting.actor.username}). The item goes back to how it
            was before this change. If it changed again since, the revert is refused.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

/** The values an edit changed, as "title: Dune → Dune Messiah". */
function FieldList({ change }: { change: Change }) {
  const fields = changedFields(change)
  if (fields.length === 0) return null
  return (
    <ul className="field-changes">
      {fields.map(({ field, before, after }) => (
        <li key={field}>
          {field}: {before} → {after}
        </li>
      ))}
    </ul>
  )
}
