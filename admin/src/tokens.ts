/**
 * Sign-in tokens. Librarians' tokens come from SD-02 and are only read here, with
 * SD-02's secret. The admin's tokens are made here, with a secret made at each start,
 * so a restart signs the admin out.
 */

import { randomBytes } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'

const ALGORITHM = 'HS256'

/** The token from an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? '')
  return match?.[1] ?? null
}

/** The librarian's username in a valid SD-02 token, or null for no or an invalid token. */
export async function librarianOf(token: string | null, secret: string): Promise<string | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: [ALGORITHM],
      requiredClaims: ['sub', 'exp'],
    })
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null
  } catch {
    return null
  }
}

/** Makes and checks the admin's tokens. */
export class AdminTokens {
  private readonly key = new Uint8Array(randomBytes(32))
  private readonly minutes: number

  constructor(minutes: number) {
    this.minutes = minutes
  }

  /** A token for the admin, with the number of seconds it lasts. */
  async issue(username: string): Promise<{ token: string; seconds: number }> {
    const seconds = this.minutes * 60
    const token = await new SignJWT({ role: 'admin' })
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(username)
      .setIssuedAt()
      .setExpirationTime(`${seconds}s`)
      .sign(this.key)
    return { token, seconds }
  }

  /** The admin's username in a valid admin token, or null. */
  async check(token: string | null): Promise<string | null> {
    if (!token) return null
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: [ALGORITHM] })
      return payload.role === 'admin' && typeof payload.sub === 'string' ? payload.sub : null
    } catch {
      return null
    }
  }
}
