import { afterEach, describe, expect, test, vi } from 'vitest'
import { mockApi, mockNetworkDown } from '../test/mockApi.ts'
import { createApi } from './client.ts'
import { ApiError, NETWORK_ERROR_MESSAGE } from './errors.ts'
import type { Book } from './types.ts'

const BOOK: Book = {
  id: 1,
  isbn: '9780306406157',
  title: 'Signals',
  author: 'A. Writer',
  published_year: 1999,
  available: true,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('requests', () => {
  test('a list sends only the query values that are set', async () => {
    const api = mockApi({
      'GET /books': () => ({ body: { items: [BOOK], total: 1, limit: 20, offset: 0 } }),
    })
    const page = await createApi().books.list({ q: 'sig', available: undefined, offset: 0 })
    expect(page.items).toEqual([BOOK])
    expect(api.calls[0]?.query.toString()).toBe('q=sig&offset=0')
  })

  test('login sends a form, as OAuth2 expects', async () => {
    const api = mockApi({
      'POST /auth/token': () => ({
        body: { access_token: 'abc', token_type: 'bearer', expires_in: 1800 },
      }),
    })
    const token = await createApi().logIn('librarian', 'secret')
    expect(token.access_token).toBe('abc')
    expect(api.calls[0]?.body).toEqual({ username: 'librarian', password: 'secret' })
    expect(api.calls[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded')
  })

  test('the token is sent when there is one', async () => {
    const api = mockApi({ 'GET /members': () => ({ body: { items: [], total: 0 } }) })
    await createApi({ getToken: () => 'abc' }).members.list()
    expect(api.calls[0]?.headers.authorization).toBe('Bearer abc')
  })

  test('changes are sent as JSON, and a delete returns nothing', async () => {
    const api = mockApi({
      'PATCH /books/:id': ({ params, body }) => ({ body: { ...BOOK, id: params.id, ...(body as object) } }),
      'DELETE /books/:id': () => ({ status: 204 }),
    })
    const client = createApi()
    expect((await client.books.update(7, { title: 'New' })).title).toBe('New')
    expect(api.calls[0]?.body).toEqual({ title: 'New' })
    expect(await client.books.remove(7)).toBeUndefined()
  })

  test('a book is returned with a POST to /loans/:id/return', async () => {
    const api = mockApi({ 'POST /loans/:id/return': () => ({ body: { id: 3 } }) })
    await createApi().loans.giveBack(3)
    expect(api.calls[0]?.path).toBe('/loans/3/return')
  })
})

describe('errors', () => {
  async function failure(promise: Promise<unknown>): Promise<ApiError> {
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(ApiError)
    return error as ApiError
  }

  test("the API's own message is kept", async () => {
    mockApi({ 'POST /loans': () => ({ status: 409, body: { detail: 'This book is already lent' } }) })
    const error = await failure(createApi().loans.create({ book_id: 1, member_id: 1 }))
    expect(error.status).toBe(409)
    expect(error.message).toBe('This book is already lent')
  })

  test('a 422 names each field that is not valid', async () => {
    mockApi({
      'POST /books': () => ({
        status: 422,
        body: {
          detail: [
            { loc: ['body', 'isbn'], msg: 'Value error, ISBN check digit is wrong' },
            { loc: ['body', 'title'], msg: 'String should have at least 1 character' },
          ],
        },
      }),
    })
    const error = await failure(
      createApi().books.create({ isbn: 'x', title: '', author: 'A', published_year: null }),
    )
    expect(error.message).toBe('Please correct: isbn, title.')
    expect(error.fields).toEqual({
      isbn: 'ISBN check digit is wrong',
      title: 'String should have at least 1 character',
    })
  })

  test('a 401 with a token means the session ended', async () => {
    mockApi({ 'GET /loans': () => ({ status: 401, body: { detail: 'Not signed in' } }) })
    const onUnauthorized = vi.fn<() => void>()
    await failure(createApi({ getToken: () => 'old', onUnauthorized }).loans.list())
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  test('a wrong password is not a session that ended', async () => {
    mockApi({
      'POST /auth/token': () => ({ status: 401, body: { detail: 'Wrong username or password' } }),
    })
    const onUnauthorized = vi.fn<() => void>()
    const error = await failure(createApi({ onUnauthorized }).logIn('x', 'y'))
    expect(error.message).toBe('Wrong username or password')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  test('a stopped API gives a clear message', async () => {
    mockNetworkDown()
    const error = await failure(createApi().books.list())
    expect(error.status).toBe(0)
    expect(error.message).toBe(NETWORK_ERROR_MESSAGE)
  })

  test('a server error that is not JSON still gives a message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad Gateway</html>', { status: 502 })))
    const error = await failure(createApi().books.list())
    expect(error.message).toBe('The library API had a problem (error 502). Try again.')
  })
})
