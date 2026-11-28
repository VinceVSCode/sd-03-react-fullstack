/**
 * Lend a book (/loans/new). ?book_id= or ?member_id= chooses one in advance, as the
 * Lend button on the book list and the Lend link on the member list do.
 */

import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { messageOf } from '../api/errors.ts'
import type { Book, Member } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import FormField from '../components/FormField.tsx'
import { flash } from '../components/flashState.ts'
import Picker from '../components/Picker.tsx'
import { ErrorNotice, Loading, NotFound } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import { idFrom } from '../api/ids.ts'
import { formatDate } from '../text/dates.ts'

const PICKER_SIZE = 5
export const DEFAULT_DAYS = 14

/** The day a loan of `days` days is due, as the API counts it (from today). */
function dueDate(days: number): string {
  const due = new Date()
  due.setDate(due.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`
}

export default function LendPage() {
  const { api } = useAuth()
  const [params] = useSearchParams()
  const bookParam = params.get('book_id')
  const memberParam = params.get('member_id')
  const bookId = idFrom(bookParam)
  const memberId = idFrom(memberParam)

  // Load the book and member chosen in advance, if any.
  const chosen = useApiData(
    async (signal) => ({
      book: bookId ? await api.books.get(bookId, signal) : null,
      member: memberId ? await api.members.get(memberId, signal) : null,
    }),
    `${bookId}|${memberId}`,
  )

  if ((bookParam !== null && bookId === null) || (memberParam !== null && memberId === null)) {
    return <NoChoice message="The book or member in this address does not exist." />
  }
  if (chosen.errorStatus === 404) return <NoChoice message={chosen.error ?? undefined} />
  if (chosen.error) {
    return (
      <>
        <h1>Lend a book</h1>
        <ErrorNotice message={chosen.error} onRetry={chosen.retryable ? chosen.reload : undefined} />
        <Link to="/loans/new">Start again</Link>
      </>
    )
  }
  if (!chosen.data) return <Loading what="the loan" />
  return <LendForm book={chosen.data.book} member={chosen.data.member} />
}

/** The book or member chosen in the address does not exist. */
function NoChoice({ message }: { message?: string }) {
  return (
    <>
      <NotFound
        title="Lend a book"
        message={message ?? 'The book or member in this address does not exist.'}
        backTo="/loans/new"
        backLabel="Start again"
      />{' '}
      <Link className="button" to="/loans">
        Back to the loans
      </Link>
    </>
  )
}

/** Whether the chosen book can be lent: green Available or orange Loaned. */
function bookTag(book: Book) {
  return book.available ? (
    <span className="badge badge-ok">Available</span>
  ) : (
    <span className="badge badge-warn">Loaned</span>
  )
}

/** Why a book on loan cannot be chosen, with a link to its loan. */
function bookNote(book: Book) {
  if (book.available) return null
  return (
    <p className="field-error">
      This book is on loan, so it cannot be lent. Choose another book, or{' '}
      <Link to={`/loans?book_id=${book.id}`}>see its loan</Link>.
    </p>
  )
}

function LendForm(props: { book: Book | null; member: Member | null }) {
  const { api } = useAuth()
  const navigate = useNavigate()
  const [book, setBook] = useState(props.book)
  const [member, setMember] = useState(props.member)
  const [days, setDays] = useState(String(DEFAULT_DAYS))
  const [errors, setErrors] = useState<{ book?: string; member?: string; days?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const dayCount = Number(days)
  const daysValid = /^\d{1,2}$/.test(days.trim()) && dayCount >= 1 && dayCount <= 60

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const found = {
      ...(book ? {} : { book: 'Choose the book.' }),
      ...(member ? {} : { member: 'Choose the member.' }),
      ...(daysValid ? {} : { days: 'Enter 1 to 60 days.' }),
    }
    setErrors(found)
    if (!book || !member || !daysValid) return

    setBusy(true)
    try {
      const loan = await api.loans.create({ book_id: book.id, member_id: member.id, days: dayCount })
      navigate(
        '/loans',
        flash(`Lent “${book.title}” to ${member.name}, due ${formatDate(loan.due_on)}.`),
      )
    } catch (reason) {
      setFormError(messageOf(reason))
      setBusy(false)
    }
  }

  return (
    <>
      <h1>Lend a book</h1>
      <form className="card form form-wide" onSubmit={submit} noValidate aria-label="Lend a book">
        {formError && (
          <p className="notice notice-error" role="alert">
            {formError}
          </p>
        )}

        <Picker<Book>
          legend="Book"
          searchLabel="Search available books"
          search={(q, signal) => api.books.list({ q, available: true, limit: PICKER_SIZE }, signal)}
          describe={(b) => ({ name: b.title, detail: `${b.author} · ISBN ${b.isbn}` })}
          tag={bookTag}
          note={bookNote}
          selected={book}
          onSelect={setBook}
          emptyText="No available books match."
          error={errors.book}
        />

        <Picker<Member>
          legend="Member"
          searchLabel="Search members by name or email"
          search={(q, signal) => api.members.list({ q, limit: PICKER_SIZE }, signal)}
          describe={(m) => ({ name: m.name, detail: m.email })}
          selected={member}
          onSelect={setMember}
          emptyText="No members match."
          error={errors.member}
        />

        <FormField
          label="Loan length in days"
          hint={daysValid ? `Due on ${formatDate(dueDate(dayCount))}.` : '1 to 60 days.'}
          name="days"
          inputMode="numeric"
          value={days}
          onChange={(event) => setDays(event.target.value)}
          error={errors.days}
        />

        <div className="form-actions">
          <button
            className="button button-primary"
            type="submit"
            disabled={busy || book?.available === false}
          >
            {busy ? 'Lending…' : 'Lend book'}
          </button>
          <Link className="button" to="/loans">
            Cancel
          </Link>
        </div>
      </form>
    </>
  )
}
