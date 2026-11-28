/**
 * Every setting of the admin service, read once from environment variables.
 * docker compose fills them from .env.example and the git-ignored .env.
 */

export interface Config {
  /** The port this service listens on. nginx sends /api/ here. */
  port: number
  /** Where the SD-02 API answers. Every request that is not for the admin goes there. */
  apiUrl: string
  /** SD-02's token secret, to read which librarian sent a request. */
  jwtSecret: string
  /** The PostgreSQL database that SD-02 uses. */
  database: { host: string; port: number; user: string; password: string; database: string }
  /** The admin's sign-in, or null when the admin is switched off. */
  admin: { username: string; password: string } | null
  /** Why the admin is switched off, for the log and the sign-in page. */
  adminOffReason: string | null
  /** The file the admin data is saved to. */
  dataFile: string
  /** How long an admin session lasts, in minutes. */
  sessionMinutes: number
}

/** The shortest admin password accepted. */
export const MIN_ADMIN_PASSWORD = 12

type Env = Record<string, string | undefined>

function required(env: Env, name: string): string {
  const value = env[name]
  if (!value) throw new Error(`Set ${name}: the admin service cannot start without it.`)
  return value
}

/** The admin's sign-in from ADMIN_USERNAME and ADMIN_PASSWORD, or the reason it is off. */
function adminFrom(env: Env): Pick<Config, 'admin' | 'adminOffReason'> {
  const username = env.ADMIN_USERNAME?.trim() ?? ''
  const password = env.ADMIN_PASSWORD ?? ''
  if (!username || !password) {
    return {
      admin: null,
      adminOffReason:
        'The admin is switched off. Set ADMIN_USERNAME and ADMIN_PASSWORD in .env, then restart.',
    }
  }
  if (password.length < MIN_ADMIN_PASSWORD) {
    return {
      admin: null,
      adminOffReason: `The admin is switched off: ADMIN_PASSWORD needs at least ${MIN_ADMIN_PASSWORD} characters.`,
    }
  }
  return { admin: { username, password }, adminOffReason: null }
}

export function loadConfig(env: Env = process.env): Config {
  return {
    port: Number(env.PORT ?? 8001),
    apiUrl: (env.API_URL ?? 'http://api:8000').replace(/\/$/, ''),
    jwtSecret: required(env, 'JWT_SECRET'),
    database: {
      host: env.POSTGRES_HOST ?? 'db',
      port: Number(env.POSTGRES_PORT ?? 5432),
      user: required(env, 'POSTGRES_USER'),
      password: required(env, 'POSTGRES_PASSWORD'),
      database: required(env, 'POSTGRES_DB'),
    },
    ...adminFrom(env),
    dataFile: env.DATA_FILE ?? 'data/admin.json',
    sessionMinutes: 20,
  }
}
