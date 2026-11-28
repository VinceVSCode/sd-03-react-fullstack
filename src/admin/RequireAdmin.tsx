import { Navigate, Outlet, useLocation } from 'react-router'
import type { FromState } from '../routes/RequireAuth.tsx'
import { useAdmin } from './useAdmin.ts'

/** Shows the admin pages only when the admin is signed in; otherwise goes to the admin sign-in. */
export default function RequireAdmin() {
  const { session } = useAdmin()
  const location = useLocation()
  if (!session) {
    const from = location.pathname + location.search
    return <Navigate to="/admin/login" replace state={{ from } satisfies FromState} />
  }
  return <Outlet />
}
