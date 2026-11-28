/**
 * Choose one record by searching, such as the book to lend or the member who borrows it.
 * It sits inside the lending form, so it uses no <form> of its own: Enter searches.
 */

import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Page } from '../api/types.ts'
import { useApiData } from '../hooks/useApiData.ts'
import { Empty, ErrorNotice, Loading } from './Status.tsx'

interface Props<T extends { id: number }> {
  legend: string
  searchLabel: string
  /** Search the API; `q` may be empty, which lists the first few. */
  search: (q: string, signal: AbortSignal) => Promise<Page<T>>
  describe: (item: T) => { name: string; detail: string }
  /** A status tag shown next to the chosen record, such as Available or Loaned. */
  tag?: (item: T) => ReactNode
  /** A note under the chosen record, such as why it cannot be used. */
  note?: (item: T) => ReactNode
  selected: T | null
  onSelect: (item: T | null) => void
  emptyText: string
  error?: string | undefined
}

export default function Picker<T extends { id: number }>({
  legend,
  searchLabel,
  search,
  describe,
  tag,
  note,
  selected,
  onSelect,
  emptyText,
  error,
}: Props<T>) {
  const inputId = useId()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')

  if (selected) {
    const { name, detail } = describe(selected)
    return (
      <fieldset className="picker">
        <legend>{legend}</legend>
        <div className="picker-chosen">
          <span>
            <strong>{name}</strong> <span className="muted">{detail}</span>
            {tag && <> {tag(selected)}</>}
          </span>
          <button
            className="button"
            type="button"
            aria-label={`Change ${legend.toLowerCase()}`}
            onClick={() => onSelect(null)}
          >
            Change
          </button>
        </div>
        {note?.(selected)}
      </fieldset>
    )
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault() // search, do not send the lending form
      setQ(text.trim())
    }
  }

  return (
    <fieldset className="picker">
      <legend>{legend}</legend>
      {error && <p className="field-error">{error}</p>}
      <div className="search">
        <label className="visually-hidden" htmlFor={inputId}>
          {searchLabel}
        </label>
        <input
          id={inputId}
          type="search"
          value={text}
          maxLength={200}
          placeholder={searchLabel}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button className="button" type="button" onClick={() => setQ(text.trim())}>
          Search
        </button>
      </div>
      <Results search={search} q={q} describe={describe} onSelect={onSelect} emptyText={emptyText} />
    </fieldset>
  )
}

function Results<T extends { id: number }>({
  search,
  q,
  describe,
  onSelect,
  emptyText,
}: Pick<Props<T>, 'search' | 'describe' | 'onSelect' | 'emptyText'> & { q: string }) {
  const results = useApiData((signal) => search(q, signal), q)

  if (results.error) return <ErrorNotice message={results.error} onRetry={results.reload} />
  if (!results.data) return <Loading what="results" />
  if (results.data.items.length === 0) return <Empty>{emptyText}</Empty>
  return (
    <ul className="picker-results">
      {results.data.items.map((item) => {
        const { name, detail } = describe(item)
        return (
          <li key={item.id}>
            <span>
              {name} <span className="muted">{detail}</span>
            </span>
            <button
              className="button"
              type="button"
              aria-label={`Choose ${name}`}
              onClick={() => onSelect(item)}
            >
              Choose
            </button>
          </li>
        )
      })}
    </ul>
  )
}
