import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { gap } from '../../lib/style'
import { toWebp } from '../../lib/webp'

// Up to 3 reference images with the special request (spec 1.5.4). Each is resized and turned into WebP in
// the browser before it is sent, like theme photos; the server checks the file again.

export const MAX_REFERENCE_IMAGES = 3

interface ReferenceImagesProps {
  images: Blob[]
  onChange: (images: Blob[]) => void
}

export function ReferenceImages({ images, onChange }: ReferenceImagesProps) {
  const [problem, setProblem] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const urls = useMemo(() => images.map((image) => URL.createObjectURL(image)), [images])
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls])

  async function add(files: FileList | null) {
    if (!files?.length) return
    setProblem(null)
    setIsBusy(true)
    try {
      const room = MAX_REFERENCE_IMAGES - images.length
      const converted = await Promise.all(
        [...files].slice(0, room).map(async (file) => (await toWebp(file)).blob),
      )
      onChange([...images, ...converted])
      if (files.length > room) setProblem(`Up to ${MAX_REFERENCE_IMAGES} images.`)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'That image could not be used.')
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="stack" style={gap('6px')}>
      <div className="row wrapr" style={gap('12px')}>
        {urls.map((url, i) => (
          <div key={url} className="ref-image">
            <div className="ph thumb72">
              <img src={url} alt={`Reference image ${i + 1}`} />
            </div>
            <button
              type="button"
              className="iconbtn"
              aria-label={`Remove reference image ${i + 1}`}
              onClick={() => onChange(images.filter((_, j) => j !== i))}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
        {images.length < MAX_REFERENCE_IMAGES && (
          <label className="photo-add thumb72">
            <Icon name={isBusy ? 'clock' : 'plus'} />
            <span className="sr-only">Add reference images</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={isBusy}
              onChange={(e) => {
                void add(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
        )}
        <span className="small muted">Up to {MAX_REFERENCE_IMAGES} reference images</span>
      </div>
      {problem && (
        <p className="small bad-text" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}
