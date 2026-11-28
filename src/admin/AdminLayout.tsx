/** The frame around every admin page: the header, the admin navigation and sign-out. */

import { NavLink, Outlet, useLocation } from 'react-router'
import ErrorBoundary from '../components/ErrorBoundary.tsx'
import { useAdmin } from './useAdmin.ts'

const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

export default function AdminLayout() {
  const { session, logOut } = useAdmin()
  const { pathname } = useLocation()

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar topbar-admin">
        <div className="topbar-inner">
          <span className="brand">
            Library <span className="badge badge-admin">Admin</span>
          </span>
          <nav aria-label="Admin">
            <NavLink to="/admin/changes">Changes</NavLink>
            <NavLink to="/admin/librarians">Librarians</NavLink>
          </nav>
          <div className="account">
            {session && (
              <span className="muted">
                {session.username} · session ends at {TIME.format(session.expiresAt)}
              </span>
            )}
            <button className="button" type="button" onClick={logOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1}>
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </>
  )
}
