/** Dates from the API ("2026-11-26") shown in the librarian's own format. */

const DATE = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Format an ISO date. It is read as a calendar day, so no time zone can shift it. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return DATE.format(new Date(year, month - 1, day))
}
