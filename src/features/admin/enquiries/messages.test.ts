import { describe, expect, test } from 'vitest'
import { defaultDeadline, dmUrl, fillLinkTemplate, fillTemplate, statusLink } from './messages'

const values = {
  name: 'Rei',
  handle: 'rei.cosplay',
  startsAt: '2026-12-10T04:00:00Z', // 12:00 in Kuala Lumpur
  endsAt: '2026-12-10T07:00:00Z',
  total: 298,
  deadline: '2026-12-04T10:00:00Z',
  statusLink: 'https://example.test/s/abc',
}

describe('fillTemplate', () => {
  test('fills every placeholder in studio time', () => {
    const body =
      'Hi {name} ({handle}), {date}, {time}. Total RM{total}. Pay by {deadline}: {status_link}'
    expect(fillTemplate(body, values)).toBe(
      'Hi Rei (@rei.cosplay), Thu 10 Dec 2026, 12:00–15:00. Total RM298. ' +
        'Pay by Fri 4 Dec 2026, 18:00: https://example.test/s/abc',
    )
  })

  test('leaves unknown placeholders as typed and blanks missing values', () => {
    const filled = fillTemplate('{address} RM{total}{deadline}', {
      ...values,
      total: null,
      deadline: null,
    })
    expect(filled).toBe('{address} RM')
  })
})

describe('links', () => {
  test('dmUrl opens the Instagram thread for the handle', () => {
    expect(dmUrl('rei.cosplay')).toBe('https://ig.me/m/rei.cosplay')
  })

  test('statusLink joins origin and token', () => {
    expect(statusLink('https://book.example', 'tok')).toBe('https://book.example/s/tok')
  })
})

describe('defaultDeadline', () => {
  test('adds the hours and rounds up to the next whole hour', () => {
    const d = defaultDeadline(new Date('2026-12-02T10:14:30Z'), 48)
    expect(d.toISOString()).toBe('2026-12-04T11:00:00.000Z')
  })

  test('keeps a time already on the hour', () => {
    const d = defaultDeadline(new Date('2026-12-02T10:00:00Z'), 48)
    expect(d.toISOString()).toBe('2026-12-04T10:00:00.000Z')
  })
})

describe('fillLinkTemplate', () => {
  test('fills a reservation link message in studio time', () => {
    const body = '{theme} on {date}, {time} at RM{total}: {link} (until {expires})'
    expect(
      fillLinkTemplate(body, {
        themes: 'Retro Bar',
        startsAt: '2026-12-12T11:00:00Z',
        endsAt: '2026-12-12T13:00:00Z',
        total: 290,
        expiresAt: '2026-12-06T05:30:00Z',
        link: 'https://example.test/r/tok',
      }),
    ).toBe(
      'Retro Bar on Sat 12 Dec 2026, 19:00–21:00 at RM290: https://example.test/r/tok ' +
        '(until Sun 6 Dec 2026, 13:30)',
    )
  })
})
