/** Load data from the API for a screen, with loading and error states. */

import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from '../api/errors.ts'

export interface ApiData<T> {
  /** The latest data. While new data loads, the previous data stays here. */
  data: T | null
  /** True while a request is running (also when reloading data already shown). */
  loading: boolean
  error: string | null
  /** Load again, for example after a change or with a Retry button. */
  reload: () => void
}

interface Result<T> {
  /** Which request this answers. */
  key: string
  data: T | null
  error: string | null
}

/**
 * Runs `load` when the component appears and whenever `key` changes. A request that is
 * no longer needed (the key changed, or the screen closed) is cancelled, so an old,
 * slow answer never replaces a newer one.
 */
export function useApiData<T>(load: (signal: AbortSignal) => Promise<T>, key: string): ApiData<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T> | null>(null)
  const requestKey = `${key}#${attempt}`

  // The newest `load`, without starting a request each time the screen renders.
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  useEffect(() => {
    const controller = new AbortController()
    loadRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, data, error: null })
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return
        setResult((previous) => ({
          key: requestKey,
          data: previous?.data ?? null,
          error: messageOf(reason),
        }))
      },
    )
    return () => controller.abort()
  }, [requestKey])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const loading = result?.key !== requestKey
  return {
    data: result?.data ?? null,
    loading,
    error: loading ? null : (result?.error ?? null),
    reload,
  }
}
