import { AuthProvider } from './auth/AuthProvider.tsx'
import { useAuth } from './auth/useAuth.ts'
import LoginPage from './pages/LoginPage.tsx'

/** Until the routes exist: the sign-in page, or who is signed in. */
function Screens() {
  const { session, logOut } = useAuth()
  if (!session) return <LoginPage />
  return (
    <main className="page">
      <h1>Library</h1>
      <p>Signed in as {session.username}.</p>
      <button className="button" type="button" onClick={logOut}>
        Sign out
      </button>
    </main>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Screens />
    </AuthProvider>
  )
}
