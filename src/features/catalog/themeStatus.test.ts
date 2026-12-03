import { describe, expect, test } from 'vitest'
import {
  availabilityText,
  isBookable,
  runLeft,
  runText,
  setNumber,
  statusLabel,
} from './themeStatus'

const theme = (
  status: Parameters<typeof statusLabel>[0]['status'],
  from: string | null,
  to: string | null,
) => ({
  status,
  available_from: from,
  available_to: to,
})

describe('statusLabel', () => {
  test.each([
    [theme('active', null, null), { tone: 'st-ok', text: 'Open' }],
    [theme('limited', null, '2026-12-31'), { tone: 'st-warn', text: 'Until 31 Dec' }],
    [theme('upcoming', '2027-01-15', null), { tone: 'st-info', text: 'From 15 Jan 2027' }],
    [theme('expired', '2026-10-01', '2026-11-30'), { tone: '', text: 'Ended 30 Nov' }],
    [theme('disabled', null, null), { tone: '', text: 'Not listed' }],
  ])('%o', (input, expected) => {
    expect(statusLabel(input)).toEqual(expected)
  })
})

describe('isBookable', () => {
  test('only open and limited-time themes can be booked', () => {
    expect(
      ['active', 'limited', 'upcoming', 'expired', 'disabled', 'deleted'].filter((s) =>
        isBookable(s as never),
      ),
    ).toEqual(['active', 'limited'])
  })
})

describe('runLeft', () => {
  test('uses the days the database worked out', () => {
    expect(runLeft({ days_left: 29, run_length_days: 31 })).toEqual({ days: 29, fraction: 29 / 31 })
  })

  test('treats an open start as a full bar', () => {
    expect(runLeft({ days_left: 5, run_length_days: null })).toEqual({ days: 5, fraction: 1 })
  })

  test('is null when the theme is not a running limited theme', () => {
    expect(runLeft({ days_left: null, run_length_days: 30 })).toBeNull()
  })
})

describe('availabilityText', () => {
  test.each([
    [theme('active', null, null), 'Open all year'],
    [theme('limited', null, '2026-12-31'), 'Until 31 Dec 2026'],
    [theme('upcoming', '2027-01-15', null), 'From 15 Jan 2027'],
    [theme('expired', '2026-10-01', '2026-11-30'), '1 Oct to 30 Nov 2026'],
  ])('%o -> %s', (input, expected) => {
    expect(availabilityText(input)).toBe(expected)
  })
})

describe('runText', () => {
  test('describes upcoming and ended runs, nothing otherwise', () => {
    expect(runText(theme('upcoming', '2027-01-15', '2027-02-28'))).toBe(
      'Runs 15 Jan to 28 Feb 2027.',
    )
    expect(runText(theme('expired', '2026-10-01', '2026-11-30'))).toBe(
      'Ran 1 Oct to 30 Nov 2026. Still here to look at, no longer bookable.',
    )
    expect(runText(theme('active', null, null))).toBeNull()
    expect(runText(theme('limited', '2026-12-01', '2026-12-31'))).toBeNull()
  })
})

test('setNumber pads to two digits', () => {
  expect(setNumber(1)).toBe('01')
  expect(setNumber(12)).toBe('12')
})
