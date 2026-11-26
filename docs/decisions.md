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

## Trade-offs

- [Filled in as the project is built.]
