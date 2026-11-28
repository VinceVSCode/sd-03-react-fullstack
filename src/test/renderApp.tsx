/** Render the whole app at an address, as a visitor would see it. */

import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { AdminProvider } from '../admin/AdminProvider.tsx'
import { AuthProvider } from '../auth/AuthProvider.tsx'
import AppRoutes from '../routes/AppRoutes.tsx'

export const USERNAME = 'librarian'

/** Start as if the librarian signed in a moment ago (the session has `minutes` left). */
export function signedIn(minutes = 20, token = 'test-token'): void {
  sessionStorage.setItem(
    'library.session',
    JSON.stringify({ token, username: USERNAME, expiresAt: Date.now() + minutes * 60_000 }),
  )
}

export const ADMIN = 'admin'

/** Start as if the admin signed in a moment ago. */
export function adminSignedIn(minutes = 20, token = 'admin-token'): void {
  sessionStorage.setItem(
    'library.admin',
    JSON.stringify({ token, username: ADMIN, expiresAt: Date.now() + minutes * 60_000 }),
  )
}

export function renderApp(path = '/') {
  const user = userEvent.setup()
  const view = render(
    <AuthProvider>
      <AdminProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AdminProvider>
    </AuthProvider>,
  )
  return { user, ...view }
}
