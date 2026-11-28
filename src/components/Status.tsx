/** Shared loading, error and empty states. */

import type { ReactNode } from 'react'
import { Link } from 'react-router'

export function Loading({ what }: { what: string }) {
  return (
    <p className="loading" role="status">
      <span className="spinner" aria-hidden="true" /> Loading {what}…
    </p>
  )
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice notice-error notice-row" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button className="button" type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

/**
 * An item the address points to does not exist (or the address is not valid), with a
 * way back to its list.
 */
export function NotFound(props: { title: string; message: string; backTo: string; backLabel: string }) {
  return (
    <>
      <h1>{props.title}</h1>
      <p className="notice notice-error" role="alert">
        {props.message}
      </p>
      <Link className="button" to={props.backTo}>
        {props.backLabel}
      </Link>
    </>
  )
}
