import { describe, expect, test } from 'vitest'
import { friendlyError } from './dbErrors'

describe('friendlyError', () => {
  test.each([
    [{ message: 'OWNER_ONLY' }, 'Only the Owner can do that.'],
    [{ message: 'STALE_VERSION' }, 'Someone else changed this. Reload to see their changes.'],
    [
      {
        code: '23505',
        message: 'duplicate key value violates unique constraint "themes_slug_key"',
      },
      'Another item already uses that name or number.',
    ],
    [
      { code: '23514', message: 'new row violates check constraint' },
      'One of the values is outside what is allowed.',
    ],
    [
      { code: '42501', message: 'permission denied for table themes' },
      'You do not have permission to do that. Try signing in again.',
    ],
  ])('%o', (error, expected) => {
    expect(friendlyError(error)).toBe(expected)
  })

  test('never shows database internals for unknown errors', () => {
    const text = friendlyError({
      code: 'XX000',
      message: 'relation "private.login_codes" does not exist',
    })

    expect(text).toBe('Something went wrong. Try again.')
    expect(text).not.toContain('private')
  })
})
