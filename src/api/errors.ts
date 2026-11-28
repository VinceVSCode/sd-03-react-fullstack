/** Errors from the API, turned into messages a librarian can read. */

/** One problem with one field, from a 422 answer. */
export type FieldErrors = Record<string, string>

export class ApiError extends Error {
  /** The HTTP status, or 0 when the API could not be reached. */
  readonly status: number
  /** For 422 answers: a message for each field that was not valid. */
  readonly fields: FieldErrors

  constructor(status: number, message: string, fields: FieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

export const NETWORK_ERROR_MESSAGE =
  'Cannot reach the library API. Check that it is running, then try again.'

interface ValidationIssue {
  loc?: unknown[]
  msg?: string
}

/** Pydantic starts custom messages with "Value error, ". The librarian does not need that. */
function cleanMessage(message: string): string {
  return message.replace(/^Value error, /, '')
}

/** FastAPI's 422 answer lists each issue with its location, such as ["body", "isbn"]. */
function fieldErrorsFrom(issues: ValidationIssue[]): FieldErrors {
  const fields: FieldErrors = {}
  for (const issue of issues) {
    const name = issue.loc?.at(-1)
    if (typeof name === 'string' && typeof issue.msg === 'string' && !(name in fields)) {
      fields[name] = cleanMessage(issue.msg)
    }
  }
  return fields
}

/** Build an ApiError from an answer that is not 2xx. `body` is the parsed JSON, if any. */
export function errorFromAnswer(status: number, body: unknown): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') {
    // The admin service sends its field messages as { detail, fields: { name: message } }.
    const fields = (body as { fields?: unknown }).fields
    const named =
      fields && typeof fields === 'object'
        ? Object.fromEntries(
            Object.entries(fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
          )
        : {}
    return new ApiError(status, detail, named)
  }
  if (status === 422 && Array.isArray(detail)) {
    const fields = fieldErrorsFrom(detail as ValidationIssue[])
    const names = Object.keys(fields)
    const message =
      names.length > 0 ? `Please correct: ${names.join(', ')}.` : 'Some values are not valid.'
    return new ApiError(status, message, fields)
  }
  if (status >= 500) {
    return new ApiError(status, `The library API had a problem (error ${status}). Try again.`)
  }
  return new ApiError(status, `The library API answered with error ${status}.`)
}

/** A message for anything thrown while calling the API. */
export function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Something went wrong. Try again.'
}
