/** Ids and other numbers that come from the address bar. */

/** The largest id SD-02 accepts: the largest number PostgreSQL's `integer` column holds. */
export const MAX_ID = 2_147_483_647

/** A valid id from the address (a whole number from 1 to MAX_ID), or null. */
export function idFrom(value: string | null | undefined): number | null {
  if (!value || !/^\d{1,10}$/.test(value)) return null
  const id = Number(value)
  return id >= 1 && id <= MAX_ID ? id : null
}
