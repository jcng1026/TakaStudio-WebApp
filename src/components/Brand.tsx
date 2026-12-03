import { Link } from 'react-router'
import { LOGO_PATH, mediaUrl } from '../lib/media'

/** Logo on its white disc with the TAKA STUDIO wordmark (the only place the name appears). */
export function Brand({ asLink = true }: { asLink?: boolean }) {
  const logo = mediaUrl(LOGO_PATH)
  const content = (
    <>
      {logo && <img className="logo-w" src={logo} alt="" width={36} height={36} />}
      <span className="wordmark">
        TAKA <b>STUDIO</b>
      </span>
    </>
  )
  return asLink ? (
    <Link className="brand" to="/" aria-label="Home">
      {content}
    </Link>
  ) : (
    <div className="brand" style={{ flex: 'none' }}>
      {content}
    </div>
  )
}
