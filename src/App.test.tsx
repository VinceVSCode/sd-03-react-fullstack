import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App.tsx'

test('a visitor who is not signed in sees the sign-in page', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Library sign-in' })).toBeInTheDocument()
})
