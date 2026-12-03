// Photos are resized and converted to WebP in the browser before upload (spec 1.5.5, 2.5.9), so the
// 1 GB free storage lasts and pages stay light. Browser-only (canvas); covered by the E2E upload test.
import { fitWithin } from './imageSize'

export interface WebpImage {
  blob: Blob
  width: number
  height: number
}

const QUALITY = 0.82
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 // the media bucket's limit

export async function toWebp(file: File): Promise<WebpImage> {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`)
  const bitmap = await createImageBitmap(file)
  const size = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot resize images.')
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', QUALITY),
  )
  if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot save WebP images.')
  if (blob.size > MAX_UPLOAD_BYTES)
    throw new Error(`${file.name} is still over 2 MB after resizing.`)
  return { blob, ...size }
}
