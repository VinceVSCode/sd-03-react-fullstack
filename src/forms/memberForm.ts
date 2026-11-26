/** The member form's values, its checks, and what is sent to the API. */

import type { FieldErrors } from '../api/errors.ts'
import type { Member, MemberInput } from '../api/types.ts'

export type MemberFormValues = MemberInput

export const EMPTY_MEMBER: MemberFormValues = { name: '', email: '' }

export function memberValuesOf(member: Member): MemberFormValues {
  return { name: member.name, email: member.email }
}

/** A simple shape check; the API checks the email properly. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function checkMember(values: MemberFormValues): FieldErrors {
  const errors: FieldErrors = {}
  const name = values.name.trim()
  const email = values.email.trim()
  if (!name) errors.name = 'Enter the name.'
  else if (name.length > 200) errors.name = 'Use at most 200 characters.'
  if (!email) errors.email = 'Enter the email address.'
  else if (!EMAIL_SHAPE.test(email)) errors.email = 'Enter an email address such as name@example.com.'
  return errors
}

export function memberInput(values: MemberFormValues): MemberInput {
  return { name: values.name.trim(), email: values.email.trim() }
}

/** Only the fields that changed, for a PATCH. The API stores emails in lower case. */
export function memberChanges(before: Member, values: MemberFormValues): Partial<MemberInput> {
  const after = memberInput(values)
  const changes: Partial<MemberInput> = {}
  if (after.name !== before.name) changes.name = after.name
  if (after.email.toLowerCase() !== before.email) changes.email = after.email
  return changes
}
