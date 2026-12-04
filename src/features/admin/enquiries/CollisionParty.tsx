import { Link } from 'react-router'
import { StatusDot } from '../../../components/StatusDot'
import type { CollisionParty } from './enquiriesApi'
import { ENQUIRY_STATUS } from './messages'

// Who else holds an overlapping time: another enquiry (linked, with its status) or a studio time block.

export function PartyName({ c }: { c: CollisionParty }) {
  if (!c.enquiry_id) return <span>Blocked{c.block_note ? `: ${c.block_note}` : ''}</span>
  return (
    <Link className="link" to={`/admin/enquiries/${c.enquiry_id}`}>
      @{c.ig_handle}
    </Link>
  )
}

export function PartyStatus({ c }: { c: CollisionParty }) {
  if (!c.status) return <StatusDot tone="st-bad" text="Time block" />
  return <StatusDot {...ENQUIRY_STATUS[c.status]} />
}
