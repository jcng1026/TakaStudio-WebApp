import { gap } from '../../lib/style'
import { formatRinggit } from '../catalog/pricing'
import type { Package } from '../catalog/api'
import {
  countRole,
  extraPeople,
  MAX_PEOPLE,
  ROLE_LABEL,
  ROLES,
  setRoleCount,
  updatePerson,
  type Person,
  type Role,
} from './participants'

// Section 04: who is coming. Steppers per role, then a nickname and student checkbox per person.
// People above the package count are extras at a flat price each (spec 1.5.3).

const ROLE_PLURAL: Record<Role, string> = {
  model: 'Models',
  photographer: 'Photographers',
  helper: 'Helpers',
}
const MINIMUM: Record<Role, number> = { model: 1, photographer: 1, helper: 0 }

interface PeoplePickerProps {
  pkg: Package
  people: Person[]
  /** A direct enquiry link lifted the 1 model and 1 photographer rule: any roles, at least 1 person. */
  isRuleLifted?: boolean
  onChange: (people: Person[]) => void
}

export function PeoplePicker({ pkg, people, isRuleLifted = false, onChange }: PeoplePickerProps) {
  const extras = extraPeople(people, pkg.included_people)
  return (
    <div className="stack" style={gap('12px')}>
      <div className="row wrapr" style={gap('12px')}>
        {ROLES.map((role) => {
          const n = countRole(people, role)
          return (
            <div key={role} className="row" style={gap('8px')}>
              <span className="small sec" id={`count-${role}`}>
                {ROLE_PLURAL[role]}
              </span>
              <span className="stepper" role="group" aria-labelledby={`count-${role}`}>
                <button
                  type="button"
                  aria-label={`Fewer ${ROLE_PLURAL[role].toLowerCase()}`}
                  disabled={isRuleLifted ? n === 0 || people.length <= 1 : n <= MINIMUM[role]}
                  onClick={() => onChange(setRoleCount(people, role, n - 1))}
                >
                  −
                </button>
                <b className="num" aria-live="polite">
                  {n}
                </b>
                <button
                  type="button"
                  aria-label={`More ${ROLE_PLURAL[role].toLowerCase()}`}
                  disabled={people.length >= MAX_PEOPLE}
                  onClick={() => onChange(setRoleCount(people, role, n + 1))}
                >
                  +
                </button>
              </span>
            </div>
          )
        })}
      </div>

      <div className="stack" style={gap('8px')}>
        {people.map((p, i) => (
          <div key={i} className="row" style={gap('10px')}>
            <span className="mono muted" style={{ width: 92, flex: 'none' }}>
              {ROLE_LABEL[p.role]}
            </span>
            <label className="input grow" style={{ minHeight: 40 }}>
              <span className="sr-only">
                {ROLE_LABEL[p.role]} {i + 1} nickname
              </span>
              <input
                value={p.nickname}
                maxLength={40}
                placeholder="Nickname"
                autoComplete="off"
                onChange={(e) => onChange(updatePerson(people, i, { nickname: e.target.value }))}
              />
            </label>
            <label className="check small">
              <input
                type="checkbox"
                checked={p.isStudent}
                onChange={(e) => onChange(updatePerson(people, i, { isStudent: e.target.checked }))}
              />
              Student
            </label>
          </div>
        ))}
      </div>

      <p className="small sec">
        {people.length} {people.length === 1 ? 'person' : 'people'}. {pkg.name} includes{' '}
        {pkg.included_people}
        {extras > 0
          ? `; ${extras} extra at ${formatRinggit(pkg.extra_person_price)} each.`
          : '. Smaller groups pay the full package price.'}
      </p>
    </div>
  )
}
