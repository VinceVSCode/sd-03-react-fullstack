/**
 * The admin's data: the history of changes and the disabled librarians.
 *
 * It lives in memory. It is saved to one JSON file after every change and when the
 * service stops, and loaded from that file when it starts. A save writes a new file
 * and then renames it over the old one, so a crash never leaves half a file.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** One database row, as the admin service reads it: dates are written as text. */
export type Row = Record<string, string | number | null>

export type Kind = 'book' | 'member' | 'loan' | 'librarian'
export type Action = 'create' | 'update' | 'delete' | 'return' | 'disable' | 'enable' | 'revert'

export interface Change {
  id: number
  /** When it happened, as an ISO date and time. */
  at: string
  /** Who did it: a librarian (their username), or the admin. */
  actor: { role: 'librarian' | 'admin'; username: string }
  action: Action
  kind: Kind
  /** The id of the book, member, loan or librarian. */
  itemId: number
  /** The row before the change (null for a create) and after it (null for a delete). */
  before: Row | null
  after: Row | null
  /** For a revert: the change it undid. */
  revertOf?: number
  /** Set on a change once it is reverted: when, and by which revert. */
  reverted?: { at: string; by: number }
}

export type NewChange = Omit<Change, 'id' | 'at' | 'reverted'>

interface Saved {
  version: 1
  nextId: number
  changes: Change[]
  disabled: string[]
}

export interface ChangeQuery {
  /** Only changes by this librarian. */
  username?: string | undefined
  limit: number
  offset: number
}

export class AdminStore {
  private readonly file: string | null
  private nextId = 1
  private changes: Change[] = []
  private disabled = new Set<string>()
  private readonly now: () => Date

  /** `file` null keeps everything in memory only (for tests). */
  constructor(file: string | null, now: () => Date = () => new Date()) {
    this.file = file
    this.now = now
  }

  /**
   * Load the saved data. A missing file starts empty. A file that cannot be read is
   * kept beside it under another name, and the service starts empty instead of failing.
   */
  load(log: (message: string) => void = console.log): void {
    if (!this.file || !existsSync(this.file)) return
    try {
      const saved = JSON.parse(readFileSync(this.file, 'utf8')) as Saved
      if (saved.version !== 1 || !Array.isArray(saved.changes)) throw new Error('unknown format')
      this.changes = saved.changes
      this.nextId = saved.nextId
      this.disabled = new Set(saved.disabled)
      log(`Loaded ${this.changes.length} changes from ${this.file}.`)
    } catch (error) {
      const kept = `${this.file}.unreadable-${Date.now()}`
      renameSync(this.file, kept)
      log(`Could not read ${this.file} (${String(error)}); kept it as ${kept} and started empty.`)
    }
  }

  /** Write everything to the file. */
  save(): void {
    if (!this.file) return
    const saved: Saved = {
      version: 1,
      nextId: this.nextId,
      changes: this.changes,
      disabled: [...this.disabled].sort(),
    }
    mkdirSync(dirname(this.file), { recursive: true })
    const temporary = `${this.file}.saving`
    writeFileSync(temporary, JSON.stringify(saved))
    renameSync(temporary, this.file)
  }

  /** Record a change and save. Returns it with its id and time. */
  add(change: NewChange): Change {
    const recorded: Change = { ...change, id: this.nextId++, at: this.now().toISOString() }
    this.changes.push(recorded)
    this.save()
    return recorded
  }

  get(id: number): Change | undefined {
    return this.changes.find((change) => change.id === id)
  }

  /** Mark a change as reverted by the revert `by`, and save. */
  markReverted(id: number, by: number): void {
    const change = this.get(id)
    if (change) change.reverted = { at: this.now().toISOString(), by }
    this.save()
  }

  /** A page of changes, newest first. */
  list(query: ChangeQuery): { items: Change[]; total: number } {
    const found = this.changes
      .filter((change) => !query.username || change.actor.username === query.username)
      .toReversed()
    return { items: found.slice(query.offset, query.offset + query.limit), total: found.length }
  }

  isDisabled(username: string): boolean {
    return this.disabled.has(username)
  }

  /** Disable or enable a librarian by username, and save. */
  setDisabled(username: string, disabled: boolean): void {
    if (disabled) this.disabled.add(username)
    else this.disabled.delete(username)
    this.save()
  }
}
