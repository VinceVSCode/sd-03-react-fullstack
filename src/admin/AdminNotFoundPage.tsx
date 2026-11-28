import { NotFound } from '../components/Status.tsx'

export default function AdminNotFoundPage() {
  return (
    <NotFound
      title="Page not found"
      message="There is no admin page at this address."
      backTo="/admin"
      backLabel="Back to the admin pages"
    />
  )
}
