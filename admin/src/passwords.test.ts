import { expect, test } from 'vitest'
import { hashPassword } from './passwords.ts'

// Made with SD-02's own method (Python's hashlib.scrypt, N=2^14, r=8, p=1) and the salt 0..15.
const FROM_SD02 =
  'scrypt$16384$8$1$AAECAwQFBgcICQoLDA0ODw==$IxuEvkberpfChTZZtwwQL7t6mSSn+kZfTiNdr5L67+ErWUT3gKwRboNLvrlAQtI8xqsTPsgTCspwKR91UtXJXQ=='

test('a hash matches the one SD-02 makes for the same password and salt', async () => {
  const salt = Buffer.from(Array.from({ length: 16 }, (_, i) => i))
  expect(await hashPassword('local-only-demo-password', salt)).toBe(FROM_SD02)
})

test('each hash gets its own random salt', async () => {
  const [one, two] = await Promise.all([hashPassword('same'), hashPassword('same')])
  expect(one).not.toBe(two)
  expect(one).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]{24}\$[A-Za-z0-9+/=]{88}$/)
})
