import { describe, expect, test } from 'vitest'
import {
  countRole,
  extraPeople,
  peopleProblem,
  setRoleCount,
  updatePerson,
  type Person,
} from './participants'
import {
  durationHours,
  durationLabel,
  endOptions,
  fromMinutes,
  minimumHours,
  startOptions,
  toMinutes,
} from './timeSlots'

const person = (role: Person['role'], nickname = 'x'): Person => ({
  nickname,
  role,
  isStudent: false,
})

describe('time grid', () => {
  test('converts between HH:MM and minutes, accepting database times with seconds', () => {
    expect(toMinutes('10:30:00')).toBe(630)
    expect(fromMinutes(630)).toBe('10:30')
  })

  test('start times leave room for the minimum booking before closing', () => {
    const starts = startOptions('10:00', '22:00', 3)
    expect(starts[0]).toBe('10:00')
    expect(starts.at(-1)).toBe('19:00')
    expect(starts).toContain('10:30')
  })

  test('end times run from the minimum length to closing, every 30 minutes', () => {
    expect(endOptions('20:00', '22:00', 1)).toEqual(['21:00', '21:30', '22:00'])
    expect(endOptions('21:30', '22:00', 1)).toEqual([])
  })

  test('hourly packages need at least 1 hour; fixed ones their length', () => {
    expect(minimumHours(null)).toBe(1)
    expect(minimumHours(5)).toBe(5)
  })

  test('describes the duration against the package', () => {
    expect(durationHours('12:00', '15:30')).toBe(3.5)
    expect(durationLabel(3, 'Small Group', 3)).toBe('3 hours, included in Small Group')
    expect(durationLabel(3.5, 'Small Group', 3)).toBe('3.5 hours: 3 in Small Group + 0.5 extra')
    expect(durationLabel(1, 'Basic', null)).toBe('1 hour, included in Basic')
  })
})

describe('participants', () => {
  test('adds blank rows to a role and keeps roles grouped', () => {
    const people = setRoleCount([person('model'), person('photographer')], 'model', 3)
    expect(people.map((p) => p.role)).toEqual(['model', 'model', 'model', 'photographer'])
    expect(people[1]).toEqual({ nickname: '', role: 'model', isStudent: false })
  })

  test('removes the last people of a role and keeps the others', () => {
    const people = [person('model', 'a'), person('model', 'b'), person('helper', 'c')]
    expect(setRoleCount(people, 'model', 1).map((p) => p.nickname)).toEqual(['a', 'c'])
    expect(setRoleCount(people, 'model', -2).map((p) => p.nickname)).toEqual(['c'])
  })

  test('never goes above 60 people in total', () => {
    const people = setRoleCount([person('photographer')], 'model', 100)
    expect(people).toHaveLength(60)
    expect(countRole(people, 'model')).toBe(59)
  })

  test('needs a model, a photographer and every nickname', () => {
    expect(peopleProblem([person('model')])).toMatch(/1 model and 1 photographer/)
    expect(peopleProblem([person('model'), person('photographer', ' ')])).toMatch(/nickname/)
    expect(peopleProblem([person('model'), person('photographer', 'x'.repeat(41))])).toMatch(
      /nickname/,
    )
    expect(peopleProblem([person('model'), person('photographer')])).toBeNull()
  })

  test('a direct link can lift the model and photographer rule, but not the nickname rule', () => {
    expect(peopleProblem([person('helper')], true)).toBeNull()
    expect(peopleProblem([], true)).toMatch(/at least 1/)
    expect(peopleProblem([person('helper', ' ')], true)).toMatch(/nickname/)
  })

  test('changes one person without touching the list', () => {
    const people = [person('model', 'a'), person('photographer', 'b')]
    const changed = updatePerson(people, 1, { isStudent: true })
    expect(changed[1].isStudent).toBe(true)
    expect(people[1].isStudent).toBe(false)
  })

  test('counts people above the package as extras', () => {
    const six = setRoleCount([person('photographer')], 'model', 5)
    expect(extraPeople(six, 4)).toBe(2)
    expect(extraPeople(six, 6)).toBe(0)
  })
})
