# React Full-Stack Mini App

A librarian's web app for the [SD-02 Library REST API](https://github.com/VinceVSCode/sd-02-library-api):
sign in, then manage books, members and loans. An admin sees every librarian's changes, can
revert them, and manages the librarians.

> **Status:** complete. Version 1.1.0 (2026-11-28) fixes the findings of its quality review and
> adds the admin role.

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
- **State management:** each signed-in user (librarian or admin) lives in one reducer, shared
  through a React context. Each screen keeps its own data, and lists keep their search and page
  in the address.
- **REST APIs:** a typed client for every SD-02 endpoint and for the admin service. Every failure
  becomes a readable message, with one message per form field for validation errors.
- **Sign-in:** a token kept in memory and `sessionStorage`, a 20-minute session, and sign-out
  when the API refuses the token. After signing in again, the librarian returns to the page
  they were on.
- **A small Node service:** the admin service, in TypeScript with no framework. It sits between
  the app and SD-02, records each change with the row before and after, and reverts changes
  directly in PostgreSQL while keeping the database's rules.
- **Frontend testing:** Vitest and React Testing Library. The tests drive the real screens
  through a fake API, the way a librarian would use them.
- **Docker:** the app is built with Node and served by an unprivileged nginx with a strict
  content security policy. Compose starts the database, SD-02, the admin service and the app.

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
stops everything, and `docker compose down --volumes` also deletes the data. `docker compose up`
rebuilds the app and the admin service each time, so a `git pull` is always picked up.

**The admin** is switched off until you give it a username and password. Put them in a file
named `.env` in the project folder (git ignores it, so they are never committed), then run
`docker compose up` again and open http://localhost:8080/admin:

```
ADMIN_USERNAME=admin
ADMIN_PASSWORD=choose-a-password-of-12-or-more-characters
```

### Run the app without Docker

Needs Node.js 22 or later, and the API running at http://localhost:8000 (for example
`docker compose up api seed`). The admin pages need the admin service, so use Docker for them.

```
npm install
npm run dev          # the app at http://localhost:5173; /api goes to the API
```

Set `API_URL` if the API runs somewhere else.

## How it works

```
browser ──► nginx :8080 ──► /              the built app (index.html for every page address)
                       └──► /api/...       admin service :8001 ──► /admin/...  answered itself
                                                               └──► the rest    SD-02 API :8000
                                           SD-02 and the admin service share PostgreSQL
```

- **One address for the browser.** nginx serves the app and passes `/api/` on, so no API needs
  CORS settings. While developing, Vite sends `/api` straight to SD-02.
- **`src/api/`:** the typed clients for SD-02 and the admin service. They send the token and
  turn every failure into an `ApiError` with a readable message. A 401 with a token tells the
  app the session has ended.
- **`src/auth/`:** `useSignedIn` holds one session in a reducer: the token, the username, and
  when it ends. `sessionStorage` keeps it through a reload, and closing the tab ends it. A timer
  signs out after 20 minutes, also after a laptop wakes up. The librarian and the admin each
  have their own session.
- **`src/routes/`:** the pages and their addresses. `RequireAuth` sends anyone who is not
  signed in to the sign-in page, and back to their page afterwards.
- **`src/pages/`:** books, members and loans. Each list has paging and search kept in the
  address; a page past the end moves to the last page. Each form checks what it can before
  sending and shows the API's own checks next to each field. An address that names nothing
  says so, with a button back to its list.
- **`src/admin/`:** the admin pages under `/admin`: the history of changes with Revert, and the
  librarians (create, disable, enable, delete).
- **`admin/`:** the admin service (Node 24, TypeScript run directly). It passes requests on to
  SD-02 unchanged, adds each librarian's change to the history with the row before and after,
  and refuses disabled librarians. Its data is kept in memory, saved to a file in a Docker
  volume after each change and when it stops, and loaded when it starts. A revert happens only
  if the item is still as that change left it; otherwise it says what changed since.
- **Errors:** every screen shows its own loading and error states, and offers Try again only
  when it can help. An error boundary catches crashes so the other pages keep working.

Design choices and their trade-offs are in [docs/decisions.md](docs/decisions.md).

## Results

| What | Result |
|---|---|
| Sign-in to sign-out against the real API | works in the browser, through nginx and in development |
| App tests | 128, all passing: the API clients, the sessions, every screen, the admin pages |
| Admin service tests | 44, all passing: recording, reverting, the database's rules, librarians, saving |
| Stack check (`scripts/smoke-test.mjs`) | 15 checks: pages, headers, the API through the admin service, sign-in, demo data, and the admin creating a librarian who signs in to SD-02, recording and reverting their change |
| Lint and types | oxlint and `tsc` with no warnings, in the app and the admin service |

![The loans: open, overdue and returned loans, each with its book and member](docs/media/demo.png)

![Lending a book: the book and member chosen by searching, and the due date shown before lending](docs/media/lend.png)

## Tests

```
npm test                      # 128 app tests with Vitest and React Testing Library
npm run check                 # lint, type check, tests and build
npm run check --prefix admin  # the admin service: lint, types and 44 tests
```

The app's tests replace `fetch` with a fake API (`src/test/mockApi.ts`), so the real clients,
state and screens run end to end. They cover:

- sign-in, the 20-minute session and a token the API refuses, for the librarian and the admin;
- paging, search and filters, pages past the end, and the add, edit and delete forms;
- lending and returning, and a book on loan chosen through the address;
- addresses that name nothing, and every screen's loading and error states;
- the history, Revert, and creating, disabling and deleting librarians.

The admin service's tests run it in front of a small fake SD-02 with an in-memory database that
keeps SD-02's rules. A test checks its password hashes match SD-02's.

With the stack running, `node scripts/smoke-test.mjs` checks it from outside (the admin checks
run when `ADMIN_USERNAME` and `ADMIN_PASSWORD` are set). CI runs all of them.

## Limitations

- **The ports are open to the network.** Ports 8080 (the app) and 8000 (SD-02) accept
  connections from other devices on the same network, not only this computer. The demo
  password and the example `JWT_SECRET` are public, so on a shared network someone could sign
  in or make their own token. Requests sent straight to port 8000 also skip the change history
  and the Disable switch. This is a local demo; binding the ports to `127.0.0.1` would close it.
- The history only sees changes made through the app's address (port 8080). If two librarians
  change the same item at the same moment, the "before" values of one change may include the
  other's.
- The admin's username and password are plain text in `.env`; the admin is signed out when the
  admin service restarts. The history file grows without limit.
- The session lasts 20 minutes and cannot be extended: after that the librarian signs in again.
  SD-02 has no token refresh.
- The token sits in `sessionStorage`, which any script on the page could read. The strict
  content security policy lowers that risk, but an httpOnly cookie would remove it.
- If a book or member on the loan list cannot be loaded (for example the network fails), the
  list shows its number instead of its title or name. The history shows loans by book and
  member numbers.
- On a phone, the tables scroll sideways.
- The app is in English only, and dates follow the browser's own format.
- It needs the SD-02 image `ghcr.io/vincevscode/sd-02-library-api:1.0.1`.

## Changes

**1.1.0** (2026-11-28), after the quality review:

- An admin role: the history of every librarian's changes, Revert, and librarian management
  (create, disable, enable, delete), through a new admin service. SD-02 is unchanged.
- Deleting the only item on the last page left "Page 2 of 1" with "There are no books yet."
  A page past the end now moves to the last page.
- An address that names nothing (such as `/books/abc/edit`) showed "Please correct: book_id."
  with a Try again button that could not help. It now says the item was not found, with a
  button back to its list. Try again shows only when it can help.
- After a failed load, the previous page's rows stayed under the error; they are now hidden
  when the page or search changed.
- The lend form tags the chosen book Available (green) or Loaned (orange), and a Loaned book
  cannot be lent.
- nginx no longer shows its version, and gives up on a stopped API after 5 seconds, not 60.
- `docker compose up` rebuilds the app, so a `git pull` is always picked up.

## Considered improvements

- Sign-in with an httpOnly cookie, in SD-02 and in this app, so no script can read the token.
- Redux Toolkit for the shared state, as a comparison with the context and reducer.
- Token refresh in SD-02, so a busy librarian is not signed out after 20 minutes.
- Bind the ports to this computer only, and reach SD-02 only through the admin service.
- Book titles and member names in the admin's history of loans.
- Cards instead of tables on phone screens.
- Browser tests with Playwright against the running stack.

## License

MIT. See [LICENSE](LICENSE).
