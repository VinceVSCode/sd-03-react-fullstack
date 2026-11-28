import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Member } from '../api/types.ts'
import { makeMember, pageOf } from '../test/data.ts'
import { mockApi } from '../test/mockApi.ts'
import { renderApp, signedIn } from '../test/renderApp.tsx'

beforeEach(() => signedIn())
afterEach(() => vi.unstubAllGlobals())

function memberMatches(member: Member, query: URLSearchParams): boolean {
  const q = query.get('q')?.toLowerCase()
  return !q || `${member.name} ${member.email}`.toLowerCase().includes(q)
}

function mockMembers(members: Member[]) {
  return mockApi({
    'GET /members': (request) => pageOf(members, request, memberMatches),
    'GET /members/:id': ({ params }) => {
      const member = members.find((m) => m.id === params.id)
      return member
        ? { body: member }
        : { status: 404, body: { detail: `Member ${params.id} does not exist` } }
    },
    'POST /members': ({ body }) => {
      const input = body as Member
      const email = input.email.toLowerCase()
      if (members.some((m) => m.email === email)) {
        return { status: 409, body: { detail: 'A member with this email already exists' } }
      }
      const member = { ...input, email, id: members.length + 1, joined_on: '2026-11-26' }
      members.push(member)
      return { status: 201, body: member }
    },
    'PATCH /members/:id': ({ params, body }) => {
      const index = members.findIndex((m) => m.id === params.id)
      members[index] = { ...members[index]!, ...(body as Partial<Member>) }
      return { body: members[index] }
    },
    'DELETE /members/:id': ({ params }) =>
      params.id === 1
        ? { status: 409, body: { detail: 'Member 1 has loans, so they cannot be deleted' } }
        : { status: 204 },
  })
}

const MARIA = makeMember(1, { name: 'Maria Demo', email: 'maria@example.com', joined_on: '2026-03-02' })
const NIKOS = makeMember(2, { name: 'Nikos Demo', email: 'nikos@example.com' })

test('members are listed with their email and join date, and can be searched', async () => {
  const api = mockMembers([MARIA, NIKOS, ...Array.from({ length: 10 }, (_, i) => makeMember(i + 3))])
  const { user } = renderApp('/members')
  expect(await screen.findByText('Maria Demo')).toBeInTheDocument()
  expect(screen.getByText('Showing 1–10 of 12')).toBeInTheDocument()
  const maria = screen.getByRole('row', { name: /Maria Demo/ })
  expect(within(maria).getByText('maria@example.com')).toBeInTheDocument()
  expect(within(maria).getByText(/2026/)).toBeInTheDocument()

  await user.type(screen.getByRole('searchbox'), 'nikos')
  await user.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument()
  expect(api.calls.at(-1)?.query.get('q')).toBe('nikos')
})

test('a new member is added', async () => {
  const api = mockMembers([MARIA])
  const { user } = renderApp('/members')
  await user.click(await screen.findByRole('link', { name: 'Add a member' }))
  await user.type(screen.getByLabelText('Name'), 'Sofia Demo')
  await user.type(screen.getByLabelText('Email'), 'Sofia@Example.com')
  await user.click(screen.getByRole('button', { name: 'Add member' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Added Sofia Demo.')
  expect(await screen.findByText('sofia@example.com')).toBeInTheDocument()
  expect(api.calls.find((call) => call.key === 'POST /members')?.body).toEqual({
    name: 'Sofia Demo',
    email: 'Sofia@Example.com',
  })
})

test('the form checks the name and email before sending', async () => {
  const api = mockMembers([])
  const { user } = renderApp('/members/new')
  await user.type(screen.getByLabelText('Email'), 'not-an-email')
  await user.click(screen.getByRole('button', { name: 'Add member' }))
  expect(screen.getByText('Enter the name.')).toBeInTheDocument()
  expect(screen.getByText('Enter an email address such as name@example.com.')).toBeInTheDocument()
  expect(api.calls.some((call) => call.method === 'POST')).toBe(false)
})

test('an email that is already used is refused', async () => {
  mockMembers([MARIA])
  const { user } = renderApp('/members/new')
  await user.type(screen.getByLabelText('Name'), 'Other')
  await user.type(screen.getByLabelText('Email'), 'MARIA@example.com')
  await user.click(screen.getByRole('button', { name: 'Add member' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('A member with this email already exists')
})

test('editing sends only what changed, ignoring the email letter case', async () => {
  const api = mockMembers([{ ...MARIA }])
  const { user } = renderApp('/members')
  await user.click(await screen.findByRole('link', { name: 'Edit Maria Demo' }))
  const name = await screen.findByLabelText('Name')
  await user.clear(name)
  await user.type(name, 'Maria P. Demo')
  const email = screen.getByLabelText('Email')
  await user.clear(email)
  await user.type(email, 'Maria@Example.com')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Saved Maria P. Demo.')
  expect(api.calls.find((call) => call.key === 'PATCH /members/:id')?.body).toEqual({
    name: 'Maria P. Demo',
  })
})

test('a member is deleted after confirming; one with loans is refused', async () => {
  const api = mockMembers([MARIA, NIKOS])
  const { user } = renderApp('/members')
  await user.click(await screen.findByRole('button', { name: 'Delete Nikos Demo' }))
  await user.click(screen.getByRole('button', { name: 'Delete member' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Deleted Nikos Demo.')

  await user.click(screen.getByRole('button', { name: 'Delete Maria Demo' }))
  await user.click(screen.getByRole('button', { name: 'Delete member' }))
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Member 1 has loans, so they cannot be deleted',
  )
  expect(api.calls.filter((call) => call.method === 'DELETE')).toHaveLength(2)
})

test('a member that does not exist cannot be edited', async () => {
  mockMembers([])
  renderApp('/members/42/edit')
  expect(await screen.findByRole('alert')).toHaveTextContent('Member 42 does not exist')
  expect(screen.getByRole('heading', { name: 'Member not found' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to the members' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
})

test('an address that cannot name a member says so', () => {
  mockMembers([])
  renderApp('/members/abc/edit')
  expect(screen.getByRole('heading', { name: 'Member not found' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to the members' })).toBeInTheDocument()
})

test('a page of members past the end moves to the last page', async () => {
  mockMembers(Array.from({ length: 4 }, (_, i) => makeMember(i + 1)))
  renderApp('/members?offset=50')
  expect(await screen.findByText('Showing 1–4 of 4')).toBeInTheDocument()
  expect(screen.queryByText('There are no members yet.')).not.toBeInTheDocument()
})
