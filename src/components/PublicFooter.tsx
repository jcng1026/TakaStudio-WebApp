import { STUDIO } from '../lib/studio'
import { gap } from '../lib/style'
import { Brand } from './Brand'
import { Icon } from './Icon'
import { InstagramLink } from './InstagramLink'

export function PublicFooter() {
  return (
    <footer className="pfoot">
      <div className="cols c3">
        <div className="stack" style={gap('10px')}>
          <Brand asLink={false} />
          <p>Themed photo studio for cosplay and portraits in {STUDIO.area}.</p>
        </div>
        <div className="stack" style={gap('6px')}>
          <div className="label">Hours</div>
          <p className="num">{STUDIO.hours}</p>
          <p>{STUDIO.closedNote}</p>
        </div>
        <div className="stack" style={gap('6px')}>
          <div className="label">Address</div>
          <p>Shared on your status page once your booking is reserved</p>
          <InstagramLink className="link">
            <Icon name="instagram" size={14} /> Message us on Instagram
          </InstagramLink>
        </div>
      </div>
    </footer>
  )
}
