/** Add a book (/books/new) or edit one (/books/:id/edit). */

import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, messageOf, type FieldErrors } from '../api/errors.ts'
import type { Book } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import FormField from '../components/FormField.tsx'
import { flash } from '../components/flashState.ts'
import { ErrorNotice, Loading, NotFound } from '../components/Status.tsx'
import {
  changesFrom,
  checkBook,
  EMPTY_BOOK,
  toInput,
  valuesOf,
  type BookFormValues,
} from '../forms/bookForm.ts'
import { useApiData } from '../hooks/useApiData.ts'
import { idFrom } from '../api/ids.ts'

export default function BookFormPage() {
  const { id } = useParams()
  if (id === undefined) return <BookForm book={null} />
  const bookId = idFrom(id)
  return bookId === null ? <NoBook /> : <EditBook id={bookId} />
}

/** The address names no book that exists. */
function NoBook({ message = 'There is no book at this address.' }: { message?: string }) {
  return (
    <NotFound
      title="Book not found"
      message={message}
      backTo="/books"
      backLabel="Back to the books"
    />
  )
}

function EditBook({ id }: { id: number }) {
  const { api } = useAuth()
  const book = useApiData((signal) => api.books.get(id, signal), String(id))

  if (book.errorStatus === 404) return <NoBook message={book.error ?? undefined} />
  if (book.error) {
    return (
      <>
        <h1>Edit book</h1>
        <ErrorNotice message={book.error} onRetry={book.retryable ? book.reload : undefined} />
        <Link to="/books">Back to the books</Link>
      </>
    )
  }
  if (!book.data) return <Loading what="the book" />
  return <BookForm key={book.data.id} book={book.data} />
}

function BookForm({ book }: { book: Book | null }) {
  const { api } = useAuth()
  const navigate = useNavigate()
  const [values, setValues] = useState<BookFormValues>(book ? valuesOf(book) : EMPTY_BOOK)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (field: keyof BookFormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const found = checkBook(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setBusy(true)
    try {
      if (book) {
        const changes = changesFrom(book, values)
        const saved =
          Object.keys(changes).length > 0 ? await api.books.update(book.id, changes) : book
        navigate('/books', flash(`Saved “${saved.title}”.`))
      } else {
        const saved = await api.books.create(toInput(values))
        navigate('/books', flash(`Added “${saved.title}”.`))
      }
    } catch (reason) {
      if (reason instanceof ApiError) setErrors(reason.fields)
      setFormError(messageOf(reason))
      setBusy(false)
    }
  }

  const title = book ? 'Edit book' : 'Add a book'
  return (
    <>
      <h1>{title}</h1>
      <form className="card form" onSubmit={submit} noValidate aria-label={title}>
        {formError && (
          <p className="notice notice-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          label="ISBN"
          hint="10 or 13 digits; hyphens and spaces are fine."
          name="isbn"
          value={values.isbn}
          onChange={set('isbn')}
          error={errors.isbn}
          inputMode="numeric"
          autoComplete="off"
        />
        <FormField
          label="Title"
          name="title"
          value={values.title}
          onChange={set('title')}
          error={errors.title}
          maxLength={200}
        />
        <FormField
          label="Author"
          name="author"
          value={values.author}
          onChange={set('author')}
          error={errors.author}
          maxLength={200}
        />
        <FormField
          label="Year published"
          hint="Optional."
          name="published_year"
          value={values.published_year}
          onChange={set('published_year')}
          error={errors.published_year}
          inputMode="numeric"
        />
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : book ? 'Save changes' : 'Add book'}
          </button>
          <Link className="button" to="/books">
            Cancel
          </Link>
        </div>
      </form>
    </>
  )
}
