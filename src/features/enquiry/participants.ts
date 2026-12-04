// Who is coming (spec 1.5.4): models, photographers and helpers, each with a nickname and a student
// checkbox. At least 1 model and 1 photographer. The list is kept grouped by role in that order.

export type Role = 'model' | 'photographer' | 'helper'
export const ROLES: Role[] = ['model', 'photographer', 'helper']

export interface Person {
  nickname: string
  role: Role
  isStudent: boolean
}

export const MAX_PEOPLE = 60

export function countRole(people: Person[], role: Role): number {
  return people.filter((p) => p.role === role).length
}

/** The list with `count` people in `role`: blank rows are added, or the last ones of that role removed. */
export function setRoleCount(people: Person[], role: Role, count: number): Person[] {
  const others = people.length - countRole(people, role)
  const wanted = Math.max(0, Math.min(count, MAX_PEOPLE - others))
  return ROLES.flatMap((r) => {
    const ofRole = people.filter((p) => p.role === r)
    if (r !== role) return ofRole
    const kept = ofRole.slice(0, wanted)
    const added = Array.from({ length: wanted - kept.length }, () => ({
      nickname: '',
      role,
      isStudent: false,
    }))
    return [...kept, ...added]
  })
}

/** The same list with one person changed. */
export function updatePerson(people: Person[], index: number, change: Partial<Person>): Person[] {
  return people.map((p, i) => (i === index ? { ...p, ...change } : p))
}

/** Why the list cannot be sent yet, or null. Matches the database's check in submit_enquiry. A direct
 * enquiry link can lift the 1 model and 1 photographer rule (spec 1.5.5); one person is still needed. */
export function peopleProblem(people: Person[], isRuleLifted = false): string | null {
  if (people.length === 0) return 'Add at least 1 person.'
  if (!isRuleLifted && (countRole(people, 'model') < 1 || countRole(people, 'photographer') < 1))
    return 'Add at least 1 model and 1 photographer.'
  if (people.some((p) => p.nickname.trim() === '' || p.nickname.trim().length > 40))
    return 'Give every person a nickname (up to 40 characters).'
  return null
}

/** People above the package's count, who pay the flat extra-person price. */
export function extraPeople(people: Person[], included: number): number {
  return Math.max(0, people.length - included)
}

export const ROLE_LABEL: Record<Role, string> = {
  model: 'Model',
  photographer: 'Photographer',
  helper: 'Helper',
}
