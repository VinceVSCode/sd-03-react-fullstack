/**
 * Undoing a librarian's change, written directly to the database.
 *
 * A change is reverted only if its book, member or loan is still exactly as that change
 * left it. Otherwise the revert is refused, with what is there now, so the admin can
 * revert the later change first. The database's own rules (one ISBN per book, one email
 * per member, one open loan per book, no deleting what has loans) still apply; when one
 * refuses the revert, the admin is told which rule and why.
 */

import { HttpError } from './http.ts'
import { Conflict, type ItemKind, type Library } from './library.ts'
import type { AdminStore, Change, Row } from './store.ts'

const NAMES: Record<ItemKind, string> = { book: 'Book', member: 'Member', loan: 'Loan' }

/** A refused revert: the message, and the item as it is now. */
export class RevertRefused extends HttpError {
  readonly current: Row | null

  constructor(message: string, current: Row | null = null) {
    super(409, message)
    this.name = 'RevertRefused'
    this.current = current
  }
}

/** Two rows hold the same values (or are both missing). */
export function sameRow(a: Row | null, b: Row | null): boolean {
  if (a === null || b === null) return a === b
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((key) => (a[key] ?? null) === (b[key] ?? null))
}

/** Why the database refused a revert, in words. */
function reasonFor(conflict: Conflict, kind: ItemKind, change: Change): string {
  const item = `${NAMES[kind]} ${change.itemId}`
  if (conflict.rule === 'unique') {
    if (kind === 'book') return `Another book now has this ISBN, so ${item} cannot get it back.`
    if (kind === 'member') return `Another member now uses this email, so ${item} cannot get it back.`
    return 'This book is out on another loan now, so this loan cannot be open again.'
  }
  if (conflict.rule === 'in use') {
    if (change.action === 'create' && kind !== 'loan') {
      return `${item} has loans now, so it cannot be removed. Revert or return those first.`
    }
    return `The book or member of ${item.toLowerCase()} no longer exists.`
  }
  return `The database's rules refuse this revert (${conflict.constraint}).`
}

/** The state the change left its item in, which must still be there to revert it. */
function stateAfter(change: Change): Row | null {
  return change.action === 'delete' ? null : change.after
}

export async function revertChange(
  store: AdminStore,
  library: Library,
  admin: string,
  changeId: number,
): Promise<{ reverted: Change; revert: Change }> {
  const change = store.get(changeId)
  if (!change) throw new HttpError(404, `Change ${changeId} does not exist.`)
  if (change.actor.role !== 'librarian' || change.kind === 'librarian') {
    throw new RevertRefused("Only librarians' changes to books, members and loans can be reverted.")
  }
  if (change.reverted) {
    throw new RevertRefused(`Change ${changeId} was already reverted (by change ${change.reverted.by}).`)
  }
  if (change.action !== 'create' && change.before === null) {
    throw new RevertRefused('The earlier values were not recorded for this change, so it cannot be reverted.')
  }

  const kind = change.kind
  const item = `${NAMES[kind]} ${change.itemId}`
  const current = await library.row(kind, change.itemId)
  if (!sameRow(current, stateAfter(change))) {
    const what =
      current === null
        ? `${item} was deleted after this change.`
        : change.action === 'delete'
          ? `${item} exists again.`
          : `${item} was changed again after this change.`
    throw new RevertRefused(`${what} Revert the later change first.`, current)
  }

  try {
    if (change.action === 'create') await library.remove(kind, change.itemId)
    else if (change.action === 'delete') await library.insert(kind, change.before as Row)
    else await library.update(kind, change.before as Row)
  } catch (error) {
    if (error instanceof Conflict) throw new RevertRefused(reasonFor(error, kind, change), current)
    throw error
  }

  const revert = store.add({
    actor: { role: 'admin', username: admin },
    action: 'revert',
    kind,
    itemId: change.itemId,
    before: current,
    after: change.action === 'create' ? null : change.before,
    revertOf: change.id,
  })
  store.markReverted(change.id, revert.id)
  return { reverted: store.get(change.id) as Change, revert }
}
