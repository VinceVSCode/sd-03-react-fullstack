import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'

/** Where the sign-in page should return to. */
export interface FromState {
  from?: string
}

/** Shows the pages inside it only when someone is signed in; otherwise goes to sign-in. */
export default function RequireAuth() {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) {
    const from = location.pathname + location.search
    return <Navigate to="/login" replace state={{ from } satisfies FromState} />
  }
  return <Outlet />
}
