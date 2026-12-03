import { STUDIO } from '../lib/studio'

interface InstagramLinkProps {
  className?: string
  ariaLabel?: string
  children: React.ReactNode
}

/** A link to the studio's Instagram, opened in a new tab. Renders nothing until the handle is set. */
export function InstagramLink({ className, ariaLabel, children }: InstagramLinkProps) {
  if (!STUDIO.instagramUrl) return null
  return (
    <a
      className={className}
      href={STUDIO.instagramUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
    >
      {children}
    </a>
  )
}
