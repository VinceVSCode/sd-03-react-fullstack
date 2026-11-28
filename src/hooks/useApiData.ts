/** Load data from the API for a screen, with loading and error states. */

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, messageOf } from '../api/errors.ts'

export interface ApiData<T> {
  /**
   * The latest data. While new data loads, the previous data stays here. If loading fails,
   * it stays only when the same thing was being loaded again (a reload or Try again): data
   * for another page or search is not shown under an error about the new one.
   */
  data: T | null
  /** True while a request is running (also when reloading data already shown). */
  loading: boolean
  error: string | null
  /** The error's HTTP status (0 when the API could not be reached), or null. */
  errorStatus: number | null
  /**
   * False when trying again cannot help: the API refused the request itself (for example
   * 404, the item does not exist). True for a network failure or an API problem (5xx).
   */
  retryable: boolean
  /** Load again, for example after a change or with a Retry button. */
  reload: () => void
}

interface Result<T> {
  /** Which request this answers: the key and the attempt. */
  key: string
  /** The key alone: the same for a reload of the same data. */
  base: string
  data: T | null
  error: string | null
  errorStatus: number | null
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
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, base: key, data, error: null, errorStatus: null })
        }
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return
        setResult((previous) => ({
          key: requestKey,
          base: key,
          data: previous?.base === key ? previous.data : null,
          error: messageOf(reason),
          errorStatus: reason instanceof ApiError ? reason.status : null,
        }))
      },
    )
    return () => controller.abort()
  }, [requestKey, key])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const loading = result?.key !== requestKey
  const errorStatus = loading ? null : (result?.errorStatus ?? null)
  return {
    data: result?.data ?? null,
    loading,
    error: loading ? null : (result?.error ?? null),
    errorStatus,
    retryable: errorStatus === null || errorStatus === 0 || errorStatus >= 500,
    reload,
  }
}
