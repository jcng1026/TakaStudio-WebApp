import type { CSSProperties } from 'react'

/** The design system's `.stack` / `.row` spacing variable, e.g. style={gap('12px')}. */
export const gap = (size: string): CSSProperties => ({ '--gap': size }) as CSSProperties
