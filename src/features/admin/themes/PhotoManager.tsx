import { useState } from 'react'
import { Icon } from '../../../components/Icon'
import { Photo } from '../../../components/Photo'
import { gap } from '../../../lib/style'
import { type EditablePhoto, removePhoto, reorderPhotos, uploadPhoto } from './adminThemesApi'

const MAX_PHOTOS = 10

interface PhotoManagerProps {
  themeId: string
  photos: EditablePhoto[]
  onChanged: () => Promise<unknown>
}

/** Up to 10 photos; the first is the cover. Move buttons instead of drag, so it works on phones too. */
export function PhotoManager({ themeId, photos, onChanged }: PhotoManagerProps) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setMessage(null)
    try {
      await task()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Something went wrong.')
    }
    await onChanged()
    setBusy(false)
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    const room = MAX_PHOTOS - photos.length
    const picked = Array.from(files).slice(0, room)
    await run(async () => {
      for (const [i, file] of picked.entries()) await uploadPhoto(themeId, file, photos.length + i)
      if (files.length > room)
        throw new Error(`Only ${MAX_PHOTOS} photos fit; the rest were skipped.`)
    })
  }

  const move = (from: number, to: number) =>
    run(() => {
      const next = [...photos]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      return reorderPhotos(themeId, next)
    })

  return (
    <section className="stack" style={gap('10px')} aria-labelledby="photos-heading">
      <div className="row spread">
        <span className="strong" id="photos-heading">
          Photos
        </span>
        <span className="mono muted">
          {photos.length} of {MAX_PHOTOS} · first is the cover
        </span>
      </div>
      <ul className="photo-grid" aria-label="Theme photos">
        {photos.map((p, i) => (
          <li key={p.id} className="photo-item">
            <Photo path={p.storage_path} focal={p.focal_point} alt={p.alt} />
            {i === 0 && <span className="tag accent cover-tag">Cover</span>}
            <div className="photo-actions">
              <button
                type="button"
                className="iconbtn"
                disabled={busy || i === 0}
                onClick={() => move(i, i - 1)}
                aria-label={`Move photo ${i + 1} earlier`}
              >
                <Icon name="chevronL" size={16} />
              </button>
              <button
                type="button"
                className="iconbtn"
                disabled={busy || i === photos.length - 1}
                onClick={() => move(i, i + 1)}
                aria-label={`Move photo ${i + 1} later`}
              >
                <Icon name="chevronR" size={16} />
              </button>
              <button
                type="button"
                className="iconbtn"
                disabled={busy}
                onClick={() => run(() => removePhoto(p))}
                aria-label={`Remove photo ${i + 1}`}
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
          </li>
        ))}
        {photos.length < MAX_PHOTOS && (
          <li>
            <label className="photo-add">
              <Icon name="plus" />
              {busy ? 'Working…' : 'Add photos'}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={busy}
                onChange={(e) => {
                  void onFiles(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
          </li>
        )}
      </ul>
      {message && (
        <p className="small bad-text" role="alert">
          {message}
        </p>
      )}
      <p className="small muted">
        Photos are resized and saved as WebP in your browser before upload.
      </p>
    </section>
  )
}
