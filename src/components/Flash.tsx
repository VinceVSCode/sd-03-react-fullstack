/**
 * Shows the message carried to this page, such as "Book added." after a form.
 * It travels in the navigation state, so it disappears on the next navigation.
 */

import { useLocation } from 'react-router'
import type { FlashState } from './flashState.ts'

export default function Flash() {
  const message = (useLocation().state as FlashState | null)?.flash
  if (!message) return null
  return (
    <p className="notice notice-ok" role="status">
      {message}
    </p>
  )
}
