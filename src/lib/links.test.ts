import { describe, expect, test } from 'vitest'
import { isSafeLink } from './links'

// Same cases as the database check (supabase/tests/database/02_phase1_rules.test.sql).
describe('isSafeLink', () => {
  test.each([
    '',
    '/',
    '/themes/cyberpunk',
    '/#packages',
    '/themes/x#top',
    'https://www.instagram.com/x/',
  ])('allows %s', (link) => expect(isSafeLink(link)).toBe(true))
  test.each([
    '//evil.example',
    'javascript:alert(1)',
    'data:text/html,hi',
    'http://example.com',
    '/\\evil.example',
    '/a?b=1',
    '/x.y',
    'themes/x',
  ])('refuses %s', (link) => expect(isSafeLink(link)).toBe(false))
})
