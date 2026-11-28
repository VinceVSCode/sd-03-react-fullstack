import { expect, test } from 'vitest'
import type { Change } from '../api/adminClient.ts'
import { canRevert, changedFields, describeChange } from './describe.ts'

function change(fields: Partial<Change>): Change {
  return {
    id: 1,
    at: '2026-11-28T10:00:00.000Z',
    actor: { role: 'librarian', username: 'maria' },
    action: 'update',
    kind: 'book',
    itemId: 7,
    before: null,
    after: null,
    ...fields,
  }
}

const DUNE = { id: 7, isbn: '9780000000019', title: 'Dune', author: 'Frank Herbert', published_year: 1965, created_at: 'x' }

test('each kind of change gets a sentence', () => {
  expect(describeChange(change({ action: 'create', after: DUNE }))).toBe('Added the book “Dune”')
  expect(describeChange(change({ action: 'update', before: DUNE, after: { ...DUNE, title: 'Dune Messiah' } }))).toBe(
    'Edited the book “Dune Messiah”',
  )
  expect(describeChange(change({ action: 'delete', before: DUNE }))).toBe('Deleted the book “Dune”')
  expect(describeChange(change({ kind: 'member', action: 'create', after: { id: 2, name: 'Maria Demo' } }))).toBe(
    'Added the member Maria Demo',
  )
  const loan = { id: 4, book_id: 7, member_id: 2, loaned_on: '2026-11-28', due_on: '2026-12-12', returned_on: null }
  expect(describeChange(change({ kind: 'loan', action: 'create', after: loan }))).toMatch(
    /^Lent book 7 to member 2, due /,
  )
  expect(describeChange(change({ kind: 'loan', action: 'return', before: loan, after: { ...loan, returned_on: '2026-11-29' } }))).toBe(
    'Took back book 7 from member 2',
  )
  expect(describeChange(change({ kind: 'librarian', action: 'disable', after: { id: 3, username: 'nikos' } }))).toBe(
    'Disabled the librarian nikos',
  )
  expect(describeChange(change({ action: 'revert', revertOf: 5, before: DUNE, after: null }))).toBe(
    'Reverted change 5 (the book “Dune”)',
  )
})

test('an edit lists the values that changed, with readable names', () => {
  const edit = change({ before: DUNE, after: { ...DUNE, title: 'Dune Messiah', published_year: null } })
  expect(changedFields(edit)).toEqual([
    { field: 'title', before: 'Dune', after: 'Dune Messiah' },
    { field: 'year', before: '1965', after: '(empty)' },
  ])
  expect(changedFields(change({ action: 'create', after: DUNE }))).toEqual([])
})

test("only a librarian's change that is not reverted can be reverted", () => {
  expect(canRevert(change({}))).toBe(true)
  expect(canRevert(change({ reverted: { at: 'x', by: 2 } }))).toBe(false)
  expect(canRevert(change({ actor: { role: 'admin', username: 'admin' } }))).toBe(false)
  expect(canRevert(change({ kind: 'librarian' }))).toBe(false)
})
