/** The book form's values, its checks, and what is sent to the API. */

import type { FieldErrors } from '../api/errors.ts'
import type { Book, BookInput } from '../api/types.ts'

/** What the inputs hold: always text. */
export interface BookFormValues {
  isbn: string
  title: string
  author: string
  published_year: string
}

export const EMPTY_BOOK: BookFormValues = { isbn: '', title: '', author: '', published_year: '' }

export function valuesOf(book: Book): BookFormValues {
  return {
    isbn: book.isbn,
    title: book.title,
    author: book.author,
    published_year: book.published_year === null ? '' : String(book.published_year),
  }
}

/**
 * The checks that can be made without the API. The API checks again, and also checks
 * what only it can: the ISBN check digit, and that the ISBN is not taken.
 */
export function checkBook(values: BookFormValues): FieldErrors {
  const errors: FieldErrors = {}
  if (!values.isbn.trim()) errors.isbn = 'Enter the ISBN.'
  if (!values.title.trim()) errors.title = 'Enter the title.'
  else if (values.title.trim().length > 200) errors.title = 'Use at most 200 characters.'
  if (!values.author.trim()) errors.author = 'Enter the author.'
  else if (values.author.trim().length > 200) errors.author = 'Use at most 200 characters.'
  const year = values.published_year.trim()
  if (year && !(/^\d{1,4}$/.test(year) && Number(year) >= 1450 && Number(year) <= 2100)) {
    errors.published_year = 'Enter a year from 1450 to 2100, or leave it empty.'
  }
  return errors
}

export function toInput(values: BookFormValues): BookInput {
  const year = values.published_year.trim()
  return {
    isbn: values.isbn.trim(),
    title: values.title.trim(),
    author: values.author.trim(),
    published_year: year ? Number(year) : null,
  }
}

/** Only the fields that changed, for a PATCH. */
export function changesFrom(before: Book, values: BookFormValues): Partial<BookInput> {
  const after = toInput(values)
  const changes: Partial<BookInput> = {}
  if (after.isbn !== before.isbn) changes.isbn = after.isbn
  if (after.title !== before.title) changes.title = after.title
  if (after.author !== before.author) changes.author = after.author
  if (after.published_year !== before.published_year) changes.published_year = after.published_year
  return changes
}
