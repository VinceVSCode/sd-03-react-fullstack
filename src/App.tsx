import { BrowserRouter } from 'react-router'
import { AdminProvider } from './admin/AdminProvider.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import AppRoutes from './routes/AppRoutes.tsx'

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AdminProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AdminProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}
