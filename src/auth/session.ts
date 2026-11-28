/**
 * The signed-in session, kept in memory and in sessionStorage.
 *
 * sessionStorage belongs to one tab: a reload keeps the session, closing the tab ends it.
 * A session lasts 20 minutes from sign-in, and never longer than the token itself.
 */

export const SESSION_MINUTES = 20
/** Where each kind of session is kept in sessionStorage. */
export const STORAGE_KEY = 'library.session'
export const ADMIN_STORAGE_KEY = 'library.admin'

export interface Session {
  token: string
  username: string
  /** When the session ends, in milliseconds since 1970 (like Date.now()). */
  expiresAt: number
}

/** The end of a session that starts `now`, given the token's own lifetime in seconds. */
export function sessionEnd(now: number, tokenSeconds: number): number {
  return now + Math.min(SESSION_MINUTES * 60_000, tokenSeconds * 1000)
}

export function isExpired(session: Session, now: number = Date.now()): boolean {
  return now >= session.expiresAt
}

function isSession(value: unknown): value is Session {
  const v = value as Partial<Session> | null
  return (
    typeof v?.token === 'string' &&
    v.token.length > 0 &&
    typeof v.username === 'string' &&
    typeof v.expiresAt === 'number'
  )
}

/** The saved session, or null when there is none, it has ended, or it cannot be read. */
export function loadSession(now: number = Date.now(), key: string = STORAGE_KEY): Session | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (isSession(saved) && !isExpired(saved, now)) return saved
  } catch {
    // Storage blocked, or not JSON: treat it as signed out.
  }
  clearSession(key)
  return null
}

export function saveSession(session: Session, key: string = STORAGE_KEY): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(session))
  } catch {
    // Storage blocked: the session still works until the page is reloaded.
  }
}

export function clearSession(key: string = STORAGE_KEY): void {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}
