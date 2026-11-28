/** The sign-in form. */

import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { messageOf } from '../api/errors.ts'
import { useAuth } from '../auth/useAuth.ts'
import type { FromState } from '../routes/RequireAuth.tsx'

/** Return only to a page of this app, never to another site. */
function safeReturnPath(from: string | undefined): string {
  return from?.startsWith('/') && !from.startsWith('//') && from !== '/login' ? from : '/books'
}

export default function LoginPage() {
  const { session, logIn, notice, clearNotice } = useAuth()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearNotice()
    setError(null)
    setBusy(true)
    try {
      await logIn(username.trim(), password)
    } catch (reason) {
      setError(messageOf(reason))
      setBusy(false)
    }
  }

  // Signed in (now, or already): go back to the page that asked for sign-in.
  if (session) {
    const from = (location.state as FromState | null)?.from
    return <Navigate to={safeReturnPath(from)} replace />
  }

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit} aria-labelledby="login-title">
        <h1 id="login-title">Library sign-in</h1>
        <p className="muted">For librarians. Sign in to manage books, members and loans.</p>

        {notice && (
          <p className="notice notice-info" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}

        <label className="field">
          <span>Username</span>
          <input
            name="username"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button className="button button-primary" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted">
          <Link to="/admin/login">Admin sign-in</Link>
        </p>
      </form>
    </main>
  )
}
