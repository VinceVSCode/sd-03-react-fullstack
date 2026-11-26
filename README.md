# React Full-Stack Mini App

A librarian's web app for the [SD-02 Library REST API](https://github.com/VinceVSCode/sd-02-library-api):
sign in, then manage books, members and loans.

## Demo

![The book list: titles, authors, ISBNs, which books are on loan, and the actions for each book](docs/media/thumbnail.png)

There is no hosted demo: the app, the API and the database run on your own machine with one
command (see Quick start). More images: [the loans](docs/media/demo.png) and
[lending a book](docs/media/lend.png).

## Core focus

Frontend state management, API integration, the sign-in flow, and an end-to-end connection to
a real backend.

## Skills demonstrated

- **React and TypeScript:** typed API responses, function components and hooks, React Router
  with protected pages.
- **State management:** the signed-in user lives in one reducer, shared through a React context.
  Each screen keeps its own data, and lists keep their search and page in the address.
- **REST APIs:** a typed client for every SD-02 endpoint. Every failure becomes a readable
  message, with one message per form field for validation errors.
- **Sign-in:** a token kept in memory and `sessionStorage`, a 20-minute session, and sign-out
  when the API refuses the token. After signing in again, the librarian returns to the page
  they were on.
- **Frontend testing:** Vitest and React Testing Library. The tests drive the real screens
  through a fake API, the way a librarian would use them.
- **Docker:** the app is built with Node and served by an unprivileged nginx. nginx passes API
  calls on to SD-02 and sends a strict content security policy.

## Quick start

Needs Docker.

```
git clone https://github.com/VinceVSCode/sd-03-react-fullstack.git
cd sd-03-react-fullstack
docker compose up
```

Open http://localhost:8080 and sign in as `librarian` with the password
`local-only-demo-password`. These demo values come from `.env.example`. To change them,
copy that file to `.env` and edit the copy. The API's own page is at
http://localhost:8000/docs.

The demo data (12 books, 4 members, 4 loans) is loaded on the first run. `docker compose down`
stops everything, and `docker compose down --volumes` also deletes the data.

### Run the app without Docker

Needs Node.js 22 or later, and the API running at http://localhost:8000 (for example
`docker compose up api seed`).

```
npm install
npm run dev          # the app at http://localhost:5173; /api goes to the API
```

Set `API_URL` if the API runs somewhere else.

## How it works

```
browser ──► nginx :8080 ──► /           the built app (index.html for every page address)
                       └──► /api/...    SD-02 API :8000 ──► PostgreSQL
```

- **One address for the browser.** nginx serves the app and passes `/api/` on to the API, so
  the API needs no CORS settings. While developing, Vite does the same.
- **`src/api/`:** the typed client. It sends the token and turns every failure into an
  `ApiError` with a readable message. A 401 with a token tells the app the session has ended.
- **`src/auth/`:** `AuthProvider` holds the session in a reducer: the token, the username, and
  when the session ends. `sessionStorage` keeps it through a reload, and closing the tab ends
  it. A timer signs out after 20 minutes, also after a laptop wakes up.
- **`src/routes/`:** the pages and their addresses. `RequireAuth` sends anyone who is not
  signed in to the sign-in page, and back to their page afterwards.
- **`src/pages/`:** books, members and loans. Each list has paging and search kept in the
  address. Each form checks what it can before sending and shows the API's own checks next to
  each field.
- **`src/hooks/useApiData.ts`:** loads a screen's data with loading, error and retry states. It
  cancels requests that are no longer needed, so an old answer never replaces a newer one.
- **Errors:** every screen shows its own loading and error states. An error boundary catches
  crashes so the other pages keep working.

Design choices and their trade-offs are in [docs/decisions.md](docs/decisions.md).

## Results

| What | Result |
|---|---|
| Sign-in to sign-out against the real API | works in the browser, through nginx and in development |
| Automated tests | 90 tests, all passing: the API client, the session, and every screen |
| Stack check (`scripts/smoke-test.mjs`) | 8 checks: pages, security policy, API proxy, sign-in and demo data |
| Lint and types | oxlint and `tsc` with no warnings |

![The loans: open, overdue and returned loans, each with its book and member](docs/media/demo.png)

![Lending a book: the book and member chosen by searching, and the due date shown before lending](docs/media/lend.png)

## Tests

```
npm test             # 90 tests with Vitest and React Testing Library
npm run check        # lint, type check, tests and build
```

The tests replace `fetch` with a fake SD-02 API (`src/test/mockApi.ts`), so the real client,
state and screens run end to end. They cover:

- sign-in, the 20-minute session and a token the API refuses;
- paging, search and filters, and the add, edit and delete forms;
- lending and returning;
- every screen's loading and error states.

With the stack running, `node scripts/smoke-test.mjs` checks it from outside. CI runs both.

## Limitations

- The session lasts 20 minutes and cannot be extended: after that the librarian signs in again.
  SD-02 has no token refresh.
- The token sits in `sessionStorage`, which any script on the page could read. The strict
  content security policy lowers that risk, but an httpOnly cookie would remove it.
- If a book or member on the loan list cannot be loaded (for example the network fails), the
  list shows its number instead of its title or name.
- On a phone, the tables scroll sideways.
- The app is in English only, and dates follow the browser's own format.
- It needs the SD-02 image `ghcr.io/vincevscode/sd-02-library-api:1.0.1`.

## Considered improvements

- Sign-in with an httpOnly cookie, in SD-02 and in this app, so no script can read the token.
- Redux Toolkit for the shared state, as a comparison with the context and reducer.
- Token refresh in SD-02, so a busy librarian is not signed out after 20 minutes.
- Cards instead of tables on phone screens.
- Browser tests with Playwright against the running stack.

## License

MIT. See [LICENSE](LICENSE).
