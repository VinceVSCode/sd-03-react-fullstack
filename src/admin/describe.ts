/** Changes from the history, described in words for the admin. */

import type { Change, Row } from '../api/adminClient.ts'
import { formatDate } from '../text/dates.ts'

const LABELS: Record<string, string> = {
  isbn: 'ISBN',
  title: 'title',
  author: 'author',
  published_year: 'year',
  name: 'name',
  email: 'email',
  book_id: 'book',
  member_id: 'member',
  loaned_on: 'lent on',
  due_on: 'due on',
  returned_on: 'returned on',
}

/** Columns that never change through the app, so they are not listed. */
const SKIPPED = new Set(['id', 'created_at', 'joined_on'])

function text(row: Row | null, column: string): string {
  const value = row?.[column]
  return value === null || value === undefined ? '' : String(value)
}

/** The item a change is about, such as the book “Dune” or the member Maria Demo. */
function itemOf(change: Change): string {
  const row = change.after ?? change.before
  switch (change.kind) {
    case 'book':
      return `the book “${text(row, 'title')}”`
    case 'member':
      return `the member ${text(row, 'name')}`
    case 'loan':
      return `loan ${change.itemId} (book ${text(row, 'book_id')} to member ${text(row, 'member_id')})`
    case 'librarian':
      return `the librarian ${text(row, 'username')}`
  }
}

/** One sentence: "Edited the book “Dune”", "Lent book 3 to member 2, due 12 Dec 2026". */
export function describeChange(change: Change): string {
  if (change.action === 'revert') return `Reverted change ${change.revertOf ?? ''} (${itemOf(change)})`
  if (change.kind === 'loan' && change.action === 'create') {
    const due = text(change.after, 'due_on')
    return `Lent book ${text(change.after, 'book_id')} to member ${text(change.after, 'member_id')}${due ? `, due ${formatDate(due)}` : ''}`
  }
  if (change.kind === 'loan' && change.action === 'return') {
    return `Took back book ${text(change.before, 'book_id')} from member ${text(change.before, 'member_id')}`
  }
  const verbs: Record<Change['action'], string> = {
    create: change.kind === 'librarian' ? 'Created' : 'Added',
    update: 'Edited',
    delete: 'Deleted',
    return: 'Returned',
    disable: 'Disabled',
    enable: 'Enabled',
    revert: 'Reverted',
  }
  return `${verbs[change.action]} ${itemOf(change)}`
}

export interface FieldChange {
  field: string
  before: string
  after: string
}

/** For an edit (or a revert, or a return): each value that changed, before and after. */
export function changedFields(change: Change): FieldChange[] {
  if (!change.before || !change.after || change.kind === 'librarian') return []
  const before = change.before
  const after = change.after
  return Object.keys({ ...before, ...after })
    .filter((column) => !SKIPPED.has(column) && text(before, column) !== text(after, column))
    .map((column) => ({
      field: LABELS[column] ?? column,
      before: text(before, column) || '(empty)',
      after: text(after, column) || '(empty)',
    }))
}

/** Whether the admin may try to revert this change. */
export function canRevert(change: Change): boolean {
  return change.actor.role === 'librarian' && change.kind !== 'librarian' && !change.reverted
}
