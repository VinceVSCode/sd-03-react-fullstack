/** Every page of the app and its address. */

import { Navigate, Route, Routes } from 'react-router'
import Layout from '../components/Layout.tsx'
import BookFormPage from '../pages/BookFormPage.tsx'
import BooksPage from '../pages/BooksPage.tsx'
import LendPage from '../pages/LendPage.tsx'
import LoansPage from '../pages/LoansPage.tsx'
import LoginPage from '../pages/LoginPage.tsx'
import MemberFormPage from '../pages/MemberFormPage.tsx'
import MembersPage from '../pages/MembersPage.tsx'
import NotFoundPage from '../pages/NotFoundPage.tsx'
import RequireAuth from './RequireAuth.tsx'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/books" replace />} />
          <Route path="books" element={<BooksPage />} />
          <Route path="books/new" element={<BookFormPage />} />
          <Route path="books/:id/edit" element={<BookFormPage />} />
          <Route path="members" element={<MembersPage />} />
          <Route path="members/new" element={<MemberFormPage />} />
          <Route path="members/:id/edit" element={<MemberFormPage />} />
          <Route path="loans" element={<LoansPage />} />
          <Route path="loans/new" element={<LendPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
