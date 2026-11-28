/** The new-librarian form: its values and the checks made before sending. */

export interface LibrarianFormValues {
  username: string
  password: string
  repeat: string
}

export const EMPTY_LIBRARIAN: LibrarianFormValues = { username: '', password: '', repeat: '' }

/** The admin service's rules (admin/src/admin.ts), checked here first. */
export const USERNAME_RULE = /^[A-Za-z0-9._-]{3,50}$/
export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 128

export function checkLibrarian(values: LibrarianFormValues): Partial<Record<keyof LibrarianFormValues, string>> {
  const errors: Partial<Record<keyof LibrarianFormValues, string>> = {}
  if (!USERNAME_RULE.test(values.username.trim())) {
    errors.username = '3 to 50 characters: letters, digits, dots, dashes or underscores.'
  }
  if (values.password.length < MIN_PASSWORD || values.password.length > MAX_PASSWORD) {
    errors.password = `${MIN_PASSWORD} to ${MAX_PASSWORD} characters.`
  } else if (values.repeat !== values.password) {
    errors.repeat = 'The two passwords are not the same.'
  }
  return errors
}
