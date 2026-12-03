// Resize rule for uploaded photos (spec 1.5.5): fit inside MAX_SIDE x MAX_SIDE without enlarging.

/** Longest side after resizing, in pixels. */
export const MAX_SIDE = 1600

/** Size that fits inside MAX_SIDE x MAX_SIDE without enlarging. */
export function fitWithin(
  width: number,
  height: number,
  max = MAX_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}
