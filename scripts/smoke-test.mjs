// Check the running stack from outside, the way a browser uses it.
//
// Usage: node scripts/smoke-test.mjs [BASE_URL]   (default http://localhost:8080)
//
// It needs `docker compose up` with the demo data. Settings come from the environment,
// then .env, then .env.example, as docker compose reads them. The admin checks run only
// when ADMIN_USERNAME and ADMIN_PASSWORD are set. CI runs it after compose.

import { existsSync, readFileSync } from 'node:fs'

const base = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, '')

/** The KEY=value lines of a settings file, or nothing if it does not exist. */
function settingsFile(name) {
  const url = new URL(`../${name}`, import.meta.url)
  if (!existsSync(url)) return {}
  return Object.fromEntries(
    readFileSync(url, 'utf8')
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => line.split(/=(.*)/s).slice(0, 2)),
  )
}
const files = { ...settingsFile('.env.example'), ...settingsFile('.env') }
const setting = (name) => process.env[name] || files[name] || ''

function demoLogin() {
  return { username: setting('DEMO_USERNAME'), password: setting('DEMO_PASSWORD') }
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

// 4. The admin: sign in, create a librarian who then signs in to SD-02, record and
//    revert their change, and delete them again.
const adminName = setting('ADMIN_USERNAME')
const adminPassword = setting('ADMIN_PASSWORD')
if (!adminName || !adminPassword) {
  console.log('skip  the admin checks: set ADMIN_USERNAME and ADMIN_PASSWORD to run them')
} else {
  const json = { 'Content-Type': 'application/json' }
  const adminLogin = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ username: adminName, password: adminPassword }),
  })
  const adminToken = adminLogin.ok ? (await adminLogin.json()).access_token : null
  check('the admin can sign in', Boolean(adminToken), String(adminLogin.status))
  const asAdmin = { ...json, Authorization: `Bearer ${adminToken}` }

  const name = `smoke-${Date.now()}`
  const theirPassword = `smoke-${Math.random().toString(36).slice(2)}-password`
  const created = await fetch(`${base}/api/admin/librarians`, {
    method: 'POST',
    headers: asAdmin,
    body: JSON.stringify({ username: name, password: theirPassword }),
  })
  const librarian = created.ok ? await created.json() : null
  check('the admin can create a librarian', created.status === 201, String(created.status))

  const theirLogin = await fetch(`${base}/api/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: name, password: theirPassword }),
  })
  const theirToken = theirLogin.ok ? (await theirLogin.json()).access_token : null
  check('the new librarian can sign in to SD-02', Boolean(theirToken), String(theirLogin.status))

  const isbn = `978${String(Date.now()).slice(-9)}`
  const digits = [...isbn].map(Number)
  const sum = digits.reduce((total, digit, i) => total + digit * (i % 2 ? 3 : 1), 0)
  const added = await fetch(`${base}/api/books`, {
    method: 'POST',
    headers: { ...json, Authorization: `Bearer ${theirToken}` },
    body: JSON.stringify({ isbn: `${isbn}${(10 - (sum % 10)) % 10}`, title: 'Smoke test', author: 'CI' }),
  })
  const book = added.ok ? await added.json() : null
  const history = await fetch(`${base}/api/admin/changes?username=${name}`, { headers: asAdmin })
  const change = history.ok ? (await history.json()).items[0] : null
  check(
    "the librarian's change is in the history",
    change?.action === 'create' && change?.itemId === book?.id,
    `book ${book?.id}`,
  )

  const revert = await fetch(`${base}/api/admin/changes/${change?.id}/revert`, {
    method: 'POST',
    headers: asAdmin,
  })
  const gone = await fetch(`${base}/api/books/${book?.id}`)
  check('the admin can revert it', revert.ok && gone.status === 404, `${revert.status}, then ${gone.status}`)

  const deleted = await fetch(`${base}/api/admin/librarians/${librarian?.id}`, {
    method: 'DELETE',
    headers: asAdmin,
  })
  check('the admin can delete the librarian', deleted.status === 204, String(deleted.status))
}

const failed = checks.filter((ok) => !ok).length
console.log(failed ? `\n${failed} check(s) failed.` : `\nAll ${checks.length} checks passed.`)
process.exit(failed ? 1 : 0)
