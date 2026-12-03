import { mediaUrl } from '../lib/media'

interface PhotoProps {
  path: string | null | undefined
  focal?: string
  alt?: string
  className?: string
  children?: React.ReactNode
  /** Stored pixel size, so the browser reserves space before the image loads. */
  width?: number | null
  height?: number | null
  /** Above-the-fold photos load eagerly; everything else lazily. */
  eager?: boolean
}

/** A photo in the design's `.ph` frame. Without a file it shows an empty frame (e.g. "photos soon"). */
export function Photo({
  path,
  focal = '50% 50%',
  alt = '',
  className = '',
  children,
  width,
  height,
  eager,
}: PhotoProps) {
  const src = mediaUrl(path)
  return (
    <div className={`ph ${className}`.trim()}>
      {src && (
        <img
          src={src}
          alt={alt}
          width={width ?? undefined}
          height={height ?? undefined}
          style={{ objectPosition: focal }}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
        />
      )}
      {children}
    </div>
  )
}
