/**
 * The library's database, the one SD-02 uses: read and write single rows, and manage
 * the librarians (SD-02's `users` table). The admin service talks to it directly, so
 * SD-02 itself stays unchanged.
 */

import { Pool, types, type PoolConfig, type QueryResultRow } from 'pg'
import type { Row } from './store.ts'

export type ItemKind = 'book' | 'member' | 'loan'

/** Each kind's table and columns, as SD-02's migrations created them. */
export const TABLES: Record<ItemKind, { table: string; columns: string[] }> = {
  book: { table: 'books', columns: ['id', 'isbn', 'title', 'author', 'published_year', 'created_at'] },
  member: { table: 'members', columns: ['id', 'name', 'email', 'joined_on'] },
  loan: {
    table: 'loans',
    columns: ['id', 'book_id', 'member_id', 'loaned_on', 'due_on', 'returned_on'],
  },
}

export interface Librarian {
  id: number
  username: string
  created_at: string
}

/** The database refused a write because it breaks one of its rules. */
export class Conflict extends Error {
  /** The rule: "unique", "in use" (a foreign key) or "check". */
  readonly rule: 'unique' | 'in use' | 'check'
  /** The name of the constraint, such as books_isbn_key. */
  readonly constraint: string

  constructor(rule: Conflict['rule'], constraint: string) {
    super(`The database refused the change (${rule}: ${constraint}).`)
    this.name = 'Conflict'
    this.rule = rule
    this.constraint = constraint
  }
}

export interface Library {
  row(kind: ItemKind, id: number): Promise<Row | null>
  insert(kind: ItemKind, row: Row): Promise<void>
  update(kind: ItemKind, row: Row): Promise<void>
  remove(kind: ItemKind, id: number): Promise<void>
  librarians(): Promise<Librarian[]>
  librarian(id: number): Promise<Librarian | null>
  createLibrarian(username: string, passwordHash: string): Promise<Librarian>
  deleteLibrarian(id: number): Promise<void>
}

const RULES: Record<string, Conflict['rule']> = { '23505': 'unique', '23503': 'in use', '23514': 'check' }

/** Turn PostgreSQL's rule errors into a Conflict; let anything else through. */
function conflictFrom(error: unknown): unknown {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
  const rule = code ? RULES[code] : undefined
  return rule ? new Conflict(rule, constraint ?? '') : error
}

// Read dates and times as text, exactly as stored, so rows compare and write back as is.
for (const type of [types.builtins.DATE, types.builtins.TIMESTAMPTZ]) {
  types.setTypeParser(type, (value: string) => value)
}

export class PostgresLibrary implements Library {
  private readonly pool: Pool

  constructor(options: PoolConfig) {
    this.pool = new Pool({ max: 5, connectionTimeoutMillis: 5000, ...options })
  }

  close(): Promise<void> {
    return this.pool.end()
  }

  private async query<T extends QueryResultRow>(text: string, values: unknown[] = []) {
    try {
      return await this.pool.query<T>(text, values)
    } catch (error) {
      throw conflictFrom(error)
    }
  }

  async row(kind: ItemKind, id: number): Promise<Row | null> {
    const { table, columns } = TABLES[kind]
    const result = await this.query<Row>(`SELECT ${columns.join(', ')} FROM ${table} WHERE id = $1`, [id])
    return result.rows[0] ?? null
  }

  async insert(kind: ItemKind, row: Row): Promise<void> {
    const { table, columns } = TABLES[kind]
    const places = columns.map((_, i) => `$${i + 1}`).join(', ')
    await this.query(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${places})`,
      columns.map((column) => row[column] ?? null),
    )
  }

  async update(kind: ItemKind, row: Row): Promise<void> {
    const { table, columns } = TABLES[kind]
    const changed = columns.filter((column) => column !== 'id')
    const sets = changed.map((column, i) => `${column} = $${i + 2}`).join(', ')
    await this.query(`UPDATE ${table} SET ${sets} WHERE id = $1`, [
      row.id,
      ...changed.map((column) => row[column] ?? null),
    ])
  }

  async remove(kind: ItemKind, id: number): Promise<void> {
    await this.query(`DELETE FROM ${TABLES[kind].table} WHERE id = $1`, [id])
  }

  async librarians(): Promise<Librarian[]> {
    const result = await this.query<Librarian>(
      'SELECT id, username, created_at FROM users ORDER BY username',
    )
    return result.rows
  }

  async librarian(id: number): Promise<Librarian | null> {
    const result = await this.query<Librarian>(
      'SELECT id, username, created_at FROM users WHERE id = $1',
      [id],
    )
    return result.rows[0] ?? null
  }

  async createLibrarian(username: string, passwordHash: string): Promise<Librarian> {
    const result = await this.query<Librarian>(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, created_at',
      [username, passwordHash],
    )
    const created = result.rows[0]
    if (!created) throw new Error('The new librarian was not returned.')
    return created
  }

  async deleteLibrarian(id: number): Promise<void> {
    await this.query('DELETE FROM users WHERE id = $1', [id])
  }
}
