import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { AdminStore, type NewChange } from './store.ts'

const EDIT: NewChange = {
  actor: { role: 'librarian', username: 'librarian' },
  action: 'update',
  kind: 'book',
  itemId: 1,
  before: { id: 1, title: 'Dune' },
  after: { id: 1, title: 'Dune Messiah' },
}

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'admin-store-')), 'data', 'admin.json')
}

test('changes get an id and a time, and are listed newest first', () => {
  const store = new AdminStore(null, () => new Date('2026-11-28T10:00:00Z'))
  const first = store.add(EDIT)
  const second = store.add({ ...EDIT, itemId: 2 })
  expect(first).toMatchObject({ id: 1, at: '2026-11-28T10:00:00.000Z' })
  expect(store.list({ limit: 10, offset: 0 })).toEqual({ items: [second, first], total: 2 })
  expect(store.list({ limit: 1, offset: 1 }).items).toEqual([first])
})

test('the list can show one librarian only', () => {
  const store = new AdminStore(null)
  store.add(EDIT)
  store.add({ ...EDIT, actor: { role: 'librarian', username: 'maria' } })
  expect(store.list({ username: 'maria', limit: 10, offset: 0 }).total).toBe(1)
})

test('everything is saved after each change and loaded again at the next start', () => {
  const file = tempFile()
  const store = new AdminStore(file)
  const change = store.add(EDIT)
  store.setDisabled('maria', true)
  store.markReverted(change.id, 2)

  const again = new AdminStore(file)
  again.load(() => {})
  expect(again.get(change.id)?.reverted?.by).toBe(2)
  expect(again.isDisabled('maria')).toBe(true)
  expect(again.add(EDIT).id).toBe(2)
})

test('enabling a librarian again removes them from the disabled list', () => {
  const store = new AdminStore(null)
  store.setDisabled('maria', true)
  store.setDisabled('maria', false)
  expect(store.isDisabled('maria')).toBe(false)
})

test('a save leaves no temporary file behind', () => {
  const file = tempFile()
  new AdminStore(file).add(EDIT)
  expect(existsSync(`${file}.saving`)).toBe(false)
  expect(JSON.parse(readFileSync(file, 'utf8')).changes).toHaveLength(1)
})

test('a file that cannot be read is kept aside, and the service starts empty', () => {
  const file = tempFile()
  new AdminStore(file).save()
  writeFileSync(file, '{ not json')
  const messages: string[] = []
  const store = new AdminStore(file)
  store.load((message) => messages.push(message))
  expect(store.list({ limit: 10, offset: 0 }).total).toBe(0)
  expect(messages[0]).toContain('kept it as')
  expect(readdirSync(join(file, '..')).some((name) => name.includes('unreadable'))).toBe(true)
})

test('a missing file starts empty', () => {
  const store = new AdminStore(tempFile())
  store.load(() => {})
  expect(store.list({ limit: 10, offset: 0 }).total).toBe(0)
})
