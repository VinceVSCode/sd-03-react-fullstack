/** A search box that searches when submitted, so each key press does not call the API. */

import { useState, type FormEvent } from 'react'

interface Props {
  value: string
  onSearch: (text: string) => void
  label: string
  placeholder?: string
}

export default function SearchForm({ value, onSearch, label, placeholder }: Props) {
  const [text, setText] = useState(value)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSearch(text.trim())
  }

  return (
    <form className="search" role="search" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="search">
        {label}
      </label>
      <input
        id="search"
        type="search"
        value={text}
        placeholder={placeholder}
        maxLength={200}
        onChange={(event) => setText(event.target.value)}
      />
      <button className="button" type="submit">
        Search
      </button>
      {value && (
        <button
          className="button"
          type="button"
          onClick={() => {
            setText('')
            onSearch('')
          }}
        >
          Clear
        </button>
      )}
    </form>
  )
}
