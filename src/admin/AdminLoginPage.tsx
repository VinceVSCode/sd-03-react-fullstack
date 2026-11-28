/** The admin's sign-in. It says so when the admin is switched off in the settings. */

import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { messageOf } from '../api/errors.ts'
import { Loading } from '../components/Status.tsx'
import { useApiData } from '../hooks/useApiData.ts'
import type { FromState } from '../routes/RequireAuth.tsx'
import { useAdmin } from './useAdmin.ts'

/** Return only to an admin page of this app. */
function safeAdminPath(from: string | undefined): string {
  return from?.startsWith('/admin/') && from !== '/admin/login' ? from : '/admin'
}

export default function AdminLoginPage() {
  const { session, api, logIn, notice, clearNotice } = useAdmin()
  const location = useLocation()
  const status = useApiData((signal) => api.status(signal), 'status')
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

  if (session) {
    const from = (location.state as FromState | null)?.from
    return <Navigate to={safeAdminPath(from)} replace />
  }

  const off = status.data && !status.data.enabled
  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit} aria-labelledby="admin-login-title">
        <h1 id="admin-login-title">Admin sign-in</h1>
        <p className="muted">For the library's admin: librarians and the history of their changes.</p>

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
        {status.loading && !status.data && <Loading what="the admin sign-in" />}
        {status.error && (
          <p className="notice notice-error" role="alert">
            {status.error}
          </p>
        )}
        {off && (
          <p className="notice notice-error" role="alert">
            {status.data?.reason}
          </p>
        )}

        {status.data?.enabled && (
          <>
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
          </>
        )}
        <p className="muted">
          <Link to="/login">Librarian sign-in</Link>
        </p>
      </form>
    </main>
  )
}
