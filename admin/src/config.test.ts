import { expect, test } from 'vitest'
import { loadConfig } from './config.ts'

const BASE = {
  JWT_SECRET: 'a-secret-for-the-tests-only-0123456789',
  POSTGRES_USER: 'library',
  POSTGRES_PASSWORD: 'pw',
  POSTGRES_DB: 'library',
}

test('the defaults suit docker compose', () => {
  const config = loadConfig(BASE)
  expect(config.port).toBe(8001)
  expect(config.apiUrl).toBe('http://api:8000')
  expect(config.database.host).toBe('db')
  expect(config.dataFile).toBe('data/admin.json')
})

test('without ADMIN_USERNAME and ADMIN_PASSWORD the admin is off, and says how to turn it on', () => {
  const config = loadConfig(BASE)
  expect(config.admin).toBeNull()
  expect(config.adminOffReason).toContain('Set ADMIN_USERNAME and ADMIN_PASSWORD in .env')
})

test('a short admin password keeps the admin off', () => {
  const config = loadConfig({ ...BASE, ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'short' })
  expect(config.admin).toBeNull()
  expect(config.adminOffReason).toContain('at least 12 characters')
})

test('with both set, the admin is on', () => {
  const config = loadConfig({ ...BASE, ADMIN_USERNAME: ' admin ', ADMIN_PASSWORD: 'a-long-password' })
  expect(config.admin).toEqual({ username: 'admin', password: 'a-long-password' })
  expect(config.adminOffReason).toBeNull()
})

test('a missing database or token setting stops the start', () => {
  expect(() => loadConfig({ ...BASE, JWT_SECRET: '' })).toThrow('Set JWT_SECRET')
  expect(() => loadConfig({ JWT_SECRET: 'x' })).toThrow('Set POSTGRES_USER')
})
