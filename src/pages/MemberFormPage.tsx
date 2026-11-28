/** Add a member (/members/new) or edit one (/members/:id/edit). */

import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, messageOf, type FieldErrors } from '../api/errors.ts'
import type { Member } from '../api/types.ts'
import { useAuth } from '../auth/useAuth.ts'
import FormField from '../components/FormField.tsx'
import { flash } from '../components/flashState.ts'
import { ErrorNotice, Loading, NotFound } from '../components/Status.tsx'
import {
  checkMember,
  EMPTY_MEMBER,
  memberChanges,
  memberInput,
  memberValuesOf,
  type MemberFormValues,
} from '../forms/memberForm.ts'
import { useApiData } from '../hooks/useApiData.ts'
import { idFrom } from '../api/ids.ts'

export default function MemberFormPage() {
  const { id } = useParams()
  if (id === undefined) return <MemberForm member={null} />
  const memberId = idFrom(id)
  return memberId === null ? <NoMember /> : <EditMember id={memberId} />
}

/** The address names no member that exists. */
function NoMember({ message = 'There is no member at this address.' }: { message?: string }) {
  return (
    <NotFound
      title="Member not found"
      message={message}
      backTo="/members"
      backLabel="Back to the members"
    />
  )
}

function EditMember({ id }: { id: number }) {
  const { api } = useAuth()
  const member = useApiData((signal) => api.members.get(id, signal), String(id))

  if (member.errorStatus === 404) return <NoMember message={member.error ?? undefined} />
  if (member.error) {
    return (
      <>
        <h1>Edit member</h1>
        <ErrorNotice message={member.error} onRetry={member.retryable ? member.reload : undefined} />
        <Link to="/members">Back to the members</Link>
      </>
    )
  }
  if (!member.data) return <Loading what="the member" />
  return <MemberForm key={member.data.id} member={member.data} />
}

function MemberForm({ member }: { member: Member | null }) {
  const { api } = useAuth()
  const navigate = useNavigate()
  const [values, setValues] = useState<MemberFormValues>(
    member ? memberValuesOf(member) : EMPTY_MEMBER,
  )
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (field: keyof MemberFormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const found = checkMember(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setBusy(true)
    try {
      if (member) {
        const changes = memberChanges(member, values)
        const saved =
          Object.keys(changes).length > 0 ? await api.members.update(member.id, changes) : member
        navigate('/members', flash(`Saved ${saved.name}.`))
      } else {
        const saved = await api.members.create(memberInput(values))
        navigate('/members', flash(`Added ${saved.name}.`))
      }
    } catch (reason) {
      if (reason instanceof ApiError) setErrors(reason.fields)
      setFormError(messageOf(reason))
      setBusy(false)
    }
  }

  const title = member ? 'Edit member' : 'Add a member'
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
          label="Name"
          name="name"
          value={values.name}
          onChange={set('name')}
          error={errors.name}
          maxLength={200}
          autoComplete="off"
        />
        <FormField
          label="Email"
          hint="Each member has their own email address."
          name="email"
          type="email"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
          autoComplete="off"
        />
        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : member ? 'Save changes' : 'Add member'}
          </button>
          <Link className="button" to="/members">
            Cancel
          </Link>
        </div>
      </form>
    </>
  )
}
