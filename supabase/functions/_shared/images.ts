// Shared by the Edge Functions that accept customer images (reference images, payment receipts). The browser
// turns photos into WebP before sending (src/lib/webp.ts); the server checks the bytes, not the declared type.

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // the uploads bucket's limit

/** WebP files start with "RIFF", a 4-byte size, then "WEBP". */
export function isWebp(bytes: Uint8Array): boolean {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to))
  return bytes.length > 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP'
}
