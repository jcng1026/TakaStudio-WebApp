// Database errors turned into messages an admin can act on, without showing database internals.
const MESSAGES: Record<string, string> = {
  OWNER_ONLY: 'Only the Owner can do that.',
  HAS_BOOKINGS: 'This theme has bookings, so it cannot be deleted.',
  STALE_VERSION: 'Someone else changed this. Reload to see their changes.',
  PHOTOS_CHANGED: 'The photos changed. Reload and try again.',
  NOT_FOUND: 'This no longer exists.',
}

export function friendlyError(error: { code?: string; message?: string }): string {
  if (error.message && MESSAGES[error.message]) return MESSAGES[error.message]
  if (error.code === '23505') return 'Another item already uses that name or number.'
  if (error.code === '23514') return 'One of the values is outside what is allowed.'
  if (error.code === '42501') return 'You do not have permission to do that. Try signing in again.'
  return 'Something went wrong. Try again.'
}

export const STALE_MESSAGE = MESSAGES.STALE_VERSION
