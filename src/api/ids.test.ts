import { expect, test } from 'vitest'
import { MAX_ID, idFrom } from './ids.ts'

test('a whole number from 1 to the largest id is an id', () => {
  expect(idFrom('1')).toBe(1)
  expect(idFrom('42')).toBe(42)
  expect(idFrom(String(MAX_ID))).toBe(MAX_ID)
})

test('anything else is not', () => {
  for (const value of [null, undefined, '', '0', '-1', '1.5', '1e3', 'abc', ' 7', String(MAX_ID + 1), '99999999999']) {
    expect(idFrom(value)).toBeNull()
  }
})
