/** Create a librarian: a username and a password they will sign in with. */

import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError, messageOf, type FieldErrors } from '../api/errors.ts'
import FormField from '../components/FormField.tsx'
import { flash } from '../components/flashState.ts'
import { checkLibrarian, EMPTY_LIBRARIAN, MIN_PASSWORD, type LibrarianFormValues } from './librarianForm.ts'
import { useAdmin } from './useAdmin.ts'

export default function NewLibrarianPage() {
  const { api } = useAdmin()
  const navigate = useNavigate()
  const [values, setValues] = useState<LibrarianFormValues>(EMPTY_LIBRARIAN)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (field: keyof LibrarianFormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const found = checkLibrarian(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setBusy(true)
    try {
      const created = await api.librarians.create(values.username.trim(), values.password)
      navigate('/admin/librarians', flash(`Created the librarian ${created.username}.`))
    } catch (reason) {
      if (reason instanceof ApiError) setErrors(reason.fields)
      setFormError(messageOf(reason))
      setBusy(false)
    }
  }

  return (
    <>
      <h1>Create a librarian</h1>
      <form className="card form" onSubmit={submit} noValidate aria-label="Create a librarian">
        {formError && (
          <p className="notice notice-error" role="alert">
            {formError}
          </p>
        )}
        <FormField
          label="Username"
          hint="3 to 50 characters: letters, digits, dots, dashes or underscores."
          name="username"
          value={values.username}
          onChange={set('username')}
          error={errors.username}
          maxLength={50}
          autoComplete="off"
        />
        <FormField
          label="Password"
          hint={`At least ${MIN_PASSWORD} characters. Give it to the librarian in person.`}
          name="password"
          type="password"
          value={values.password}
          onChange={set('password')}
          error={errors.password}
          autoComplete="new-password"
        />
        <FormField
          label="Repeat the password"
          name="repeat"
          type="password"
          value={values.repeat}
          onChange={set('repeat')}
          error={errors.repeat}
          autoComplete="new-password"
        />
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create librarian'}
          </button>
          <Link className="button" to="/admin/librarians">
            Cancel
          </Link>
        </div>
      </form>
    </>
  )
}
