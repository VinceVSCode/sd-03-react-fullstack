/**
 * Password hashes in SD-02's format, so a librarian the admin creates can sign in to
 * SD-02: salted scrypt, stored as `scrypt$N$r$p$salt$hash` in base64.
 */

import { randomBytes, scrypt as scryptCallback, type ScryptOptions } from 'node:crypto'

// SD-02's cost settings (library_api/security.py) and Python's default 64-byte hash.
const N = 2 ** 14
const R = 8
const P = 1
const LENGTH = 64

function scrypt(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, LENGTH, options, (error, key) => (error ? reject(error) : resolve(key)))
  })
}

/** A new salted hash of `password`. `salt` is only for tests. */
export async function hashPassword(password: string, salt: Buffer = randomBytes(16)): Promise<string> {
  const key = await scrypt(password, salt, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 })
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`
}
