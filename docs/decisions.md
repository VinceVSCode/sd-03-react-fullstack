# Design decisions

One page on the choices made in this project and their trade-offs. "Owner" marks
a choice made by the project owner; the others were made while building it.

| Date | Decision | Options considered | Why this one |
|---|---|---|---|
| 2026-11-26 | Shared state with React Context and a reducer (owner) | Context and a reducer, Zustand, Redux Toolkit | Built into React, no extra dependency, and every change to the signed-in user goes through one function that is easy to test. Redux Toolkit is a considered improvement. |
| 2026-11-26 | The SD-02 API runs from its published image (owner) | build from the SD-02 repository, copy its code in, its published image | SD-03 holds no copy of the API's code; it uses the same image anyone can pull. |
| 2026-11-26 | The token is kept in memory and in `sessionStorage`; the app signs out 20 minutes after sign-in (owner) | `sessionStorage`, `localStorage`, memory only | A reload keeps the librarian signed in, closing the tab signs them out, and a session never outlives the token's 30 minutes. Cookie-based login is a considered improvement for SD-02 and SD-03. |
| 2026-11-26 | Full member screens: list, search, add, edit, delete (owner) | a member picker only, full member screens | The librarian manages everything SD-02 offers from the app. |
| 2026-11-26 | The tools that replace `ruff` and `pytest`: oxlint, `tsc` and Vitest | ESLint with typescript-eslint | Vite's React template uses TypeScript 7 and oxlint. typescript-eslint does not support TypeScript 7 yet; oxlint has the React hooks rules and needs no TypeScript parser. `tsc` checks the types, Vitest with React Testing Library runs the tests. |
| 2026-11-26 | No extra libraries for data fetching, forms or API mocks | TanStack Query, React Hook Form, MSW | The app is small, and plain React shows how loading, errors and forms work. Tests replace `fetch` with a small fake API. |
| 2026-11-26 | nginx serves the app and passes `/api/` on to SD-02 | CORS settings in SD-02, the app calling port 8000 directly | The browser talks to one address, SD-02 stays unchanged, and the content security policy can allow `'self'` only. |
| 2026-11-26 | A list's search, filter and page live in the address | component state | A reload, a shared link and the Back button keep them. |
| 2026-11-26 | A search runs when it is submitted, not on each key press | search as you type | One request per search, and no slow answer can arrive out of order. |
| 2026-11-26 | Loans show titles and names by fetching each book and member once per page visit | an SD-02 endpoint that returns loans with titles and names | SD-02 stays unchanged. A page of 10 loans needs at most 20 small requests, sent together. |
| 2026-11-26 | Deleting and returning ask first, in a dialog | act at once | Neither can be undone through the API. |
| 2026-11-26 | Compose reads `.env.example`, and a `.env` file overrides it | require copying `.env.example` first | `docker compose up` works on the first run; the values are local-only demo values. |
| 2026-11-26 | Tests sit next to the code they test (`src/pages/BooksPage.test.tsx`), not in a `tests/` folder | a `tests/` folder, as the shared standard lists for Python | The usual layout for Vite and Vitest: a screen and its tests are found together, and imports stay short. The admin service does the same in `admin/src/`. |
| 2026-11-28 | Leave ports 8080 and 8000 open to the network (owner, quality review) | bind them to 127.0.0.1; also drop port 8000 | A local demo. Listed under Limitations, with what it exposes. |
| 2026-11-28 | An admin role, in a new admin service; SD-02's image stays unchanged (owner) | change SD-02; a service in SD-03 | SD-02 is published and used as it is. The service sits between nginx and SD-02, so it sees every change made through the app. |
| 2026-11-28 | The admin service in Node and TypeScript, with no framework (owner chose the language) | Node and TypeScript, Python and FastAPI | One language and toolchain for the whole repository. Node 24 runs TypeScript directly, so there is no build step; its only packages are `pg` and `jose`. |
| 2026-11-28 | Reverts are written directly to the database (owner) | through the SD-02 API | Through SD-02, a loan or a return could not be undone and a deleted book would come back with a new id. The database's own rules still apply. |
| 2026-11-28 | A revert that clashes with a later change is refused and explained (owner) | revert anyway when the database allows it | Never overwrites later work silently; the admin reverts the later change first. |
| 2026-11-28 | The admin's data lives in memory, saved to a file after each change and on stop, loaded at start (owner) | save only on stop; a database table | The owner's wish for memory with a saved copy; saving after each change too means a crash or power cut loses nothing. The file sits in a Docker volume. |
| 2026-11-28 | The admin's sign-in comes from `ADMIN_USERNAME` and `ADMIN_PASSWORD` in the git-ignored `.env`; without them the admin is off (owner) | a random password printed at first start | Nothing secret is ever committed, and the sign-in page says how to turn the admin on. A password needs 12 or more characters. |
| 2026-11-28 | Librarian management: list, create, delete, disable and enable (owner) | also reset a password | Disable is enforced by the admin service at sign-in and on every request, since SD-02 has no such flag. |
| 2026-11-28 | Admin pages in the same app, under `/admin` (owner) | a separate admin app | One build and one container for the pages; the admin's session is kept apart from the librarian's. |
| 2026-11-28 | Review findings (owner): a page past the end moves to the last page; an address that names nothing gets a message and a way back; old rows hide when the page or search changed; Available or Loaned on the lend form; hide the nginx version and time out in 5 seconds; rebuild on every `docker compose up` | each one kept as it was | Each one was a real problem found in the review. Missing header comments in six source files were only reported. |

## Trade-offs

- The admin service adds a step to every request. In exchange it sees every change made through
  the app and can refuse disabled librarians, with SD-02 unchanged.
- The history keeps whole rows, before and after, so a revert needs no other source. The file
  grows with every change.

- The token is in `sessionStorage`, which a script on the page could read. The content security
  policy allows scripts from the app only. An httpOnly cookie would be safer, but needs changes
  to SD-02.
- The session ends 20 minutes after sign-in even while the librarian works. That is simple
  and predictable. A session that extends with activity needs token refresh in SD-02.
- Fetching each book and member for the loan list costs extra requests. In exchange, SD-02
  needs no new endpoint.
- Tests use a fake API, so they are fast and need no server, but they trust that the fake
  behaves like SD-02. The smoke test and the manual walk-through check the real API.
