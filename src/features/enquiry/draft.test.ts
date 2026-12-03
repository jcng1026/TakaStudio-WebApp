import { describe, expect, test } from 'vitest'
import type { Package, Theme } from '../catalog/api'
import type { Terms } from './enquiryApi'
import { draftProblems, initialDraft, normaliseHandle, themesOnDate, toPayload } from './draft'

const theme = (slug: string, extra: Partial<Theme> = {}) =>
  ({
    id: `id-${slug}`,
    slug,
    status: 'active',
    available_from: null,
    available_to: null,
    ...extra,
  }) as Theme

const small = { id: 'small', name: 'Small Group', theme_count: 2, included_people: 6 } as Package
const full = { id: 'full', name: 'Full Studio', theme_count: null, included_people: 12 } as Package
const terms = {
  terms: { id: 't1', kind: 'terms', version: 1, body: '' } as Terms,
  privacy: { id: 'p1', kind: 'privacy', version: 1, body: '' } as Terms,
}

function filledDraft() {
  return {
    ...initialDraft(new URLSearchParams('theme=cyberpunk'), [theme('cyberpunk')], 'k'),
    packageId: 'small',
    date: '2026-12-10',
    start: '12:00',
    end: '15:00',
    people: [
      { nickname: 'Rei', role: 'model' as const, isStudent: false },
      { nickname: 'Jin', role: 'photographer' as const, isStudent: true },
    ],
    igHandle: '@Rei.Cosplay',
    name: ' Rei ',
    phone: '012-345 6789',
    termsAccepted: true,
    privacyAccepted: true,
  }
}

describe('initialDraft', () => {
  test('chooses the theme from a link and starts with a model and a photographer', () => {
    const draft = initialDraft(new URLSearchParams('theme=cyberpunk'), [theme('cyberpunk')], 'key')
    expect(draft).toMatchObject({
      packageId: 'basic',
      date: '',
      themeIds: ['id-cyberpunk'],
      idempotencyKey: 'key',
    })
    expect(draft.people.map((p) => p.role)).toEqual(['model', 'photographer'])
  })

  test('ignores unknown themes and other link values', () => {
    const params = new URLSearchParams('theme=nope&package=full&date=2026-12-10&start=12:00')
    const draft = initialDraft(params, [theme('cyberpunk')], 'key')
    expect(draft).toMatchObject({ packageId: 'basic', date: '', start: '', themeIds: [] })
  })
})

describe('themesOnDate', () => {
  test('keeps themes running that day, including upcoming ones once they open', () => {
    const themes = [
      theme('open'),
      theme('christmas', { status: 'limited', available_to: '2026-12-31' }),
      theme('ended', { status: 'expired', available_to: '2026-11-30' }),
      theme('later', { status: 'upcoming', available_from: '2026-12-20' }),
    ]
    expect(themesOnDate(themes, '2026-12-10').map((t) => t.slug)).toEqual(['open', 'christmas'])
    expect(themesOnDate(themes, '2026-12-25').map((t) => t.slug)).toEqual([
      'open',
      'christmas',
      'later',
    ])
    expect(themesOnDate(themes, '')).toEqual([])
  })
})

describe('draftProblems', () => {
  test('a complete draft has none', () => {
    expect(draftProblems(filledDraft(), small)).toEqual({})
  })

  test('names every missing or wrong field', () => {
    const empty = initialDraft(new URLSearchParams(), [], 'k')
    expect(Object.keys(draftProblems(empty, small)).sort()).toEqual([
      'ig_handle',
      'name',
      'participants',
      'phone',
      'privacy',
      'terms',
      'themes',
      'time',
    ])
    expect(draftProblems({ ...filledDraft(), igHandle: 'rei cosplay' }, small)).toHaveProperty(
      'ig_handle',
    )
    expect(draftProblems({ ...filledDraft(), themeIds: ['a', 'b', 'c'] }, small)).toHaveProperty(
      'themes',
    )
  })

  test('Full Studio needs no theme choice', () => {
    expect(draftProblems({ ...filledDraft(), themeIds: [] }, full)).toEqual({})
  })
})

describe('toPayload', () => {
  test('sends studio-time instants, a clean handle and the accepted versions', () => {
    const payload = toPayload({ ...filledDraft(), nsfw: 'slight' }, small, terms)
    expect(payload).toMatchObject({
      idempotency_key: 'k',
      package_id: 'small',
      theme_ids: ['id-cyberpunk'],
      start: '2026-12-10T12:00:00+08:00',
      end: '2026-12-10T15:00:00+08:00',
      customer: { ig_handle: 'rei.cosplay', name: 'Rei', phone: '012-345 6789' },
      nsfw: { enabled: true, level: 'slight' },
      terms_version_id: 't1',
      privacy_version_id: 'p1',
    })
    expect(payload.participants[1]).toEqual({
      nickname: 'Jin',
      role: 'photographer',
      is_student: true,
    })
  })

  test('only sends acknowledgements for chosen themes, and no themes for Full Studio', () => {
    const draft = { ...filledDraft(), acknowledged: ['id-cyberpunk', 'id-other'] }
    expect(toPayload(draft, small, terms).acknowledged_theme_ids).toEqual(['id-cyberpunk'])
    expect(toPayload(draft, full, terms)).toMatchObject({
      theme_ids: [],
      acknowledged_theme_ids: [],
    })
    expect(toPayload({ ...draft, nsfw: 'no' }, small, terms).nsfw).toEqual({ enabled: false })
  })

  test('unaccepted terms are sent as missing', () => {
    const payload = toPayload({ ...filledDraft(), termsAccepted: false }, small, terms)
    expect(payload.terms_version_id).toBeNull()
  })

  test('normalises handles', () => {
    expect(normaliseHandle('  @Hanabi_Cos ')).toBe('hanabi_cos')
  })
})
