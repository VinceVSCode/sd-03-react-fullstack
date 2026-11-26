/** A short message carried to the next page in the navigation state. */

export interface FlashState {
  flash?: string
}

/** Navigation options that carry a message: navigate('/books', flash('Book added.')). */
export function flash(message: string): { state: FlashState } {
  return { state: { flash: message } }
}
