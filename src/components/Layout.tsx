/** The frame around every signed-in page: the header, the navigation and sign-out. */

import { NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import ErrorBoundary from './ErrorBoundary.tsx'

const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

export default function Layout() {
  const { session, logOut } = useAuth()
  const { pathname } = useLocation()

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Library</span>
          <nav aria-label="Main">
            <NavLink to="/books">Books</NavLink>
            <NavLink to="/members">Members</NavLink>
            <NavLink to="/loans">Loans</NavLink>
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
        {/* A new page starts with a fresh boundary, so one crash does not block the others. */}
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </>
  )
}
