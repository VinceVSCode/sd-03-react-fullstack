/** The members: a paged list with search, and delete. */

import { useState } from 'react'
import { Link } from 'react-router'
import { messageOf } from '../api/errors.ts'
import type { Member } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import Flash from '../components/Flash.tsx'
import Pagination from '../components/Pagination.tsx'
import SearchForm from '../components/SearchForm.tsx'
import { Empty, ErrorNotice, Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { searchText, useListParams, usePageInRange } from '../hooks/useListParams.ts'
import { formatDate } from '../text/dates.ts'

export default function MembersPage() {
  const { api } = useAuth()
  const { params, offset, limit, update } = useListParams()
  const q = searchText(params)

  const members = useApiData(
    (signal) => api.members.list({ q, limit, offset }, signal),
    `${q}|${offset}`,
  )
  const movingPage = usePageInRange(members.data, offset, update)

  const [deleting, setDeleting] = useState<Member | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function deleteMember(member: Member) {
    setBusy(true)
    try {
      await api.members.remove(member.id)
      setMessage({ ok: true, text: `Deleted ${member.name}.` })
      members.reload()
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
        <h1>Members</h1>
        <Link className="button button-primary" to="/members/new">
          Add a member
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
          label="Search members by name or email"
          placeholder="Name or email"
          onSearch={(text) => update({ q: text })}
        />
      </div>

      {members.error && <ErrorNotice message={members.error} onRetry={members.retryable ? members.reload : undefined} />}
      {((members.loading && !members.data) || movingPage) && <Loading what="members" />}

      {members.data && !movingPage &&
        (members.data.items.length === 0 ? (
          <Empty>{q ? 'No members match.' : 'There are no members yet.'}</Empty>
        ) : (
          <div className="table-wrap" aria-busy={members.loading}>
            <table>
              <caption className="visually-hidden">Members</caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Joined</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {members.data.items.map((member) => (
                  <tr key={member.id}>
                    <td>{member.name}</td>
                    <td>{member.email}</td>
                    <td>{formatDate(member.joined_on)}</td>
                    <td className="actions">
                      <Link
                        className="button"
                        to={`/loans/new?member_id=${member.id}`}
                        aria-label={`Lend a book to ${member.name}`}
                      >
                        Lend
                      </Link>
                      <Link
                        className="button"
                        to={`/loans?member_id=${member.id}&show=all`}
                        aria-label={`Loans of ${member.name}`}
                      >
                        Loans
                      </Link>
                      <Link
                        className="button"
                        to={`/members/${member.id}/edit`}
                        aria-label={`Edit ${member.name}`}
                      >
                        Edit
                      </Link>
                      <button
                        className="button button-danger"
                        type="button"
                        aria-label={`Delete ${member.name}`}
                        onClick={() => {
                          setMessage(null)
                          setDeleting(member)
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

      {members.data && !movingPage && (
        <Pagination
          label="members"
          total={members.data.total}
          limit={limit}
          offset={offset}
          onOffset={(next) => update({ offset: next })}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this member?"
          confirmLabel="Delete member"
          busy={busy}
          onConfirm={() => deleteMember(deleting)}
          onCancel={() => setDeleting(null)}
        >
          <p>
            {deleting.name} ({deleting.email}) will be removed. A member who has ever borrowed a
            book cannot be deleted.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
