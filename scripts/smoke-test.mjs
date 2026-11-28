// Check the running stack from outside, the way a browser uses it.
//
// Usage: node scripts/smoke-test.mjs [BASE_URL]   (default http://localhost:8080)
//
// It needs `docker compose up` with the demo data. The demo login comes from
// DEMO_USERNAME and DEMO_PASSWORD, or from .env.example. CI runs it after compose.

import { readFileSync } from 'node:fs'

const base = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, '')

/** DEMO_USERNAME and DEMO_PASSWORD from the environment, or else from .env.example. */
function demoLogin() {
  const example = Object.fromEntries(
    readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => line.split(/=(.*)/s).slice(0, 2)),
  )
  return {
    username: process.env.DEMO_USERNAME ?? example.DEMO_USERNAME,
    password: process.env.DEMO_PASSWORD ?? example.DEMO_PASSWORD,
  }
}

const checks = []
function check(name, ok, detail = '') {
  checks.push(ok)
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

// 1. The app itself, also at a deep link (nginx sends index.html for every page).
for (const path of ['/', '/books/1/edit']) {
  const answer = await fetch(`${base}${path}`)
  const html = await answer.text()
  check(`page ${path} loads the app`, answer.ok && html.includes('<div id="root">'), String(answer.status))
}
const page = await fetch(`${base}/`)
check(
  'pages send a content security policy',
  (page.headers.get('content-security-policy') ?? '').includes("default-src 'self'"),
)
const server = page.headers.get('server') ?? ''
check('pages do not show the nginx version', !/\d/.test(server), server)

// 2. The API through the app's /api/ address.
const health = await fetch(`${base}/api/health`)
check('the API answers through /api/', health.ok, String(health.status))
const anonymous = await fetch(`${base}/api/members`)
check('members need sign-in', anonymous.status === 401, String(anonymous.status))

// 3. Sign in with the demo librarian, and read the demo data.
const { username, password } = demoLogin()
const login = await fetch(`${base}/api/auth/token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ username, password }),
})
const token = login.ok ? (await login.json()).access_token : null
check('the demo librarian can sign in', Boolean(token), String(login.status))

const headers = { Authorization: `Bearer ${token}` }
const books = await (await fetch(`${base}/api/books?limit=1`)).json()
check('the demo books are there', books.total >= 12, `${books.total} books`)
const loans = await fetch(`${base}/api/loans?open=true`, { headers })
const open = loans.ok ? (await loans.json()).total : 0
check('the demo loans are there', open >= 1, `${open} open`)

const failed = checks.filter((ok) => !ok).length
console.log(failed ? `\n${failed} check(s) failed.` : `\nAll ${checks.length} checks passed.`)
process.exit(failed ? 1 : 0)
